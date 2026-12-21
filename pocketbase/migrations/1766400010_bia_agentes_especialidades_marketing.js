/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// v0.0.2023 — ESPECIALIDADES DE MARKETING dos agentes Bia (coleção bia_agentes)
// ----------------------------------------------------------------------------
// O dono pediu: "precisa atribuir aos agentes de acordo com sua especialidade —
// lançamento, agenda de post, estatística anúncios, central de tráfego
// imobiliário, clientes, e-mail marketing, remarketing e conexões".
//
// Esta migration SÓ ADICIONA campos à coleção existente (nunca recria):
//   * marketing_especialidades (json) — array de chaves de especialidade
//   * marketing_atribuido_em   (date) — quando a atribuição foi feita
//
// E preenche a atribuição inicial por nicho já gravado:
//   AG-1 utilitários/dados        -> clientes, conexões
//   AG-2 conversa/imóvel          -> (nenhuma de marketing; conversa é o nicho)
//   AG-3 estoque/tabelas          -> lançamentos
//   AG-4 atendimento              -> (nenhuma; foco no imóvel em foco)
//   AG-5 curadoria base/dados     -> central de tráfego imobiliário
//   AG-6 escalação/notificações   -> agenda de posts
//   AG-7 financiamento/preços     -> estatísticas de anúncios, e-mail marketing,
//                                    remarketing
// Chaves canônicas (mesmas da tela):
//   lancamentos | agenda_posts | estatisticas_anuncios |
//   trafego_imobiliario | clientes | email_marketing | remarketing | conexoes
//
// NÃO ALTERA: ai_auto_reply.js (motor), régua 12-A, anúncios Meta, Uazapi,
// bia_cerebro, envio WhatsApp. Idempotente: só grava se o campo ainda estiver
// vazio (nunca sobrescreve ajuste feito pela tela).
// ============================================================================
migrate(
  (app) => {
    var col = app.findCollectionByNameOrId('bia_agentes')

    // 1) Campos novos (só se não existirem — replay em base vazia)
    var temEspecialidades = false
    var temAtribuidoEm = false
    for (var f = 0; f < col.fields.length; f++) {
      if (col.fields[f].name === 'marketing_especialidades') temEspecialidades = true
      if (col.fields[f].name === 'marketing_atribuido_em') temAtribuidoEm = true
    }
    if (!temEspecialidades) {
      col.fields.add(
        new Field({
          name: 'marketing_especialidades',
          type: 'json',
          required: false,
        }),
      )
      console.log('[AGENTES-MKT] campo marketing_especialidades criado')
    }
    if (!temAtribuidoEm) {
      col.fields.add(
        new Field({
          name: 'marketing_atribuido_em',
          type: 'date',
          required: false,
        }),
      )
      console.log('[AGENTES-MKT] campo marketing_atribuido_em criado')
    }
    app.save(col)

    // 2) Atribuição inicial por nicho (só preenche quando vazio)
    var atribuicao = {
      'AG-1': ['clientes', 'conexoes'],
      'AG-2': [],
      'AG-3': ['lancamentos'],
      'AG-4': [],
      'AG-5': ['trafego_imobiliario'],
      'AG-6': ['agenda_posts'],
      'AG-7': ['estatisticas_anuncios', 'email_marketing', 'remarketing'],
    }

    var codigos = ['AG-1', 'AG-2', 'AG-3', 'AG-4', 'AG-5', 'AG-6', 'AG-7']
    var agora = new Date().toISOString().replace('T', ' ').replace('Z', '') + 'Z'
    for (var i = 0; i < codigos.length; i++) {
      var recs = app.findRecordsByFilter(
        'bia_agentes',
        "codigo = '" + codigos[i] + "'",
        'ordem',
        1,
        0,
      )
      if (recs.length === 0) continue
      var rec = recs[0]
      var atual = rec.get('marketing_especialidades')
      var atualStr = ''
      try {
        atualStr = JSON.stringify(atual)
      } catch (e) {
        atualStr = ''
      }
      if (atualStr === '' || atualStr === 'null' || atualStr === '[]') {
        rec.set('marketing_especialidades', atribuicao[codigos[i]] || [])
        rec.set('marketing_atribuido_em', agora)
        app.saveNoValidate(rec)
        console.log(
          '[AGENTES-MKT] ' + codigos[i] + ' -> ' + (atribuicao[codigos[i]] || []).join(', '),
        )
      }
    }
    console.log('[AGENTES-MKT] migration concluída')
  },
  (app) => {
    // Reverso: remove os campos adicionados
    try {
      var col = app.findCollectionByNameOrId('bia_agentes')
      for (var f = col.fields.length - 1; f >= 0; f--) {
        var n = col.fields[f].name
        if (n === 'marketing_especialidades' || n === 'marketing_atribuido_em') {
          col.fields.remove(f) // índice numérico — remove por posição
        }
      }
      app.save(col)
    } catch (_) {}
  },
)
