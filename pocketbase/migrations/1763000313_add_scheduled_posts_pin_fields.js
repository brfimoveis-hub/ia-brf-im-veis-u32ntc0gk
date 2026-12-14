/// <reference path="../pb_data/types.d.ts" />
// 1763000313_add_scheduled_posts_pin_fields.js
// Recurso "Fixar posts" da Agenda de Posts (/posts) pedido pelo dono (Mauro).
// Adiciona campos pinned (bool) e pinned_at (date) à coleção scheduled_posts.
// Idempotente: campos só são criados se ainda não existirem; posts antigos
// começam não-fixados (pinned=false), nenhum registro é alterado no conteúdo.

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('scheduled_posts')
    if (!collection) {
      throw new Error('Coleção scheduled_posts não encontrada')
    }

    let changed = false

    // --- Campo pinned (bool, padrão false) ---
    if (!collection.fields.getByName('pinned')) {
      collection.fields.add(new BoolField({ name: 'pinned' }))
      changed = true
    }

    // --- Campo pinned_at (date, opcional) ---
    if (!collection.fields.getByName('pinned_at')) {
      collection.fields.add(new DateField({ name: 'pinned_at' }))
      changed = true
    }

    if (changed) {
      app.save(collection)

      // --- Índice para ordenação rápida dos fixados no topo ---
      const saved = app.findCollectionByNameOrId('scheduled_posts')
      const hasPinIndex = saved.indexes.some((idx) => idx.includes('idx_scheduled_posts_pin'))
      if (!hasPinIndex) {
        try {
          saved.addIndex('idx_scheduled_posts_pin', false, 'pinned', '')
          app.save(saved)
        } catch (_) {}
      }
    }
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('scheduled_posts')
      if (!collection) return
      let changed = false
      if (collection.fields.getByName('pinned_at')) {
        collection.fields.removeByName('pinned_at')
        changed = true
      }
      if (collection.fields.getByName('pinned')) {
        collection.fields.removeByName('pinned')
        changed = true
      }
      if (changed) {
        try {
          collection.removeIndex('idx_scheduled_posts_pin')
        } catch (_) {}
        app.save(collection)
      }
    } catch (_) {}
  },
)
