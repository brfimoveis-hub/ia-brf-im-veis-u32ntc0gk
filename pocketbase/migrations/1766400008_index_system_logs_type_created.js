// Índice para as varreduras de system_logs por tipo (whatsapp-send-stats,
// phone-audit, ebook-resend/audit fazem múltiplos scans por type + created).
// Sem este índice, cada scan vira full table scan e satura a JSVM — a query de
// conversas da tela de atendimentos então bate no timeout e a tela aparece VAZIA.
migrate(
  (app) => {
    try {
      app
        .db()
        .newQuery(
          'CREATE INDEX IF NOT EXISTS idx_system_logs_type_created ON system_logs (type, created DESC)',
        )
        .execute()
    } catch (e) {
      console.warn('[MIGRATION] idx_system_logs_type_created:', e.message)
    }
  },
  (app) => {
    try {
      app.db().newQuery('DROP INDEX IF EXISTS idx_system_logs_type_created').execute()
    } catch (_) {}
  },
)
