// DIAGNÓSTICO DO BOTÃO "FALE COM A BIA" (12/12/2026, Vini)
//
// GET /backend/v1/bia/wa/botao?k=brf-analista-2026
//
// Responde, sem mandar nada a cliente, o que importa para o botão do site:
//   1. o número oficial e o status dele (GREEN/LIVE/CONNECTED);
//   2. de qual WABA esse número faz parte (vem da própria Meta);
//   3. quais apps estão INSCRITOS nesse WABA — é isso que faz a mensagem do
//      botão chegar na Bia. Se o app deste projeto não estiver na lista, a
//      mensagem entra no WhatsApp mas NÃO chega em ninguém;
//   4. as últimas mensagens RECEBIDAS de verdade, como prova do canal.
//
// O QUE MOTIVOU: em 12/12 o dono disse que o botão do site não funciona. A
// leitura cega de sempre: /bia/wa/* devolve 404, e o readiness acusa token
// vazio. Aqui a leitura é feita na Meta, não em campo espelho.
routerAdd('GET', '/backend/v1/bia/wa/botao', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(us[0].getString('meta_whatsapp_access_token') || '').trim()
    var phoneId = String(us[0].getString('meta_whatsapp_phone_number_id') || '').trim()
    var numero = String(us[0].getString('meta_whatsapp_numero') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()

    var out = { ok: true, numero: numero, phone_number_id: phoneId }

    if (!token) {
      out.ok = false
      out.erro = 'meta_whatsapp_access_token vazio no cadastro'
      out.dica = 'o canal pode estar funcionando; este campo espelho e que esta vazio'
    } else {
      var pf = ''
      try {
        if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
      } catch (_) {}
      var G = 'https://graph.facebook.com/v22.0'

      // 1 + 2) status do numero e o WABA dele
      var waba = ''
      try {
        var r1 = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(phoneId) +
            '?fields=display_phone_number,verified_name,quality_rating,status,account_mode,whatsapp_business_account&access_token=' +
            encodeURIComponent(token) +
            pf,
          method: 'GET',
          timeout: 25,
        })
        out.numero_status = r1.json || { status_http: r1.statusCode }
        try {
          if (r1.json && r1.json.whatsapp_business_account) {
            waba = String(r1.json.whatsapp_business_account.id || '')
          }
        } catch (_) {}
      } catch (e1) {
        out.numero_status = 'erro: ' + String(e1).substring(0, 120)
      }
      out.waba_descoberto = waba

      // 3) quem esta inscrito no WABA
      if (waba) {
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
      }
    }

    // 4) ultimas mensagens recebidas de verdade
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
