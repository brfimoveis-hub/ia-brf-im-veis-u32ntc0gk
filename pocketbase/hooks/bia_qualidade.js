// SONDA 4 — qualidade dos dados: descricoes, features, tabelas
// GET /backend/v1/bia-qualidade
routerAdd('GET', '/backend/v1/bia-qualidade', (e) => {
  var out = { imoveis: {}, lancamentos: [], amostra_descricao: '' }

  try {
    var ps = $app.findRecordsByFilter('properties', '', '-created', 300, 0)
    var total = ps.length
    var comDesc = 0,
      descLonga = 0,
      comFeatures = 0,
      comBairro = 0,
      comDorms = 0,
      comPreco = 0
    var somaDesc = 0
    var exemploRuim = null
    for (var i = 0; i < total; i++) {
      var p = ps[i]
      var d = String(p.getString('description') || '')
      somaDesc += d.length
      if (d.length > 40) comDesc++
      if (d.length > 250) descLonga++
      else if (!exemploRuim && d.length < 100) exemploRuim = { code: p.getString('code'), desc: d }
      if (String(p.getString('features') || '').length > 10) comFeatures++
      if (String(p.getString('neighborhood') || '').length > 0) comBairro++
      if (p.getInt('bedrooms') > 0) comDorms++
      if (p.getFloat('price') > 0) comPreco++
    }
    out.imoveis = {
      total: total,
      com_descricao: comDesc,
      descricao_longa_250: descLonga,
      media_chars_descricao: total > 0 ? Math.round(somaDesc / total) : 0,
      com_features: comFeatures,
      com_bairro: comBairro,
      com_dormitorios: comDorms,
      com_preco: comPreco,
      exemplo_descricao_curta: exemploRuim,
    }
    // uma descrição longa de exemplo
    for (var j = 0; j < total; j++) {
      var dd = String(ps[j].getString('description') || '')
      if (dd.length > 300) {
        out.amostra_descricao = ps[j].getString('code') + ' :: ' + dd.substring(0, 700)
        break
      }
    }
  } catch (ex) {
    out.erro_imoveis = String(ex).substring(0, 150)
  }

  try {
    var ls = $app.findRecordsByFilter('launches', '', '', 20, 0)
    for (var k = 0; k < ls.length; k++) {
      var l = ls[k]
      var unidades = l.get('units')
      var nun = 0
      if (unidades && unidades.length !== undefined) nun = unidades.length
      out.lancamentos.push({
        nome: l.getString('enterprise_name') || l.getString('name'),
        slug: l.getString('slug'),
        status: l.getString('status'),
        tem_tabela_unidades: nun > 0 ? nun : 0,
        tem_payment_terms: String(l.getString('payment_terms') || '').length,
        tem_differentials: String(l.getString('differentials') || '').length,
        tem_location: String(l.getString('location') || '').length,
        tem_description: String(l.getString('description') || '').length,
      })
    }
  } catch (ex2) {
    out.erro_lanc = String(ex2).substring(0, 150)
  }

  return e.json(200, out)
})
