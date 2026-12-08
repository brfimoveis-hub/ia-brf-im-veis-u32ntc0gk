// BIA — v10.1: recoloca na constituicao os blocos que a v10 deixou cair.
//
// GET /backend/v1/bia/v10_1/instalar?k=brf-analista-2026                 -> dry-run
// GET /backend/v1/bia/v10_1/instalar?k=brf-analista-2026&confirmar=SIM   -> instala
//
// CAUSA (08/12/2026, achada pela TRAVA): o instalador da v10 (bia_v10.js)
// montou o texto novo a partir da v9 PURA e gravou por cima do texto que estava
// no ar — que ja tinha, acrescentados depois da v9:
//   - "COMO FALAR DE DINHEIRO"        (04/12, 3.563 chars)
//   - "CONDUCAO — O FIO DA CONVERSA"  (05/12, 7 secoes)
//   - "PRECO — SEMPRE A TABELA VIGENTE" (05/12, 1.174 chars)
// Resultado: bia_instructions 27.959 -> 21.719 e rule_text 24.396 -> 21.719.
//
// ESTA ROTA NAO ESCREVE TEXTO NENHUM: ela LE os blocos do backup automatico que
// o proprio bia_v10.js gravou ("BACKUP v9 antes da v10") e ANEXA na constituicao
// atual os que estiverem faltando. Assim o conteudo restaurado e o original, byte
// por byte, e nao uma reescrita minha. Idempotente: rodar duas vezes nao duplica.
routerAdd('GET', '/backend/v1/bia/v10_1/instalar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var confirmar = String(q.get('confirmar') || '') === 'SIM'

    // ---- 1. texto atual (os dois campos)
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us.length) user = us[0]
    } catch (ex1) {
      return e.json(500, { ok: false, erro: 'users: ' + String(ex1).substring(0, 150) })
    }
    if (!user) return e.json(500, { ok: false, erro: 'usuario nao encontrado' })
    var atualBia = String(user.getString('bia_instructions') || '')

    var constRec = null
    try {
      var ls = $app.findRecordsByFilter('bia_learnings', 'is_active = true', '-priority', 10, 0)
      for (var i = 0; i < (ls ? ls.length : 0); i++) {
        if (
          String(ls[i].getString('title') || '')
            .toLowerCase()
            .indexOf('constitui') !== -1
        ) {
          constRec = ls[i]
          break
        }
      }
    } catch (_) {}
    var atualRule = constRec ? String(constRec.getString('rule_text') || '') : ''

    // ---- 2. backup de onde saem os blocos
    var bkTexto = ''
    var bkTitulo = ''
    try {
      var bks = $app.findRecordsByFilter('bia_learnings', "category = 'backup'", '-created', 20, 0)
      for (var b = 0; b < (bks ? bks.length : 0); b++) {
        var br = String(bks[b].getString('rule_text') || '')
        if (br.indexOf('=== bia_instructions') !== -1) {
          bkTexto = br
          bkTitulo = String(bks[b].getString('title') || '')
          break
        }
      }
    } catch (ex2) {
      return e.json(500, { ok: false, erro: 'backup: ' + String(ex2).substring(0, 150) })
    }
    if (!bkTexto) return e.json(500, { ok: false, erro: 'backup da v9 nao encontrado' })

    var mkr = '=== rule_text ==='
    var p = bkTexto.indexOf(mkr)
    var bkOldBia = (p > 0 ? bkTexto.substring(0, p) : bkTexto).replace(
      '=== bia_instructions (era v9) ===\n',
      '',
    )
    var bkOldRule = p > 0 ? bkTexto.substring(p + mkr.length) : ''
    bkOldBia = bkOldBia.replace(/\s+$/, '')
    bkOldRule = bkOldRule.replace(/^\s+/, '')

    // ---- 3. extrai uma secao (do titulo ate o proximo "## ")
    function __secao(txt, titulo) {
      var pos = String(txt).indexOf(titulo)
      if (pos === -1) return ''
      var resto = String(txt).substring(pos)
      var linhas = resto.split('\n')
      var out = [linhas[0]]
      for (var z = 1; z < linhas.length; z++) {
        if (/^##\s/.test(linhas[z])) break
        out.push(linhas[z])
      }
      return out.join('\n').replace(/\s+$/, '')
    }

    var TITULOS = [
      '## CONDUCAO — O FIO DA CONVERSA',
      '## COMO FALAR DE DINHEIRO',
      '## PRECO — SEMPRE A TABELA VIGENTE',
    ]

    function __faltando(atual, titulo, fonte) {
      if (String(atual).indexOf(titulo) !== -1) return ''
      var s = __secao(fonte, titulo)
      if (!s) s = __secao(bkOldRule, titulo)
      return s
    }

    var addBia = []
    var addRule = []
    for (var t = 0; t < TITULOS.length; t++) {
      var bl1 = __faltando(atualBia, TITULOS[t], bkOldBia)
      if (bl1) addBia.push(bl1)
      var bl2 = __faltando(atualRule, TITULOS[t], bkOldBia)
      if (bl2) addRule.push(bl2)
    }

    var novoBia = atualBia
    if (addBia.length) novoBia = atualBia.replace(/\s+$/, '') + '\n\n' + addBia.join('\n\n') + '\n'
    var novoRule = atualRule
    if (addRule.length)
      novoRule = atualRule.replace(/\s+$/, '') + '\n\n' + addRule.join('\n\n') + '\n'

    var out = {
      ok: true,
      backup_usado: bkTitulo,
      antes: { bia_chars: atualBia.length, rule_chars: atualRule.length },
      depois: { bia_chars: novoBia.length, rule_chars: novoRule.length },
      blocos_faltando_em_bia: addBia.length,
      blocos_faltando_em_rule: addRule.length,
      titulos_repostos: [],
    }
    for (var x = 0; x < TITULOS.length; x++) {
      if (atualBia.indexOf(TITULOS[x]) === -1) out.titulos_repostos.push(TITULOS[x])
    }

    if (!confirmar) {
      out.dry_run = true
      out.para_instalar = 'adicione &confirmar=SIM'
      return e.json(200, out)
    }

    if (!addBia.length && !addRule.length) {
      out.nada_a_fazer = true
      return e.json(200, out)
    }

    // ---- 4. BACKUP do estado atual antes de gravar
    try {
      var lc = $app.findCollectionByNameOrId('bia_learnings')
      var bk2 = new Record(lc)
      bk2.set('title', 'BACKUP v10 antes da v10.1 — ' + new Date().toISOString().substring(0, 19))
      bk2.set('category', 'backup')
      bk2.set('priority', 1)
      bk2.set('is_active', false)
      bk2.set(
        'rule_text',
        '=== bia_instructions (era v10) ===\n' + atualBia + '\n\n=== rule_text ===\n' + atualRule,
      )
      $app.saveNoValidate(bk2)
      out.backup_novo = 'BACKUP v10 antes da v10.1 id=' + bk2.id
    } catch (bkEx) {
      return e.json(500, {
        ok: false,
        erro: 'nao gravei sem backup',
        detalhe: String(bkEx).substring(0, 180),
      })
    }

    // ---- 5. grava nos dois campos
    try {
      user.set('bia_instructions', novoBia)
      $app.saveNoValidate(user)
      out.gravou_bia = true
    } catch (ex3) {
      out.erro_bia = String(ex3).substring(0, 180)
    }
    if (constRec) {
      try {
        constRec.set('rule_text', novoRule)
        $app.saveNoValidate(constRec)
        out.gravou_rule = true
      } catch (ex4) {
        out.erro_rule = String(ex4).substring(0, 180)
      }
    }

    // ---- 6. RELEITURA do banco (provar o que ficou gravado)
    try {
      var u2 = $app.findRecordById('users', user.id)
      var bi2 = String(u2.getString('bia_instructions') || '')
      out.prova = {
        bia_chars_lido: bi2.length,
        tem_dinheiro: bi2.indexOf('## COMO FALAR DE DINHEIRO') !== -1,
        tem_conducao: bi2.indexOf('## CONDUCAO — O FIO DA CONVERSA') !== -1,
        tem_preco: bi2.indexOf('## PRECO — SEMPRE A TABELA VIGENTE') !== -1,
        tem_v10_opcoes: bi2.indexOf('MAPA DE OPCOES') !== -1,
        tem_v10_convite: bi2.indexOf('5.c O CONVITE') !== -1,
      }
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
