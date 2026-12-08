// ===========================================================================
// @deprecated 08/12/2026 — FONTE ÚNICA DA INSTRUÇÃO DA BIA (decisão do dono)
// ===========================================================================
// A regra "PREÇO — SEMPRE A TABELA VIGENTE" já está integrada ao texto
// canônico (app_controls.bia_instruction_canonica). Este instalador está
// DESATIVADO e não grava mais em users.bia_instructions nem
// bia_learnings.rule_text — guarda de gravação da fonte única (retorna 410
// sem alterar registro).
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/regra/preco', (e) => {
  return e.json(410, {
    ok: false,
    desativado: true,
    motivo:
      'FONTE ÚNICA DA INSTRUÇÃO (dono, 08/12/2026): a instrução da Bia vive em app_controls.bia_instruction_canonica. Este instalador está desativado e não grava mais instrução.',
    onde_editar: 'painel -> /configuracoes (ou banco app_controls, key bia_instruction_canonica)',
  })
})
