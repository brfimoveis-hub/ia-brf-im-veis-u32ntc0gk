// DIAGNÓSTICO: quais registros de "constituição" existem em bia_learnings
// e qual deles o motor escolhe.
//
// GET /backend/v1/bia/constituicoes/diag?k=brf-analista-2026
//
// POR QUE (08/12/2026): o Mauro perguntou "por que quando altera não se exclui o
// código antigo para não gerar esses problemas?". A dúvida é legítima: o motor
// escolhe UMA constituição pela maior prioridade cujo título contenha
// "constitui" (ai_auto_reply.js ~l.1045). Se versões antigas continuam na
// coleção, uma delas pode ser escolhida — e aí o texto novo não vale, mesmo
// tendo sido gravado.
//
// Esta rota lista TODOS os registros de constituição (ativo ou não), o tamanho
// de cada um, e diz qual o motor usa. Não altera nada.
routerAdd('GET', '/backend/v1/bia/constituicoes/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = { ok: true, registros: [], ativos: 0, escolhida: null, achado_por: '' }

    // todos os registros, ativos ou nao
    var todos = []
    try {
      todos = $app.findRecordsByFilter('bia_learnings', 'id != ""', '-priority', 300, 0)
    } catch (ex) {
      return e.json(200, { ok: false, erro: 'leitura: ' + String(ex).substring(0, 150) })
    }

    var candidatas = []
    for (var i = 0; i < (todos ? todos.length : 0); i++) {
      var r = todos[i]
      var title = String(r.getString('title') || '')
      var rt = String(r.getString('rule_text') || '')
      var ativo = r.getBool('is_active')
      var prio = 0
      try {
        prio = r.getInt('priority')
      } catch (_) {}
      var cat = String(r.getString('category') || '')

      var ehConstituicao = title.toLowerCase().indexOf('constitui') !== -1
      var item = {
        id: r.id,
        title: title.substring(0, 90),
        active: ativo,
        priority: prio,
        category: cat,
        chars: rt.length,
        inicio: rt.substring(0, 90),
        tem_v10: rt.indexOf('8.a MAPA DE OPCOES') !== -1,
        tem_v9: rt.indexOf('## 4-A. REGRA DO DADO SUFICIENTE') !== -1,
        eh_constituicao: ehConstituicao,
      }
      out.registros.push(item)

      if (ativo) out.ativos++
      // mesma regra do motor: ativo + título com "constitui"
      if (ativo && ehConstituicao) candidatas.push(item)
    }

    // o motor ordena por -priority e pega a primeira
    if (candidatas.length > 0) {
      candidatas.sort(function (a, b) {
        return (b.priority || 0) - (a.priority || 0)
      })
      out.escolhida = candidatas[0]
      out.achado_por = 'is_active=true + title contem "constitui" + maior priority'
    }

    // aviso quando existe versao mais nova nao ativa ou sombreando
    var comV10 = []
    for (var j = 0; j < out.registros.length; j++) {
      if (out.registros[j].tem_v10) comV10.push(out.registros[j])
    }
    out.registros_com_v10 = comV10.length
    out.aviso =
      comV10.length > 1
        ? 'Ha mais de um registro com o texto v10 — isso e duplicidade.'
        : comV10.length === 1
          ? 'So um registro tem o texto v10.'
          : 'NENHUM registro tem o texto v10: o motor esta lendo outro texto.'

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
