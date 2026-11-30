// 0026_restore_golden_version_v2.js — NEUTRALIZADA em 30/11/2026
// PERIGOSA SE REATIVADA: fazia DELETE em `cadences` e regravava 10 cadências
// antigas do Villa dos Açores — apagaria as cadências atuais da Bia.
// Reentrava na fila a cada deploy travando o apply. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
