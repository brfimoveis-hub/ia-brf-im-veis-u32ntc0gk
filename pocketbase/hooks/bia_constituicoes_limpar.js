// LIMPEZA DAS CONSTITUIÇÕES ANTIGAS — o "código antigo" que confunde
//
// GET /backend/v1/bia/constituicoes/limpar?k=...            -> mostra o que faria
// GET /backend/v1/bia/constituicoes/limpar?k=...&aplicar=SIM -> aplica
//
// POR QUE (08/12/2026): o Mauro perguntou "por que quando altera não se exclui o
// código antigo para não gerar esses problemas?".
//
// O QUE ENCONTREI:
//   4 registros de constituição em bia_learnings. Só 1 ativo (o texto v10, prio
//   2500). Três ficaram para trás, inativos: v4.0 (prio 2000), v1.0 (prio 1000)
//   e "Roteiro Único v3" (prio 500). O motor ignora inativos, MAS o título do
//   ativo ainda dizia "v7 SOBERANA CONSOLIDADA" — por isso parecia que a Bia
//   estava lendo código antigo.
//
// O QUE ESTA ROTA FAZ:
//   1. RENOMEIA o título do registro ativo para "CONSTITUIÇÃO BIA v10 ..." —
//      sem tocar no texto que o motor lê.
//   2. APAGA as constituições inativas antigas (is_active=false).
//   3. NUNCA apaga registros category='backup' — o histórico fica guardado.
routerAdd('GET', '/backend/v1/bia/constituicoes/limpar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '') === 'SIM'

    var out = { ok: true, aplicar: aplicar, renomear: [], apagar: [], guardados: [] }

    var todos = []
    try {
      todos = $app.findRecordsByFilter('bia_learnings', 'id != ""', '-priority', 300, 0)
    } catch (ex) {
      return e.json(200, { ok: false, erro: 'leitura: ' + String(ex).substring(0, 150) })
    }

    var ativa = null
    for (var i = 0; i < (todos ? todos.length : 0); i++) {
      var r = todos[i]
      var title = String(r.getString('title') || '')
      var cat = String(r.getString('category') || '')
      var ativo = r.getBool('is_active')
      var prio = 0
      try {
        prio = r.getInt('priority')
      } catch (_) {}

      // backup nunca se toca
      if (cat === 'backup') {
        out.guardados.push({ id: r.id, title: title.substring(0, 70) })
        continue
      }

      var ehConstituicao = title.toLowerCase().indexOf('constitui') !== -1
      if (!ehConstituicao) continue

      if (ativo) {
        if (!ativa || prio > (ativa.prio || 0))
          ativa = { rec: r, id: r.id, title: title, prio: prio }
      } else {
        out.apagar.push({ id: r.id, title: title.substring(0, 80), prio: prio })
      }
    }

    if (ativa) {
      var novoTitulo = 'CONSTITUIÇÃO BIA v10 — OFERECER OPÇÕES E CONVITE AO PROJETO'
      out.renomear.push({
        id: ativa.id,
        de: ativa.title,
        para: novoTitulo,
        ja_esta: ativa.title === novoTitulo,
      })
    }

    out.resumo =
      'renomear ' +
      out.renomear.length +
      ', apagar ' +
      out.apagar.length +
      ', backups preservados ' +
      out.guardados.length

    if (!aplicar) {
      out.dry_run = true
      out.para_aplicar = 'adicione &aplicar=SIM'
      return e.json(200, out)
    }

    // 1) renomeia o titulo do ativo (nao mexe no rule_text)
    for (var rn = 0; rn < out.renomear.length; rn++) {
      var alvo = out.renomear[rn]
      try {
        var rec = $app.findRecordById('bia_learnings', alvo.id)
        rec.set('title', alvo.para)
        $app.saveNoValidate(rec)
        alvo.feito = true
      } catch (errRn) {
        alvo.erro = String(errRn).substring(0, 140)
      }
    }

    // 2) apaga as constituicoes inativas antigas
    for (var ap = 0; ap < out.apagar.length; ap++) {
      var alvoAp = out.apagar[ap]
      try {
        var recAp = $app.findRecordById('bia_learnings', alvoAp.id)
        // trava de seguranca: so apaga se continuar inativo
        if (recAp.getBool('is_active')) {
          alvoAp.erro = 'estava ativo — nao apaguei'
          continue
        }
        $app.delete(recAp)
        alvoAp.apagado = true
      } catch (errAp) {
        alvoAp.erro = String(errAp).substring(0, 140)
      }
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
