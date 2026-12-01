// SONDA — procura as regras de link/tabela/cadência na instrução ativa
// GET /backend/v1/bia-regras?termo=link
routerAdd('GET', '/backend/v1/bia-regras', (e) => {
  var termo = String(e.request.url.query().get('termo') || 'link').toLowerCase()
  var out = { termo: termo, trechos: [], tamanho_total: 0 }

  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length > 0) {
      var instr = String(us[0].getString('ai_instructions') || '')
      out.tamanho_total = instr.length
      var linhas = instr.split('\n')
      for (var i = 0; i < linhas.length; i++) {
        if (linhas[i].toLowerCase().indexOf(termo) !== -1) {
          // pega contexto: 2 antes e 2 depois
          var ini = Math.max(0, i - 2)
          var fim = Math.min(linhas.length - 1, i + 2)
          var bloco = []
          for (var j = ini; j <= fim; j++) bloco.push(linhas[j])
          out.trechos.push({ linha: i + 1, texto: bloco.join('\n') })
        }
      }
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 150)
  }

  return e.json(200, out)
})
