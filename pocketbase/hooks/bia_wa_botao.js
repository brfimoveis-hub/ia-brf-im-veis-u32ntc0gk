// DIAGNÓSTICO DO BOTÃO "FALE COM A BIA" (12/12/2026, Vini)
//
// GET /backend/v1/bia/wa/botao?k=brf-analista-2026
//
// Responde, sem mandar nada a cliente, o que importa para o botão do site:
//   1. o número oficial do WhatsApp e o phone_number_id;
//   2. se o WABA está inscrito NESTE app (é o que faz a mensagem do botão
//      chegar na Bia) — a Meta responde quais apps estão inscritos;
//   3. o status do número (GREEN/LIVE) e a qualidade;
//   4. as últimas mensagens RECEBIDAS de verdade, para provar que o canal anda.
routerAdd('GET', '/backend/v1/bia/wa/botao', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(us[0].getString('meta_whatsapp_access_token') || '').trim()
    var waba = String(us[0].getString('meta_whatsapp_business_account_id') || '').trim()
    var phoneId = String(us[0].getString('meta_whatsapp_phone_number_id') || '').trim()
    var numero = String(us[0].getString('meta_whatsapp_numero') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()
    if (!token) {
      // token pode estar em outro campo; tenta o de instagram nao serve, avisa
      return e.json(200, {
        ok: false,
        erro: 'meta_whatsapp_access_token vazio no cadastro',
        campos: {
          waba: waba ? 'preenchido' : 'vazio',
          phone_id: phoneId ? 'preenchido' : 'vazio',
          numero: numero || '(vazio)',
        },
      })
    }
    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}
    var G = 'https://graph.facebook.com/v22.0'
    var out = { ok: true, numero: numero, phone_number_id: phoneId, waba: waba }

    // 1) status do numero
    try {
      var r1 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(phoneId) +
          '?fields=display_phone_number,verified_name,quality_rating,status,account_mode&access_token=' +
          encodeURIComponent(token) +
          pf,
        method: 'GET',
        timeout: 25,
      })
      out.numero_status = r1.json || { status_http: r1.statusCode }
    } catch (e1) {
      out.numero_status = 'erro: ' + String(e1).substring(0, 120)
    }

    // 2) QUEM ESTA INSCRITO no WABA — e o que decide se o botao chega na Bia
    try {
      var r2 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(waba) +
          '/subscribed_apps?access_token=' +
          encodeURIComponent(token) +
          pf,
        method: 'GET',
        timeout: 25,
      })
      out.apps_inscritos = r2.json || { status_http: r2.statusCode }
    } catch (e2) {
      out.apps_inscritos = 'erro: ' + String(e2).substring(0, 120)
    }

    // 3) ultimas mensagens RECEBIDAS de verdade (prova de que o canal anda)
    try {
      var recs = $app.findRecordsByFilter('conversations', "sender = 'customer'", '-created', 8, 0)
      var ult = []
      for (var i = 0; i < recs.length; i++) {
        ult.push({
          quando: String(recs[i].getString('created') || ''),
          canal: String(recs[i].getString('channel') || ''),
          texto: String(recs[i].getString('content') || '').substring(0, 60),
        })
      }
      out.ultimas_recebidas = ult
    } catch (e3) {
      out.ultimas_recebidas = 'erro: ' + String(e3).substring(0, 120)
    }

    return e.json(200, out)
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
