// ONDE A INSTRUÇÃO DA BIA MORA — estado real dos três lugares
//
// GET /backend/v1/bia/fonte/estado?k=brf-analista-2026
//
// POR QUE (08/12/2026): o Mauro perguntou "onde você grava e quais as instruções".
// Medi o motor e ele lê DOIS lugares:
//   1. users.bia_instructions  -> persona (prompt do modelo)
//   2. bia_learnings (is_active=true, priority>=1000 ou título "constituição")
//      -> a CONSTITUIÇÃO, texto de autoridade máxima
// Existe ainda um terceiro registrado como "fonte única"
// (app_controls.bia_instruction_canonica) que o motor NÃO lê — precisa ficar
// visível para não haver dúvida de qual vale.
// Esta rota só LÊ e mostra tamanho/checksum/data de cada um, para provar qual
// está no ar. Não grava nada.
routerAdd('GET', '/backend/v1/bia/fonte/estado', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = { ok: true, lugares: {}, veredito: '' }

    // ---------- 1) users.bia_instructions (persona) ----------
    try {
      var users = $app.findRecordsByFilter('users', "bia_instructions != ''", 'created', 3, 0)
      out.lugares.users_bia_instructions = []
      for (var i = 0; i < users.length; i++) {
        var txt = String(users[i].getString('bia_instructions') || '')
        out.lugares.users_bia_instructions.push({
          user_id: users[i].id,
          chars: txt.length,
          primeiro_titulo: txt.substring(0, 90).replace(/\n/g, ' '),
          updated: String(users[i].getString('updated') || ''),
        })
      }
    } catch (errU) {
      out.erro_users = String(errU).substring(0, 200)
    }

    // ---------- 2) bia_learnings: a constituição que o motor lê ----------
    try {
      var todos = $app.findRecordsByFilter(
        'bia_learnings',
        'is_active = true',
        '-priority,-created',
        200,
        0,
      )
      out.lugares.bia_learnings_ativas = []
      for (var j = 0; j < todos.length; j++) {
        var r = todos[j]
        var tit = String(r.getString('title') || '')
        var prio = r.getInt('priority') || 0
        var ehConst = prio >= 1000 || tit.toLowerCase().indexOf('constitui') >= 0
        if (!ehConst) continue
        var rt = String(r.getString('rule_text') || '')
        out.lugares.bia_learnings_ativas.push({
          id: r.id,
          titulo: tit.substring(0, 80),
          prioridade: prio,
          is_active: r.getBool('is_active'),
          chars: rt.length,
          comeca_com: rt.substring(0, 90).replace(/\n/g, ' '),
          updated: String(r.getString('updated') || ''),
        })
      }
      out.lugares.total_constituicoes_ativas = out.lugares.bia_learnings_ativas.length

      // conta as licoes vivas (não constituição)
      var licoes = 0
      for (var k = 0; k < todos.length; k++) {
        var t2 = String(todos[k].getString('title') || '')
        var p2 = todos[k].getInt('priority') || 0
        if (p2 >= 1000 || t2.toLowerCase().indexOf('constitui') >= 0) continue
        licoes++
      }
      out.lugares.licoes_vivas_ativas = licoes
    } catch (errL) {
      out.erro_learnings = String(errL).substring(0, 200)
    }

    // ---------- 3) app_controls.bia_instruction_canonica ----------
    try {
      var ctrl = $app.findFirstRecordByFilter('app_controls', 'key = {:k}', {
        k: 'bia_instruction_canonica',
      })
      if (ctrl) {
        var val = ''
        try {
          val = String(ctrl.getString('value') || '')
        } catch (_) {
          val = String(ctrl.get('value') || '')
        }
        out.lugares.app_controls_canonica = {
          chars: val.length,
          updated: String(ctrl.getString('updated') || ''),
          comeca_com: val.substring(0, 90).replace(/\n/g, ' '),
        }
      } else {
        out.lugares.app_controls_canonica = null
      }
    } catch (errC) {
      out.lugares.app_controls_canonica = 'nao encontrado'
    }

    // ---------- veredito: qual o motor usa ----------
    var constAtivas = out.lugares.bia_learnings_ativas || []
    var nUsers = (out.lugares.users_bia_instructions || []).length
    if (constAtivas.length === 0) {
      out.veredito =
        'ALERTA: o motor exige is_active=true na constituicao (bia_learnings) e nao achou nenhuma ativa. Nesse estado o motor usa a constituicao de fallback embutida no codigo.'
    } else {
      out.veredito =
        'O motor le: users.bia_instructions (' +
        nUsers +
        ' registro) + a constituicao ativa em bia_learnings (' +
        constAtivas.length +
        '). app_controls.bia_instruction_canonica NAO e lida pelo motor.'
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
