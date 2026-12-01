// SONDA 2 — esquema real de properties, launches, financing_memos, ai_knowledge_files
// GET /backend/v1/bia-probe2
routerAdd('GET', '/backend/v1/bia-probe2', (e) => {
  var out = {}

  function campos(nome, limite) {
    try {
      var r = $app.findRecordsByFilter(nome, '', '-created', limite || 3, 0)
      if (r.length === 0) return { total: 0, campos: [] }
      return { total: r.length, campos: Object.keys(r[0].toJSON()), amostra: r[0].toJSON() }
    } catch (ex) {
      return { erro: String(ex).substring(0, 120) }
    }
  }

  out.properties = campos('properties', 3)
  out.launches = campos('launches', 3)
  out.financing_memos = campos('financing_memos', 3)
  out.ai_knowledge_files = campos('ai_knowledge_files', 3)
  out.market_indices = campos('market_indices', 3)
  out.bia_maestro_insights = campos('bia_maestro_insights', 3)

  // contar properties e launches
  try {
    var p = $app.findRecordsByFilter('properties', '', '', 500, 0)
    out.properties_total = p.length
  } catch (ex) {
    out.properties_total = 'erro'
  }
  try {
    var l = $app.findRecordsByFilter('launches', '', '', 200, 0)
    out.launches_total = l.length
  } catch (ex) {
    out.launches_total = 'erro'
  }

  // cadences — estrutura
  out.cadences = campos('cadences', 2)

  return e.json(200, out)
})
