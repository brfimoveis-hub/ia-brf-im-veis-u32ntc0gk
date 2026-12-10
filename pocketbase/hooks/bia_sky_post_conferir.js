// CONFERIR UM POST PUBLICADO (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/post?k=brf-analista-2026&id=<media_id>
//     ou ?permalink=1  (pega o último publicado)
//
// Lê da Graph API, com o token da Página, a legenda e o permalink REAIS do
// post. Serve para provar o que foi publicado sem depender do conector do
// Maestro (que está amarrado a outra conta). Só lê.
routerAdd('GET', '/backend/v1/bia/sky/post', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = ''
    try {
      token = String(user.getString('meta_instagram_page_token') || '').trim()
      if (!token) token = String(user.getString('meta_page_access_token') || '').trim()
    } catch (_) {}
    var appSecret = ''
    try {
      appSecret = String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}
    if (!token) return e.json(200, { ok: false, erro: 'sem token' })

    var prova = ''
    try {
      if (appSecret) prova = '&appsecret_proof=' + $security.hs256(token, appSecret)
    } catch (_) {}

    var mid = String(q.get('id') || '').trim()

    // sem id: pega o último publicado pelo publicador
    if (!mid) {
      try {
        var ult = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_ok'", '-created', 1, 0)
        if (ult && ult.length) {
          var det = {}
          try {
            det = JSON.parse(String(ult[0].getString('details') || '{}'))
          } catch (_) {}
          mid = String(det.media_id || '')
        }
      } catch (_) {}
    }
    if (!mid) return e.json(200, { ok: false, erro: 'nenhum media_id para conferir' })

    var r = $http.send({
      url:
        'https://graph.facebook.com/v22.0/' +
        encodeURIComponent(mid) +
        '?fields=id,caption,permalink,timestamp,media_type,media_url&access_token=' +
        encodeURIComponent(token) +
        prova,
      method: 'GET',
      timeout: 30,
    })

    if (r.statusCode !== 200 || !r.json) {
      var em = ''
      try {
        em = String(r.json.error.message || '')
      } catch (_) {}
      return e.json(200, { ok: false, id: mid, http: r.statusCode, erro: em })
    }

    var cap = String(r.json.caption || '')
    return e.json(200, {
      ok: true,
      id: String(r.json.id || ''),
      permalink: String(r.json.permalink || ''),
      quando: String(r.json.timestamp || ''),
      tipo: String(r.json.media_type || ''),
      caption: cap,
      tem_direct: cap.indexOf('direct') !== -1 || cap.indexOf('Direct') !== -1,
      tem_wa_me: cap.indexOf('wa.me') !== -1,
      tem_bia: cap.indexOf('Bia') !== -1,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
