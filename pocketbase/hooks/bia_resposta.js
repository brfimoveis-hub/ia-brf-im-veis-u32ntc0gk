// SONDA — quantos clientes RESPONDEM vs so recebem disparo
// GET /backend/v1/bia/resposta
routerAdd('GET', '/backend/v1/bia/resposta', (e) => {
  var out = { amostra_clientes: 0, respondem: [], taxa: {}, por_estagio: {} }

  // pega clientes com cadencia
  var clientes = []
  try {
    clientes = $app.findRecordsByFilter('customers', '', '-updated', 400, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 120) })
  }
  out.amostra_clientes = clientes.length

  var comInbound = 0,
    soOutbound = 0,
    semMensagem = 0
  var est = {}

  for (var i = 0; i < clientes.length; i++) {
    var c = clientes[i]
    var st = c.getString('status') || '(vazio)'
    if (!est[st]) est[st] = { total: 0, responderam: 0 }
    est[st].total++

    var inbound = 0,
      outbound = 0
    try {
      var ms = $app.findRecordsByFilter(
        'conversations',
        'customer_id = {:cid}',
        '-created',
        30,
        0,
        { cid: c.id },
      )
      for (var j = 0; j < ms.length; j++) {
        var s = ms[j].getString('sender')
        if (s === 'customer' || s === 'user' || s === 'lead') inbound++
        else if (s === 'ai') outbound++
      }
    } catch (_) {}

    if (inbound > 0) {
      comInbound++
      est[st].responderam++
    } else if (outbound > 0) soOutbound++
    else semMensagem++

    // guarda exemplo de quem respondeu
    if (inbound > 1 && out.respondem.length < 12) {
      var lin = []
      try {
        var ms2 = $app.findRecordsByFilter(
          'conversations',
          'customer_id = {:cid}',
          '-created',
          25,
          0,
          { cid: c.id },
        )
        for (var k = ms2.length - 1; k >= 0; k--) {
          lin.push(
            (ms2[k].getString('sender') === 'ai' ? 'BIA' : 'CLI') +
              ': ' +
              String(ms2[k].getString('content') || '').substring(0, 220),
          )
        }
      } catch (_) {}
      out.respondem.push({
        id: c.id,
        nome: c.getString('name'),
        status: st,
        inbound: inbound,
        outbound: outbound,
        dialogo: lin,
      })
    }
  }

  out.taxa = {
    total: clientes.length,
    responderam_alguma_vez: comInbound,
    so_receberam_disparo: soOutbound,
    sem_mensagem: semMensagem,
    pct_que_responde:
      clientes.length > 0 ? Math.round((comInbound / clientes.length) * 1000) / 10 : 0,
  }
  out.por_estagio = est

  return e.json(200, out)
})
