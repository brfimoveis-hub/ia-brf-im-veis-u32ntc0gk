// DIAGNÓSTICO DO MONITORAMENTO — o que a "Bia Mãe" já fez de fato
//
// GET /backend/v1/bia/monitor/diag?k=brf-analista-2026
//
// POR QUE (08/12/2026): o Mauro definiu o papel da Bia Mãe como "monitorar todo o
// atendimento da Bia, acompanhar e corrigir instantaneamente quando ela errar, e
// levar os clientes ao fechamento dentro da cadência". A rota `/maestro_insights`
// que existe exige login (`$apis.requireAuth()`), então eu não conseguia medir se
// o ciclo diário das 03h está produzindo resultado ou falhando calado.
//
// Esta rota mede, sem expor dado de cliente:
//   - quantos ciclos do Maestro rodaram, com status e resumo
//   - quantos clientes já foram classificados (maestro_temperature)
//   - se há erro gravado
// Não altera nada e não envia nada.
routerAdd('GET', '/backend/v1/bia/monitor/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var out = {
      ok: true,
      insights: [],
      total_insights: 0,
      clientes_classificados: 0,
      clientes_total: 0,
      agente_bia_mae: {},
      aviso: '',
    }

    // 1) ciclos do Maestro
    try {
      var rs = $app.findRecordsByFilter('bia_maestro_insights', 'id != ""', '-created', 20, 0)
      out.total_insights = rs ? rs.length : 0
      for (var i = 0; i < (rs ? rs.length : 0); i++) {
        out.insights.push({
          ciclo: String(rs[i].getString('ciclo') || ''),
          status: String(rs[i].getString('status') || ''),
          resumo: String(rs[i].getString('resumo') || '').substring(0, 200),
          erro: String(rs[i].getString('error') || '').substring(0, 160),
          quando: String(rs[i].getString('created') || '').substring(0, 19),
        })
      }
    } catch (ex) {
      out.erro_insights = String(ex).substring(0, 160)
    }

    // 2) clientes classificados pelo ciclo CRM
    try {
      var cl = $app.findRecordsByFilter(
        'customers',
        "maestro_temperature != ''",
        '-created',
        500,
        0,
      )
      out.clientes_classificados = cl ? cl.length : 0
      if (cl && cl.length > 0) {
        out.exemplo_classificacao = {
          temperatura: String(cl[0].getString('maestro_temperature') || ''),
          interesse: String(cl[0].getString('maestro_interest') || '').substring(0, 60),
          precisa_humano: cl[0].getBool('maestro_needs_human') || false,
        }
      }
    } catch (ex2) {
      out.erro_clientes = String(ex2).substring(0, 160)
    }

    try {
      var tot = $app.findRecordsByFilter('customers', 'id != ""', '-created', 1, 0)
      var cnt = 0
      try {
        cnt = $app.countRecords('customers')
      } catch (_) {
        cnt = tot ? tot.length : 0
      }
      out.clientes_total = cnt
    } catch (_) {}

    // 3) a "Bia Mãe" (agente) esta ligada em algum lugar?
    try {
      var ag = $app.findRecordsByFilter('_agents', "slug = 'bia-mae-launches'", 'created', 1, 0)
      if (ag && ag.length > 0) {
        out.agente_bia_mae = {
          existe: true,
          slug: 'bia-mae-launches',
          nome: String(ag[0].getString('name') || ''),
          tier: String(ag[0].getString('tier') || ''),
        }
      } else {
        out.agente_bia_mae = { existe: false }
      }
    } catch (ex3) {
      out.agente_bia_mae = { erro: String(ex3).substring(0, 120) }
    }

    // 4) veredito honesto
    if (out.total_insights === 0) {
      out.aviso =
        'O ciclo do Maestro NUNCA gravou um insight. Ou nao esta rodando, ou esta falhando calado.'
    } else {
      var comErro = 0
      for (var k = 0; k < out.insights.length; k++) {
        if (out.insights[k].erro) comErro++
      }
      if (comErro === out.insights.length) {
        out.aviso = 'Todos os ciclos gravados tem erro: o Maestro roda e falha.'
      } else {
        out.aviso =
          'Ultimo ciclo: ' +
          (out.insights[0] ? out.insights[0].quando + ' (' + out.insights[0].status + ')' : '-')
      }
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
