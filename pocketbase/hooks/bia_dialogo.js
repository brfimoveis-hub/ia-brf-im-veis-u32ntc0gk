// SONDA — dialogo completo de um cliente
// GET /backend/v1/bia/dialogo?telefone=...&nome=...&n=40
routerAdd('GET', '/backend/v1/bia/dialogo', (e) => {
  var nome = String(e.request.url.query().get('nome') || '')
  var n = parseInt(e.request.url.query().get('n') || '40', 10)
  var out = { cliente: '', conversas: [], total: 0 }

  var alvo = null
  try {
    var cs = $app.findRecordsByFilter('customers', 'name ~ {:n}', '-created', 5, 0, { n: nome })
    if (cs.length > 0) alvo = cs[0]
  } catch (ex) {
    out.erro = String(ex).substring(0, 120)
  }

  if (!alvo) return e.json(404, { erro: 'cliente nao encontrado', nome: nome })

  out.cliente = alvo.getString('name')
  out.status = alvo.getString('status')
  out.tags = alvo.getString('tags')
  out.lead_profile_json = String(alvo.get('lead_profile_json') || '')
  out.credit_analysis_status = alvo.getString('credit_analysis_status')
  out.maestro_temperature = alvo.getString('maestro_temperature')

  try {
    var ms = $app.findRecordsByFilter('conversations', 'customer_id = {:cid}', '-created', n, 0, {
      cid: alvo.id,
    })
    out.total = ms.length
    for (var i = ms.length - 1; i >= 0; i--) {
      out.conversas.push({
        de: ms[i].getString('sender'),
        quando: String(ms[i].getString('created')).substring(0, 16),
        texto: String(ms[i].getString('content') || ''),
      })
    }
  } catch (ex2) {
    out.erro2 = String(ex2).substring(0, 120)
  }

  return e.json(200, out)
})
