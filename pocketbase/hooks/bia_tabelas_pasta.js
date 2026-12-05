// ===========================================================================
// PASTA DE TABELAS — uma tabela por lançamento, só a última
//
// PEDIDO DO MAURO (05/12/2026): "quero que crie uma pasta eliminando as
// anteriores e sempre deixando a última".
//
// A "pasta" é a coleção `tabelas_lancamento`: **uma linha por lançamento**.
// Enviar uma tabela nova faz UPDATE na mesma linha, então não existe histórico
// acumulado — a anterior é substituída no mesmo lugar. Antes de substituir, a
// versão anterior vai para `system_logs` (tipo `tabela_backup`) por segurança.
//
// GET  /backend/v1/bia/tabelas?k=brf-analista-2026
//      -> lista o que está na pasta agora (uma por lançamento, com a data)
//
// POST /backend/v1/bia/tabelas?k=brf-analista-2026&slug=sky-agronomica
//      &referencia=novembro/2026
//      body (texto), uma unidade por linha:
//        cota | tipologia | área | vagas | valor | situação
//
// A Bia lê esta pasta pelo campo `texto_tabela`, que é o que o motor injeta.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/tabelas', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var col = null
    var itens = []
    var existe = false
    try {
      col = $app.findCollectionByNameOrId('tabelas_lancamento')
      existe = !!col
    } catch (_) {
      existe = false
    }

    if (existe) {
      try {
        var rs = $app.findRecordsByFilter('tabelas_lancamento', '', '-atualizado_em', 100, 0)
        for (var i = 0; i < (rs ? rs.length : 0); i++) {
          itens.push({
            slug: String(rs[i].getString('slug') || ''),
            lancamento: String(rs[i].getString('lancamento') || ''),
            referencia: String(rs[i].getString('referencia') || ''),
            unidades: rs[i].getInt('unidades'),
            disponiveis: rs[i].getInt('disponiveis'),
            reservadas: rs[i].getInt('reservadas'),
            atualizado_em: String(rs[i].getString('atualizado_em') || ''),
            chars: String(rs[i].getString('texto_tabela') || '').length,
          })
        }
      } catch (_) {}
    }

    return e.json(200, {
      ok: true,
      pasta: 'tabelas_lancamento',
      existe: existe,
      total: itens.length,
      linguagem: 'uma tabela por lancamento — a ultima substitui a anterior',
      tabelas: itens,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

routerAdd('POST', '/backend/v1/bia/tabelas', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || '').trim()
    if (!slug) return e.json(400, { ok: false, erro: 'informe &slug=' })
    var referencia = String(q.get('referencia') || 'sem data').trim()

    var corpo = ''
    try {
      corpo = readerToString(e.request.body)
    } catch (_) {
      corpo = ''
    }
    if (!corpo) return e.json(400, { ok: false, erro: 'body vazio' })

    // ---- parse das linhas ----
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
        if (!ln || ln.indexOf('|') === -1) continue
        var p = ln.split('|')
        var u = {
          cota: String(p[0] || '').trim(),
          tip: String(p[1] || '').trim(),
          area: String(p[2] || '').trim(),
          vagas: String(p[3] || '').trim(),
          custo: String(p[4] || '').trim(),
          situacao: String(p[5] || 'disponivel').trim(),
        }
        if (p.length === 5) {
          u.custo = String(p[3] || '').trim()
          u.vagas = ''
          u.situacao = String(p[4] || 'disponivel').trim()
        }
        if (u.cota) unidades.push(u)
      }
    }

    if (!unidades.length) {
      return e.json(400, {
        ok: false,
        erro: 'nenhuma unidade reconhecida',
        formato: 'cota | tipologia | area | vagas | valor | situacao',
        recebido: String(corpo).substring(0, 200),
      })
    }

    var livres = 0
    var reservadas = 0
    var linhasTxt = []
    for (var k = 0; k < unidades.length; k++) {
      var uu = unidades[k]
      var sit = String(uu.situacao || '').toLowerCase()
      var ehRes = sit.indexOf('reserv') !== -1 || sit.indexOf('vendid') !== -1
      if (ehRes) reservadas++
      else livres++
      linhasTxt.push(
        '  cota ' +
          String(uu.cota || '?') +
          ' | ' +
          String(uu.tip || '') +
          ' | ' +
          String(uu.area || '') +
          (uu.vagas ? ' | ' + String(uu.vagas) : '') +
          (uu.custo ? ' | ' + String(uu.custo) : '') +
          ' | ' +
          (ehRes ? 'RESERVADA' : 'disponivel'),
      )
    }

    // ---- nome do lançamento (da ficha, se existir) ----
    var lancamento = slug
    try {
      var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
      if (ls && ls.length) lancamento = String(ls[0].getString('enterprise_name') || slug)
    } catch (_) {}

    var TEXTO =
      '=== TABELA VIGENTE — ' +
      lancamento +
      ' — ' +
      referencia +
      ' ===\n' +
      'USE ESTES NUMEROS. Tabelas anteriores estao revogadas. Nao invente valor, ' +
      'tipologia, area nem situacao.\n' +
      'Unidades: ' +
      unidades.length +
      ' (' +
      livres +
      ' disponiveis, ' +
      reservadas +
      ' reservadas)\n' +
      linhasTxt.join('\n') +
      '\n'

    // ---- grava na pasta: 1 linha por lançamento (substitui a anterior) ----
    var col = null
    try {
      col = $app.findCollectionByNameOrId('tabelas_lancamento')
    } catch (_) {
      col = null
    }
    if (!col) {
      return e.json(200, {
        ok: false,
        erro: 'a pasta tabelas_lancamento ainda nao existe no banco',
        precisa_migration: true,
        texto_gerado: TEXTO.substring(0, 500),
      })
    }

    var existente = null
    try {
      var rs = $app.findRecordsByFilter('tabelas_lancamento', 'slug = {:s}', '', 1, 0, { s: slug })
      if (rs && rs.length) existente = rs[0]
    } catch (_) {}

    var rec = null
    var acao = 'criada'
    if (existente) {
      // backup da anterior antes de substituir
      try {
        var lgCol = $app.findCollectionByNameOrId('system_logs')
        var lg = new Record(lgCol)
        lg.set('type', 'tabela_backup')
        lg.set('message', 'Tabela anterior guardada antes de substituir')
        lg.set(
          'details',
          JSON.stringify({
            slug: slug,
            referencia_anterior: String(existente.getString('referencia') || ''),
            texto_anterior: String(existente.getString('texto_tabela') || '').substring(0, 15000),
          }),
        )
        $app.saveNoValidate(lg)
      } catch (_) {}
      rec = existente
      acao = 'substituida'
    } else {
      rec = new Record(col)
      rec.set('slug', slug)
    }

    rec.set('lancamento', lancamento)
    rec.set('referencia', referencia)
    rec.set('unidades', unidades.length)
    rec.set('disponiveis', livres)
    rec.set('reservadas', reservadas)
    rec.set('texto_tabela', TEXTO)
    rec.set('atualizado_em', new Date().toISOString().substring(0, 19))
    $app.saveNoValidate(rec)

    var conf = $app.findRecordById('tabelas_lancamento', rec.id)

    return e.json(200, {
      ok: true,
      pasta: 'tabelas_lancamento',
      acao: acao,
      slug: slug,
      lancamento: lancamento,
      referencia: referencia,
      unidades: unidades.length,
      disponiveis: livres,
      reservadas: reservadas,
      chars_gravados: String(conf.getString('texto_tabela') || '').length,
      atualizado_em: String(conf.getString('atualizado_em') || ''),
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
