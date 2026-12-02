// ============================================================================
// SONDA 2 — esgota as variantes do broker de IA e do Google
//
// GET /backend/v1/bia/transcricao/sonda2?k=brf-analista-2026
//
// Objetivo: provar, sem dúvida, se existe QUALQUER endpoint de transcrição
// alcançável. Testa variantes de caminho no broker e variantes de API do Google.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/transcricao/sonda2', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, testes: [], conclui: '' }

  var chave = ''
  try {
    chave = String($os.getenv('SKIP_AI_BROKER_API_KEY') || '')
  } catch (_) {}
  if (!chave) {
    try {
      chave = String($secrets.get('SKIP_AI_BROKER_API_KEY') || '')
    } catch (_) {}
  }
  out.tem_chave_broker = !!chave

  var raiz = 'http://10.100.0.86:8082/ai/ia-uazapi-6d79e'

  // 1) o broker responde no chat? (controle: se nem isso, é outro problema)
  try {
    var chat = $http.send({
      url: raiz + '/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'fast',
        messages: [{ role: 'user', content: 'diga ok' }],
        max_tokens: 5,
      }),
      timeout: 40,
    })
    out.testes.push({
      teste: 'CONTROLE chat/completions',
      status: chat.statusCode,
      ok: chat.statusCode === 200,
      amostra: String((chat.json && JSON.stringify(chat.json)) || chat.body || '').substring(
        0,
        160,
      ),
    })
  } catch (ex) {
    out.testes.push({
      teste: 'CONTROLE chat/completions',
      status: 'X',
      ok: false,
      erro: String(ex).substring(0, 140),
    })
  }

  // 2) modelos disponíveis (revela se há modelo de áudio)
  try {
    var mods = $http.send({
      url: raiz + '/v1/models',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + chave },
      timeout: 25,
    })
    var nomes = []
    try {
      var arr = (mods.json && mods.json.data) || []
      for (var i = 0; i < arr.length && i < 40; i++) nomes.push(arr[i].id || arr[i].name || '')
    } catch (_) {}
    out.testes.push({
      teste: 'GET /v1/models',
      status: mods.statusCode,
      modelos: nomes,
      amostra: String((mods.json && JSON.stringify(mods.json)) || '').substring(0, 200),
    })
  } catch (ex2) {
    out.testes.push({ teste: 'GET /v1/models', status: 'X', erro: String(ex2).substring(0, 140) })
  }

  // 3) variantes de endpoint de transcrição
  var variantes = [
    '/v1/audio/transcriptions',
    '/audio/transcriptions',
    '/v1/audio/transcribe',
    '/v1/transcriptions',
    '/v1/stt',
    '/v1/audio/speech',
  ]
  for (var v = 0; v < variantes.length; v++) {
    try {
      var t = $http.send({
        url: raiz + variantes[v],
        method: 'POST',
        headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'whisper-1' }),
        timeout: 15,
      })
      // 404 = não existe. 400/422 = existe e recusou o corpo vazio.
      out.testes.push({
        teste: 'POST ' + variantes[v],
        status: t.statusCode,
        existe: t.statusCode !== 404,
        amostra: String((t.json && JSON.stringify(t.json)) || t.body || '').substring(0, 130),
      })
    } catch (ex3) {
      out.testes.push({
        teste: 'POST ' + variantes[v],
        status: 'X',
        existe: false,
        erro: String(ex3).substring(0, 100),
      })
    }
  }

  // 4) Google: a MESMA chave em outros serviços (o TTS responde, então a chave
  //    é válida; testar STT v1beta1 diz se é só versão ou se é bloqueio total)
  var gk = ''
  try {
    gk = String($os.getenv('GOOGLE_STT_API_KEY') || $secret_get_fallback() || '')
  } catch (_) {}

  function $secret_get_fallback() {
    try {
      return String($secrets.get('GOOGLE_STT_API_KEY') || '')
    } catch (_) {
      return ''
    }
  }

  var gk2 = ''
  try {
    gk2 = String($os.getenv('GOOGLE_STT_API_KEY') || '')
  } catch (_) {}
  if (!gk2) {
    try {
      gk2 = String($secrets.get('GOOGLE_STT_API_KEY') || '')
    } catch (_) {}
  }

  if (gk2) {
    var zeros = []
    for (var z = 0; z < 32000; z++) zeros.push(0)
    var b64 = Buffer.from(new Uint8Array(zeros)).toString('base64')

    var gVariantes = [
      'https://speech.googleapis.com/v1/speech:recognize',
      'https://speech.googleapis.com/v1p1beta1/speech:recognize',
      'https://speech.googleapis.com/v2/speech:recognize',
    ]
    for (var g = 0; g < gVariantes.length; g++) {
      try {
        var gr = $http.send({
          url: gVariantes[g],
          method: 'POST',
          headers: { 'X-Goog-Api-Key': gk2, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            config: { encoding: 'LINEAR16', sampleRateHertz: 16000, languageCode: 'pt-BR' },
            audio: { content: b64 },
          }),
          timeout: 25,
        })
        var razao = ''
        try {
          var dv = gr.json && gr.json.error && gr.json.error.details
          if (dv && dv[0] && dv[0].reason) razao = String(dv[0].reason)
        } catch (_) {}
        out.testes.push({
          teste: 'GOOGLE ' + gVariantes[g].replace('https://speech.googleapis.com', ''),
          status: gr.statusCode,
          razao: razao,
        })
      } catch (exG) {
        out.testes.push({
          teste: 'GOOGLE ' + gVariantes[g],
          status: 'X',
          erro: String(exG).substring(0, 120),
        })
      }
    }

    // o TTS responde com a MESMA chave? (prova que a chave vale, e só o STT não)
    try {
      var tts = $http.send({
        url: 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR',
        method: 'GET',
        headers: { 'X-Goog-Api-Key': gk2 },
        timeout: 20,
      })
      out.testes.push({
        teste: 'GOOGLE TTS (controle, mesma chave)',
        status: tts.statusCode,
        ok: tts.statusCode === 200,
      })
    } catch (_) {}
  }

  // veredito
  var achouTranscricao = false
  for (var n = 0; n < out.testes.length; n++) {
    var tt = out.testes[n]
    if ((tt.teste || '').indexOf('POST') === 0 && tt.existe === true) achouTranscricao = true
    if ((tt.teste || '').indexOf('GOOGLE') === 0 && tt.status === 200) achouTranscricao = true
  }
  out.conclui = achouTranscricao
    ? 'EXISTE endpoint de transcricao alcancavel'
    : 'NAO existe endpoint de transcricao neste pod — a solucao tem de vir de fora'

  return e.json(200, out)
})
