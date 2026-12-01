// SONDA — o que falta de tabela/detalhe nos lancamentos
// GET /backend/v1/bia/lancamentos?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/lancamentos', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { total: 0, lancamentos: [], imoveis_lancamento_sem_tabela: [] }

  var ls = []
  try {
    ls = $app.findRecordsByFilter('launches', '', '-created', 100, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 140) })
  }
  out.total = ls.length

  for (var i = 0; i < ls.length; i++) {
    var l = ls[i]
    // Contagem honesta. ARMADILHA MEDIDA em 01/12/2026: no pod, l.get('units')
    // devolve um Uint8Array (os BYTES do JSON), cujo .length e o numero de
    // bytes, nao de unidades — foi assim que o SKY "apareceu" com 185 unidades
    // (185 bytes) e o Vistage com 13.333. O caminho certo e getString + JSON.parse.
    var nUnits = 0
    try {
      var rawU = String(l.getString('units') || '')
      if (rawU) {
        var pu = JSON.parse(rawU)
        if (Object.prototype.toString.call(pu) === '[object Array]') nUnits = pu.length
      }
    } catch (_) {
      nUnits = 0
    }
    var pt = String(l.getString('payment_terms') || '')
    var desc = String(l.getString('description') || '')
    var dif = String(l.getString('differentials') || '')
    var loc = String(l.getString('location') || '')

    out.lancamentos.push({
      nome: l.getString('enterprise_name') || l.getString('name'),
      slug: l.getString('slug'),
      status: l.getString('status'),
      unidades: nUnits,
      tem_tabela: pt.length > 20,
      payment_terms_chars: pt.length,
      payment_terms_preview: pt.substring(0, 120),
      descricao_chars: desc.length,
      diferenciais_chars: dif.length,
      localizacao: loc.substring(0, 80),
      url_site: l.getString('website_url'),
    })
  }

  // quais imoveis com codigo LM estao SEM tabela no lancamento correspondente
  try {
    var lms = $app.findRecordsByFilter(
      'properties',
      "is_active = true && code ~ 'LM'",
      '-created',
      100,
      0,
    )
    for (var j = 0; j < lms.length; j++) {
      var p = lms[j]
      var pCode = p.getString('code')
      var pTitle = String(p.getString('title') || '')
      // tenta casar com um lancamento pelo nome
      var casou = false
      for (var k = 0; k < ls.length; k++) {
        var nomeL = String(
          ls[k].getString('enterprise_name') || ls[k].getString('name') || '',
        ).toLowerCase()
        var titL = pTitle.toLowerCase()
        if (nomeL && titL && (titL.indexOf(nomeL) !== -1 || nomeL.indexOf(titL) !== -1)) {
          casou = true
          break
        }
      }
      if (!casou) {
        out.imoveis_lancamento_sem_tabela.push({
          code: pCode,
          titulo: pTitle.substring(0, 70),
          bairro: p.getString('neighborhood'),
          cidade: p.getString('city'),
          preco: p.getString('price_formatted'),
        })
      }
    }
  } catch (_) {}

  return e.json(200, out)
})
