// ============================================================================
// TESTE REAL — o Groq transcreve um áudio do WhatsApp da BRF?
//
// GET /backend/v1/bia/transcricao/testar-groq?k=brf-analista-2026
//
// Pega o último áudio REAL que falhou (media_id no system_logs), baixa da Meta
// e transcreve no Groq. Prova de ponta a ponta, com o áudio do próprio cliente.
// Não envia nada a ninguém.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/transcricao/testar-groq', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, passos: [] }

  // chave do Groq
  var groqKey = ''
  try {
    groqKey = String($secrets.get('GROQ_API_KEY') || '')
  } catch (_) {}
  if (!groqKey) {
    try {
      groqKey = String($os.getenv('GROQ_API_KEY') || '')
    } catch (_) {}
  }
  out.tem_chave_groq = !!groqKey
  out.chave_prefixo = groqKey ? groqKey.substring(0, 7) + '...' : ''
  if (!groqKey) {
    out.ok = false
    out.erro = 'GROQ_API_KEY nao chegou no pod'
    return e.json(200, out)
  }

  // credenciais Meta
  var token = ''
  var secret = ''
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) {
      token = us[0].getString('meta_whatsapp_access_token') || ''
      secret = (us[0].getString('meta_app_secret') || '').trim()
    }
  } catch (_) {}
  if (!token) {
    out.ok = false
    out.erro = 'token Meta ausente'
    return e.json(200, out)
  }
  var proof = ''
  try {
    if (secret) proof = '&appsecret_proof=' + $security.hs256(String(token), secret)
  } catch (_) {}

  // acha o último media_id real que falhou
  var mediaId = ''
  try {
    var logs = $app.findRecordsByFilter(
      'system_logs',
      "type = 'audio_transcription_failed'",
      '-created',
      1,
      0,
    )
    if (logs.length) {
      var pl = logs[0].get('payload')
      if (typeof pl === 'string') {
        try {
          pl = JSON.parse(pl)
        } catch (_) {}
      }
      if (pl && pl.media_id) mediaId = String(pl.media_id)
    }
  } catch (_) {}

  // se não achou em payload, tenta em details
  if (!mediaId) {
    try {
      var logs2 = $app.findRecordsByFilter('system_logs', "type ~ 'audio'", '-created', 20, 0)
      for (var i = 0; i < logs2.length; i++) {
        var dd = logs2[i].get('details')
        if (typeof dd === 'string') {
          try {
            dd = JSON.parse(dd)
          } catch (_) {}
        }
        if (dd && dd.media_id) {
          mediaId = String(dd.media_id)
          break
        }
      }
    } catch (_) {}
  }

  out.media_id_encontrado = mediaId ? mediaId.substring(0, 18) + '...' : '(nenhum)'
  if (!mediaId) {
    out.ok = false
    out.erro = 'nenhum audio recente com media_id nos logs para testar'
    out.dica = 'Posso testar com um audio sintetico se preferir'
    return e.json(200, out)
  }

  // 1) pega a URL do áudio na Meta
  var mediaUrl = ''
  var mime = 'audio/ogg'
  try {
    var mr = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size' + proof,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 20,
    })
    out.passos.push({
      passo: '1. Meta devolve a URL',
      status: mr.statusCode,
      ok: mr.statusCode === 200,
      mime: mr.json ? String(mr.json.mime_type || '') : '',
      bytes: mr.json ? mr.json.file_size : 0,
    })
    if (mr.json) {
      mediaUrl = String(mr.json.url || '')
      mime = String(mr.json.mime_type || 'audio/ogg')
    }
  } catch (ex1) {
    out.passos.push({
      passo: '1. Meta devolve a URL',
      ok: false,
      erro: String(ex1).substring(0, 130),
    })
  }
  if (!mediaUrl) {
    out.ok = false
    out.erro = 'Meta nao devolveu a URL do audio'
    return e.json(200, out)
  }

  // 2) baixa o binário
  var bin = null
  try {
    var br = $http.send({
      url: mediaUrl,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 30,
    })
    var nbytes = br && br.body ? br.body.length : 0
    out.passos.push({
      passo: '2. download do audio',
      status: br.statusCode,
      ok: br.statusCode === 200,
      bytes: nbytes,
    })
    if (br.statusCode === 200 && nbytes > 0) bin = br.body
  } catch (ex2) {
    out.passos.push({
      passo: '2. download do audio',
      ok: false,
      erro: String(ex2).substring(0, 130),
    })
  }
  if (!bin) {
    out.ok = false
    out.erro = 'nao consegui baixar o audio'
    return e.json(200, out)
  }

  // 3) monta o multipart e manda pro Groq
  var boundary = '----BiaTest' + $security.randomString(16)
  var ext = mime.indexOf('ogg') !== -1 ? 'ogg' : mime.indexOf('mpeg') !== -1 ? 'mp3' : 'bin'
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
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.' +
    ext +
    '"\r\nContent-Type: ' +
    mime +
    '\r\n\r\n'
  var foot = '\r\n--' + boundary + '--\r\n'

  var hb = new Uint8Array(head.length)
  for (var h = 0; h < head.length; h++) hb[h] = head.charCodeAt(h)
  var fb = new Uint8Array(foot.length)
  for (var f = 0; f < foot.length; f++) fb[f] = foot.charCodeAt(f)
  var payload = new Uint8Array(hb.length + bin.length + fb.length)
  payload.set(hb, 0)
  payload.set(bin, hb.length)
  payload.set(fb, hb.length + bin.length)

  var groqRes = null
  try {
    groqRes = $http.send({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + groqKey,
        'Content-Type': 'multipart/form-data; boundary=' + boundary,
      },
      body: payload.buffer,
      timeout: 60,
    })
    var texto = ''
    try {
      if (groqRes.json && groqRes.json.text) texto = String(groqRes.json.text).trim()
    } catch (_) {}
    out.passos.push({
      passo: '3. Groq transcreve',
      status: groqRes.statusCode,
      ok: groqRes.statusCode === 200,
      transcricao: texto,
      bytes_enviados: payload.length,
    })
    if (groqRes.statusCode !== 200) {
      var corpo = ''
      try {
        corpo = String(
          (groqRes.json && JSON.stringify(groqRes.json)) || groqRes.body || '',
        ).substring(0, 300)
      } catch (_) {}
      out.erro_groq = corpo
      out.ok = false
    } else if (!texto) {
      out.ok = false
      out.erro = 'Groq respondeu 200 mas sem texto'
    } else {
      out.transcricao = texto
      out.sucesso = true
    }
  } catch (ex3) {
    out.ok = false
    out.erro = 'falha de rede no Groq: ' + String(ex3).substring(0, 130)
    out.passos.push({ passo: '3. Groq transcreve', ok: false })
  }

  return e.json(200, out)
})
