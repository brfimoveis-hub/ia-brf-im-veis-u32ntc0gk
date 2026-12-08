// O QUE A VOZ FEZ — lê os logs de voz com o DESTINO de cada envio
//
// GET /backend/v1/bia/voz/logs?k=brf-analista-2026&limite=30
//
// Existe porque `system_logs` não é legível por /api (retorna 0 items) e sem
// isso eu não consigo provar PARA QUEM um áudio foi enviado. Em 07/12/2026 a
// prova do gancho devolveu `sent=2` com telefone falso e eu precisei conferir
// se algo tinha saído para cliente real — não deu para responder sem esta rota.
//
// Devolve, para cada evento: quando, tipo, mensagem e os detalhes (to=, media=,
// chars=, status=). Nunca envia nada.
routerAdd('GET', '/backend/v1/bia/voz/logs', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var limite = parseInt(String(q.get('limite') || '40'), 10)
    if (isNaN(limite) || limite < 1) limite = 40
    if (limite > 200) limite = 200

    var tipos = [
      'voice_reply_sent',
      'voice_reply_failed',
      'voice_reply_fatal',
      'voice_reply_skipped',
    ]
    var out = { ok: true, eventos: [], por_tipo: {} }

    for (var t = 0; t < tipos.length; t++) {
      var regs = []
      try {
        regs = $app.findRecordsByFilter(
          'system_logs',
          "type = '" + tipos[t] + "'",
          '-created',
          limite,
          0,
        )
      } catch (_) {
        regs = []
      }
      out.por_tipo[tipos[t]] = regs ? regs.length : 0
      for (var i = 0; i < (regs ? regs.length : 0); i++) {
        var r = regs[i]
        var det = String(r.getString('details') || '')
        var destino = ''
        var m = det.match(/to=(\d+)/)
        if (m) destino = m[1]
        out.eventos.push({
          quando: String(r.getString('created') || '').substring(0, 19),
          tipo: tipos[t],
          mensagem: String(r.getString('message') || '').substring(0, 140),
          destino: destino,
          detalhes: det.substring(0, 300),
        })
      }
    }

    out.eventos.sort(function (a, b) {
      if (a.quando < b.quando) return 1
      if (a.quando > b.quando) return -1
      return 0
    })
    out.total = out.eventos.length

    // destinos que receberam nota de voz de verdade
    var destinos = {}
    for (var j = 0; j < out.eventos.length; j++) {
      var ev = out.eventos[j]
      if (ev.tipo === 'voice_reply_sent' && ev.destino) {
        destinos[ev.destino] = (destinos[ev.destino] || 0) + 1
      }
    }
    out.destinos_com_audio = destinos

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
