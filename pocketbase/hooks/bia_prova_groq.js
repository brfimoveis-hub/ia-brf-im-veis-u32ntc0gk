// ============================================================================
// TESTE DE PONTA A PONTA — o Groq entende português falado?
//
// GET /backend/v1/bia/transcricao/prova?k=brf-analista-2026
//
// Como funciona a prova:
//   1. Gera um áudio REAL de fala em português com o Google TTS (a chave que
//      funciona), dizendo uma frase de cliente imobiliário.
//   2. Manda esse áudio para o Groq transcrever (formato OGG/Opus, igual ao
//      que o WhatsApp entrega).
//   3. Compara o que voltou com o que foi falado.
//
// Se voltar a frase, o caminho está provado ponta a ponta, com áudio de fala
// humana sintetizada — não com silêncio nem com texto inventado.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/transcricao/prova', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, passos: [] }

  var FRASE =
    'Ola, boa tarde. Tenho interesse no apartamento de tres quartos em Florianopolis. Qual e o valor?'

  // ---------------------------------------------- chaves
  var groqKey = ''
  var ttsKey = ''
  try {
    groqKey = String($secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || '')
  } catch (_) {}
  try {
    ttsKey = String($secrets.get('GOOGLE_TTS_API_KEY') || $os.getenv('GOOGLE_TTS_API_KEY') || '')
  } catch (_) {}
  if (!ttsKey) {
    try {
      ttsKey = String($os.getenv('GOOGLE_TTS_API_KEY') || '')
    } catch (_) {}
  }

  out.tem_groq = !!groqKey
  out.tem_tts = !!ttsKey
  if (!groqKey || !ttsKey) {
    out.ok = false
    out.erro = 'falta chave (groq=' + !!groqKey + ', tts=' + !!ttsKey + ')'
    return e.json(200, out)
  }

  // ---------------------------------------------- 1. gera o áudio
  var audioB64 = ''
  try {
    var tts = $http.send({
      url: 'https://texttospeech.googleapis.com/v1/text:synthesize',
      method: 'POST',
      headers: { 'X-Goog-Api-Key': ttsKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: FRASE },
        voice: { languageCode: 'pt-BR', name: 'pt-BR-Chirp3-HD-Sulafat' },
        audioConfig: { audioEncoding: 'OGG_OPUS', sampleRateHertz: 48000, speakingRate: 1.0 },
      }),
      timeout: 45,
    })
    out.passos.push({
      passo: '1. gerar audio de fala (Google TTS)',
      status: tts.statusCode,
      ok: tts.statusCode === 200,
    })
    if (tts.json && tts.json.audioContent) audioB64 = String(tts.json.audioContent)
  } catch (ex1) {
    out.passos.push({ passo: '1. gerar audio', ok: false, erro: String(ex1).substring(0, 130) })
  }
  if (!audioB64) {
    out.ok = false
    out.erro = 'nao consegui gerar o audio de prova'
    return e.json(200, out)
  }

  var audioBytes = null
  try {
    audioBytes = new Uint8Array(Buffer.from(audioB64, 'base64'))
  } catch (_) {}
  if (!audioBytes) {
    out.ok = false
    out.erro = 'falha ao decodificar o audio'
    return e.json(200, out)
  }
  out.tamanho_audio_bytes = audioBytes.length

  // ---------------------------------------------- 2. transcreve no Groq
  var boundary = '----ProvaGroq' + $security.randomString(16)
  var head =
    '--' +
    boundary +
    '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
    '--' +
    boundary +
    '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
    '--' +
    boundary +
    '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n' +
    '--' +
    boundary +
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
  var foot = '\r\n--' + boundary + '--\r\n'

  var hb = new Uint8Array(head.length)
  for (var h = 0; h < head.length; h++) hb[h] = head.charCodeAt(h)
  var fb = new Uint8Array(foot.length)
  for (var f = 0; f < foot.length; f++) fb[f] = foot.charCodeAt(f)
  var payload = new Uint8Array(hb.length + audioBytes.length + fb.length)
  payload.set(hb, 0)
  payload.set(audioBytes, hb.length)
  payload.set(fb, hb.length + audioBytes.length)

  var texto = ''
  try {
    var g = $http.send({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + groqKey,
        'Content-Type': 'multipart/form-data; boundary=' + boundary,
      },
      body: payload.buffer,
      timeout: 60,
    })
    if (g.json && g.json.text) texto = String(g.json.text).trim()
    out.passos.push({
      passo: '2. Groq transcreve',
      status: g.statusCode,
      ok: g.statusCode === 200,
      devolveu: texto || '(vazio)',
    })
    if (g.statusCode !== 200) {
      out.erro_groq = String((g.json && JSON.stringify(g.json)) || g.body || '').substring(0, 300)
    }
  } catch (ex2) {
    out.passos.push({ passo: '2. Groq transcreve', ok: false, erro: String(ex2).substring(0, 130) })
  }

  // ---------------------------------------------- 3. compara
  out.frase_falada = FRASE
  out.transcricao = texto

  if (texto) {
    // compara palavras-chave
    var baixo = texto.toLowerCase()
    var achou = []
    var chaves = [
      'apartamento',
      'florianopolis',
      'florianópolis',
      'três',
      'tres',
      'quarto',
      'valor',
      'interesse',
    ]
    for (var c = 0; c < chaves.length; c++) {
      if (baixo.indexOf(chaves[c].toLowerCase()) !== -1) achou.push(chaves[c])
    }
    out.palavras_reconhecidas = achou
    out.aprovado = achou.length >= 3
    out.veredito =
      achou.length >= 3
        ? 'FUNCIONA — o Groq ouviu e entendeu portugues'
        : 'transcreveu mas com baixa correspondencia'
  } else {
    out.aprovado = false
    out.veredito = 'NAO transcreveu'
  }

  return e.json(200, out)
})
