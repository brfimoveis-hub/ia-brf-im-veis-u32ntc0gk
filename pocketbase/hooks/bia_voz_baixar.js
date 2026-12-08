// BAIXA O ÁUDIO REAL QUE A BIA ENVIOU — para eu ouvir o que o cliente ouviu
//
// GET /backend/v1/bia/voz/baixar?k=brf-analista-2026&media=<media_id>
// GET /backend/v1/bia/voz/baixar?k=brf-analista-2026   (usa o último enviado)
//
// Devolve o arquivo OGG como binário (e.blob). Não envia nada a ninguém.
//
// POR QUE (08/12/2026): o Mauro disse "bia respondeu mas não consigo escutar o
// vídeo". Eu provava o texto que ia ao TTS, nunca o BINÁRIO que a Meta entregou.
// Sem baixar o arquivo real não há como saber se o problema é o formato, a
// duração, o codec ou o próprio aparelho dele.
routerAdd('GET', '/backend/v1/bia/voz/baixar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var mediaId = String(q.get('media') || '').trim()

    // sem media_id: pega o último voice_reply_sent do log
    var detalheLog = ''
    if (!mediaId) {
      try {
        var regs = $app.findRecordsByFilter(
          'system_logs',
          "type = 'voice_reply_sent'",
          '-created',
          1,
          0,
        )
        if (regs && regs.length) {
          detalheLog = String(regs[0].getString('details') || '')
          var m = detalheLog.match(/media=(\d+)/)
          if (m) mediaId = m[1]
        }
      } catch (_) {}
    }

    if (!mediaId) {
      return e.json(404, { ok: false, erro: 'media id nao encontrado', log: detalheLog })
    }

    // credenciais
    var waToken = ''
    var appSecret = ''
    try {
      var usr = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (usr && usr.length) {
        waToken = String(usr[0].getString('meta_whatsapp_access_token') || '')
        appSecret = String(
          usr[0].getString('meta_app_secret') ||
            usr[0].getString('meta_instagram_app_secret') ||
            '',
        )
      }
    } catch (_) {}
    if (!waToken) return e.json(500, { ok: false, erro: 'sem token do WhatsApp' })

    var proof = ''
    try {
      if (appSecret) proof = '&appsecret_proof=' + $security.hs256(String(waToken), appSecret)
    } catch (_) {}

    // 1) metadados da mídia (url + mimetype + tamanho)
    var info = null
    try {
      info = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + mediaId + '?access_token=' + waToken + proof,
        method: 'GET',
        timeout: 30,
      })
    } catch (err) {
      return e.json(502, { ok: false, etapa: 'metadados', erro: String(err).substring(0, 200) })
    }

    if (!info || info.statusCode !== 200 || !info.json || !info.json.url) {
      return e.json(502, {
        ok: false,
        etapa: 'metadados',
        status: info ? info.statusCode : 0,
        resposta: JSON.stringify(info && info.json ? info.json : {}).substring(0, 300),
      })
    }

    var url = String(info.json.url)
    var mime = String(info.json.mime_type || '')
    var tamanho = info.json.file_size || 0

    // 2) baixar o arquivo (a url da Meta EXIGE o Bearer)
    var arq = null
    try {
      arq = $http.send({
        url: url,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + waToken },
        timeout: 60,
      })
    } catch (err2) {
      return e.json(502, { ok: false, etapa: 'download', erro: String(err2).substring(0, 200) })
    }

    if (!arq || arq.statusCode !== 200) {
      return e.json(502, {
        ok: false,
        etapa: 'download',
        status: arq ? arq.statusCode : 0,
      })
    }

    var corpo = arq.body
    var bytes = null
    try {
      if (corpo && corpo.length) bytes = new Uint8Array(corpo)
    } catch (_) {}

    if (!bytes || !bytes.length) {
      return e.json(502, {
        ok: false,
        etapa: 'corpo',
        tipo: typeof corpo,
        mime: mime,
        tamanho: tamanho,
      })
    }

    var ct = mime || 'audio/ogg'
    if (ct.indexOf('audio/') !== 0) ct = 'audio/ogg'

    return e.blob(200, ct, bytes)
  } catch (fatal) {
    return e.json(500, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

// ============================================================================
// DIAGNÓSTICO DO ÚLTIMO ÁUDIO ENVIADO — só metadados, sem baixar o arquivo
//
// GET /backend/v1/bia/voz/diagnostico?k=brf-analista-2026
//
// Diz: media id, mimetype, tamanho em bytes, quanto durou o texto e o que a
// Meta respondeu. Serve para saber se o áudio foi CURTO DEMAIS (o WhatsApp
// recusa / não toca), se o formato está certo e se o envio foi aceito.
routerAdd('GET', '/backend/v1/bia/voz/diagnostico', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = { ok: true, enviados: [], problema: '' }

    var regs = []
    try {
      regs = $app.findRecordsByFilter('system_logs', "type = 'voice_reply_sent'", '-created', 5, 0)
    } catch (_) {}

    var waToken = ''
    var appSecret = ''
    try {
      var usr = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (usr && usr.length) {
        waToken = String(usr[0].getString('meta_whatsapp_access_token') || '')
        appSecret = String(
          usr[0].getString('meta_app_secret') ||
            usr[0].getString('meta_instagram_app_secret') ||
            '',
        )
      }
    } catch (_) {}

    var proof = ''
    try {
      if (appSecret) proof = '&appsecret_proof=' + $security.hs256(String(waToken), appSecret)
    } catch (_) {}

    for (var i = 0; i < (regs ? regs.length : 0); i++) {
      var det = String(regs[i].getString('details') || '')
      var mid = ''
      var mm = det.match(/media=(\d+)/)
      if (mm) mid = mm[1]
      var item = {
        quando: String(regs[i].getString('created') || '').substring(0, 19),
        media_id: mid,
        detalhes: det.substring(0, 200),
      }

      if (mid && waToken) {
        try {
          var info = $http.send({
            url: 'https://graph.facebook.com/v21.0/' + mid + '?access_token=' + waToken + proof,
            method: 'GET',
            timeout: 25,
          })
          if (info && info.json) {
            item.mime_type = info.json.mime_type || ''
            item.bytes = info.json.file_size || 0
            item.status_meta = info.statusCode
            if (item.mime_type && item.mime_type.indexOf('audio/') !== 0) {
              out.problema = 'mimetype nao e audio: ' + item.mime_type
            }
          } else {
            item.status_meta = info ? info.statusCode : 0
          }
        } catch (err) {
          item.erro_meta = String(err).substring(0, 120)
        }
      }
      out.enviados.push(item)
    }

    // duração estimada pelo que foi falado
    out.dica =
      'Nota de voz com menos de ~1 segundo o WhatsApp nao toca. Se mime_type vier ' +
      'diferente de audio/ogg (opus), o formato esta errado.'

    return e.json(200, out)
  } catch (fatal) {
    return e.json(500, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
