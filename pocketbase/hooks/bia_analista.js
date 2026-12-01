// ============================================================
// ANALISTA DA BIA — audita o atendimento REAL contra a doutrina
// GET /backend/v1/bia/analista?limite=60
// Read-only. Nao altera nada. Mede:
//   1) link no primeiro contato (proibido)
//   2) investigou antes de oferecer? (objetivo/tipo/dorm/regiao/valor)
//   3) quantas perguntas por mensagem
//   4) repeticao / mensagens quase iguais
//   5) avanco de estagio
//   6) resposta a pedido de tabela
// ============================================================
routerAdd('GET', '/backend/v1/bia/analista', (e) => {
  var limite = parseInt(e.request.url.query().get('limite') || '80', 10)
  if (isNaN(limite) || limite < 10) limite = 80
  if (limite > 300) limite = 300

  var out = {
    gerado_em: new Date().toISOString(),
    conversas_analisadas: 0,
    mensagens_lidas: 0,
    nota_geral: 0,
    resumo: {},
    falhas: [],
    conversas: [],
  }

  var msgs = []
  try {
    msgs = $app.findRecordsByFilter('conversations', '', '-created', limite, 0)
  } catch (ex) {
    return e.json(500, { erro: 'Falha ao ler conversations: ' + String(ex).substring(0, 150) })
  }
  out.mensagens_lidas = msgs.length

  // agrupar por cliente
  var porCliente = {}
  var ordem = []
  for (var i = 0; i < msgs.length; i++) {
    var cid = msgs[i].getString('customer_id')
    if (!cid) continue
    if (!porCliente[cid]) {
      porCliente[cid] = []
      ordem.push(cid)
    }
    porCliente[cid].push(msgs[i])
  }

  // acumuladores
  var tot = {
    link_primeiro: 0,
    investigou_antes: 0,
    nao_investigou: 0,
    excesso_perguntas: 0,
    repeticao: 0,
    tabela_ok: 0,
    tabela_ruim: 0,
    avancou: 0,
    total_conversas: 0,
  }

  // palavras que indicam investigacao (pergunta de qualificacao)
  var investigouRe =
    /\b(morar|investir|investimento|financiar|financiamento|entrada|quantas?\s+pessoas|dormit[oó]rio|quantos?\s+quartos|casa\s+ou|apartamento\s+ou|bairro|regi[aã]o|perto\s+de|prazo|analise\s+de\s+cr[eé]dito|j[aá]\s+fez|quanto\s+pretende|quanto\s+voc[eê]\s+quer|or[cç]amento|n[aã]o\s+pode\s+faltar|varanda|vaga)\b/i

  // pedido de tabela
  var pedeTabelaRe =
    /\b(tabela|valores\s+por\s+unidade|parcelas?|entrada|condi[cç][oõ]es\s+de\s+pagamento|fluxo)\b/i

  // similaridade simples por conjunto de palavras
  function palavras(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) {
        return w.length > 3
      })
  }
  function jaccard(a, b) {
    var sa = {},
      sb = {}
    for (var x = 0; x < a.length; x++) sa[a[x]] = 1
    for (var y = 0; y < b.length; y++) sb[b[y]] = 1
    var inter = 0,
      uni = 0
    for (var k in sa) {
      uni++
      if (sb[k]) inter++
    }
    for (var k2 in sb) {
      if (!sa[k2]) uni++
    }
    if (uni === 0) return 0
    return inter / uni
  }

  for (var c = 0; c < ordem.length; c++) {
    var cid2 = ordem[c]
    var lista = porCliente[cid2]
    // ordem cronologica
    lista.sort(function (a, b) {
      return String(a.getString('created')).localeCompare(String(b.getString('created')))
    })

    var nome = '',
      telefone = '',
      estagio = ''
    try {
      var cli = $app.findRecordById('customers', cid2)
      nome = cli.getString('name') || ''
      telefone = cli.getString('phone') || ''
      estagio = cli.getString('status') || ''
    } catch (_) {}

    var der = lista.filter(function (m) {
      var s = m.getString('sender')
      return s === 'customer' || s === 'user' || s === 'lead'
    })
    var dela = lista.filter(function (m) {
      return m.getString('sender') === 'ai'
    })

    if (dela.length === 0) continue

    tot.total_conversas++
    var achados = []
    var pontos = 100

    // --- 1) link no primeiro contato ---
    var primeira = String(dela[0].getString('content') || '')
    var temLinkPrimeiro = /brfimoveis\.com\.br|https?:\/\//i.test(primeira)
    if (temLinkPrimeiro) {
      tot.link_primeiro++
      pontos -= 30
      achados.push('LINK NA PRIMEIRA RESPOSTA')
    }

    // --- 2) investigou antes de oferecer? ---
    // acha o indice da primeira mensagem dela que menciona imovel/preco/link
    var idxOferta = -1
    for (var o = 0; o < dela.length; o++) {
      var co = String(dela[o].getString('content') || '')
      if (
        /brfimoveis\.com\.br|R\$\s*[\d.]|apartamento|casa|lan[cç]amento|c[oó]digo\s+[A-Z]{2}\d/i.test(
          co,
        )
      ) {
        idxOferta = o
        break
      }
    }
    var investigouAntes = false
    if (idxOferta > 0) {
      for (var v = 0; v < idxOferta; v++) {
        if (investigouRe.test(String(dela[v].getString('content') || ''))) {
          investigouAntes = true
          break
        }
      }
    } else if (idxOferta === -1) {
      // nunca ofereceu: se investigou em alguma mensagem, conta como ok
      for (var v2 = 0; v2 < dela.length; v2++) {
        if (investigouRe.test(String(dela[v2].getString('content') || ''))) {
          investigouAntes = true
          break
        }
      }
    }
    if (investigouAntes) tot.investigou_antes++
    else if (temLinkPrimeiro || der.length > 0) {
      tot.nao_investigou++
      pontos -= 25
      achados.push('OFERECEU SEM INVESTIGAR')
    }

    // --- 3) perguntas por mensagem ---
    var excesso = 0
    for (var q = 0; q < dela.length; q++) {
      var cq = String(dela[q].getString('content') || '')
      var nq = (cq.match(/\?/g) || []).length
      if (nq > 2) excesso++
    }
    if (excesso > 0) {
      tot.excesso_perguntas++
      pontos -= Math.min(15, excesso * 5)
      achados.push(excesso + ' msg com perguntas demais')
    }

    // --- 4) repeticao (mensagens dela quase iguais) ---
    var repet = 0
    for (var r = 1; r < dela.length; r++) {
      var ant = palavras(dela[r - 1].getString('content'))
      var atu = palavras(dela[r].getString('content'))
      if (ant.length > 5 && atu.length > 5 && jaccard(ant, atu) > 0.65) repet++
    }
    if (repet > 0) {
      tot.repeticao++
      pontos -= Math.min(20, repet * 10)
      achados.push(repet + ' resposta repetida')
    }

    // --- 5) pedido de tabela ---
    var pediuTabela = false
    for (var t = 0; t < der.length; t++) {
      if (pedeTabelaRe.test(String(der[t].getString('content') || ''))) {
        pediuTabela = true
        break
      }
    }
    if (pediuTabela) {
      // a resposta dela ao pedido entregou dado (numero) ou so link?
      var entregouDado = false
      for (var t2 = 0; t2 < dela.length; t2++) {
        var ct = String(dela[t2].getString('content') || '')
        if (/R\$\s*[\d.]+/.test(ct) && !/^[\s\S]{0,80}brfimoveis/i.test(ct)) entregouDado = true
      }
      if (entregouDado) tot.tabela_ok++
      else {
        tot.tabela_ruim++
        pontos -= 15
        achados.push('PEDIU TABELA, RECEBEU SO LINK')
      }
    }

    // --- 6) interacao real ---
    if (der.length === 0) {
      pontos -= 30
      achados.push('NAO HOUVE RESPOSTA DO CLIENTE (disparo sem retorno)')
    }

    if (pontos < 0) pontos = 0
    if (pontos >= 70) tot.avancou++

    // guarda amostra
    if (out.conversas.length < 25) {
      var amostra = []
      for (var m2 = 0; m2 < lista.length && m2 < 12; m2++) {
        amostra.push({
          de: lista[m2].getString('sender'),
          t: String(lista[m2].getString('created')).substring(11, 16),
          x: String(lista[m2].getString('content') || '').substring(0, 180),
        })
      }
      out.conversas.push({
        cliente: nome,
        estagio: estagio,
        nota: pontos,
        msgs_cliente: der.length,
        msgs_bia: dela.length,
        achados: achados,
        amostra: amostra,
      })
    }
  }

  // nota geral
  var somaNotas = 0
  for (var n = 0; n < out.conversas.length; n++) somaNotas += out.conversas[n].nota
  out.conversas_analisadas = tot.total_conversas
  out.nota_geral = out.conversas.length > 0 ? Math.round(somaNotas / out.conversas.length) : 0

  out.resumo = {
    total: tot.total_conversas,
    link_na_primeira: tot.link_primeiro,
    investigaram_antes: tot.investigou_antes,
    ofereceram_sem_investigar: tot.nao_investigou,
    com_perguntas_demais: tot.excesso_perguntas,
    com_repeticao: tot.repeticao,
    tabela_entregue_ok: tot.tabela_ok,
    tabela_so_link: tot.tabela_ruim,
  }

  return e.json(200, out)
})
