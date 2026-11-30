// 0012_update_users_ai_instructions_max.js — NEUTRALIZADA em 30/11/2026
// Estava reentrando na fila de migrations a cada deploy com número novo,
// enquanto o registro já aplicado nunca é reconhecido como o mesmo. Os 84
// arquivos da faixa 0001-0063 têm esse problema: a fila enchia, o apply
// estourava o limite de ~2 minutos e NADA era aplicado — o Skip recusava
// implantar hooks novos e as correções da Bia ficavam paradas.
// A produção já contém o que este arquivo produziria (verificado em 30/11/2026).
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
