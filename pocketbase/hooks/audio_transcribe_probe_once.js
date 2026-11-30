// ============================================================================
// PROBE 1x — transcrição de áudio WhatsApp (correção v0.0.1502)
// ----------------------------------------------------------------------------
// Roda UMA vez no primeiro tick */5 após o deploy e se auto-remove.
// Reproduz o pipeline corrigido com o mediaId REAL do último áudio que falhou:
//   1. GET da Graph pedindo '?fields=url,mime_type,file_size' -> prova se a url vem;
//   2. download do binário com Bearer                         -> status e tamanho;
//   3. POST no gateway /v1/audio/transcriptions               -> prova a transcrição.
// Cada passo é logado no stream hooks ([TRANSCRIBE_PROBE]) e em system_logs
// (type='audio_transcribe_probe'). Não envia nada, não grava em conversas.
//
// POR QUE HOOK E NÃO MIGRATION: cron registrado dentro de migrate() morre no
// restart do deploy (comprovado 30/11 — o wa_quality_diag_once, que é hook,
// disparou; o da migration não). Padrão copiado de whatsapp_quality_diag_once.js.
// ============================================================================

cronAdd('audio_transcribe_probe_once', '*/5 * * * *', function () {
  try {
    cronRemove('audio_transcribe_probe_once')
  } catch (_) {}

  try {
    var app = $app
    console.log('[TRANSCRIBE_PROBE] iniciado (prova 1x do pipeline de áudio)')

    // mediaId real do último áudio que falhou
    var mediaId = ''
    var phone = ''
    try {
      var failLogs = app.findRecordsByFilter(
        'system_logs',
        "type = 'audio_transcription_failed'",
        '-created',
        1,
        0,
      )
      if (failLogs && failLogs.length > 0) {
        var pl = failLogs[0].get('payload')
        if (pl) {
          if (typeof pl === 'string') pl = JSON.parse(pl)
          mediaId = String((pl && pl.media_id) || '')
          phone = String((pl && pl.phone) || '')
        }
      }
    } catch (lgErr) {
      console.log('[TRANSCRIBE_PROBE] erro lendo log de falha: ' + String(lgErr))
    }
    if (!mediaId) {
      console.log('[TRANSCRIBE_PROBE] sem media_id de falha no banco — nada a provar (no-op)')
      return
    }

    // credenciais (mesmo padrão do whatsapp_quality_diag_once)
    var token = ''
    var proofSecret = ''
    try {
      var users = app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != ''",
        '-updated',
        1,
        0,
      )
      if (users && users.length > 0) {
        token = users[0].getString('meta_whatsapp_access_token') || ''
        proofSecret = (users[0].getString('meta_app_secret') || '').trim()
        if (!proofSecret)
          proofSecret = (users[0].getString('meta_instagram_app_secret') || '').trim()
      }
    } catch (dbErr) {
      console.log('[TRANSCRIBE_PROBE] erro lendo users: ' + String(dbErr))
    }
    if (!token) {
      console.error('[TRANSCRIBE_PROBE] token WhatsApp ausente — no-op')
      return
    }
    var proof = ''
    try {
      if (proofSecret && token)
        proof = '&appsecret_proof=' + $security.hs256(String(token), String(proofSecret))
    } catch (_) {}

    // PASSO 1 — Graph GET com fields explícitos (o que a correção faz)
    var metaRes = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size' + proof,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 15,
    })
    var metaJson = metaRes && metaRes.json ? metaRes.json : {}
    var mediaUrl = String(metaJson.url || '')
    var mimeType = String(metaJson.mime_type || 'audio/ogg')
    console.log(
      '[TRANSCRIBE_PROBE] PASSO1 GET mídia status=' +
        (metaRes ? metaRes.statusCode : 'none') +
        ' body=' +
        String(JSON.stringify(metaJson)).substring(0, 400),
    )

    if (!mediaUrl) {
      console.error('[TRANSCRIBE_PROBE] FALHOU: url não veio da Meta')
      return
    }

    // PASSO 2 — download do binário
    var binRes = $http.send({
      url: mediaUrl,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 25,
    })
    var binOk = binRes && binRes.statusCode === 200 && binRes.body && binRes.body.length > 0
    console.log(
      '[TRANSCRIBE_PROBE] PASSO2 download status=' +
        (binRes ? binRes.statusCode : 'none') +
        ' bytes=' +
        (binRes && binRes.body ? binRes.body.length : 0),
    )
    if (!binOk) {
      console.error('[TRANSCRIBE_PROBE] FALHOU: download do binário')
      return
    }

    // PASSO 3 — multipart para o gateway de transcrição
    var key = String(
      $os.getenv('OPENAI_API_KEY') ||
        $os.getenv('SKIP_AI_BROKER_API_KEY') ||
        $os.getenv('SKIP_AI_CHAT_API_KEY') ||
        $os.getenv('SKIP_AI_GATEWAY_API_KEY') ||
        '',
    )
    if (!key) {
      try {
        if (typeof $secrets !== 'undefined' && $secrets.has && $secrets.has('OPENAI_API_KEY'))
          key = $secrets.get('OPENAI_API_KEY') || ''
      } catch (_) {}
    }
    if (!key) {
      console.error('[TRANSCRIBE_PROBE] FALHOU: sem chave de transcrição')
      return
    }
    var ext =
      mimeType.indexOf('ogg') !== -1 ? 'ogg' : mimeType.indexOf('mpeg') !== -1 ? 'mp3' : 'bin'
    var boundary = '----ProbeWhisper' + $security.randomString(16)
    var head =
      '--' +
      boundary +
      '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-1\r\n' +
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
      mimeType +
      '\r\n\r\n'
    var foot = '\r\n--' + boundary + '--\r\n'
    var headBytes = new Uint8Array(head.length)
    for (var h = 0; h < head.length; h++) headBytes[h] = head.charCodeAt(h)
    var footBytes = new Uint8Array(foot.length)
    for (var f = 0; f < foot.length; f++) footBytes[f] = foot.charCodeAt(f)
    var payload = new Uint8Array(headBytes.length + binRes.body.length + footBytes.length)
    payload.set(headBytes, 0)
    payload.set(binRes.body, headBytes.length)
    payload.set(footBytes, headBytes.length + binRes.body.length)

    var base = String(
      $os.getenv('SKIP_AI_BROKER_URL') ||
        $os.getenv('SKIP_AI_CHAT_URL') ||
        $os.getenv('SKIP_AI_GATEWAY_URL') ||
        'https://api.openai.com',
    ).replace(/\/+$/, '')
    if (base.indexOf('://') === -1) base = 'http://' + base
    base = base.replace(/\/v1$/, '')

    var whisperRes = $http.send({
      url: base + '/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'multipart/form-data; boundary=' + boundary,
      },
      body: payload.buffer,
      timeout: 60,
    })
    var transcript =
      whisperRes && whisperRes.json && whisperRes.json.text
        ? String(whisperRes.json.text).trim()
        : ''
    console.log(
      '[TRANSCRIBE_PROBE] PASSO3 whisper status=' +
        (whisperRes ? whisperRes.statusCode : 'none') +
        ' texto="' +
        transcript.substring(0, 300) +
        '"' +
        (transcript
          ? ''
          : ' body=' +
            String(
              (whisperRes &&
                (whisperRes.json ? JSON.stringify(whisperRes.json) : whisperRes.body)) ||
                '',
            ).substring(0, 300)),
    )

    // log durável em system_logs para prova no painel
    try {
      var logsCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'audio_transcribe_probe')
      lg.set(
        'message',
        transcript
          ? 'PROVA: transcrição OK com ?fields=url (mediaId=' + mediaId + ')'
          : 'PROVA: transcrição falhou (ver stream hooks para o passo exato)',
      )
      lg.set(
        'details',
        JSON.stringify({
          media_id: mediaId,
          phone: phone,
          passo1_status: metaRes ? metaRes.statusCode : 0,
          passo1_body: String(JSON.stringify(metaJson)).substring(0, 400),
          passo2_status: binRes ? binRes.statusCode : 0,
          passo2_bytes: binRes && binRes.body ? binRes.body.length : 0,
          passo3_status: whisperRes ? whisperRes.statusCode : 0,
          transcricao: transcript.substring(0, 300),
        }),
      )
      app.saveNoValidate(lg)
    } catch (_) {}
  } catch (allErr) {
    console.error('[TRANSCRIBE_PROBE] erro inesperado: ' + String(allErr))
  }
})
