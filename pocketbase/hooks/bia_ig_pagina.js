// INSTAGRAM NO TOKEN DE PÁGINA (10/12/2026, Vini) — consulta direta
//
// GET /backend/v1/bia/ig/pagina?k=brf-analista-2026
//
// O token gravado no CRM é um TOKEN DE PÁGINA (medido 10/12: /me devolve
// "www.brfimoveis.com.br"). Com token de Página, `/me` JÁ É a Página e
// `/me/accounts` volta vazio — foi por isso que o diagnóstico anterior concluiu
// "nenhuma Página com Instagram". Aqui a pergunta é feita do jeito certo:
//
//   /me?fields=instagram_business_account{id,username}   -> o IG da Página
//   /me/permissions                                      -> escopos concedidos
//   /{ig_id}/content_publishing_limit                    -> pode publicar?
//
// Todas as chamadas levam appsecret_proof (o app exige; sem ele a Meta responde
// 400 "API calls from the server require an appsecret_proof argument").
// Não publica nada. Não devolve o token.
routerAdd('GET', '/backend/v1/bia/ig/pagina', (e) => {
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

    var appSecret = ''
    try {
      appSecret = String(user.getString('meta_app_secret') || '').trim()
      if (!appSecret) appSecret = String(user.getString('meta_instagram_app_secret') || '').trim()
    } catch (_) {}
    if (!appSecret) {
      try {
        appSecret = String($os.getenv('META_APP_SECRET') || '').trim()
      } catch (_) {}
    }

    var token = ''
    var origem = ''
    var tentativas = [
      'meta_instagram_page_token',
      'meta_page_access_token',
      'meta_instagram_user_token',
    ]
    for (var t = 0; t < tentativas.length && !token; t++) {
      try {
        var v = String(user.getString(tentativas[t]) || '').trim()
        if (v) {
          token = v
          origem = tentativas[t]
        }
      } catch (_) {}
    }

    var out = {
      ok: true,
      tem_token: !!token,
      token_origem: origem,
      token_chars: token.length,
      tem_app_secret: !!appSecret,
      passos: [],
    }
    if (!token) {
      out.ok = false
      out.erro = 'sem token'
      return e.json(200, out)
    }

    var G = 'https://graph.facebook.com/v22.0'

    function chama(caminho) {
      var u = G + caminho
      if (appSecret) {
        try {
          var p = $security.hs256(token, appSecret)
          u = u + (u.indexOf('?') === -1 ? '?' : '&') + 'appsecret_proof=' + p
        } catch (_) {}
      }
      try {
        var r = $http.send({ url: u, method: 'GET', timeout: 30 })
        var j = null
        try {
          j = r.json
        } catch (_) {}
        return {
          status: r.statusCode,
          json: j,
          erro: j && j.error ? String(j.error.message) : String(r.raw || '').substring(0, 220),
        }
      } catch (err) {
        return { status: -1, erro: String(err).substring(0, 200) }
      }
    }

    // 1) quem é /me (com token de Página: a própria Página)
    var r1 = chama(
      '/me?fields=id,name,instagram_business_account{id,username}&access_token=' +
        encodeURIComponent(token),
    )
    out.me = { status: r1.status }
    if (r1.json) {
      out.me.nome = String(r1.json.name || '')
      out.me.id = String(r1.json.id || '')
      if (r1.json.instagram_business_account) {
        out.me.instagram = {
          id: String(r1.json.instagram_business_account.id || ''),
          username: String(r1.json.instagram_business_account.username || ''),
        }
      }
    } else {
      out.me.erro = r1.erro
    }

    // 2) permissões concedidas
    var r2 = chama('/me/permissions?access_token=' + encodeURIComponent(token))
    var escopos = []
    var outros = []
    if (r2.status === 200 && r2.json && r2.json.data) {
      for (var i = 0; i < r2.json.data.length; i++) {
        var d = r2.json.data[i]
        var st = String(d.status)
        if (st === 'granted') escopos.push(String(d.permission))
        else outros.push(String(d.permission) + '=' + st)
      }
      out.permissoes = { ok: true, concedidas: escopos, nao_concedidas: outros }
    } else {
      out.permissoes = { ok: false, status: r2.status, erro: r2.erro }
    }

    // 3) publica?
    if (out.me && out.me.instagram && out.me.instagram.id) {
      var igId = out.me.instagram.id
      var r3 = chama(
        '/' +
          encodeURIComponent(igId) +
          '/content_publishing_limit?fields=quota_usage,config&access_token=' +
          encodeURIComponent(token),
      )
      out.publicacao = { status: r3.status }
      if (r3.status === 200 && r3.json && r3.json.data && r3.json.data[0]) {
        out.publicacao.pode = true
        out.publicacao.cota = r3.json.data[0]
      } else {
        out.publicacao.pode = false
        out.publicacao.erro = r3.erro
      }
    } else {
      out.publicacao = { pode: false, erro: 'nenhuma conta do Instagram na Pagina' }
    }

    out.pode_publicar = !!(out.publicacao && out.publicacao.pode)
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
