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
// Ele lê as chaves em `app_controls` (criadas por idempotência por este mesmo
// leitor na primeira execução, com os valores vigentes decididos pelo dono) e
// expõe funções de decisão. Nenhum hook decide janela de horário por conta
// própria: quem calcula 8h-18h BRT é SOMENTE `isCampaignWindowOpenNow` aqui.
//
// REGRAS VIGENTES (decisões do Mauro consolidadas até 08/12/2026):
//   1. bia_window_24h          -> Bia responde 24h/7d (janela de serviço da Meta)
//   2. campaign_window         -> campanha/régua/convite/ebook SÓ 8h-18h seg-sáb BRT
//   3. bia_voice_reply_active  -> voz da Bia ativa no WhatsApp
//   4. bia_regua_active        -> réguas de campanha/persistência ligadas/desligadas
//   5. bia_transbordo_active   -> transbordo ao corretor responsável quando a Bia
//                                 trava (sempre ativo — comportamento estrutural)
//
// CAMPOS da coleção app_controls usados pelo registro:
//   key        : identificador estável da regra (chave de busca)
//   is_active  : interruptor ligado/desligado
//   value_text : parâmetro textual da regra (ex.: "8h-18h seg-sab", "24h/7d")
//   description: para quem lê o painel
// ============================================================================

// -------------------------------------------------------------
// LEITURA do registro — com bootstrap idempotente
// -------------------------------------------------------------
function __biaRulesGet(key, fallbackActive) {
  var rec = null
  try {
    rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
  } catch (_) {
    rec = null
  }
  if (!rec) {
    // Bootstrap idempotente: cria a chave com o valor decidido pelo dono.
    // Segundo acesso em concorrência pode falhar no índice único — é inofensivo.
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

function __biaRulesText(key) {
  try {
    var rec = $app.findFirstRecordByFilter('app_controls', "key = '" + key + "'")
    if (rec) return String(rec.getString('value_text') || '')
  } catch (_) {}
  return ''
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
// -------------------------------------------------------------
function isCampaignWindowOpenNow() {
  if (!__biaRulesGet('campaign_window', true)) return false
  var br = new Date(Date.now() - 3 * 3600 * 1000)
  var day = br.getUTCDay()
  if (day === 0) return false // domingo fechado
  var hour = br.getUTCHours()
  return hour >= 8 && hour < 18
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

// Próximo momento em que a janela de campanha abre, a partir de `ms`.
function nextCampaignWindowOpenIso(ms) {
  var br = new Date((ms || Date.now()) - 3 * 3600 * 1000)
  var day = br.getUTCDay()
  var hour = br.getUTCHours()
  var days = 0
  if (day === 0) {
    days = 1 // domingo -> segunda
  } else if (hour >= 18) {
    days = day === 6 ? 2 : 1 // sáb pós-18h -> segunda; seg-qui -> dia seguinte
    // sexta pós-18h (day 5) -> segunda
    if (day === 5) days = 3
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
// -------------------------------------------------------------
function biaReguaActive() {
  return __biaRulesGet('bia_regua_active', false)
}

// -------------------------------------------------------------
// REGRA 5 — Transbordo ao corretor responsável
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
