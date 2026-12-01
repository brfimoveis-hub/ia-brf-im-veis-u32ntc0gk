// SONDA — campo bia_instructions (o prompt REAL de geracao) e rule_text da constituicao
// GET /backend/v1/bia/prompt-real
routerAdd('GET', '/backend/v1/bia/prompt-real', (e) => {
  var out = { bia_instructions: '', tamanho: 0, rule_text: '', rule_tamanho: 0 }

  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) {
      var bi = String(us[0].getString('bia_instructions') || '')
      out.tamanho = bi.length
      out.bia_instructions = bi
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 140)
  }

  try {
    var ls = $app.findRecordsByFilter('bia_learnings', 'is_active = true', '-priority', 5, 0)
    if (ls.length) {
      var rt = String(ls[0].getString('rule_text') || '')
      out.rule_titulo = ls[0].getString('title')
      out.rule_prioridade = ls[0].getInt('priority')
      out.rule_tamanho = rt.length
      out.rule_text = rt.substring(0, 1500)
    }
  } catch (ex2) {
    out.erro2 = String(ex2).substring(0, 140)
  }

  return e.json(200, out)
})
