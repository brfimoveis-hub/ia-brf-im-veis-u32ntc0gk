// ONDE ESTÃO OS POSTS? (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/agenda/contar?k=brf-analista-2026
//
// Lê TODOS os registros de scheduled_posts (sem filtro de created_by) e agrupa
// por created_by e status, para descobrir se a agenda foi apagada, mudou de
// dono, ou se a coleção foi recriada por uma migração.
routerAdd('GET', '/backend/v1/bia/sky/agenda/contar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var todos = []
    try {
      todos = $app.findRecordsByFilter('scheduled_posts', 'id != ""', '-created', 500, 0)
    } catch (err) {
      return e.json(200, {
        ok: false,
        erro: 'falha ao ler colecao: ' + String(err).substring(0, 200),
      })
    }

    var porDono = {}
    var porStatus = {}
    var comFoto = 0
    var amostra = []
    for (var i = 0; i < todos.length; i++) {
      var r = todos[i]
      var dono = String(r.getString('created_by') || '(vazio)')
      var st = String(r.getString('status') || '(vazio)')
      porDono[dono] = (porDono[dono] || 0) + 1
      porStatus[st] = (porStatus[st] || 0) + 1
      var f = r.get('image_urls')
      if (Array.isArray(f) && f.length > 0) comFoto++
      if (amostra.length < 3) {
        amostra.push({
          id: r.id,
          quando: String(r.getString('scheduled_at') || ''),
          status: st,
          dono: dono,
          created: String(r.getString('created') || ''),
        })
      }
    }

    // também conta a coleção por outra via, e lista as coleções que existem
    var colecoes = []
    try {
      var cs = $app.findAllCollections()
      for (var c = 0; c < cs.length; c++) {
        var nome = String(cs[c].name || '')
        if (nome.indexOf('sched') >= 0 || nome.indexOf('post') >= 0) colecoes.push(nome)
      }
    } catch (_) {}

    return e.json(200, {
      ok: true,
      total: todos.length,
      com_foto: comFoto,
      por_dono: porDono,
      por_status: porStatus,
      amostra: amostra,
      colecoes_de_post: colecoes,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
