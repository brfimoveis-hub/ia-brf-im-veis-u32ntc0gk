// SONDA — testa a NOVA chave (GOOGLE_STT_API_KEY) no Speech-to-Text e Gemini
// GET /backend/v1/bia-nova-chave
routerAdd('GET', '/backend/v1/bia-nova-chave', (e) => {
  var out = { marca: 'NOVA_CHAVE_PROBE', testes: [] }

  var chave = ''
  try {
    chave = String($secrets.get('GOOGLE_STT_API_KEY') || '').trim()
  } catch (_) {}
  out.tem_chave = !!chave
  out.chave_len = chave.length
  out.chave_prefixo = chave ? chave.substring(0, 8) + '...' : ''

  if (!chave) return e.json(200, out)

  // 1) Speech-to-Text v1 — 1s de silêncio LINEAR16 16k
  var bytes = []
  for (var i = 0; i < 32000; i++) bytes.push(0)
  var b64 = ''
  try {
    b64 = Buffer.from(new Uint8Array(bytes)).toString('base64')
  } catch (_) {}

  if (b64) {
    var stt = null
    try {
      stt = $http.send({
        url: 'https://speech.googleapis.com/v1/speech:recognize',
        method: 'POST',
        headers: { 'X-Goog-Api-Key': chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { encoding: 'LINEAR16', sampleRateHertz: 16000, languageCode: 'pt-BR' },
          audio: { content: b64 },
        }),
        timeout: 40,
      })
    } catch (ex) {
      out.testes.push({ teste: 'STT v1', status: 'X', erro: String(ex).substring(0, 120) })
    }
    if (stt) {
      var c1 = ''
      try {
        c1 = String(JSON.stringify(stt.json || '')).substring(0, 220)
      } catch (_) {}
      out.testes.push({
        teste: 'STT v1 (speech.googleapis.com)',
        status: stt.statusCode,
        corpo: c1,
      })
    }
  }

  // 2) Gemini — lista de modelos
  var lst = null
  try {
    lst = $http.send({
      url: 'https://generativelanguage.googleapis.com/v1beta/models?key=' + chave,
      method: 'GET',
      timeout: 30,
    })
  } catch (ex2) {
    out.testes.push({ teste: 'Gemini modelos', status: 'X', erro: String(ex2).substring(0, 120) })
  }
  if (lst) {
    var nomes = []
    var total = 0
    var exemplo = ''
    try {
      var ms = lst.json && lst.json.models ? lst.json.models : []
      total = ms.length
      for (var k = 0; k < ms.length; k++) {
        if (String(ms[k].name).indexOf('transcribe') !== -1) nomes.push(ms[k].name)
      }
      if (ms.length > 0) exemplo = String(ms[0].name)
    } catch (_) {}
    var c2 = ''
    try {
      if (lst.json && lst.json.error) c2 = 'ERRO: ' + lst.json.error.message
    } catch (_) {}
    out.testes.push({
      teste: 'Gemini modelos',
      status: lst.statusCode,
      total: total,
      transcribe: nomes,
      exemplo: exemplo,
      erro_api: c2,
    })
  }

  // 3) TTS com a nova chave (controle cruzado)
  var tts = null
  try {
    tts = $http.send({
      url: 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR',
      method: 'GET',
      headers: { 'X-Goog-Api-Key': chave },
      timeout: 25,
    })
  } catch (_) {}
  out.testes.push({ teste: 'TTS voices', status: tts ? tts.statusCode : 'X' })

  return e.json(200, out)
})
