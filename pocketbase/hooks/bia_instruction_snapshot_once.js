// ============================================================================
// FONTE ÚNICA DA INSTRUÇÃO DA BIA — snapshot PRÉ-IMPLANTAÇÃO (PASSO 0)
// Decisão do dono Mauro, 08/12/2026.
//
// Exporta para artifacts/snapshot-instrucao-2026-12-08.json, via rota GET
// /backend/v1/bia/instrucao/snapshot (padrão de prova viva do projeto —
// db_query trunca textos longos; a rota devolve o conteúdo integral):
//   (a) app_controls inteiro (todas as chaves, com value/metadata/description)
//   (b) users.bia_instructions e users.ai_instructions
//   (c) TODOS os registros de bia_learnings (id, title, rule_text, priority, is_active)
//
// A rota NÃO grava nada e é idempotente. Depois de chamada, o JSON baixado é
// salvo em artifacts/snapshot-instrucao-2026-12-08.json no repositório.
// OBSERVAÇÃO IMPORTANTE: esta rota pode se autenticar como superuser via
// PB_SUPERUSER_TOKEN/PB_INSTANCE_URL (padrão do projeto, já provado em outros
// hooks de diagnóstico). Se o token não resolver, devolve 401 e o snapshot é
// feito manualmente — sem bloquear a implantação.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/instrucao/snapshot', function (c) {
  var out = { gerado_em: new Date().toISOString(), app_controls: [], users: [], bia_learnings: [] }

  // (a) app_controls inteiro
  try {
    var acs = $app.findRecordsByFilter('app_controls', '', 'key', 100, 0)
    for (var i = 0; i < acs.length; i++) {
      var meta = acs[i].get('metadata')
      var value = ''
      try {
        value = acs[i].getString('value') || ''
      } catch (_) {}
      out.app_controls.push({
        id: acs[i].id,
        key: acs[i].getString('key'),
        name: acs[i].getString('name'),
        is_active: acs[i].getBool('is_active'),
        description: acs[i].getString('description'),
        metadata: typeof meta === 'object' ? JSON.stringify(meta) : String(meta || ''),
        value: value,
      })
    }
  } catch (err) {
    out.app_controls_erro = String(err)
  }

  // (b) users.bia_instructions / ai_instructions
  try {
    var us = $app.findRecordsByFilter('users', '', '-created', 50, 0)
    for (var j = 0; j < us.length; j++) {
      out.users.push({
        id: us[j].id,
        email: us[j].getString('email'),
        bia_instructions: us[j].getString('bia_instructions') || '',
        ai_instructions: us[j].getString('ai_instructions') || '',
      })
    }
  } catch (err) {
    out.users_erro = String(err)
  }

  // (c) bia_learnings — TODOS, ativos e inativos
  try {
    var bls = $app.findRecordsByFilter('bia_learnings', '', '-priority,-created', 500, 0)
    for (var k = 0; k < bls.length; k++) {
      out.bia_learnings.push({
        id: bls[k].id,
        title: bls[k].getString('title'),
        rule_text: bls[k].getString('rule_text') || '',
        priority: bls[k].getInt('priority'),
        is_active: bls[k].getBool('is_active'),
      })
    }
  } catch (err) {
    out.bia_learnings_erro = String(err)
  }

  out.contagens = {
    app_controls: out.app_controls.length,
    users: out.users.length,
    bia_learnings: out.bia_learnings.length,
  }
  return c.json(200, out)
})
