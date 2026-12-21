/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// v0.0.2022 — LIGA AG-3 (Consultor de Estoque) E AG-6 (Protocolo de Escalação)
// em bia_agentes, e grava o controle de dedup da PROMESSA DE RETORNO
// (promessa_retorno_dedup) em app_controls.
// ----------------------------------------------------------------------------
// NÃO ALTERA: nenhum hook, régua 12-A, anúncios Meta, Uazapi, bia_cerebro,
// caminho de envio WhatsApp (appsecret_proof '?'), anti-dup 20s, janela 24h.
// Idempotente: só atualiza status se ainda não for o valor alvo.
// ----------------------------------------------------------------------------
// CORREÇÃO vs. a versão bloqueada anterior: a coleção bia_agentes NÃO tem
// campo autodate "created" (só codigo/nome/nicho/prompt/status/ordem/fonte) —
// findRecordsByFilter com sort '-created' lançava "invalid sort field
// created". Ordenação trocada por 'ordem' (campo numérico que existe) e
// nenhum outro acesso a campo inexistente.
// ============================================================================
migrate(
  (app) => {
    // 1) AG-3 e AG-6 -> ativo (ordena por 'ordem', campo que existe na coleção)
    var codigos = ['AG-3', 'AG-6']
    for (var i = 0; i < codigos.length; i++) {
      var recs = app.findRecordsByFilter(
        'bia_agentes',
        "codigo = '" + codigos[i] + "'",
        'ordem',
        1,
        0,
      )
      if (recs.length > 0 && recs[0].getString('status') !== 'ativo') {
        recs[0].set('status', 'ativo')
        app.saveNoValidate(recs[0])
        console.log('[AGENTES] ' + codigos[i] + ' ATIVADO')
      }
    }

    // 2) Controle de dedup da promessa de retorno (só nasce se não existir)
    try {
      app.findFirstRecordByFilter('app_controls', "key = 'promessa_retorno_dedup'")
    } catch (nada) {
      var col = app.findCollectionByNameOrId('app_controls')
      var ctrl = new Record(col)
      ctrl.set('key', 'promessa_retorno_dedup')
      ctrl.set('name', 'Promessa de retorno da Bia (AG-6) — dedup 24h')
      ctrl.set(
        'description',
        'Quando a resposta da Bia promete verificar/confirmar e retornar, o dono é avisado no WhatsApp após o envio, SEM pausar a Bia. Dedup de 24h por cliente. Desligar: is_active=false. Log: system_logs type=bia_promessa_retorno.',
      )
      ctrl.set('value', '24h')
      ctrl.set('is_active', true)
      app.saveNoValidate(ctrl)
      console.log('[AGENTES] promessa_retorno_dedup gravado')
    }
  },
  (app) => {
    // Reverso: volta AG-3/AG-6 para inativo e remove o controle de dedup
    try {
      var recs = app.findRecordsByFilter(
        'bia_agentes',
        "codigo = 'AG-3' || codigo = 'AG-6'",
        'ordem',
        10,
        0,
      )
      for (var i = 0; i < recs.length; i++) {
        recs[i].set('status', 'inativo')
        app.saveNoValidate(recs[i])
      }
    } catch (_) {}
    try {
      var ctrl = app.findFirstRecordByFilter('app_controls', "key = 'promessa_retorno_dedup'")
      app.delete(ctrl)
    } catch (_) {}
  },
)
