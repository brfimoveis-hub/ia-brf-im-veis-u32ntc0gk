// ===========================================================================
// MIGRATION — cria a PASTA DE TABELAS (uma tabela por lançamento, só a última)
//
// Migração idempotente: se a coleção já existe, não faz nada.
// A coleção guarda UMA linha por lançamento. Tabela nova = UPDATE na mesma
// linha, então nunca se acumulam versões antigas.
// ===========================================================================
migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('tabelas_lancamento')
      return // já existe
    } catch (_) {}

    const col = new Collection({
      type: 'base',
      name: 'tabelas_lancamento',
      fields: [
        { name: 'slug', type: 'text', required: true, max: 120 },
        { name: 'lancamento', type: 'text', max: 200 },
        { name: 'referencia', type: 'text', max: 120 },
        { name: 'unidades', type: 'number' },
        { name: 'disponiveis', type: 'number' },
        { name: 'reservadas', type: 'number' },
        { name: 'texto_tabela', type: 'text', max: 100000 },
        { name: 'atualizado_em', type: 'text', max: 40 },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_tabelas_slug ON tabelas_lancamento (slug)'],
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
    })
    app.save(col)
  },
  (app) => {
    // rollback: remove a coleção
    try {
      app.delete(app.findCollectionByNameOrId('tabelas_lancamento'))
    } catch (_) {}
  },
)
