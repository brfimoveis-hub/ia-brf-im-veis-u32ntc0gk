// ============================================================================
// REGISTRO ÚNICO DE REGRAS — a única fonte de verdade do comportamento do sistema
//
// POR QUE (08/12/2026): regras decididas pelo Mauro estavam DUPLICADAS em três
// camadas (flags em app_controls, constantes nos hooks e diretrizes no texto
// p2500). Quando uma mudança tocava uma camada, a outra continuava valendo e o
// sistema "voltava" a um comportamento já decidido diferente. A partir daqui
// TODA janela, porta e interruptor de regra do dono nasce aqui:
//
//   pocketbase/hooks/bia_rules_registry.js
//
// IMPORTANTE (estrutura JSVM do PocketBase): hooks NÃO compartilham escopo e
// NÃO existe require entre hooks. Este arquivo NÃO é importável — é (1) a
// definição canônica das regras e (2) a rota GET /backend/v1/regras/vigentes
// que o painel consome AO VIVO. Cada hook lê as chaves de app_controls
// DIRETAMENTE (padrão provado em regua_automation_control.js, cron_bia_maestro
// e cron_daily_report.js), com os mesmos fallbacks declarados aqui.
//
// REGISTRO VIGENTE (decisões do Mauro consolidadas até 08/12/2026):
//   bia_window_24h           -> Bia responde 24h/7d (porta conversacional)
//   campaign_window          -> campanha/régua/convite/ebook SÓ 8h-18h seg-sáb BRT
//   bia_voice_reply_active   -> voz da Bia ativa no WhatsApp
//   regua_automations_active -> régua ligada/desligada (interruptor separado do
//                               HORÁRIO: o horário é sempre campaign_window)
//   bia_transbordo_active    -> transbordo ao corretor responsável quando a Bia
//                               trava (sempre ativo — comportamento estrutural)
//
// CAMPOS da coleção app_controls usados pelo registro (únicos existentes —
// NÃO existe campo value_text):
//   key         : identificador estável da regra (índice único)
//   is_active   : interruptor ligado/desligado
//   metadata    : json com o parâmetro da regra (ex. start_hour/end_hour/dias)
//   description : para quem lê no painel
// ============================================================================

// -------------------------------------------------------------
// LEITURA do registro — com bootstrap idempotente (cria a chave
// faltante com o fallback do dono; 2º acesso concorrente falha no
// índice único e é inofensivo).
// -------------------------------------------------------------
function __biaRulesGet(key, fallbackActive) {
  var rec = null
  try {
    rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
  } catch (_) {
    rec = null
  }
  if (!rec) {
    try {
      var col = $app.findCollectionByNameOrId('app_controls')
      rec = new Record(col)
      rec.set('key', key)
      rec.set('is_active', !!fallbackActive)
      $app.saveNoValidate(rec)
    } catch (_) {
      try {
        rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
      } catch (_) {
        return !!fallbackActive
      }
    }
  }
  if (!rec) return !!fallbackActive
  return rec.getBool('is_active')
}

// Parâmetro textual/json da regra — campo metadata (json), NÃO value_text.
function __biaRulesMeta(key) {
  try {
    var rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
    if (rec) {
      var raw = rec.get('metadata')
      if (raw) return raw
      var txt = rec.getString('metadata') || ''
      if (txt) {
        try {
          return JSON.parse(txt)
        } catch (_) {}
        return txt
      }
    }
  } catch (_) {}
  return null
}

// -------------------------------------------------------------
// REGRA 1 — Janela da Bia: 24h/7d
// A Bia (motor ai_auto_reply + voz + portas conversacionais) responde qualquer
// hora, qualquer dia. NÃO confundir com a janela de campanha (REGRA 2).
// -------------------------------------------------------------
function biaWindow24hActive() {
  return __biaRulesGet('bia_window_24h', true)
}

// -------------------------------------------------------------
// REGRA 2 — Janela de campanha/régua: 8h-18h seg-sáb, BRT (UTC-3)
// ÚNICO relógio de janela comercial do sistema. Padrão provado: getUTCHours/
// getUTCDay sobre Date-3h — nunca getHours() (herda o fuso do servidor).
// O interruptor campaign_window controla se a janela existe; os limites vêm
// do metadata (start_hour/end_hour/dias) semeado pela migration 1763000302,
// com fallback para os valores decididos pelo dono.
// -------------------------------------------------------------
function __campaignWindowParams() {
  var meta = __biaRulesMeta('campaign_window')
  var p = { startHour: 8, endHour: 18, sundayClosed: true }
  if (meta && typeof meta === 'object') {
    if (typeof meta.start_hour === 'number') p.startHour = meta.start_hour
    if (typeof meta.end_hour === 'number') p.endHour = meta.end_hour
    if (meta.dias && meta.dias.length === 7 && meta.dias.indexOf(0) === -1) {
      p.sundayClosed = true
    }
  }
  return p
}

function isCampaignWindowOpenNow() {
  if (!__biaRulesGet('campaign_window', true)) return false
  var p = __campaignWindowParams()
  var br = new Date(Date.now() - 3 * 3600 * 1000)
  var day = br.getUTCDay()
  if (p.sundayClosed && day === 0) return false // domingo fechado
  var hour = br.getUTCHours()
  return hour >= p.startHour && hour < p.endHour
}

// Fuso BRT (UTC-3) em componentes UTC — para agendas "próximo horário válido".
function brComponents(ms) {
  var br = new Date((ms || Date.now()) - 3 * 3600 * 1000)
  return {
    day: br.getUTCDay(),
    hour: br.getUTCHours(),
    minute: br.getUTCMinutes(),
    isOpen: (function () {
      var d = br.getUTCDay()
      if (d === 0) return false
      var h = br.getUTCHours()
      return h >= 8 && h < 18
    })(),
  }
}

// Próximo momento em que a janela de campanha abre, a partir de `ms` (ISO UTC).
function nextCampaignWindowOpenIso(ms) {
  var br = new Date((ms || Date.now()) - 3 * 3600 * 1000)
  var day = br.getUTCDay()
  var hour = br.getUTCHours()
  var days = 0
  if (day === 0) {
    days = 1 // domingo -> segunda
  } else if (hour >= 18) {
    if (day === 5)
      days = 3 // sexta pós-18h -> segunda
    else if (day === 6)
      days = 2 // sábado pós-18h -> segunda
    else days = 1 // seg-qui -> dia seguinte
  } else if (hour < 8) {
    days = 0 // mesmo dia, às 8h
  } else {
    days = 1 // dentro da janela (chamada indevida) -> amanhã por segurança
  }
  var target = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate() + days, 8, 0, 0, 0)
  return new Date(target + 3 * 3600 * 1000).toISOString()
}

// -------------------------------------------------------------
// REGRA 3 — Voz da Bia no WhatsApp
// -------------------------------------------------------------
function biaVoiceReplyActive() {
  return __biaRulesGet('bia_voice_reply_active', true)
}

// -------------------------------------------------------------
// REGRA 4 — Régua de campanha/persistência ligada ou desligada
// Chave REAL em app_controls: regua_automations_active (não bia_regua_active).
// -------------------------------------------------------------
function biaReguaActive() {
  return __biaRulesGet('regua_automations_active', false)
}

// -------------------------------------------------------------
// REGRA 5 — Transbordo ao corretor responsável (estrutural)
// -------------------------------------------------------------
function biaTransbordoActive() {
  return __biaRulesGet('bia_transbordo_active', true)
}

// Resumo legível — para logs e para o painel.
function biaRulesSnapshot() {
  var brNow = brComponents(Date.now())
  return {
    bia_window_24h: biaWindow24hActive() ? '24h/7d' : 'desligada',
    campaign_window: __biaRulesGet('campaign_window', true)
      ? '8h-18h seg-sab BRT' + (isCampaignWindowOpenNow() ? ' (aberta agora)' : ' (fechada agora)')
      : 'desligada',
    campaign_window_open_now: isCampaignWindowOpenNow(),
    bia_voice_reply_active: biaVoiceReplyActive(),
    bia_regua_active: biaReguaActive(),
    bia_transbordo_active: biaTransbordoActive(),
    agora_brt_hora: brNow.hour,
    agora_brt_dia: brNow.day,
  }
}

// -------------------------------------------------------------
// ROTA do painel — leitura AO VIVO do registro
// TUDO INLINE dentro do callback: o JSVM executa callbacks num pool
// separado, top-level não é visível lá (erro de escopo comprovado no
// deploy). Repete a leitura de app_controls por chave, sem depender
// das funções de topo deste arquivo.
// -------------------------------------------------------------
routerAdd('GET', '/backend/v1/regras/vigentes', function (c) {
  function __keyActive(key, fallback) {
    var rec = null
    try {
      rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
    } catch (_) {
      rec = null
    }
    if (!rec) return !!fallback
    return rec.getBool('is_active')
  }

  var bia24h = __keyActive('bia_window_24h', true)
  var campaignOn = __keyActive('campaign_window', true)
  var voice = __keyActive('bia_voice_reply_active', true)
  var regua = __keyActive('regua_automations_active', false)
  var transbordo = __keyActive('bia_transbordo_active', true)

  var br = new Date(Date.now() - 3 * 3600 * 1000)
  var day = br.getUTCDay()
  var hour = br.getUTCHours()
  var openNow = campaignOn && day !== 0 && hour >= 8 && hour < 18

  return c.json(200, {
    success: true,
    rules: {
      bia_window_24h: bia24h ? '24h/7d' : 'desligada',
      campaign_window: campaignOn
        ? '8h-18h seg-sab BRT' + (openNow ? ' (aberta agora)' : ' (fechada agora)')
        : 'desligada',
      campaign_window_open_now: openNow,
      bia_voice_reply_active: voice,
      bia_regua_active: regua,
      bia_transbordo_active: transbordo,
      agora_brt_hora: hour,
      agora_brt_dia: day,
    },
    checked_at: new Date().toISOString(),
  })
})
