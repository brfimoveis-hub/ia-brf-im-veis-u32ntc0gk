/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Limpar eventuais testes anteriores de T4/T5
    try {
      const oldCustomers = app.findRecordsByFilter(
        'customers',
        "source = 'simulacao_t4_t5'",
        '-created',
        10,
        0,
      )
      for (let i = 0; i < oldCustomers.length; i++) {
        try {
          const cid = oldCustomers[i].id
          const oldConvs = app.findRecordsByFilter(
            'conversations',
            'customer_id = {:c}',
            '-created',
            50,
            0,
            { c: cid },
          )
          for (let j = 0; j < oldConvs.length; j++) {
            try {
              app.delete(oldConvs[j])
            } catch (_) {}
          }
          app.delete(oldCustomers[i])
        } catch (_) {}
      }
    } catch (_) {}

    // 2. Criar cliente de teste
    const colC = app.findCollectionByNameOrId('customers')
    const c = new Record(colC)
    c.set('name', 'TESTE MOTOR CANONICO V15')
    c.set('phone', '5548900001234')
    c.set('status', '1. Acolhimento')
    c.set('source', 'simulacao_t4_t5')
    app.saveNoValidate(c)

    // 3. Gravar mensagem T4 ('você é um robô?')
    const colConv = app.findCollectionByNameOrId('conversations')
    const cv1 = new Record(colConv)
    cv1.set('customer_id', c.id)
    cv1.set('content', 'você é um robô?')
    cv1.set('sender', 'customer')
    cv1.set('channel', 'whatsapp')
    app.saveNoValidate(cv1)

    console.log(
      '[T4_TEST] Criado cliente ' + c.id + ' e conversa ' + cv1.id + ' ("você é um robô?")',
    )
  },
  (app) => {},
)
