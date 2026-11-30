// SONDA TEMPORÁRIA 3 — mapeia a superfície do broker de IA
// GET /backend/v1/bia-audio-probe3
routerAdd('GET', '/backend/v1/bia-audio-probe3', (e) => {
  const out = { marca: 'PROBE3_OK', tentativas: [] }
  function g(k) {
    try {
      return String($os.getenv(k) || '')
    } catch (_) {
      return ''
    }
  }
  const broker = g('SKIP_AI_BROKER_URL').replace(/\/+$/, '')
  const chave = g('SKIP_AI_BROKER_API_KEY') || g('SKIP_AI_CHAT_API_KEY')
  // raiz do broker: tira o /v1 final
  const raiz = broker.replace(/\/v1$/, '')
  const host = raiz.replace(/\/ai\/[^/]+$/, '')

  const alvos = [
    // chat (para descobrir se o broker e o backend do $ai.chat)
    { m: 'GET', u: broker + '/models' },
    { m: 'GET', u: raiz + '/v1/models' },
    { m: 'GET', u: host + '/v1/models' },
    { m: 'GET', u: broker + '/chat/completions' },
    // transcricao em variantes
    { m: 'POST', u: broker + '/audio/transcriptions' },
    { m: 'POST', u: broker + '/audio/transcribe' },
    { m: 'POST', u: broker + '/transcriptions' },
    { m: 'POST', u: broker + '/transcribe' },
    { m: 'POST', u: raiz + '/v1/audio/transcriptions' },
    { m: 'POST', u: host + '/v1/audio/transcriptions' },
    { m: 'POST', u: host + '/audio/transcriptions' },
    // voz (sintese) para comparar
    { m: 'POST', u: broker + '/audio/speech' },
  ]

  for (let i = 0; i < alvos.length; i++) {
    const a = alvos[i]
    let r = null
    let err = ''
    try {
      r = $http.send({
        url: a.u,
        method: a.m,
        headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' },
        body: a.m === 'POST' ? '{}' : undefined,
        timeout: 20,
      })
    } catch (ex) {
      err = String(ex).substring(0, 90)
    }
    let corpo = ''
    try {
      corpo = r ? String(JSON.stringify(r.json || r.raw || '')).substring(0, 110) : ''
    } catch (_) {}
    out.tentativas.push({
      metodo: a.m,
      url: a.u,
      status: r ? r.statusCode : 'X',
      erro: err,
      corpo: corpo,
    })
  }

  out.broker = broker
  return e.json(200, out)
})
