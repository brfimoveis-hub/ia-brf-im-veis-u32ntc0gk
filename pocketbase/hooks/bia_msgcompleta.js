// SONDA — devolve mensagens COMPLETAS do Google, sem corte
// GET /backend/v1/bia-msgcompleta
routerAdd('GET', '/backend/v1/bia-msgcompleta', (e) => {
  var out = { testes: [] }

  function chaveDe(k) {
    try {
      return String($secrets.get(k) || '').trim()
    } catch (_) {
      return ''
    }
  }

  var novaChave = chaveDe('GOOGLE_STT_API_KEY')
  var ttsChave = chaveDe('GOOGLE_TTS_API_KEY')

  out.chaves = {
    GOOGLE_STT_API_KEY: novaChave
      ? novaChave.substring(0, 10) + '...(' + novaChave.length + ')'
      : 'vazia',
    GOOGLE_TTS_API_KEY: ttsChave
      ? ttsChave.substring(0, 10) + '...(' + ttsChave.length + ')'
      : 'vazia',
    iguais: novaChave === ttsChave,
  }

  // Testa Translation com CADA chave — a mensagem diz o número do projeto
  var casos = [
    { nome: 'nova chave -> Translation', k: novaChave },
    { nome: 'chave TTS -> Translation', k: ttsChave },
  ]

  for (var i = 0; i < casos.length; i++) {
    var c = casos[i]
    if (!c.k) {
      out.testes.push({ nome: c.nome, erro: 'chave vazia' })
      continue
    }
    var r = null
    try {
      r = $http.send({
        url: 'https://translation.googleapis.com/language/translate/v2/languages?key=' + c.k,
        method: 'GET',
        timeout: 25,
      })
    } catch (ex) {
      out.testes.push({ nome: c.nome, erro: String(ex).substring(0, 100) })
      continue
    }
    var msg = ''
    try {
      if (r.json && r.json.error) msg = String(r.json.error.message || '')
    } catch (_) {}
    out.testes.push({ nome: c.nome, status: r.statusCode, mensagem_COMPLETA: msg })
  }

  return e.json(200, out)
})
