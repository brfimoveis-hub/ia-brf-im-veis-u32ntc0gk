// 0020_update_villa_cadences.js — NEUTRALIZADA em 30/11/2026
// Reentrava na fila a cada deploy com número novo, enchendo a fila e fazendo o
// apply estourar o limite de ~2 min — o Skip então recusava implantar hooks.
// A produção já está no estado desejado. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
