/// <reference path="../pb_data/types.d.ts" />

// HISTÓRICO DE ALTERAÇÕES DE REGRAS — rastreabilidade do registro único (app_controls).
// Toda mudança em app_controls vira um registro aqui: qual regra, valor antigo,
// valor novo, origem (painel/migration/hook/manual), autor quando identificável.
// Escrita: só o backend (hook pocketbase/hooks/app_controls_history.js).
// Leitura: usuários autenticados (painel /settings/ai).

migrate(
  (app) => {
    const collection = new Collection({
      name: 'app_controls_history',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'rule_key',
          type: 'text',
          required: true,
        },
        {
          name: 'old_value',
          type: 'text',
          required: false,
        },
        {
          name: 'new_value',
          type: 'text',
          required: false,
        },
        {
          name: 'source',
          type: 'text',
          required: false,
        },
        {
          name: 'changed_by',
          type: 'text',
          required: false,
        },
        {
          name: 'created',
          type: 'autodate',
          onCreate: true,
          onUpdate: false,
        },
        {
          name: 'updated',
          type: 'autodate',
          onCreate: true,
          onUpdate: true,
        },
      ],
      indexes: [
        'CREATE INDEX idx_app_controls_history_key ON app_controls_history (rule_key)',
        'CREATE INDEX idx_app_controls_history_created ON app_controls_history (created DESC)',
      ],
    })

    app.save(collection)
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('app_controls_history'))
  },
)
