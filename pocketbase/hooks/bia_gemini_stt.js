// SONDA — testa transcrição pela Gemini API (generativelanguage.googleapis.com)
// GET /backend/v1/bia-gemini-stt
routerAdd('GET', '/backend/v1/bia-gemini-stt', (e) => {
  var out = { marca: 'GEMINI_STT_PROBE', testes: [] }

  var chave = ''
  try {
    chave = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
  } catch (_) {}

  // 1) Lista de modelos (não gasta tokens)
  var lst = null
  try {
    lst = $http.send({
      url: 'https://generativelanguage.googleapis.com/v1beta/models?key=' + chave,
      method: 'GET',
      timeout: 25,
    })
  } catch (ex) {
    out.testes.push({ teste: 'listar modelos', status: 'X', erro: String(ex).substring(0, 120) })
  }
  if (lst) {
    var nomes = []
    var total = 0
    try {
      var ms = lst.json && lst.json.models ? lst.json.models : []
      total = ms.length
      for (var i = 0; i < ms.length; i++) {
        if (String(ms[i].name).indexOf('transcribe') !== -1) nomes.push(ms[i].name)
      }
    } catch (_) {}
    out.testes.push({
      teste: 'listar modelos',
      status: lst.statusCode,
      modelos_transcribe: nomes,
      total_modelos: total,
    })
  }

  // 2) WAV de 1s de silêncio (PCM 16k mono) para testar transcrição
  var sampleRate = 16000
  var numSamples = 16000
  var dataSize = numSamples * 2
  var buf = new Uint8Array(44 + dataSize)

  function wr(off, str) {
    for (var k = 0; k < str.length; k++) buf[off + k] = str.charCodeAt(k)
  }

  wr(0, 'RIFF')
  var fileSize = 36 + dataSize
  buf[4] = fileSize & 0xff
  buf[5] = (fileSize >> 8) & 0xff
  buf[6] = (fileSize >> 16) & 0xff
  buf[7] = (fileSize >> 24) & 0xff
  wr(8, 'WAVEfmt ')
  buf[16] = 16
  buf[20] = 1
  buf[22] = 1
  buf[24] = sampleRate & 0xff
  buf[25] = (sampleRate >> 8) & 0xff
  buf[26] = (sampleRate >> 16) & 0xff
  buf[27] = (sampleRate >> 24) & 0xff
  var byteRate = sampleRate * 2
  buf[28] = byteRate & 0xff
  buf[29] = (byteRate >> 8) & 0xff
  buf[30] = (byteRate >> 16) & 0xff
  buf[31] = (byteRate >> 24) & 0xff
  buf[32] = 2
  buf[34] = 16
  wr(36, 'data')
  buf[40] = dataSize & 0xff
  buf[41] = (dataSize >> 8) & 0xff
  buf[42] = (dataSize >> 16) & 0xff
  buf[43] = (dataSize >> 24) & 0xff

  var b64 = ''
  try {
    b64 = Buffer.from(buf).toString('base64')
  } catch (ex2) {
    out.testes.push({ teste: 'wav base64', status: 'X', erro: String(ex2) })
  }

  var modelos = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-3.5-transcribe']
  if (b64) {
    for (var mi = 0; mi < modelos.length; mi++) {
      var modelo = modelos[mi]
      var r = null
      var err = ''
      try {
        r = $http.send({
          url:
            'https://generativelanguage.googleapis.com/v1beta/models/' +
            modelo +
            ':generateContent?key=' +
            chave,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: 'Transcreva o audio. Responda apenas o texto falado.' },
                  { inlineData: { mimeType: 'audio/wav', data: b64 } },
                ],
              },
            ],
          }),
          timeout: 45,
        })
      } catch (ex3) {
        err = String(ex3).substring(0, 120)
      }
      var resumo = ''
      if (r) {
        try {
          var j = r.json
          if (j && j.candidates && j.candidates[0] && j.candidates[0].content) {
            var parts = j.candidates[0].content.parts || []
            for (var p = 0; p < parts.length; p++) {
              if (parts[p].text) resumo = resumo + parts[p].text
            }
          } else if (j && j.error) {
            resumo = 'ERRO: ' + j.error.message
          }
        } catch (_) {}
      }
      out.testes.push({
        teste: modelo,
        status: r ? r.statusCode : 'X',
        resposta: String(resumo).substring(0, 150),
        erro: err,
      })
    }
  }

  return e.json(200, out)
})
