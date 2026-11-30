// SONDA — devolve o erro COMPLETO do Google Speech-to-Text
// GET /backend/v1/bia-stt-erro
routerAdd('GET', '/backend/v1/bia-stt-erro', (e) => {
  const out = {}

  let chave = ''
  try {
    chave = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
  } catch (_) {}
  out.chave_len = chave.length
  out.chave_prefixo = chave ? chave.substring(0, 6) + '...' : '(vazia)'

  // 1 segundo de silêncio LINEAR16 16k
  let bytes = []
  for (let i = 0; i < 32000; i++) bytes.push(0)
  let b64 = ''
  try {
    b64 = Buffer.from(new Uint8Array(bytes)).toString('base64')
  } catch (_) {}

  let res = null
  try {
    res = $http.send({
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
    out.transporte_erro = String(ex)
  }

  if (res) {
    out.status = res.statusCode
    // corpo inteiro, sem corte
    try {
      out.corpo_completo = res.json ? res.json : String(res.raw || res.body || '')
    } catch (_) {
      out.corpo_completo = '(nao serializavel)'
    }
    // campos que dizem o que fazer
    try {
      const j = res.json
      if (j && j.error) {
        out.codigo = j.error.code
        out.mensagem = j.error.message
        out.status_rpc = j.error.status
        if (j.error.details) {
          out.detalhes = []
          for (let i = 0; i < j.error.details.length; i++) {
            const d = j.error.details[i]
            out.detalhes.push({
              tipo: d['@type'] || '',
              motivo: d.reason || '',
              dominio: d.domain || '',
              meta: d.metadata || null,
              msg: d.message || '',
            })
          }
        }
      }
    } catch (_) {}
  }

  // controle: a mesma chave funciona no TTS?
  let tts = null
  try {
    tts = $http.send({
      url: 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR',
      method: 'GET',
      headers: { 'X-Goog-Api-Key': chave },
      timeout: 20,
    })
  } catch (_) {}
  out.tts_status = tts ? tts.statusCode : 'X'

  return e.json(200, out)
})
