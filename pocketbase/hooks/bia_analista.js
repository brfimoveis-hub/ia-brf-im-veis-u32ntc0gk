// ============================================================
// ANALISTA DA BIA — audita o atendimento REAL contra a doutrina v8
// GET /backend/v1/bia/analista?limite=300&min_cli=1
// Read-only. Nao altera nada.
// Foco: conversas com DIALOGO REAL (cliente respondeu).
// ============================================================
routerAdd('GET', '/backend/v1/bia/analista', (e) => {
  var limite = parseInt(e.request.url.query().get('limite') || '300', 10)
  if (isNaN(limite) || limite < 10) limite = 300
  if (limite > 600) limite = 600
  var minCli = parseInt(e.request.url.query().get('min_cli') || '1', 10)
  if (isNaN(minCli)) minCli = 1

  var out = {
    gerado_em: new Date().toISOString(),
    mensagens_lidas: 0,
    conversas_com_dialogo: 0,
    nota_geral: 0,
    resumo: {},
    piores: [],
  }

  var msgs = []
  try {
    msgs = $app.findRecordsByFilter('conversations', '', '-created', limite, 0)
  } catch (ex) {
    return e.json(500, { erro: 'Falha ao ler conversations: ' + String(ex).substring(0, 150) })
  }
  out.mensagens_lidas = msgs.length

  var porCliente = {},
    ordem = []
  for (var i = 0; i < msgs.length; i++) {
    var cid = msgs[i].getString('customer_id')
    if (!cid) continue
    if (!porCliente[cid]) {
      porCliente[cid] = []
      ordem.push(cid)
    }
    porCliente[cid].push(msgs[i])
  }

  var E = {
    investigou:
      /\b(morar|investir|investimento|financiar|financiamento|entrada|analise\s+de\s+cr[eé]dito|j[aá]\s+fez|quanto\s+pretende|quantas?\s+pessoas|dormit[oó]rio|quantos?\s+quartos|casa\s+ou|apartamento\s+ou|qual\s+bairro|que\s+bairro|regi[aã]o|prazo|urg[eê]ncia|n[aã]o\s+pode\s+faltar|varanda|churrasqueira|vaga|pet)\s*\?/i,
    pedeTabela:
      /\b(tabela|valores?\s+por\s+unidade|parcelas?|fluxo\s+de\s+pagamento|condi[cç][oõ]es\s+de\s+pagamento|me\s+passa\s+os\s+valores)\b/i,
    link: /brfimoveis\.com\.br|https?:\/\//i,
    preco: /R\$\s*[\d.]{3,}/i,
    tabelaDado: /(entrada|parcela|refor[cç]o|financiad|sinal|ato)\b/i,
  }

  function words(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) {
        return w.length > 3
      })
  }
  function jac(a, b) {
    var sa = {},
      sb = {}
    for (var x = 0; x < a.length; x++) sa[a[x]] = 1
    for (var y = 0; y < b.length; y++) sb[b[y]] = 1
    var in_,
      un = 0
    for (var k in sa) {
      un++
      if (sb[k]) in_ = (in_ || 0) + 1
    }
    for (var k2 in sb) {
      if (!sa[k2]) un++
    }
    return un === 0 ? 0 : (in_ || 0) / un
  }

  var S = {
    n: 0,
    somaNota: 0,
    link_antes_investigar: 0,
    link_primeira: 0,
    sem_investigar: 0,
    perguntas_demais: 0,
    repeticao: 0,
    tabela_pedida: 0,
    tabela_so_link: 0,
    tabela_ok: 0,
    creditoff: 0,
    avancou_estagio: 0,
  }

  for (var c = 0; c < ordem.length; c++) {
    var cid2 = ordem[c]
    var lista = porCliente[cid2].slice().sort(function (a, b) {
      return String(a.getString('created')).localeCompare(String(b.getString('created')))
    })

    var der = lista.filter(function (m) {
      var s = m.getString('sender')
      return s === 'customer' || s === 'user' || s === 'lead'
    })
    var dela = lista.filter(function (m) {
      return m.getString('sender') === 'ai'
    })
    if (dela.length === 0) continue
    if (der.length < minCli) continue

    var nome = '',
      estagio = ''
    try {
      var cli = $app.findRecordById('customers', cid2)
      nome = cli.getString('name') || ''
      estagio = cli.getString('status') || ''
    } catch (_) {}

    S.n++
    var pts = 100,
      ach = []

    // 1) link na PRIMEIRA resposta dela
    if (E.link.test(String(dela[0].getString('content') || ''))) {
      S.link_primeira++
      pts -= 25
      ach.push('link na 1a resposta')
    }

    // 2) link ANTES de investigar (a falha central)
    var idxInv = -1,
      idxLink = -1
    for (var q = 0; q < dela.length; q++) {
      var cq = String(dela[q].getString('content') || '')
      if (idxInv === -1 && E.investigou.test(cq)) idxInv = q
      if (idxLink === -1 && E.link.test(cq)) idxLink = q
    }
    if (idxLink !== -1 && (idxInv === -1 || idxLink < idxInv)) {
      S.link_antes_investigar++
      pts -= 25
      ach.push('mandou link antes de investigar')
    }
    if (idxInv === -1) {
      S.sem_investigar++
      pts -= 20
      ach.push('nunca investigou')
    }

    // 3) perguntas demais
    var exc = 0
    for (var w = 0; w < dela.length; w++) {
      var nq = (String(dela[w].getString('content') || '').match(/\?/g) || []).length
      if (nq > 2) exc++
    }
    if (exc) {
      S.perguntas_demais++
      pts -= Math.min(15, exc * 5)
      ach.push(exc + ' msg c/ perguntas demais')
    }

    // 4) repeticao
    var rep = 0
    for (var r = 1; r < dela.length; r++) {
      var a1 = words(dela[r - 1].getString('content')),
        a2 = words(dela[r].getString('content'))
      if (a1.length > 5 && a2.length > 5 && jac(a1, a2) > 0.62) rep++
    }
    if (rep) {
      S.repeticao++
      pts -= Math.min(20, rep * 10)
      ach.push(rep + ' resposta repetida')
    }

    // 5) tabela
    var pediu = false
    for (var t = 0; t < der.length; t++)
      if (E.pedeTabela.test(String(der[t].getString('content') || ''))) {
        pediu = true
        break
      }
    if (pediu) {
      S.tabela_pedida++
      var deuDado = false
      for (var t2 = 0; t2 < dela.length; t2++) {
        var ct = String(dela[t2].getString('content') || '')
        if (E.preco.test(ct) && E.tabelaDado.test(ct)) {
          deuDado = true
          break
        }
      }
      if (deuDado) S.tabela_ok++
      else {
        S.tabela_so_link++
        pts -= 15
        ach.push('pediu tabela, recebeu so valor/link')
      }
    }

    // 6) credito
    var falouCredito = false
    for (var y2 = 0; y2 < der.length; y2++) {
      if (
        /an[aá]lise\s+de\s+cr[eé]dito|cr[eé]dito\s+aprovado|financiamento\s+aprovado/i.test(
          String(der[y2].getString('content') || ''),
        )
      ) {
        falouCredito = true
        break
      }
    }
    if (falouCredito) {
      var passouContato = false
      for (var y3 = 0; y3 < dela.length; y3++) {
        if (/9902[\s-]?0349|99020[\s-]?349/i.test(String(dela[y3].getString('content') || ''))) {
          passouContato = true
          break
        }
      }
      if (passouContato) S.creditoff++
      else {
        ach.push('cliente falou de credito, Bia nao passou a correspondente')
      }
    }

    if (pts >= 75) S.avancou_estagio++
    if (pts < 0) pts = 0
    S.somaNota += pts

    if (pts < 70 && out.piores.length < 15) {
      var am = []
      for (var m2 = 0; m2 < lista.length && m2 < 10; m2++) {
        am.push(
          lista[m2].getString('sender') +
            ': ' +
            String(lista[m2].getString('content') || '').substring(0, 160),
        )
      }
      out.piores.push({ cliente: nome, estagio: estagio, nota: pts, achados: ach, trecho: am })
    }
  }

  out.conversas_com_dialogo = S.n
  out.nota_geral = S.n > 0 ? Math.round(S.somaNota / S.n) : 0
  out.resumo = {
    conversas_com_dialogo: S.n,
    nota_geral: out.nota_geral,
    link_antes_de_investigar: S.link_antes_investigar,
    link_na_primeira_resposta: S.link_primeira,
    nunca_investigou: S.sem_investigar,
    perguntas_demais: S.perguntas_demais,
    repeticao: S.repeticao,
    pediu_tabela: S.tabela_pedida,
    tabela_so_link: S.tabela_so_link,
    tabela_completa_ok: S.tabela_ok,
    passou_contato_credito: S.creditoff,
    conversas_boas_70mais: S.avancou_estagio,
  }

  return e.json(200, out)
})
