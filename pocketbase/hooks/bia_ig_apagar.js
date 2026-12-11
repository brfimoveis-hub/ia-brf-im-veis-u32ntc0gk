// APAGAR MÍDIA DO INSTAGRAM — v2 com diagnóstico de permissão (11/12/2026)
//
// GET /backend/v1/bia/ig/apagar?k=...&mid=<media_id>&confirmar=SIM
//
// A v1 deu "(#10) Insufficient permissions" e eu não sabia distinguir:
//   - falta a permissão instagram_content_publish (não é isso: publicar funciona)
//   - o token é de PÁGINA e a exclusão exige token de USUÁRIO com instagram_manage_contents
//
// Esta versão tenta as duas formas e devolve qual funcionou:
//   1) DELETE /{media-id}?media_type=IMAGE  com o token de Página
//   2) DELETE /{media-id}?media_type=IMAGE  com o token de usuário (meta_instagram_user_token)
//   3) GET /{media-id}                        (só para confirmar se ainda existe)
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

    var secret = ''
    try {
      secret = String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}

    var candidatos = []
    try {
      var t1 = String(user.getString('meta_instagram_page_token') || '').trim()
      if (t1) candidatos.push({ nome: 'meta_instagram_page_token', valor: t1 })
    } catch (_) {}
    try {
      var t2 = String(user.getString('meta_instagram_user_token') || '').trim()
      if (t2) candidatos.push({ nome: 'meta_instagram_user_token', valor: t2 })
    } catch (_) {}

    var G = 'https://graph.facebook.com/v22.0'
    var tentativas = []

    for (var i = 0; i < candidatos.length; i++) {
      var tk = candidatos[i].valor
      var proof = ''
      try {
        if (secret) proof = '&appsecret_proof=' + $security.hs256(tk, secret)
      } catch (_) {}
      try {
        var r = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(mid) +
            '?media_type=IMAGE&access_token=' +
            encodeURIComponent(tk) +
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
        tentativas.push({
          token: candidatos[i].nome,
          status: r.statusCode,
          resposta: corpo.substring(0, 260),
        })
        if (r.statusCode >= 200 && r.statusCode < 300) {
          return e.json(200, {
            ok: true,
            midia: mid,
            funcionou_com: candidatos[i].nome,
            tentativas: tentativas,
          })
        }
      } catch (err) {
        tentativas.push({ token: candidatos[i].nome, erro: String(err).substring(0, 150) })
      }
    }

    // confere se a mídia ainda existe
    var ainda = null
    if (candidatos.length) {
      var t0 = candidatos[0].valor
      var pf = ''
      try {
        if (secret) pf = '&appsecret_proof=' + $security.hs256(t0, secret)
      } catch (_) {}
      try {
        var rg = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(mid) +
            '?fields=id,permalink,timestamp&access_token=' +
            encodeURIComponent(t0) +
            pf,
          method: 'GET',
          timeout: 30,
        })
        ainda = { status: rg.statusCode, corpo: String(rg.raw || '').substring(0, 200) }
      } catch (err) {
        ainda = { erro: String(err).substring(0, 120) }
      }
    }

    return e.json(200, {
      ok: false,
      midia: mid,
      tentativas: tentativas,
      ainda_existe: ainda,
      veredito:
        'A exclusão por API exige a permissão instagram_manage_contents no token. ' +
        'Se nenhum token a tem, o post só sai apagando pelo app do Instagram.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
