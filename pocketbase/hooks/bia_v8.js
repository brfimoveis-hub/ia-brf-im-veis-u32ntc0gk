// ============================================================================
// @deprecated 08/12/2026 — FONTE ÚNICA DA INSTRUÇÃO DA BIA (decisão do dono)
// ============================================================================
// A constituição NÃO é mais gravada aqui. A fonte única é
// app_controls.bia_instruction_canonica (texto integral + metadata
// {version, checksum, updated_by}); todos os leitores (ai_auto_reply.js,
// cron_bia_persistence.js) leem dela, com fallback 30 dias.
//
// Este instalador v8 está DESATIVADO e não grava instrução em campo nenhum.
// Manter descomentado nada aqui: os handlers continuam registrados mas
// retornam erro 410 sem alterar registro (guarda de gravação da fonte única).
// ============================================================================
routerAdd('GET', '/backend/v1/bia/v8/instalar', (e) => {
  return e.json(410, {
    ok: false,
    desativado: true,
    motivo:
      'FONTE ÚNICA DA INSTRUÇÃO (dono, 08/12/2026): a instrução da Bia vive em app_controls.bia_instruction_canonica. Este instalador v8 está desativado e não grava mais instrução.',
    onde_editar: 'painel -> /configuracoes (ou banco app_controls, key bia_instruction_canonica)',
  })
})
