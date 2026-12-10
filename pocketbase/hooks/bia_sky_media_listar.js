// LISTAR O QUE EXISTE DE FATO NA CONTA (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/media_listar?k=brf-analista-2026
//
// Lê a borda /media do Instagram @brfimoveis com o token de Página. Se um
// post foi publicado, ele APARECE aqui. É a prova de que o conteúdo existe
// na conta e não só que a API devolveu um id.
routerAdd('GET', '/backend/v1/bia/sky/media_listar', (e) => {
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
    } catch (_) {}
    var igId = ''
    try {
      igId = String(user.getString('meta_instagram_business_id') || '').trim()
    } catch (_) {}
    var appSecret = ''
    try {
      appSecret = String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}
    if (!token || !igId) return e.json(200, { ok: false, erro: 'sem token ou ig id' })

    var prova = ''
    try {
      if (appSecret) prova = '&appsecret_proof=' + $security.hs256(token, appSecret)
    } catch (_) {}

    // perfil: quantos posts a conta declara ter
    var perfil = {}
    try {
      var rp = $http.send({
        url:
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(igId) +
          '?fields=username,media_count,followers_count&access_token=' +
          encodeURIComponent(token) +
          prova,
        method: 'GET',
        timeout: 30,
      })
      if (rp.statusCode === 200 && rp.json) perfil = rp.json
    } catch (_) {}

    // lista das publicações reais
    var lista = []
    var erro = ''
    try {
      var r = $http.send({
        url:
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(igId) +
          '/media?fields=id,caption,permalink,timestamp,media_type&limit=30&access_token=' +
          encodeURIComponent(token) +
          prova,
        method: 'GET',
        timeout: 40,
      })
      if (r.statusCode === 200 && r.json && r.json.data) {
        for (var i = 0; i < r.json.data.length; i++) {
          var m = r.json.data[i]
          var cap = String(m.caption || '')
          lista.push({
            id: String(m.id || ''),
            quando: String(m.timestamp || ''),
            tipo: String(m.media_type || ''),
            permalink: String(m.permalink || ''),
            inicio: cap.substring(0, 60),
          })
        }
      } else {
        try {
          erro = String(r.json.error.message || '')
        } catch (_) {}
        if (!erro) erro = 'HTTP ' + r.statusCode
      }
    } catch (err) {
      erro = String(err).substring(0, 200)
    }

    return e.json(200, {
      ok: true,
      conta: perfil.username || '',
      media_count: perfil.media_count,
      seguidores: perfil.followers_count,
      total_listado: lista.length,
      posts: lista,
      erro: erro,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
