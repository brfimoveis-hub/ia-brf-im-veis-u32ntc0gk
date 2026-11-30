// NEUTRALIZADA 30/11/2026 — reentrava na fila a cada deploy, estourando o apply
// de ~2 min e bloqueando a implantação de hooks. Produção já no estado desejado.
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
