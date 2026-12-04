// DIAGNÓSTICO — o que existe de verdade em financing_memos
// GET /backend/v1/bia/fin/diag?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/fin/diag', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var out = { ok: true, total: 0, registros: [] }
    var rs = []
    try {
      rs = app.findRecordsByFilter('financing_memos', '', '-created', 5, 0)
    } catch (err) {
      return e.json(200, { ok: false, erro: 'find: ' + String(err).substring(0, 200) })
    }
    out.total = rs.length
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i]
      var bd = r.get('banks_data')
      var tipo = Object.prototype.toString.call(bd)
      var tam = -1
      try {
        tam = bd && bd.length !== undefined ? bd.length : -1
      } catch (_) {}
      var amostra = ''
      try {
        if (typeof bd === 'string') amostra = bd.substring(0, 300)
        else amostra = JSON.stringify(bd).substring(0, 300)
      } catch (_) {}
      out.registros.push({
        id: r.id,
        reference_date: String(r.getString('reference_date') || ''),
        created: String(r.getString('created') || ''),
        updated: String(r.getString('updated') || ''),
        source: String(r.getString('source') || '').substring(0, 80),
        banks_data_tipo: tipo,
        banks_data_tamanho: tam,
        banks_data_amostra: amostra,
        summary_chars: String(r.getString('summary_text') || '').length,
        is_partial: r.getBool('is_partial'),
      })
    }
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
