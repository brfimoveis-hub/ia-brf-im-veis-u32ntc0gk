// 0016_seed_restoration_customers.js — NEUTRALIZADA em 30/11/2026
//
// PERIGOSA SE REATIVADA: inseria contatos de teste na base real
// (ex.: "Mauro Silva" / mauro@example.com).
//
// MOTIVO DA NEUTRALIZAÇÃO: este arquivo estava reentrando na fila a cada
// deploy com número novo; os 84 arquivos da faixa 0001-0063 têm esse
// problema. A fila enchia, o apply estourava o limite de ~2 minutos e NADA era
// aplicado — o Skip recusava implantar hooks novos e as correções ficavam
// paradas.
//
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
