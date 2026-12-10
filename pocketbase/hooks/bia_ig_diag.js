// DIAGNÓSTICO REAL DO INSTAGRAM (10/12/2026, Vini) — v2 com appsecret_proof
//
// GET /backend/v1/bia/ig/diag?k=brf-analista-2026
//
// LIÇÃO DESTA ROTA (medido 10/12 14:57Z): com "Require App Secret" ativo no app
// Meta, TODA chamada feita do servidor precisa de `appsecret_proof` — sem ele a
// Meta responde 400 "API calls from the server require an appsecret_proof
// argument". Foi isso que fez a v1 acusar "token inválido" e "sem permissões"
// quando o token estava bom. O proof é hs256(access_token, app_secret).
//
// Consulta de verdade, sem publicar nada:
//   /me, /me/permissions, /me/accounts, /{page}?fields=instagram_business_account,
//   /{ig}/content_publishing_limit
routerAdd('GET', '/backend/v1/bia/ig/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = { ok: true, campos: {}, meta: {}, veredito: [] }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    out.user_id = user.id

    function tam(nome) {
      try {
        return String(user.getString(nome) || '').length
      } catch (_) {
        return -1
      }
    }
    out.campos = {
      meta_app_id: tam('meta_app_id'),
      meta_app_secret: tam('meta_app_secret'),
      meta_instagram_app_secret: tam('meta_instagram_app_secret'),
      meta_instagram_page_token: tam('meta_instagram_page_token'),
      meta_page_access_token: tam('meta_page_access_token'),
      meta_instagram_user_token: tam('meta_instagram_user_token'),
      meta_instagram_business_id: tam('meta_instagram_business_id'),
      instagram_username: tam('instagram_username'),
      meta_token_status: tam('meta_token_status'),
    }

    // app secret (para o proof) — testa os dois campos, depois env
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
    out.app_secret_chars = appSecret.length
    out.app_secret_ok = !!appSecret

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
    out.token_origem = origem || 'nenhum'
    out.token_prefixo = token ? token.substring(0, 6) : ''
    out.token_chars = token.length
    if (!token) {
      out.veredito.push('NAO HA TOKEN gravado no CRM: nada pode ser publicado.')
      out.pode_publicar = false
      return e.json(200, out)
    }

    // ---- helper: toda chamada leva appsecret_proof ----
    function proof(tk) {
      try {
        if (!appSecret || !tk) return ''
        return $security.hs256(String(tk), appSecret)
      } catch (_) {
        return ''
      }
    }

    function api(url, tk) {
      var u = url
      var p = proof(tk || token)
      if (p) u = u + (u.indexOf('?') === -1 ? '?' : '&') + 'appsecret_proof=' + p
      try {
        var r = $http.send({ url: u, method: 'GET', timeout: 25 })
        return { status: r.statusCode, json: r.json, raw: String(r.raw || '').substring(0, 250) }
      } catch (err) {
        return { status: -1, erro: String(err).substring(0, 200) }
      }
    }

    var G = 'https://graph.facebook.com/v22.0'

    // ---------- 1) de quem é o token ----------
    var rMe = api(G + '/me?fields=id,name&access_token=' + encodeURIComponent(token), token)
    out.meta.me = rMe.status
    if (rMe.status === 200 && rMe.json) {
      out.meta.me_nome = String(rMe.json.name || '')
      out.meta.me_id = String(rMe.json.id || '')
    } else {
      out.meta.me_erro = rMe.json && rMe.json.error ? String(rMe.json.error.message) : rMe.raw
      out.veredito.push('Token recusado pela Meta: ' + out.meta.me_erro)
    }

    // ---------- 2) escopos concedidos ----------
    var rPerm = api(G + '/me/permissions?access_token=' + encodeURIComponent(token), token)
    var escopos = []
    var negados = []
    if (rPerm.status === 200 && rPerm.json && rPerm.json.data) {
      for (var p2 = 0; p2 < rPerm.json.data.length; p2++) {
        var d = rPerm.json.data[p2]
        if (String(d.status) === 'granted') escopos.push(String(d.permission))
        else negados.push(String(d.permission) + '(' + String(d.status) + ')')
      }
    } else {
      out.meta.permissions_erro =
        rPerm.json && rPerm.json.error ? String(rPerm.json.error.message) : rPerm.raw
    }
    out.meta.escopos = escopos
    out.meta.escopos_negados = negados
    var precisa = ['instagram_basic', 'instagram_content_publish', 'pages_show_list']
    var faltando = []
    for (var n = 0; n < precisa.length; n++) {
      if (escopos.indexOf(precisa[n]) === -1) faltando.push(precisa[n])
    }
    out.meta.escopos_faltando = faltando
    if (escopos.length && faltando.length) {
      out.veredito.push('Faltam permissoes no token: ' + faltando.join(', '))
    }

    // ---------- 3) Páginas e Instagram ----------
    var rAcc = api(G + '/me/accounts?access_token=' + encodeURIComponent(token), token)
    var paginas = []
    var tokensPagina = []
    if (rAcc.status === 200 && rAcc.json && rAcc.json.data) {
      for (var a = 0; a < rAcc.json.data.length; a++) {
        paginas.push({
          id: String(rAcc.json.data[a].id || ''),
          nome: String(rAcc.json.data[a].name || ''),
          tem_token: !!rAcc.json.data[a].access_token,
        })
        tokensPagina.push(String(rAcc.json.data[a].access_token || ''))
      }
    } else {
      out.meta.accounts_erro =
        rAcc.json && rAcc.json.error ? String(rAcc.json.error.message) : rAcc.raw
    }
    out.meta.paginas = paginas

    var achouIg = null
    var pageToken = ''
    for (var pp = 0; pp < paginas.length; pp++) {
      var ptk = tokensPagina[pp] || token
      var rIg = api(
        G +
          '/' +
          encodeURIComponent(paginas[pp].id) +
          '?fields=instagram_business_account{id,username}&access_token=' +
          encodeURIComponent(ptk),
        ptk,
      )
      if (rIg.status === 200 && rIg.json && rIg.json.instagram_business_account) {
        achouIg = {
          page_id: paginas[pp].id,
          page_nome: paginas[pp].nome,
          ig_id: String(rIg.json.instagram_business_account.id || ''),
          ig_user: String(rIg.json.instagram_business_account.username || ''),
        }
        pageToken = ptk
        break
      }
      if (rIg.json && rIg.json.error && !out.meta.ig_erro) {
        out.meta.ig_erro = String(rIg.json.error.message)
      }
    }
    out.meta.instagram = achouIg
    if (!achouIg && paginas.length) {
      out.veredito.push(
        'Nenhuma Página deste token mostra Instagram vinculado. ' + (out.meta.ig_erro || ''),
      )
    }

    // ---------- 4) pode publicar? ----------
    if (achouIg && pageToken) {
      var tk = pageToken
      var rLim = api(
        G +
          '/' +
          encodeURIComponent(achouIg.ig_id) +
          '/content_publishing_limit?fields=quota_usage,config&access_token=' +
          encodeURIComponent(tk),
        tk,
      )
      out.meta.publicacao_status = rLim.status
      if (rLim.status === 200 && rLim.json && rLim.json.data && rLim.json.data[0]) {
        out.meta.pode_publicar = true
        out.meta.cota = rLim.json.data[0]
        out.veredito.push('PODE PUBLICAR: @' + achouIg.ig_user + ' com cota disponivel.')
      } else {
        out.meta.pode_publicar = false
        out.meta.publicacao_erro =
          rLim.json && rLim.json.error ? String(rLim.json.error.message) : rLim.raw
        out.veredito.push('Meta recusou a publicacao: ' + out.meta.publicacao_erro)
      }
    }

    out.pode_publicar = !!out.meta.pode_publicar
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
