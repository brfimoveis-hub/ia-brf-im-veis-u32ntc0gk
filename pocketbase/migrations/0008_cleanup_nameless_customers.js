// ============================================================================
// 0008_cleanup_nameless_customers — NEUTRALIZADA (28/11/2026)
//
// O corpo original executava, cru, na base REAL:
//
//     DELETE FROM customers WHERE name IS NULL OR TRIM(name) = ''
//
// Isso apaga contatos reais de lead que ainda não tiveram o nome preenchido —
// situação normal em lead de anúncio/Instagram que chega antes do cadastro.
// A migration está PENDING nesta instância e seria executada no próximo lote
// de migrations bem-sucedido, sem qualquer chance de desfazer (o "down" do
// original admitia: "não é possível restaurar sem backup").
//
// Agora: no-op com registro. Limpeza de cadastro deve ser feita por decisão
// humana no painel, nunca por migration automática.
// ============================================================================
migrate(
  (app) => {
    try {
      const total = app.findRecordsByFilter('customers', '', '-created', 1, 0)
      console.log(
        '[MIGRATION_0008] neutralizada: nenhum cliente apagado. Registros preservados (amostra lida: ' +
          (total ? total.length : 0) +
          ').',
      )
    } catch (_) {}
  },
  (app) => {
    // no-op
  },
)
