// DIAGNÓSTICO DA ENTRADA (Meta -> webhook): o canal está entregando?
//
// GET /backend/v1/bia/entrada/diag?k=brf-analista-2026
//
// POR QUE (08/12/2026): o Mauro disse "a Bia parou de responder". Medi:
//   - motor responde (simulador: 14s, texto e voz ok)
//   - webhook responde 200 no GET (handshake) e 200 no POST com payload real
//   - mas NENHUMA mensagem de cliente entrou desde 00:54
// Então a pergunta é: a Meta está ENTREGANDO? Esta rota pergunta à Meta:
//   1. quais apps estão inscritos no WABA (se o nosso sumiu, nada é entregue)
//   2. o campo "messages" está assinado na inscrição
//   3. taxa de qualidade e estado do número
// Só LÊ da Meta. Não envia nada a cliente, não altera nada.
routerAdd('GET', '/backend/v1/bia/entrada/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    // o token da Meta NAO fica nos segredos: fica em users.meta_whatsapp_access_token
    var token = ''
    var out_phone_from_user = ''
    var out_waba_from_user = ''
    try {
      var us = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != ''",
        'created',
        1,
        0,
      )
      if (us && us.length > 0) {
        token = String(us[0].getString('meta_whatsapp_access_token') || '')
        out_phone_from_user = String(us[0].getString('meta_whatsapp_phone_number_id') || '')
        out_waba_from_user = String(us[0].getString('meta_whatsapp_business_id') || '')
      }
    } catch (errTok) {}

    var waba = out_waba_from_user || '3542548689255402'
    var phoneId = out_phone_from_user || '1239571259250639'

    var out = {
      ok: true,
      tem_token: !!token,
      waba: waba,
      phone_id: phoneId,
      token_len: token.length,
    }

    if (!token) {
      out.erro = 'sem token da Meta nos segredos'
      return e.json(200, out)
    }

    // 1) QUEM ESTA INSCRITO NO WABA
    try {
      var r1 = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + waba + '/subscribed_apps?access_token=' + token,
        method: 'GET',
        timeout: 25,
      })
      out.subscribed_apps_status = r1.statusCode
      out.subscribed_apps = r1.json
      var possui = false
      try {
        var arr = (r1.json && r1.json.data) || []
        // conta quantos apps e quais campos
        out.apps_count = arr.length
        var campos = []
        for (var i = 0; i < arr.length; i++) {
          var a = arr[i] || {}
          if (a.subscribed_fields) campos = campos.concat(a.subscribed_fields)
        }
        out.campos_assinados = campos
        for (var j = 0; j < campos.length; j++) {
          if (String(campos[j]) === 'messages') possui = true
        }
      } catch (_) {}
      out.campo_messages_assinado = possui
    } catch (err1) {
      out.erro_subscribed_apps = String(err1).substring(0, 250)
    }

    // 2) ESTADO DO NUMERO
    try {
      var r2 = $http.send({
        url:
          'https://graph.facebook.com/v21.0/' +
          phoneId +
          '?fields=display_phone_number,quality_rating,account_mode,status,name_status&access_token=' +
          token,
        method: 'GET',
        timeout: 25,
      })
      out.numero_status = r2.statusCode
      out.numero = r2.json
    } catch (err2) {
      out.erro_numero = String(err2).substring(0, 250)
    }

    // 3) VEREDITO EM UMA LINHA
    if (out.campo_messages_assinado === true) {
      out.veredito = 'Webhook assinado no campo messages: a Meta DEVE estar entregando.'
    } else if (out.campo_messages_assinado === false) {
      out.veredito =
        'ATENCAO: o campo "messages" NAO esta assinado. Nesse estado a Meta nao entrega mensagem nenhuma ao webhook.'
    } else {
      out.veredito = 'Nao consegui ler a inscricao do WABA.'
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
