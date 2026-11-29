// ============================================================================
// 0026_restore_golden_version_v2 — NEUTRALIZADA (29/11/2026)
//
// O corpo original fazia duas coisas destrutivas na base REAL:
//
//   1. DELETE FROM cadences WHERE user_id = {:userId}
//      — apagava TODAS as cadências do usuário dono.
//   2. Regravava 10 cadências "golden" antigas do Villa dos Açores (D0..D9)
//      — texto de 2024, preços do ano passado ("R$ 4.930,77/m²"), promessas
//      de bônus ("armários de cozinha").
//   3. Sobrescrevia credenciais uazapi fixas no código.
//
// Por que neutralizar: as cadências aposentadas voltariam ao prompt do motor
// como instruções concorrentes à Constituição BIA v7, exatamente o conflito que
// gerava respostas fora do padrão. E o DELETE apagaria as cadências atuais.
// Esta migration está PENDING nesta instância: rodaria no próximo lote.
//
// Agora: no-op. Nenhuma cadência é apagada ou recriada.
// ============================================================================
migrate(
  (app) => {
    try {
      const existentes = app.findRecordsByFilter('cadences', '', '-created', 1, 0)
      console.log(
        '[MIGRATION_0026] neutralizada: nenhuma cadência apagada ou recriada (amostra lida: ' +
          (existentes ? existentes.length : 0) +
          ').',
      )
    } catch (_) {}
  },
  (app) => {
    // no-op
  },
)
