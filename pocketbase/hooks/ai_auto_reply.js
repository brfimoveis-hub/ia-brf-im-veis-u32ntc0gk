// =====================================================================
// ORQUESTRADOR LEVE DA BIA — ai_auto_reply.js (reconstrução 12/2026)
// Diretriz do dono: nada de hook monolítico — cada função mora no módulo
// do agente correspondente (pocketbase/hooks/bia/mod_ag*.js) e este arquivo
// só liga o fluxo: trigger → foco → prompt → resposta → envio.
//   AG-1 utils     → bia/mod_ag1_utils.js
//   AG-2 imóvel    → bia/mod_ag2_foco_imovel.js (resolverMensagemParaImovel,
//                    nomeExatoMatch, extrairUrlImovel com cauda correta)
//   AG-4 fluxo     → bia/mod_ag4_fluxo_atendimento.js (continuidade, anti-dup)
//   AG-7 financiamento → bia/mod_ag7_financiamento.js
// Transporte entre hooks na JSVM: require de módulo local (globalThis NÃO
// compartilha funções entre arquivos). Nada de régua/anúncios/Uazapi aqui.
// Referência de comportamento: produção v0.0.2003.
// PROBE_MARKER_LOAD_V1
// =====================================================================
console.log(
  '[AI_REPLY] file loaded — orquestrador leve registrado no after-create de conversations',
)

onRecordAfterCreateSuccess(function (e) {
  // REGRA DE SCOPING DA JSVM: callbacks rodam em pool de VM separado — os
  // require dos módulos vivem DENTRO do handler (top-level não é acessível).
  var ag1 = require('./bia/mod_ag1_utils.js')
  var ag2 = require('./bia/mod_ag2_foco_imovel.js')
  var ag4 = require('./bia/mod_ag4_fluxo_atendimento.js')
  var ag7 = require('./bia/mod_ag7_financiamento.js')
  var agBase = require('./bia/mod_base_institucional.js')

  try {
    console.log(
      `[AI_REPLY] Trigger fired: collection=${e.record.collection().name} id=${e.record.id}`,
    )
  } catch (entryErr) {
    console.error('[AI_REPLY] Trigger fired but failed to log entry: ' + String(entryErr))
    return e.next()
  }

  // BLINDAGEM ESTRUTURAL: qualquer exceção em QUALQUER ponto do motor é logada
  // com [AI_REPLY][FATAL] — o motor nunca morre em silêncio.
  try {
    var sender = e.record.getString('sender')
    if (sender !== 'customer' && sender !== 'user' && sender !== 'lead') {
      console.log(`[AI_REPLY][SKIP] motivo=sender_invalido sender=${sender} msgId=${e.record.id}`)
      return e.next()
    }

    // AG-1: formatação BRL por aritmética (JSVM sem Intl — toLocaleString lança RangeError)
    var _brl = ag1._brl

    var user = safeLoadUser()
    if (!user) {
      console.log('[AI_REPLY][SKIP] motivo=usuário_inexistente')
      return e.next()
    }
    var userId = user.id
    var customerId = e.record.getString('customer_id') || ''

    // MENSAGEM DO CLIENTE
    var incoming = String(e.record.getString('content') || '')
    if (!incoming.trim()) {
      console.log('[AI_REPLY][SKIP] motivo=mensagem_vazia')
      return e.next()
    }

    // GATE RÉGUA 12-A: mensagens de campanha não disparam resposta da Bia
    var gateResposta = String(user.getString('response_gate') || '')
    if (gateResposta === 'off') {
      console.log('[AI_REPLY][SKIP] motivo=response_gate_off')
      return e.next()
    }
    if (gateResposta === 'pause') {
      console.log('[AI_REPLY][SKIP] motivo=response_gate_pause')
      return e.next()
    }
    if (gateResposta === 'ai_pause') {
      console.log('[AI_REPLY][SKIP] motivo=response_gate_ai_pause')
      return e.next()
    }

    // AG-4 anti-dup: resposta da Bia há menos de 20s → pula (2 msgs = 1 resposta)
    if (ag4.respostaParalelaPendente({ customerId: customerId })) return e.next()

    // AG-2 + AG-4: foco do atendimento (mensagem atual → continuidade do histórico)
    var foco = ag4.resolverFoco({
      customerId: customerId,
      incomingCustMsgText: incoming,
    })
    var focoMsg = foco.focoMsg
    var focoHist = foco.focoHist
    var imovel = (focoMsg && focoMsg.rec) || (focoHist && focoHist.rec) || null
    if (focoMsg && focoMsg.notFound) {
      console.log(
        '[AI_REPLY][FOCO] cliente citou código/URL inexistente: ' + String(focoMsg.codigoPedido),
      )
    } else if (imovel) {
      console.log(
        '[AI_REPLY][FOCO] imóvel=' +
          String(imovel.getString('code') || '') +
          ' origem=' +
          ((focoMsg && focoMsg.rec && focoMsg.origem) || 'continuidade'),
      )
    }

    // AG-7: classificação do lead (finalidade, tipologia, financiamento)
    var lower = incoming.toLowerCase()
    var fin = ag7.classifyFinanciamento(lower)
    var finalidade = ag7.classifyFinalidade(lower)
    var tipologia = ag7.classifyTipologia(incoming, lower)
    if (fin || finalidade.purpose) {
      console.log(
        '[AI_REPLY][LEAD] finalidade=' +
          (finalidade.purpose || 'n/d') +
          ' perfil=' +
          (finalidade.profile || 'n/d') +
          ' pagamento=' +
          (fin || 'n/d') +
          ' tipologia=' +
          (tipologia || 'n/d'),
      )
    }

    // AG-BASE: consulta à base institucional (municípios/ITBI/frases proibidas/
    // alertas/qualificação/35 Q&A) — funciona SEM imóvel em foco; devolve ''
    // quando a pergunta não casa com o material (prompt limpo, sem ruído).
    var baseCtx = agBase.contextoInstitucional(incoming)
    if (baseCtx) console.log('[AI_REPLY][BASE] contexto institucional incluído no prompt')

    // PROMPT DA BIA (Constituição + foco + classificação AG-7 + base institucional)
    var prompt = buildPrompt(user, incoming, imovel, fin, finalidade, tipologia, baseCtx)
    if (!prompt) {
      console.error('[AI_REPLY][FATAL] prompt vazio — abortando sem resposta')
      return e.next()
    }

    // RESPOSTA DA IA
    var resposta = callBiaAgent(prompt)
    if (!resposta) {
      console.error('[AI_REPLY][FATAL] resposta vazia da IA — sem envio')
      return e.next()
    }

    // AG-1: sanitização Constituição v7.3 (zero telefone literal, texto limpo)
    var textoFinal = agBase.filtrarFrasesProibidas(ag1.sanitizeAiResponse(resposta))
    if (!textoFinal) {
      console.error('[AI_REPLY][FATAL] resposta vazia após sanitização — sem envio')
      return e.next()
    }

    // ENVIO: WhatsApp Cloud API (porta viva) + gravação da conversa
    var token = String($os.getenv('META_WHATSAPP_TOKEN') || '')
    var phoneId = String($os.getenv('META_WHATSAPP_PHONE_NUMBER_ID') || '')
    var canal = String(e.record.getString('channel') || 'whatsapp')
    if (canal === 'whatsapp' && token && phoneId && customerId) {
      var cust = ag1.safeFindRecordById('customers', customerId)
      if (cust) {
        var toDigits = ag1.normalizeMetaDigits(cust.getString('phone') || '')
        var sendRes = ag1.sendWhatsappText(token, phoneId, toDigits, textoFinal)
        var sendOk = !!(sendRes && sendRes.statusCode >= 200 && sendRes.statusCode < 300)
        if (!sendOk) {
          console.error('[AI_REPLY][ENVIO] falha status=' + (sendRes ? sendRes.statusCode : 'none'))
        } else {
          ag1.logSystem(userId, 'bia_envio', 'Resposta enviada para ' + toDigits, textoFinal)
        }
      } else {
        console.error('[AI_REPLY][ENVIO] customer não encontrado: ' + customerId)
      }
    } else if (canal !== 'whatsapp') {
      console.log('[AI_REPLY][ENVIO] canal não-WhatsApp (' + canal + '): resposta só registrada')
    }

    // grava a resposta da Bia na conversa (mesma porta de sempre)
    ag1.saveAiConversation(userId, customerId, textoFinal, canal)
    return e.next()
  } catch (motorErr) {
    console.error('[AI_REPLY][FATAL] erro no motor: ' + String(motorErr))
    return e.next()
  }

  // ---------------------------------------------------------------
  // Helpers do orquestrador (definidos após o try/catch para leitura
  // clara; nenhum deles acessa `e` — só closures puras).
  // ---------------------------------------------------------------

  function safeLoadUser() {
    try {
      var users = $app.findRecordsByFilter('users', '', '-created', 1, 0)
      if (users && users.length > 0) return users[0]
    } catch (_) {}
    return null
  }

  function callBiaAgent(prompt) {
    try {
      var agents = $app.findRecordsByFilter('ai_agents', "name = 'Bia'", '-created', 1, 0)
      if (!agents || agents.length === 0) {
        console.error('[AI_REPLY][IA] agente Bia não encontrado')
        return ''
      }
      var bia = agents[0]
      var modelKey = String(bia.getString('model_key') || 'openai-gpt-4o-mini')
      var instructions = String(bia.getString('instructions') || '')
      var temperature = bia.getFloat('temperature') || 0.7
      var msgs = [
        { role: 'system', content: instructions },
        { role: 'user', content: prompt },
      ]
      var res = ag1.callMetaWithRetry(
        'https://api.openai.com/v1/chat/completions',
        'POST',
        {
          Authorization: 'Bearer ' + String($os.getenv('OPENAI_API_KEY') || ''),
          'Content-Type': 'application/json',
        },
        JSON.stringify({ model: modelKey, messages: msgs, temperature: temperature }),
      )
      var st = res && res.statusCode ? res.statusCode : 0
      if (st < 200 || st >= 300) {
        console.error('[AI_REPLY][IA] falha status=' + st)
        return ''
      }
      var data = res.json || {}
      var choices = data.choices || []
      if (!choices.length) return ''
      return String(
        choices[0].message && choices[0].message.content ? choices[0].message.content : '',
      )
    } catch (aiErr) {
      console.error('[AI_REPLY][IA] erro: ' + String(aiErr))
      return ''
    }
  }

  function buildPrompt(user, incoming, imovel, fin, finalidade, tipologia, baseCtx) {
    var p = []
    p.push('MENSAGEM DO CLIENTE:')
    p.push(incoming)
    if (baseCtx) {
      p.push('')
      p.push(baseCtx)
    }
    if (imovel) {
      p.push('')
      p.push('IMÓVEL EM FOCO:')
      p.push(
        'Código: ' +
          String(imovel.getString('code') || '') +
          ' | Título: ' +
          String(imovel.getString('title') || '') +
          ' | Bairro: ' +
          String(imovel.getString('neighborhood') || '') +
          ' | Cidade: ' +
          String(imovel.getString('city') || '') +
          ' | Preço: ' +
          _brl(imovel.getFloat('price') || 0) +
          ' | Quartos: ' +
          String(imovel.getInt('bedrooms') || 0) +
          ' | Vagas: ' +
          String(imovel.getInt('parking_spots') || 0),
      )
      var urlImo = String(imovel.getString('website_url') || '')
      if (urlImo) p.push('Link oficial: ' + urlImo)
    }
    if (finalidade && finalidade.purpose) {
      p.push('')
      p.push(
        'FINALIDADE: ' +
          finalidade.purpose +
          (finalidade.profile ? ' | PERFIL: ' + finalidade.profile : ''),
      )
    }
    if (tipologia) p.push('TIPOLOGIA: ' + tipologia)
    if (fin) p.push('FORMA DE PAGAMENTO: ' + fin)
    return p.join('\n')
  }
})
