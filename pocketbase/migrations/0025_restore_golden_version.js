// ============================================================================
// 0025_restore_golden_version — NEUTRALIZADA (29/11/2026)
//
// O corpo original regravava 10 cadências "golden" antigas do Villa dos Açores
// (D0 a D9, em inglês, com valores de 2024 como "R$ 4.930,77/m²") e
// reescrevia as credenciais uazapi do usuário.
//
// Por que neutralizar: essas cadências aposentadas foram substituídas pela
// Constituição BIA v7 e pela régua de D+1/D+3/D+7/D+14. Elas voltariam a
// entrar no prompt do motor como instruções concorrentes — exatamente o tipo
// de conflito que fazia a Bia responder fora do padrão. Também reintroduziriam
// credenciais fixas no código.
//
// Agora: no-op.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0025] neutralizada: cadências golden antigas não reintroduzidas.')
  },
  (app) => {
    // no-op
  },
)
