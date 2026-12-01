// SONDA — o loop de autoaperfeicoamento esta funcionando?
// GET /backend/v1/bia/loop?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/loop', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = {}

  // 1) bia_maestro_insights — o ciclo produziu algo?
  try {
    var todos = $app.findRecordsByFilter('bia_maestro_insights', '', '-created', 30, 0)
    out.insights_total_amostra = todos.length
    var porStatus = {}
    var ultimos = []
    for (var i = 0; i < todos.length; i++) {
      var st = todos[i].getString('status') || '(vazio)'
      porStatus[st] = (porStatus[st] || 0) + 1
      if (ultimos.length < 4) {
        ultimos.push({
          ciclo: todos[i].getString('ciclo'),
          status: st,
          criado: String(todos[i].getString('created')).substring(0, 16),
          resumo: String(todos[i].getString('resumo') || '').substring(0, 260),
          learnings: String(todos[i].getString('learnings') || '').substring(0, 400),
          error: String(todos[i].getString('error') || '').substring(0, 200),
        })
      }
    }
    out.insights_por_status = porStatus
    out.insights_ultimos = ultimos
  } catch (ex) {
    out.erro_insights = String(ex).substring(0, 150)
  }

  // 2) bia_learnings ativos — orcamento das licoes vivas
  try {
    var ls = $app.findRecordsByFilter('bia_learnings', 'is_active = true', '-priority', 100, 0)
    out.learnings_ativos = ls.length
    var soma = 0
    var lista = []
    for (var j = 0; j < ls.length; j++) {
      var rt = String(ls[j].getString('rule_text') || '')
      soma += rt.length
      lista.push({
        titulo: String(ls[j].getString('title') || '').substring(0, 70),
        prio: ls[j].getInt('priority'),
        chars: rt.length,
        tipo: ls[j].getString('learning_type'),
        origem: ls[j].getString('origin'),
        status: ls[j].getString('status'),
      })
    }
    out.learnings_chars_total = soma
    out.learnings_lista = lista
  } catch (ex2) {
    out.erro_learnings = String(ex2).substring(0, 150)
  }

  // 3) perfil maestro dos clientes — foi enriquecido?
  try {
    var cs = $app.findRecordsByFilter('customers', 'maestro_updated_at != ""', '-updated', 5, 0)
    out.clientes_com_perfil_maestro = cs.length
    var amostra = []
    for (var k = 0; k < cs.length && k < 3; k++) {
      amostra.push({
        nome: cs[k].getString('name'),
        temperatura: cs[k].getString('maestro_temperature'),
        interesse: String(cs[k].getString('maestro_interest') || '').substring(0, 120),
        precisa_humano: cs[k].getBool('maestro_needs_human'),
        atualizado: String(cs[k].getString('maestro_updated_at')).substring(0, 16),
      })
    }
    out.maestro_amostra = amostra
  } catch (ex3) {
    out.erro_maestro = String(ex3).substring(0, 150)
  }

  // 4) quantos clientes tem perfil estruturado
  try {
    var comProfile = $app.findRecordsByFilter(
      'customers',
      'lead_profile_json != null && lead_profile_json != ""',
      '-updated',
      5,
      0,
    )
    out.clientes_com_lead_profile_json = comProfile.length
    if (comProfile.length) {
      out.exemplo_profile = String(comProfile[0].getString('lead_profile_json') || '').substring(
        0,
        250,
      )
    }
  } catch (ex4) {
    out.erro_profile = String(ex4).substring(0, 150)
  }

  return e.json(200, out)
})
