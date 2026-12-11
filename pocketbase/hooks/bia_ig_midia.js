// O QUE ESTÁ NO PERFIL DO INSTAGRAM AGORA (11/12/2026, Vini)
//
// GET /backend/v1/bia/ig/midia?k=brf-analista-2026&n=10
//
// Lê as últimas mídias publicadas no @brfimoveis direto da Graph API, usando o
// token de Página + appsecret_proof. Serve para provar se um post saiu de
// verdade, sem depender do que o CRM gravou.
routerAdd('GET', '/backend/v1/bia/ig/midia', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var n = parseInt(String(q.get('n') || '10'), 10)
    if (isNaN(n) || n < 1) n = 10

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(user.getString('meta_instagram_page_token') || '').trim()
    var secret = String(user.getString('meta_app_secret') || '').trim()

    var G = 'https://graph.facebook.com/v22.0'
    var proof = ''
    try {
      if (secret) proof = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    function get(url) {
      try {
        var r = $http.send({ url: url, method: 'GET', timeout: 40 })
        return { status: r.statusCode, json: r.json, raw: String(r.raw || '').substring(0, 200) }
      } catch (err) {
        return { status: -1, erro: String(err).substring(0, 150) }
      }
    }

    // quem é o IG da página
    var rMe = get(
      G +
        '/me?fields=id,name,instagram_business_account{id,username}&access_token=' +
        encodeURIComponent(token) +
        proof,
    )
    var igId = ''
    var igUser = ''
    if (rMe.status === 200 && rMe.json && rMe.json.instagram_business_account) {
      igId = String(rMe.json.instagram_business_account.id || '')
      igUser = String(rMe.json.instagram_business_account.username || '')
    }
    if (!igId) {
      return e.json(200, { ok: false, erro: 'sem instagram na pagina', me: rMe.json || rMe.raw })
    }

    // últimas mídias
    var rM = get(
      G +
        '/' +
        encodeURIComponent(igId) +
        '/media?fields=id,caption,media_type,permalink,timestamp&limit=' +
        n +
        '&access_token=' +
        encodeURIComponent(token) +
        proof,
    )
    if (rM.status !== 200 || !rM.json || !rM.json.data) {
      return e.json(200, {
        ok: false,
        erro: 'falha ao listar midia',
        status: rM.status,
        detalhe: rM.json || rM.raw,
      })
    }

    var lista = []
    for (var i = 0; i < rM.json.data.length; i++) {
      var m = rM.json.data[i]
      lista.push({
        id: String(m.id || ''),
        quando: String(m.timestamp || ''),
        tipo: String(m.media_type || ''),
        link: String(m.permalink || ''),
        legenda: String(m.caption || '').substring(0, 90),
      })
    }

    return e.json(200, {
      ok: true,
      conta: '@' + igUser,
      ig_id: igId,
      total: lista.length,
      midias: lista,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
