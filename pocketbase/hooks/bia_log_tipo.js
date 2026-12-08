// LEITURA: detalhe cru de um tipo de system_logs, sem filtro de data.
//
// GET /backend/v1/bia/log/tipo?k=brf-analista-2026&tipo=customer_create_failed&limite=10
//
// POR QUE (08/12/2026): /bia/auditoria24 estoura timeout em system_logs quando
// le a janela sem tipo. Com `type =` funciona. Esta rota faz exatamente isso,
// para um tipo por vez, e devolve message + details + quando.
// So LE.
routerAdd('GET', '/backend/v1/bia/log/tipo', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var tipo = String(q.get('tipo') || '')
    if (!tipo) return e.json(400, { ok: false, erro: 'informe &tipo=' })
    var limite = parseInt(String(q.get('limite') || '10'), 10)
    if (!limite || limite < 1) limite = 10
    if (limite > 50) limite = 50

    var recs = []
    try {
      recs = $app.findRecordsByFilter('system_logs', 'type = {:t}', '-created', limite, 0, {
        t: tipo,
      })
    } catch (ex) {
      return e.json(200, { ok: false, erro: String(ex).substring(0, 200) })
    }

    var out = []
    for (var i = 0; i < (recs ? recs.length : 0); i++) {
      out.push({
        quando: String(recs[i].getString('created') || ''),
        msg: String(recs[i].getString('message') || '').substring(0, 300),
        det: String(recs[i].getString('details') || '').substring(0, 600),
      })
    }
    return e.json(200, { ok: true, tipo: tipo, total: out.length, registros: out })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
