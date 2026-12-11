// APAGAR UMA MÍDIA DO INSTAGRAM + VER QUEM ESTÁ PUBLICANDO (11/12/2026, Vini)
//
// GET /backend/v1/bia/ig/apagar?k=...&mid=<media_id>&confirmar=SIM
//   apaga uma mídia do perfil (DELETE /{media-id}?media_type=IMAGE)
//
// GET /backend/v1/bia/ig/quempublica?k=...
//   lista TODOS os posts de scheduled_posts que já saíram (status publicado) ou
//   estão agendados para as próximas horas, com dono e horário, para descobrir
//   qual rotina está publicando de 30 em 30 minutos.
routerAdd('GET', '/backend/v1/bia/ig/apagar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var mid = String(q.get('mid') || '').trim()
    if (!mid) return e.json(400, { ok: false, erro: 'informe &mid=' })
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(user.getString('meta_instagram_page_token') || '').trim()
    var secret = String(user.getString('meta_app_secret') || '').trim()
    var proof = ''
    try {
      if (secret) proof = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    var r = $http.send({
      url:
        'https://graph.facebook.com/v22.0/' +
        encodeURIComponent(mid) +
        '?media_type=IMAGE&access_token=' +
        encodeURIComponent(token) +
        proof,
      method: 'DELETE',
      timeout: 40,
    })

    var corpo = ''
    try {
      corpo = JSON.stringify(r.json)
    } catch (_) {
      corpo = String(r.raw || '').substring(0, 200)
    }

    return e.json(200, {
      ok: r.statusCode >= 200 && r.statusCode < 300,
      midia: mid,
      status: r.statusCode,
      resposta: corpo,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})

routerAdd('GET', '/backend/v1/bia/ig/quempublica', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var todos = $app.findRecordsByFilter('scheduled_posts', 'id != ""', '-scheduled_at', 300, 0)
    var porDono = {}
    var publicados = []
    var proximos = []
    for (var i = 0; i < todos.length; i++) {
      var r = todos[i]
      var dono = String(r.getString('created_by') || '(vazio)')
      porDono[dono] = (porDono[dono] || 0) + 1
      var st = String(r.getString('status') || '')
      if (st === 'publicado' && publicados.length < 25) {
        publicados.push({
          dono: dono,
          quando: String(r.getString('scheduled_at') || ''),
          publi: String(r.getString('published_at') || ''),
          ig: String(r.getString('ig_post_id') || ''),
        })
      }
      if (proximos.length < 15 && (st === 'agendado' || st === 'rascunho')) {
        proximos.push({
          dono: dono,
          status: st,
          quando: String(r.getString('scheduled_at') || ''),
        })
      }
    }

    return e.json(200, {
      ok: true,
      total: todos.length,
      por_dono: porDono,
      publicados: publicados,
      proximos: proximos,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
