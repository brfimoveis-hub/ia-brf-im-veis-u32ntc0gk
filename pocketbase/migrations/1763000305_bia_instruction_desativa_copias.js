/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// FONTE ÚNICA DA INSTRUÇÃO DA BIA — DESATIVAR CÓPIAS (PASSO 4, 08/12/2026)
//
// Desativa (sem apagar NADA):
//   - users.bia_instructions  -> substituído por ponteiro de 3 linhas apontando
//     para app_controls.bia_instruction_canonica (o texto original fica no
//     snapshot artifacts/snapshot-instrucao-2026-12-08.json).
//   - bia_learnings oxn4280sma7d888 (Constituição v10) -> is_active=false,
//     rule_text preservado integralmente.
// Demais regras do caderno (bia_learnings) NÃO são tocadas.
// ============================================================================
migrate(
  (app) => {
    // ---- users.bia_instructions -> ponteiro ----
    try {
      const users = app.findRecordsByFilter('users', "bia_instructions != ''", '-updated', 50, 0)
      for (let i = 0; i < users.length; i++) {
        const txt = users[i].getString('bia_instructions') || ''
        if (txt.indexOf('bia_instruction_canonica') !== -1) continue // já é ponteiro
        users[i].set(
          'bia_instructions',
          'A instrução canônica está em app_controls.bia_instruction_canonica. Este campo NÃO é fonte de instrução.',
        )
        app.saveNoValidate(users[i])
        console.log(
          '[BIA_INSTRUCAO] users.bia_instructions virou ponteiro (user ' + users[i].id + ')',
        )
      }
    } catch (e) {
      console.warn('[BIA_INSTRUCAO] fallback users não ajustado: ' + String(e))
    }

    // ---- Constituição v10 no caderno: is_active=false, texto preservado ----
    try {
      const rec = app.findRecordById('bia_learnings', 'oxn4280sma7d888')
      if (rec && rec.getBool('is_active')) {
        rec.set('is_active', false)
        app.saveNoValidate(rec)
        console.log(
          '[BIA_INSTRUCAO] bia_learnings oxn4280sma7d888 (Constituição v10) desativado — rule_text preservado',
        )
      }
    } catch (e) {
      console.warn('[BIA_INSTRUCAO] Constituição v10 não desativada: ' + String(e))
    }
  },
  (app) => {
    // Down: nada reversível aqui sem restaurar o texto antigo (está no snapshot).
    // A cópia da v10 volta a ficar ativa; o ponteiro de users permanece.
    try {
      const rec = app.findRecordById('bia_learnings', 'oxn4280sma7d888')
      if (rec) rec.set('is_active', true)
      app.saveNoValidate(rec)
    } catch (_) {}
  },
)
