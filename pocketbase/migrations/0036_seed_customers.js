// ============================================================================
// 0036_seed_customers — NEUTRALIZADA (28/11/2026)
//
// O corpo original inseria 5 LEADS FICTÍCIOS na coleção `customers`:
// "João Silva" (+5511999998888), "Maria Oliveira", "Ricardo Santos",
// "Ana Costa", "Carlos Souza" — telefones inventados.
//
// Numa base real de CRM isso é destrutivo: a régua de cadência passaria a
// mandar mensagens para números inexistentes, o que derruba a qualidade do
// número oficial no WhatsApp (rating GREEN -> vermelho) e pode bloquear o
// envio. A migration está PENDING nesta instância.
//
// Agora: no-op. Demonstração não entra na base de produção.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0036] neutralizada: nenhum lead fictício inserido na base real.')
  },
  (app) => {
    // no-op
  },
)
