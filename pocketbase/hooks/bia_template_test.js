// ============================================================================
// TESTE DO CAMINHO DE TEMPLATE — envia para o PRÓPRIO MAURO, nunca a cliente.
// GET /backend/v1/bia/test_template_send?confirm=1
//
// Valida que:
//  1. o template brf_retomada_imovel existe na Meta e qual o status;
//  2. o envio `type: 'template'` com o parâmetro do primeiro nome é aceito
//     pela Cloud API (HTTP 2xx + wamid).
// Destino fixo: 5548999728050 (o próprio dono). Não aceita outro número.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/test_template_send', (e) => {
  var q = {}
  try {
    q = e.requestInfo().query || {}
  } catch (_) {}
  if (String(q.confirm || '') !== '1') {
    return e.json(200, {
      ok: false,
      aviso: 'Chame com ?confirm=1 para enviar uma mensagem de teste ao seu próprio WhatsApp.',
    })
  }

  var out = { passos: [] }
  function step(a, b, c) {
    out.passos.push({ passo: a, status: b, detalhe: c || '' })
  }

  var user = null
  try {
    var users = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (users && users.length > 0) user = users[0]
  } catch (_) {}
  if (!user) return e.json(200, { ok: false, erro: 'sem usuario' })

  var token = ''
  var phoneId = ''
  var wabaId = ''
  var secret = ''
  try {
    token = (user.getString('meta_whatsapp_access_token') || '').trim()
    phoneId = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
    wabaId = (user.getString('meta_whatsapp_business_id') || '').trim() || '3542548689255402'
    secret =
      (user.getString('meta_app_secret') || '').trim() ||
      (user.getString('meta_instagram_app_secret') || '').trim()
  } catch (_) {}
  if (!secret) {
    try {
      secret = String($os.getenv('META_APP_SECRET') || '').trim()
    } catch (_) {}
  }
  if (!token || !phoneId) return e.json(200, { ok: false, erro: 'credenciais ausentes' })

  var proof = ''
  if (secret) {
    try {
      proof = '?appsecret_proof=' + $security.hs256(String(token), secret)
    } catch (_) {}
  }

  // 1. status do template
  var TPL = 'brf_retomada_imovel'
  var status = ''
  try {
    var r1 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        wabaId +
        '/message_templates?name=' +
        TPL +
        (proof ? '&appsecret_proof=' + $security.hs256(String(token), secret) : ''),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 25,
    })
    if (r1 && r1.statusCode === 200 && r1.json && r1.json.data && r1.json.data.length) {
      status = String(r1.json.data[0].status || '').toUpperCase()
    }
  } catch (err1) {
    step('consultar template', 'fail', String(err1))
  }
  step('template na Meta', status === 'APPROVED' ? 'ok' : 'warn', status || 'nao encontrado')

  if (status !== 'APPROVED') {
    out.ok = false
    out.motivo = 'Template ainda nao aprovado (' + (status || 'desconhecido') + ')'
    return e.json(200, out)
  }

  // 2. envio de teste ao proprio Mauro
  var destino = '5548999728050'
  try {
    var res = $http.send({
      url: 'https://graph.facebook.com/v21.0/' + phoneId + '/messages' + proof,
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: destino,
        type: 'template',
        template: {
          name: TPL,
          language: { code: 'pt_BR' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: 'Mauro' }] }],
        },
      }),
      timeout: 25,
    })
    var ok = !!(res && res.statusCode >= 200 && res.statusCode < 300)
    var wamid = ''
    try {
      if (res && res.json && res.json.messages && res.json.messages[0])
        wamid = res.json.messages[0].id
    } catch (_) {}
    step('enviar template', ok ? 'ok' : 'fail', 'HTTP ' + (res ? res.statusCode : '?'))
    out.ok = ok
    out.wamid = wamid
    out.destino = destino
    out.resposta = String(
      (res && (res.json ? JSON.stringify(res.json) : res.raw || res.body)) || '',
    ).substring(0, 400)

    try {
      var logsCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'bia_template_test')
      lg.set('message', 'Teste de envio por template para o próprio Mauro: ok=' + ok)
      lg.set('details', JSON.stringify({ status: res ? res.statusCode : null, wamid: wamid }))
      $app.saveNoValidate(lg)
    } catch (_) {}
  } catch (err2) {
    step('enviar template', 'fail', String(err2))
    out.ok = false
  }

  return e.json(200, out)
})
