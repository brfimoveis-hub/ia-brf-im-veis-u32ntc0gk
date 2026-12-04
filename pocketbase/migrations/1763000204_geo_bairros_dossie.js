/// <reference path="../pb_data/types.d.ts" />
// DOSSIÊ DO BAIRRO — campo de texto na coleção geo_bairros
//
// MOTIVO (04/12/2026): a Bia precisa falar do bairro com dados reais (escola,
// mercado, praia, hospital e as distâncias) para convencer o cliente que não
// conhece a região. O texto é gerado fora, com consulta ao Google Maps, e
// gravado aqui por rota — não digitado à mão dentro de hook.
//
// A Bia lê este campo no momento da resposta (ai_auto_reply.js), então o
// conteúdo NUNCA é cortado pelo limite de 14.000 do contexto RAG.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('geo_bairros')
    if (!collection.fields.getByName('dossie')) {
      collection.fields.add(new TextField({ name: 'dossie', max: 4000 }))
    }
    if (!collection.fields.getByName('destaques')) {
      collection.fields.add(new TextField({ name: 'destaques', max: 500 }))
    }
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('geo_bairros')
    collection.fields.removeByName('dossie')
    collection.fields.removeByName('destaques')
    app.save(collection)
  },
)
