/// <reference path="../pb_data/types.d.ts" />
// CACHE DE LOCALIZAÇÃO DOS BAIRROS — BRF Imóveis
//
// MOTIVO (04/12/2026): a Bia precisa saber onde fica cada bairro e a distância
// entre eles, sem escrever 30 bairros à mão e sem carregar nada a mais no prompt.
//
// COMO FUNCIONA:
// 1. A Bia detecta o bairro citado pelo cliente.
// 2. Consulta esta coleção. Se o bairro está aqui e foi verificado há menos de
//    30 dias, usa direto (instantâneo, zero custo).
// 3. Se não está ou está vencido, consulta o OpenStreetMap (Nominatim, aberto,
//    sem chave e sem custo), grava aqui e usa.
//
// Assim o mapa é consultado UMA VEZ por bairro a cada 30 dias — não a cada
// mensagem. O prompt não cresce: a Bia só recebe a linha do bairro perguntado.
//
// Coleção separada de propósito: não interfere em customers, conversations,
// properties nem em nenhuma rotina de envio.
migrate(
  (app) => {
    const collection = new Collection({
      name: 'geo_bairros',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'chave', type: 'text', required: true },
        { name: 'nome', type: 'text', required: true },
        { name: 'municipio', type: 'text' },
        { name: 'estado', type: 'text' },
        { name: 'lat', type: 'number' },
        { name: 'lon', type: 'number' },
        { name: 'tipo_lugar', type: 'text' },
        { name: 'nome_completo', type: 'text' },
        { name: 'distancia_centro_fpolis_km', type: 'number' },
        { name: 'distancia_praia_km', type: 'number' },
        { name: 'praia_referencia', type: 'text' },
        { name: 'verificado_em', type: 'date' },
        { name: 'fonte', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_geo_bairros_chave ON geo_bairros (chave)'],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('geo_bairros')
    app.delete(collection)
  },
)
