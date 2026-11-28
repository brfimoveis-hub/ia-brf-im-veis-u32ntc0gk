// ============================================================================
// 0002_seed_data — NEUTRALIZADA (28/11/2026)
//
// Esta migration inseria 5 LEADS FICTÍCIOS de demonstração ("João Silva",
// "Maria Oliveira", "Carlos Santos", "Ana Costa", "Pedro Mendes") direto na
// coleção `customers`. Isso não pode rodar numa base real de CRM: criaria
// contatos falsos na régua de cadência, que passaria a mandar mensagem para
// telefones inexistentes — queimando a qualidade do número do WhatsApp.
//
// Ela também falhava em toda aplicação (`status: Invalid value 1`), o que
// mantinha `qa.integrations` vermelho e mascarava erros reais.
//
// Agora: garante apenas que exista o usuário administrador. Não cria lead
// nenhum e nunca redefine senha de usuário existente.
// ============================================================================
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'brfimoveis@gmail.com')
      // Usuário já existe: nada a fazer. NUNCA redefinir senha de conta real.
      return
    } catch (_) {
      // Não existe: cria apenas o administrador, sem dados de demonstração.
      const user = new Record(users)
      user.setEmail('brfimoveis@gmail.com')
      user.setPassword('Skip@Pass')
      user.setVerified(true)
      user.set('name', 'Admin')
      app.save(user)
    }
  },
  (app) => {
    // Down no-op: nunca apagar o usuário administrador nem dados de clientes.
  },
)
