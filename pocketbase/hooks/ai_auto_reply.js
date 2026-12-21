// =====================================================================
// MOTOR DA BIA — ai_auto_reply.js (TUDO INLINE — correção v0.0.2015)
// ---------------------------------------------------------------------
// VALIDAÇÃO v0.0.2015: deploy aceito pela JSVM sem Hook scoping error —
// a versão inline v0.0.2014 passou a carga de hooks do PocketBase.
//
// RAIZ DO PROBLEMA ("Bia muda"): require de módulo local NUNCA funcionou
// em runtime nesta JSVM (prova v0.0.1987 gravada em
// meta_whatsapp_campaign_send.js: "GoError: Invalid module" — NENHUM
// require de módulo local funciona, só require('crypto')). As versões
// v0.0.2010/2012 usavam require('./bia/mod_*.js') DENTRO do callback —
// passa na validação de deploy, mas explode na 1ª mensagem real: o motor
// morre em silêncio antes do primeiro log e a Bia não responde ninguém.
//
// CORREÇÃO: TODA a lógica (AG-1 utilitários, AG-2 imóvel em foco, AG-4
// fluxo, AG-7 financiamento, AG-BASE institucional) vive INLINE dentro
// do próprio callback — nada em nível de topo (exigência da JSVM: top-
// level não é acessível em callbacks), nada de require de módulo local.
// Os arquivos pocketbase/hooks/bia/mod_*.js permanecem no repo como
// referência/documentação dos agentes, mas NÃO são mais requeridos.
// Gatilho idêntico ao de produção (sem tag de coleção; mensagens não-
// conversa saem pelo filtro de sender). Nada de régua/anúncios/Uazapi
///bia_cerebro aqui.
//
// v0.0.2017 — "Bia muda" (2ª rodada): o motor carregava o PRIMEIRO
// registro de users por -created, que passou a ser o "Revisão Meta"
// (imbon6p9h5yyo0d, registro de teste SEM token WhatsApp) — o motor
// ficava sem token/phone_id e o envio morria em silêncio (sem nem log).
// CORREÇÃO: preferir SEMPRE o usuário que tem a porta WhatsApp viva
// (meta_whatsapp_access_token + meta_whatsapp_phone_number_id); e o
// envio pulado agora LOGA o motivo (antes era silêncio total).
//
// v0.0.2018 — "Bia muda" (3ª rodada): logs de produção 10:23-10:24 mostram
// [AG1][SEND] status=400 no WhatsApp enquanto o IG responde 200. Causa: o
// envio WhatsApp lia o app secret SÓ do ambiente (META_APP_SECRET, inexistente)
// e saía SEM appsecret_proof — a Meta recusa (code 100). Corrigido: o proof
// usa a MESMA fonte do caminho IG (user.meta_app_secret → user.meta_instagram_
// app_secret → env) e toda falha loga o CORPO da resposta da Meta.
//
// v0.0.2022 — AUDITORIA FECHADA (3 entregas do dono):
// 1. AG-3 (Consultor de Estoque) LIGADO: busca determinística no portfólio
//    (properties) por empreendimento/bairro/código citado na mensagem do
//    cliente (ex. "ski da Agronômica" → acha o SKY LM347) e injeta os dados
//    REAIS do registro no prompt (diretriz 2-C.1: cotar ANTES do link).
// 2. AG-6 (Promessa de Retorno) RECONSTRUÍDO: quando a resposta da Bia
//    promete verificar/confirmar e retornar, o dono recebe um aviso no
//    WhatsApp APÓS o envio, SEM pausa da Bia, com dedup de 24h por cliente
//    (app_controls promessa_retorno_dedup + chaves promessa_retorno_<wa>).
//    Log: system_logs type=bia_promessa_retorno (reconstrói a v0.0.1989).
// Ambos são 100% INLINE no callback — prova v0.0.1987/v0.0.2019: NENHUM
// require de módulo local funciona nesta JSVM (GoError: Invalid module),
// em qualquer posição do hook. bia_ag3_estoque.js e bia_ag6_promessa.js
// ficam no repo SÓ como documentação do contrato, nunca requeridos.
//
// v0.0.2023 — 3 ajustes cirúrgicos (conversa real 21/12, SKY LM347):
// 1. ANDAR INTEIRO: AG-3 injeta o campo features do imóvel (ex. SKY: "Apenas
//    2 apartamentos por andar") e, detectado o pedido (andar inteiro/piso),
//    manda a Bia explicar a combinação de unidades como condição ESPECIAL
//    (valores confirmados com o corretor) em vez de listar só unidades.
// 2. PREÇO SEM CENTAVOS: _brl omite ",00"/",74" quando o centavo é zero no
//    padrão pedido (aritmética, NUNCA toLocaleString — JSVM sem Intl: RangeError).
//    AG-3 prefere preço do campo numérico (price) formatado por _brl em vez de
//    price_formatted (que trazia "R$ 3.138.863,74" com centavos).
// 3. PROMESSA SEM DADO (AG-6): novos padrões detectam "não tenho o valor/
//    preço/condição/informação" na resposta — sem dado no banco a Bia promete
//    retorno e o dono 5548999728050 é avisado (dedup 24h já existente).
//
// v0.0.2024 — PAINEL "COMO A BIA PENSA": gravação mínima de log estruturado
//    (system_logs type=bia_trilha, payload JSON) ao FINAL do fluxo, com o
//    trilho por agente daquela mensagem (AG-1/2/3/4/7/BASE/6 → resposta).
//    SOMENTE OBSERVAÇÃO: fica dentro de try/catch próprio, nunca altera
//    decisão, envio, régua ou fluxo — o motor segue idêntico se falhar.
//
// v0.0.2026 — "A TABELA DO SKI" (conversa real 21/12 16:06-16:07, cliente
//    3mrtjfj937xyzrx). 2 falhas provadas em logs + trilhas:
//    1. AG-3 normalizava errado: __ag3Normaliza só tirava acentos COMBINING
//       (ç/á/ô não são combining) — "lançamento" virava token "amento" (log
//       16:07:32: termo="amento" imoveis=3) e "ski" (3 letras) caía no filtro
//       de tamanho. CORREÇÃO: normalização completa (ç→c, vogais acentuadas),
//       whitelist "ski"/"sky" no filtro de tamanho e alias ski≈sky.
//       TABELA: quando a busca casa um imóvel, injeta também a tabela de
//       preços de ai_knowledge_files vinculada por property_id (SKY =
//       registro ij22wly4mhzmkbu → jzf6ahtwcfr2we7).
//    2. AG-BASE injetava ITBI numa pergunta de preço ("A tabela do ski" →
//       resposta de ITBI, log 16:06:55 score=2 por "tabela"). CORREÇÃO:
//       pergunta de preço/tabela de empreendimento NOMEADO não recebe bloco
//       institucional — só entra quando a pergunta é de imposto/documentação/
//       município.
//    NADA MAIS TOCADO: envio '?'+proof, janela 24h, anti-dup, régua, AG-6
//    (promessa de retorno) e trilha __gravaTrilhaBia intactos.
//
// v0.0.2029 — "AINDA NÃO ACHA A TABELA DO SKI" (conversa real 21/12 16:06,
//    16:07 e 22:03, cliente 3mrtjfj937xyzrx). 2 falhas residuais provadas:
//    1. AG-2 só resolvia imóvel por URL ou CÓDIGO — nunca por NOME ("ski",
//       "sky", "agronômica"). CORREÇÃO: novo ramo (c) em
//       resolverMensagemParaImovel: tokens da mensagem (mesma normalização
//       do AG-3 — acento/caça ski≈sky) contra título/bairro/código; vira
//       foco SÓ quando a busca é ÚNICA (1 resultado) — ambígua não vira
//       foco nem "não achado". Palavras genéricas (andar, piso, vista,
//       suíte, quarto, vaga, obtem...) são filtradas nesse ramo para não
//       roubar o foco.
//    2. CONTINUIDADE era código morto: o ramo do histórico só rodava com
//       focoMsg sem rec e sem notFound (impossível). Cliente dizendo só
//       "Ola já tens a tabela" perdia o imóvel em foco e a Bia inventava
//       "região do Estreito". CORREÇÃO: resolverFoco agora varre as
//       últimas 12 mensagens do PRÓPRIO cliente em janela de 24h e usa a
//       MAIS RECENTE que resolva para um imóvel (origem 'continuidade').
//    3. AG-BASE: o bloco institucional agora também é suprimido quando há
//       IMÓVEL EM FOCO (mesmo sem AG-3 ter casado token) em pergunta de
//       preço/tabela — com carve-out: pergunta fiscal explícita (ITBI,
//       IPTU, escritura, imposto...) CONTINUA recebendo o bloco.
//    NADA MAIS TOCADO: envio '?'+proof, janela 24h, anti-dup, régua, AG-6
//    (promessa de retorno), bia_cerebro e trilha __gravaTrilhaBia intactos.
// =====================================================================

onRecordAfterCreateSuccess(function (e) {
  // ---------------------------------------------------------------
  // AG-1 — UTILITÁRIOS (inline)
  // ---------------------------------------------------------------

  // Formata número como R$ por aritmética (NUNCA toLocaleString — JSVM sem Intl)
  // v0.0.2023: sem centavos quando são zero (padrão do dono) — R$ 3.138.863,00
  // sai "R$ 3.138.863". Formatação 100% aritmética (Intl não existe na JSVM).
  function _brl(v) {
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
    if (n % 100 === 0) return (neg ? '-R$ ' : 'R$ ') + inteiro + mil
    return (neg ? '-R$ ' : 'R$ ') + inteiro + mil + ',' + cents
  }

  // Busca registro por id sem explodir quando id é vazio/inválido
  function safeFindRecordById(collection, id) {
    try {
      if (!id) return null
      return $app.findRecordById(collection, id)
    } catch (_) {
      return null
    }
  }

  // Log padronizado em system_logs (nunca fatal)
  function logSystem(userId, type, message, details) {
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

  // Chamada HTTP com retry (429/5xx, backoff curto)
  function callMetaWithRetry(url, method, headers, body) {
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
      var spin = Date.now() + 800 * (attempt + 1)
      while (Date.now() < spin) {}
    }
    return res
  }

  // appsecret_proof (defesa do token Meta); sem secret, devolve ''.
  // v0.0.2018 ("Bia muda", 3ª rodada): a Meta RECUSA chamada de servidor sem
  // appsecret_proof (code 100 / 400). O envio IG (que responde 200) usa o
  // MESMO mecanismo: secret vem PRIMEIRO do registro do usuário
  // (meta_app_secret → meta_instagram_app_secret) e só depois do ambiente.
  // O envio WhatsApp aqui antes lia SÓ $os.getenv('META_APP_SECRET'), que
  // não existe nesta instância (list_secrets) — o proof saía vazio, a Graph
  // API devolvia 400 e a Bia ficava muda. Fonte única com o caminho IG.
  function metaWhatsappProofParam(token, userRecord) {
    try {
      var secret = ''
      try {
        secret = ((userRecord && userRecord.getString('meta_app_secret')) || '').trim()
      } catch (_) {}
      if (!secret) {
        try {
          secret = ((userRecord && userRecord.getString('meta_instagram_app_secret')) || '').trim()
        } catch (_) {}
      }
      if (!secret) secret = String($os.getenv('META_APP_SECRET') || '').trim()
      if (!secret) secret = String($os.getenv('META_INSTAGRAM_APP_SECRET') || '').trim()
      if (!secret || !token) {
        console.error(
          '[AG1][PROOF] app secret indisponível em nenhuma fonte — envio vai SEM appsecret_proof (Meta recusa com 400)',
        )
        return ''
      }
      var proof = ''
      try {
        proof = $security.hs256(String(token), String(secret))
      } catch (hsErr) {
        console.error('[AG1][PROOF] falha ao calcular hs256: ' + String(hsErr))
        return ''
      }
      if (!proof) return ''
      // URL base /messages NÃO tem query string — separador '?', nunca '&'
      // (o '&' gerava .../messages&appsecret_proof=..., URL malformada e a
      // Meta ignorava o parâmetro — erro 400 code=100; rito IG v0.0.1456).
      return '?appsecret_proof=' + proof
    } catch (proofOuter) {
      console.error('[AG1][PROOF] erro: ' + String(proofOuter))
      return ''
    }
  }

  // Sanitização da resposta da IA — Constituição v7.3: ZERO telefones literais
  function sanitizeAiResponse(text) {
    var t = String(text || '').trim()
    if (!t) return ''
    t = t.replace(/```[\s\S]*?```/g, '').trim()
    t = t.replace(
      /(\+?55)?\s*\(?\s*0?\s*4?8?\s*\)?\s*9?\s*9?9?7?2?[\s\-]?\d{4}[\s\-]?\d{0,4}/g,
      function (m) {
        var digits = m.replace(/\D/g, '')
        if (digits.length >= 10 && digits.length <= 13) return ''
        return m
      },
    )
    t = t.replace(/99972[\s\-]?8050/g, '').replace(/999728050/g, '')
    t = t
      .replace(/,\s*([.!?]|$)/g, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim()
    t = t.replace(/[,:\-–—]+\s*$/, '').trim()
    return t
  }

  // Envia texto WhatsApp via Cloud API (mesma porta das rotas vivas).
  // v0.0.2018: SEMPRE anexa appsecret_proof do secret do usuário (fonte
  // idêntica ao caminho IG) e LOGA O CORPO EXATO da resposta da Meta em
  // qualquer falha — nunca mais erro 400 sem motivo visível.
  function corpoRespostaMeta(res) {
    var raw = res && res.body !== undefined ? res.body : res && res.raw
    if (!raw) return ''
    if (typeof raw === 'string') return raw.substring(0, 1200)
    try {
      // JSVM devolve o corpo como array de bytes — decodificar para texto legível
      var s = ''
      for (var i = 0; i < raw.length; i++) s += String.fromCharCode(raw[i])
      return s.substring(0, 1200)
    } catch (_) {}
    return String(raw).substring(0, 1200)
  }

  function sendWhatsappText(token, phoneId, toDigits, text, userRecord) {
    if (!token || !phoneId || !toDigits || !text) return null
    var sendUrl =
      'https://graph.facebook.com/v21.0/' +
      phoneId +
      '/messages' +
      metaWhatsappProofParam(token, userRecord)
    console.log(
      '[AG1][SEND] url=' +
        sendUrl.replace(/appsecret_proof=[^&]+/, 'appsecret_proof=***') +
        ' to=' +
        String(toDigits).replace(/(\d{2})\d{5}(\d{4})/, '$1*****$2'),
    )
    var res = callMetaWithRetry(
      sendUrl,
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
    if (!ok) {
      console.error(
        '[AG1][SEND][ERRO_CORPO] status=' +
          (res ? res.statusCode : 'none') +
          ' body=' +
          corpoRespostaMeta(res),
      )
    }
    return res
  }

  // Normaliza telefone do cliente para formato Meta (55 + DDD + número)
  function normalizeMetaDigits(phoneRaw) {
    var digits = String(phoneRaw || '').replace(/\D/g, '')
    if (digits.length === 10 || digits.length === 11) digits = '55' + digits
    return digits
  }

  // Grava mensagem de conversa (sender='ai')
  function saveAiConversation(userId, customerId, content, channel) {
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

  // ---------------------------------------------------------------
  // AG-2 — IMÓVEL EM FOCO (inline)
  // ---------------------------------------------------------------

  function __normSemAcento(s) {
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

  // Extrai { num, slug } de URL de imóvel citada pelo cliente
  function extrairUrlImovel(texto) {
    var t = String(texto || '')
    var res = { num: '', slug: '' }
    var urls = t.match(/https?:\/\/[^\s)\>"'`]+/gi) || []
    for (var i = 0; i < urls.length; i++) {
      var m = urls[i].match(/\/(?:imovel\/)?(\d{2,6})(?:\/([a-z0-9\-]+))?/i)
      if (m) {
        res.num = m[1]
        res.slug = m[2] || ''
        return res
      }
    }
    var slugM = t.match(/\b([a-z0-9]+(?:-[a-z0-9]+){1,5})\b/i)
    if (slugM && slugM[1].indexOf('-') !== -1) res.slug = slugM[1].toLowerCase()
    return res
  }

  // Extrai { fullCode, numOnly } de código citado ("#LM348", "imóvel 343")
  function extractExplicitPropertyCode(texto) {
    var t = String(texto || '').trim()
    if (!t) return null
    var m = t.match(/\b([A-Z]{2})(\d{2,4})\b/i)
    if (m) return { fullCode: (m[1] + m[2]).toUpperCase(), numOnly: m[2] }
    var m2 = t.match(/\b(?:im[oó]vel|c[oó]digo|unidade|apto|apartamento)\s*#?\s*(\d{2,4})\b/i)
    if (m2) return { fullCode: m2[1], numOnly: m2[1] }
    return null
  }

  // Confirma que o NOME do imóvel casa EXATAMENTE com o slug citado
  function nomeExatoMatch(recProps, slugTexto) {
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

  function buscarImovelPorCodigo(codigo) {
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

  // Resolve UMA mensagem do cliente para imóvel do estoque. Retorna
  // { rec, origem, label, codigoPedido, notFound }.
  function resolverMensagemParaImovel(texto) {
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
          // código vizinho ±2, SÓ quando o slug casa com o nome do vizinho.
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
            String(recUrl.getString('code') || '') +
            ' — ' +
            String(recUrl.getString('title') || ''),
          codigoPedido: urlInfo.num || urlInfo.slug,
          notFound: false,
        }
      }
      return {
        rec: null,
        origem: 'url',
        label: '',
        codigoPedido: urlInfo.num || urlInfo.slug,
        notFound: true,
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
      // ÚLTIMO recurso: número vizinho ±2 com MESMO prefixo (LM348 → LM347)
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
      return {
        rec: null,
        origem: 'codigo',
        label: '',
        codigoPedido: codeInfo.fullCode,
        notFound: true,
      }
    }

    // (c) v0.0.2029 — Nome do empreendimento citado ("a tabela do ski",
    //     "lançamento do ski da agronômica"). Mesma normalização do AG-3
    //     (acento/caixa + alias ski≈sky). SÓ vira foco quando a busca é
    //     ÚNICA — resultado ambíguo não vira foco nem "não achado".
    var recNome = __ag3ImovelUnicoPorNome(t)
    if (recNome) {
      return {
        rec: recNome,
        origem: 'nome',
        label:
          String(recNome.getString('code') || '') +
          ' — ' +
          String(recNome.getString('title') || ''),
        codigoPedido: '',
        notFound: false,
      }
    }
    return null
  }

  // ---------------------------------------------------------------
  // AG-4 — FLUXO DE ATENDIMENTO (inline)
  // ---------------------------------------------------------------

  // v0.0.2029 — busca por NOME do empreendimento (AG-2): tokens da mensagem
  // (mesma normalização do AG-3: acento/caixa + alias ski≈sky) contra título/
  // bairro/código. Vira foco SÓ quando o resultado é ÚNICO (1 imóvel) — busca
  // ambígua devolve null (não vira foco, não vira "não achado"). Palavras
  // genéricas de imóvel são descartadas para não roubar o foco.
  function __ag3ImovelUnicoPorNome(texto) {
    try {
      var tokens = __ag3TokensDaMensagem(texto)
      if (!tokens.length) return null
      var achado = null
      for (var i = 0; i < tokens.length; i++) {
        var recs = __ag3BuscarPorTermo(tokens[i])
        if (recs && recs.length === 1) {
          achado = recs[0]
          break
        }
        if (recs && recs.length > 1) {
          // ambíguo: só aceita se TODOS os resultados forem o mesmo código
          var mesmo = true
          for (var r = 1; r < recs.length; r++) {
            if (
              String(recs[r].getString('code') || '') !== String(recs[0].getString('code') || '')
            ) {
              mesmo = false
              break
            }
          }
          if (mesmo) {
            achado = recs[0]
            break
          }
        }
      }
      return achado || null
    } catch (_) {
      return null
    }
  }

  // Foco: mensagem atual → continuidade do histórico do PRÓPRIO CLIENTE.
  // v0.0.2029: a continuidade rodava num ramo morto (focoMsg sem rec e sem
  // notFound é impossível). Agora: quando a mensagem ATUAL não nomeia imóvel
  // (focoMsg null — ex. "Ola já tens a tabela"), varre as últimas 12
  // mensagens do cliente (janela de 24h) e usa a MAIS RECENTE que resolva
  // para um imóvel — assim o foco sobrevive a "já tens a tabela?".
  function resolverFoco(cfg) {
    var focoMsg = cfg.incomingCustMsgText
      ? resolverMensagemParaImovel(cfg.incomingCustMsgText)
      : null
    var focoHist = null
    if (!focoMsg && cfg.customerId) {
      var limite24h = Date.now() - 24 * 60 * 60 * 1000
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
          if (txtC.trim() === String(cfg.incomingCustMsgText || '').trim()) continue
          // janela de 24h: mensagem antiga demais não define foco
          try {
            var dC = new Date(String(msgCust[ci].getString('created') || ''))
            if (dC.getTime && dC.getTime() < limite24h) continue
          } catch (_) {}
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

  // Anti-dup: resposta da Bia há menos de 20s → pula (2 msgs = 1 resposta)
  function respostaParalelaPendente(cfg) {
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
        if (aiAgeSec >= 0 && aiAgeSec < 20) return true
      }
    } catch (_) {}
    return false
  }

  // ---------------------------------------------------------------
  // AG-7 — FINANCIAMENTO / CLASSIFICAÇÃO DO LEAD (inline)
  // ---------------------------------------------------------------

  function classifyFinanciamento(lower) {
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

  function classifyFinalidade(lower) {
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

  function classifyTipologia(text, lower) {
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
    if (suiteMatch) typologyParts.push(suiteMatch[1] + ' suíte(s)')
    var dormMatch =
      text.match(/(\d+)\s*(?:dormit[oó]rios?|quartos?|dorms?)/i) ||
      (/tr[eê]s\s+(?:dorm|quarto)/i.test(lower) ? [null, '3'] : null) ||
      (/dois\s+(?:dorm|quarto)/i.test(lower) ? [null, '2'] : null)
    if (dormMatch && !suiteMatch) typologyParts.push(dormMatch[1] + ' dormitório(s)')
    return typologyParts.join(', ')
  }

  // ---------------------------------------------------------------
  // AG-BASE — BASE INSTITUCIONAL (inline, consultável sem imóvel em foco)
  // ---------------------------------------------------------------

  function __normBase(s) {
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

  var __STOPWORDS =
    ' para com que qual quando onde como sobre este esta isso aquela aquele voce você mais menos muito pouco pode posso poderia ter tenho sao são bem tempo fazer dar disse aqui ali nao não sim tem uma uma ele ela eles elas meu minha seu nossa nosso tudo nada algo por das dos uma esse essa quem qual quais favor obrigado oi ola olá boa tarde noite dia então entao porque pfv porfavor'

  function carregarBaseInstitucional() {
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
    } catch (e2) {
      console.warn('[AG-BASE] falha ao carregar base institucional: ' + String(e2))
    }
    return out
  }

  function __tokensPergunta(pergunta) {
    var raw = __normBase(pergunta)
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

  function __pontuar(texto, tokens) {
    var t = __normBase(texto)
    var score = 0
    for (var i = 0; i < tokens.length; i++) {
      var ocorrencias = t.split(tokens[i]).length - 1
      if (ocorrencias > 0) score += 1 + Math.min(ocorrencias - 1, 3)
    }
    return score
  }

  function __janelaTrecho(texto, tokens, maxChars) {
    var t = String(texto || '')
    var n = __normBase(t)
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

  function contextoInstitucional(pergunta) {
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

  // Frases proibidas (Seção 4/6) do documento da base — só linhas reais
  function frasesProibidasDaBase() {
    var out = []
    var base = carregarBaseInstitucional()
    for (var b = 0; b < base.length; b++) {
      var txt = base[b].text
      var pos = __normBase(txt).indexOf('frases proibidas')
      if (pos === -1) continue
      var linhas = txt.substring(pos, Math.min(txt.length, pos + 3000)).split('\n')
      var capturando = false
      for (var i = 0; i < linhas.length; i++) {
        var ln = linhas[i].trim()
        var nl = __normBase(ln)
        if (nl.indexOf('frases proibidas') !== -1) {
          capturando = true
          continue
        }
        if (!capturando) continue
        if (!ln) continue
        if (nl.indexOf('secao') === 0 || nl.indexOf('seção') === 0) break
        if (/^\d+\.\s/.test(nl)) break
        if (ln.length >= 4 && ln.length <= 200) out.push(ln)
      }
      break
    }
    return out
  }

  function filtrarFrasesProibidas(texto) {
    var t = String(texto || '')
    var frases = frasesProibidasDaBase()
    if (!frases.length || !t) return t
    for (var i = 0; i < frases.length; i++) {
      var f = frases[i]
      while (true) {
        var pos = __normBase(t).indexOf(__normBase(f))
        if (pos === -1) break
        t = (t.substring(0, pos) + t.substring(pos + f.length)).trim()
      }
    }
    return t
      .replace(/\s{2,}/g, ' ')
      .replace(/,\s*([.!?]|$)/g, '$1')
      .trim()
  }

  // ---------------------------------------------------------------
  // AG-3 — CONSULTOR DE ESTOQUE (inline, v0.0.2022)
  // Busca determinística no portfólio (properties) por empreendimento/
  // bairro/código citado na mensagem do cliente. Nada de LLM: filtro SQL
  // direto, o dado que volta é cópia do registro (anti-invenção §9).
  // ---------------------------------------------------------------

  // v0.0.2026: ç e vogais acentuadas NÃO são combining marks — o range
  // [\u0300-\u036f] não as alcança e "lançamento" virava "lan amento"
  // (token "amento" casava com apartamentos errados — log 16:07:32).
  function __ag3Normaliza(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/ç/g, 'c')
      .replace(/á|à|ã|â/g, 'a')
      .replace(/é|ê/g, 'e')
      .replace(/í/g, 'i')
      .replace(/ó|ô|õ/g, 'o')
      .replace(/ú/g, 'u')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function __ag3TokensDaMensagem(msg) {
    // Stopwords locais (JSVM sem require): lugares/tipologias/genéricos
    var stop = {}
    var sw =
      'quero procuro gostaria tem temos qual quais quanto quanta custa valor preco precos tabela orcamento apartamento apartamentos casa cobertura imovel imoveis lancamento empreendimento bairro cidade florianopolis sao jose palhoca biguacu praia perto voce voces ola bom dia tarde noite obrigado favor me de do da dos das em no na com um uma the aqui mais sobre interesse condicoes entrada parcelas financiamento quero'
    var swA = sw.split(' ')
    for (var i = 0; i < swA.length; i++) if (swA[i]) stop[swA[i]] = true
    var palavras = __ag3Normaliza(msg).split(' ')
    var tokens = []
    var seen = {}
    for (var j = 0; j < palavras.length; j++) {
      var w = palavras[j]
      // v0.0.2026: "ski" tem 3 letras mas é NOME do SKY Agronômica — whitelist
      if ((w.length < 4 && w !== 'ski' && w !== 'sky') || stop[w] || seen[w]) continue
      if (/^\d+$/.test(w)) continue
      seen[w] = true
      tokens.push(w)
    }
    // v0.0.2026 — tolerância de grafia: cliente escreve "ski", banco tem "SKY"
    var aliasAg3 = { ski: 'sky', sky: 'ski' }
    for (var a = 0; a < tokens.length; a++) {
      var al = aliasAg3[tokens[a]]
      if (al && !seen[al]) {
        seen[al] = true
        tokens.push(al)
      }
    }
    return tokens
  }

  // Busca por UM token (empreendimento/bairro/nome) no portfólio ativo
  function __ag3BuscarPorTermo(termo) {
    var achados = []
    try {
      // 1) título — nome do empreendimento ("sky", "opus", "agronomica")
      achados = $app.findRecordsByFilter(
        'properties',
        'is_active = true && title ~ {:t}',
        '-price',
        6,
        0,
        { t: termo },
      )
      if (achados.length === 0) {
        // 2) bairro
        achados = $app.findRecordsByFilter(
          'properties',
          'is_active = true && neighborhood ~ {:t}',
          '-price',
          6,
          0,
          { t: termo },
        )
      }
      if (achados.length === 0) {
        // 3) código (ex: "lm347")
        achados = $app.findRecordsByFilter(
          'properties',
          'is_active = true && code ~ {:t}',
          '-price',
          6,
          0,
          { t: termo },
        )
      }
    } catch (_) {
      return []
    }
    return achados
  }

  // features cruas do registro (campo json — getString volta o texto cru; JSVM
  // quebra record.get() de json em stringify/parse, então só texto)
  function __ag3FeaturesCruas(rec) {
    try {
      var s = String(rec.getString('features') || '')
      if (s.trim()) return s
    } catch (_) {}
    try {
      return String(rec.get('features') || '')
    } catch (_) {
      return ''
    }
  }

  // Reduz a lista de features ao que interessa ao pedido atual (v0.0.2023):
  // pediu andar inteiro/piso → prioriza linhas "por andar"/piso; senão mostra
  // as primeiras características como contexto. Texto cru do json: aspas.
  function __ag3FeaturesRelevantes(featuresRaw, andarInteiro) {
    var raw = String(featuresRaw || '')
    if (!raw.trim()) return ''
    var lista = []
    try {
      var tmp = raw.replace(/^\s*\[/, '').replace(/\]\s*$/, '')
      var parts = tmp.split('","')
      for (var i = 0; i < parts.length; i++) {
        var s = parts[i].replace(/^\s*"/, '').replace(/"\s*$/, '').trim()
        if (s) lista.push(s)
      }
    } catch (_) {
      lista = [raw]
    }
    var alvo = andarInteiro ? /andar|piso/i : null
    var out = []
    for (var j = 0; j < lista.length; j++) {
      if (!alvo || alvo.test(lista[j])) out.push(lista[j])
    }
    if (!out.length) out = lista
    return out.slice(0, 8).join(' | ')
  }

  // Pedido de ANDAR INTEIRO/PISO (v0.0.2023): condição especial do AG-3 —
  // a resposta usa a característica "por andar" e confirma valores com o corretor
  function __ag3AndarInteiro(msg) {
    return /andar\s*inteiro|piso\s*inteiro|andar\s+todo|piso\s+todo|um\s+andar|andares?\s+combinad|combinar\s+unidades|unidades?\s+combinad/.test(
      __normSemAcento(msg),
    )
  }

  // v0.0.2026 — Tabela de preços do empreendimento: ai_knowledge_files
  // vinculado por property_id (SKY Agronômica = registro ij22wly4mhzmkbu →
  // propriedade jzf6ahtwcfr2we7). Devolve { nome, bloco } ou null.
  function __ag3TabelaPrecoTexto(propId) {
    try {
      if (!propId) return null
      var tabs = $app.findRecordsByFilter(
        'ai_knowledge_files',
        'property_id = {:pid} && is_active = true',
        '-updated',
        1,
        0,
        { pid: propId },
      )
      if (!tabs || tabs.length === 0) return null
      var nome = String(tabs[0].getString('name') || 'tabela de preços')
      var txt = String(tabs[0].getString('extracted_text') || '').trim()
      if (!txt) return null
      var bloco =
        '=== TABELA DE PREÇOS DO EMPREENDIMENTO (documento "' +
        nome +
        '") — AG-3 ===\n' +
        'Valores REAIS do documento. Use ao cotar — nunca invente preço.\n' +
        txt.substring(0, 1800) +
        '\n=== FIM DA TABELA ==='
      return { nome: nome, bloco: bloco }
    } catch (_) {
      return null
    }
  }

  // v0.0.2027 — Link oficial do imóvel (landing pública com a tabela acoplada):
  // {PUBLIC_SITE_URL}/imovel/{prop_id} — gerada por imóvel, SEMPRE a partir do
  // prop_id (nunca da url externa ConectaImob, que segue intacta no campo url).
  function __ag3LinkOficial(propId) {
    if (!propId) return ''
    var base = String($os.getenv('PUBLIC_SITE_URL') || '').replace(/\/+$/, '')
    if (!base) base = 'https://brfiacrminteligente.goskip.app'
    return base + '/imovel/' + String(propId)
  }

  function __ag3MontarInjecao(imoveis, termo) {
    if (!imoveis || imoveis.length === 0) return ''
    var linhas = [
      '=== IMOVEL(IS) ENCONTRADO(S) NO PORTFÓLIO (busca por "' + termo + '") — AG-3 ===',
      'DADOS REAIS DO BANCO. Use EXATAMENTE esses valores ao cotar — nunca invente.',
      'DIRETRIZ 2-C.1: cotar (nome, código, preço, bairro/característica) ANTES de mandar o link; link só depois da cotação.',
      'LINK OFICIAL DO IMÓVEL (obrigatório após a cotação): quando existir "Link oficial" abaixo, use SEMPRE esse link na resposta (é a página com a tabela de valores). Nunca use outro.',
      '',
    ]
    for (var i = 0; i < imoveis.length; i++) {
      var im = imoveis[i]
      var l =
        i +
        1 +
        ') ' +
        im.titulo +
        '\n' +
        '   Código: ' +
        im.codigo +
        ' | ' +
        im.tipo +
        (im.transacao ? ' (' + im.transacao + ')' : '') +
        '\n' +
        '   Local: ' +
        (im.bairro || '') +
        (im.cidade ? ' — ' + im.cidade : '') +
        '\n' +
        '   Valor: ' +
        (im.preco_txt || 'sob consulta') +
        '\n' +
        '   Configuração: ' +
        (im.dorms > 0 ? im.dorms + ' dorm(s)' : '') +
        (im.suites > 0 ? ', ' + im.suites + ' suíte(s)' : '') +
        (im.vagas > 0 ? ', ' + im.vagas + ' vaga(s)' : '') +
        (im.area > 0 ? ', ' + im.area + ' m² privativos' : '') +
        '\n' +
        (im.features_txt ? '   Características: ' + im.features_txt + '\n' : '') +
        (im.url ? '   Link: ' + im.url + '\n' : '') +
        (im.prop_id
          ? '   Link oficial do imóvel (com a tabela): ' + __ag3LinkOficial(im.prop_id) + '\n'
          : '')
      linhas.push(l)
    }
    // v0.0.2023 — ANDAR INTEIRO/PISO: condição especial, valores com o corretor
    if (imoveis[0] && imoveis[0].features_txt && imoveis[0].andar_inteiro) {
      linhas.push(
        'PEDIDO DE ANDAR INTEIRO/PISO detectado: use a característica "por andar" acima (ex.: 2 apartamentos por andar) ' +
          'para explicar que é possível combinar unidades no mesmo andar (andar inteiro). É condição ESPECIAL: ' +
          'os valores exatos dessa combinação devem ser confirmados com o corretor — nunca invente valores; ' +
          'diga que confirma e retorna.',
      )
    }
    linhas.push(
      '=== FIM AG-3 — cite o(s) imóvel(is) acima com esses dados exatos; se faltar informação, diga que vai confirmar com o corretor (nunca invente). ===',
    )
    return linhas.join('\n')
  }

  // Ponto de entrada — chamado pelo motor ANTES de montar o prompt da Bia
  function __ag3BuscarImoveis(p) {
    var out = { achou: false, termo: '', imoveis: [], injecao: '' }
    var mensagem = String(p.mensagem || '')
    if (mensagem.length < 4) return out
    var andarInteiro = __ag3AndarInteiro(mensagem)

    var tokens = __ag3TokensDaMensagem(mensagem)
    if (tokens.length === 0) return out

    // 1) se o cliente já está com um imóvel em foco, prioriza ele
    if (p.imovelFocoId) {
      try {
        var foco = $app.findRecordById('properties', p.imovelFocoId)
        if (foco && foco.getBool('is_active')) {
          var precoF = foco.getFloat('price')
          out.imoveis = [
            {
              codigo: foco.getString('code') || '',
              titulo: foco.getString('title') || '',
              bairro: foco.getString('neighborhood') || '',
              cidade: foco.getString('city') || '',
              preco: precoF,
              // v0.0.2023: preço do campo NUMÉRICO via _brl (sem centavos) —
              // price_formatted vinha com ",74" e a Bia cotava com centavos
              preco_txt:
                precoF > 0 ? _brl(precoF) : String(foco.getString('price_formatted') || ''),
              dorms: foco.getInt('bedrooms'),
              suites: foco.getInt('suites'),
              vagas: foco.getInt('parking_spaces'),
              area: foco.getFloat('area_privativa'),
              tipo: foco.getString('property_type') || '',
              transacao: foco.getString('transaction_type') || '',
              url: foco.getString('url') || '',
              features_txt: __ag3FeaturesRelevantes(__ag3FeaturesCruas(foco), andarInteiro),
              andar_inteiro: andarInteiro,
              prop_id: foco.id,
            },
          ]
          out.termo = out.imoveis[0].codigo || out.imoveis[0].titulo
          out.achou = true
          var tabFoco = __ag3TabelaPrecoTexto(out.imoveis[0].prop_id)
          if (tabFoco) {
            out.tabela = tabFoco.nome
            out.injecaoExtra = tabFoco.bloco
          }
          out.injecao =
            __ag3MontarInjecao(out.imoveis, out.termo) +
            (out.injecaoExtra ? '\n\n' + out.injecaoExtra : '')
          return out
        }
      } catch (_) {}
    }

    // 2) varre a mensagem por token de empreendimento/bairro/código
    for (var i = 0; i < tokens.length && out.imoveis.length < 3; i++) {
      var termo = tokens[i]
      var recs = __ag3BuscarPorTermo(termo)
      for (var j = 0; j < recs.length && out.imoveis.length < 3; j++) {
        var pid = recs[j].id
        var jaTem = false
        for (var k = 0; k < out.imoveis.length; k++) {
          if (out.imoveis[k].codigo === String(recs[j].getString('code') || '')) {
            jaTem = true
            break
          }
        }
        if (!jaTem) {
          var preco = recs[j].getFloat('price')
          out.imoveis.push({
            codigo: recs[j].getString('code') || '',
            titulo: recs[j].getString('title') || '',
            bairro: recs[j].getString('neighborhood') || '',
            cidade: recs[j].getString('city') || '',
            preco: preco,
            // v0.0.2023: preço do campo NUMÉRICO via _brl (sem centavos)
            preco_txt: preco > 0 ? _brl(preco) : String(recs[j].getString('price_formatted') || ''),
            dorms: recs[j].getInt('bedrooms'),
            suites: recs[j].getInt('suites'),
            vagas: recs[j].getInt('parking_spaces'),
            area: recs[j].getFloat('area_privativa'),
            tipo: recs[j].getString('property_type') || '',
            transacao: recs[j].getString('transaction_type') || '',
            url: recs[j].getString('url') || '',
            features_txt: __ag3FeaturesRelevantes(__ag3FeaturesCruas(recs[j]), andarInteiro),
            andar_inteiro: andarInteiro,
            prop_id: recs[j].id,
          })
          if (!out.termo) out.termo = termo
        }
      }
    }

    if (out.imoveis.length > 0) {
      out.achou = true
      var tabBusca = __ag3TabelaPrecoTexto(out.imoveis[0].prop_id)
      if (tabBusca) {
        out.tabela = tabBusca.nome
        out.injecaoExtra = tabBusca.bloco
      }
      out.injecao =
        __ag3MontarInjecao(out.imoveis, out.termo) +
        (out.injecaoExtra ? '\n\n' + out.injecaoExtra : '')
    }
    return out
  }

  // ---------------------------------------------------------------
  // AG-6 — PROMESSA DE RETORNO (inline, v0.0.2022; reconstrói a v0.0.1989)
  // Quando a resposta da Bia promete verificar/confirmar e retornar,
  // avisa o DONO no WhatsApp APÓS o envio, SEM pausar a Bia. Dedup 24h
  // por cliente via app_controls (chave promessa_retorno_<wa>), controle
  // global app_controls promessa_retorno_dedup.is_active. Log em
  // system_logs type=bia_promessa_retorno.
  // ---------------------------------------------------------------

  function __ag6Normaliza(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, '')
  }

  // Deteta promessa de retorno na resposta da Bia (frases de verificar/consultar/voltar)
  function __ag6DetetaPromessa(resposta) {
    var t = __ag6Normaliza(resposta)
    if (t.length < 12) return null

    // Gatilhos principais — promete VERIFICAR/CONSULTAR e voltar ao cliente
    var padroes = [
      { re: /vou (verificar|confirmar|consultar|checar|conferir)/, peso: 3 },
      { re: /vamos (verificar|confirmar|consultar|checar|conferir)/, peso: 3 },
      { re: /ja vou (ver|conferir|consultar|validar)/, peso: 3 },
      { re: /deixa eu (ver|verificar|confirmar|consultar|conferir)/, peso: 3 },
      { re: /retorna?re? (em breve|com voce|pra voce|para voce|logo|ja)/, peso: 2 },
      { re: /(te|lhe) retorno/, peso: 2 },
      {
        re: /retorno (em breve|com a confirmacao|com o corretor|com a informacao|ja ja|logo)/,
        peso: 2,
      },
      { re: /(me da|me da um|me passa) um (minuto|momento|instante)/, peso: 2 },
      { re: /um (minuto|momento|instantinho)/, peso: 1 },
      { re: /(confirmo|verifico) (e )?(te|lhe)? ?(aviso|retorno|respondo)/, peso: 2 },
      { re: /confirmar com o corretor/, peso: 3 },
      { re: /consultar o corretor/, peso: 3 },
      { re: /conversar com o corretor/, peso: 2 },
      { re: /falar com o corretor/, peso: 2 },
      { re: /perguntar (ao|pro|para o) corretor/, peso: 3 },
      {
        re: /vou (te|lhe) (avisar|responder|dizer|falar) (em|dentro de|assim que|logo|ja)/,
        peso: 2,
      },
      // v0.0.2023 — SEM DADO NO BANCO (ex.: cobertura de 360 m² sem valor):
      // a Bia não tem preço/condição → promete retorno e o dono é avisado
      { re: /nao tenho (o |a )?(valor|preco|informacao|condicao)/, peso: 3 },
      { re: /nao tenho (esse|essa|este|esta) (valor|preco|informacao|condicao)/, peso: 3 },
      { re: /ainda nao tenho/, peso: 2 },
      { re: /nao disponho/, peso: 2 },
      { re: /nao constam? (aqui|no sistema|no banco|na base)/, peso: 2 },
      { re: /sem (valor|preco) (definido|cadastrado|disponivel)/, peso: 2 },
    ]

    var soma = 0
    var trecho = ''
    for (var i = 0; i < padroes.length; i++) {
      var m = t.match(padroes[i].re)
      if (m) {
        soma += padroes[i].peso
        if (!trecho) trecho = m[0]
      }
    }

    // Suficiente: soma >= 2 (uma frase forte de 3 dispara sozinha)
    if (soma < 2) return null

    // Recorte legível do trecho (para a msg do dono)
    var idx = resposta.toLowerCase().indexOf(trecho)
    if (idx >= 0) {
      var ini = Math.max(0, idx - 40)
      var fim = Math.min(resposta.length, idx + trecho.length + 60)
      return resposta.substring(ini, fim).replace(/\s+/g, ' ').trim()
    }
    return String(resposta).substring(0, 80).trim()
  }

  // Chave de dedup de 24h (app_controls; retorna true = pode avisar)
  function __ag6ChaveDedup(userId, clienteWaId, trecho) {
    var chave = 'promessa_retorno_' + String(clienteWaId || '').replace(/\W/g, '')
    try {
      var agora = new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z'
      try {
        var velho = $app.findFirstRecordByFilter('app_controls', 'key = {:k}', { k: chave })
        if (velho) {
          var last = new Date(String(velho.getString('value') || '').replace(' ', 'T')).getTime()
          if (!isNaN(last) && Date.now() - last < 24 * 3600 * 1000) return false // ainda na janela
          velho.set('value', agora)
          $app.saveNoValidate(velho)
          return true
        }
      } catch (_) {}
      var col = $app.findCollectionByNameOrId('app_controls')
      var rec = new Record(col)
      rec.set('key', chave)
      rec.set('name', 'Promessa de retorno — dedup 24h')
      rec.set('description', 'Auto: ultima promessa avisada ao dono para este cliente (24h).')
      rec.set('value', agora)
      rec.set('is_active', true)
      $app.saveNoValidate(rec)
      return true
    } catch (_) {
      return false
    }
  }

  // Envia a msg ao dono (mesma porta viva do envio ao cliente — formato v0.0.2019)
  function __ag6EnviarWhatsApp(token, phoneId, userRecord, para, msg) {
    try {
      var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages'
      url = url + metaWhatsappProofParam(token, userRecord) // '?' + proof (prova v0.0.2019)
      var res = callMetaWithRetry(
        url,
        'POST',
        { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: para,
          type: 'text',
          text: { body: msg },
        }),
      )
      var st = res && res.statusCode ? res.statusCode : 0
      if (st < 200 || st >= 300) {
        return { ok: false, status: st, motivo: corpoRespostaMeta(res) }
      }
      return { ok: true, status: st }
    } catch (err) {
      return { ok: false, status: 0, motivo: String(err).substring(0, 200) }
    }
  }

  // Ponto de entrada — chamado pelo motor APÓS o envio da resposta ao cliente
  function __ag6PromessaRetorno(p) {
    var userId = p.userId || ''
    try {
      // 1) Controle global desligado?
      var ctrl = null
      try {
        ctrl = $app.findFirstRecordByFilter('app_controls', "key = 'promessa_retorno_dedup'")
      } catch (_) {}
      if (!ctrl || !ctrl.getBool('is_active')) {
        return { disparado: false, motivo: 'desligado' }
      }

      // 2) Deteta promessa na resposta
      var trecho = __ag6DetetaPromessa(p.resposta || '')
      if (!trecho) return { disparado: false, motivo: 'sem_promessa' }

      // 3) Dedup de 24h por cliente
      if (!__ag6ChaveDedup(userId, p.clienteWaId || '', trecho)) {
        return { disparado: false, motivo: 'dedup_24h' }
      }

      // 4) Credenciais do envio — MESMA FONTE do caminho do cliente (v0.0.2018)
      var user6 = safeFindRecordById('users', userId)
      if (!user6) {
        try {
          var users = $app.findRecordsByFilter(
            'users',
            "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
            '-created',
            1,
            0,
          )
          if (users.length > 0) user6 = users[0]
        } catch (_) {}
      }
      if (!user6) return { disparado: false, motivo: 'sem_user' }
      var token6 = String(user6.getString('meta_whatsapp_access_token') || '')
      var phoneId6 = String(user6.getString('meta_whatsapp_phone_number_id') || '')
      if (!token6 || !phoneId6) {
        logSystem(userId, 'bia_promessa_retorno', '[AG6] sem token/phone_id do WhatsApp', trecho)
        return { disparado: false, motivo: 'sem_credenciais' }
      }

      // 5) Número do dono (Mauro) — constante conhecida do projeto
      var donoWa = '5548999728050'

      // 6) Mensagem ao dono (máx 900 chars)
      var nomeCliente = (p.customerRec && p.customerRec.getString('name')) || 'Cliente'
      var msg =
        '🔔 *Bia — promessa de retorno*\n\n' +
        'Cliente: ' +
        nomeCliente +
        '\n' +
        'Prometeu: "' +
        trecho +
        '"\n\n' +
        '→ Confirme e retorne ao cliente (sem ação automática da Bia).'

      var res6 = __ag6EnviarWhatsApp(token6, phoneId6, user6, donoWa, msg)
      if (!res6.ok) {
        logSystem(
          userId,
          'bia_promessa_retorno',
          '[AG6] aviso ao dono falhou (status=' + (res6.status || '?') + ')',
          String(res6.motivo || '').substring(0, 140) + ' | ' + trecho,
        )
        return { disparado: false, motivo: 'falha_envio', status: res6.status }
      }

      // 7) Log para o painel (dedup 24h já gravado no passo 3)
      var partes = ['cliente=' + nomeCliente]
      if (p.clienteWaId) partes.push('wa=' + p.clienteWaId)
      logSystem(
        userId,
        'bia_promessa_retorno',
        '[AG6] promessa avisada ao dono (sem pausa da Bia)',
        (partes.join(' | ') + ' | ' + trecho).substring(0, 2000),
      )
      return { disparado: true }
    } catch (fatal) {
      try {
        logSystem(
          userId,
          'bia_promessa_retorno',
          '[AG6] erro fatal no aviso',
          String(fatal).substring(0, 160),
        )
      } catch (_) {}
      return { disparado: false, motivo: 'fatal' }
    }
  }

  // ---------------------------------------------------------------
  // PAINEL "COMO A BIA PENSA" — trilho por agente (v0.0.2024)
  // Grava UM log system_logs type=bia_trilha por mensagem processada,
  // com payload JSON do trilho (o que cada agente produziu). 100%
  // observacional: try/catch próprio, nunca altera o fluxo — se falhar,
  // o motor segue como sempre (comportamento de produção intacto).
  // ---------------------------------------------------------------

  var __trilha = { ag1: '', ag2: '', ag3: '', ag4: '', agBase: '', ag7: '', ag6: '' }

  function canalVarTrilha() {
    try {
      return String(e.record.getString('channel') || 'whatsapp')
    } catch (_) {
      return 'whatsapp'
    }
  }

  function __gravaTrilhaBia(userId, customerId, canal, etapaFinal, extra) {
    try {
      var trilhaCol = $app.findCollectionByNameOrId('system_logs')
      var entry = new Record(trilhaCol)
      entry.set('user_id', userId || '')
      entry.set('type', 'bia_trilha')
      entry.set('message', String(extra && extra.resumo ? extra.resumo : 'mensagem processada'))
      entry.set(
        'payload',
        JSON.stringify({
          customer_id: customerId || '',
          conversation_id: String(e.record.id || ''),
          canal: canal || 'whatsapp',
          cliente: String(extra && extra.cliente ? extra.cliente : '').substring(0, 120),
          mensagem_cliente: String(extra && extra.mensagem ? extra.mensagem : '').substring(0, 500),
          resposta: String(extra && extra.resposta ? extra.resposta : '').substring(0, 800),
          etapa: String(etapaFinal || '').substring(0, 60),
          trilha: {
            ag1: String(__trilha.ag1 || '').substring(0, 200),
            ag2: String(__trilha.ag2 || '').substring(0, 200),
            ag3: String(__trilha.ag3 || '').substring(0, 300),
            ag4: String(__trilha.ag4 || '').substring(0, 200),
            ag_base: String(__trilha.agBase || '').substring(0, 200),
            ag7: String(__trilha.ag7 || '').substring(0, 200),
            ag6: String(__trilha.ag6 || '').substring(0, 200),
          },
        }),
      )
      $app.saveNoValidate(entry)
    } catch (trilhaErr) {
      console.warn('[AI_REPLY][TRILHA] gravação falhou (motor segue): ' + String(trilhaErr))
    }
  }

  // ---------------------------------------------------------------
  // ORQUESTRAÇÃO — fluxo do motor (idêntico ao da v0.0.2012)
  // ---------------------------------------------------------------

  try {
    console.log(
      `[AI_REPLY] Trigger fired: collection=${e.record.collection().name} id=${e.record.id}`,
    )
  } catch (entryErr) {
    console.error('[AI_REPLY] Trigger fired but failed to log entry: ' + String(entryErr))
    return e.next()
  }

  // Carrega o usuário dono do atendimento. CORREÇÃO v0.0.2017 ("Bia muda"):
  // o primeiro user por -created agora é o registro de teste "Revisão Meta"
  // (imbon6p9h5yyo0d, SEM token WhatsApp) — o motor pegava ele, ficava sem
  // token/phone_id e o envio morria em silêncio. Preferir SEMPRE o usuário
  // que tem a porta WhatsApp viva (token + phone number id preenchidos);
  // só cair para o mais recente se nenhum tiver token.
  function safeLoadUser() {
    try {
      var comToken = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
        '-created',
        1,
        0,
      )
      if (comToken && comToken.length > 0) {
        console.log('[AI_REPLY] usuário porta-WhatsApp: id=' + comToken[0].id)
        return comToken[0]
      }
    } catch (uErr) {
      console.warn('[AI_REPLY] filtro de user com token falhou: ' + String(uErr))
    }
    try {
      var users = $app.findRecordsByFilter('users', '', '-created', 1, 0)
      if (users && users.length > 0) return users[0]
    } catch (_) {}
    return null
  }

  // Chamada ao cérebro da Bia via $ai.chat (porta viva da plataforma).
  // v0.0.2016 — a versão anterior consultava a coleção 'ai_agents', que não
  // existe mais no schema vivo: findRecordsByFilter nela lança
  // "sql: no rows in result set", callBiaAgent devolvia '' e a Bia ficava MUDA.
  // A instrução canônica vive em app_controls key='bia_instruction_canonica'
  // (mesma fonte do testador vivo bia_conversa_testar.js).
  function callBiaAgent(prompt) {
    try {
      var instructions = ''
      try {
        var ctrl = $app.findFirstRecordByFilter('app_controls', "key = 'bia_instruction_canonica'")
        instructions = String(ctrl.getString('value') || '')
      } catch (cErr) {
        console.warn('[AI_REPLY][IA] instrução canônica indisponível: ' + String(cErr))
      }
      if (!instructions) instructions = 'Você é a Bia, assistente da BRF Imóveis.'

      var msgs = [
        { role: 'system', content: instructions },
        { role: 'user', content: prompt },
      ]
      // Formato provado nesta JSVM (bia_mae_agent_router.js, cron_bia_maestro.js,
      // instagram_auto_reply.js): $ai.chat({model:'fast', messages}) ->
      // choices[0].message.content. Chamada com array direto devolve vazio.
      var res = $ai.chat({ model: 'fast', messages: msgs })
      var txt = ''
      try {
        if (res && res.choices && res.choices[0] && res.choices[0].message) {
          txt = String(res.choices[0].message.content || '')
        } else if (res && typeof res === 'string') {
          txt = res
        } else if (res && res.content) {
          txt = String(res.content)
        }
      } catch (extErr) {
        console.warn('[AI_REPLY][IA] extração da resposta: ' + String(extErr))
      }
      return String(txt || '').trim()
    } catch (aiErr) {
      console.error('[AI_REPLY][IA] erro: ' + String(aiErr))
      return ''
    }
  }

  // Prompt da Bia: Constituição (instructions do agente) + foco + AG-3 + AG-7 + AG-BASE
  function buildPrompt(incoming, imovel, fin, finalidade, tipologia, baseCtx, injecaoAg3) {
    var p = []
    p.push('MENSAGEM DO CLIENTE:')
    p.push(incoming)
    if (baseCtx) {
      p.push('')
      p.push(baseCtx)
    }
    if (injecaoAg3) {
      p.push('')
      p.push(injecaoAg3)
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

  // ----------------------- FLUXO PRINCIPAL -----------------------
  try {
    var sender = e.record.getString('sender')
    if (sender !== 'customer' && sender !== 'user' && sender !== 'lead') {
      return e.next()
    }

    var user = safeLoadUser()
    if (!user) {
      console.log('[AI_REPLY][SKIP] motivo=usuário_inexistente')
      return e.next()
    }
    __trilha.ag1 = 'mensagem recebida do cliente'
    var userId = user.id
    var customerId = e.record.getString('customer_id') || ''

    var incoming = String(e.record.getString('content') || '')
    if (!incoming.trim()) {
      return e.next()
    }

    // GATE RÉGUA 12-A: mensagens de campanha não disparam resposta da Bia
    var gateResposta = String(user.getString('response_gate') || '')
    if (gateResposta === 'off' || gateResposta === 'pause' || gateResposta === 'ai_pause') {
      console.log('[AI_REPLY][SKIP] motivo=response_gate_' + gateResposta)
      __gravaTrilhaBia(userId, customerId, e.record.getString('channel'), 'skip_gate', {
        mensagem: incoming,
      })
      return e.next()
    }

    // AG-4 anti-dup: resposta da Bia há menos de 20s → pula
    if (respostaParalelaPendente({ customerId: customerId })) return e.next()

    // AG-2 + AG-4: foco do atendimento (mensagem atual → continuidade)
    var foco = resolverFoco({ customerId: customerId, incomingCustMsgText: incoming })
    var focoMsg = foco.focoMsg
    var focoHist = foco.focoHist
    var imovel = (focoMsg && focoMsg.rec) || (focoHist && focoHist.rec) || null
    if (focoMsg && focoMsg.notFound) {
      console.log(
        '[AI_REPLY][FOCO] cliente citou código/URL inexistente: ' + String(focoMsg.codigoPedido),
      )
      __trilha.ag2 =
        'código/URL citado não achado no portfólio (' + String(focoMsg.codigoPedido || '') + ')'
    } else if (imovel) {
      console.log(
        '[AI_REPLY][FOCO] imóvel=' +
          String(imovel.getString('code') || '') +
          ' origem=' +
          ((focoMsg && focoMsg.rec && focoMsg.origem) || 'continuidade'),
      )
      __trilha.ag2 =
        'foco: ' +
        String(imovel.getString('code') || '') +
        ' — ' +
        String(imovel.getString('title') || '') +
        ' (origem: ' +
        ((focoMsg && focoMsg.rec && focoMsg.origem) || 'continuidade') +
        ')'
    }

    // AG-3 CONSULTOR DE ESTOQUE: busca determinística no portfólio por
    // empreendimento/bairro/código citado na mensagem. Quando acha, injeta
    // dados REAIS no prompt (cotar antes do link — diretriz 2-C.1). Quando
    // não acha ou o módulo está indisponível, o fluxo segue como estava.
    var injecaoAg3 = ''
    try {
      var ag3res = __ag3BuscarImoveis({
        mensagem: incoming,
        imovelFocoId: imovel ? imovel.id : '',
      })
      if (ag3res && ag3res.achou && ag3res.injecao) {
        injecaoAg3 = ag3res.injecao
        console.log(
          '[AI_REPLY][AG3] estoque: termo="' +
            String(ag3res.termo || '') +
            '" imoveis=' +
            (ag3res.imoveis ? ag3res.imoveis.length : 0),
        )
        var cods = []
        for (var ti = 0; ti < (ag3res.imoveis ? ag3res.imoveis.length : 0); ti++) {
          cods.push(String(ag3res.imoveis[ti].codigo || ''))
        }
        __trilha.ag3 =
          (ag3res.imoveis ? ag3res.imoveis.length : 0) +
          ' imóvel(is) trazidos do portfólio para "' +
          String(ag3res.termo || '') +
          '"'
        if (cods.length) __trilha.ag3 += ': ' + cods.join(', ')
      } else {
        __trilha.ag3 = 'nenhum imóvel do portfólio casou com a mensagem'
      }
    } catch (ag3Err) {
      console.warn('[AI_REPLY][AG3] busca falhou (motor segue): ' + String(ag3Err))
    }

    // AG-7: classificação do lead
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
    var __ag7Partes = []
    if (finalidade.purpose) __ag7Partes.push('finalidade: ' + finalidade.purpose)
    if (finalidade.profile) __ag7Partes.push('perfil: ' + finalidade.profile)
    if (fin) __ag7Partes.push('forma de pagamento: ' + fin)
    if (tipologia) __ag7Partes.push('tipologia: ' + tipologia)
    __trilha.ag7 = __ag7Partes.length
      ? __ag7Partes.join(' | ')
      : 'nenhum sinal de financiamento/finalidade na mensagem'

    // AG-BASE: consulta institucional (municípios/ITBI/qualificação) — sem imóvel
    // v0.0.2026: pergunta de PREÇO/TABELA de empreendimento nomeado NÃO recebe
    // o bloco institucional (era o que fazia "A tabela do ski" virar resposta
    // de ITBI — score 2 só pela palavra "tabela"). Só entra quando a pergunta
    // é de imposto/documentação/município.
    // v0.0.2029: suprimir também quando NÃO casou token de busca (injecaoAg3
    // vazio) mas há IMÓVEL EM FOCO ("Ola já tens a tabela" após falar do SKY).
    // Carve-out: pergunta fiscal explícita (ITBI, IPTU, escritura...) CONTINUA
    // recebendo o bloco institucional.
    var __normIncoming = __normSemAcento(incoming)
    var __ehPerguntaPreco =
      /\b(preco|precos|tabela|valores?|valor|custa|quanto|orcamento|investiment|condic)\b/i.test(
        __normIncoming,
      )
    var __ehPerguntaFiscal =
      /\b(itbi|iptu|escritura|imposto|tribut|cartorio|registro|aliquota|taxa)\b/i.test(
        __normIncoming,
      )
    var __ag3PerguntaPreco = (injecaoAg3 || imovel) && __ehPerguntaPreco && !__ehPerguntaFiscal
    var baseCtx = ''
    if (__ag3PerguntaPreco) {
      console.log('[AI_REPLY][BASE] pulado: pergunta de preço/tabela (imóvel em foco no AG-3/AG-2)')
      __trilha.agBase =
        'bloco institucional suprimido: pergunta de preço/tabela (resposta sai do AG-3/imóvel em foco)'
    } else {
      baseCtx = contextoInstitucional(incoming)
      if (baseCtx) {
        console.log('[AI_REPLY][BASE] contexto institucional incluído no prompt')
        __trilha.agBase =
          'material institucional consultado (municípios/ITBI/qualificação) e incluído no prompt'
      }
    }

    var prompt = buildPrompt(incoming, imovel, fin, finalidade, tipologia, baseCtx, injecaoAg3)
    if (!prompt) {
      console.error('[AI_REPLY][FATAL] prompt vazio — abortando sem resposta')
      return e.next()
    }

    var resposta = callBiaAgent(prompt)
    if (!resposta) {
      console.error('[AI_REPLY][FATAL] resposta vazia da IA — sem envio')
      __gravaTrilhaBia(userId, customerId, canalVarTrilha(), 'erro_ia_vazia', {
        mensagem: incoming,
        cliente: String(user.getString('name') || ''),
      })
      return e.next()
    }
    __trilha.ag4 =
      'dados do imóvel em foco entregues ao prompt da IA (código, título, bairro, preço, quartos, vagas)'

    // Sanitização Constituição v7.3 + frases proibidas da base
    var textoFinal = filtrarFrasesProibidas(sanitizeAiResponse(resposta))
    if (!textoFinal) {
      console.error('[AI_REPLY][FATAL] resposta vazia após sanitização — sem envio')
      __gravaTrilhaBia(userId, customerId, canalVarTrilha(), 'erro_resposta_vazia', {
        mensagem: incoming,
        cliente: String(user.getString('name') || ''),
      })
      return e.next()
    }

    // v0.0.2027 — GARANTIA do link oficial com a tabela: se a resposta cotou
    // (R$) e citou imóvel do portfólio mas a LLM omitiu o link, anexa
    // deterministicamente. Depois disto NADA muda: AG-6, envio, trilha.
    try {
      if (ag3res && ag3res.achou && ag3res.imoveis && ag3res.imoveis.length > 0) {
        var temCotacao = /R\$\s*\d/.test(textoFinal)
        var temLinkOficial = textoFinal.indexOf('/imovel/') !== -1
        if (temCotacao && !temLinkOficial) {
          var linkAnexo = __ag3LinkOficial(ag3res.imoveis[0].prop_id)
          if (linkAnexo) {
            textoFinal = textoFinal + '\n\n🔗 Link com a tabela: ' + linkAnexo
            console.log('[AI_REPLY][AG3] link oficial anexado deterministicamente: ' + linkAnexo)
            if (__trilha && __trilha.ag3) {
              __trilha.ag3 += ' | link oficial com a tabela anexado'
            }
          }
        }
      }
    } catch (linkErr) {
      console.warn('[AI_REPLY][AG3] anexo do link falhou (motor segue): ' + String(linkErr))
    }
    var respostaEnviadaTrilha = false

    // ENVIO: WhatsApp Cloud API (porta viva) + gravação da conversa.
    // v0.0.2016: o webhook e toda a régua enviam pelo token do REGISTRO do
    // usuário (meta_whatsapp_access_token / meta_whatsapp_phone_number_id) —
    // é essa a fonte viva em produção; os segredos de ambiente
    // META_WHATSAPP_* não existem e deixavam o motor sem porta de envio
    // ("Bia muda" no WhatsApp). Token do usuário primeiro, segredo como fallback.
    var token = String(user.getString('meta_whatsapp_access_token') || '')
    var phoneId = String(user.getString('meta_whatsapp_phone_number_id') || '')
    if (!token || !phoneId) {
      token = String($os.getenv('META_WHATSAPP_TOKEN') || '')
      phoneId = String($os.getenv('META_WHATSAPP_PHONE_NUMBER_ID') || '')
    }
    var canal = String(e.record.getString('channel') || 'whatsapp')

    // v0.0.2018 — disparo duplicado (2 envios ~4,5s depois p/ mesma conversa):
    // o gatilho é só onRecordAfterCreateSuccess, mas duas mensagens seguidas do
    // cliente (ex.: webhook entregue 2x) geram 2 triggers e o anti-dup de 20s
    // (respostaParalelaPendente) só enxerga a resposta da Bia DEPOIS do envio —
    // os dois triggers passavam juntos. CORREÇÃO: gravar a conversa da Bia
    // ANTES do envio, para a janela anti-dup bloquear o 2º trigger.
    saveAiConversation(userId, customerId, textoFinal, canal)

    var cust = null
    var respostaEnviadaTrilha = false
    if (canal === 'whatsapp' && token && phoneId && customerId) {
      cust = safeFindRecordById('customers', customerId)
      if (cust) {
        var toDigits = normalizeMetaDigits(cust.getString('phone') || '')
        var sendRes = sendWhatsappText(token, phoneId, toDigits, textoFinal, user)
        var sendOk = !!(sendRes && sendRes.statusCode >= 200 && sendRes.statusCode < 300)
        respostaEnviadaTrilha = sendOk
        if (!sendOk) {
          console.error(
            '[AI_REPLY][ENVIO] falha status=' +
              (sendRes ? sendRes.statusCode : 'none') +
              ' corpo=' +
              corpoRespostaMeta(sendRes),
          )
        } else {
          logSystem(userId, 'bia_envio', 'Resposta enviada para ' + toDigits, textoFinal)
        }
        // AG-6 promessa de retorno: depois do envio (ou da tentativa), checa
        // se a resposta prometeu verificar/confirmar e retornar; se sim,
        // notifica o dono SEM pausar a Bia, com dedup 24h por cliente.
        try {
          var ag6res = __ag6PromessaRetorno({
            userId: userId,
            customerId: customerId,
            clienteWaId: toDigits,
            resposta: textoFinal,
            customerRec: cust,
          })
          if (ag6res && ag6res.disparado) {
            console.log(
              '[AI_REPLY][AG6] promessa de retorno detectada (' +
                String(ag6res.motivo || '') +
                ') — dono notificado',
            )
            __trilha.ag6 =
              'promessa de retorno detectada (' +
              String(ag6res.motivo || '') +
              ') — dono notificado'
          } else if (ag6res && ag6res.motivo) {
            __trilha.ag6 = 'sem promessa de retorno (' + String(ag6res.motivo) + ')'
          }
        } catch (ag6Err) {
          console.warn('[AI_REPLY][AG6] falhou (motor segue): ' + String(ag6Err))
        }
      } else {
        console.error('[AI_REPLY][ENVIO] customer não encontrado: ' + customerId)
      }
    } else if (canal !== 'whatsapp') {
      respostaEnviadaTrilha = true
      console.log('[AI_REPLY][ENVIO] canal não-WhatsApp (' + canal + '): resposta só registrada')
    } else {
      // v0.0.2017: envio pulado agora LOGA (antes era silêncio total = "Bia muda")
      console.error(
        '[AI_REPLY][ENVIO] envio pulado: motivo=' +
          (!token ? 'sem_token_meta' : !phoneId ? 'sem_phone_number_id' : 'sem_customer_id'),
      )
    }

    __gravaTrilhaBia(
      userId,
      customerId,
      canal,
      respostaEnviadaTrilha ? 'resposta_enviada' : 'resposta_nao_enviada',
      {
        mensagem: incoming,
        resposta: textoFinal,
        cliente: cust ? String(cust.getString('name') || '') : '',
        resumo: 'resposta da Bia para o cliente',
      },
    )

    return e.next()
  } catch (motorErr) {
    console.error('[AI_REPLY][FATAL] erro no motor: ' + String(motorErr))
    return e.next()
  }
}, 'conversations')
