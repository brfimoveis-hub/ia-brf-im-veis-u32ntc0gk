// SONDA DEFINITIVA — consulta o Service Usage para saber quais APIs estão ativas
// GET /backend/v1/bia-serviceusage
routerAdd('GET', '/backend/v1/bia-serviceusage', (e) => {
  var out = { marca: 'SERVICEUSAGE', projetos: [], apis: {} }

  var chave = ''
  try {
    chave = String($secrets.get('GOOGLE_STT_API_KEY') || '').trim()
  } catch (_) {}

  // Os dois identificadores possíveis
  var projetos = ['project-id-0465940498038699452', '934776938']
  var servicos = [
    'speech.googleapis.com',
    'texttospeech.googleapis.com',
    'generativelanguage.googleapis.com',
  ]

  for (var p = 0; p < projetos.length; p++) {
    var proj = projetos[p]
    out.projetos.push(proj)

    for (var s = 0; s < servicos.length; s++) {
      var svc = servicos[s]
      var url =
        'https://serviceusage.googleapis.com/v1/projects/' +
        proj +
        '/services/' +
        svc +
        '?key=' +
        chave
      var r = null
      var err = ''
      try {
        r = $http.send({ url: url, method: 'GET', timeout: 25 })
      } catch (ex) {
        err = String(ex).substring(0, 90)
      }

      var estado = ''
      var msg = ''
      try {
        var j = r ? r.json : null
        if (j) {
          if (j.state) estado = String(j.state)
          if (j.error) {
            estado = 'ERRO ' + j.error.code
            msg = String(j.error.message || '').substring(0, 110)
          }
        }
      } catch (_) {}

      out.apis[proj + ' | ' + svc] = {
        status: r ? r.statusCode : 'X',
        estado: estado,
        msg: msg,
        erro: err,
      }
    }
  }

  return e.json(200, out)
})
