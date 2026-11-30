// SONDA — testa transcrição pela Gemini API (generativelanguage.googleapis.com)
// usando a MESMA chave (gratuita, não precisa ativar nada no console)
// GET /backend/v1/bia-gemini-stt
routerAdd('GET', '/backend/v1/bia-gemini-stt', (e) => {
  const out = { marca: 'GEMINI_STT_PROBE', testes: [] }

  let chave = ''
  try {
    chave = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
  } catch (_) {}

  // 1) Modelos disponíveis com esta chave (lista simples, não gasta tokens)
  let lst = null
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
    let nomes = []
    try {
      const ms = lst.json && lst.json.models ? lst.json.models : []
      for (let i = 0; i < ms.length && i < 40; i++) {
        if (String(ms[i].name).indexOf('transcribe') !== -1) nomes.push(ms[i].name)
      }
    } catch (_) {}
    out.testes.push({
      teste: 'listar modelos',
      status: lst.statusCode,
      modelos_transcribe: nomes,
      total_modelos: lst.json && lst.json.models ? lst.json.models.length : 0,
    })
  }

  // 2) Teste real de transcrição: 1s de silêncio em WAV (PCM 16k mono)
  //    Monta um WAV válido: 44 bytes de cabeçalho + 32000 bytes de zeros
  const sampleRate = 16000
  const numSamples = 16000
  const dataSize = numSamples * 2
  const buf = new Uint8Array(44 + dataSize)
  function wr(off, str) {
    for (let i = 0; i < str.length; i++) buf[off + i] = str.charCodeAt(i)
  }
  wr(0, 'RIFF')
  const fileSize = 36 + dataSize
  buf[4] = fileSize & 0xff
  buf[5] = (fileSize >> 8) & 0xff
  buf[6] = (fileSize >> 16) & 0xff
  buf[7] = (fileSize >> 24) & 0xff
  wr(8, 'WAVEfmt ')
  buf[16] = 16
  buf[20] = 1 // PCM
  buf[22] = 1 // mono
  buf[24] = sampleRate & 0xff
  buf[25] = (sampleRate >> 8) & 0xff
  buf[26] = (sampleRate >> 16) & 0xff
  buf[27] = (sampleRate >> 24) & 0xff
  const byteRate = sampleRate * 2
  buf[28] = byteRate & 0xff
  buf[29] = (byteRate >> 8) & 0xff
  buf[30] = (byteRate >> 16) & 0xff
  buf[31] = (byteRate >> 24) & 0xff
  buf[32] = 2 // block align
  buf[34] = 16 // bits
  wr(36, 'data')
  buf[40] = dataSize & 0xff
  buf[41] = (dataSize >> 8) & 0xff
  buf[42] = (dataSize >> 16) & 0xff
  buf[43] = (dataSize >> 24) & 0xff

  let b64 = ''
  try {
    b64 = Buffer.from(buf).toString('base64')
  } catch (ex) {
    out.testes.push({ teste: 'wav base64', status: 'X', erro: String(ex) })
  }

  const modelos = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-3.5-transcribe']
  if (b64) {
    for (let mi = 0; mi < modelos.length; mi++) {
      const modelo = modelos[mi]
      let r = null
      let err = ''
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
                  { text: 'Transcreva o áudio. Responda apenas o texto falado.' },
                  { inlineData: { mimeType: 'audio/wav', data: b64 } },
                ],
              },
            ],
          }),
          timeout: 45,
        })
      } catch (ex) {
        err = String(ex).substring(0, 120)
      }
      let resumo = ''
      if (r) {
        try {
          const j = r.json
          if (j && j.candidates && j.candidates[0] && j.candidates[0].content) {
            const parts = j.candidates[0].content.parts || []
            for (let p = 0; p < parts.length; p++) {
              if (parts[p].text) resumo += parts[p].text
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
