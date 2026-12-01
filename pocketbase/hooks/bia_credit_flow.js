// ============================================================
// BIA — FLUXO DE ANALISE DE CREDITO (v0.0.1606)
// Quando a Bia pede analise de credito ao cliente, DUAS coisas
// precisam acontecer de verdade:
//   1) avisar o CORRETOR (Mauro) para acompanhar
//   2) deixar registrado o estado no cliente
// O telefone da correspondente (Nenci/JN - 48 9902-0349) e dado
// pela propria Bia no texto (instrucao v8), nao por este hook.
//
// Gatilho: mensagem da Bia (sender='ai') que pede analise de credito.
// Handler autocontido (Skip nao compartilha escopo entre handlers).
// ============================================================

// --- ROTA 1: status/auditoria do fluxo de credito ---
routerAdd('GET', '/backend/v1/bia/credito/status', (e) => {
  var out = { ok: true, corretores: [], clientes_com_credito: [] }
  try {
    var cs = $app.findRecordsByFilter(
      'customers',
      "credit_analysis_status != ''",
      '-updated',
      20,
      0,
    )
    for (var i = 0; i < cs.length; i++) {
      out.clientes_com_credito.push({
        nome: cs[i].getString('name'),
        telefone: cs[i].getString('phone'),
        status: cs[i].getString('credit_analysis_status'),
        oferecido: cs[i].getString('credit_analysis_offered_at'),
        consentido: cs[i].getString('credit_analysis_consented_at'),
      })
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 120)
  }

  try {
    var mm = $app.findRecordsByFilter('mauro_messages', "category ~ 'credito'", '-created', 10, 0)
    out.avisos_credito = mm.length
  } catch (_) {}

  return e.json(200, out)
})

// --- ROTA 2: dispara aviso manual de credito (teste/uso do Mauro) ---
// GET /backend/v1/bia/credito/avisar?cliente=<id>&motivo=...
routerAdd('GET', '/backend/v1/bia/credito/avisar', (e) => {
  var cid = String(e.request.url.query().get('cliente') || '')
  var resultado = { ok: false }
  if (!cid) return e.json(400, { erro: 'cliente obrigatorio' })

  var customer = null
  try {
    customer = $app.findRecordById('customers', cid)
  } catch (_) {
    return e.json(404, { erro: 'cliente nao encontrado' })
  }

  var nome = customer.getString('name') || 'Cliente'
  var fone = (customer.getString('phone') || '').replace(/\D/g, '')

  // nao avisar sobre o proprio Mauro
  if (fone === '5548999728050' || fone.endsWith('999728050')) {
    return e.json(200, { ok: true, ignorado: 'conversa do proprio Mauro' })
  }

  // credenciais
  var token = '',
    phoneId = '',
    secret = ''
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '', 1, 0)
    if (us.length) {
      token = us[0].getString('meta_whatsapp_access_token')
      phoneId = us[0].getString('meta_whatsapp_phone_number_id')
      secret = (us[0].getString('meta_app_secret') || '').trim()
      if (!secret) secret = (us[0].getString('meta_instagram_app_secret') || '').trim()
    }
  } catch (_) {}

  var texto =
    '*💰 ANALISE DE CREDITO SOLICITADA*\n\n' +
    '*Cliente:* ' +
    nome +
    '\n' +
    '*Telefone:* ' +
    (fone || 'nao informado') +
    '\n' +
    '*Correspondente:* Neuci — JN Assessoria Caixa — (48) 9902-0349\n\n' +
    'A Bia encaminhou o cliente para analise de credito. Acompanhe o retorno e, quando tiver o valor aprovado, volte para oferecer os imoveis que caibam no bolso dele.'

  var enviado = false
  if (token && phoneId) {
    try {
      var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages'
      if (secret) url += '?appsecret_proof=' + $security.hs256(String(token), secret)
      var r = $http.send({
        url: url,
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: '5548999728050',
          type: 'text',
          text: { body: texto },
        }),
        timeout: 15,
      })
      enviado = !!(r && r.statusCode >= 200 && r.statusCode < 300)
    } catch (err) {
      resultado.erro_envio = String(err).substring(0, 120)
    }
  }
  resultado.enviado_mauro = enviado

  // marca o cliente
  try {
    customer.set('credit_analysis_status', 'enviado_para_analise')
    $app.saveNoValidate(customer)
  } catch (_) {}

  // registra em mauro_messages
  try {
    var col = $app.findCollectionByNameOrId('mauro_messages')
    var rec = new Record(col)
    rec.set('user_id', customer.getString('user_id') || '')
    rec.set('customer_id', customer.id)
    rec.set('contact_name', nome)
    rec.set('contact_phone', fone)
    rec.set('channel', 'whatsapp')
    rec.set('category', 'credito')
    rec.set('summary', 'Cliente pediu/aceitou analise de credito com a correspondente Neuci')
    rec.set('status', enviado ? 'avisado' : 'falha_aviso')
    rec.set('urgency', 'alta')
    rec.set('forwarded_to_phone', '5548999728050')
    rec.set('forwarded_status', enviado ? 'sent' : 'failed')
    $app.saveNoValidate(rec)
    resultado.registro = 'ok'
  } catch (ex2) {
    resultado.erro_registro = String(ex2).substring(0, 120)
  }

  resultado.ok = true
  return e.json(200, resultado)
})

// --- HANDLER: detecta pedido de credito na resposta da Bia ---
onRecordAfterCreateSuccess((e) => {
  try {
    var rec = e.record
    if (!rec) return e.next()
    if (rec.getString('sender') !== 'ai') return e.next()

    var content = rec.getString('content') || ''
    if (!content) return e.next()
    var customerId = rec.getString('customer_id') || ''
    if (!customerId) return e.next()

    // A Bia encaminhou para analise de credito?
    var pediu =
      /(analise\s+de\s+cr[eé]dito|an[aá]lise\s+de\s+cr[eé]dito)/i.test(content) &&
      /(9902[\s-]?0349|99020|Neuci|JN\s|correspondente)/i.test(content)
    if (!pediu) return e.next()

    var customer = null
    try {
      customer = $app.findRecordById('customers', customerId)
    } catch (_) {
      return e.next()
    }

    var fone = (customer.getString('phone') || '').replace(/\D/g, '')
    if (fone === '5548999728050' || fone.endsWith('999728050')) return e.next()

    // dedup 6h por cliente
    try {
      var limite = Date.now() - 6 * 3600 * 1000
      var recs = $app.findRecordsByFilter(
        'system_logs',
        "type = 'bia_credito_pedido'",
        '-created',
        15,
        0,
      )
      for (var i = 0; i < recs.length; i++) {
        if (String(recs[i].getString('details') || '').indexOf(customerId) === -1) continue
        var quando = new Date(recs[i].getString('created')).getTime()
        if (quando > limite) {
          console.log('[BIA_CREDITO] Aviso recente ja enviado — dedup')
          return e.next()
        }
      }
    } catch (_) {}

    var nome = customer.getString('name') || 'Cliente'

    // credenciais
    var token = '',
      phoneId = '',
      secret = ''
    try {
      var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '', 1, 0)
      if (us.length) {
        token = us[0].getString('meta_whatsapp_access_token')
        phoneId = us[0].getString('meta_whatsapp_phone_number_id')
        secret = (us[0].getString('meta_app_secret') || '').trim()
        if (!secret) secret = (us[0].getString('meta_instagram_app_secret') || '').trim()
      }
    } catch (_) {}

    var texto =
      '*💰 ANALISE DE CREDITO — CLIENTE ENCAMINHADO*\n\n' +
      '*Cliente:* ' +
      nome +
      '\n' +
      '*Telefone:* ' +
      (fone || 'nao informado') +
      '\n\n' +
      'A Bia encaminhou para a Neuci (JN Assessoria Caixa) fazer a analise de credito.\n\n' +
      '*Acao:* acompanhe o retorno. Com o valor aprovado em maos, ofereca os imoveis que cabem no bolso dele.\n\n' +
      '_Mensagem da Bia:_ ' +
      content.substring(0, 250)

    var enviado = false
    if (token && phoneId) {
      try {
        var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages'
        if (secret) url += '?appsecret_proof=' + $security.hs256(String(token), secret)
        var r = $http.send({
          url: url,
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: '5548999728050',
            type: 'text',
            text: { body: texto },
          }),
          timeout: 15,
        })
        enviado = !!(r && r.statusCode >= 200 && r.statusCode < 300)
        console.log('[BIA_CREDITO] Aviso ao Mauro enviado=' + enviado)
      } catch (err) {
        console.warn('[BIA_CREDITO] Falha aviso: ' + String(err))
      }
    }

    // marca o cliente
    try {
      customer.set('credit_analysis_status', 'pedido_pela_bia')
      if (!customer.getString('credit_analysis_offered_at')) {
        customer.set('credit_analysis_offered_at', new Date().toISOString())
      }
      $app.saveNoValidate(customer)
    } catch (_) {}

    // registro
    try {
      var col2 = $app.findCollectionByNameOrId('mauro_messages')
      var rm = new Record(col2)
      rm.set('user_id', customer.getString('user_id') || '')
      rm.set('customer_id', customerId)
      rm.set('contact_name', nome)
      rm.set('contact_phone', fone)
      rm.set('channel', 'whatsapp')
      rm.set('category', 'credito')
      rm.set('summary', 'Bia encaminhou cliente para analise de credito (Neuci/JN)')
      rm.set('status', enviado ? 'avisado' : 'falha_aviso')
      rm.set('urgency', 'alta')
      rm.set('forwarded_to_phone', '5548999728050')
      rm.set('forwarded_status', enviado ? 'sent' : 'failed')
      $app.saveNoValidate(rm)
    } catch (_) {}

    try {
      var lc = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lc)
      lg.set('user_id', customer.getString('user_id') || '')
      lg.set('type', 'bia_credito_pedido')
      lg.set(
        'message',
        enviado
          ? 'Analise de credito: Mauro avisado (' + nome + ')'
          : 'Analise de credito: falha ao avisar (' + nome + ')',
      )
      lg.set(
        'details',
        JSON.stringify({ customer_id: customerId, nome: nome, fone: fone, enviado: enviado }),
      )
      $app.saveNoValidate(lg)
    } catch (_) {}
  } catch (outer) {
    console.warn('[BIA_CREDITO] Erro seguro: ' + String(outer))
  }
  return e.next()
}, 'conversations')
