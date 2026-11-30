// 0025_restore_golden_version.js — NEUTRALIZADA em 30/11/2026
// PERIGOSA SE REATIVADA: sobrescrevia as cadências atuais com uma versão
// "golden" antiga (preços e bônus desatualizados), desfazendo ajustes reais.
// Reentrava na fila a cada deploy travando o apply. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
