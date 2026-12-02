// ============================================================================
// SONDA 3 — o pod alcança serviços externos de transcrição?
//
// GET /backend/v1/bia/transcricao/sonda3?k=brf-analista-2026
//
// Se alcançar, há plano B imediato: usar uma chave de fora (Groq, Deepgram,
// OpenAI) que tenha transcrição, sem depender do Google Cloud do Mauro.
// Também tenta descobrir a QUAL projeto Google a chave atual pertence, para
// dar o link exato de ativação.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/transcricao/sonda3', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, alcanca: [], projeto_google: '', testes: [] }

  // ---------------------------------------- 1. alcance a serviços externos
  var alvos = [
    { nome: 'api.openai.com', url: 'https://api.openai.com/v1/models' },
    { nome: 'api.groq.com', url: 'https://api.groq.com/openai/v1/models' },
    { nome: 'api.deepgram.com', url: 'https://api.deepgram.com/v1/projects' },
    { nome: 'api.elevenlabs.io', url: 'https://api.elevenlabs.io/v1/models' },
    {
      nome: 'generativelanguage.googleapis.com',
      url: 'https://generativelanguage.googleapis.com/v1beta/models',
    },
  ]

  for (var i = 0; i < alvos.length; i++) {
    try {
      var r = $http.send({
        url: alvos[i].url,
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        timeout: 15,
      })
      // 401/403 = alcançou (só não tem chave). 404/0 = não alcançou.
      var alcancou = r.statusCode === 401 || r.statusCode === 403 || r.statusCode === 200
      out.alcanca.push({
        servico: alvos[i].nome,
        status: r.statusCode,
        alcanca: alcancou,
        leitura: alcancou
          ? r.statusCode === 200
            ? 'responde sem chave'
            : 'alcanca (precisa de chave)'
          : 'nao alcanca',
      })
    } catch (ex) {
      out.alcanca.push({
        servico: alvos[i].nome,
        status: 'X',
        alcanca: false,
        leitura: String(ex).substring(0, 110),
      })
    }
  }

  // ---------------------------------------- 2. de que projeto é a chave Google
  // A chave do TTS responde 200. O STT com a MESMA chave dá 403.
  // Pedir um serviço que informe o projeto: a própria resposta de erro do STT
  // pode trazer; alternativa é a API de "serviceusage".
  var gk = ''
  try {
    gk = String($os.getenv('GOOGLE_STT_API_KEY') || $os.getenv('GOOGLE_TTS_API_KEY') || '')
  } catch (_) {}
  if (!gk) {
    try {
      gk = String($secrets.get('GOOGLE_STT_API_KEY') || $secrets.get('GOOGLE_TTS_API_KEY') || '')
    } catch (_) {}
  }

  if (gk) {
    // tenta listar serviços habilitados — se a chave permitir, revela o projeto
    try {
      var su = $http.send({
        url:
          'https://serviceusage.googleapis.com/v1/projects/-/services?key=' +
          encodeURIComponent(gk),
        method: 'GET',
        timeout: 20,
      })
      out.testes.push({
        teste: 'serviceusage (revela projeto)',
        status: su.statusCode,
        corpo: String((su.json && JSON.stringify(su.json)) || '').substring(0, 260),
      })
      try {
        if (su.json && su.json.services && su.json.services[0]) {
          var nomeSvc = String(su.json.services[0].name || '')
          // name = "projects/123456/services/speech.googleapis.com"
          var partes = nomeSvc.split('/')
          if (partes.length > 1) out.projeto_google = partes[1]
        }
      } catch (_) {}
    } catch (ex2) {
      out.testes.push({ teste: 'serviceusage', status: 'X', erro: String(ex2).substring(0, 120) })
    }

    // confirma: a API de fala está habilitada? (testa o "voices" do STT)
    try {
      var sttVoices = $http.send({
        url: 'https://speech.googleapis.com/v1/speech:recognize?key=' + encodeURIComponent(gk),
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: { encoding: 'LINEAR16', sampleRateHertz: 16000, languageCode: 'pt-BR' },
          audio: { content: '' },
        }),
        timeout: 20,
      })
      var razao = ''
      try {
        var dd = sttVoices.json && sttVoices.json.error && sttVoices.json.error.details
        if (dd && dd[0] && dd[0].reason) razao = String(dd[0].reason)
        if (dd && dd[0] && dd[0].metadata && dd[0].metadata.service)
          razao += ' @ ' + String(dd[0].metadata.service)
      } catch (_) {}
      out.testes.push({
        teste: 'STT com chave na URL (nao no header)',
        status: sttVoices.statusCode,
        razao: razao,
        corpo: String((sttVoices.json && JSON.stringify(sttVoices.json)) || '').substring(0, 240),
      })
    } catch (ex3) {
      out.testes.push({
        teste: 'STT chave na URL',
        status: 'X',
        erro: String(ex3).substring(0, 120),
      })
    }
  }

  // ---------------------------------------- 3. resumo para decisão
  var externosOk = []
  for (var k = 0; k < out.alcanca.length; k++) {
    if (out.alcanca[k].alcanca) externosOk.push(out.alcanca[k].servico)
  }
  out.pode_usar_externo = externosOk.length > 0
  out.servicos_alcancaveis = externosOk
  out.recomendacao = externosOk.length
    ? 'PLANO B VIAVEL: com uma chave de ' +
      externosOk[0] +
      ' a transcricao funciona sem o Google do Mauro'
    : 'pod so alcanca o broker interno — a solucao TEM de ser ativar o Google Speech-to-Text'

  return e.json(200, out)
})
