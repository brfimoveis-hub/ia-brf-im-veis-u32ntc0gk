// IMOVEL PUBLICO — landing page pública por imóvel (v0.0.2027)
// GET /backend/v1/imovel-publico/{id}
//
// Regra da casa: ai_knowledge_files tem rules SOMENTE autenticadas — a landing
// pública NÃO consegue ler a tabela pelo navegador. Esta rota lê properties +
// ai_knowledge_files SERVER-SIDE (por property_id) e devolve o JSON necessário.
// As rules das coleções NÃO são alteradas. Acesso público e READ-ONLY, por id
// exato, devolvendo apenas campos de vitrine (nada de dados sensíveis).
routerAdd('GET', '/backend/v1/imovel-publico/{id}', (e) => {
  var id = String(e.request.pathValue('id') || '').trim()
  if (!id || !/^[a-z0-9]{10,20}$/i.test(id)) {
    return e.json(400, { ok: false, erro: 'id invalido' })
  }

  // ---------- 1) imóvel ----------
  var prop = null
  try {
    prop = $app.findRecordById('properties', id)
  } catch (_) {
    prop = null
  }
  if (!prop || !prop.getBool('is_active')) {
    return e.json(404, { ok: false, erro: 'imovel nao encontrado' })
  }

  // features é campo json: na JSVM record.get() de json falha silencioso —
  // leitura via SQL CAST(col AS TEXT) + DynamicModel (padrão do projeto).
  var featuresTxt = ''
  try {
    var rows = arrayOf(new DynamicModel({ features: '' }))
    $app
      .db()
      .newQuery('SELECT CAST(features AS TEXT) AS features FROM properties WHERE id = {:pid}')
      .bind({ pid: id })
      .all(rows)
    if (rows.length > 0) featuresTxt = String(rows[0].features || '')
  } catch (fex) {
    console.warn('[IMOVEL_PUBLICO] features falhou: ' + String(fex).substring(0, 120))
  }
  var features = []
  try {
    var parsed = JSON.parse(featuresTxt || '[]')
    if (Object.prototype.toString.call(parsed) === '[object Array]') {
      for (var fi = 0; fi < parsed.length; fi++) {
        if (String(parsed[fi] || '').trim()) features.push(String(parsed[fi]).trim())
      }
    }
  } catch (_) {}

  var preco = prop.getFloat('price')
  var precoFmt = String(prop.getString('price_formatted') || '')
  if (!precoFmt && preco > 0) {
    // _brl por aritmética — toLocaleString('pt-BR') numérico lança RangeError na JSVM
    var inteiro = Math.floor(preco)
    var cent = Math.round((preco - inteiro) * 100)
    var s = String(inteiro)
    var mil = ''
    while (s.length > 3) {
      mil = '.' + s.substring(s.length - 3) + mil
      s = s.substring(0, s.length - 3)
    }
    precoFmt = 'R$ ' + mil + s + (cent > 0 ? ',' + (cent < 10 ? '0' + cent : cent) : '')
  }

  var imovel = {
    id: prop.id,
    code: String(prop.getString('code') || ''),
    title: String(prop.getString('title') || ''),
    url: String(prop.getString('url') || ''),
    city: String(prop.getString('city') || ''),
    neighborhood: String(prop.getString('neighborhood') || ''),
    property_type: String(prop.getString('property_type') || ''),
    transaction_type: String(prop.getString('transaction_type') || ''),
    price: preco,
    price_formatted: precoFmt,
    bedrooms: prop.getInt('bedrooms'),
    suites: prop.getInt('suites'),
    bathrooms: prop.getInt('bathrooms'),
    parking_spaces: prop.getInt('parking_spaces'),
    area_privativa: prop.getFloat('area_privativa'),
    area_total: prop.getFloat('area_total'),
    description: String(prop.getString('description') || ''),
    features: features,
    image_url: String(prop.getString('image_url') || ''),
  }

  // ---------- 2) tabelas do imóvel (ai_knowledge_files por property_id) ----------
  var tabelas = []
  try {
    var tabs = $app.findRecordsByFilter(
      'ai_knowledge_files',
      'property_id = {:pid} && is_active = true',
      '-updated',
      5,
      0,
      { pid: id },
    )
    for (var t = 0; t < tabs.length; t++) {
      var txt = String(tabs[t].getString('extracted_text') || '').trim()
      if (!txt) continue
      tabelas.push({
        nome: String(tabs[t].getString('name') || 'Tabela de preços'),
        mime_type: String(tabs[t].getString('mime_type') || ''),
        extracted_text: txt,
      })
    }
  } catch (tex) {
    console.warn('[IMOVEL_PUBLICO] tabelas falhou: ' + String(tex).substring(0, 120))
  }

  // ---------- 3) tema de landing (launches casando com o imóvel) ----------
  var launch = null
  try {
    var lrecs = $app.findRecordsByFilter('launches', "status = 'publicado'", '-updated', 20, 0)
    var codeLower = imovel.code.toLowerCase()
    var nomeLower = imovel.title.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    for (var l = 0; l < lrecs.length && !launch; l++) {
      var lr = lrecs[l]
      var pcode = String(lr.getString('property_code') || '').toLowerCase()
      var kwTxt = ''
      try {
        var kwRows = arrayOf(new DynamicModel({ keywords: '' }))
        $app
          .db()
          .newQuery('SELECT CAST(keywords AS TEXT) AS keywords FROM launches WHERE id = {:lid}')
          .bind({ lid: lr.id })
          .all(kwRows)
        kwTxt = String(kwRows.length > 0 ? kwRows[0].keywords : '')
      } catch (_) {}
      var casou = (pcode && pcode === codeLower) || false
      if (!casou && kwTxt) {
        var kws = []
        try {
          var kwp = JSON.parse(kwTxt)
          if (Object.prototype.toString.call(kwp) === '[object Array]') {
            for (var k = 0; k < kwp.length; k++) kws.push(String(kwp[k] || '').toLowerCase())
          }
        } catch (_) {}
        for (var k2 = 0; k2 < kws.length; k2++) {
          if (kws[k2].length > 3 && (nomeLower.indexOf(kws[k2]) !== -1 || kws[k2] === codeLower)) {
            casou = true
            break
          }
        }
      }
      if (!casou) continue
      var themeTxt = ''
      try {
        var thRows = arrayOf(new DynamicModel({ landing_theme: '' }))
        $app
          .db()
          .newQuery(
            'SELECT CAST(landing_theme AS TEXT) AS landing_theme FROM launches WHERE id = {:lid}',
          )
          .bind({ lid: lr.id })
          .all(thRows)
        themeTxt = String(thRows.length > 0 ? thRows[0].landing_theme : '')
      } catch (_) {}
      var theme = null
      try {
        theme = JSON.parse(themeTxt || 'null')
      } catch (_) {}
      launch = {
        slug: String(lr.getString('slug') || ''),
        name: String(lr.getString('name') || ''),
        property_code: String(lr.getString('property_code') || ''),
        theme: theme,
      }
    }
  } catch (lex) {
    console.warn('[IMOVEL_PUBLICO] launches falhou: ' + String(lex).substring(0, 120))
  }

  return e.json(200, { ok: true, imovel: imovel, tabelas: tabelas, launch: launch })
})
