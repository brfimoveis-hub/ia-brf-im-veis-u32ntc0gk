// 0036_seed_customers.js — NEUTRALIZADA em 30/11/2026
// PERIGOSA SE REATIVADA: inseriria 5 leads fictícios com telefones inventados
// (João Silva, Maria Oliveira, Ricardo Santos, Ana Costa, Carlos Souza) na
// base real, gerando disparos para números inexistentes.
// Reentrava na fila a cada deploy travando o apply. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
