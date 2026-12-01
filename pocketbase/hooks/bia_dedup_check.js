// SONDA — confirma que a trava de duplicidade está gravando
// GET /backend/v1/bia-dedup-check
routerAdd('GET', '/backend/v1/bia-dedup-check', (e) => {
  var out = { marca: 'DEDUP_CHECK' }
  try {
    var recs = $app.findRecordsByFilter('system_logs', "type = 'wa_msg_seen'", '-created', 5, 0)
    out.total = recs.length
    out.amostra = []
    for (var i = 0; i < recs.length; i++) {
      out.amostra.push({
        criado: recs[i].getString('created'),
        detalhes: String(recs[i].getString('details')).substring(0, 120),
      })
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 150)
  }
  return e.json(200, out)
})
