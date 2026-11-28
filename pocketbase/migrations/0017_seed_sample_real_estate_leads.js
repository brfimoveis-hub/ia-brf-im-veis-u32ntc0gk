// ============================================================================
// 0017_seed_sample_real_estate_leads — NEUTRALIZADA (28/11/2026)
//
// O corpo original inseria 10 leads fictícios ("source: Sample Data") na base
// real: Ricardo Almeida, Beatriz Santos, Marcos Oliveira, Fernanda Lima,
// Juliana Costa, Roberto Souza, Camila Duarte, André Ferreira, Patrícia Mendes,
// Lucas Rocha — com telefones inventados (11987654321 etc.).
//
// Risco concreto: esses contatos entram na régua de cadência e o sistema passa
// a disparar mensagens para números que não existem, derrubando a qualidade do
// número oficial no WhatsApp. PENDING nesta instância.
//
// Agora: no-op.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0017] neutralizada: nenhum lead de exemplo inserido na base real.')
  },
  (app) => {
    // no-op
  },
)
