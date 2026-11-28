// ============================================================================
// 0007_seed_conversations — NEUTRALIZADA (28/11/2026)
//
// O corpo original pegava os 3 primeiros clientes da base REAL e gravava neles
// uma conversa fictícia de demonstração ("Temos três planos principais: Básico,
// Pro e Enterprise. O plano Básico começa em R$99/mês") com sender 'user'/'ai'.
//
// Risco: polui o histórico de clientes reais com diálogo falso, que o motor da
// Bia lê como contexto ao responder — ela passaria a "lembrar" de uma conversa
// que nunca existiu. PENDING nesta instância.
//
// Agora: no-op.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0007] neutralizada: nenhuma conversa fictícia gravada em cliente real.')
  },
  (app) => {
    // no-op
  },
)
