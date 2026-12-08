// PROVA DA ENTRADA: lista os últimos eventos gravados pelo webhook
//
// GET /backend/v1/bia/entrada/log?k=brf-analista-2026&limite=50
//
// POR QUE (08/12/2026): o Mauro disse "a Bia parou de responder". O motor
// responde (provado no simulador) e a Meta entrega (POSTs 200 no webhook).
// Falta a prova de QUANDO chegou a última mensagem real e de quem era.
// Esta rota lê system_logs e mostra os eventos de entrada em ordem.
// Só LÊ. Não envia nada, não altera nada.
routerAdd('GET', '/backend/v1/bia/entrada/log', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var limite = parseInt(String(q.get('limite') || '40'), 10)
    if (!limite || limite < 1) limite = 40
    if (limite > 200) limite = 200

    // tipos que marcam ENTRADA de mensagem
    var tipos = [
      'webhook_trace',
      'whatsapp_message_received',
      'ai_reply_trigger',
      'whatsapp_ai_send',
      'whatsapp_ai_reply_error',
      'whatsapp_send_failed',
      'conversation_save_failed',
      'customer_create_failed',
    ]

    var out = { ok: true, por_tipo: {}, eventos: [] }

    for (var t = 0; t < tipos.length; t++) {
      var tipo = tipos[t]
      var recs = []
      try {
        recs = $app.findRecordsByFilter('system_logs', 'type = {:t}', '-created', limite, 0, {
          t: tipo,
        })
      } catch (errF) {
        out.por_tipo[tipo] = 'erro: ' + String(errF).substring(0, 80)
        continue
      }
      out.por_tipo[tipo] = recs.length
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i]
        var det = ''
        try {
          det = String(r.getString('details') || '')
        } catch (_) {}
        out.eventos.push({
          tipo: tipo,
          quando: String(r.getString('created') || ''),
          msg: String(r.getString('message') || '').substring(0, 160),
          det: det.substring(0, 160),
        })
      }
    }

    // ordena do mais novo para o mais antigo
    out.eventos.sort(function (a, b) {
      return String(b.quando).localeCompare(String(a.quando))
    })
    out.total = out.eventos.length
    out.eventos = out.eventos.slice(0, limite)

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
