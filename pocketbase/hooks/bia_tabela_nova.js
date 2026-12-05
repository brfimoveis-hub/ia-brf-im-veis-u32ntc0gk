// ===========================================================================
// ENVIAR TABELA NOVA — o Mauro manda a tabela atualizada e a Bia passa a usar
//
// POST /backend/v1/bia/tabela/nova?k=brf-analista-2026&slug=sky-agronomica
//      &referencia=novembro/2026
//      body (JSON): {"unidades":[{"cota":"1901","tip":"3 suites","area":"180,00 m2",
//                    "custo":"R$ 3.138.863,74","vagas":"1 dupla","situacao":"disponivel"}]}
//
// OU, mais simples, texto livre (uma unidade por linha, campos separados por "|"):
//      body: 1901 | 3 suites | 180,00 m2 | 1 dupla | R$ 3.138.863,74 | disponivel
//
// GET  /backend/v1/bia/tabela/nova?k=...&slug=...            -> mostra a tabela atual
//
// O QUE FAZ: grava as unidades em `launches.units` (formato que o pod entrega
// como bytes, mas que esta rota grava e relê) E grava o texto legível em
// `launches.payment_terms`, com a referência da tabela (ex.: "novembro/2026"),
// para a Bia citar de quando é o preço.
// Guarda a anterior em `system_logs` antes de substituir, para não perder dado.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/tabela/nova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'sky-agronomica')
    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })

    var L = ls[0]
    var pagamento = String(L.getString('payment_terms') || '')

    return e.json(200, {
      ok: true,
      slug: slug,
      ficha: String(L.getString('enterprise_name') || ''),
      referencia_atual:
        pagamento.indexOf('TABELA VIGENTE') !== -1 ? pagamento.substring(0, 200) : '(nao marcada)',
      instrucoes:
        'Para enviar a tabela nova use POST nesta mesma rota com body em texto, uma unidade por linha: ' +
        'cota | tipologia | area | vagas | valor | situacao. Opcional: &referencia=novembro/2026',
      campos_por_linha: ['cota', 'tipologia', 'area', 'vagas', 'valor', 'situacao'],
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

routerAdd('POST', '/backend/v1/bia/tabela/nova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'sky-agronomica')
    var referencia = String(q.get('referencia') || 'tabela sem data').trim()

    var corpo = ''
    try {
      corpo = readerToString(e.request.body)
    } catch (_) {
      corpo = ''
    }
    if (!corpo) return e.json(400, { ok: false, erro: 'body vazio' })

    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]

    // ---- parse: JSON de unidades OU texto "a | b | c | d | e | f" ----
    var unidades = []
    var txt = String(corpo).trim()
    if (txt.charAt(0) === '{' || txt.charAt(0) === '[') {
      var j = JSON.parse(txt)
      if (Array.isArray(j)) unidades = j
      else if (j && Array.isArray(j.unidades)) unidades = j.unidades
    } else {
      var linhas = txt.split('\n')
      for (var i = 0; i < linhas.length; i++) {
        var ln = String(linhas[i]).trim()
        if (!ln) continue
        if (ln.indexOf('|') === -1) continue
        var p = ln.split('|')
        var u = {
          cota: String(p[0] || '').trim(),
          tip: String(p[1] || '').trim(),
          area: String(p[2] || '').trim(),
          vagas: String(p[3] || '').trim(),
          custo: String(p[4] || '').trim(),
          situacao: String(p[5] || 'disponivel').trim(),
        }
        // aceita vir sem a coluna de vagas (5 colunas)
        if (p.length === 5) {
          u.custo = String(p[3] || '').trim()
          u.vagas = ''
          u.situacao = String(p[4] || 'disponivel').trim()
        }
        unidades.push(u)
      }
    }

    if (!unidades.length) {
      return e.json(400, {
        ok: false,
        erro: 'nenhuma unidade reconhecida',
        dica: 'cada linha: cota | tipologia | area | vagas | valor | situacao',
        recebido: String(corpo).substring(0, 200),
      })
    }

    // normaliza e conta
    var livres = 0
    var reservadas = 0
    for (var k = 0; k < unidades.length; k++) {
      var uu = unidades[k]
      var sit = String(uu.situacao || '').toLowerCase()
      if (sit.indexOf('reserv') !== -1 || sit.indexOf('vendid') !== -1) reservadas++
      else livres++
    }

    // ---- backup da anterior ----
    try {
      var antigas = []
      var rawU = L.get('units')
      if (rawU) {
        if (typeof rawU === 'string') {
          antigas = rawU
        } else {
          try {
            antigas = Buffer.from(rawU).toString('utf8')
          } catch (_) {
            antigas = ''
          }
        }
      }
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'tabela_backup')
      lg.set('message', 'Backup da tabela anterior antes de gravar a nova')
      lg.set(
        'details',
        JSON.stringify({
          slug: slug,
          referencia_nova: referencia,
          conteudo_anterior: String(antigas).substring(0, 15000),
        }),
      )
      $app.saveNoValidate(lg)
    } catch (_) {}

    // ---- grava a tabela nova ----
    L.set('units', JSON.stringify(unidades))
    L.set(
      'payment_terms',
      'TABELA VIGENTE: ' +
        referencia +
        ' (esta e a tabela a usar; precos de tabelas anteriores estao revogados)\n' +
        'Unidades: ' +
        unidades.length +
        ' (' +
        livres +
        ' disponiveis, ' +
        reservadas +
        ' reservadas)\n' +
        'Consulte a tabela no dossie. Se a unidade pedida nao estiver nela, confirme com o responsavel.\n',
    )
    $app.saveNoValidate(L)

    var conf = $app.findRecordById('launches', L.id)
    var gravadas = 0
    try {
      var raw2 = conf.get('units')
      var texto2 = typeof raw2 === 'string' ? raw2 : Buffer.from(raw2).toString('utf8')
      var arr2 = JSON.parse(texto2)
      gravadas = arr2.length
    } catch (_) {}

    return e.json(200, {
      ok: gravadas === unidades.length,
      slug: slug,
      referencia: referencia,
      recebidas: unidades.length,
      gravadas: gravadas,
      disponiveis: livres,
      reservadas: reservadas,
      payment_terms: String(conf.getString('payment_terms') || '').substring(0, 180),
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
