// O QUE O MODELO RECEBE — mostra o contexto montado para a Bia responder
//
// GET /backend/v1/bia/contexto?k=brf-analista-2026&id=<customer_id>
//
// POR QUE (08/12/2026): o Mauro disse "ela ainda foge da conversa, é sinal que
// não lê a conversa anterior para concatenar as respostas". Para provar ou
// refutar isso eu preciso ver o que VAI no prompt — não adivinhar pelo texto
// da resposta. Esta rota lê a mesma conversa que o motor lê e mostra:
//   - quantas mensagens anteriores entram no contexto
//   - se a mensagem anterior do cliente está lá
//   - se a ficha/tabela do lançamento em foco entra
// Nunca envia nada.
routerAdd('GET', '/backend/v1/bia/contexto', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var cid = String(q.get('id') || '').trim()
    var limite = parseInt(String(q.get('limite') || '40'), 10)
    if (!cid) return e.json(400, { ok: false, erro: 'informe &id=' })

    var out = { ok: true, cliente: cid, dialogo: [], resumo: {} }

    // mesma leitura que o motor usa
    var msgs = []
    try {
      msgs = $app.findRecordsByFilter(
        'conversations',
        "customer_id = '" + cid + "'",
        '-created',
        limite,
        0,
      )
    } catch (err) {
      return e.json(200, { ok: false, erro: 'leitura: ' + String(err).substring(0, 150) })
    }

    out.total_na_colecao = msgs ? msgs.length : 0

    // a ordem em que o motor monta (mais antiga primeiro)
    var lista = []
    for (var i = (msgs ? msgs.length : 0) - 1; i >= 0; i--) {
      var m = msgs[i]
      lista.push({
        quando: String(m.getString('created') || '').substring(0, 19),
        quem: String(m.getString('sender') || ''),
        texto: String(m.getString('content') || ''),
      })
    }
    out.dialogo = lista

    // ---- diagnóstico do encadeamento
    var ultimasDoCliente = []
    for (var j = lista.length - 1; j >= 0 && ultimasDoCliente.length < 3; j--) {
      if (lista[j].quem !== 'ai') ultimasDoCliente.push(lista[j])
    }

    out.resumo = {
      mensagens: lista.length,
      ultima_do_cliente: ultimasDoCliente[0] ? ultimasDoCliente[0].texto.substring(0, 300) : '',
      penultima_do_cliente: ultimasDoCliente[1] ? ultimasDoCliente[1].texto.substring(0, 300) : '',
      ultima_da_bia: (function () {
        for (var k = lista.length - 1; k >= 0; k--) {
          if (lista[k].quem === 'ai') return lista[k].texto.substring(0, 300)
        }
        return ''
      })(),
    }

    // ---- a ficha do lançamento em foco entra?
    var lanc = null
    try {
      lanc = $app.findFirstRecordByFilter('launches', "slug = 'sky-agronomica'")
    } catch (_) {}
    if (lanc) {
      var desc = String(lanc.getString('description') || '')
      var arg = String(lanc.getString('sales_arguments') || '')
      out.lancamento = {
        slug: 'sky-agronomica',
        tem_tabela_entrada: /aporte|parcela|refor[çc]o|CUB/i.test(desc + ' ' + arg),
        tem_unificacao: /unifica|unir|juntar/i.test(desc + ' ' + arg),
        desc_chars: desc.length,
        arg_chars: arg.length,
        onde_esta: [],
      }
      if (/aporte/i.test(desc)) out.lancamento.onde_esta.push('description')
      if (/aporte/i.test(arg)) out.lancamento.onde_esta.push('sales_arguments')
    }

    // ---- o cérebro (bia_cerebro) tem a tabela?
    var cer = null
    try {
      cer = $app.findFirstRecordByFilter('bia_cerebro', "slug = 'sky-agronomica'")
    } catch (_) {}
    if (cer) {
      out.cerebro = {
        existe: true,
        tabela_vigente: String(cer.getString('tabela_vigente') || '').substring(0, 120),
        unidades_texto: String(cer.getString('unidades_texto') || '').substring(0, 200),
        condicoes: String(cer.getString('condicoes') || '').substring(0, 200),
      }
    } else {
      out.cerebro = { existe: false }
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(500, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
