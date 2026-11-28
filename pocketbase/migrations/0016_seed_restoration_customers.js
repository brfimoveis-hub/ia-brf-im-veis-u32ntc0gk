// ============================================================================
// 0016_seed_restoration_customers — NEUTRALIZADA (28/11/2026)
//
// O corpo original inseria contatos de demonstração ("Mauro Silva" com
// mauro@example.com, "Ana Costa") na coleção `customers` da base real.
// Risco: contatos fictícios entram na régua de cadência e o sistema passa a
// tentar disparar para eles. PENDING nesta instância.
//
// Agora: no-op.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0016] neutralizada: nenhum contato fictício inserido.')
  },
  (app) => {
    // no-op
  },
)
