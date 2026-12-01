/// <reference path="../pb_data/types.d.ts" />
// ============================================================================
// SKY CAMPAIGN — coleção própria (migração 1763000202)
//
// Por que uma coleção nova:
// A migração 1763000201 tentou adicionar campos em `remarketing_campaigns` e
// `remarketing_recipients`, e o PocketBase não gravou (o app.save aceitou mas o
// schema voltou). Adicionar campo em coleção existente está se mostrando
// instável neste projeto. Criar coleção nova funciona — foi assim com
// `wa_optout` e `wa_send_ledger`.
//
// Então o estado da campanha do SKY passa a viver aqui, isolado e sem tocar em
// nada que já roda:
//   `sky_campanha`    — 1 registro por campanha (nome, template, teto, status)
//   `sky_destinatario`— a fila (nome, telefone, status, motivo)
// ============================================================================

migrate(
  (app) => {
    // ------------------------------------------------------------ campanha
    const campanha = new Collection({
      name: 'sky_campanha',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true, max: 120 },
        { name: 'template_name', type: 'text', required: false, max: 80 },
        { name: 'template_language', type: 'text', required: false, max: 10 },
        {
          name: 'status',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: ['draft', 'sending', 'paused', 'completed', 'stopped'],
        },
        { name: 'daily_cap', type: 'number', required: false, min: 1, max: 250, onlyInt: true },
        { name: 'total', type: 'number', required: false, min: 0, onlyInt: true },
        { name: 'sent_count', type: 'number', required: false, min: 0, onlyInt: true },
        { name: 'failed_count', type: 'number', required: false, min: 0, onlyInt: true },
        { name: 'sent_today', type: 'number', required: false, min: 0, onlyInt: true },
        { name: 'last_send_day', type: 'text', required: false, max: 10 },
        { name: 'observacao', type: 'text', required: false, max: 500 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_sky_camp_status ON sky_campanha (status)'],
    })
    app.save(campanha)

    // -------------------------------------------------------- destinatários
    const dest = new Collection({
      name: 'sky_destinatario',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'campanha', type: 'text', required: true, max: 80 },
        { name: 'nome_saudacao', type: 'text', required: false, max: 80 },
        { name: 'nome_completo', type: 'text', required: false, max: 160 },
        { name: 'phone', type: 'text', required: true, max: 20 },
        { name: 'ddd', type: 'text', required: false, max: 4 },
        {
          name: 'status',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: [
            'queued',
            'sent',
            'delivered',
            'read',
            'replied',
            'failed',
            'opted_out',
            'skipped',
          ],
        },
        { name: 'motivo', type: 'text', required: false, max: 200 },
        { name: 'wamid', type: 'text', required: false, max: 140 },
        { name: 'enviado_em', type: 'date', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_sky_dest_phone ON sky_destinatario (phone)',
        'CREATE INDEX idx_sky_dest_status ON sky_destinatario (status)',
        'CREATE INDEX idx_sky_dest_camp ON sky_destinatario (campanha, status)',
      ],
    })
    app.save(dest)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('sky_campanha'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('sky_destinatario'))
    } catch (_) {}
  },
)
