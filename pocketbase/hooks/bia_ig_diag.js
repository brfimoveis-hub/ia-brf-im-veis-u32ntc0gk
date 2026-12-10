// DIAGNÓSTICO REAL DO INSTAGRAM (10/12/2026, Vini)
//
// GET /backend/v1/bia/ig/diag?k=brf-analista-2026
//
// POR QUE EXISTE: a rota /bia/instagram/estado já mentiu (dizia "sem token"
// enquanto o CRM enviava por template). Aqui a leitura é DIRETA nos campos do
// usuário e, se houver token, a Meta é CONSULTADA de verdade:
//   - /me            -> quem é o dono do token
//   - /me/permissions -> escopos concedidos (o que realmente foi autorizado)
//   - /me/accounts    -> Páginas acessíveis + token de Página
//   - /{page}?fields=instagram_business_account -> IG ligado à Página
//   - /{ig}/content_publishing_limit -> se pode publicar
//
// Nunca devolve o token: só tamanho, prefixo e se funciona.
// Não publica nada. Só lê.
routerAdd('GET', '/backend/v1/bia/ig/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = { ok: true, campos: {}, meta: {}, veredito: [] }

    // ---------- 1) quem é o usuário e o que está gravado ----------
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    // lista os campos que existem, para achar onde o token pode estar
    var nomesCampos = []
    try {
      var col = $app.findCollectionByNameOrId('users')
      var campos = col.fields || col.schema || []
      for (var i = 0; i < campos.length; i++) nomesCampos.push(String(campos[i].name || ''))
    } catch (_) {}
    out.campos_disponiveis = nomesCampos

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
      meta_instagram_page_token: tam('meta_instagram_page_token'),
      meta_page_access_token: tam('meta_page_access_token'),
      meta_instagram_user_token: tam('meta_instagram_user_token'),
      meta_instagram_business_id: tam('meta_instagram_business_id'),
      meta_page_id: tam('meta_page_id'),
      instagram_username: tam('instagram_username'),
      meta_token_status: tam('meta_token_status'),
    }
    out.user_id = user.id

    // descobre o token mais provável, sem imprimir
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
    // fallback: env
    if (!token) {
      try {
        var ev = String($os.getenv('META_PAGE_ACCESS_TOKEN') || '').trim()
        if (ev) {
          token = ev
          origem = 'env META_PAGE_ACCESS_TOKEN'
        }
      } catch (_) {}
    }
    out.token_origem = origem || 'nenhum'
    out.token_prefixo = token ? token.substring(0, 6) : ''
    out.token_chars = token.length

    if (!token) {
      out.veredito.push('NAO HA TOKEN no CRM nem no ambiente: nada pode ser publicado.')
      out.pode_publicar = false
      return e.json(200, out)
    }

    function api(url) {
      try {
        var r = $http.send({ url: url, method: 'GET', timeout: 25 })
        return { status: r.statusCode, json: r.json, raw: String(r.raw || '').substring(0, 300) }
      } catch (err) {
        return { status: -1, erro: String(err).substring(0, 200) }
      }
    }

    var G = 'https://graph.facebook.com/v22.0'

    // ---------- 2) de quem é este token ----------
    var rMe = api(G + '/me?fields=id,name&access_token=' + encodeURIComponent(token))
    out.meta.me = rMe.status
    if (rMe.status === 200 && rMe.json) {
      out.meta.me_nome = String(rMe.json.name || '')
      out.meta.me_id = String(rMe.json.id || '')
    } else {
      out.meta.me_erro = rMe.json && rMe.json.error ? String(rMe.json.error.message) : rMe.raw
      out.veredito.push('O token gravado NAO e valido na Meta (expirado ou revogado).')
    }

    // ---------- 3) escopos concedidos de verdade ----------
    var rPerm = api(G + '/me/permissions?access_token=' + encodeURIComponent(token))
    var escopos = []
    if (rPerm.status === 200 && rPerm.json && rPerm.json.data) {
      for (var p = 0; p < rPerm.json.data.length; p++) {
        var d = rPerm.json.data[p]
        if (String(d.status) === 'granted') escopos.push(String(d.permission))
      }
    }
    out.meta.escopos = escopos
    var precisa = ['instagram_basic', 'instagram_content_publish', 'pages_show_list']
    var faltando = []
    for (var n = 0; n < precisa.length; n++) {
      if (escopos.indexOf(precisa[n]) === -1) faltando.push(precisa[n])
    }
    out.meta.escopos_faltando = faltando
    if (faltando.length)
      out.veredito.push('Permissoes SEM autorizacao no token: ' + faltando.join(', '))

    // ---------- 4) Páginas e o IG ligado a elas ----------
    var rAcc = api(G + '/me/accounts?access_token=' + encodeURIComponent(token))
    var paginas = []
    if (rAcc.status === 200 && rAcc.json && rAcc.json.data) {
      for (var a = 0; a < rAcc.json.data.length; a++) {
        paginas.push({
          id: String(rAcc.json.data[a].id || ''),
          nome: String(rAcc.json.data[a].name || ''),
          tem_token: !!rAcc.json.data[a].access_token,
        })
      }
    } else {
      out.meta.accounts_erro =
        rAcc.json && rAcc.json.error ? String(rAcc.json.error.message) : rAcc.raw
    }
    out.meta.paginas = paginas

    // procura o IG em cada página
    var achouIg = null
    var achouPageToken = ''
    for (var pp = 0; pp < paginas.length; pp++) {
      var ptk = ''
      try {
        ptk = String(rAcc.json.data[pp].access_token || '')
      } catch (_) {}
      if (!ptk) continue
      var rIg = api(
        G +
          '/' +
          encodeURIComponent(paginas[pp].id) +
          '?fields=instagram_business_account{id,username}&access_token=' +
          encodeURIComponent(ptk),
      )
      if (rIg.status === 200 && rIg.json && rIg.json.instagram_business_account) {
        achouIg = {
          page_id: paginas[pp].id,
          page_nome: paginas[pp].nome,
          ig_id: String(rIg.json.instagram_business_account.id || ''),
          ig_user: String(rIg.json.instagram_business_account.username || ''),
        }
        achouPageToken = ptk
        break
      }
    }
    out.meta.instagram = achouIg
    if (!achouIg)
      out.veredito.push('Nenhuma Página acessivel por este token tem Instagram vinculado.')

    // ---------- 5) pode publicar? ----------
    if (achouIg && achouPageToken) {
      var rLim = api(
        G +
          '/' +
          encodeURIComponent(achouIg.ig_id) +
          '/content_publishing_limit?fields=quota_usage,config&access_token=' +
          encodeURIComponent(achouPageToken),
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
        out.veredito.push(
          'Instagram achado, mas a Meta recusou a publicacao: ' + out.meta.publicacao_erro,
        )
      }
    }

    out.pode_publicar = !!out.meta.pode_publicar
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
