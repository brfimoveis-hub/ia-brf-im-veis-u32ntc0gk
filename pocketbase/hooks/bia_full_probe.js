// SONDA COMPLETA — dados para desenhar a Bia "maestro"
// GET /backend/v1/bia-full-probe
routerAdd('GET', '/backend/v1/bia-full-probe', (e) => {
  var out = {}

  // 1) Instrução completa
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length > 0) out.instrucao = String(us[0].getString('ai_instructions') || '')
  } catch (ex) {
    out.erro_instrucao = String(ex).substring(0, 120)
  }

  // 2) Propriedades — campos reais e amostra
  try {
    var props = $app.findRecordsByFilter('properties', "status = 'active'", '', 200, 0)
    out.props_total_ativas = props.length
    out.props_campos = props.length > 0 ? Object.keys(props[0].toJSON()) : []
    var amostra = []
    for (var i = 0; i < props.length && i < 3; i++) {
      amostra.push(props[i].toJSON())
    }
    out.props_amostra = amostra
    // quantas têm descrição longa?
    var comDesc = 0,
      comDif = 0
    for (var j = 0; j < props.length; j++) {
      if (String(props[j].getString('description') || '').length > 80) comDesc++
      var d = String(props[j].getString('differentials') || '')
      if (d.length > 5) comDif++
    }
    out.props_com_descricao_longa = comDesc
    out.props_com_diferenciais = comDif
  } catch (ex2) {
    out.erro_props = String(ex2).substring(0, 160)
  }

  // 3) Coleções
  try {
    var cols = $app.findAllCollections ? $app.findAllCollections() : []
    var nomes = []
    for (var k = 0; k < cols.length; k++) nomes.push(cols[k].name)
    out.colecoes = nomes
  } catch (ex3) {
    out.erro_cols = String(ex3).substring(0, 120)
  }

  // 4) Controles
  try {
    var ac = $app.findRecordsByFilter('app_controls', '', '', 100, 0)
    var ctrls = []
    for (var m = 0; m < ac.length; m++) {
      ctrls.push({
        k: ac[m].getString('key'),
        ativo: ac[m].getBool('is_active'),
        v: ac[m].getString('value'),
      })
    }
    out.controles = ctrls
  } catch (ex4) {
    out.erro_ctrl = String(ex4).substring(0, 120)
  }

  return e.json(200, out)
})
