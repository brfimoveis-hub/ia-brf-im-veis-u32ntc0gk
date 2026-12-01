// SONDA — lê a Constituição ativa e as instruções
// GET /backend/v1/bia-constituicao
routerAdd('GET', '/backend/v1/bia-constituicao', (e) => {
  var out = { constitucoes: [], instrucoes: null }

  try {
    var ap = $app.findRecordsByFilter('bia_learnings', '', '-priority', 40, 0)
    for (var i = 0; i < ap.length; i++) {
      var t = String(ap[i].getString('title') || '')
      if (t.toLowerCase().indexOf('constitui') !== -1) {
        out.constitucoes.push({
          id: ap[i].id,
          titulo: t,
          prioridade: ap[i].getInt('priority'),
          ativo: ap[i].getBool('is_active'),
          tamanho: String(ap[i].getString('content')).length,
          inicio: String(ap[i].getString('content')).substring(0, 200),
        })
      }
    }
  } catch (ex) {
    out.erro_learn = String(ex).substring(0, 150)
  }

  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length > 0) {
      var u = us[0]
      var instr = String(u.getString('ai_instructions') || '')
      out.instrucoes = {
        tamanho: instr.length,
        tem_link_imediato: instr.indexOf('link') !== -1,
        inicio: instr.substring(0, 400),
      }
    }
  } catch (ex2) {
    out.erro_users = String(ex2).substring(0, 150)
  }

  return e.json(200, out)
})
