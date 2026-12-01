/// <reference path="../pb_data/types.d.ts" />
// ============================================================================
// ANTI-SPAM / COMPLIANCE — SKY
// Migração 1763000200
//
// Por que existe:
// O CRM não tem onde registrar "não quero receber". `customers.is_blocked` é um
// booleano genérico, não uma lista de opt-out auditável. Sem isso, uma campanha
// em massa de 5.414 contatos não tem como respeitar quem pediu para sair — que é
// a principal causa de bloqueio de número no WhatsApp.
//
// O que cria:
//  1. `wa_optout`      — lista de exclusão. Consultada ANTES de cada envio.
//  2. `wa_send_ledger` — registro de todo envio de template. Evita mandar duas
//                        vezes ao mesmo número e conta o consumo diário.
//  3. Campos em `remarketing_campaigns` (daily_cap, sent_today, last_send_day,
//     kind) para controlar o lote diário dentro do tier de 250.
//  4. Campos em `remarketing_recipients` (primeiro_nome, motivo_falha,
//     respondeu_em).
//
// ADITIVA E IDEMPOTENTE: não altera customers, conversations, properties nem a
// régua. Cada campo só é adicionado se ainda não existir.
// ============================================================================

migrate(
  (app) => {
    // ---------------------------------------------------------------- opt-out
    const optout = new Collection({
      name: 'wa_optout',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'phone', type: 'text', required: true, max: 20 },
        { name: 'phone_e164', type: 'text', required: false, max: 20 },
        { name: 'nome', type: 'text', required: false, max: 140 },
        {
          name: 'motivo',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: [
            'pediu_sair',
            'denuncia',
            'numero_invalido',
            'nao_tem_whatsapp',
            'manual',
            'bounce',
          ],
        },
        { name: 'origem', type: 'text', required: false, max: 120 },
        { name: 'observacao', type: 'text', required: false, max: 500 },
        { name: 'permanente', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_wa_optout_phone ON wa_optout (phone)'],
    })
    app.save(optout)

    // ---------------------------------------------------------------- ledger
    const ledger = new Collection({
      name: 'wa_send_ledger',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'phone', type: 'text', required: true, max: 20 },
        { name: 'nome_saudacao', type: 'text', required: false, max: 80 },
        { name: 'template_name', type: 'text', required: false, max: 80 },
        { name: 'campanha', type: 'text', required: false, max: 80 },
        {
          name: 'status',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: ['enviado', 'entregue', 'lido', 'falhou', 'bloqueado_optout', 'duplicado'],
        },
        { name: 'wamid', type: 'text', required: false, max: 140 },
        { name: 'erro', type: 'text', required: false, max: 400 },
        { name: 'dia', type: 'text', required: false, max: 10 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: [
        'CREATE INDEX idx_wa_ledger_dia ON wa_send_ledger (dia, status)',
        'CREATE UNIQUE INDEX idx_wa_ledger_phone_tpl ON wa_send_ledger (phone, template_name)',
      ],
    })
    app.save(ledger)

    // ------------------------------------- controle do lote na campanha
    const campaigns = app.findCollectionByNameOrId('remarketing_campaigns')

    function hasField(col, name) {
      try {
        col.fields.getByName(name)
        return true
      } catch (_) {
        return false
      }
    }

    if (!hasField(campaigns, 'daily_cap')) {
      campaigns.fields.add(new NumberField({ name: 'daily_cap', min: 1, max: 250, onlyInt: true }))
    }
    if (!hasField(campaigns, 'sent_today')) {
      campaigns.fields.add(new NumberField({ name: 'sent_today', min: 0, onlyInt: true }))
    }
    if (!hasField(campaigns, 'last_send_day')) {
      campaigns.fields.add(new TextField({ name: 'last_send_day', max: 10 }))
    }
    if (!hasField(campaigns, 'kind')) {
      campaigns.fields.add(
        new SelectField({
          name: 'kind',
          maxSelect: 1,
          values: ['remarketing', 'sky_campanha'],
        }),
      )
    }
    app.save(campaigns)

    // ------------------------------------- marcação no destinatário
    const recips = app.findCollectionByNameOrId('remarketing_recipients')

    if (!hasField(recips, 'primeiro_nome')) {
      recips.fields.add(new TextField({ name: 'primeiro_nome', max: 80 }))
    }
    if (!hasField(recips, 'motivo_falha')) {
      recips.fields.add(new TextField({ name: 'motivo_falha', max: 200 }))
    }
    if (!hasField(recips, 'respondeu_em')) {
      recips.fields.add(new DateField({ name: 'respondeu_em' }))
    }
    app.save(recips)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('wa_optout'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('wa_send_ledger'))
    } catch (_) {}
    try {
      const c = app.findCollectionByNameOrId('remarketing_campaigns')
      const nomes = ['daily_cap', 'sent_today', 'last_send_day', 'kind']
      for (let i = 0; i < nomes.length; i++) {
        try {
          c.fields.removeByName(nomes[i])
        } catch (_) {}
      }
      app.save(c)
    } catch (_) {}
    try {
      const r = app.findCollectionByNameOrId('remarketing_recipients')
      const nomes = ['primeiro_nome', 'motivo_falha', 'respondeu_em']
      for (let i = 0; i < nomes.length; i++) {
        try {
          r.fields.removeByName(nomes[i])
        } catch (_) {}
      }
      app.save(r)
    } catch (_) {}
  },
)
