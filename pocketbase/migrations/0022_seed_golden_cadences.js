// 0022_seed_golden_cadences.js — NEUTRALIZADA em 30/11/2026
// Reentrava na fila a cada deploy, fazendo o apply estourar o limite de ~2 min
// e bloqueando a implantação de hooks. A produção já tem as cadências corretas
// (Texto Único v7). NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
