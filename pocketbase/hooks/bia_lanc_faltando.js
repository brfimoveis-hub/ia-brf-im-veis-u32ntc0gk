// RELATÓRIO — o que falta de tabela e ficha nos lançamentos
// GET /backend/v1/bia/lancamentos/faltando?k=brf-analista-2026
// Devolve lista pronta para o Mauro providenciar.
routerAdd('GET', '/backend/v1/bia/lancamentos/faltando', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { sem_ficha: [], sem_tabela: [], com_ficha_ok: [] }

  var launches = []
  try {
    launches = $app.findRecordsByFilter('launches', '', '-created', 200, 0)
  } catch (_) {}

  // lançamentos SEM tabela
  for (var i = 0; i < launches.length; i++) {
    var l = launches[i]
    var nome = l.getString('enterprise_name') || l.getString('name') || ''
    var pt = String(l.getString('payment_terms') || '')
    var desc = String(l.getString('description') || '')
    var dif = String(l.getString('differentials') || '')
    // Contagem honesta: se 'units' vier como texto serializado, length conta
    // caracteres e vira numero falso ("185 unidades"). Só conta se for array.
    var units = l.get('units')
    var nU = 0
    try {
      if (units) {
        if (Object.prototype.toString.call(units) === '[object Array]') {
          nU = units.length
        } else if (typeof units === 'string') {
          var parsedU = JSON.parse(units)
          if (Object.prototype.toString.call(parsedU) === '[object Array]') nU = parsedU.length
        }
      }
    } catch (_) {
      nU = 0
    }
    var item = { nome: nome, status: l.getString('status'), unidades: nU, falta: [] }
    if (pt.length < 20)
      item.falta.push('tabela de pagamento (entrada, parcelas, reforços, financiamento)')
    if (desc.length < 120) item.falta.push('descrição completa do empreendimento')
    if (dif.length < 80) item.falta.push('diferenciais e itens de lazer')
    if (nU === 0) item.falta.push('tabela de unidades com preço por tipologia')
    if (item.falta.length > 0) out.sem_tabela.push(item)
    else out.com_ficha_ok.push(nome)
  }

  // imóveis LM do catálogo que NÃO têm lançamento correspondente (só a linha do estoque)
  try {
    var lms = $app.findRecordsByFilter(
      'properties',
      "is_active = true && code ~ 'LM'",
      'price',
      100,
      0,
    )
    for (var j = 0; j < lms.length; j++) {
      var p = lms[j]
      var titulo = String(p.getString('title') || '')
      var titLow = titulo.toLowerCase()
      var casou = false
      for (var k = 0; k < launches.length; k++) {
        var nomeL = String(
          launches[k].getString('enterprise_name') || launches[k].getString('name') || '',
        ).toLowerCase()
        if (!nomeL) continue
        // compara as palavras significativas do nome do lançamento
        var partes = nomeL.split(/[\s—-]+/)
        var achouTodas = true
        var contou = 0
        for (var q = 0; q < partes.length; q++) {
          var w = partes[q]
          if (w.length < 4) continue
          contou++
          if (titLow.indexOf(w) === -1) {
            achouTodas = false
            break
          }
        }
        if (contou > 0 && achouTodas) {
          casou = true
          break
        }
      }
      if (!casou) {
        out.sem_ficha.push({
          code: p.getString('code'),
          nome: titulo.substring(0, 75),
          bairro: p.getString('neighborhood'),
          cidade: p.getString('city'),
          preco: p.getString('price_formatted'),
          tem_descricao: String(p.getString('description') || '').length,
          tem_features: String(p.getString('features') || '').length,
        })
      }
    }
  } catch (_) {}

  out.resumo = {
    lancamentos_total: launches.length,
    lancamentos_sem_tabela: out.sem_tabela.length,
    lancamentos_ok: out.com_ficha_ok.length,
    imoveis_lancamento_sem_ficha: out.sem_ficha.length,
  }

  return e.json(200, out)
})
