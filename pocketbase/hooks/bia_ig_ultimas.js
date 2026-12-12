// O QUE SAIU DE VERDADE NO INSTAGRAM (12/12/2026, Vini)
//
// GET /backend/v1/bia/ig/ultimas?k=brf-analista-2026&n=6
//
// Lê o PERFIL, não a nossa agenda: devolve as últimas mídias publicadas na
// conta @brfimoveis com a legenda completa. É a única prova de que o post
// saiu com o texto (e o contato) que planejamos — a agenda só diz que o
// registro mudou de status.
routerAdd('GET', '/backend/v1/bia/ig/ultimas', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var n = parseInt(String(q.get('n') || '6'), 10)
    if (!n || n < 1) n = 6
    if (n > 25) n = 25

    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(us[0].getString('meta_instagram_page_token') || '').trim()
    var igId = String(us[0].getString('meta_instagram_business_id') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()
    if (!token || !igId) return e.json(200, { ok: false, erro: 'credencial ausente' })
    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    var G = 'https://graph.facebook.com/v22.0'
    var r = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media?fields=id,caption,permalink,timestamp,media_type&limit=' +
        n +
        '&access_token=' +
        encodeURIComponent(token) +
        pf,
      method: 'GET',
      timeout: 40,
    })
    if (r.statusCode < 200 || r.statusCode >= 300 || !r.json || !r.json.data) {
      var erro = ''
      try {
        erro = r.json && r.json.error ? String(r.json.error.message) : String(r.raw || '')
      } catch (_) {}
      return e.json(200, { ok: false, erro: erro.substring(0, 200), status: r.statusCode })
    }

    var posta = []
    for (var i = 0; i < r.json.data.length; i++) {
      var m = r.json.data[i]
      var cap = String(m.caption || '')
      posta.push({
        quando: String(m.timestamp || ''),
        tipo: String(m.media_type || ''),
        link: String(m.permalink || ''),
        legenda_chars: cap.length,
        tem_whatsapp:
          cap.indexOf('99209') !== -1 ||
          cap.indexOf('whatsapp') !== -1 ||
          cap.indexOf('Bia') !== -1,
        legenda: cap.substring(0, 500),
      })
    }
    return e.json(200, {
      ok: true,
      conta: 'brfimoveis',
      total: posta.length,
      com_contato: posta.filter(function (x) {
        return x.tem_whatsapp
      }).length,
      posts: posta,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
