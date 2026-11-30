// SONDA TEMPORÁRIA — testa se a chave GOOGLE_TTS_API_KEY alcança o Speech-to-Text
// GET /backend/v1/bia-stt-probe
routerAdd('GET', '/backend/v1/bia-stt-probe', (e) => {
  const out = { marca: 'STT_PROBE_OK', testes: [] }

  let chave = ''
  try {
    chave = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
  } catch (_) {}
  out.tem_chave = !!chave
  out.chave_len = chave.length

  // 1) TTS continua funcionando? (controle: se falhar, a chave está ruim)
  let tts = null
  try {
    tts = $http.send({
      url: 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR',
      method: 'GET',
      headers: { 'X-Goog-Api-Key': chave },
      timeout: 25,
    })
  } catch (ex) {
    out.testes.push({
      teste: 'TTS voices (controle)',
      status: 'X',
      erro: String(ex).substring(0, 120),
    })
  }
  if (tts) {
    out.testes.push({
      teste: 'TTS voices (controle)',
      status: tts.statusCode,
      ok: tts.statusCode === 200,
    })
  }

  // 2) Speech-to-Text v1 — 1 segundo de silêncio em LINEAR16
  //    Audio: 16000 Hz, mono, 16-bit => 32000 bytes de zeros
  let bytes = []
  for (let i = 0; i < 32000; i++) bytes.push(0)
  let b64 = ''
  try {
    b64 = Buffer.from(new Uint8Array(bytes)).toString('base64')
  } catch (ex) {
    out.testes.push({ teste: 'base64', status: 'X', erro: String(ex).substring(0, 100) })
  }
  if (b64) {
    let stt = null
    try {
      stt = $http.send({
        url: 'https://speech.googleapis.com/v1/speech:recognize',
        method: 'POST',
        headers: { 'X-Goog-Api-Key': chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { encoding: 'LINEAR16', sampleRateHertz: 16000, languageCode: 'pt-BR' },
          audio: { content: b64 },
        }),
        timeout: 30,
      })
    } catch (ex) {
      out.testes.push({
        teste: 'STT v1 recognize',
        status: 'X',
        erro: String(ex).substring(0, 140),
      })
    }
    if (stt) {
      let corpo = ''
      try {
        corpo = String(JSON.stringify(stt.json || stt.raw || '')).substring(0, 300)
      } catch (_) {}
      out.testes.push({ teste: 'STT v1 recognize', status: stt.statusCode, corpo: corpo })
    }

    // 3) Speech-to-Text v2 (endpoint regional-less)
    let stt2 = null
    try {
      stt2 = $http.send({
        url: 'https://speech.googleapis.com/v2/projects/_/locations/global/recognizers/_:recognize',
        method: 'POST',
        headers: { 'X-Goog-Api-Key': chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { autoDecodingConfig: {}, languageCodes: ['pt-BR'] },
          content: b64,
        }),
        timeout: 30,
      })
    } catch (ex) {
      out.testes.push({ teste: 'STT v2', status: 'X', erro: String(ex).substring(0, 140) })
    }
    if (stt2) {
      let c2 = ''
      try {
        c2 = String(JSON.stringify(stt2.json || stt2.raw || '')).substring(0, 300)
      } catch (_) {}
      out.testes.push({ teste: 'STT v2', status: stt2.statusCode, corpo: c2 })
    }
  }

  return e.json(200, out)
})
