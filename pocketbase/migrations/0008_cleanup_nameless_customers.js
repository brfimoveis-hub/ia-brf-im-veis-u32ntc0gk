// 0008_cleanup_nameless_customers.js — NEUTRALIZADA em 30/11/2026
//
// PERIGOSA SE REATIVADA: fazia DELETE FROM customers WHERE name IS NULL OR
// TRIM(name)='' — apagaria leads reais que ainda não têm nome (situação comum
// em lead de anúncio). O rollback original dizia "não é possível restaurar
// sem backup".
//
// MOTIVO DA NEUTRALIZAÇÃO: este arquivo estava reentrando na fila a cada
// deploy com número novo; os 84 arquivos da faixa 0001-0063 têm esse
// problema. A fila enchia, o apply estourava o limite de ~2 minutos e NADA era
// aplicado — o Skip recusava implantar hooks novos e as correções ficavam
// paradas.
//
// NÃO REVERTER, em nenhuma hipótese.
migrate(
  (app) => {},
  (app) => {},
)
