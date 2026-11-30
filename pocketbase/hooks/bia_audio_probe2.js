// SONDA TEMPORÁRIA 2 — testa o AI GATEWAY (não o broker) para transcrição
// GET /backend/v1/bia-audio-probe2
routerAdd('GET', '/backend/v1/bia-audio-probe2', (e) => {
  const out = { marca: 'PROBE2_OK', tentativas: [] }

  function g(k) {
    try {
      return String($os.getenv(k) || '')
    } catch (_) {
      return ''
    }
  }

  const gw = g('SKIP_AI_GATEWAY_URL')
  const chk = g('SKIP_AI_CHAT_API_KEY')
  const gwk = g('SKIP_AI_GATEWAY_API_KEY')
  const brk = g('SKIP_AI_BROKER_API_KEY')
  const chave = chk || gwk || brk

  out.gateway_url = gw
  out.chave_len = chave ? chave.length : 0

  const limpo = gw.replace(/\/+$/, '')
  const semV1 = limpo.replace(/\/v1$/, '')

  const urls = [
    limpo + '/audio/transcriptions',
    semV1 + '/v1/audio/transcriptions',
    limpo + '/v1/audio/transcriptions',
    semV1 + '/audio/transcriptions',
    limpo + '/models',
    semV1 + '/v1/models',
  ]

  for (let i = 0; i < urls.length; i++) {
    const u = urls[i]
    let r = null
    let err = ''
    try {
      r = $http.send({
        url: u,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + chave },
        timeout: 20,
      })
    } catch (ex) {
      err = String(ex).substring(0, 120)
    }
    let corpo = ''
    try {
      corpo = r ? String(JSON.stringify(r.json || r.raw || '')).substring(0, 150) : ''
    } catch (_) {}
    out.tentativas.push({
      url: u,
      status: r ? r.statusCode : 'sem resposta',
      erro: err,
      corpo: corpo,
    })
  }

  return e.json(200, out)
})
