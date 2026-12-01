// SONDA — dados reais de imoveis especificos, para checar invencao
// GET /backend/v1/bia/imovel?code=AP317&k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/imovel', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var code = String(e.request.url.query().get('code') || '')
  var out = { code: code, achou: false }

  try {
    var ps = $app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: code })
    if (ps.length === 0) return e.json(404, out)
    var p = ps[0]
    out.achou = true
    out.titulo = p.getString('title')
    out.tipo = p.getString('property_type')
    out.bairro = p.getString('neighborhood')
    out.cidade = p.getString('city')
    out.preco = p.getString('price_formatted')
    out.dorms = p.getInt('bedrooms')
    out.suites = p.getInt('suites')
    out.vagas = p.getInt('parking_spaces')
    out.area = p.getFloat('area_privativa')
    out.features = String(p.getString('features') || '').substring(0, 600)
    out.descricao = String(p.getString('description') || '').substring(0, 900)
  } catch (ex) {
    out.erro = String(ex).substring(0, 140)
  }

  return e.json(200, out)
})
