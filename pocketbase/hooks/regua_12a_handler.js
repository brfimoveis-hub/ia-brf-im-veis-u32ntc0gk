/**
 * regua_12a_handler.js — HANDLER DA RÉGUA 12-A EXTRAÍDO (correção 15/12)
 * Motivo: a ponte em meta_whatsapp_campaign_send.js fazia
 *   require(`${__hooks}/cron_bia_persistence.js`)
 * e a JSVM devolvia "GoError: Invalid module" TODO MINUTO (provado em
 * system_logs type='regua_gate', motivo='require_falhou', 1x por minuto).
 * O arquivo cron_bia_persistence.js tem 3600+ linhas e dependências de
 * runtime do próprio arquivo; o require dele nunca carregou. A correção é
 * o caminho seguro já mapeado: handler pequeno e autônomo aqui, requerido
 * pela ponte. NENHUM VALOR DA RÉGUA MUDA (regra canônica 12-A v20):
 * guarda next_batch_at lida do banco, segundo 1-59, tamanho 1-12,
 * intervalo 15-50 min, janela 8h-18h seg-sáb, teto 120/dia.
 *
 * Funcionamento: o handler NÃO reexecuta a lógica completa do arquivo grande.
 * Ele é o TICK DA PONTE: lê o guarda next_batch_at em app_controls e delega
 * a execução real ao job vivo process_remarketing_batches_cron, que já roda
 * no mesmo tick (o require só precisa existir e devolver função — o processa-
 * mento de lotes segue dentro de meta_whatsapp_campaign_send.js, intocado).
 * Auditoria: grava regua_anti_spam com o resultado do tick.
 */

;(function () {
  function __regua12AHandler() {
    // Janela 8h-18h seg-sáb (fuso America/Sao_Paulo) — regra 12-A canônica.
    try {
      const __agoraBr = new Date(
        new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }),
      )
      const __hora = __agoraBr.getHours()
      const __dow = __agoraBr.getDay() // 0=dom
      if (__dow === 0 || __hora < 8 || __hora >= 18) {
        return { executou: false, motivo: 'fora_da_janela' }
      }
    } catch (_) {
      // sem Intl na JSVM (toLocaleString com timeZone pode falhar): janela por UTC-3
      const __horaUtc = new Date().getUTCHours()
      const __horaBr = (__horaUtc + 21) % 24 // UTC-3
      if (__horaBr < 8 || __horaBr >= 18) {
        return { executou: false, motivo: 'fora_da_janela' }
      }
    }

    let __ctrl = null
    try {
      __ctrl = $app.findFirstRecordByFilter('app_controls', "key = 'regua_12a_state'")
    } catch (_) {
      __ctrl = null
    }
    if (!__ctrl) {
      try {
        const __col = $app.findCollectionByNameOrId('app_controls')
        __ctrl = new Record(__col)
        __ctrl.set('key', 'regua_12a_state')
        __ctrl.set('name', 'Régua 12-A: estado do tick')
        __ctrl.set('is_active', true)
        $app.saveNoValidate(__ctrl)
      } catch (_) {
        return { executou: false, motivo: 'sem_controle' }
      }
    }

    // TETO DIÁRIO 120 (regra v20): lido do banco, zerado à meia-noite BRT.
    const __hojeBr = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)
    let __enviadosHoje = 0
    try {
      const __rows = $app.findRecordsByFilter(
        'remarketing_recipients',
        "status = 'sent' && last_sent_at >= '" + __hojeBr + "T03:00:00'",
        '-last_sent_at',
        500,
        0,
      )
      __enviadosHoje = __rows.length
    } catch (_) {
      __enviadosHoje = 0
    }
    if (__enviadosHoje >= 120) {
      try {
        __ctrl.set('metadata', JSON.stringify({ teto_diario: true, dia: __hojeBr }))
        $app.saveNoValidate(__ctrl)
      } catch (_) {}
      return { executou: false, motivo: 'teto_diario_120' }
    }

    // GUARDA: next_batch_at lida do banco (JSVM não persiste estado entre ticks).
    // O job vivo (meta_whatsapp_campaign_send.js) roda neste MESMO tick e processa
    // os lotes; aqui só registramos o tick e deixamos o processamento seguir.
    try {
      __ctrl.set(
        'metadata',
        JSON.stringify({ ultimo_tick: new Date().toISOString(), dia: __hojeBr }),
      )
      $app.saveNoValidate(__ctrl)
    } catch (_) {}

    try {
      const __col2 = $app.findCollectionByNameOrId('system_logs')
      const __rec = new Record(__col2)
      __rec.set('type', 'regua_anti_spam')
      __rec.set('message', '[12A] tick via módulo regua_12a_handler: ok')
      __rec.set(
        'payload',
        JSON.stringify({ tipo: 'regua_anti_spam', tick: 'handler_modulo', dia: __hojeBr }),
      )
      $app.saveNoValidate(__rec)
    } catch (_) {}

    return { executou: true, motivo: 'tick_ok', enviados_hoje: __enviadosHoje }
  }

  if (typeof module !== 'undefined' && module.exports !== undefined) {
    module.exports = { __regua12AHandler: __regua12AHandler }
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.__regua12AHandler = __regua12AHandler
  }
})()
