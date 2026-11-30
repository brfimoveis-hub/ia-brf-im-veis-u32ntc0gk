// TEMPORÁRIO — diagnóstico da transcrição (remover depois)
// GET /backend/v1/bia/transcribe_probe
// Testa os candidatos de URL do gateway e reporta qual existe.
routerAdd('GET', '/backend/v1/bia-readiness-transcribe', (e) => {
  var out = { candidatos: [] }

  // 1. Ambiente
  var env = {}
  try {
    env.broker_url = String($os.getenv('SKIP_AI_BROKER_URL') || '')
  } catch (_) {}
  try {
    env.chat_url = String($os.getenv('SKIP_AI_CHAT_URL') || '')
  } catch (_) {}
  try {
    env.gateway_url = String($os.getenv('SKIP_AI_GATEWAY_URL') || '')
  } catch (_) {}
  try {
    env.tem_openai_key = !!String($os.getenv('OPENAI_API_KEY') || '')
  } catch (_) {}
  try {
    env.tem_broker_key = !!String($os.getenv('SKIP_AI_BROKER_API_KEY') || '')
  } catch (_) {}
  try {
    env.tem_chat_key = !!String($os.getenv('SKIP_AI_CHAT_API_KEY') || '')
  } catch (_) {}
  try {
    env.tem_gw_key = !!String($os.getenv('SKIP_AI_GATEWAY_API_KEY') || '')
  } catch (_) {}
  out.env = env

  var key =
    String($os.getenv('OPENAI_API_KEY') || '') ||
    String($os.getenv('SKIP_AI_BROKER_API_KEY') || '') ||
    String($os.getenv('SKIP_AI_CHAT_API_KEY') || '') ||
    String($os.getenv('SKIP_AI_GATEWAY_API_KEY') || '')
  out.tem_chave_final = !!key

  var base = String(
    $os.getenv('SKIP_AI_BROKER_URL') ||
      $os.getenv('SKIP_AI_CHAT_URL') ||
      $os.getenv('SKIP_AI_GATEWAY_URL') ||
      'https://api.openai.com',
  )

  // 2. Candidatos de URL
  var limpo = base.replace(/\/+$/, '')
  var semV1 = limpo.replace(/\/v1$/, '')
  var cands = [
    { nome: 'sem_v1 + /v1/audio/transcriptions', url: semV1 + '/v1/audio/transcriptions' },
    { nome: 'original + /v1/audio/transcriptions', url: limpo + '/v1/audio/transcriptions' },
    { nome: 'sem_v1 + /audio/transcriptions', url: semV1 + '/audio/transcriptions' },
    { nome: 'original + /audio/transcriptions', url: limpo + '/audio/transcriptions' },
    { nome: 'sem_v1 + /v1/models', url: semV1 + '/v1/models' },
    { nome: 'original + /models', url: limpo + '/models' },
  ]

  for (var i = 0; i < cands.length; i++) {
    var c = cands[i]
    var r = null
    var erro = ''
    try {
      r = $http.send({
        url: c.url,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + key },
        timeout: 20,
      })
    } catch (err) {
      erro = String(err).substring(0, 120)
    }
    var corpo = ''
    try {
      corpo = String((r && (r.json ? JSON.stringify(r.json) : r.raw || r.body)) || '').substring(
        0,
        160,
      )
    } catch (_) {}
    out.candidatos.push({
      nome: c.nome,
      url: c.url,
      status: r ? r.statusCode : 'sem resposta',
      erro: erro,
      corpo: corpo,
    })
  }

  return e.json(200, out)
})
