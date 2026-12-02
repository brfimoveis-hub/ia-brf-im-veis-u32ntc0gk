// ============================================================================
// DIAGNÓSTICO — o que aconteceu com o áudio de hoje 11:34?
//
// GET /backend/v1/bia/audio/diag?k=brf-analista-2026
//
// Lista os eventos de áudio das últimas horas, do mais recente para o mais
// antigo, com o motivo exato da falha. Não envia nada.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/audio/diag', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { ok: true, eventos: [], groq_configurado: false, resumo: {} }

  // a chave chegou?
  var gk = ''
  try {
    gk = String($secrets.get('GROQ_API_KEY') || '')
  } catch (_) {}
  if (!gk) {
    try {
      gk = String($os.getenv('GROQ_API_KEY') || '')
    } catch (_) {}
  }
  out.groq_configurado = !!gk

  // eventos de áudio, mais recentes primeiro
  var tipos = [
    'audio_transcription_failed',
    'audio_transcribed',
    'audio_transcribe_probe',
    'wa_msg_seen',
  ]

  for (var t = 0; t < tipos.length; t++) {
    try {
      var regs = $app.findRecordsByFilter(
        'system_logs',
        "type = '" + tipos[t] + "'",
        '-created',
        12,
        0,
      )
      for (var i = 0; i < regs.length; i++) {
        var item = {
          tipo: tipos[t],
          quando: String(regs[i].getString('created') || '').substring(0, 19),
          mensagem: String(regs[i].getString('message') || '').substring(0, 200),
        }
        var det = regs[i].get('details')
        if (typeof det === 'string') {
          try {
            det = JSON.parse(det)
          } catch (_) {}
        }
        if (det && typeof det === 'object') {
          item.detalhes = {
            motivo: det.motivo || det.error || det.stt_motivo || '',
            google: det.google_status || det.stt_status || '',
            whisper: det.whisper_status || '',
            groq: det.groq_status || '',
            transcricao: det.transcricao || det.text || '',
            media_id: det.media_id || '',
            phone: det.phone || '',
          }
        }
        out.eventos.push(item)
      }
    } catch (_) {}
  }

  // ordena por data desc
  out.eventos.sort(function (a, b) {
    if (a.quando < b.quando) return 1
    if (a.quando > b.quando) return -1
    return 0
  })

  // contagem por tipo
  var cont = {}
  for (var k = 0; k < out.eventos.length; k++) {
    var tp = out.eventos[k].tipo
    cont[tp] = (cont[tp] || 0) + 1
  }
  out.resumo = cont
  out.total_mostrado = out.eventos.length

  // --- teste ao vivo do Groq agora (prova que a chave e o endpoint respondem)
  if (gk) {
    try {
      var t2 = $http.send({
        url: 'https://api.groq.com/openai/v1/models',
        method: 'GET',
        headers: { Authorization: 'Bearer ' + gk },
        timeout: 20,
      })
      out.groq_alcanca_agora = t2.statusCode === 200
      out.groq_status_agora = t2.statusCode
    } catch (ex2) {
      out.groq_alcanca_agora = false
      out.groq_erro_agora = String(ex2).substring(0, 140)
    }
  }

  return e.json(200, out)
})
