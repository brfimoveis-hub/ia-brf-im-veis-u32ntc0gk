// ============================================================================
// 0001_create_system_logs — IDEMPOTENTE (corrigido 28/11/2026)
// Mesmo defeito de 0001_create_customers: criava a coleção sem checar se já
// existia, e falhava com "Collection name must be unique" em toda aplicação.
// Agora só cria se faltar; se existir, garante os campos esperados.
// ============================================================================
migrate(
  (app) => {
    let existente = null
    try {
      existente = app.findCollectionByNameOrId('system_logs')
    } catch (_) {
      existente = null
    }

    if (existente) {
      const desejados = [
        { name: 'type', type: 'text' },
        { name: 'message', type: 'text' },
        { name: 'details', type: 'json' },
        { name: 'payload', type: 'json' },
      ]
      let alterou = false
      for (let i = 0; i < desejados.length; i++) {
        const d = desejados[i]
        let tem = false
        try {
          tem = !!existente.fields.getByName(d.name)
        } catch (_) {
          tem = false
        }
        if (!tem) {
          try {
            if (d.type === 'json') existente.fields.add(new JSONField({ name: d.name }))
            else existente.fields.add(new TextField({ name: d.name }))
            alterou = true
          } catch (_) {}
        }
      }
      if (alterou) app.save(existente)
      return
    }

    const collection = new Collection({
      name: 'system_logs',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'user_id',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'type', type: 'text', required: true },
        { name: 'message', type: 'text', required: true },
        { name: 'details', type: 'json', required: false, maxSize: 2000000 },
        { name: 'payload', type: 'json', required: false, maxSize: 2000000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)
  },
  (app) => {
    // Down propositalmente no-op: system_logs guarda a auditoria do sistema.
  },
)
