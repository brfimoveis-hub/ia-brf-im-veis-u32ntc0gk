// AUDITORIA DE INTEGRAÇÃO — catálogo da Bia x site brfimoveis.com.br
// GET /backend/v1/bia/auditoria/integracao?k=brf-analista-2026
// Lista todos os imóveis ativos com código, título, bairro e URL,
// para conferir do lado de fora se cada link aponta para o imóvel certo.
routerAdd('GET', '/backend/v1/bia/auditoria/integracao', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { total: 0, imoveis: [], sem_url: [], codigos_duplicados: [], resumo: {} }
  var props = []
  try {
    props = $app.findRecordsByFilter('properties', 'is_active = true', 'code', 500, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }
  out.total = props.length

  var vistos = {}
  for (var i = 0; i < props.length; i++) {
    var p = props[i]
    var code = (p.getString('code') || '').trim()
    var url = (p.getString('url') || '').trim()
    var item = {
      code: code,
      titulo: (p.getString('title') || '').substring(0, 70),
      bairro: p.getString('neighborhood') || '',
      cidade: p.getString('city') || '',
      tipo: p.getString('property_type') || '',
      preco: p.getString('price_formatted') || '',
      url: url,
      numero_do_codigo: code.replace(/[^0-9]/g, ''),
    }
    if (!url) out.sem_url.push(code)
    if (vistos[code]) out.codigos_duplicados.push(code)
    vistos[code] = true
    out.imoveis.push(item)
  }

  out.resumo = {
    ativos: props.length,
    sem_url: out.sem_url.length,
    duplicados: out.codigos_duplicados.length,
  }
  return e.json(200, out)
})
