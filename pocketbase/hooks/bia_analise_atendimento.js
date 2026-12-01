// SONDA — extrai conversas reais recentes para analisar o atendimento
// GET /backend/v1/bia-analise-atendimento?limite=40
routerAdd('GET', '/backend/v1/bia-analise-atendimento', (e) => {
  var limite = parseInt(e.request.url.query().get('limite') || '40', 10)
  var out = { marca: 'ANALISE_ATENDIMENTO', conversas: [], total: 0 }

  try {
    // Pega as mensagens mais recentes do sistema
    var msgs = $app.findRecordsByFilter('conversations', '', '-created', limite, 0)
    out.total = msgs.length

    // Agrupa por cliente
    var porCliente = {}
    var ordem = []
    for (var i = 0; i < msgs.length; i++) {
      var cid = msgs[i].getString('customer_id')
      if (!porCliente[cid]) {
        porCliente[cid] = []
        ordem.push(cid)
      }
      porCliente[cid].push(msgs[i])
    }

    for (var k = 0; k < ordem.length && k < 6; k++) {
      var cid2 = ordem[k]
      var lista = porCliente[cid2]
      var conversa = { cliente_id: cid2, nome: '', cidade: '', mensagens: [] }
      try {
        var cli = $app.findRecordById('customers', cid2)
        conversa.nome = cli.getString('name')
        conversa.cidade = cli.getString('city')
        conversa.status = cli.getString('status')
        conversa.origem = cli.getString('source')
      } catch (_) {}

      // ordem cronológica
      for (var j = lista.length - 1; j >= 0; j--) {
        var m = lista[j]
        conversa.mensagens.push({
          criado: m.getString('created').substring(11, 16),
          de: m.getString('sender'),
          texto: String(m.getString('content')).substring(0, 400),
        })
      }
      out.conversas.push(conversa)
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 200)
  }

  return e.json(200, out)
})
