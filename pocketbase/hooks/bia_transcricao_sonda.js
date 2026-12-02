// ============================================================================
// SONDA DEFINITIVA — qual caminho de transcrição de áudio funciona HOJE?
//
// GET /backend/v1/bia/transcricao/sonda?k=brf-analista-2026
//
// Testa, em ordem, cada possibilidade de transcrição no ambiente do pod:
//   A. variáveis de ambiente / segredos disponíveis (nomes, sem mostrar valores)
//   B. Google Speech-to-Text v1 com a chave atual
//   C. Gateway de IA do pod (/v1/audio/transcriptions) — o caminho que a
//       documentação interna diz NÃO existir, mas a sonda de 01/12 testou
//   D. Transcrição via $ai se houver capacidade multimodal
//
// Não envia nada a cliente. Só diagnostica.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/transcricao/sonda', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, caminhos: [], veredito: '' }

  // ---------------------------------------------- A. o que existe no ambiente
  var nomes = [
    'OPENAI_API_KEY',
    'SKIP_AI_BROKER_API_KEY',
    'SKIP_AI_CHAT_API_KEY',
    'SKIP_AI_GATEWAY_API_KEY',
    'GOOGLE_STT_API_KEY',
    'GOOGLE_TTS_API_KEY',
    'ELEVENLABS_API_KEY',
    'DEEPGRAM_API_KEY',
    'GROQ_API_KEY',
  ]
  var presentes = []
  var valores = {}
  for (var i = 0; i < nomes.length; i++) {
    var v = ''
    try {
      v = String($os.getenv(nomes[i]) || '')
    } catch (_) {}
    if (!v) {
      try {
        if (typeof $secrets !== 'undefined' && $secrets.has && $secrets.has(nomes[i])) {
          v = String($secrets.get(nomes[i]) || '')
        }
      } catch (_) {}
    }
    if (v) {
      presentes.push(nomes[i])
      valores[nomes[i]] = v
    }
  }
  out.chaves_presentes = presentes

  var urls = [
    'SKIP_AI_BROKER_URL',
    'SKIP_AI_CHAT_URL',
    'SKIP_AI_GATEWAY_URL',
    'SKIP_AI_BASE_URL',
    'OPENAI_BASE_URL',
  ]
  var urlsPresentes = []
  for (var j = 0; j < urls.length; j++) {
    var u = ''
    try {
      u = String($os.getenv(urls[j]) || '')
    } catch (_) {}
    if (u) urlsPresentes.push(urls[j] + '=' + u)
  }
  out.urls_presentes = urlsPresentes

  // ---------------------------------------------- B. Google STT com a chave
  var gk = valores['GOOGLE_STT_API_KEY'] || valores['GOOGLE_TTS_API_KEY'] || ''
  if (gk) {
    var zeros = []
    for (var z = 0; z < 32000; z++) zeros.push(0)
    var b64 = ''
    try {
      b64 = Buffer.from(new Uint8Array(zeros)).toString('base64')
    } catch (_) {}
    if (b64) {
      try {
        var g = $http.send({
          url: 'https://speech.googleapis.com/v1/speech:recognize',
          method: 'POST',
          headers: { 'X-Goog-Api-Key': gk, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            config: { encoding: 'LINEAR16', sampleRateHertz: 16000, languageCode: 'pt-BR' },
            audio: { content: b64 },
          }),
          timeout: 30,
        })
        var corpoG = ''
        try {
          corpoG = String(JSON.stringify(g.json || '')).substring(0, 220)
        } catch (_) {}
        out.caminhos.push({
          caminho: 'GOOGLE_STT',
          status: g.statusCode,
          funciona: g.statusCode === 200,
          detalhe: corpoG,
        })
      } catch (exG) {
        out.caminhos.push({
          caminho: 'GOOGLE_STT',
          status: 'X',
          funciona: false,
          detalhe: String(exG).substring(0, 140),
        })
      }
    }
  } else {
    out.caminhos.push({ caminho: 'GOOGLE_STT', funciona: false, detalhe: 'sem chave' })
  }

  // ---------------------------------------------- C. gateway de transcrição
  var iaKey =
    valores['OPENAI_API_KEY'] ||
    valores['SKIP_AI_BROKER_API_KEY'] ||
    valores['SKIP_AI_CHAT_API_KEY'] ||
    valores['SKIP_AI_GATEWAY_API_KEY'] ||
    ''
  var bases = []
  for (var k = 0; k < urls.length; k++) {
    var uv = ''
    try {
      uv = String($os.getenv(urls[k]) || '')
    } catch (_) {}
    if (uv) bases.push(uv)
  }
  if (!bases.length) {
    // tenta descobrir pela variável padrão do broker
    try {
      var b0 = String($os.getenv('SKIP_AI_BROKER_URL') || '')
      if (b0) bases.push(b0)
    } catch (_) {}
  }

  if (iaKey) {
    for (var m = 0; m < bases.length; m++) {
      var base = String(bases[m]).replace(/\/+$/, '').replace(/\/v1$/, '')
      if (base.indexOf('://') === -1) base = 'http://' + base
      // testa SÓ se o endpoint responde (sem áudio: 400/422 ainda prova que existe)
      try {
        var t = $http.send({
          url: base + '/v1/audio/transcriptions',
          method: 'POST',
          headers: { Authorization: 'Bearer ' + iaKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'whisper-1' }),
          timeout: 20,
        })
        var corpoT = ''
        try {
          corpoT = String((t.json && JSON.stringify(t.json)) || t.body || '').substring(0, 200)
        } catch (_) {}
        out.caminhos.push({
          caminho: 'GATEWAY ' + base,
          status: t.statusCode,
          existe: t.statusCode !== 404,
          funciona: t.statusCode === 200 || t.statusCode === 400 || t.statusCode === 422,
          detalhe: corpoT,
        })
      } catch (exT) {
        out.caminhos.push({
          caminho: 'GATEWAY ' + base,
          status: 'X',
          funciona: false,
          detalhe: String(exT).substring(0, 140),
        })
      }
    }
    if (!bases.length) {
      // sem URL configurada: testa api.openai.com direto
      try {
        var t2 = $http.send({
          url: 'https://api.openai.com/v1/audio/transcriptions',
          method: 'POST',
          headers: { Authorization: 'Bearer ' + iaKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'whisper-1' }),
          timeout: 20,
        })
        out.caminhos.push({
          caminho: 'OPENAI direto',
          status: t2.statusCode,
          existe: t2.statusCode !== 404,
          funciona: t2.statusCode === 400 || t2.statusCode === 422,
          detalhe: String((t2.json && JSON.stringify(t2.json)) || '').substring(0, 200),
        })
      } catch (exT2) {
        out.caminhos.push({
          caminho: 'OPENAI direto',
          status: 'X',
          funciona: false,
          detalhe: String(exT2).substring(0, 140),
        })
      }
    }
  } else {
    out.caminhos.push({
      caminho: 'GATEWAY',
      funciona: false,
      detalhe: 'sem chave de IA no ambiente',
    })
  }

  // ---------------------------------------------- veredito
  var algum = false
  for (var n = 0; n < out.caminhos.length; n++) {
    if (out.caminhos[n].funciona === true) algum = true
  }
  if (algum) {
    out.veredito = 'HA CAMINHO DE TRANSCRICAO FUNCIONANDO'
  } else if (presentes.length) {
    out.veredito = 'chaves existem mas nenhuma transcricao respondeu'
  } else {
    out.veredito = 'NENHUM caminho de transcricao disponivel no pod'
  }

  return e.json(200, out)
})
