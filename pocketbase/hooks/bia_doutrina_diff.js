// DIFF DA DOUTRINA: o que existia na constituicao anterior e nao existe na atual.
//
// GET /backend/v1/bia/doutrina/diff?k=brf-analista-2026
//
// POR QUE (08/12/2026): a TRAVA acusou queda de 27.959 -> 21.719 chars nos dois
// campos. Causa: a v10 foi montada a partir do texto da v9 pura, e nao do texto
// que estava no ar (que ja tinha os blocos de "COMO FALAR DE DINHEIRO" e
// "PRECO — SEMPRE A TABELA VIGENTE" instalados em 04 e 05/12). Antes de
// reinstalar qualquer coisa, esta rota prova O QUE sumiu, seção por seção.
// So LE. Nao altera nada.
routerAdd('GET', '/backend/v1/bia/doutrina/diff', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    // ---- atual
    var atualBia = ''
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us.length) atualBia = String(us[0].getString('bia_instructions') || '')
    } catch (_) {}
    var atualRule = ''
    var tituloRule = ''
    try {
      var ls = $app.findRecordsByFilter('bia_learnings', 'is_active = true', '-priority', 10, 0)
      for (var i = 0; i < (ls ? ls.length : 0); i++) {
        var t = String(ls[i].getString('title') || '').toLowerCase()
        if (t.indexOf('constitui') !== -1) {
          atualRule = String(ls[i].getString('rule_text') || '')
          tituloRule = String(ls[i].getString('title') || '')
          break
        }
      }
    } catch (_) {}

    // ---- backup mais recente da constituicao
    var bk = null
    var bkTitle = ''
    var bkChars = 0
    try {
      var bks = $app.findRecordsByFilter('bia_learnings', "category = 'backup'", '-created', 20, 0)
      for (var b = 0; b < (bks ? bks.length : 0); b++) {
        var bt = String(bks[b].getString('title') || '')
        var brt = String(bks[b].getString('rule_text') || '')
        if (brt.indexOf('=== bia_instructions') !== -1) {
          bk = bks[b]
          bkTitle = bt
          bkChars = brt.length
          break
        }
      }
    } catch (_) {}

    var out = {
      ok: true,
      atual: { bia_chars: atualBia.length, rule_chars: atualRule.length, titulo_rule: tituloRule },
      backup: { achado: !!bk, titulo: bkTitle, chars: bkChars },
    }
    if (!bk) return e.json(200, out)

    // ---- separa o backup nos dois campos
    var brt2 = String(bk.getString('rule_text') || '')
    var mk = '=== rule_text ==='
    var pos = brt2.indexOf(mk)
    var oldBia = brt2
      .substring(0, pos > 0 ? pos : brt2.length)
      .replace('=== bia_instructions (era v9) ===\n', '')
    var oldRule = pos > 0 ? brt2.substring(pos + mk.length) : ''
    oldBia = oldBia.replace(/\s+$/, '')
    oldRule = oldRule.replace(/^\s+/, '')

    out.backup.bia_chars = oldBia.length
    out.backup.rule_chars = oldRule.length

    // ---- quais marcares conhecidos existem em cada um
    var marcas = [
      'COMO FALAR DE DINHEIRO',
      'PRECO — SEMPRE A TABELA VIGENTE',
      'MAPA DE OPCOES',
      'PECULIARIDADES DO PROJETO',
      '5.c O CONVITE',
      'DOSSIE',
      'REGRA DE TELEFONE',
      'Neuci',
      'IDIOMA',
      'AUDIO',
      'VOZ',
    ]
    var m = []
    for (var k2 = 0; k2 < marcas.length; k2++) {
      var mr = marcas[k2]
      m.push({
        marca: mr,
        no_backup_bia: oldBia.indexOf(mr) !== -1,
        no_atual_bia: atualBia.indexOf(mr) !== -1,
        no_backup_rule: oldRule.indexOf(mr) !== -1,
        no_atual_rule: atualRule.indexOf(mr) !== -1,
      })
    }
    out.marcas = m

    // ---- diff por seção (linhas que começam com ##) dos dois campos
    function secoes(txt) {
      var linhas = String(txt).split('\n')
      var r = []
      for (var z = 0; z < linhas.length; z++) {
        var l = linhas[z].replace(/\s+$/, '')
        if (/^#{2,3}\s/.test(l)) r.push(l.trim())
      }
      return r
    }
    var sOld = secoes(oldBia)
    var sNew = secoes(atualBia)
    var faltando = []
    for (var f = 0; f < sOld.length; f++) {
      if (sNew.indexOf(sOld[f]) === -1) faltando.push(sOld[f])
    }
    out.secoes_ausentes_na_atual = faltando
    out.secoes_backup = sOld.length
    out.secoes_atual = sNew.length

    // ---- trechos do backup ausentes no atual (por blocos de 200 chars com
    //      inicio de linha conhecido): procuramos titulos e primeiras linhas
    var amostra = []
    var linOld = oldBia.split('\n')
    for (var y = 0; y < linOld.length; y++) {
      var lo = linOld[y].replace(/\s+$/, '')
      if (lo.length < 25) continue
      if (lo.charAt(0) === ' ' || lo.charAt(0) === '-') continue
      if (atualBia.indexOf(lo) === -1 && amostra.length < 40) amostra.push(lo.substring(0, 140))
    }
    out.linhas_do_backup_ausentes = amostra

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
