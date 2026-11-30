// NEUTRALIZADA 30/11/2026 — reentrava na fila a cada deploy, estourando o apply. Produção já no estado desejado. NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
