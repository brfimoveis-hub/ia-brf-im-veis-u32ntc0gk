// ERROS DE RESPOSTA POR DIA: a Bia falhou em responder? quando?
//
// GET /backend/v1/bia/erros?k=brf-analista-2026
//
// POR QUE (08/12/2026): o Mauro disse "a Bia parou de responder". Medir a
// mensagem NAO respondida é o oposto de medir a enviada: aqui listo
// `whatsapp_ai_reply_error` (a exceção que mata a resposta antes do envio)
// com data, mensagem e destino, agrupado por dia. Se houver erro de hoje,
// é a prova. Só LÊ.
routerAdd('GET', '/backend/v1/bia/erros', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var tipos = [
      'whatsapp_ai_reply_error',
      'whatsapp_send_failed',
      'voice_reply_fatal',
      'voice_reply_failed',
      'ai_reply_fatal',
      'bia_reply_error',
    ]

    var out = { ok: true, por_tipo: {}, por_dia: {}, detalhe: [], ultimo: null }

    for (var t = 0; t < tipos.length; t++) {
      var tipo = tipos[t]
      var recs = []
      try {
        recs = $app.findRecordsByFilter('system_logs', 'type = {:t}', '-created', 300, 0, {
          t: tipo,
        })
      } catch (errF) {
        out.por_tipo[tipo] = 'erro leitura'
        continue
      }
      out.por_tipo[tipo] = recs.length
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i]
        var quando = String(r.getString('created') || '')
        var dia = quando.substring(0, 10)
        var msg = String(r.getString('message') || '').substring(0, 200)
        var det = String(r.getString('details') || '').substring(0, 260)
        var chave = dia + ' ' + tipo
        out.por_dia[chave] = (out.por_dia[chave] || 0) + 1
        if (out.detalhe.length < 40) {
          out.detalhe.push({ quando: quando, tipo: tipo, msg: msg, det: det })
        }
        if (!out.ultimo) out.ultimo = { quando: quando, tipo: tipo, msg: msg, det: det }
      }
    }

    // ordena por data
    out.detalhe.sort(function (a, b) {
      return String(b.quando).localeCompare(String(a.quando))
    })

    out.leitura = out.ultimo
      ? 'Erro mais recente: ' + out.ultimo.quando + ' (' + out.ultimo.tipo + ')'
      : 'Nenhum erro registrado'

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
