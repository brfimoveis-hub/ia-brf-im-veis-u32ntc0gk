/// <reference path="../pb_data/types.d.ts" />
// VÍNCULO EXPLÍCITO entre ficha de lançamento e imóvel do catálogo
//
// MOTIVO (04/12/2026): o relatório de tabelas casava ficha e imóvel pelo NOME,
// comparando as palavras do enterprise_name com o título do imóvel. Isso erra
// nas duas direções:
//   - FALSO NEGATIVO: a ficha "SKY - Agronômica, Florianópolis" tem a palavra
//     "florianópolis", que não aparece no título do LM347 → SKY era reportado
//     como "sem ficha", estando com 44 unidades cadastradas.
//   - FALSO POSITIVO: "Residencial Vistage Residence" casava com 33% de
//     cobertura em imóveis que não são ele (LM265, LM289, LM296).
//
// Com o código do imóvel gravado na ficha, o vínculo deixa de ser adivinhação.
// O casamento por nome fica só como último recurso, para fichas sem código.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('launches')
    if (!col.fields.getByName('property_code')) {
      col.fields.add(new TextField({ name: 'property_code', max: 40 }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('launches')
    col.fields.removeByName('property_code')
    app.save(col)
  },
)
