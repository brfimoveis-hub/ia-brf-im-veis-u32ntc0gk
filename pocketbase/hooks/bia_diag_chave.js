// SONDA DECISIVA — descobre se a chave é restrita ou se a API está desativada
// GET /backend/v1/bia-diag-chave
routerAdd('GET', '/backend/v1/bia-diag-chave', (e) => {
  var out = { marca: 'DIAG_CHAVE', testes: [] }

  var chave = ''
  try {
    chave = String($secrets.get('GOOGLE_STT_API_KEY') || '').trim()
  } catch (_) {}
  out.chave_len = chave.length

  // Testa a MESMA chave em vários serviços.
  // Se TODOS derem 403 -> a chave é restrita (só TTS).
  // Se alguns derem 200/401/400 -> a chave é livre e o Speech está desativado.
  var alvos = [
    {
      nome: 'TTS (controle - sabemos que funciona)',
      url: 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR',
      metodo: 'GET',
    },
    {
      nome: 'Cloud Storage (lista buckets)',
      url: 'https://storage.googleapis.com/storage/v1/b?project=project-id-0465940498038699452',
      metodo: 'GET',
    },
    {
      nome: 'Speech-to-Text GET (405=existe)',
      url: 'https://speech.googleapis.com/v1/speech:recognize',
      metodo: 'GET',
    },
    {
      nome: 'Speech-to-Text POST',
      url: 'https://speech.googleapis.com/v1/speech:recognize',
      metodo: 'POST',
      corpo: '{}',
    },
    {
      nome: 'Gemini (lista modelos)',
      url: 'https://generativelanguage.googleapis.com/v1beta/models',
      metodo: 'GET',
    },
    {
      nome: 'Translation (idiomas)',
      url: 'https://translation.googleapis.com/language/translate/v2/languages',
      metodo: 'GET',
    },
  ]

  for (var i = 0; i < alvos.length; i++) {
    var a = alvos[i]
    var url = a.url
    if (url.indexOf('?') === -1) url = url + '?key=' + chave
    else url = url + '&key=' + chave

    var r = null
    var err = ''
    try {
      var opts = {
        url: url,
        method: a.metodo,
        headers: { 'Content-Type': 'application/json' },
        timeout: 25,
      }
      if (a.corpo) opts.body = a.corpo
      r = $http.send(opts)
    } catch (ex) {
      err = String(ex).substring(0, 100)
    }

    var motivo = ''
    var msg = ''
    try {
      var j = r ? r.json : null
      if (j && j.error) {
        msg = String(j.error.message || '').substring(0, 130)
        var ds = j.error.details || []
        for (var d = 0; d < ds.length; d++) {
          if (ds[d].reason) motivo = String(ds[d].reason)
        }
      }
    } catch (_) {}

    out.testes.push({
      servico: a.nome,
      status: r ? r.statusCode : 'X',
      motivo: motivo,
      msg: msg,
      erro: err,
    })
  }

  return e.json(200, out)
})
