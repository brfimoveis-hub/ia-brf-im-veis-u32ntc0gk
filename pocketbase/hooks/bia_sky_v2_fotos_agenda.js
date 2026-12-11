// LISTA AS FOTOS REAIS DA AGENDA (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/fotos_agenda?k=...
//   devolve, para cada criativo, o numero, a foto COMPLETA e se tem foto.
//
// Por que existe: a rota /bia/sky/agenda/json devolve a URL truncada
// (".../empreendimentos/") e por isso eu nao conseguia medir a dimensao real
// da foto de cada criativo. Sem medir, eu corrigia no escuro — foi assim que
// o criativo 12 continuou com proporcao recusada depois da primeira rodada.
routerAdd('GET', '/backend/v1/bia/sky/v2/fotos_agenda', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      'created_by = "sky-agenda-30" || created_by = "terra-agenda-30"',
      'scheduled_at',
      200,
      0,
    )
    var res = []
    for (var i = 0; i < agenda.length; i++) {
      var bruto = agenda[i].get('image_urls')
      var url = ''
      if (typeof bruto === 'string') {
        try {
          var pj = JSON.parse(bruto)
          if (Array.isArray(pj) && pj.length) url = String(pj[0])
        } catch (_) {
          if (bruto.indexOf('http') === 0) url = bruto
        }
      } else if (bruto && typeof bruto === 'object' && typeof bruto.length === 'number') {
        var soNum = bruto.length > 0
        for (var z = 0; z < bruto.length; z++) {
          if (typeof bruto[z] !== 'number') {
            soNum = false
            break
          }
        }
        if (soNum) {
          try {
            var s = ''
            for (var z2 = 0; z2 < bruto.length; z2++) s += String.fromCharCode(bruto[z2] & 0xff)
            var pj2 = JSON.parse(s)
            if (Array.isArray(pj2) && pj2.length) url = String(pj2[0])
          } catch (_) {}
        } else if (bruto.length) {
          url = String(bruto[0])
        }
      }
      res.push({
        n: i + 1,
        quando: String(agenda[i].getString('scheduled_at') || ''),
        status: String(agenda[i].getString('status') || ''),
        foto: url,
      })
    }
    return e.json(200, { ok: true, total: res.length, itens: res })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
