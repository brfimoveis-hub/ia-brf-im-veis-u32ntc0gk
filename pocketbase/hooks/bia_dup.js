// SONDA — investiga a duplicidade das 09:04
// GET /backend/v1/bia-dup
routerAdd('GET', '/backend/v1/bia-dup', (e) => {
  var out = { marca: 'DUP_INVESTIGACAO', mensagens: [], logs: [] }

  // 1) Conversas do Mauro nas ultimas 3 horas
  try {
    var clientes = $app.findRecordsByFilter(
      'customers',
      "phone ~ '9728050' || phone ~ '5548999728050'",
      '-created',
      5,
      0,
    )
    out.clientes_encontrados = clientes.length
    if (clientes.length > 0) {
      var cid = clientes[0].id
      out.cliente_id = cid
      out.cliente_nome = clientes[0].getString('name')

      var msgs = $app.findRecordsByFilter(
        'conversations',
        'customer_id = {:c}',
        '-created',
        25,
        0,
        { c: cid },
      )
      for (var i = 0; i < msgs.length; i++) {
        out.mensagens.push({
          criado: msgs[i].getString('created'),
          sender: msgs[i].getString('sender'),
          canal: msgs[i].getString('channel'),
          tamanho: String(msgs[i].getString('content')).length,
          inicio: String(msgs[i].getString('content')).substring(0, 110),
        })
      }
    }
  } catch (ex) {
    out.erro_clientes = String(ex).substring(0, 150)
  }

  // 2) Logs do sistema nas ultimas horas com send
  try {
    var lg = $app.findRecordsByFilter('system_logs', '', '-created', 60, 0)
    for (var j = 0; j < lg.length; j++) {
      var tp = lg[j].getString('type')
      if (
        tp.indexOf('send') !== -1 ||
        tp.indexOf('ai_') !== -1 ||
        tp.indexOf('regua') !== -1 ||
        tp.indexOf('ebook') !== -1 ||
        tp.indexOf('duplicate') !== -1
      ) {
        out.logs.push({
          criado: lg[j].getString('created'),
          tipo: tp,
          msg: String(lg[j].getString('message')).substring(0, 100),
          det: String(lg[j].getString('details')).substring(0, 160),
        })
      }
    }
  } catch (ex) {
    out.erro_logs = String(ex).substring(0, 150)
  }

  return e.json(200, out)
})
