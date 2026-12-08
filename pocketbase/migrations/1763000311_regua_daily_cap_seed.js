/// Correção 09/12/2026 — teto diário da régua (regra 12-A do dono).
///
/// O teto diário vem SEMPRE de app_controls.regua_daily_cap.metadata.cap do
/// registro ATIVO (is_active=true). NÃO existe valor fixo de fallback no cron
/// (o antigo DAILY_SEND_CAP=120 foi removido de cron_bia_persistence.js):
/// registro ausente, is_active falso, metadata.cap ausente/inválido ou erro de
/// leitura => NENHUMA remessa sai (nunca ilimitado).
///
/// Esta migration é idempotente: só garante o SEED do controle (sempre presente,
/// ativo, com metadata.cap numérico). Ela NUNCA sobrescreve um cap já configurado
/// pelo dono no painel (hoje 250) — só completa o que estiver faltando.

migrate(
  (app) => {
    var capValue = 250 // teto vigente definido pelo dono (08/12/2026, TIER_250)
    var capDesc =
      'Teto diário da régua. O cron lê metadata.cap do registro ATIVO (is_active=true). Sem teto válido = NENHUMA remessa sai (nunca ilimitado). REGRA DO DONO 08/12/2026: horário aleatório em SEGUNDOS, remessa variável máx 12, intervalo sorteado 15-50 min, janela 8h-18h seg-sáb.'

    var col = app.findCollectionByNameOrId('app_controls')
    var existing = null
    try {
      existing = app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    } catch (_) {
      existing = null // 'sql: no rows' => não existe ainda
    }

    if (existing) {
      var needsUpdate = false
      if (!existing.getBool('is_active')) {
        existing.set('is_active', true)
        needsUpdate = true
      }
      var metaObj = null
      try {
        var metaRaw = existing.get('metadata')
        if (metaRaw && typeof metaRaw === 'object') metaObj = metaRaw
        else if (typeof metaRaw === 'string' && metaRaw) metaObj = JSON.parse(metaRaw)
      } catch (_) {}
      if (!metaObj || typeof metaObj !== 'object') metaObj = {}
      var capNum = parseInt(String(metaObj.cap || ''), 10)
      if (isNaN(capNum) || capNum <= 0) {
        metaObj.cap = capValue
        existing.set('metadata', metaObj)
        needsUpdate = true
      }
      if (needsUpdate) {
        existing.set('description', capDesc)
        app.save(existing)
      }
    } else {
      var rec = new Record(col)
      rec.set('key', 'regua_daily_cap')
      rec.set('name', 'Teto diário de disparos da régua')
      rec.set('is_active', true)
      rec.set('metadata', {
        cap: capValue,
        origem: 'regra do dono 08/12/2026 17:25 — teto diario alinhado ao limite Meta TIER_250',
      })
      rec.set('description', capDesc)
      app.save(rec)
    }
  },
  (app) => {
    // down: o controle é configuration; nada a reverter (remover deixaria a
    // régua sem teto, o que é proibido pela regra 12-A do dono).
  },
)
