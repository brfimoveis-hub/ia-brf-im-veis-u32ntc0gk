// Trilha "Como a Bia pensa" (v0.0.2024): mantém o índice idx_system_logs_type_created
// (type, created DESC) criado pela 1766400008 — a leitura do painel usa
// getList(1, 10, { filter: "type = 'bia_trilha'", sort: '-created' }) e NUNCA
// varre a coleção (lição do incidente de 06.000 clientes). Leitura complementar
// das últimas conversas por (customer_id, created): mantém o índice já existente
// idx_conversations_customer_created, recriado idempotente e tolerante a falha.
migrate(
  (app) => {
    var stmts = [
      'CREATE INDEX IF NOT EXISTS idx_system_logs_type_created ON system_logs (type, created DESC)',
      'CREATE INDEX IF NOT EXISTS idx_conversations_customer_created ON conversations (customer_id, created DESC)',
    ]
    for (var i = 0; i < stmts.length; i++) {
      try {
        app.db().newQuery(stmts[i]).execute()
      } catch (e) {
        console.warn('[MIGRATION] bia_trilha indexes: ' + (e && e.message ? e.message : String(e)))
      }
    }
  },
  (app) => {
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_conversations_customer_created').execute()
    } catch (_) {}
    // idx_system_logs_type_created tem dono próprio (1766400008)
  },
)
