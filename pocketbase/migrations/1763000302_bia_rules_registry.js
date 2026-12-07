/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// REGISTRO ÚNICO DE REGRAS DO SISTEMA — fonte de verdade em app_controls
// (consolidação pedida pelo Mauro em 08/12/2026: "várias vezes já definimos
//  isso e quando vê tem outra coisa funcionando")
//
// POR QUÊ: as regras de comportamento estavam DUPLICADAS em três camadas
// (flags avulsas em app_controls, hardcodes nos hooks e diretrizes no texto
// da Bia). Regras decididas pelo dono reapareciam com comportamento diferente.
//
// O QUE ESTA MIGRATION FAZ (idempotente — pode rodar quantas vezes for):
//   Cria/atualiza em app_controls UMA chave por regra, usando as chaves que
//   já existem e criando só as duas que faltavam:
//     bia_window_24h          -> Bia responde 24h/7d (porta conversacional)
//     campaign_window         -> janela de campanha/régua (8h-18h seg-sáb,
//                                relógio BRT getUTCHours sobre Date-3h)
//     bia_voice_reply_active  -> voz da Bia no WhatsApp (já existia)
//     regua_automations_active-> régua ligada/desligada (já existia)
//
// NADA aqui toca pipeline de entrada, transcrição, Maestro, CRM ou
// aprendizados — somente o registro de regras.
// ============================================================================
migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('app_controls')
    } catch (e) {
      throw new Error('app_controls não existe: ' + String(e))
    }

    function upsertRule(key, name, description, isActive, metadata) {
      let rec = null
      try {
        rec = app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
      } catch (_) {}
      if (rec) {
        rec.set('name', name)
        rec.set('description', description)
        if (typeof metadata === 'string') rec.set('metadata', metadata)
        app.saveNoValidate(rec)
        return 'atualizada'
      }
      rec = new Record(col)
      rec.set('key', key)
      rec.set('name', name)
      rec.set('description', description)
      rec.set('is_active', isActive)
      if (typeof metadata === 'string') rec.set('metadata', metadata)
      app.saveNoValidate(rec)
      return 'criada'
    }

    const r1 = upsertRule(
      'bia_window_24h',
      'Janela de resposta da Bia (atendimento)',
      'REGISTRO ÚNICO DE REGRAS — Bia responde 24h/7d (porta conversacional). NUNCA aplicar aqui a janela 8h-18h: ela pertence só à campaign_window.',
      true,
      JSON.stringify({
        janela: '24h',
        dias: [0, 1, 2, 3, 4, 5, 6],
        origem: 'Regra consolidada do Mauro (08/12/2026)',
      }),
    )

    const r2 = upsertRule(
      'campaign_window',
      'Janela de campanha/régua (disparos)',
      'REGISTRO ÚNICO DE REGRAS — disparos de campanha/régua apenas na janela comercial desta chave (metadata.start_hour/end_hour/dias). Relógio BRT: getUTCHours/getUTCDay sobre Date-3h. As duas janelas nunca se confundem com bia_window_24h.',
      true,
      JSON.stringify({
        start_hour: 8,
        end_hour: 18,
        dias: [1, 2, 3, 4, 5, 6],
        tz: 'America/Sao_Paulo (UTC-3)',
        origem: 'Regra consolidada do Mauro (08/12/2026)',
      }),
    )

    // Marca as chaves já existentes como parte do registro (só texto, sem
    // mudar is_active — quem liga/desliga segue sendo o painel/dono).
    upsertRule(
      'bia_voice_reply_active',
      'Voz da Bia no WhatsApp',
      'REGISTRO ÚNICO DE REGRAS — voz da Bia ativa no WhatsApp (nota de voz). Lido por bia_voice_reply.js. Voz LIGADA por decisão do dono.',
      true,
      null,
    )
    upsertRule(
      'regua_automations_active',
      'Régua de Persistência e Remarketing Automático',
      'REGISTRO ÚNICO DE REGRAS — régua ligada/desligada. O gate de HORÁRIO não está aqui: vem sempre de campaign_window (8h-18h seg-sáb).',
      false,
      null,
    )

    console.log('[REGRAS] registro único: bia_window_24h ' + r1 + ', campaign_window ' + r2)
  },
  (app) => {
    // Down: remove apenas as duas chaves criadas por esta migration.
    try {
      const a = app.findFirstRecordByFilter('app_controls', "key = 'bia_window_24h'")
      if (a) app.delete(a)
    } catch (_) {}
    try {
      const b = app.findFirstRecordByFilter('app_controls', "key = 'campaign_window'")
      if (b) app.delete(b)
    } catch (_) {}
  },
)
