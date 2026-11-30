// 0023_update_bia_instructions_json.js — NEUTRALIZADA em 30/11/2026
// Reentrava na fila a cada deploy, estourando o apply e bloqueando hooks.
// A instrução vigente em produção é a v7 Soberana Consolidada. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
