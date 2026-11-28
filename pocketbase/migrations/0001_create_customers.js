// ============================================================================
// 0001_create_customers — IDEMPOTENTE (corrigido 28/11/2026)
//
// Antes esta migration fazia `new Collection({name:'customers'})` e
// `app.save()`. Como a coleção `customers` já existe nesta instância, o save
// falhava com "Collection name must be unique (case insensitive)" em TODA
// aplicação. Isso mantinha `qa.integrations` vermelho e mascarava erros reais
// (foi por isso que várias falhas de hook demoraram a aparecer).
//
// Agora: se a coleção existe, apenas garante que os campos esperados existam,
// sem recriar nem apagar nada. Em banco novo, cria como antes.
// ============================================================================
migrate(
  (app) => {
    let collection = null
    // findCollectionByNameOrId é case-sensitive: tenta as duas grafias.
    try {
      collection = app.findCollectionByNameOrId('customers')
    } catch (_) {
      try {
        collection = app.findCollectionByNameOrId('Customers')
      } catch (_) {
        collection = null
      }
    }

    if (collection) {
      // Já existe: só completa campos ausentes (idempotente, sem recriar).
      const desejados = [
        { name: 'name', type: 'text' },
        { name: 'email', type: 'email' },
        { name: 'phone', type: 'text' },
        { name: 'status', type: 'text' },
        { name: 'notes', type: 'text' },
        { name: 'tags', type: 'json' },
      ]
      let alterou = false
      for (let i = 0; i < desejados.length; i++) {
        const d = desejados[i]
        let tem = false
        try {
          tem = !!collection.fields.getByName(d.name)
        } catch (_) {
          tem = false
        }
        if (!tem) {
          try {
            if (d.type === 'json') collection.fields.add(new JSONField({ name: d.name }))
            else if (d.type === 'email') collection.fields.add(new EmailField({ name: d.name }))
            else collection.fields.add(new TextField({ name: d.name }))
            alterou = true
          } catch (_) {}
        }
      }
      if (alterou) app.save(collection)
      return
    }

    const nova = new Collection({
      name: 'customers',
      type: 'base',
      listRule: "@request.auth.id != '' && user_id = @request.auth.id",
      viewRule: "@request.auth.id != '' && user_id = @request.auth.id",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != '' && user_id = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user_id = @request.auth.id",
      fields: [
        {
          name: 'user_id',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'name', type: 'text', required: true },
        { name: 'email', type: 'email' },
        { name: 'phone', type: 'text' },
        { name: 'status', type: 'text', required: true },
        { name: 'notes', type: 'text' },
        { name: 'tags', type: 'json' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_customers_user_id ON customers (user_id)',
        'CREATE INDEX idx_customers_status ON customers (status)',
      ],
    })
    app.save(nova)
  },
  (app) => {
    // Down: não apaga a coleção de dados reais — apenas não faz nada.
    // Apagar `customers` destruiria a base de leads; a reversão fica no-op
    // deliberadamente.
  },
)
