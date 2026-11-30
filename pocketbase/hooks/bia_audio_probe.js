// SONDA TEMPORÁRIA — diagnóstico do pipeline de transcrição de áudio
// GET /backend/v1/bia-audio-probe
// Não envia nada a cliente. Só testa URLs e variáveis do gateway.
routerAdd('GET', '/backend/v1/bia-audio-probe', (e) => {
  const out = { marca: 'DEPLOY_OK_2026_11_30', env: {}, tentativas: [] }

  function g(k) {
    try {
      return String($os.getenv(k) || '')
    } catch (_) {
      return ''
    }
  }

  const broker = g('SKIP_AI_BROKER_URL')
  const chat = g('SKIP_AI_CHAT_URL')
  const gw = g('SKIP_AI_GATEWAY_URL')
  const oai = g('OPENAI_API_KEY')
  const brk = g('SKIP_AI_BROKER_API_KEY')
  const chk = g('SKIP_AI_CHAT_API_KEY')
  const gwk = g('SKIP_AI_GATEWAY_API_KEY')

  out.env = {
    SKIP_AI_BROKER_URL: broker,
    SKIP_AI_CHAT_URL: chat,
    SKIP_AI_GATEWAY_URL: gw,
    tem_OPENAI_API_KEY: !!oai,
    tem_BROKER_KEY: !!brk,
    tem_CHAT_KEY: !!chk,
    tem_GATEWAY_KEY: !!gwk,
  }

  const chave = oai || brk || chk || gwk
  const base = broker || chat || gw || 'https://api.openai.com'
  const limpo = base.replace(/\/+$/, '')
  const semV1 = limpo.replace(/\/v1$/, '')

  const urls = [
    limpo + '/v1/audio/transcriptions',
    semV1 + '/v1/audio/transcriptions',
    limpo + '/audio/transcriptions',
    semV1 + '/audio/transcriptions',
  ]

  for (let i = 0; i < urls.length; i++) {
    const u = urls[i]
    let r = null
    let err = ''
    try {
      // GET numa rota POST: 404/405 = rota existe; 401 = auth; conteudo diz qual
      r = $http.send({ url: u, method: 'GET', timeout: 15 })
    } catch (ex) {
      err = String(ex).substring(0, 100)
    }
    let corpo = ''
    try {
      corpo = r ? String(JSON.stringify(r.json || r.raw || '')).substring(0, 120) : ''
    } catch (_) {}
    out.tentativas.push({
      url: u,
      status: r ? r.statusCode : 'sem resposta',
      erro: err,
      corpo: corpo,
    })
  }

  out.chave_resolvida = chave ? 'sim (len=' + chave.length + ')' : 'NAO'
  return e.json(200, out)
})
