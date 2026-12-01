// SONDA — o estoque completo cabe no prompt? e qual o perfil de alto padrao?
// GET /backend/v1/bia/estoque?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/estoque', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = {
    total: 0,
    chars_panorama: 0,
    cabe_em_26000: false,
    amostra: [],
    faixas: {},
    por_tipo: {},
    por_cidade: {},
    alto_padrao: [],
  }

  var props = []
  try {
    props = $app.findRecordsByFilter('properties', 'is_active = true', '-price', 200, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 140) })
  }
  out.total = props.length

  var linhas = []
  var faixas = { ate_500k: 0, '500k_900k': 0, '900k_1_5m': 0, '1_5m_3m': 0, acima_3m: 0 }
  var porTipo = {},
    porCidade = {}

  for (var i = 0; i < props.length; i++) {
    var p = props[i]
    var code = (p.getString('code') || '').trim()
    var tipo = p.getString('property_type') || ''
    var bairro = p.getString('neighborhood') || ''
    var cidade = p.getString('city') || ''
    var dorms = p.getInt('bedrooms')
    var suites = p.getInt('suites')
    var vagas = p.getInt('parking_spaces')
    var area = p.getFloat('area_privativa')
    var preco = p.getFloat('price')
    var precoTxt = p.getString('price_formatted') || ''
    var url = p.getString('url') || ''
    var feat = String(p.getString('features') || '').replace(/[\[\]"]/g, '')
    var dif = ''
    if (feat) {
      var arr = feat.split(',')
      var u = []
      for (var f = 0; f < arr.length && u.length < 2; f++) {
        var x = arr[f].trim()
        if (x && x.length > 3) u.push(x)
      }
      dif = u.join(', ')
    }

    // formato compacto, identico ao do motor (01/12/2026)
    var precoC = ''
    if (precoTxt)
      precoC = precoTxt
        .replace('A partir de ', '')
        .replace(' (consultar tabela atualizada)', '')
        .substring(0, 30)
    else if (preco > 0) precoC = 'R$ ' + Math.round(preco)
    else precoC = 'sob consulta'
    var linha =
      code +
      '|' +
      tipo.substring(0, 14) +
      '|' +
      (bairro || cidade) +
      (dorms > 0 ? '|' + dorms : '') +
      (suites > 0 ? '/' + suites + 's' : '') +
      (vagas > 0 ? '|' + vagas + 'v' : '') +
      (area > 0 ? '|' + Math.round(area) + 'm' : '') +
      '|' +
      precoC +
      (dif ? '|' + dif.substring(0, 45) : '') +
      (url ? '|' + url : '')
    linhas.push(linha)

    if (preco > 0 && preco <= 500000) faixas.ate_500k++
    else if (preco > 500000 && preco <= 900000) faixas['500k_900k']++
    else if (preco > 900000 && preco <= 1500000) faixas['900k_1_5m']++
    else if (preco > 1500000 && preco <= 3000000) faixas['1_5m_3m']++
    else if (preco > 3000000) faixas.acima_3m++

    porTipo[tipo || '(vazio)'] = (porTipo[tipo || '(vazio)'] || 0) + 1
    porCidade[cidade || '(vazio)'] = (porCidade[cidade || '(vazio)'] || 0) + 1

    // alto padrao: acima de 1,5 mi OU cobertura OU 3+ suites
    if (preco > 1500000 || /cobertura/i.test(tipo) || suites >= 3) {
      out.alto_padrao.push({
        code: code,
        tipo: tipo,
        bairro: bairro,
        cidade: cidade,
        preco: preco,
        dorms: dorms,
        suites: suites,
        area: Math.round(area),
        dif: dif,
      })
    }
  }

  out.chars_panorama = linhas.join('\n').length
  out.cabe_em_26000 = out.chars_panorama < 26000
  out.linhas_amostra = []
  for (var k = 0; k < linhas.length && k < 6; k++) out.linhas_amostra.push(linhas[k])
  out.faixas = faixas
  out.por_tipo = porTipo
  out.por_cidade = porCidade
  out.alto_padrao_qtd = out.alto_padrao.length
  if (out.alto_padrao.length > 8) out.alto_padrao = out.alto_padrao.slice(0, 8)

  return e.json(200, out)
})
