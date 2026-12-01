// SONDA 5 — instrucao completa em partes
// GET /backend/v1/bia-instr?parte=1
routerAdd('GET', '/backend/v1/bia-instr', (e) => {
  var out = { texto: '', tamanho: 0, parte: 0, total_partes: 0 }
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length > 0) {
      var t = String(us[0].getString('ai_instructions') || '')
      out.tamanho = t.length
      var parte = parseInt(e.request.url.query().get('parte') || '1', 10)
      var tam = 3000
      out.parte = parte
      out.total_partes = Math.ceil(t.length / tam)
      out.texto = t.substring((parte - 1) * tam, parte * tam)
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 150)
  }
  return e.json(200, out)
})
