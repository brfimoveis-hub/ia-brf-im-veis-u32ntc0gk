// 0021_update_cadences.js — NEUTRALIZADA em 30/11/2026
// Reentrava na fila a cada deploy com número novo, fazendo o apply estourar o
// limite de ~2 min — o Skip então recusava implantar hooks novos.
// A produção já está no estado desejado. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
