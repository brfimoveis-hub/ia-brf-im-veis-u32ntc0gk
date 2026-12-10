// SONDA: o pod consegue receber bytes e gravar arquivo público? (10/12, Vini)
// GET  /backend/v1/bia/img/sonda?k=...            -> ambiente
// POST /backend/v1/bia/img/sonda?k=...            -> devolve tamanho do corpo
routerAdd('GET', '/backend/v1/bia/img/sonda', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') return e.json(403, { ok: false })
    var out = { ok: true }
    try {
      out.cwd = $os.getwd()
    } catch (err) {
      out.cwd_erro = String(err).substring(0, 120)
    }
    try {
      var d = $os.readDir('.')
      out.cwd_itens = []
      for (var i = 0; i < d.length && i < 30; i++) out.cwd_itens.push(String(d[i].name || d[i]))
    } catch (err2) {
      out.cwd_dir_erro = String(err2).substring(0, 120)
    }
    out.tem_filesystem = typeof $filesystem !== 'undefined'
    if (out.tem_filesystem) {
      try {
        var ch = []
        for (var k in $filesystem) ch.push(String(k))
        out.filesystem_chaves = ch
      } catch (_) {}
    }
    out.tem_buffer = typeof Buffer !== 'undefined'
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 200) })
  }
})

routerAdd('POST', '/backend/v1/bia/img/sonda', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') return e.json(403, { ok: false })
    var out = { ok: true }
    try {
      out.body_tipo = typeof e.request.body
      out.body_len = e.request.body ? String(e.request.body).length : 0
      out.body_ini = e.request.body ? String(e.request.body).substring(0, 40) : ''
    } catch (err) {
      out.body_erro = String(err).substring(0, 150)
    }
    try {
      var info = e.requestInfo()
      out.info_body_tipo = info && info.body ? typeof info.body : 'nulo'
      out.info_body_len = info && info.body ? JSON.stringify(info.body).length : 0
    } catch (err2) {
      out.info_erro = String(err2).substring(0, 150)
    }
    try {
      out.content_type = String(e.request.header.get('Content-Type'))
    } catch (_) {}
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 200) })
  }
})
