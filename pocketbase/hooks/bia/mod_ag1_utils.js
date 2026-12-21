// ======================================================================
// AG-1 — Utilitários do motor da Bia (reconstrução distribuída 12/2026)
// Extraído de pocketbase/hooks/ai_auto_reply.js (zonas limpas), método do
// dono: um módulo pequeno por agente/serviço, transporte via require.
// JSVM PocketBase: sem Intl — formatação BRL só por aritmética (_brl).
// ======================================================================

// Formata número como R$ por aritmética (NUNCA toLocaleString — JSVM sem Intl)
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

module.exports = {
  _brl: _brl,
  safeFindRecordById: safeFindRecordById,
  logSystem: logSystem,
  callMetaWithRetry: callMetaWithRetry,
  metaWhatsappProofParam: metaWhatsappProofParam,
  sanitizeAiResponse: sanitizeAiResponse,
  sendWhatsappText: sendWhatsappText,
  normalizeMetaDigits: normalizeMetaDigits,
  saveAiConversation: saveAiConversation,
}
