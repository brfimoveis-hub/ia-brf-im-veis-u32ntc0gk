// 1764000002_seed_meta_revisao_user.js
// Cria (ou atualiza, se já existir) o usuário dedicado de teste da Meta,
// usado na revisão da permissão business_management do app BRF Imóveis 2.
//
// Idempotente: procura pelo e-mail; cria se não existir, e se existir
// garante nome/verified. A senha provisória fica gravada SOMENTE aqui como
// hash pelo PocketBase — o texto puro jamais entra em log, código ou commit.
// Não altera regras/policies de nenhuma coleção.
migrate(
  (app) => {
    const email = 'meta.revisao@brfimoveis.com.br'
    const senha = 'Brf-Meta#2026-Revisao'

    const rows = app.findRecordsByFilter('users', 'email = "' + email + '"', '', 1, 0)

    let user
    if (rows.length > 0) {
      user = rows[0]
    } else {
      const collection = app.findCollectionByNameOrId('users')
      user = new Record(collection)
    }

    user.set('email', email)
    user.set('name', 'Revisão Meta')
    user.set('password', senha)
    user.set('verified', true)
    app.save(user)

    // Prova: valida a credencial exatamente como o login faria (sem logar a senha).
    app.findAuthRecordByEmail('users', email).validatePassword(senha)

    console.log('meta revisao user ok: ' + user.id)
  },
  (app) => {
    // down: no-op de propósito — não remover registros de produção em replay.
  },
)
