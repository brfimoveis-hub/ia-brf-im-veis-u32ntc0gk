// 0020_seed_bia_credentials.js — NEUTRALIZADA em 30/11/2026
// Reentrava na fila a cada deploy com número novo; a fila enchia, o apply
// estourava o limite de ~2 min e NADA era aplicado — bloqueando a implantação
// de hooks. Produção já contém o estado desejado. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
