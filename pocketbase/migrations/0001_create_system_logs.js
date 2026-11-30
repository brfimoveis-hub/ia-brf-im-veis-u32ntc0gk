// ============================================================================
// 0001_create_system_logs.js — NEUTRALIZADA em 30/11/2026
//
// MOTIVO: este arquivo estava reentrando na fila de migrations a cada deploy
// com um número novo, enquanto o registro já aplicado nunca é reconhecido como
// o mesmo. Os 84 arquivos da faixa 0001-0063 têm esse problema: a fila enchia,
// o apply tentava rodar tudo numa transação com limite de ~2 minutos, estourava
// e NADA era aplicado — o Skip então recusava implantar hooks novos, e as
// correções da Bia ficavam paradas.
//
// A base de produção já contém tudo o que este arquivo produziria (verificado
// coleção por coleção em 30/11/2026).
//
// NÃO REVERTER: reintroduz o bloqueio de deploy.
// ============================================================================
migrate(
  (app) => {
    // neutralizada
  },
  (app) => {
    // rollback: nada a reverter.
  },
)
