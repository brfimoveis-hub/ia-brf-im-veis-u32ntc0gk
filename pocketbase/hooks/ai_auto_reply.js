// =====================================================================
// MOTOR DA BIA — ai_auto_reply.js (CONSOLIDADO 12/2026 — v0.0.2013)
// A JSVM desta plataforma NÃO aceita require de módulo local (prova
// v0.0.1987, regua_gate motivo='require_falhou_modulo'; provado de novo
// em 21/12 com o orquestrador v0.0.2010: "GoError: Invalid module" em
// toda mensagem de cliente — motor morto, Bia muda). Por isso TODOS os
// agentes vivem INLINE neste arquivo, na ordem AG-1 → AG-2 → AG-4 →
// AG-7 → AG-BASE → orquestrador. As cópias modulares em pocketbase/
// hooks/bia/mod_ag*.js continuam no disco como ESPELHO de leitura (a
// estrutura modular do dono), mas o transporte runtime é este arquivo
// único — nunca reintroduzir require local aqui.
//   AG-1 utils / AG-2 imóvel em foco / AG-4 fluxo / AG-7 financiamento /
//   AG-BASE institucional (RAG + frases proibidas)
// Nada de régua/anúncios/Uazapi/bia_cerebro aqui. Referência: v0.0.2003.
// =====================================================================

// --- AG-1: UTILITÁRIOS --------------------------------------------------

// Formata número como R$ por aritmética (JSVM sem Intl — toLocaleString lança RangeError)
var _brl = function (v) {
  var n = Math.round((parseFloat(v) || 0) * 100)
  var neg = n < 0
  if (neg) n = -n
  var cents = String(n % 100)
  while (cents.length < 2) cents = '0' + cents
  var inteiro = String(Math.floor(n / 100))
  var mil = ''
  while (inteiro.length > 3) {
    mil = '.' + inteiro.substring(inteiro.length - 3) + mil
    inteiro = inteiro.substring(0, inteiro.length - 3)
  }
  return (neg ? '-R$ ' : 'R$ ') + inteiro + mil + ',' + cents
}

// Busca registro por id sem explodir quando id é vazio/inválido
var safeFindRecordById = function (collection, id) {
  try {
    if (!id) return null
    return $app.findRecordById(collection, id)
  } catch (_) {
    return null
  }
}

// Log padronizado em system_logs (não fatal em qualquer erro)
var logSystem = function (userId, type, message, details) {
  try {
    var logsCol = $app.findCollectionByNameOrId('system_logs')
    var log = new Record(logsCol)
    log.set('user_id', userId || '')
    log.set('type', type || 'bia_log')
    log.set('message', String(message || '').substring(0, 500))
    if (details) log.set('details', String(details).substring(0, 2000))
    $app.saveNoValidate(log)
  } catch (_) {}
}

// Chamada HTTP com retry (429/5xx, backoff curto) — padrão vivo do motor
var callMetaWithRetry = function (url, method, headers, body) {
  var res = null
  for (var attempt = 0; attempt < 3; attempt++) {
    try {
      res = $http.send({
        url: url,
        method: method || 'GET',
        headers: headers || {},
        body: body || '',
        timeout: 30,
      })
      var st = res && res.statusCode ? res.statusCode : 0
      if (st < 500 && st !== 429) return res
    } catch (err) {
      console.warn('[AG1][HTTP] tentativa ' + (attempt + 1) + ' falhou: ' + String(err))
    }
    // backoff: 800ms * tentativa (JSVM sem sleep de precisão — loop barato)
    var spin = Date.now() + 800 * (attempt + 1)
    while (Date.now() < spin) {}
  }
  return res
}

// appsecret_proof (defesa do token Meta). Sem secret configurado ou sem
// $security.hs256, devolve '' — envio segue funcionando como antes.
var metaWhatsappProofParam = function (token) {
  try {
    var secret = $os.getenv('META_APP_SECRET') || ''
    if (!secret || !token) return ''
    var proof = ''
    try {
      proof = $security.hs256(token, secret)
    } catch (_) {
      return ''
    }
    if (!proof) return ''
    return '&appsecret_proof=' + proof
  } catch (_) {
    return ''
  }
}

// Sanitização da resposta da IA — Constituição v7.3: ZERO telefones literais,
// texto limpo, sem placeholders/JSON/STATUS cru.
var sanitizeAiResponse = function (text) {
  var t = String(text || '').trim()
  if (!t) return ''
  // Remove blocos de raciocínio/JSON e marcadores internos
  t = t.replace(/```[\s\S]*?```/g, '').trim()
  // Telefones literais proibidos (Bia 99209-8050 é só CTA de link; Mauro nunca)
  t = t.replace(
    /(\+?55)?\s*\(?\s*0?\s*4?8?\s*\)?\s*9?\s*9?9?7?2?[\s\-]?\d{4}[\s\-]?\d{0,4}/g,
    function (m) {
      var digits = m.replace(/\D/g, '')
      // só mata se parecer telefone (10-13 dígitos)
      if (digits.length >= 10 && digits.length <= 13) return ''
      return m
    },
  )
  t = t.replace(/99972[\s\-]?8050/g, '').replace(/999728050/g, '')
  // Sem telefone no texto, espaços órfãos de vírgula/ponto
  t = t
    .replace(/,\s*([.!?]|$)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
  // Nunca terminar em vírgula ou travessão
  t = t.replace(/[,:\-–—]+\s*$/, '').trim()
  return t
}

// Envia texto WhatsApp via Cloud API (mesma porta das rotas vivas)
var sendWhatsappText = function (token, phoneId, toDigits, text) {
  if (!token || !phoneId || !toDigits || !text) return null
  var res = callMetaWithRetry(
    'https://graph.facebook.com/v21.0/' + phoneId + '/messages' + metaWhatsappProofParam(token),
    'POST',
    { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    JSON.stringify({
      messaging_product: 'whatsapp',
      to: String(toDigits),
      type: 'text',
      text: { body: String(text) },
    }),
  )
  var ok = !!(res && res.statusCode >= 200 && res.statusCode < 300)
  console.log('[AG1][SEND] status=' + (res ? res.statusCode : 'none') + ' ok=' + ok)
  return res
}

// Normaliza telefone do cliente para formato Meta (55 + DDD + número)
var normalizeMetaDigits = function (phoneRaw) {
  var digits = String(phoneRaw || '').replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) digits = '55' + digits
  return digits
}

// Grava mensagem de conversa (sender='ai') — usada por todos os caminhos de envio
var saveAiConversation = function (userId, customerId, content, channel) {
  try {
    var conv = new Record($app.findCollectionByNameOrId('conversations'))
    conv.set('user_id', userId || '')
    conv.set('customer_id', customerId)
    conv.set('sender', 'ai')
    conv.set('content', String(content || '').substring(0, 4000))
    conv.set('channel', channel || 'whatsapp')
    $app.save(conv)
  } catch (_) {}
}

// --- AG-2: IMÓVEL EM FOCO ------------------------------------------------

// Normalização sem acento e minúscula (molde preservado do arquivo original)
var __normSemAcento = function (s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c')
    .replace(/á|à|ã|â/g, 'a')
    .replace(/é|ê/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó|ô|õ/g, 'o')
    .replace(/ú/g, 'u')
}

// Extrai { num, slug } de uma URL de imóvel citada pelo cliente
var extrairUrlImovel = function (texto) {
  var t = String(texto || '')
  var res = { num: '', slug: '' }
  var urls = t.match(/https?:\/\/[^\s)\>"'`]+/gi) || []
  for (var i = 0; i < urls.length; i++) {
    var u = urls[i]
    // Padrão /imovel/NNN/slug (site BRF) ou /NNN/slug (portais / ConectaImob)
    var m = u.match(/\/(?:imovel\/)?(\d{2,6})(?:\/([a-z0-9\-]+))?/i)
    if (m) {
      res.num = m[1]
      res.slug = m[2] || ''
      return res
    }
  }
  // Sem URL completa: slug textual de empreendimento ("sky-agronomica")
  var slugM = t.match(/\b([a-z0-9]+(?:-[a-z0-9]+){1,5})\b/i)
  if (slugM && slugM[1].indexOf('-') !== -1) res.slug = slugM[1].toLowerCase()
  return res
}

// Extrai { fullCode, numOnly } de um código citado no texto
var extractExplicitPropertyCode = function (texto) {
  var t = String(texto || '').trim()
  if (!t) return null
  var m = t.match(/\b([A-Z]{2})(\d{2,4})\b/i)
  if (m) {
    var full = (m[1] + m[2]).toUpperCase()
    return { fullCode: full, numOnly: m[2] }
  }
  var m2 = t.match(/\b(?:im[oó]vel|c[oó]digo|unidade|apto|apartamento)\s*#?\s*(\d{2,4})\b/i)
  if (m2) {
    return { fullCode: m2[1], numOnly: m2[1] }
  }
  return null
}

// nomeExatoMatch — confirma que o NOME do imóvel vizinho casa EXATAMENTE
// com o slug da URL citada (todos os tokens presentes).
var nomeExatoMatch = function (recProps, slugTexto) {
  try {
    if (!recProps || !slugTexto) return false
    var slugTok = __normSemAcento(String(slugTexto))
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
    if (!slugTok.length) return false
    var alvo = __normSemAcento(
      String(recProps.getString('title') || '') +
        ' ' +
        String(recProps.getString('city') || '') +
        ' ' +
        String(recProps.getString('neighborhood') || ''),
    ).replace(/[^a-z0-9 ]+/g, ' ')
    for (var st = 0; st < slugTok.length; st++) {
      if (alvo.indexOf(slugTok[st]) === -1) return false
    }
    return true
  } catch (_) {
    return false
  }
}

// buscarImovelPorCodigo — resolve código LM/AP/SO/TR/CS do estoque
var buscarImovelPorCodigo = function (codigo) {
  try {
    var c = String(codigo || '').trim()
    if (!c) return null
    var recs = $app.findRecordsByFilter('properties', "code = '" + c + "'", '-created', 1, 0)
    if (recs && recs.length > 0) return recs[0]
    return null
  } catch (_) {
    return null
  }
}

// resolverMensagemParaImovel — resolve UMA mensagem do cliente para imóvel
// do estoque. Retorna { rec, origem, label, codigoPedido, notFound }.
var resolverMensagemParaImovel = function (texto) {
  var t = String(texto || '').trim()
  if (!t) return null
  var urlInfo = extrairUrlImovel(t)
  var codeInfo = extractExplicitPropertyCode(t)

  // (a) URL citada → número da página + slug
  if (urlInfo.num || urlInfo.slug) {
    var recUrl = null
    if (urlInfo.num) {
      recUrl = buscarImovelPorCodigo(urlInfo.num)
      if (!recUrl) {
        // FALLBACK DOCUMENTADO (caso SKY: site /348/ = estoque LM347):
        // código vizinho ±2, SÓ quando o slug da URL casa com o nome do
        // imóvel vizinho — nunca chuta sem confirmar o nome.
        var nUrl = parseInt(urlInfo.num, 10)
        if (!isNaN(nUrl) && urlInfo.slug) {
          var slugNorm = urlInfo.slug.toLowerCase().replace(/-/g, ' ')
          for (var dv = -2; dv <= 2; dv++) {
            if (dv === 0) continue
            var cand = buscarImovelPorCodigo(String(nUrl + dv))
            if (cand && nomeExatoMatch(cand, slugNorm)) {
              recUrl = cand
              break
            }
          }
        }
      }
    }
    if (!recUrl && urlInfo.slug) {
      try {
        var slugDirect = urlInfo.slug.toLowerCase().replace(/-/g, ' ')
        var porNome = $app.findRecordsByFilter(
          'properties',
          "lower(title) ~ '" + slugDirect + "' || lower(city) ~ '" + slugDirect + "'",
          '-created',
          5,
          0,
        )
        if (porNome && porNome.length === 1) recUrl = porNome[0]
      } catch (_) {}
    }
    if (recUrl) {
      return {
        rec: recUrl,
        origem: 'url',
        label:
          String(recUrl.getString('code') || '') + ' — ' + String(recUrl.getString('title') || ''),
        codigoPedido: urlInfo.num || urlInfo.slug,
        notFound: false,
      }
    }
    if (urlInfo.num || urlInfo.slug) {
      return {
        rec: null,
        origem: 'url',
        label: '',
        codigoPedido: urlInfo.num || urlInfo.slug,
        notFound: true,
      }
    }
  }

  // (b) Código citado no texto (ex.: "#LM348", "LM348", "imóvel 343")
  if (codeInfo) {
    var recCode = buscarImovelPorCodigo(codeInfo.fullCode)
    if (!recCode) recCode = buscarImovelPorCodigo(codeInfo.numOnly)
    if (recCode) {
      return {
        rec: recCode,
        origem: 'codigo',
        label:
          String(recCode.getString('code') || '') +
          ' — ' +
          String(recCode.getString('title') || ''),
        codigoPedido: codeInfo.fullCode,
        notFound: false,
      }
    }
    // ÚLTIMO recurso (exclusivo do caminho código): número vizinho ±2
    // (caso SKY: cliente digita #LM348, estoque é LM347). Exige sufixo
    // EXATO de prefixo LM — nunca chuta prefixo diferente (LM348 ≠ AP348).
    var pedacoNum = codeInfo.numOnly
    var prefixoMsg = codeInfo.fullCode.substring(0, codeInfo.fullCode.length - pedacoNum.length)
    if (prefixoMsg) {
      var nPed = parseInt(pedacoNum, 10)
      if (!isNaN(nPed)) {
        for (var dv2 = -2; dv2 <= 2; dv2++) {
          if (dv2 === 0) continue
          var cand2 = buscarImovelPorCodigo(prefixoMsg + String(nPed + dv2))
          if (cand2) {
            return {
              rec: cand2,
              origem: 'codigo',
              label:
                String(cand2.getString('code') || '') +
                ' — ' +
                String(cand2.getString('title') || ''),
              codigoPedido: codeInfo.fullCode,
              notFound: false,
            }
          }
        }
      }
    }
    // Nada resolvível — mas o cliente CITOU um código: honestidade
    return {
      rec: null,
      origem: 'codigo',
      label: '',
      codigoPedido: codeInfo.fullCode,
      notFound: true,
    }
  }
  return null
}

// --- AG-4: FLUXO DE ATENDIMENTO -----------------------------------------

// Resolve o foco (mensagem atual → continuidade) e devolve o estado
// { focoMsg, focoHist } para o orquestrador decidir.
var resolverFoco = function (cfg) {
  var focoMsg = cfg.incomingCustMsgText ? resolverMensagemParaImovel(cfg.incomingCustMsgText) : null
  var focoHist = null
  if (focoMsg && !focoMsg.rec && !focoMsg.notFound) {
    // CONTINUIDADE: mensagem atual sem citação → herda o foco do histórico
    // do PRÓPRIO CLIENTE (nunca da fala da Bia)
    try {
      var msgCust = $app.findRecordsByFilter(
        'conversations',
        "customer_id = '" + cfg.customerId + "' && sender = 'customer'",
        '-created',
        12,
        0,
      )
      for (var ci = 0; ci < (msgCust ? msgCust.length : 0); ci++) {
        var txtC = String(msgCust[ci].getString('content') || '')
        // Pula a mensagem atual (já avaliada em resolverMensagemParaImovel)
        if (txtC.trim() === String(cfg.incomingCustMsgText || '').trim()) continue
        var resC = resolverMensagemParaImovel(txtC)
        if (resC && !resC.notFound && resC.rec) {
          focoHist = {
            rec: resC.rec,
            origem: 'continuidade',
            label:
              String(resC.rec.getString('code') || '') +
              ' — ' +
              String(resC.rec.getString('title') || ''),
            codigoPedido: resC.codigoPedido,
            notFound: false,
          }
          break
        }
      }
    } catch (_) {}
  }
  return { focoMsg: focoMsg, focoHist: focoHist }
}

// Anti-duplicação por customer_id: se a Bia respondeu há menos de 20s,
// esta execução PULA (2 mensagens juntas = 1 resposta).
var respostaParalelaPendente = function (cfg) {
  try {
    var lastAiDupCheck = $app.findRecordsByFilter(
      'conversations',
      "customer_id = '" + cfg.customerId + "' && sender = 'ai'",
      '-created',
      1,
      0,
    )
    if (lastAiDupCheck.length > 0) {
      var lastAiDupCreated = new Date(lastAiDupCheck[0].getString('created'))
      var aiAgeSec = (Date.now() - lastAiDupCreated.getTime()) / 1000
      if (aiAgeSec >= 0 && aiAgeSec < 20) {
        console.log(
          '[AI_REPLY] [ANTI_DUP] Resposta da Bia criada há ' +
            aiAgeSec.toFixed(1) +
            's para customer=' +
            cfg.customerId +
            ' — pulando resposta paralela (2 mensagens juntas = 1 resposta).',
        )
        return true
      }
    }
  } catch (_) {}
  return false
}

// --- AG-7: FINANCIAMENTO ------------------------------------------------

var classifyFinanciamento = function (lower) {
  if (
    /\b(a\s+vista|[aà]\s*vista|recursos\s+pr[oó]prios|dinheiro)\b/i.test(lower) ||
    lower.includes('pagar a vista') ||
    lower.includes('pagar à vista') ||
    lower.includes('vou pagar a vista') ||
    lower.includes('vou pagar à vista')
  ) {
    return 'À vista (recursos próprios)'
  }
  if (
    /\b(financiad[ao]|financiamento|financiar|carta\s+de\s+cr[eé]dito|fgts|banco|caixa|itau|bradesco|santander)\b/i.test(
      lower,
    )
  ) {
    var pag = 'Financiamento bancário'
    if (lower.includes('fgts')) pag += ' (com uso de FGTS)'
    return pag
  }
  return ''
}

var classifyFinalidade = function (lower) {
  if (
    lower.includes('investir') ||
    lower.includes('investimento') ||
    lower.includes('para investimento') ||
    lower.includes('pra investimento') ||
    lower.includes('rentabilidade') ||
    lower.includes('revenda') ||
    lower.includes('locacao por temporada') ||
    lower.includes('locação por temporada') ||
    lower.includes('airbnb')
  ) {
    return { purpose: 'Compra para Investimento', profile: 'Investidor' }
  }
  if (
    lower.includes('morar') ||
    lower.includes('moradia') ||
    lower.includes('minha família') ||
    lower.includes('minha familia') ||
    lower.includes('para morar') ||
    lower.includes('pra morar')
  ) {
    return { purpose: 'Compra para Moradia', profile: 'Morador' }
  }
  if (lower.includes('compra') || lower.includes('comprar') || lower.includes('adquirir')) {
    return { purpose: 'Compra', profile: '' }
  }
  if (lower.includes('venda') || lower.includes('vender') || lower.includes('anunciar')) {
    return { purpose: 'Venda de imóvel próprio', profile: '' }
  }
  if (lower.includes('permuta') || lower.includes('troca')) {
    return { purpose: 'Permuta / Troca', profile: '' }
  }
  if (lower.includes('aluguel') || lower.includes('locação') || lower.includes('locacao')) {
    return { purpose: 'Locação / Aluguel', profile: '' }
  }
  return { purpose: '', profile: '' }
}

var classifyTipologia = function (text, lower) {
  var typologyParts = []
  if (lower.includes('casa')) typologyParts.push('Casa')
  if (lower.includes('apartamento') || lower.includes('apto')) typologyParts.push('Apartamento')
  if (lower.includes('sobrado')) typologyParts.push('Sobrado')
  if (lower.includes('cobertura')) typologyParts.push('Cobertura')
  if (lower.includes('studio') || lower.includes('kitnet')) typologyParts.push('Studio')

  var suiteMatch =
    text.match(/(\d+)\s*su[ií]tes?/i) ||
    (/tr[eê]s\s+su[ií]tes?/i.test(lower) ? [null, '3'] : null) ||
    (/duas\s+su[ií]tes?/i.test(lower) ? [null, '2'] : null)
  if (suiteMatch) {
    typologyParts.push(suiteMatch[1] + ' suíte(s)')
  }

  var dormMatch =
    text.match(/(\d+)\s*(?:dormit[oó]rios?|quartos?|dorms?)/i) ||
    (/tr[eê]s\s+(?:dorm|quarto)/i.test(lower) ? [null, '3'] : null) ||
    (/dois\s+(?:dorm|quarto)/i.test(lower) ? [null, '2'] : null)
  if (dormMatch && !suiteMatch) {
    typologyParts.push(dormMatch[1] + ' dormitório(s)')
  }
  return typologyParts.join(', ')
}

// --- AG-BASE: BASE INSTITUCIONAL (RAG + frases proibidas) ---------------

var __norm = function (s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c')
    .replace(/á|à|ã|â/g, 'a')
    .replace(/é|ê/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó|ô|õ/g, 'o')
    .replace(/ú/g, 'u')
}

// Palavras que não ajudam a achar a seção certa
var __STOPWORDS =
  ' para com que qual quando onde como sobre este esta isso aquela aquele voce você mais menos muito pouco pode posso poderia ter tenho sao são bem tempo fazer dar disse aqui ali nao não sim tem uma uma ele ela eles elas meu minha seu nossa nosso tudo nada algo por das dos uma esse essa quem qual quais favor obrigado oi ola olá boa tarde noite dia então entao porque pfv porfavor'

// Carrega os documentos institucionais ativos (grupo Geral / Institucional)
var carregarBaseInstitucional = function () {
  var out = []
  try {
    var recs = $app.findRecordsByFilter(
      'ai_knowledge_files',
      "enterprise = 'Geral / Institucional' && is_active = true",
      '-updated',
      50,
      0,
    )
    for (var i = 0; i < recs.length; i++) {
      out.push({
        id: recs[i].id,
        name: String(recs[i].getString('name') || ''),
        text: String(recs[i].getString('extracted_text') || ''),
      })
    }
  } catch (e) {
    console.warn('[AG-BASE] falha ao carregar base institucional: ' + String(e))
  }
  return out
}

// Tokens úteis da pergunta (sem stopwords, >2 chars)
var __tokensPergunta = function (pergunta) {
  var raw = __norm(pergunta)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
  var stop = {}
  var sw = __STOPWORDS.split(/\s+/)
  for (var i = 0; i < sw.length; i++) if (sw[i]) stop[sw[i]] = true
  var tok = []
  var seen = {}
  for (var j = 0; j < raw.length; j++) {
    var w = raw[j]
    if (w.length < 3 || stop[w] || seen[w]) continue
    seen[w] = true
    tok.push(w)
  }
  return tok
}

// Pontua um documento pelos tokens da pergunta
var __pontuar = function (texto, tokens) {
  var t = __norm(texto)
  var score = 0
  for (var i = 0; i < tokens.length; i++) {
    var ocorrencias = t.split(tokens[i]).length - 1
    if (ocorrencias > 0) score += 1 + Math.min(ocorrencias - 1, 3)
  }
  return score
}

// Janela de texto ao redor do melhor token (trecho que entra no prompt)
var __janelaTrecho = function (texto, tokens, maxChars) {
  var t = String(texto || '')
  var n = __norm(t)
  var pos = -1
  for (var i = 0; i < tokens.length && pos === -1; i++) pos = n.indexOf(tokens[i])
  if (pos === -1) pos = 0
  var ini = Math.max(0, pos - 250)
  var fim = Math.min(t.length, ini + (maxChars || 900))
  var trecho = t.substring(ini, fim)
  if (ini > 0) trecho = '...' + trecho
  if (fim < t.length) trecho = trecho + '...'
  return trecho.replace(/\s{2,}/g, ' ').trim()
}

// Bloco de contexto institucional para o prompt da Bia — consultável sem
// imóvel em foco. Devolve '' quando a pergunta não casa com nada.
var contextoInstitucional = function (pergunta) {
  var t = String(pergunta || '').trim()
  if (t.length < 3) return ''
  var tokens = __tokensPergunta(t)
  if (!tokens.length) return ''
  var base = carregarBaseInstitucional()
  if (!base.length) return ''

  var melhor = null
  var melhorScore = 0
  for (var i = 0; i < base.length; i++) {
    var s = __pontuar(base[i].text, tokens)
    if (s > melhorScore) {
      melhorScore = s
      melhor = base[i]
    }
  }
  if (!melhor || melhorScore < 2) return ''

  var bloco =
    'BASE INSTITUCIONAL BIA (documento "' +
    melhor.name +
    '") — trecho consultado. REGRA ANTI-INVENÇÃO: use SÓ o que está no trecho; ' +
    'se a regra/alíquota/base legal da pergunta NÃO estiver no trecho, NÃO invente — diga que vai confirmar com o corretor:\n' +
    __janelaTrecho(melhor.text, tokens, 1000)
  console.log(
    '[AG-BASE] material institucional consultado: doc=' + melhor.name + ' score=' + melhorScore,
  )
  return bloco
}

// Lê as frases proibidas (Seção 4) do documento da base — só linhas reais
// presentes no texto gravado; sem conteúdo, devolve lista vazia (no-op).
var frasesProibidasDaBase = function () {
  var out = []
  var base = carregarBaseInstitucional()
  for (var b = 0; b < base.length; b++) {
    var txt = base[b].text
    var pos = __norm(txt).indexOf('frases proibidas')
    if (pos === -1) continue
    var linhas = txt.substring(pos, Math.min(txt.length, pos + 3000)).split('\n')
    var capturando = false
    for (var i = 0; i < linhas.length; i++) {
      var ln = linhas[i].trim()
      var nl = __norm(ln)
      if (nl.indexOf('frases proibidas') !== -1) {
        capturando = true
        continue
      }
      if (!capturando) continue
      if (!ln) continue
      // nova seção → fim da lista (cabeçalho "N. Título" ou "Seção ...")
      if (nl.indexOf('secao') === 0 || nl.indexOf('seção') === 0) break
      if (/^\d+\.\s/.test(nl)) break
      if (ln.length >= 4 && ln.length <= 200) out.push(ln)
    }
    break
  }
  return out
}

// Remove frases proibidas da resposta final (defesa da Seção 4)
var filtrarFrasesProibidas = function (texto) {
  var t = String(texto || '')
  var frases = frasesProibidasDaBase()
  if (!frases.length || !t) return t
  for (var i = 0; i < frases.length; i++) {
    var f = frases[i]
    while (true) {
      var pos = __norm(t).indexOf(__norm(f))
      if (pos === -1) break
      t = (t.substring(0, pos) + t.substring(pos + f.length)).trim()
    }
  }
  return t
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*([.!?]|$)/g, '$1')
    .trim()
}

// --- ORQUESTRADOR (trigger) ---------------------------------------------
console.log('[AI_REPLY] file loaded — motor consolidado (inline, sem require local)')

onRecordAfterCreateSuccess(function (e) {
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
    if (respostaParalelaPendente({ customerId: customerId })) return e.next()

    // AG-2 + AG-4: foco do atendimento (mensagem atual → continuidade do histórico)
    var foco = resolverFoco({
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
    var fin = classifyFinanciamento(lower)
    var finalidade = classifyFinalidade(lower)
    var tipologia = classifyTipologia(incoming, lower)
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
    // alertas/qualificação/35 Q&A) — funciona SEM imóvel em foco.
    var baseCtx = contextoInstitucional(incoming)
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
    var textoFinal = filtrarFrasesProibidas(sanitizeAiResponse(resposta))
    if (!textoFinal) {
      console.error('[AI_REPLY][FATAL] resposta vazia após sanitização — sem envio')
      return e.next()
    }

    // ENVIO: WhatsApp Cloud API (porta viva) + gravação da conversa
    var token = String($os.getenv('META_WHATSAPP_TOKEN') || '')
    var phoneId = String($os.getenv('META_WHATSAPP_PHONE_NUMBER_ID') || '')
    var canal = String(e.record.getString('channel') || 'whatsapp')
    if (canal === 'whatsapp' && token && phoneId && customerId) {
      var cust = safeFindRecordById('customers', customerId)
      if (cust) {
        var toDigits = normalizeMetaDigits(cust.getString('phone') || '')
        var sendRes = sendWhatsappText(token, phoneId, toDigits, textoFinal)
        var sendOk = !!(sendRes && sendRes.statusCode >= 200 && sendRes.statusCode < 300)
        if (!sendOk) {
          console.error('[AI_REPLY][ENVIO] falha status=' + (sendRes ? sendRes.statusCode : 'none'))
        } else {
          logSystem(userId, 'bia_envio', 'Resposta enviada para ' + toDigits, textoFinal)
        }
      } else {
        console.error('[AI_REPLY][ENVIO] customer não encontrado: ' + customerId)
      }
    } else if (canal !== 'whatsapp') {
      console.log('[AI_REPLY][ENVIO] canal não-WhatsApp (' + canal + '): resposta só registrada')
    }

    // grava a resposta da Bia na conversa (mesma porta de sempre)
    saveAiConversation(userId, customerId, textoFinal, canal)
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
      var res = callMetaWithRetry(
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
