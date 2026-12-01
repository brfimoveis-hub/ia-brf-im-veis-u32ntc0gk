// ============================================================
// BIA — FLUXO DE ANALISE DE CREDITO (v0.0.1611)
// Quando a Bia encaminha o cliente para analise de credito:
//   1) avisa o CORRETOR (Mauro) para acompanhar
//   2) avisa a AGENTE (Neuci / JN Assessoria Caixa) com os dados do cliente
//   3) marca o estado no cliente
//
// ATENCAO — JANELA DE 24H DA META:
// O numero oficial so pode mandar TEXTO LIVRE para quem ja escreveu para ele
// nas ultimas 24h. Para a agente, isso normalmente nao vale. Se a Meta recusar
// (erro 131047), o hook registra a falha em vez de fingir que enviou, e o
// corretor recebe o aviso com o resumo para repassar de forma manual.
// O telefone tambem e entregue pela propria Bia no texto (secao 5 da v8).
// ============================================================

// --- ROTA: status do fluxo ---
routerAdd('GET', '/backend/v1/bia/credito/status', (e) => {
  var out = { ok: true, clientes_com_credito: [], avisos_agente: 0, avisos_corretor: 0 }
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
      })
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 120)
  }
  try {
    var la = $app.findRecordsByFilter(
      'system_logs',
      "type = 'bia_credito_agente'",
      '-created',
      5,
      0,
    )
    out.avisos_agente = la.length
  } catch (_) {}
  try {
    var lc = $app.findRecordsByFilter(
      'system_logs',
      "type = 'bia_credito_pedido'",
      '-created',
      5,
      0,
    )
    out.avisos_corretor = lc.length
  } catch (_) {}
  return e.json(200, out)
})

// --- ROTA: dispara manualmente (teste / uso do Mauro) ---
// GET /backend/v1/bia/credito/avisar?cliente=<id>
routerAdd('GET', '/backend/v1/bia/credito/avisar', (e) => {
  var cid = String(e.request.url.query().get('cliente') || '')
  if (!cid) return e.json(400, { erro: 'cliente obrigatorio' })
  var customer = null
  try {
    customer = $app.findRecordById('customers', cid)
  } catch (_) {
    return e.json(404, { erro: 'cliente nao encontrado' })
  }
  var nome = customer.getString('name') || 'Cliente'
  var fone = (customer.getString('phone') || '').replace(/\D/g, '')
  var res = { ok: true, cliente: nome, telefone: fone }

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

  function envia(destino, texto) {
    if (!token || !phoneId) return { enviado: false, motivo: 'sem credencial' }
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
          to: destino,
          type: 'text',
          text: { body: texto },
        }),
        timeout: 15,
      })
      var ok = !!(r && r.statusCode >= 200 && r.statusCode < 300)
      var b = ''
      try {
        b = String(r.body || '').substring(0, 300)
      } catch (_) {}
      return { enviado: ok, status: r ? r.statusCode : 0, resposta: b }
    } catch (err) {
      return { enviado: false, motivo: String(err).substring(0, 120) }
    }
  }

  res.corretor = envia(
    '5548999728050',
    '*ANALISE DE CREDITO — ACOMPANHAR*\n\nCliente: ' +
      nome +
      '\nTelefone: ' +
      (fone || '-') +
      '\n\nA Bia encaminhou para a Neuci (JN Assessoria Caixa). Acompanhe o retorno.',
  )

  if (fone) {
    res.agente = envia(
      '554899020349',
      '*NOVO CLIENTE PARA ANALISE DE CREDITO*\n\nCliente: ' +
        nome +
        '\nTelefone: ' +
        fone +
        '\n\nVeio pela Bia, da BRF Imoveis. Pode entrar em contato para a analise?',
    )
  }

  try {
    customer.set('credit_analysis_status', 'enviado_para_analise')
    $app.saveNoValidate(customer)
  } catch (_) {}
  return e.json(200, res)
})

// --- HANDLER: nova mensagem da Bia pedindo analise de credito ---
onRecordAfterCreateSuccess((e) => {
  try {
    var rec = e.record
    if (!rec) return e.next()
    if (rec.getString('sender') !== 'ai') return e.next()
    var content = rec.getString('content') || ''
    if (!content) return e.next()
    var customerId = rec.getString('customer_id') || ''
    if (!customerId) return e.next()

    var pediu =
      /an[aá]lise\s+de\s+cr[eé]dito/i.test(content) &&
      /(9902[\s-]?0349|99020|Neuci|Nenci|JN\s|correspondente)/i.test(content)
    if (!pediu) return e.next()

    var customer = null
    try {
      customer = $app.findRecordById('customers', customerId)
    } catch (_) {
      return e.next()
    }

    var fone = (customer.getString('phone') || '').replace(/\D/g, '')
    if (fone === '5548999728050' || fone.endsWith('999728050')) return e.next()

    // dedup 6h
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
        if (new Date(recs[i].getString('created')).getTime() > limite) {
          console.log('[BIA_CREDITO] Aviso recente ja enviado — dedup')
          return e.next()
        }
      }
    } catch (_) {}

    var nome = customer.getString('name') || 'Cliente'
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

    function enviar(destino, texto) {
      if (!token || !phoneId) return { ok: false, motivo: 'sem credencial' }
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
            to: destino,
            type: 'text',
            text: { body: texto },
          }),
          timeout: 15,
        })
        var ok = !!(r && r.statusCode >= 200 && r.statusCode < 300)
        var corpo = ''
        try {
          corpo = String(r.body || '').substring(0, 250)
        } catch (_) {}
        return { ok: ok, status: r ? r.statusCode : 0, corpo: corpo }
      } catch (err) {
        return { ok: false, motivo: String(err).substring(0, 120) }
      }
    }

    // 1) corretor
    var rc = enviar(
      '5548999728050',
      '*ANALISE DE CREDITO — CLIENTE ENCAMINHADO*\n\n*Cliente:* ' +
        nome +
        '\n*Telefone:* ' +
        (fone || 'nao informado') +
        '\n\nA Bia encaminhou para a Neuci (JN Assessoria Caixa, 48 9902-0349).' +
        '\n\n*Acao:* acompanhe o retorno. Com o valor aprovado, ofereca os imoveis que cabem no bolso dele.' +
        '\n\n_Mensagem da Bia:_ ' +
        content.substring(0, 220),
    )

    // 2) agente
    var ra = enviar(
      '554899020349',
      '*NOVO CLIENTE PARA ANALISE DE CREDITO*\n\n*Cliente:* ' +
        nome +
        '\n*Telefone:* ' +
        (fone || 'nao informado') +
        '\n\nVeio pela Bia, da BRF Imoveis. Pode entrar em contato para fazer a analise?',
    )
    if (!ra.ok && ra.status === 400) {
      console.log(
        '[BIA_CREDITO] Agente nao recebeu (provavel janela 24h). Corretor avisado para repassar.',
      )
    }

    // 3) marca cliente
    try {
      customer.set('credit_analysis_status', 'pedido_pela_bia')
      if (!customer.getString('credit_analysis_offered_at')) {
        customer.set('credit_analysis_offered_at', new Date().toISOString())
      }
      $app.saveNoValidate(customer)
    } catch (_) {}

    // 4) registros
    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(col)
      lg.set('user_id', customer.getString('user_id') || '')
      lg.set('type', 'bia_credito_pedido')
      lg.set(
        'message',
        rc.ok
          ? 'Credito: corretor avisado (' + nome + ')'
          : 'Credito: FALHA aviso corretor (' + nome + ')',
      )
      lg.set(
        'details',
        JSON.stringify({
          customer_id: customerId,
          nome: nome,
          fone: fone,
          corretor: rc.ok,
          corretor_status: rc.status,
          agente: ra.ok,
          agente_status: ra.status,
        }),
      )
      $app.saveNoValidate(lg)
    } catch (_) {}

    try {
      var col2 = $app.findCollectionByNameOrId('system_logs')
      var lg2 = new Record(col2)
      lg2.set('user_id', customer.getString('user_id') || '')
      lg2.set('type', 'bia_credito_agente')
      lg2.set(
        'message',
        ra.ok
          ? 'Credito: agente avisada (' + nome + ')'
          : 'Credito: agente NAO recebeu (' + nome + ')',
      )
      lg2.set(
        'details',
        JSON.stringify({
          customer_id: customerId,
          nome: nome,
          fone: fone,
          status: ra.status,
          corpo: ra.corpo || ra.motivo || '',
        }),
      )
      $app.saveNoValidate(lg2)
    } catch (_) {}
  } catch (outer) {
    console.warn('[BIA_CREDITO] Erro seguro: ' + String(outer))
  }
  return e.next()
}, 'conversations')
