// ============================================================================
// 0004_seed_google_contacts — NEUTRALIZADA (28/11/2026)
//
// O corpo original inseria contatos da agenda pessoal do dono como LEADS no
// CRM real: "(Allure 625) Marcus" (+55 48 99953-5711) e "(Malu) Maria Luiza
// (Facul)" (999309855), com tags de myContacts.
//
// Risco real: são contatos pessoais, não leads de imóvel. Entrando na base,
// a régua de cadência passa a mandá-los para a retomada de imóveis. PENDING
// nesta instância.
//
// Agora: no-op.
// ============================================================================
migrate(
  (app) => {
    console.log('[MIGRATION_0004] neutralizada: nenhum contato pessoal inserido como lead.')
  },
  (app) => {
    // no-op
  },
)
