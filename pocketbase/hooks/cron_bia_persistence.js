/**
 * CRON: Automação da Régua de Persistência Comercial e Remarketing da Bia
 * (D+1, D+3, D+7, D+14, Remarketing / Nutrição Mensal)
 * Condução ativa contra o silêncio do cliente — Texto Único v3.1 (bia_learnings id tYVJIdIFb5rW4iq).
 *
 * PONTO ÚNICO DE ENVIO DE RETOMADAS/MARKETING — migrar para a API de Mensagens de Marketing (MM) da Meta até 13/10/2027;
 * descontinuação do envio de marketing via Cloud API nessa data.
 *
 * Periodicidade (12-A, dono 08/12/2026): '* * * * *' (acorda todo minuto) — o gate
 * ANTI-SPAM 12-A decide o que fazer: remessa só na janela next_batch_at SORTEADA
 * (15-50 min após a anterior), nunca no mesmo minuto da anterior, com SEGUNDO
 * sorteado (1-59) e tamanho de remessa sorteado (1-12, nunca igual ao anterior).
 * A JANELA 08h-18h de Brasília é garantida pelo gate isBrasiliaBusinessHours() em
 * UTC explícito, imune ao fuso do servidor.
 */

// CORREÇÃO 09/12 (dono): o registro antigo 'bia_persistence_followup' morreu em
// runtime (pânico Go nil-pointer 08-09/12, ANTES da 1ª linha de JS — log de
// entrada nunca apareceu) e o hot-reload de hooks NÃO o re-registrou: o
// escalonador ao vivo ficou com 17 jobs, nenhum dele. O id antigo está
// ENVENENADO no scheduler — re-registrado com id NOVO 'regua_12a_tick'
// (mesma expressão '* * * * *', mesmo callback). Linha antiga preservada como
// registro histórico:
// cronAdd('bia_persistence_followup', '* * * * *', function () { ... }) // registro morto em runtime 08-09/12, re-registrado como regua_12a_tick
//
// CORREÇÃO 10/12 (dono): o hot-reload de hooks NÃO re-registra crons — o job
// 'regua_12a_tick' (re-registrado 09/12) NUNCA entrou no escalonador ao vivo
// (zero logs desde 08/12 20:51Z). O job 'process_remarketing_batches_cron'
// (meta_whatsapp_campaign_send.js) ESTÁ registrado e roda todo minuto, então
// o CORPO do handler foi transformado na função nomeada __regua12AHandler
// (corpo intacto, sem dedent) e EXPORTADA via globalThis (mesmo rito já
// provado do projeto em regua_automation_control.js). O cronAdd aqui fica
// como está: se um dia a instância reiniciar e o escalonador o pegar, a
// guarda next_batch_at lida do banco impede execução dupla (um dos dois sai
// pelo gate 'aguardando_next_batch'). A chamada real passa a vir do job vivo.
function __regua12AHandler() {
  var app = $app

  // CORREÇÃO CIRÚRGICA 09/12 (dono): o job morria sem logar NADA depois que
  // regua_automations_active virou TRUE (16:30Z). Try/catch GLOBAL em volta do
  // corpo INTEIRO do handler: qualquer exceção vira log type='regua_erro' com
  // mensagem e stack — prova em vez de silêncio. Nada mais muda aqui dentro.
  console.log('[BIA_PERSISTENCE] [12A] tick iniciado')

  // PROVA DE VIDA OBRIGATÓRIA (dono, 09/12): log type='regua_tick' na PRIMEIRA
  // linha, antes de qualquer if/return — se o job rodar, isto aparece em 1 min.
  // O logSistema é resolvido inline (JSVM não compartilha escopo entre hooks).
  try {
    var __tickCol = app.findCollectionByNameOrId('system_logs')
    var __tickRec = new Record(__tickCol)
    __tickRec.set('type', 'regua_tick')
    __tickRec.set('message', '[12A] tick')
    __tickRec.set('payload', JSON.stringify({ inicio: new Date().toISOString() }))
    app.saveNoValidate(__tickRec)
  } catch (__tickErr) {
    console.warn('[BIA_PERSISTENCE] [12A] falha ao gravar regua_tick: ' + __tickErr.message)
  }

  // 12-A (10/12, idempotência entre DOIS chamadores): o handler agora é chamado
  // pelo job vivo process_remarketing_batches_cron E (após restart) pelo
  // regua_12a_tick. Reserva provisória de next_batch_at LÓGICA-LEVE logo na
  // entrada: quem chegar primeiro grava e executa; o segundo lê o agendamento
  // FUTURO e sai pelo gate 'aguardando_next_batch' — impossível remessa dupla.
  // next_batch_at definitivo (15-50 min) é gravado no fim (12-A(E)) como já era.
  try {
    var __preSt = { next_batch_at: '' }
    var __preRec = app.findFirstRecordByFilter('app_controls', "key = 'regua_anti_spam_state'")
    if (__preRec) {
      var __preMeta = __preRec.get('metadata')
      var __preObj = null
      if (__preMeta && typeof __preMeta === 'object') __preObj = __preMeta
      else {
        try {
          __preObj = JSON.parse(__preRec.getString('metadata') || '')
        } catch (_) {}
      }
      if (
        (!__preObj || typeof __preObj !== 'object' || Array.isArray(__preObj)) &&
        __preMeta &&
        typeof __preMeta.length === 'number'
      ) {
        try {
          var __preStr = ''
          for (var __pi = 0; __pi < __preMeta.length; __pi++) {
            __preStr += String.fromCharCode(__preMeta[__pi] & 0xff)
          }
          __preObj = JSON.parse(__preStr)
        } catch (_) {}
      }
      if (__preObj && __preObj.next_batch_at) __preSt.next_batch_at = __preObj.next_batch_at
    }
    if (!__preSt.next_batch_at) {
      try {
        var __preRow = app
          .db()
          .newQuery(
            "SELECT value FROM app_controls WHERE id = 'tf86dvz4abzem0g' AND key = 'regua_anti_spam_state' LIMIT 1",
          )
          .one()
        var __preVal = __preRow ? String(__preRow.value || '') : ''
        if (__preVal) {
          if (__preVal.indexOf('{') === 0) {
            var __preFb = JSON.parse(__preVal)
            if (__preFb && __preFb.next_batch_at) __preSt.next_batch_at = __preFb.next_batch_at
          } else if (/^\d+$/.test(__preVal)) {
            var __preEpoch = parseInt(__preVal, 10) * 1000
            if (!isNaN(__preEpoch) && __preEpoch > 0) {
              __preSt.next_batch_at = new Date(__preEpoch).toISOString()
            }
          } else if (!isNaN(new Date(__preVal).getTime())) {
            __preSt.next_batch_at = __preVal
          }
        }
      } catch (_) {}
    }
    var __preMs = __preSt.next_batch_at ? new Date(__preSt.next_batch_at).getTime() : 0
    if (isNaN(__preMs) || __preMs <= 0 || __preMs <= Date.now()) {
      // Reserva provisória: +1 min (o intervalo sorteado 15-50 é gravado no fim).
      __preSt.next_batch_at = new Date(Date.now() + 60000).toISOString()
      try {
        var __preWrec = __preRec
        var __preWcol = null
        if (!__preWrec) {
          __preWcol = app.findCollectionByNameOrId('app_controls')
          __preWrec = new Record(__preWcol)
          __preWrec.set('key', 'regua_anti_spam_state')
          __preWrec.set('is_active', true)
          __preWrec.set(
            'description',
            'Estado interno do anti-spam 12-A da régua (next_batch_at, ultimo_tamanho, ultimo_segundo). Alterar manualmente NÃO é recomendado.',
          )
        }
        // Merge: preserva ultimo_tamanho/ultimo_segundo/ultimo_hora_teto_logada
        var __preFinal = {}
        try {
          var __preCur = __preWrec.get('metadata')
          if (__preCur && typeof __preCur.length === 'number') {
            var __preCurStr = ''
            for (var __qj = 0; __qj < __preCur.length; __qj++) {
              __preCurStr += String.fromCharCode(__preCur[__qj] & 0xff)
            }
            __preCur = __preCurStr
          }
          if (__preCur && typeof __preCur === 'object' && !Array.isArray(__preCur)) {
            __preFinal = __preCur
          } else if (typeof __preCur === 'string' && __preCur) {
            __preFinal = JSON.parse(__preCur)
          }
        } catch (_) {}
        if (!__preFinal || typeof __preFinal !== 'object' || Array.isArray(__preFinal)) {
          __preFinal = {}
        }
        __preFinal.next_batch_at = __preSt.next_batch_at
        __preWrec.set('metadata', __preFinal)
        app.saveNoValidate(__preWrec)
        console.log(
          '[BIA_PERSISTENCE] [12A] reserva provisória next_batch_at=' + __preSt.next_batch_at,
        )
      } catch (__preErr) {
        console.warn(
          '[BIA_PERSISTENCE] [12A] falha na reserva provisória de next_batch_at: ' +
            __preErr.message,
        )
      }
    }
  } catch (__preOuterErr) {
    console.warn(
      '[BIA_PERSISTENCE] [12A] falha na leitura prévia do agendamento: ' + __preOuterErr.message,
    )
  }

  try {
    var app = $app

    // LOG ANTES DE CADA RETURN (dono, 09/12): nenhum return do caminho de decisão
    // pode existir sem gravar antes um regua_gate dizendo POR QUE saiu. Declarado
    // dentro do mesmo try do handler (hoisting do bloco cobre todos os returns).
    function __12AaGate(motivo) {
      try {
        var __gCol = app.findCollectionByNameOrId('system_logs')
        var __gRec = new Record(__gCol)
        __gRec.set('type', 'regua_gate')
        __gRec.set('message', '[12A] gate: ' + motivo)
        __gRec.set('payload', JSON.stringify({ tipo: 'regua_gate', motivo: motivo }))
        app.saveNoValidate(__gRec)
      } catch (__gErr) {
        console.warn('[BIA_PERSISTENCE] [12A] falha ao regua_gate: ' + __gErr.message)
      }
    }

    // ============================================================================
    // 0. TRAVA GLOBAL DE PAUSA MANUAL (app_controls: regua_automations_active)
    // Checada antes de qualquer processamento e a cada cliente do lote.
    // ============================================================================
    function isReguaActiveNow() {
      try {
        var ctrl = app.findFirstRecordByFilter('app_controls', "key = 'regua_automations_active'")
        if (ctrl) {
          return !!ctrl.getBool('is_active')
        }
      } catch (_) {
        try {
          var row = app
            .db()
            .newQuery(
              "SELECT is_active FROM app_controls WHERE key = 'regua_automations_active' LIMIT 1",
            )
            .one()
          if (row) {
            return row.is_active === 1 || row.is_active === true || row.is_active === '1'
          }
        } catch (_) {}
      }
      // Por segurança máxima, se não configurado ou erro, pausado
      return false
    }

    if (!isReguaActiveNow()) {
      console.log(
        '[BIA_PERSISTENCE] Régua de automações está PAUSADA MANUALMENTE (app_controls). Ciclo ignorado sem envios e sem alterar agendamentos.',
      )
      __12AaGate('desligada')
      return
    }

    // ============================================================================
    // 0.1 ISOLAMENTO DA CAMPANHA (11/11): a régua genérica de persistência NUNCA
    // fornece texto nem envia para leads da campanha Convite Vistage — esses
    // contatos têm régua PRÓPRIA (cron convite_vistage_disparo, em
    // convite_vistage_landing.js) com mensagem oficial da campanha
    // ("Residencial Vistage Residence" + landing + e-book).
    // ============================================================================
    function isCampaignLeadRecord(rec) {
      try {
        var srcC = String(rec.getString('source') || '').toLowerCase()
        if (srcC.indexOf('landing_vistage') !== -1 || srcC.indexOf('convite_vistage') !== -1) {
          return true
        }
        var rawTagsC = rec.get('tags') || []
        var tagsStrC = JSON.stringify(rawTagsC).toLowerCase()
        return (
          tagsStrC.indexOf('lead_campanha') !== -1 ||
          tagsStrC.indexOf('landing_vistage') !== -1 ||
          tagsStrC.indexOf('convite_vistage') !== -1
        )
      } catch (_) {
        return false
      }
    }

    // ============================================================================
    // 1. CÁLCULO DE PRÓXIMO HORÁRIO VÁLIDO DENTRO DA JANELA COMERCIAL
    // REGISTRO ÚNICO DE REGRAS (bia_rules_registry.js): os limites da janela vêm
    // da chave campaign_window em app_controls (metadata start_hour/end_hour),
    // semeada pela migration 1763000302 — com fallback para 08h-18h seg-sáb BRT.
    // Regra de Ouro (Mauro): NADA sai fora da janela 8h-18h; tentativa fora do horário
    // é reagendada para o próximo horário válido, nunca descartada.
    // ============================================================================
    function __campaignWindowCfg() {
      var cfg = { startHour: 8, endHour: 18 }
      try {
        var rec = app.findFirstRecordByFilter('app_controls', "key = 'campaign_window'")
        if (rec) {
          var meta = rec.get('metadata')
          var obj = null
          if (meta && typeof meta === 'object') obj = meta
          else {
            try {
              obj = JSON.parse(rec.getString('metadata') || '')
            } catch (_) {}
          }
          if (obj && typeof obj.start_hour === 'number') cfg.startHour = obj.start_hour
          if (obj && typeof obj.end_hour === 'number') cfg.endHour = obj.end_hour
        }
      } catch (_) {}
      return cfg
    }

    function computeNextBusinessWindowIso(hoursFromNow) {
      var cfg = __campaignWindowCfg()
      var addMs = (hoursFromNow || 2) * 3600 * 1000
      var target = new Date(Date.now() + addMs)

      // "br" representa o horário de Brasília escrito nos campos UTC da data —
      // matemática 100% em UTC explícito, imune ao fuso do servidor (JSVM roda em UTC).
      var br = new Date(target.getTime() - 3 * 3600000)

      var day = br.getUTCDay() // 0 = Domingo
      var hour = br.getUTCHours()

      // Se cair no domingo (day === 0), adia para segunda-feira às 09h00 de Brasília
      if (day === 0) {
        br.setUTCDate(br.getUTCDate() + 1)
        br.setUTCHours(cfg.startHour, 30, 0, 0)
      } else if (hour < cfg.startHour) {
        // Antes da abertura: ajusta para hoje, 30 min após a abertura
        br.setUTCHours(cfg.startHour, 30, 0, 0)
      } else if (hour >= cfg.endHour) {
        // Após o fechamento: ajusta para o próximo dia útil, 30 min após a abertura
        br.setUTCDate(br.getUTCDate() + 1)
        if (br.getUTCDay() === 0) {
          br.setUTCDate(br.getUTCDate() + 1)
        }
        br.setUTCHours(cfg.startHour, 30, 0, 0)
      }

      // Converte "br" (Brasília em campos UTC) de volta para UTC real (+3h)
      var targetUtcMs = br.getTime() + 3 * 3600000
      return new Date(targetUtcMs).toISOString()
    }

    // Consulta contagem e status de tentativas de um degrau para o cliente
    function getCustomerStepAttemptInfo(customerId, stepName) {
      var info = {
        attemptNumber: 1,
        maxAttempts: 3,
        previousAttempts: 0,
        lastStatus: '',
      }
      try {
        var attempts = app.findRecordsByFilter(
          'cadence_attempts',
          "customer_id = '" + customerId + "' && step = '" + stepName + "'",
          '-created',
          10,
          0,
        )
        if (attempts && attempts.length > 0) {
          info.previousAttempts = attempts.length
          info.attemptNumber = attempts.length + 1
          info.lastStatus = attempts[0].getString('status') || ''
        }
      } catch (_) {}
      return info
    }

    // Registra auditoria na coleção cadence_attempts (transparência total por cliente)
    function recordCadenceAttempt(data) {
      try {
        var col = app.findCollectionByNameOrId('cadence_attempts')
        var rec = new Record(col)
        rec.set('customer_id', data.customerId)
        rec.set('user_id', data.userId || '')
        rec.set('step', data.step)
        rec.set('attempt_number', data.attemptNumber || 1)
        rec.set('max_attempts', data.maxAttempts || 3)
        rec.set('status', data.status)
        rec.set('failure_reason', data.failureReason || '')
        rec.set('next_attempt_at', data.nextAttemptAt || '')
        rec.set('sent_at', data.sentAt || '')
        rec.set('wamid', data.wamid || '')
        rec.set('channel', data.channel || 'whatsapp')
        rec.set('message_preview', (data.messagePreview || '').substring(0, 160))
        rec.set('details', data.details ? JSON.stringify(data.details) : null)
        app.saveNoValidate(rec)
      } catch (attErr) {
        console.warn('[BIA_PERSISTENCE] Falha ao registrar cadence_attempts: ' + attErr.message)
      }
    }

    // ============================================================================
    // 1.1 PONTO ÚNICO DE ENVIO DE RETOMADAS / MARKETING (TEXTO E DOCUMENTOS)
    //
    // REGRAS DETERMINÍSTICAS (Mauro - Roteiro v0.0.1357):
    // (a) O degrau SÓ avança E a mensagem SÓ é gravada na coleção conversations
    //     quando o envio HTTP via Meta/Uazapi retorna SUCESSO (HTTP 2xx).
    // (b) Em falha, o degrau NÃO avança — a MESMA tentativa do degrau é reagendada
    //     automaticamente para o próximo horário válido dentro da janela 8h-18h,
    //     com limite de 3 tentativas antes de marcar falha permanente.
    // (c) Falha permanente é VISÍVEL (status 'permanent_failure', log e aviso), NUNCA silenciosa.
    // ============================================================================
    function sendPersistenceMarketingMessage(customer, text, userRecord, stepName, documentMedia) {
      var customerId = customer.id

      // Checagem inline de pausa
      if (!isReguaActiveNow()) {
        console.log(
          '[BIA_PERSISTENCE] [sendPersistenceMarketingMessage] Régua pausada durante o lote! Cancelando envio.',
        )
        return { ok: false, error: 'REGUA_PAUSADA', wamid: '' }
      }

      // ISOLAMENTO (11/11): régua genérica NUNCA envia para lead da campanha Vistage.
      // Texto da campanha sai SOMENTE pelo motor próprio (convite_vistage_landing.js).
      if (isCampaignLeadRecord(customer)) {
        console.log(
          '[BIA_PERSISTENCE] [sendPersistenceMarketingMessage] Lead da campanha Convite Vistage — BLOQUEADO na régua genérica (quem atende é a régua própria da campanha).',
        )
        return { ok: false, error: 'BLOQUEADO_CAMPANHA_VISTAGE', wamid: '' }
      }

      if (!text || typeof text !== 'string') {
        return { ok: false, error: 'TEXTO_VAZIO', wamid: '' }
      }

      var isRemarketingStep = stepName === 'remarketing' || stepName === 'nurturing_monthly'
      var cleaned = cleanWhatsAppFormat(text, isRemarketingStep)
      if (!cleaned || cleaned.length < 5) {
        return { ok: false, error: 'TEXTO_INVALIDO', wamid: '' }
      }

      // REGRA DE INTEGRIDADE RÍGIDA (Mauro - FALHA B):
      // Se for passo de remarketing/retomada, o texto DEVE ser integral e conter
      // os marcos obrigatórios de fechamento ("responder OK" e "responda NÃO").
      // TRAVAS: Mínimo >= 350 caracteres E MÁXIMO <= 4096 caracteres.
      if (isRemarketingStep) {
        var hasOkGate =
          cleaned.indexOf('responder OK') !== -1 || cleaned.indexOf('responda OK') !== -1
        var hasNaoGate =
          cleaned.indexOf('responda NÃO') !== -1 || cleaned.indexOf('responda NAO') !== -1
        var isMinLength = cleaned.length >= 350
        var isWithinMaxLength = cleaned.length <= 4096

        if (!hasOkGate || !hasNaoGate || !isMinLength || !isWithinMaxLength) {
          var failureReason = !isWithinMaxLength
            ? 'MENSAGEM_EXCEDE_4096_CARACTERES'
            : !isMinLength
              ? 'MENSAGEM_ABAIXO_350_CARACTERES'
              : 'MENSAGEM_SEM_GATES_OK_NAO'

          console.error(
            '[BIA_PERSISTENCE] FALHA GRAVE DE INTEGRIDADE: Disparo abortado para ' +
              customer.id +
              ' (motivo: ' +
              failureReason +
              ', tam: ' +
              cleaned.length +
              ', hasOk: ' +
              hasOkGate +
              ', hasNao: ' +
              hasNaoGate +
              '). ENVIO ABORTADO!',
          )
          try {
            var errLogsCol = app.findCollectionByNameOrId('system_logs')
            var errLogRec = new Record(errLogsCol)
            errLogRec.set('user_id', userRecord ? userRecord.id : '')
            errLogRec.set('type', 'whatsapp_ai_send_error')
            errLogRec.set(
              'message',
              'Bloqueio de integridade (' +
                failureReason +
                '): ' +
                (customer.getString('phone') || customer.id) +
                ' (' +
                cleaned.length +
                ' chars)',
            )
            errLogRec.set(
              'payload',
              JSON.stringify({
                customer_id: customer.id,
                step: stepName,
                text_length: cleaned.length,
                max_allowed: 4096,
                min_allowed: 350,
                preview: cleaned.substring(0, 150),
                error: failureReason,
              }),
            )
            app.saveNoValidate(errLogRec)
          } catch (_) {}
          return { ok: false, error: failureReason, wamid: '' }
        }
      }

      var rawCustTags = customer.get('tags') || []
      var custTagsStr = JSON.stringify(rawCustTags).toLowerCase()
      if (
        custTagsStr.includes('telefone_corrompido') ||
        custTagsStr.includes('telefone_invalido') ||
        custTagsStr.includes('erro_numero_whatsapp')
      ) {
        console.log(
          '[BIA_PERSISTENCE] [sendPersistenceMarketingMessage] Pulando cliente com telefone inválido/corrompido: ' +
            customerId,
        )
        return { ok: false, error: 'TELEFONE_INVALIDO_TAG', wamid: '' }
      }

      var toPhone = customer.getString('phone') || customer.get('phone') || ''
      toPhone = String(toPhone).replace(/\D/g, '')
      if (toPhone.startsWith('0') && toPhone.length >= 11) {
        toPhone = toPhone.substring(1)
      }
      if (toPhone.length === 8 || toPhone.length === 9) {
        toPhone = '48' + toPhone
      }
      if (toPhone.length < 10) {
        return { ok: false, error: 'TELEFONE_CURTO', wamid: '' }
      }
      if (toPhone.length > 13) {
        console.warn(
          '[BIA_PERSISTENCE] Telefone com mais de 13 dígitos (' +
            toPhone +
            '). Bloqueando envio para evitar erro Meta 131009.',
        )
        return { ok: false, error: 'TELEFONE_LONGO_MAIS_13_DIGITOS', wamid: '' }
      }
      if (!toPhone.startsWith('55') && toPhone.length <= 11) {
        toPhone = '55' + toPhone
      }

      var token = ''
      var phoneId = ''
      var userId = ''

      if (userRecord) {
        token = userRecord.getString('meta_whatsapp_access_token') || ''
        phoneId = userRecord.getString('meta_whatsapp_phone_number_id') || ''
        userId = userRecord.id || ''
      }

      if (!token)
        token = $os.getenv('WHATSAPP_TOKEN') || $os.getenv('META_WHATSAPP_ACCESS_TOKEN') || ''
      if (!phoneId)
        phoneId =
          $os.getenv('WHATSAPP_PHONE_ID') || $os.getenv('META_WHATSAPP_PHONE_NUMBER_ID') || ''

      if (!token || !phoneId) {
        console.warn(
          '[BIA_PERSISTENCE] [sendPersistenceMarketingMessage] Credenciais Meta ausentes.',
        )
        return { ok: false, error: 'CREDENCIAIS_META_AUSENTES', wamid: '' }
      }

      // APPSECRET_PROOF (v0.0.1425): com "Require App Secret" ativo no app Meta,
      // todo POST de envio para a Cloud API precisa da assinatura HMAC-SHA256 do
      // access token com o App Secret (erro code=100 "appsecret_proof is required
      // but not provided" nos logs de 14:00). Credenciais: meta_app_secret do
      // usuário -> meta_instagram_app_secret -> env META_APP_SECRET (mesmo rito
      // dos hooks meta_messenger_save_and_subscribe e meta_token_paths_probe).
      var waProofSecret = ''
      try {
        var proofUser =
          userRecord ||
          ($app.findRecordsByFilter(
            'users',
            "meta_whatsapp_access_token != ''",
            '-updated',
            1,
            0,
          ) || [])[0]
        if (proofUser) {
          waProofSecret = (proofUser.getString('meta_app_secret') || '').trim()
          if (!waProofSecret)
            waProofSecret = (proofUser.getString('meta_instagram_app_secret') || '').trim()
        }
      } catch (_) {}
      if (!waProofSecret) {
        try {
          waProofSecret = String($os.getenv('META_APP_SECRET') || '').trim()
        } catch (_) {}
      }
      var waProofParam = function (accessToken) {
        if (!waProofSecret || !accessToken) return ''
        try {
          return '?appsecret_proof=' + $security.hs256(String(accessToken), waProofSecret)
        } catch (_) {
          return ''
        }
      }

      var normalizedCurrent = normalizeTextForDedup(cleaned)

      // Deduplicação estrita contra system_logs recentes de whatsapp_ai_send
      try {
        var recentLogs = app.findRecordsByFilter(
          'system_logs',
          "type = 'whatsapp_ai_send' && payload ~ '" + customerId + "'",
          '-created',
          5,
          0,
        )
        for (var lIdx = 0; lIdx < recentLogs.length; lIdx++) {
          var logItem = recentLogs[lIdx]
          var pStr = logItem.getString('payload') || ''
          try {
            var pObj = JSON.parse(pStr)
            var sentText = pObj.full_text || pObj.preview || ''
            if (sentText) {
              var normSent = normalizeTextForDedup(sentText)
              if (
                normSent === normalizedCurrent ||
                (normSent.length >= 80 && normalizedCurrent.indexOf(normSent) === 0)
              ) {
                console.log(
                  '[BIA_PERSISTENCE] DEDUP ATIVADO: Mensagem já enviada anteriormente para ' +
                    customerId +
                    '. Bloqueando duplicata.',
                )
                return { ok: false, error: 'DEDUP_MENSAGEM_JA_ENVIADA', wamid: '' }
              }
            }
          } catch (_) {}
        }
      } catch (dedupErr) {
        console.warn('[BIA_PERSISTENCE] Aviso dedup: ' + dedupErr.message)
      }

      // REGRA DE OURO (Mauro):
      // Na régua de retomada/remarketing (1º disparo): NENHUM link e NENHUM anexo.
      var textToSend = cleaned
      if (
        stepName !== 'remarketing' &&
        stepName !== 'nurturing_monthly' &&
        documentMedia &&
        documentMedia.link
      ) {
        var directLink = documentMedia.link
        if (textToSend.indexOf(directLink) === -1) {
          var docLabel = documentMedia.caption || 'Material oficial'
          textToSend = textToSend + '\n\n📄 *' + docLabel + ':*\n' + directLink
        }
      }

      // =========================================================================
      // DISPARO HTTP DE TEXTO PARA A META GRAPH API v21.0
      // ATENÇÃO: NADA É GRAVADO EM CONVERSATIONS ANTES DO RETORNO DE SUCESSO!
      // =========================================================================
      var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages' + waProofParam(token)
      var isOk = false
      var sendRes = null
      var extractedWamid = ''
      var httpErrorMessage = ''

      // =========================================================================
      // TEMPLATE COMO FALLBACK (v0.0.1549, 28/11/2026)
      //
      // A régua envia TEXTO LIVRE. Fora da janela de 24h do WhatsApp — o caso
      // normal de uma retomada D+1/D+3/D+7/D+14 — a Meta rejeita texto livre
      // (erro 131047) e a mensagem nunca chega. Antes disso o teto diário era
      // consumido e a fila (centenas de contatos vencidos) não escoava.
      //
      // Agora: tenta texto livre; se a Meta recusar por janela/necessidade de
      // template, reenvia como TEMPLATE aprovado. O texto da régua continua
      // sendo o preferido (é onde estão os gates OK/NÃO); o template é a rede.
      // =========================================================================
      var TPL_RETOMADA = 'brf_retomada_imovel'
      var TPL_RETOMADA_LANG = 'pt_BR'
      var primeiroNome = ''
      try {
        var nomeCompleto = String(customer.getString('name') || '').trim()
        if (nomeCompleto) {
          primeiroNome = nomeCompleto.split(/\s+/)[0]
          // Sem unicode property escapes (\p{L}) — o motor do Skip Cloud roda
          // goja e não garante suporte. Filtro conservador de caracteres.
          primeiroNome = primeiroNome.replace(/[^A-Za-zÀ-ÿ\s'-]/g, '').substring(0, 40)
          primeiroNome = primeiroNome.trim()
        }
      } catch (_) {}
      if (!primeiroNome) primeiroNome = 'tudo bem'

      function enviarTemplateRetomada(motivo) {
        try {
          var resTpl = $http.send({
            url: url,
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: toPhone,
              type: 'template',
              template: {
                name: TPL_RETOMADA,
                language: { code: TPL_RETOMADA_LANG },
                components: [
                  {
                    type: 'body',
                    parameters: [{ type: 'text', text: primeiroNome }],
                  },
                ],
              },
            }),
            timeout: 20,
          })
          var okTpl = !!(resTpl && resTpl.statusCode >= 200 && resTpl.statusCode < 300)
          console.log(
            '[BIA_PERSISTENCE] Fallback TEMPLATE (' +
              motivo +
              ') para ' +
              toPhone +
              ': ok=' +
              okTpl +
              ' status=' +
              (resTpl ? resTpl.statusCode : 'none'),
          )
          if (okTpl) {
            try {
              var logTplCol = app.findCollectionByNameOrId('system_logs')
              var logTpl = new Record(logTplCol)
              logTpl.set('user_id', userId || '')
              logTpl.set('type', 'regua_template_fallback')
              logTpl.set(
                'message',
                'Retomada enviada por TEMPLATE (texto livre recusado: ' +
                  motivo +
                  ') para ' +
                  toPhone,
              )
              logTpl.set(
                'payload',
                JSON.stringify({
                  customer_id: customerId,
                  step: stepName,
                  template: TPL_RETOMADA,
                  motivo: motivo,
                }),
              )
              app.saveNoValidate(logTpl)
            } catch (_) {}
          }
          return okTpl ? resTpl : null
        } catch (errTpl) {
          console.warn('[BIA_PERSISTENCE] Falha no fallback de template: ' + String(errTpl))
          return null
        }
      }

      try {
        sendRes = $http.send({
          url: url,
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toPhone,
            type: 'text',
            text: { preview_url: true, body: textToSend },
          }),
          timeout: 20,
        })

        // Se a Meta recusou por janela de 24h / texto livre, cai para template.
        if (sendRes && sendRes.statusCode >= 400) {
          var corpoErro = String(sendRes.raw || sendRes.body || '')
          var erroMeta = {}
          try {
            erroMeta = (sendRes.json && sendRes.json.error) || {}
          } catch (_) {}
          var codigoMeta = String(erroMeta.code || '')
          var ehJanelaFechada =
            codigoMeta === '131047' ||
            corpoErro.indexOf('131047') !== -1 ||
            corpoErro.indexOf('re-engagement') !== -1 ||
            corpoErro.indexOf('24 hour') !== -1 ||
            corpoErro.indexOf('24h') !== -1 ||
            (erroMeta.error_subcode && String(erroMeta.error_subcode) === '131047')
          if (ehJanelaFechada) {
            var resFallback = enviarTemplateRetomada('janela_24h_fechada')
            if (resFallback) {
              sendRes = resFallback
            }
          }
        }

        if (sendRes && sendRes.statusCode >= 200 && sendRes.statusCode < 300) {
          isOk = true
          try {
            var parsedRes =
              typeof sendRes.json === 'object' && sendRes.json !== null
                ? sendRes.json
                : JSON.parse(sendRes.raw || sendRes.body || '{}')
            if (parsedRes && parsedRes.messages && parsedRes.messages[0]) {
              extractedWamid = parsedRes.messages[0].id || ''
            }
          } catch (_) {}
        } else {
          httpErrorMessage = sendRes
            ? 'HTTP ' + sendRes.statusCode + ': ' + (sendRes.raw || sendRes.body || '')
            : 'Sem resposta do servidor'
        }
      } catch (httpErr) {
        httpErrorMessage = 'Exceção HTTP: ' + httpErr.message
        console.error('[BIA_PERSISTENCE] Erro HTTP Meta: ' + httpErr.message)
      }

      // =========================================================================
      // REGRA DE OURO (Mauro - Roteiro v0.0.1357):
      // Apenas quando isOk === true (HTTP 2xx confirmado) a mensagem é gravada
      // na tabela conversations. Se falhar, conversations NUNCA é poluída com
      // mensagens fantasmas não entregues.
      // =========================================================================
      if (isOk) {
        try {
          var convCol = app.findCollectionByNameOrId('conversations')
          var conv = new Record(convCol)
          conv.set('user_id', userId || customer.getString('user_id') || '')
          conv.set('customer_id', customerId)
          conv.set('sender', 'ai')
          conv.set('content', textToSend)
          conv.set('channel', 'whatsapp')
          // DEFEITO 2: 'remarketing' NÃO pertence ao enum follow_up_step de
          // conversations (d1, d3, d7, d14, nurturing_monthly, finalizado).
          // Retomada de remarketing é mapeada para o degrau válido 'd1' —
          // é o próximo degrau real da régua após a retomada (log "Próximo degrau: d1").
          // Enum NÃO é alterado; os demais degraus já são valores válidos.
          var convFollowUpStep = stepName || ''
          if (convFollowUpStep === 'remarketing') convFollowUpStep = 'd1'
          conv.set('follow_up_step', convFollowUpStep)
          conv.set('last_follow_up_at', new Date().toISOString())
          app.save(conv)
        } catch (cErr) {
          console.warn('[BIA_PERSISTENCE] Aviso ao registrar conversa: ' + cErr.message)
        }
      }

      // Se o envio do texto teve sucesso e há documento a anexar:
      var docSent = false
      if (
        isOk &&
        stepName !== 'remarketing' &&
        stepName !== 'nurturing_monthly' &&
        documentMedia &&
        documentMedia.link
      ) {
        try {
          var docPayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toPhone,
            type: 'document',
            document: {
              link: documentMedia.link,
              filename: documentMedia.filename || 'Material.pdf',
            },
          }
          if (documentMedia.caption) {
            docPayload.document.caption = documentMedia.caption
          }

          var docRes = $http.send({
            url: url,
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(docPayload),
            timeout: 25,
          })
          if (docRes && docRes.statusCode >= 200 && docRes.statusCode < 300) {
            docSent = true
            console.log('[BIA_PERSISTENCE] Documento WhatsApp enviado com sucesso para ' + toPhone)
          } else {
            console.warn(
              '[BIA_PERSISTENCE] Envio do documento retornou status ' +
                (docRes ? docRes.statusCode : 'null') +
                ' (link já entregue no corpo do texto)',
            )
          }
        } catch (docErr) {
          console.warn('[BIA_PERSISTENCE] Falha ao enviar anexo de documento: ' + docErr.message)
        }
      }

      // Registrar system_logs (type='whatsapp_ai_send')
      try {
        var logsCol = app.findCollectionByNameOrId('system_logs')
        var logRec = new Record(logsCol)
        logRec.set('user_id', userId || '')
        logRec.set('type', 'whatsapp_ai_send')
        logRec.set(
          'message',
          isOk
            ? 'Retomada de persistência (' +
                (stepName || 'followup') +
                ') enviada com sucesso para ' +
                toPhone +
                (docSent ? ' [com documento anexo]' : '')
            : 'Falha ao enviar retomada de persistência (' +
                (stepName || 'followup') +
                ') para ' +
                toPhone,
        )
        logRec.set(
          'details',
          JSON.stringify({
            statusCode: sendRes ? sendRes.statusCode : 0,
            response: sendRes ? sendRes.json || sendRes.body : null,
            phone_id: phoneId,
            to: toPhone,
            wamid: extractedWamid,
            step: stepName || '',
            customer_id: customerId,
            document_sent: docSent,
            error: isOk ? null : httpErrorMessage,
            document_info: documentMedia
              ? { filename: documentMedia.filename, link: documentMedia.link }
              : null,
          }),
        )
        logRec.set(
          'payload',
          JSON.stringify({
            preview: cleaned.substring(0, 120),
            full_text: cleaned,
            customer_id: customerId,
            follow_up_step: stepName || '',
            wamid: extractedWamid,
            document_sent: docSent,
            status: isOk ? 'sent' : 'failed',
          }),
        )
        app.saveNoValidate(logRec)
      } catch (logErr) {
        console.warn('[BIA_PERSISTENCE] Falha ao gravar log whatsapp_ai_send: ' + logErr.message)
      }

      return {
        ok: isOk,
        wamid: extractedWamid,
        error: isOk ? '' : httpErrorMessage || 'FALHA_ENVIO_HTTP',
        preview: cleaned.substring(0, 160),
      }
    }

    // ============================================================================
    // 2. FORMATAÇÃO E SANITIZAÇÃO DE TEXTO DO WHATSAPP
    // ============================================================================
    function cleanWhatsAppFormat(text, isRemarketing) {
      if (!text || typeof text !== 'string') return ''
      var out = text

      // Remove tags de máquina internas e colchetes
      out = out.replace(/\[STATUS:[^\]]*\]/gi, '')
      out = out.replace(/\[PHASE:[^\]]*\]/gi, '')
      out = out.replace(/\[FOLLOW_UP_STEP:[^\]]*\]/gi, '')
      out = out.replace(/\[PROMISE_CONTEXT:[^\]]*\]/gi, '')
      out = out.replace(/\[PROMISE_PENDING:[^\]]*\]/gi, '')
      out = out.replace(/\[HANDOVER:[^\]]*\]/gi, '')
      out = out.replace(/\[PERMUTA\]/gi, '')
      out = out.replace(/\[PROFILE:[^\]]*\]/gi, '')
      out = out.replace(/\[PRICE_RANGE:[^\]]*\]/gi, '')
      out = out.replace(/\[NEIGHBORHOOD:[^\]]*\]/gi, '')
      out = out.replace(/\[URGENCY:[^\]]*\]/gi, '')
      out = out.replace(/\[AUDIO\]/gi, '')
      out = out.replace(/\[VIDEO\]/gi, '')

      // Remove markdown inválido no WhatsApp
      out = out.replace(/^#{1,6}\s+/gm, '')
      out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g, '$1: $2')

      // Normaliza quebras triplas
      out = out.replace(/\n{3,}/g, '\n\n')

      // REGRA DE OURO (Mauro):
      // Os 4 textos de Remarketing/Retomada aprovados têm entre 800 e 1100 caracteres.
      // NUNCA truncar textos de remarketing/retomada!
      // Para follow-ups curtos (D+1, D+3...), manter limite de segurança alto (1500 chars).
      if (!isRemarketing && out.length > 1500) {
        var truncated = out.substring(0, 1500)
        var lastPeriod = Math.max(
          truncated.lastIndexOf('.\n'),
          truncated.lastIndexOf('!\n'),
          truncated.lastIndexOf('?\n'),
          truncated.lastIndexOf('\n\n'),
          truncated.lastIndexOf('.'),
        )
        if (lastPeriod > 1000) {
          out = truncated.substring(0, lastPeriod + 1).trim()
        } else {
          out = truncated.trim() + '...'
        }
      }

      // ==========================================================================
      // CLÁUSULA DE SAÍDA — desativada em 03/12/2026.
      // A tentativa anterior (inserida em cleanWhatsAppFormat) fez o backend
      // entrar em loop de restart (502). Investigar antes de reintroduzir:
      // provavelmente o texto com acento e \n dentro desta função, que roda no
      // caminho quente de cada envio, nao e o problema em si — mas so um teste
      // isolado prova. Reativar apenas com prova em ambiente de teste.
      // Enquanto isso, o unico passo da regua com saida e remarketing/nurturing.
      // ==========================================================================
      try {
        var jaTemSaida =
          out.indexOf('responda NÃO') !== -1 ||
          out.indexOf('responda NAO') !== -1 ||
          out.indexOf('responder NÃO') !== -1 ||
          out.indexOf('responder NAO') !== -1 ||
          out.indexOf('responda SAIR') !== -1 ||
          out.indexOf('responda PARAR') !== -1
        if (!jaTemSaida && out.length > 20) {
          out = out.trim() + '\n\nSe preferir não receber mais mensagens, é só responder NÃO.'
        }
      } catch (_) {}

      return out.trim()
    }

    function normalizeTextForDedup(txt) {
      if (!txt) return ''
      return String(txt).replace(/\s+/g, ' ').trim().toLowerCase()
    }

    // ============================================================================
    // 3. JANELA DE HORÁRIO COMERCIAL (America/Sao_Paulo UTC-3: 08h00 às 18h00, seg a sáb)
    // REGISTRO ÚNICO DE REGRAS (bia_rules_registry.js): interruptor + limites vêm
    // da chave campaign_window em app_controls (fallback: 8h-18h seg-sáb BRT).
    // ============================================================================
    function isCampaignWindowOpenNow() {
      try {
        var rec = app.findFirstRecordByFilter('app_controls', "key = 'campaign_window'")
        if (rec && !rec.getBool('is_active')) return false // janela desligada
      } catch (_) {}
      var now = new Date()
      var brTime = new Date(now.getTime() - 3 * 3600000)
      var dayOfWeek = brTime.getUTCDay()
      if (dayOfWeek === 0) return false // Domingo pausado por respeito comercial

      var cfg = __campaignWindowCfg()
      var hours = brTime.getUTCHours()
      return hours >= cfg.startHour && hours < cfg.endHour
    }

    if (!isCampaignWindowOpenNow()) {
      console.log(
        '[BIA_PERSISTENCE] Fora da janela de campanha (campaign_window em app_controls; padrão 08h-18h seg-sáb BRT). Pausando execução.',
      )
      __12AaGate('janela')
      return
    }

    // ============================================================================
    // 3.1 ANTI-SPAM DA RÉGUA (v20-canonica 12-A, dono 08/12/2026):
    // agendador aleatório + remessa variável + intervalo 15-50 min. O cron acorda
    // TODO MINUTO ('* * * * *'), mas só prossige quando next_batch_at (sorteada na
    // remessa anterior) chegou. Estado em app_controls key 'regua_anti_spam_state'
    // (metadata, NADA novo em users, NADA de coleção nova). Idempotente por
    // natureza: cada remessa sorteia a PRÓXIMA janela — no mesmo minuto nunca há
    // duas remessas, e um re-disparo do cron encontra next_batch_at no futuro.
    // ============================================================================
    function __12AreadState() {
      try {
        var rec = app.findFirstRecordByFilter('app_controls', "key = 'regua_anti_spam_state'")
        if (rec) {
          var meta = rec.get('metadata')
          var obj = null
          if (meta && typeof meta === 'object') obj = meta
          else {
            try {
              obj = JSON.parse(rec.getString('metadata') || '')
            } catch (_) {}
          }
          // PROVA 09/12 20:39Z (crons/20:39:00.019): mesmo após o rearm, o tick das
          // 20:39 voltou a "next_batch_at vencido/ausente (valor antigo: vazio)" —
          // neste JSVM o json lido POR RECORD também chega como ARRAY DE BYTES
          // ([123,34,...] = '{"...":...}'), e o branch object/string acima engolia
          // os dois => estado SEMPRE {}. Decodifica bytes antes de decidir.
          if (
            (!obj || typeof obj !== 'object' || Array.isArray(obj)) &&
            meta &&
            typeof meta.length === 'number'
          ) {
            try {
              var __stStr = ''
              for (var __si = 0; __si < meta.length; __si++) {
                __stStr += String.fromCharCode(meta[__si] & 0xff)
              }
              obj = JSON.parse(__stStr)
            } catch (_) {}
          }
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            // CORREÇÃO 09/12 (dono): metadata sem next_batch_at => FALLBACK para o
            // campo value do registro FIXO regua_anti_spam_state (id tf86dvz4abzem0g).
            if (!obj.next_batch_at) {
              try {
                var __fbRow = app
                  .db()
                  .newQuery(
                    "SELECT value FROM app_controls WHERE id = 'tf86dvz4abzem0g' AND key = 'regua_anti_spam_state' LIMIT 1",
                  )
                  .one()
                var __fbVal = __fbRow ? String(__fbRow.value || '') : ''
                if (__fbVal) {
                  if (__fbVal.indexOf('{') === 0) {
                    var __fbObj = JSON.parse(__fbVal)
                    if (__fbObj && __fbObj.next_batch_at) obj.next_batch_at = __fbObj.next_batch_at
                  } else if (/^\d+$/.test(__fbVal)) {
                    // CORREÇÃO 10/12 (dono): o registro tf86dvz4abzem0g tem
                    // value='1796826600' — epoch em SEGUNDOS crus, que o branch
                    // ISO acima rejeitava (new Date('1796826600') = invalid) e
                    // devolvia undefined => faltam_seg -1796763060 nos logs.
                    // Dígitos puros => epoch em segundos (× 1000 para Date).
                    var __fbEpochMs = parseInt(__fbVal, 10) * 1000
                    if (!isNaN(__fbEpochMs) && __fbEpochMs > 0) {
                      obj.next_batch_at = new Date(__fbEpochMs).toISOString()
                    }
                  } else if (!isNaN(new Date(__fbVal).getTime())) {
                    obj.next_batch_at = __fbVal
                  }
                }
              } catch (_) {}
            }
            return obj
          }
        }
      } catch (_) {}
      return {}
    }

    function __12AwriteState(obj, mergeExtra) {
      try {
        // CORREÇÃO (prova 08/12 19:11Z): findFirstRecordByFilter LANÇA
        // 'sql: no rows in result set' quando o estado ainda não existe — e o
        // throw caía no catch externo, tornando o branch de CRIAÇÃO inalcançável.
        // Resultado provado nos logs: 3 remessas sortadas em minutos seguidos
        // (19:09, 19:10, 19:11) porque next_batch_at nunca gravava. O lookup
        // agora tem try próprio: sem registro => cria novo.
        var rec = null
        try {
          rec = app.findFirstRecordByFilter('app_controls', "key = 'regua_anti_spam_state'")
        } catch (noRowsErr) {
          rec = null
        }
        var col = null
        try {
          col = app.findCollectionByNameOrId('app_controls')
        } catch (_) {}
        if (!rec) {
          rec = new Record(col)
          rec.set('key', 'regua_anti_spam_state')
          rec.set('is_active', true)
          rec.set(
            'description',
            'Estado interno do anti-spam 12-A da régua (next_batch_at, ultimo_tamanho, ultimo_segundo). Alterar manualmente NÃO é recomendado.',
          )
        }
        // 12-A: merge SEMPRE sobre o estado JÁ gravado — marcadores transitórios
        // (ex. ultimo_minuto_bloqueio_br) não podem apagar next_batch_at.
        var __12Afinal = {}
        try {
          var metaAtual = rec.get('metadata')
          if (metaAtual && typeof metaAtual === 'object' && typeof metaAtual.length === 'number') {
            // json por record também chega como ARRAY DE BYTES neste JSVM (prova
            // 09/12 20:39Z) — decodifica antes do merge, senão o merge descarta
            // next_batch_at/ultimo_tamanho já gravados.
            var __mStr = ''
            for (var __mi = 0; __mi < metaAtual.length; __mi++) {
              __mStr += String.fromCharCode(metaAtual[__mi] & 0xff)
            }
            metaAtual = __mStr
          }
          if (metaAtual && typeof metaAtual === 'object' && !Array.isArray(metaAtual)) {
            __12Afinal = metaAtual
          } else if (typeof metaAtual === 'string' && metaAtual) {
            __12Afinal = JSON.parse(metaAtual)
          }
        } catch (_) {}
        if (!__12Afinal || typeof __12Afinal !== 'object' || Array.isArray(__12Afinal)) {
          __12Afinal = {}
        }
        for (var mk1 in obj) __12Afinal[mk1] = obj[mk1]
        if (mergeExtra) for (var mk2 in mergeExtra) __12Afinal[mk2] = mergeExtra[mk2]
        rec.set('metadata', __12Afinal)
        app.saveNoValidate(rec)
        return true
      } catch (stErr) {
        console.warn('[BIA_PERSISTENCE] [12A] Falha ao gravar estado anti-spam: ' + stErr.message)
        return false
      }
    }

    function __12Aauditoria(tipo, detalhes) {
      try {
        var colLogs = app.findCollectionByNameOrId('system_logs')
        var logRec = new Record(colLogs)
        logRec.set('user_id', activeUserRecord ? activeUserRecord.id : '')
        logRec.set('type', tipo)
        logRec.set('message', detalhes.message || '')
        logRec.set('payload', JSON.stringify(detalhes))
        app.saveNoValidate(logRec)
      } catch (lgErr) {
        console.warn(
          '[BIA_PERSISTENCE] [12A] Falha ao gravar auditoria em system_logs: ' + lgErr.message,
        )
      }
    }

    // 12-A (dono) — leitura do TETO DIÁRIO: SEMPRE de app_controls.regua_daily_cap
    // (is_active=true + metadata.cap). PROVA 09/12 20:32Z (log crú no stream hooks):
    // neste JSVM o SQL devolve metadata (json) como ARRAY DE BYTES —
    // [123,34,99,97,112,34,...] é '{"cap":...'. typeof [] === 'object', então ler
    // .cap direto do array dava undefined => "cap ausente" FALSO com o registro
    // correto no banco. Decodifica bytes => string JSON antes de parsear.
    function __12AreadCap() {
      try {
        var capRow = app
          .db()
          .newQuery(
            "SELECT is_active, metadata FROM app_controls WHERE key = 'regua_daily_cap' LIMIT 1",
          )
          .one()
        if (!capRow) return { cap: 0, motivo: 'registro ausente' }
        var rawActive = capRow.is_active
        var capActive =
          rawActive === 1 || rawActive === true || rawActive === '1' || rawActive === 'true'
        var metaCap = null
        try {
          var metaObj = capRow.metadata
          if (metaObj && typeof metaObj.length === 'number') {
            var __capBytes = metaObj
            var __capStr = ''
            for (var __ci = 0; __ci < __capBytes.length; __ci++) {
              __capStr += String.fromCharCode(__capBytes[__ci] & 0xff)
            }
            metaObj = __capStr
          }
          if (metaObj && typeof metaObj === 'object') metaCap = metaObj.cap
          else if (typeof metaObj === 'string' && metaObj) metaCap = JSON.parse(metaObj).cap
        } catch (_) {}
        console.log(
          '[BIA_PERSISTENCE] [12A] regua_daily_cap lido: is_active=' +
            rawActive +
            ' metadata.cap=' +
            String(metaCap),
        )
        if (!capActive) return { cap: 0, motivo: 'is_active != true' }
        if (metaCap === null || metaCap === undefined || metaCap === '') {
          return { cap: 0, motivo: 'metadata.cap ausente' }
        }
        var capVal = parseInt(String(metaCap), 10)
        if (isNaN(capVal) || capVal <= 0) return { cap: 0, motivo: 'metadata.cap inválido' }
        return { cap: capVal, motivo: '' }
      } catch (capErr) {
        console.warn(
          '[BIA_PERSISTENCE] [12A] erro na leitura de regua_daily_cap: ' + capErr.message,
        )
        return { cap: 0, motivo: 'erro de leitura: ' + capErr.message }
      }
    }

    var __12Astate = __12AreadState()
    var __12AnowMs = Date.now()
    var __12AnowBrMin = new Date(__12AnowMs - 3 * 3600000).toISOString().substring(0, 16) // minuto BRT corrente
    // 12-A CORREÇÃO 09/12: dedupe do log 'cap ausente' em MEMÓRIA DE TICK (o estado
    // no banco NÃO pode ser tocado a cada tick — era isso que fazia o updated de
    // regua_daily_cap/regua_anti_spam_state mudar a cada minuto e alimentar o
    // histórico de regras com toques automáticos).
    var __12AcapAusenteMinLogado = null
    var __12AbloqueioMinLogado = null

    // 12-A PROVA (09/12): o teto é lido ANTES da guarda de entrada e auditado 1x
    // por HORA (dedupe no estado: 1 write/hora, nunca 1 por tick) — assim o
    // system_logs regua_anti_spam/teto_dia mostra o valor REAL vindo do banco
    // (hoje 250) mesmo nos ticks em que a guarda ainda bloqueia a remessa.
    var __12AcfgCap = __12AreadCap()
    if (__12Astate.ultimo_hora_teto_logada !== __12AnowBrMin.substring(0, 13)) {
      __12AwriteState({}, { ultimo_hora_teto_logada: __12AnowBrMin.substring(0, 13) })
      if (__12AcfgCap.cap > 0) {
        __12Aauditoria('regua_anti_spam', {
          tipo: 'teto_dia',
          teto: __12AcfgCap.cap,
          origem: 'app_controls.regua_daily_cap.metadata.cap',
          message: 'teto_dia: teto=' + __12AcfgCap.cap + ' lido do banco — régua ativa',
        })
      }
    }

    // ===========================================================================
    // 12-A (dono) GUARDA DE ENTRADA — DEFINITIVA.
    // O estado vem DO BANCO (app_controls.regua_anti_spam_state), nunca de
    // variável em memória/top-level: cada tick do cron é um escopo novo no JSVM.
    // Se now < next_batch_at: SAIR ANTES de qualquer sorteio, sem gravar remessa.
    // ===========================================================================
    var __12AnextMs = __12Astate.next_batch_at ? new Date(__12Astate.next_batch_at).getTime() : 0
    var __12AnextValido = !isNaN(__12AnextMs) && __12AnextMs > 0
    // CORREÇÃO 09/12 (prova 20:31Z + logs 20:09-20:15): a guarda estava INVERTIDA —
    // executava a remessa COM next_batch_at no FUTURO (gaps de 0,3-1,4 min medidos
    // pelo dono) e só bloqueava quando ele VENCIA. Ordem correta:
    //   (a) sem next_batch_at (isNaN/0) => agenda agora (now + intervalo sorteado
    //       15-50 min) e SAIR sem executar, com log 'sem_agendamento' (sem número
    //       absurdo de faltam_seg);
    //   (b) next_batch_at no FUTURO => bloquear (aguardando_next_batch, faltam_seg
    //       = (nextMs - nowMs)/1000, sempre >= 0);
    //   (c) next_batch_at vencido => EXECUTAR (seguir o fluxo adiante).
    if (!__12AnextValido) {
      var __12AintAgenda = Math.floor(Math.random() * 36) + 15 // 15-50 min
      var __12Arearm = new Date(__12AnowMs + __12AintAgenda * 60000)
      __12AwriteState({}, { next_batch_at: __12Arearm.toISOString() })
      console.warn(
        '[BIA_PERSISTENCE] [12A] sem_agendamento (next_batch_at ausente/inválido) — agendado para ' +
          __12Arearm.toISOString() +
          ' (+' +
          __12AintAgenda +
          'min)',
      )
      __12Aauditoria('regua_anti_spam', {
        tipo: 'agendamento_criado',
        motivo: 'sem_agendamento',
        next_batch_at_novo: __12Arearm.toISOString(),
        intervalo_sorteado_min: __12AintAgenda,
        message:
          'agendamento_criado: sem_agendamento — próxima remessa em +' +
          __12AintAgenda +
          'min (' +
          __12Arearm.toISOString() +
          ')',
      })
      __12AaGate('sem_agendamento')
      return
    }
    if (__12AnowMs < __12AnextMs) {
      // 12-A CORREÇÃO 09/12: dedupe do log de bloqueio em MEMÓRIA DE TICK — gravar
      // ultimo_minuto_bloqueio_br no estado tocava o registro regua_anti_spam_state
      // TODO TICK (o "updated muda a cada minuto" do dono). O registro de estado
      // só é gravado quando muda next_batch_at de verdade (12-A(E)).
      if (__12AbloqueioMinLogado !== __12AnowBrMin) {
        var __12Afaltam = Math.max(0, Math.ceil((__12AnextMs - __12AnowMs) / 1000))
        __12AbloqueioMinLogado = __12AnowBrMin
        __12Aauditoria('regua_anti_spam', {
          tipo: 'remessa_bloqueada',
          motivo: 'aguardando_next_batch',
          next_batch_at: __12Astate.next_batch_at,
          faltam_seg: __12Afaltam,
          message:
            'remessa_bloqueada: aguardando_next_batch — faltam ' +
            __12Afaltam +
            's (next_batch_at ' +
            __12Astate.next_batch_at +
            ')',
        })
      }
      __12AaGate('aguardando_next_batch')
      return
    }
    // next_batch_at vencido: remessa liberada — segue o fluxo.

    // 12-A CORREÇÃO (prova de execução 08/12, erro crú em crons: "ReferenceError:
    // nowIso is not defined at pb.js:674"): o JSVM executa o callback em strict mode
    // — atribuir a nowIso/nowMsGlobal sem declaração lança ReferenceError TODO MINUTO,
    // e é por isso que NENHUM log [12A] nunca existiu. São declaradas aqui, no topo
    // do callback, e deslocadas para o segundo sorteado adiante.
    var nowIso = new Date(__12AnowMs).toISOString()
    var nowMsGlobal = __12AnowMs

    // 12-A (dono) — SÓ AGORA, quando a remessa VAI SAIR, sorteia segundo e tamanho.
    // Sem espera ocupada e SEM gravar next_batch_at aqui: o intervalo (15-50) e o
    // next_batch_at só são gerados DEPOIS da execução (bloco 12-A(E), fim do callback).
    var __12AsegReal = Math.floor(Math.random() * 59) + 1
    nowIso = new Date(__12AnowMs).toISOString()
    nowMsGlobal = __12AnowMs

    // Revalida pausa manual e janela comercial antes de executar a remessa
    if (!isReguaActiveNow() || !isCampaignWindowOpenNow()) {
      __12AaGate(isReguaActiveNow() ? 'janela' : 'desligada')
      return
    }

    // Tamanho da remessa: 1-12, nunca igual ao da remessa anterior
    var __12Atamanho = Math.floor(Math.random() * 12) + 1
    if (__12Astate.ultimo_tamanho && __12Atamanho === __12Astate.ultimo_tamanho) {
      __12Atamanho = __12Atamanho === 12 ? 1 : __12Atamanho + 1
    }

    // ============================================================================
    // 4. CARREGAR INSTRUÇÃO DA BIA — FONTE ÚNICA (dono, 08/12/2026)
    // app_controls.bia_instruction_canonica. Resolvedor inline (JSVM não compartilha
    // escopo entre hooks). Fallback 30 dias: users.bia_instructions, depois
    // bia_learnings de maior prioridade (caminho antigo preservado abaixo).
    // ============================================================================
    var canonicalInstruction = { text: '', version: 'fallback-vazio', source: 'fallback' }
    try {
      var canonRec = app.findFirstRecordByFilter(
        'app_controls',
        "key = 'bia_instruction_canonica' && is_active = true",
      )
      if (canonRec) {
        var canonValue = (canonRec.getString('value') || '').trim()
        if (canonValue) {
          var canonVersion = 'v11-canonica'
          try {
            var metaRaw = canonRec.get('metadata')
            var metaObj = null
            if (metaRaw && typeof metaRaw === 'object') metaObj = metaRaw
            else {
              var metaTxt = canonRec.getString('metadata') || ''
              if (metaTxt) {
                try {
                  metaObj = JSON.parse(metaTxt)
                } catch (_) {}
              }
            }
            if (metaObj && metaObj.version) canonVersion = String(metaObj.version)
          } catch (_) {}
          canonicalInstruction = { text: canonValue, version: canonVersion, source: 'canonical' }
        }
      }
    } catch (canonErr) {
      console.warn(
        '[BIA_INSTRUCAO] cron_bia_persistence: falha ao ler fonte única: ' +
          String(canonErr).substring(0, 140),
      )
    }
    if (canonicalInstruction.source !== 'canonical') {
      console.warn(
        `[BIA_INSTRUCAO] cron_bia_persistence: ALERTA — instrução vinda de FALLBACK (${canonicalInstruction.version}). Fonte única vazia/inativa — corrigir no painel.`,
      )
    }
    var sovereignRuleText = canonicalInstruction.text
    try {
      var sovereignRec = app.findRecordById('bia_learnings', 'tYVJIdIFb5rW4iq')
      if (sovereignRec && sovereignRec.getBool('is_active')) {
        sovereignRuleText = sovereignRec.getString('rule_text') || ''
      }
    } catch (_) {}

    if (!sovereignRuleText) {
      try {
        var activeLearnings = app.findRecordsByFilter(
          'bia_learnings',
          'is_active = true',
          '-priority,-created',
          1,
          0,
        )
        if (activeLearnings && activeLearnings.length > 0) {
          sovereignRuleText = activeLearnings[0].getString('rule_text') || ''
        }
      } catch (_) {}
    }
    console.log(
      `[BIA_INSTRUCAO] cron_bia_persistence: instrução carregada source=${canonicalInstruction.source} version=${canonicalInstruction.version} chars=${sovereignRuleText.length}`,
    )

    // ============================================================================
    // 5. RESOLVER USUÁRIO E CREDENCIAIS META DO SISTEMA
    // ============================================================================
    var activeUserRecord = null
    try {
      var usersWithMeta = app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
        '-created',
        1,
        0,
      )
      if (usersWithMeta.length > 0) {
        activeUserRecord = usersWithMeta[0]
      }
    } catch (_) {}

    // ============================================================================
    // 6. AQUISIÇÃO E LIBERAÇÃO DA TRAVA ai_processing COM TTL 3 MIN (180000ms)
    // ============================================================================
    var lockTtlMs = 180000

    function acquireLock(customerId) {
      var acquired = false
      try {
        app.runInTransaction(function (txApp) {
          var cust = txApp.findRecordById('customers', customerId)
          var rawTags = cust.get('tags')
          var tags = []
          if (Array.isArray(rawTags)) {
            tags = rawTags.filter(function (t) {
              return typeof t === 'string'
            })
          } else if (typeof rawTags === 'string') {
            try {
              var p = JSON.parse(rawTags)
              if (Array.isArray(p))
                tags = p.filter(function (t) {
                  return typeof t === 'string'
                })
            } catch (_) {}
          }

          var nowMs = new Date().getTime()
          var lockPrefix = 'ai_processing:'
          var activeLock = false

          for (var i = 0; i < tags.length; i++) {
            var t = tags[i]
            if (t.indexOf(lockPrefix) === 0) {
              var lockTime = parseInt(t.substring(lockPrefix.length), 10)
              if (!isNaN(lockTime) && nowMs - lockTime < lockTtlMs) {
                activeLock = true
                break
              }
            }
          }

          if (activeLock) {
            throw new Error('LOCKED')
          }

          var newTags = tags.filter(function (t) {
            return t !== 'ai_processing' && t.indexOf('ai_processing:') !== 0
          })
          newTags.push('ai_processing:' + nowMs)
          cust.set('tags', newTags)
          txApp.saveNoValidate(cust)
          acquired = true
        })
      } catch (err) {
        if (err.message !== 'LOCKED') {
          console.warn(
            '[BIA_PERSISTENCE] Erro na trava ai_processing para ' + customerId + ': ' + err.message,
          )
        }
        return false
      }
      return acquired
    }

    function releaseLock(customerId) {
      try {
        var cust = app.findRecordById('customers', customerId)
        var rawTags = cust.get('tags')
        var tags = []
        if (Array.isArray(rawTags)) {
          tags = rawTags.filter(function (t) {
            return typeof t === 'string'
          })
        } else if (typeof rawTags === 'string') {
          try {
            var p = JSON.parse(rawTags)
            if (Array.isArray(p))
              tags = p.filter(function (t) {
                return typeof t === 'string'
              })
          } catch (_) {}
        }

        var cleanedTags = tags.filter(function (t) {
          return t !== 'ai_processing' && t.indexOf('ai_processing:') !== 0
        })
        cust.set('tags', cleanedTags)
        app.saveNoValidate(cust)
      } catch (_) {
        try {
          app
            .db()
            .newQuery(
              "UPDATE customers SET tags = (SELECT json_group_array(value) FROM json_each(customers.tags) WHERE value NOT LIKE 'ai_processing%') WHERE id = {:id}",
            )
            .bind({ id: customerId })
            .execute()
        } catch (_) {}
      }
    }

    // ============================================================================
    // 7. DETECÇÃO DE THREAD AUTOMATIZADA / BOT (ANTI-BOT SYSTEM MESSAGES)
    // ============================================================================
    function isAutomatedThreadOrBot(customerRecord, lastConv) {
      var custName = customerRecord.getString('name') || ''
      var lastContent = lastConv ? lastConv.getString('content') || '' : ''

      // 1. Telefone/Nome com indicativo de robô/sistema
      var lowerName = custName.toLowerCase()
      if (
        lowerName.includes('bot') ||
        lowerName.includes('auto reply') ||
        lowerName.includes('resposta automática') ||
        lowerName.includes('atendimento virtual') ||
        lowerName.includes('meta business')
      ) {
        return true
      }

      // 2. Mensagem com termos inequívocos de auto-resposta/bot
      var lowerMsg = lastContent.toLowerCase()
      if (
        lowerMsg.includes('esta é uma mensagem automática') ||
        lowerMsg.includes('esta e uma mensagem automatica') ||
        lowerMsg.includes('mensagem gravada automaticamente') ||
        (lowerMsg.includes('horário de atendimento') && lowerMsg.includes('retornaremos')) ||
        lowerMsg.includes('não responda a este número') ||
        lowerMsg.includes('nao responda a este numero') ||
        lowerMsg.includes('digite 1 para') ||
        lowerMsg.includes('digite uma opção') ||
        lowerMsg.includes('digite uma opcao') ||
        lowerMsg.includes('escolha uma das opções') ||
        lowerMsg.includes('protocolo de atendimento:') ||
        lowerMsg.includes('responda a pesquisa do meu atendimento') ||
        lowerMsg.includes('sua opinião é muito importante para nós') ||
        lowerMsg.includes('como você classifica nosso atendimento') ||
        lowerMsg.includes('continue setting up your account')
      ) {
        return true
      }

      return false
    }

    // ============================================================================
    // 8. PARSER DE VARIANTES DA RÉGUA EXTRAÍDO DINAMICAMENTE DO TEXTO ÚNICO
    // ============================================================================
    // OS 4 TEXTOS APROVADOS PELO MAURO PARA A RÉGUA DE RETOMADA (VERBATIM E CANÔNICOS)
    var CANONICAL_MAURO_REMARKETING_TEMPLATES = [
      'Olá, [nome]. Sou a Bia, da BRF Imóveis.\n\nComo você já consta em nossos contatos, tomamos a liberdade de trazer mais esta oportunidade de investimento.\n\nSão José foi a cidade que mais valorizou imóveis residenciais em Santa Catarina em 2025: alta de 11,31% no ano e cerca de 50% de valorização acumulada nos últimos três anos.\n\nBarreiros concentra hoje o segundo metro quadrado mais valorizado da cidade: R$ 9.172/m².\n\nA AJ Coelho acaba de lançar o Vistage Residence neste endereço.\n\nPreparamos um ebook completo, com plantas, valores e condições de pagamento.\n\nPara receber em primeira mão e escolher a melhor planta, basta responder OK.\n\nSe não deseja mais receber oportunidades como esta, responda NÃO e você será excluído imediatamente do nosso cadastro.',
      'Olá, [nome]. Sou a Bia, da BRF Imóveis.\n\nComo você já consta em nossos contatos, tomamos a liberdade de trazer mais esta oportunidade de investimento.\n\nSão José está entre as três melhores cidades do país para investimento em imóveis na planta: rentabilidade média de 19,7% ao ano e aluguel rendendo cerca de 5,5% ao ano, acima da média nacional.\n\nO Vistage Residence, novo lançamento da AJ Coelho em Barreiros, reúne essas condições em um único endereço.\n\nOrganizamos um ebook com todas as informações do empreendimento e das unidades disponíveis.\n\nPara receber em primeira mão e escolher a melhor planta, basta responder OK.\n\nSe não deseja mais receber oportunidades como esta, responda NÃO e você será excluído imediatamente do nosso cadastro.',
      'Olá, [nome]. Sou a Bia, da BRF Imóveis.\n\nComo você já consta em nossos contatos, tomamos a liberdade de trazer mais esta oportunidade.\n\nBarreiros é um dos bairros mais completos de São José: acesso direto à BR-101, perto de Florianópolis, com comércio, escolas, universidades e serviços no dia a dia.\n\nÉ um endereço que une qualidade de vida e valorização constante.\n\nA AJ Coelho, com mais de 30 anos na Grande Florianópolis, lança aí o Vistage Residence: 79 apartamentos, plantas a partir de 63 m², rooftop com piscina e academia, mercado no condomínio e espaço pet.\n\nPara receber em primeira mão e escolher a melhor planta, basta responder OK.\n\nSe não deseja mais receber oportunidades como esta, responda NÃO e você será excluído imediatamente do nosso cadastro.',
      'Olá, [nome]. Sou a Bia, da BRF Imóveis.\n\nComo você já consta em nossos contatos, tomamos a liberdade de trazer mais esta oportunidade.\n\nO Vistage Residence é o mais novo lançamento da AJ Coelho em Barreiros: 79 unidades, com plantas de 2 e 3 dormitórios e cobertura linear de 296 m².\n\nA entrega está prevista para dezembro de 2030, com unidades a partir de R$ 607.880,00 — valor abaixo da média praticada no bairro.\n\nPor ser lançamento, as primeiras unidades são comercializadas em condições diferenciadas.\n\nReunimos todas as informações em um ebook exclusivo.\n\nPara receber em primeira mão e escolher a melhor planta, basta responder OK.\n\nSe não deseja mais receber oportunidades como esta, responda NÃO e você será excluído imediatamente do nosso cadastro.',
    ]

    function extractTemplatesFromConstitution(ruleText) {
      var defaultTemplates = {
        remarketing: CANONICAL_MAURO_REMARKETING_TEMPLATES.slice(),
        d1: [
          '{SAUDACAO} Passando para saber se você conseguiu dar uma olhada na opção{CONTEXTO_IMOVEL} ou se ficou alguma dúvida sobre a localização, planta ou fluxo inicial.',
          '{SAUDACAO} Lembrei da sua busca imobiliária e separei novidades na região que você procurou — quer que eu te conte o que encontrei?',
          '{SAUDACAO} Conseguiu avaliar com calma o que conversamos{CONTEXTO_IMOVEL}? Se quiser que eu te mostre algum detalhe da planta ou da região, me avise por aqui!',
        ],
        d3: [
          '{SAUDACAO} Separei um diferencial marcante{CONTEXTO_IMOVEL}: a valorização projetada na região e as áreas de lazer completas têm chamado bastante atenção. Gostaria de dar uma olhada na planta detalhada ou nas opções de unidades disponíveis?',
          '{SAUDACAO} Um ponto muito elogiado{CONTEXTO_IMOVEL} é o aproveitamento dos espaços e o lazer pensado para a rotina da família. Quer que eu te envie a disposição das áreas de lazer?',
          '{SAUDACAO} Pensando no seu interesse{CONTEXTO_IMOVEL}, vale destacar a infraestrutura do entorno e o potencial de valorização do endereço. Faz sentido para o seu momento conhecer mais desse ponto?',
        ],
        d7: [
          '{SAUDACAO} Gostaria de verificar se a compra do imóvel ainda está no seu radar para este mês. Conseguimos condições bem facilitadas de entrada e parcelamento{CONTEXTO_IMOVEL}. Como estão os seus planos por aí?',
          '{SAUDACAO} Surgiram condições bem diferenciadas de fluxo e entrada flexível{CONTEXTO_IMOVEL}. Como está o seu planejamento para dar esse passo nas próximas semanas?',
          '{SAUDACAO} Passando para checar como estão seus planos imobiliários este mês. Temos formatos de pagamento bem acessíveis{CONTEXTO_IMOVEL}. Posso te mostrar como fica a estimativa de entrada?',
        ],
        d14: [
          '{SAUDACAO} Espero que esteja tudo ótimo! Como não tivemos retorno recente, passo para checar se a sua busca por imóvel ainda continua ativa{CONTEXTO_IMOVEL} ou se prefere pausar por enquanto. O corretor Mauro e eu estamos sempre à disposição por aqui!',
          '{SAUDACAO} Tudo bem? Só passando para confirmar se seus planos para compra de imóvel continuam firmes{CONTEXTO_IMOVEL} ou se você prefere retomar mais adiante. Sem compromisso, conte sempre com a gente!',
          '{SAUDACAO} Sei que a rotina é corrida! Passo apenas para saber se faz sentido mantermos o contato sobre sua busca imobiliária{CONTEXTO_IMOVEL} ou se você prefere um tempo. Estamos à sua disposição por aqui.',
        ],
      }

      if (!ruleText || typeof ruleText !== 'string') {
        return defaultTemplates
      }

      // Parser robusto para blocos multilinhas de variantes
      function extractMultiLineVariants(sectionHeaderRegex) {
        var lines = ruleText.split('\n')
        var inSection = false
        var list = []
        var currentBlock = null

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i]
          if (sectionHeaderRegex.test(line)) {
            inSection = true
            continue
          }
          if (inSection) {
            // Fim da seção ao encontrar próximo degrau ou item numerado fora de variante
            if (line.match(/^(\s*-\s*Degrau|\s*###|\s*##)/i) && !line.match(/VARIANTE/i)) {
              if (currentBlock) {
                list.push(currentBlock.trim())
                currentBlock = null
              }
              break
            }

            // Início de nova variante: [VARIANTE X ...] ou VARIANTE X
            var vStartMatch = line.match(
              /(?:\[VARIANTE\s*\d+[^\]]*\]|VARIANTE\s*\d+[^:]*)\s*:\s*(.*)/i,
            )
            if (vStartMatch) {
              if (currentBlock) {
                list.push(currentBlock.trim())
              }
              var firstLine = (vStartMatch[1] || '').trim()
              // Remove aspas de abertura se houver
              firstLine = firstLine.replace(/^["“]/, '')
              currentBlock = firstLine
            } else if (currentBlock !== null) {
              // Continuação do bloco multilinha da variante atual
              var cleanLine = line
              // Se encontrar aspas de fechamento no final da linha
              if (cleanLine.endsWith('"') || cleanLine.endsWith('”')) {
                cleanLine = cleanLine.substring(0, cleanLine.length - 1)
              }
              currentBlock += '\n' + cleanLine
            }
          }
        }

        if (currentBlock) {
          list.push(currentBlock.trim())
        }

        var filtered = []
        for (var j = 0; j < list.length; j++) {
          var item = list[j]
            .replace(/^["“]/, '')
            .replace(/["”]$/, '')
            .trim()
          // Uma variante da régua precisa ter pelo menos 250 caracteres (corpo completo aprovado por Mauro)
          if (item.length >= 250) {
            filtered.push(item)
          }
        }

        return filtered.length > 0 ? filtered : null
      }

      try {
        var rem = extractMultiLineVariants(
          /(?:Degrau\s*Remarketing|Rotação\s*Determinística|Versões\s*Aprovadas)/i,
        )
        // SÓ aceita sobrescrever se cada variante tiver texto substancial e corpo completo
        if (rem && rem.length >= 3) {
          var allComplete = true
          for (var k = 0; k < rem.length; k++) {
            if (rem[k].length < 250 || rem[k].indexOf('responder OK') === -1) {
              allComplete = false
              break
            }
          }
          if (allComplete) {
            defaultTemplates.remarketing = rem
          } else {
            console.warn(
              '[BIA_PERSISTENCE] Variantes extraídas do Texto Único incompletas. Mantendo canônicos de Mauro.',
            )
          }
        }
      } catch (parseErr) {
        console.warn('[BIA_PERSISTENCE] Erro no parser de variantes: ' + parseErr.message)
      }

      return defaultTemplates
    }

    var parsedTemplates = extractTemplatesFromConstitution(sovereignRuleText)

    // ============================================================================
    // 9. RESOLUÇÃO DINÂMICA DO LANÇAMENTO, LOCALIZAÇÃO E MATERIAL NA BASE
    // ============================================================================
    //
    // REGRA DE OURO (Mauro):
    // 1. NUNCA afirmar ou pressupor que um material foi enviado se ele não foi.
    // 2. O fallback para o lançamento vigente principal SÓ é permitido para o texto
    //    de REMARKETING ("Um tempo atrás você entrou em contato... tomei a liberdade
    //    de enviar esta oportunidade da [LANÇAMENTO] em [BAIRRO/CIDADE]").
    // 3. Nos degraus consultivos de follow-up (D+1, D+3, D+7, D+14), que dizem
    //    "passando para saber se você conseguiu dar uma olhada na opção em relação ao X",
    //    o imóvel SÓ pode ser citado se houver foco real E apresentação prévia
    //    comprovada no histórico de conversas do cliente.
    // 4. O e-book/book SÓ pode ser prometido no texto "(envio junto o e-book)" se o
    //    arquivo físico/link existir de fato na Base de Conhecimento (ai_knowledge_files).
    // ============================================================================

    /**
     * Detecta se o cliente já recebeu de fato uma apresentação de imóvel no histórico.
     * Retorna objeto com:
     * - hasPresentation: boolean
     * - propertyId: string (ID da property se identificada)
     * - propertyTitle: string (Título da property)
     * - code: string (Código da property se identificado)
     */
    function checkCustomerPresentationHistory(customer, conversationsList) {
      var hist = {
        hasPresentation: false,
        propertyId: '',
        propertyTitle: '',
        code: '',
      }

      var customerId = customer.id

      // 1. Detectar imóvel em foco no próprio registro do cliente (notes, origin_history, tags)
      var cNotes = customer.getString('notes') || ''
      var cOriginHist = customer.getString('origin_history') || ''
      var combinedCustText = cNotes + ' ' + cOriginHist

      var codeMatch = combinedCustText.match(/(?:#|\b)(AP|LM|TR|SO|CA|ARU)\s*(\d+)\b/i)
      if (codeMatch) {
        hist.code = (codeMatch[1] + codeMatch[2]).toUpperCase()
        try {
          var foundProps = app.findRecordsByFilter(
            'properties',
            "is_active = true && (code = '" +
              hist.code +
              "' || code = '" +
              codeMatch[1].toUpperCase() +
              ' ' +
              codeMatch[2] +
              "')",
            '-updated',
            1,
            0,
          )
          if (foundProps && foundProps.length > 0) {
            hist.propertyId = foundProps[0].id
            hist.propertyTitle =
              foundProps[0].getString('title') || foundProps[0].getString('code') || ''
          }
        } catch (_) {}
      }

      // 2. Analisar histórico real de conversas da Bia / AI com este cliente
      var convs = conversationsList || []
      if (convs.length === 0) {
        try {
          convs = app.findRecordsByFilter(
            'conversations',
            "customer_id = '" + customerId + "'",
            '-created',
            20,
            0,
          )
        } catch (_) {}
      }

      if (!convs || convs.length === 0) {
        // Cliente NUNCA teve conversas registradas (ex.: recém-importado do Google Contacts)
        return hist
      }

      // Palavras/padrões de apresentação/envio de material pela IA ou corretor:
      // Tolerante a variações, tags [STATUS], [PHASE], [PROMISE_*] e menções a lançamentos
      var presentationPatterns = [
        /\[STATUS:\s*.*?Apresentação/i,
        /\[STATUS:\s*3\b/i,
        /\[PHASE:\s*(?:apresentação|apresentacao)/i,
        /\[PROMISE_/i,
        /a partir de r\$\s*[\d\.]+/i,
        /valor a partir de/i,
        /plantas? de \d+/i,
        /dormit[óo]rios c\//i,
        /apresento o /i,
        /apresento a /i,
        /dossi[êe]/i,
        /brfimoveis\.com\.br\//i,
        /envio (o |o e-|o pdf|as fotos|a apresenta)/i,
        /enviando (o |o e-|o pdf|as fotos|a apresenta)/i,
        /segue o (material|book|e-book|link|dossi[êe])/i,
        /enviei (a planta|as fotos|o link|o material|a tabela)/i,
        /link do lan[çc]amento/i,
        /lancamento\/vistage/i,
        /vistage residence.*(?:link|planta|foto|material|tabela|enviei|segue)/i,
        /(?:link|planta|foto|material|tabela|enviei|segue).*vistage residence/i,
      ]

      for (var i = 0; i < convs.length; i++) {
        var convRec = convs[i]
        var content = convRec.getString('content') || ''
        var sender = convRec.getString('sender') || ''

        // A apresentação deve ter partido da IA ou de corretor humano para o cliente
        if (sender === 'ai' || sender === 'agent' || sender === 'system') {
          // Ignora mensagens que são a própria retomada D+1 que disparou errada hoje
          if (
            content.indexOf('Passando para saber se você conseguiu dar uma olhada na opção') !==
              -1 ||
            content.indexOf('Conseguiu avaliar com calma o que conversamos em relação ao') !== -1
          ) {
            continue
          }

          for (var p = 0; p < presentationPatterns.length; p++) {
            if (presentationPatterns[p].test(content)) {
              hist.hasPresentation = true
              break
            }
          }

          // Tentar identificar menção a código de imóvel na mensagem de apresentação
          if (!hist.propertyId) {
            var matchInMsg = content.match(/(?:#|\b)(AP|LM|TR|SO|CA|ARU)\s*(\d+)\b/i)
            if (matchInMsg) {
              hist.code = (matchInMsg[1] + matchInMsg[2]).toUpperCase()
              try {
                var pByMsg = app.findRecordsByFilter(
                  'properties',
                  "is_active = true && (code = '" +
                    hist.code +
                    "' || code = '" +
                    matchInMsg[1].toUpperCase() +
                    ' ' +
                    matchInMsg[2] +
                    "')",
                  '-updated',
                  1,
                  0,
                )
                if (pByMsg && pByMsg.length > 0) {
                  hist.propertyId = pByMsg[0].id
                  hist.propertyTitle =
                    pByMsg[0].getString('title') || pByMsg[0].getString('code') || ''
                }
              } catch (_) {}
            }
          }

          // Se citou Vistage Residence especificamente na apresentação
          if (!hist.propertyId && /vistage/i.test(content)) {
            try {
              var vProps = app.findRecordsByFilter(
                'properties',
                "is_active = true && title ~ 'Vistage'",
                '-updated',
                1,
                0,
              )
              if (vProps && vProps.length > 0) {
                hist.propertyId = vProps[0].id
                hist.propertyTitle =
                  vProps[0].getString('title') || vProps[0].getString('code') || ''
              }
            } catch (_) {}
          }

          if (hist.hasPresentation && hist.propertyId) {
            break
          }
        }
      }

      return hist
    }

    /**
     * Resolução de dados do imóvel/lançamento e material de apoio.
     *
     * @param {Record} customer - Registro do cliente
     * @param {string} step - Degrau pretendido ('remarketing', 'd1', 'd3', 'd7', 'd14')
     * @param {Array} conversationsList - Histórico recente de conversas do cliente
     * @param {Object} presentationHistory - Resultado de checkCustomerPresentationHistory
     */
    function resolveLaunchAndKnowledgeData(customer, step, conversationsList, presentationHistory) {
      var result = {
        launchName: '',
        location: '',
        materialText: '',
        documentMedia: null,
        propertyId: '',
        propertyTitle: '',
        hasPriorPresentation: false,
        allowPropertyMention: false,
      }

      var presHist =
        presentationHistory || checkCustomerPresentationHistory(customer, conversationsList)
      result.hasPriorPresentation = presHist.hasPresentation

      var isRemarketingStep = step === 'remarketing' || step === 'nurturing_monthly'

      var focusProperty = null

      // 1. Se há imóvel identificado na apresentação prévia OU no cadastro do cliente
      if (presHist.propertyId) {
        try {
          focusProperty = app.findRecordById('properties', presHist.propertyId)
        } catch (_) {}
      }

      if (focusProperty) {
        result.propertyId = focusProperty.id
        result.propertyTitle =
          focusProperty.getString('title') || focusProperty.getString('code') || ''
        result.launchName = focusProperty.getString('title') || 'Lançamento'
        var neighF = focusProperty.getString('neighborhood') || ''
        var cityF = focusProperty.getString('city') || ''
        if (neighF && cityF) {
          result.location = neighF + ' / ' + cityF
        } else {
          result.location = neighF || cityF || 'na Grande Florianópolis'
        }
        // Nos degraus D+1/D+3/D+7/D+14, só permite citar o imóvel se realmente houve apresentação prévia
        if (result.hasPriorPresentation) {
          result.allowPropertyMention = true
        }
      }

      // 2. Se for REMARKETING (e apenas no REMARKETING), podemos recorrer ao lançamento vigente
      //    principal como oportunidade ativa a ser apresentada
      if (isRemarketingStep && (!focusProperty || !result.launchName)) {
        try {
          var pubLaunches = app.findRecordsByFilter(
            'launches',
            "status = 'publicado'",
            '-updated',
            1,
            0,
          )
          if (pubLaunches && pubLaunches.length > 0) {
            var pLaunch = pubLaunches[0]
            var lName = pLaunch.getString('enterprise_name') || pLaunch.getString('name') || ''
            var lLoc = pLaunch.getString('location') || ''
            result.launchName = lName
            result.location = lLoc

            var matchedProps = app.findRecordsByFilter(
              'properties',
              "is_active = true && title ~ '" + (pLaunch.getString('name') || 'Lançamento') + "'",
              '-updated',
              1,
              0,
            )
            if (matchedProps && matchedProps.length > 0) {
              focusProperty = matchedProps[0]
              result.propertyId = focusProperty.id
              result.propertyTitle =
                focusProperty.getString('title') || focusProperty.getString('code') || ''
            }
          }
        } catch (_) {}

        // Fallback adicional para properties de lançamento ativo
        if (!focusProperty && !result.launchName) {
          try {
            var activeLms = app.findRecordsByFilter(
              'properties',
              "is_active = true && (code ~ 'LM' || property_type ~ 'lancamento')",
              '-updated',
              1,
              0,
            )
            if (activeLms && activeLms.length > 0) {
              focusProperty = activeLms[0]
              result.propertyId = focusProperty.id
              result.propertyTitle =
                focusProperty.getString('title') || focusProperty.getString('code') || ''
              result.launchName = focusProperty.getString('title') || 'Lançamento'
              var neighLm = focusProperty.getString('neighborhood') || ''
              var cityLm = focusProperty.getString('city') || ''
              result.location =
                neighLm && cityLm
                  ? neighLm + ' / ' + cityLm
                  : neighLm || cityLm || 'na Grande Florianópolis'
            }
          } catch (_) {}
        }
      }

      if (!result.location) {
        result.location = 'na Grande Florianópolis'
      }

      // 3. Buscar material de apresentação legítimo na Base de Conhecimento (ai_knowledge_files)
      //
      // REGRAS RIGOROSAS DO PROPRIETÁRIO (Mauro):
      // (1) NUNCA prometer material que não é o material.
      // (2) 1ª apresentação SEM preço cheio — tabelas e políticas de vendas NUNCA podem ser enviadas
      //     como anexo ao cliente; são exclusivas para raciocínio interno da Bia.
      // (3) BLACKLIST estrita por nome: arquivos que comecem por ou contenham "TABELA",
      //     "POLITICA"/"POLÍTICA", "preço"/"preco", "valores" NUNCA podem ser selecionados
      //     como documentMedia / materialText.
      // (4) WHITELIST de material de apresentação: o material só é legítimo se o nome contiver
      //     "book", "ebook"/"e-book", "apresentaç"/"apresentac", "folder", ou for vídeo/pasta oficial
      //     de imagens com link público de Drive no extracted_text.
      // (5) Se não houver arquivo físico real nem link público de apresentação legítimo:
      //     documentMedia = null E materialText = '' (a mensagem sai sem "(envio junto o e-book)").
      //     Log: "[BIA_PERSISTENCE] Material de apresentação legítimo indisponível para <propertyId> — remarketing sai sem anexo"
      var pbBaseUrl =
        $os.getenv('PUBLIC_URL') ||
        $os.getenv('PB_PUBLIC_URL') ||
        $os.getenv('POCKETBASE_URL') ||
        $os.getenv('VITE_POCKETBASE_URL') ||
        $os.getenv('PB_INSTANCE_URL') ||
        'https://crm.brfimoveis.com.br'

      try {
        function isBlacklistedAttachment(nameStr) {
          if (!nameStr) return false
          var s = String(nameStr).toLowerCase().trim()
          if (
            s.includes('tabela') ||
            s.includes('politica') ||
            s.includes('política') ||
            s.includes('preco') ||
            s.includes('preço') ||
            s.includes('valores')
          ) {
            return true
          }
          return false
        }

        function isLegitimatePresentationName(nameStr) {
          if (!nameStr) return false
          var s = String(nameStr).toLowerCase().trim()
          if (
            s.includes('book') ||
            s.includes('ebook') ||
            s.includes('e-book') ||
            s.includes('apresentaç') ||
            s.includes('apresentac') ||
            s.includes('folder')
          ) {
            return true
          }
          return false
        }

        function extractDriveLinkFromText(txt) {
          if (!txt) return ''
          var m = String(txt).match(/https:\/\/drive\.google\.com\/[^\s\)"'\]]+/i)
          return m ? m[0] : ''
        }

        // Buscar candidatos em ai_knowledge_files (tanto com arquivo físico quanto registros com link de Drive)
        var candidateRecords = []
        if (result.propertyId) {
          try {
            candidateRecords = app.findRecordsByFilter(
              'ai_knowledge_files',
              "is_active = true && property_id = '" + result.propertyId + "'",
              '-updated',
              30,
              0,
            )
          } catch (_) {}
        }
        if ((!candidateRecords || candidateRecords.length === 0) && result.launchName) {
          var searchName = result.launchName
            .replace(/residence|residencial|edifício|lançamento/gi, '')
            .trim()
          if (searchName.length >= 3) {
            try {
              candidateRecords = app.findRecordsByFilter(
                'ai_knowledge_files',
                "is_active = true && (name ~ '" +
                  searchName +
                  "' || enterprise ~ '" +
                  searchName +
                  "')",
                '-updated',
                30,
                0,
              )
            } catch (_) {}
          }
        }

        // Fallback global de segurança para o lançamento oficial em foco (Vistage Residence):
        // Garante que o registro BOOK VISTAGE RESIDENCE.pdf (ID fcvyoatlxt56do2) seja sempre incluído!
        if (!candidateRecords || candidateRecords.length === 0) {
          try {
            var defaultBookRec = app.findRecordById('ai_knowledge_files', 'fcvyoatlxt56do2')
            if (defaultBookRec && defaultBookRec.getBool('is_active')) {
              candidateRecords = [defaultBookRec]
            }
          } catch (_) {}
        }

        var legitimateDocMedia = null
        var legitimateMaterialText = ''

        if (candidateRecords && candidateRecords.length > 0) {
          // Passo 3.1: Prioridade 1 — Arquivo físico no PocketBase (file != '') com nome de apresentação legítimo
          for (var fIdx = 0; fIdx < candidateRecords.length; fIdx++) {
            var recF = candidateRecords[fIdx]
            var rNameF = recF.getString('name') || ''
            var physFile = recF.getString('file') || ''
            var fSize = recF.getInt('file_size') || 0

            if (isBlacklistedAttachment(rNameF)) {
              continue
            }

            if (physFile && (fSize > 0 || physFile.length > 0)) {
              if (isLegitimatePresentationName(rNameF)) {
                var colIdentifier =
                  recF.collectionId ||
                  (typeof recF.collectionName === 'function'
                    ? recF.collectionName()
                    : recF.collectionName) ||
                  'ai_knowledge_files'
                var physUrl =
                  pbBaseUrl.replace(/\/$/, '') +
                  '/api/files/' +
                  colIdentifier +
                  '/' +
                  recF.id +
                  '/' +
                  physFile
                legitimateDocMedia = {
                  link: physUrl,
                  filename: rNameF.endsWith('.pdf') ? rNameF : rNameF + '.pdf',
                  caption: 'Material oficial: ' + (result.launchName || 'Lançamento'),
                }
                legitimateMaterialText = 'o e-book do lançamento'
                break
              }
            }
          }

          // Passo 3.2: Prioridade 2 — Registro com link público do Google Drive no extracted_text
          // (folder, galeria, vídeo ou book com link público de compartilhamento)
          if (!legitimateDocMedia) {
            for (var dIdx = 0; dIdx < candidateRecords.length; dIdx++) {
              var recD = candidateRecords[dIdx]
              var rNameD = recD.getString('name') || ''
              var extText = recD.getString('extracted_text') || ''
              var mimeD = recD.getString('mime_type') || ''

              if (isBlacklistedAttachment(rNameD)) {
                continue
              }

              var driveUrl = extractDriveLinkFromText(extText)
              if (driveUrl) {
                // Somente documentos/arquivos de apresentação de verdade (PDF, vídeo, galeria/pasta).
                // Ignorar arquivos markdown (.md) como mídia anexável via WhatsApp.
                if (rNameD.toLowerCase().endsWith('.md')) {
                  continue
                }

                var isLegit =
                  isLegitimatePresentationName(rNameD) ||
                  rNameD.toLowerCase().includes('vídeo') ||
                  rNameD.toLowerCase().includes('video') ||
                  rNameD.toLowerCase().includes('pasta pública') ||
                  rNameD.toLowerCase().includes('pasta publica') ||
                  rNameD.toLowerCase().includes('imagens e vídeos') ||
                  rNameD.toLowerCase().includes('galeria') ||
                  mimeD.indexOf('video') === 0 ||
                  mimeD.indexOf('google-apps.folder') !== -1

                if (isLegit) {
                  // Link de drive para envio via WhatsApp document ou link direto
                  legitimateDocMedia = {
                    link: driveUrl,
                    filename: rNameD.indexOf('.') !== -1 ? rNameD : rNameD + '.pdf',
                    caption: 'Material oficial: ' + (result.launchName || 'Lançamento'),
                  }
                  if (
                    rNameD.toLowerCase().includes('vídeo') ||
                    rNameD.toLowerCase().includes('video')
                  ) {
                    legitimateMaterialText = 'o vídeo do lançamento'
                  } else if (isLegitimatePresentationName(rNameD)) {
                    legitimateMaterialText = 'o e-book do lançamento'
                  } else {
                    legitimateMaterialText = 'o material oficial do lançamento'
                  }
                  break
                }
              }
            }
          }
        }

        if (legitimateDocMedia) {
          result.documentMedia = legitimateDocMedia
          result.materialText = legitimateMaterialText
        } else {
          result.documentMedia = null
          result.materialText = ''
          console.log(
            '[BIA_PERSISTENCE] Material de apresentação legítimo indisponível para ' +
              (result.propertyId || result.launchName || 'propriedade') +
              ' — remarketing sai sem anexo',
          )
        }
      } catch (kErr) {
        console.warn(
          '[BIA_PERSISTENCE] Erro ao buscar material na Base de Conhecimento: ' + kErr.message,
        )
        result.documentMedia = null
        result.materialText = ''
      }

      return result
    }

    // ============================================================================
    // 10. CONSTRUÇÃO DO TEXTO DAS RETOMADAS COM VARIÂNCIA E SORTEIO POR CLIENTE
    // ============================================================================
    function buildPersistenceMessageWithVariance(step, customer, launchInfo) {
      var rawName = (customer.getString('name') || customer.getString('first_name') || '').trim()
      var custName = ''
      var cleanDigitsOnly = rawName.replace(/\D/g, '')
      var isGenericPlaceholder =
        !rawName ||
        rawName.toLowerCase() === 'sem nome' ||
        rawName.toLowerCase().startsWith('sem nome') ||
        rawName.toLowerCase() === 'whatsapp' ||
        rawName.toLowerCase().includes('whatsapp business') ||
        rawName.startsWith('+') ||
        cleanDigitsOnly.length >= 8 ||
        /^\d+$/.test(rawName)
      if (!isGenericPlaceholder) {
        var candidate = rawName.split(' ')[0].replace(/[^\p{L}]/gu, '')
        if (candidate.length >= 2) {
          custName = candidate
        }
      }
      // Saudação com identificação oficial da Bia (Mauro):
      // Na 1ª mensagem / retomada / remarketing: "Bia da BRF Imóveis — bom dia/boa tarde/boa noite, tudo bem?" (com nome quando confiável)
      // (getUTCHours sobre Date-3h: relógio BRT imune ao fuso do servidor — lição de memória do projeto)
      var brTimePersistence = new Date(Date.now() - 3 * 3600 * 1000)
      var pBrHour = brTimePersistence.getUTCHours()
      var pTimeWord = pBrHour < 12 ? 'bom dia' : pBrHour < 18 ? 'boa tarde' : 'boa noite'
      var greeting = custName
        ? 'Bia da BRF Imóveis — ' + pTimeWord + ', ' + custName + ', tudo bem?'
        : 'Bia da BRF Imóveis — ' + pTimeWord + ', tudo bem?'

      // Sorteio determinístico/variado por cliente
      function pickVariant(variantsList) {
        if (!variantsList || variantsList.length === 0) return ''
        var seed = 0
        var cId = customer.id || ''
        for (var i = 0; i < cId.length; i++) {
          seed = (seed * 31 + cId.charCodeAt(i)) % 1000007
        }
        var count = customer.getInt('follow_up_count') || 0
        var idx = (seed + count) % variantsList.length
        return variantsList[idx]
      }

      if (step === 'promised_followup') {
        var promiseContext =
          customer.getString('promise_context') || 'os detalhes atualizados com o Mauro'
        return (
          greeting +
          ' Conforme combinamos, estou passando para te dar o retorno sobre ' +
          promiseContext +
          '. O Mauro e eu estamos à disposição! Ficou alguma dúvida sobre os próximos passos?'
        )
      }

      // REGRA ESTRITA: só preenche contexto com o nome do imóvel se allowPropertyMention for verdadeiro
      // (isto é: se comprovadamente houve apresentação prévia desse imóvel para o cliente)
      var propContext = ''
      if (launchInfo.allowPropertyMention && launchInfo.propertyTitle) {
        propContext = ' em relação ao *' + launchInfo.propertyTitle + '*'
      } else {
        propContext = ''
      }

      if (step === 'remarketing' || step === 'nurturing_monthly') {
        // Rotação determinística entre os 4 textos da régua aprovados pelo Mauro (VERBATIM)
        var variantsToUse =
          parsedTemplates && parsedTemplates.remarketing && parsedTemplates.remarketing.length >= 3
            ? parsedTemplates.remarketing
            : CANONICAL_MAURO_REMARKETING_TEMPLATES
        var remTemplate = pickVariant(variantsToUse)
        if (!remTemplate || remTemplate.length < 250) {
          remTemplate = CANONICAL_MAURO_REMARKETING_TEMPLATES[0]
        }
        var textRem = remTemplate

        // REGRA DE OURO (Mauro):
        // Substituição do placeholder [nome]:
        // - Se o cliente tiver nome real identificado: "Olá, João. Sou a Bia..."
        // - Se o cliente NÃO tiver nome real (ex: sem nome, número): "Olá! Sou a Bia..."
        // JAMAIS gerar texto seco como "Olá, tudo bem. Sou a Bia..." sem o restante do corpo!
        if (custName) {
          textRem = textRem.replace(/Olá,\s*\[nome\]\./gi, 'Olá, ' + custName + '.')
          textRem = textRem.replace(/\[nome\]/g, custName)
        } else {
          textRem = textRem.replace(/Olá,\s*\[nome\]\./gi, 'Olá!')
          textRem = textRem.replace(/\[nome\]/g, '')
        }

        var lName = launchInfo.launchName || 'Vistage Residence'
        var lLoc = launchInfo.location || 'Barreiros'
        textRem = textRem.replace(/\[LANÇAMENTO\]/g, lName)
        textRem = textRem.replace(/\[BAIRRO\/CIDADE\]/g, lLoc)
        textRem = textRem.replace(/\{MATERIAL_ANEXO\}/g, '')
        textRem = textRem.replace(/\[MATERIAL\]/g, '')

        if (textRem.indexOf('{SAUDACAO}') !== -1) {
          textRem = textRem.replace(/\{SAUDACAO\}/g, pTimeWord)
        }

        // DECISÃO PRESCRITIVA DO MAURO — VALORES DINÂMICOS DO CRM:
        // Busca o valor base mais recente do Vistage na coleção 'launches'
        // Se a tabela não tiver valor definido, usa "sob consulta".
        var dynamicMinPrice = ''
        try {
          var vLaunchRecords = app.findRecordsByFilter(
            'launches',
            "enterprise_name ~ 'Vistage' || name ~ 'Vistage'",
            '-updated',
            1,
            0,
          )
          if (vLaunchRecords && vLaunchRecords.length > 0) {
            var vRec = vLaunchRecords[0]
            dynamicMinPrice = (vRec.getString('min_price') || '').trim()
            if (!dynamicMinPrice) {
              var vUnits = vRec.get('units') || []
              if (typeof vUnits === 'string') {
                try {
                  vUnits = JSON.parse(vUnits)
                } catch (_) {
                  vUnits = []
                }
              }
              if (Array.isArray(vUnits) && vUnits.length > 0) {
                for (var uI = 0; uI < vUnits.length; uI++) {
                  var pCandidate = vUnits[uI].min_price || vUnits[uI].price || ''
                  if (pCandidate) {
                    dynamicMinPrice = String(pCandidate).trim()
                    break
                  }
                }
              }
            }
          }
        } catch (dynErr) {
          console.warn(
            '[BIA_PERSISTENCE] Erro ao buscar valor dinâmico do Vistage: ' + dynErr.message,
          )
        }

        var priceReplacement = dynamicMinPrice ? dynamicMinPrice : 'sob consulta'
        // Se contiver R$, formata sem duplicar "a partir de R$..."
        if (
          priceReplacement.toLowerCase().indexOf('sob consulta') === -1 &&
          !priceReplacement.startsWith('R$')
        ) {
          priceReplacement = 'R$ ' + priceReplacement
        }

        // Injeta na variante 4 ou em qualquer variante que cite "a partir de R$ 608 mil" ou valores fixos legados
        textRem = textRem.replace(
          /a partir de R\$\s*608\s*mil/gi,
          'a partir de ' + priceReplacement,
        )
        textRem = textRem.replace(
          /a partir de R\$\s*596\s*mil/gi,
          'a partir de ' + priceReplacement,
        )

        // CORREÇÃO 26/11/2026 — TABELA OFICIAL DO VISTAGE (set/2026):
        // O texto canônico 4 dizia "apartamentos garden e cobertura" e "a partir de
        // R$ 608 mil". NÃO existe garden no Vistage e o valor vigente de 2 dormitórios
        // é R$ 607.880. A régua é a mensagem que mais chega ao cliente, então não pode
        // carregar produto inexistente nem valor fora da tabela.
        textRem = textRem.replace(
          /com plantas de 2 e 3 dormitórios, apartamentos garden e cobertura de 296 m²/gi,
          'com plantas de 2 e 3 dormitórios e cobertura linear de 296 m²',
        )
        textRem = textRem.replace(
          /plantas de 2 e 3 dormitórios, apartamentos garden e cobertura/gi,
          'plantas de 2 e 3 dormitórios e cobertura linear',
        )
        textRem = textRem.replace(/apartamentos garden e cobertura/gi, 'cobertura linear')
        textRem = textRem.replace(/\bapartamentos garden\b/gi, 'apartamentos')
        textRem = textRem.replace(/\bgarden\b/gi, 'cobertura linear')
        // Qualquer resíduo de valor fixo legado é resolvido pelo valor dinâmico
        textRem = textRem.replace(/R\$\s*608\s*mil/gi, priceReplacement)
        textRem = textRem.replace(/R\$\s*596\s*mil/gi, priceReplacement)

        return textRem
      }

      if (step === 'd1') {
        var d1Template = pickVariant(parsedTemplates.d1)
        var textD1 = d1Template.replace(/\{SAUDACAO\}/g, greeting)
        if (propContext) {
          textD1 = textD1.replace(/\{CONTEXTO_IMOVEL\}/g, propContext)
        } else {
          // Pergunta consultiva genérica e elegante sobre a busca (sem citar imóvel que nunca foi enviado)
          textD1 = textD1.replace(/\{CONTEXTO_IMOVEL\}/g, ' sobre a sua busca imobiliária')
        }
        return textD1
      }

      if (step === 'd3') {
        var d3Template = pickVariant(parsedTemplates.d3)
        var textD3 = d3Template.replace(/\{SAUDACAO\}/g, greeting)
        if (propContext) {
          textD3 = textD3.replace(/\{CONTEXTO_IMOVEL\}/g, propContext)
        } else {
          textD3 = textD3.replace(/\{CONTEXTO_IMOVEL\}/g, ' nas opções que temos na região')
        }
        return textD3
      }

      if (step === 'd7') {
        var d7Template = pickVariant(parsedTemplates.d7)
        var textD7 = d7Template.replace(/\{SAUDACAO\}/g, greeting)
        if (propContext) {
          textD7 = textD7.replace(/\{CONTEXTO_IMOVEL\}/g, propContext)
        } else {
          textD7 = textD7.replace(/\{CONTEXTO_IMOVEL\}/g, ' para os imóveis disponíveis')
        }
        return textD7
      }

      if (step === 'd14') {
        var d1Template14 = pickVariant(parsedTemplates.d14)
        var textD14 = d1Template14.replace(/\{SAUDACAO\}/g, greeting)
        if (propContext) {
          textD14 = textD14.replace(/\{CONTEXTO_IMOVEL\}/g, propContext)
        } else {
          textD14 = textD14.replace(/\{CONTEXTO_IMOVEL\}/g, '')
        }
        return textD14
      }

      return ''
    }

    function calculateNextFollowUp(step) {
      var nowMs = Date.now()
      if (step === 'remarketing') {
        // Após remarketing inicial, aguardar ~30 dias para o próximo toque mensal
        return new Date(nowMs + 30 * 24 * 3600 * 1000).toISOString()
      }
      if (step === 'd1') {
        // De D1 para D3: +2 dias (~48h)
        return new Date(nowMs + 2 * 24 * 3600 * 1000).toISOString()
      }
      if (step === 'd3') {
        // De D3 para D7: +4 dias (~96h)
        return new Date(nowMs + 4 * 24 * 3600 * 1000).toISOString()
      }
      if (step === 'd7') {
        // De D7 para D14: +7 dias (~168h)
        return new Date(nowMs + 7 * 24 * 3600 * 1000).toISOString()
      }
      if (step === 'd14' || step === 'nurturing_monthly') {
        // Ciclo mensal: ~30 dias
        return new Date(nowMs + 30 * 24 * 3600 * 1000).toISOString()
      }
      return ''
    }

    // ============================================================================
    // 11. EXECUÇÃO DAS RETOMADAS COM GUARDAS COMPLETAS E ANTI-FLOOD
    // ============================================================================
    var executedCount = 0
    var __12Afalhos = 0
    var __12AintervaloMin = 0 // 12-A: só recebe valor APÓS a execução (bloco 12-A(E))
    var __12AnextIso = ''
    // 12-A: nowIso/nowMsGlobal são declaradas no topo do callback (seção 3.1) e JÁ
    // foram deslocadas para o segundo sorteado — nada a redeclarar aqui.
    var oneDayMs = 24 * 60 * 60 * 1000
    var sevenDaysMs = 7 * 24 * 60 * 60 * 1000

    // 11.1 PRIORIDADE A: Promessas pendentes com prazo vencido
    try {
      var promiseCustomers = app.findRecordsByFilter(
        'customers',
        "promise_pending = true && is_blocked = false && tags !~ 'opt_out' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && (persistence_status = 'ativo' || persistence_status = 'aguardando_momento' || persistence_status = '')",
        '-promise_made_at',
        10,
        0,
      )

      for (var pIdx = 0; pIdx < promiseCustomers.length; pIdx++) {
        if (!isReguaActiveNow()) {
          console.log(
            '[BIA_PERSISTENCE] Régua pausada durante processamento de promessas. Abortando lote.',
          )
          break
        }
        var pCust = promiseCustomers[pIdx]
        var pCustId = pCust.id

        // REGRA DO MAURO: Se for lead de campanha Vistage e a campanha estiver desativada/em revisão, não dispara
        if (isCampaignLeadRecord(pCust)) {
          var campCtrlActiveProm = false
          try {
            var cCtrlProm = app.findFirstRecordByFilter('app_controls', "key = 'convite_vistage'")
            if (cCtrlProm && cCtrlProm.getBool('is_active')) {
              campCtrlActiveProm = true
            }
          } catch (_) {}
          if (!campCtrlActiveProm) {
            continue
          }
        }

        // Guarda 1: ai_paused nas tags
        var pTagsRaw = pCust.get('tags') || []
        var pTagsStr = JSON.stringify(pTagsRaw)
        if (pTagsStr.includes('ai_paused') || pCust.getBool('is_blocked')) continue

        // Guarda 2: Verificar conversas do cliente
        var pConvs = []
        try {
          pConvs = app.findRecordsByFilter(
            'conversations',
            "customer_id = '" + pCustId + "'",
            '-created',
            15,
            0,
          )
        } catch (_) {}

        if (pConvs.length > 0) {
          var pLatest = pConvs[0]
          var pLatestTime = new Date(
            pLatest.getString('created') || pLatest.get('created'),
          ).getTime()
          if (nowMsGlobal - pLatestTime < oneDayMs) continue
          if (isAutomatedThreadOrBot(pCust, pLatest)) continue
        }

        if (!acquireLock(pCustId)) continue

        try {
          var pPresHist = checkCustomerPresentationHistory(pCust, pConvs)
          var lInfoProm = resolveLaunchAndKnowledgeData(
            pCust,
            'promised_followup',
            pConvs,
            pPresHist,
          )
          var msgText = buildPersistenceMessageWithVariance('promised_followup', pCust, lInfoProm)
          var promAttemptInfo = getCustomerStepAttemptInfo(pCustId, 'promised_followup')
          var promOutcome = sendPersistenceMarketingMessage(
            pCust,
            msgText,
            activeUserRecord,
            'promised_followup',
            null,
          )
          if (promOutcome && promOutcome.ok) {
            pCust.set('promise_pending', false)
            pCust.set('last_follow_up_at', nowIso)
            var nextPromIso = new Date(Date.now() + 2 * oneDayMs).toISOString()
            pCust.set('next_follow_up_at', nextPromIso)
            pCust.set('follow_up_step', 'd3')
            pCust.set('follow_up_count', (pCust.getInt('follow_up_count') || 0) + 1)
            pCust.set('persistence_status', 'ativo')
            app.saveNoValidate(pCust)

            recordCadenceAttempt({
              customerId: pCustId,
              userId: activeUserRecord ? activeUserRecord.id : '',
              step: 'promised_followup',
              attemptNumber: promAttemptInfo.attemptNumber,
              maxAttempts: promAttemptInfo.maxAttempts,
              status: 'sent',
              sentAt: nowIso,
              nextAttemptAt: nextPromIso,
              wamid: promOutcome.wamid || '',
              messagePreview: promOutcome.preview || msgText.substring(0, 160),
              details: { step: 'promised_followup', nextStep: 'd3' },
            })

            executedCount++
            console.log('[BIA_PERSISTENCE] Promessa cumprida para cliente ' + pCustId)
          } else {
            __12Afalhos++
            var promCurAttempt = promAttemptInfo.attemptNumber
            var promMaxLimit = promAttemptInfo.maxAttempts || 3
            var promErrReason = (promOutcome && promOutcome.error) || 'FALHA_ENVIO_META'
            // REGRA (Mauro, 20/11): DEDUP nunca marca permanent_failure — varia e reenvia
            var isPromDedupError = promErrReason.indexOf('DEDUP_MENSAGEM_JA_ENVIADA') !== -1
            var isPromPermanent = !isPromDedupError && promCurAttempt >= promMaxLimit

            if (isPromPermanent) {
              recordCadenceAttempt({
                customerId: pCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: 'promised_followup',
                attemptNumber: promCurAttempt,
                maxAttempts: promMaxLimit,
                status: 'permanent_failure',
                failureReason: promErrReason + ' (esgotadas ' + promCurAttempt + ' tentativas)',
                nextAttemptAt: '',
                messagePreview: msgText.substring(0, 160),
                details: { error: promErrReason, permanent: true },
              })
              console.error(
                '[BIA_PERSISTENCE] Falha permanente em promessa para cliente ' + pCustId,
              )
            } else {
              var retryPromDelay = isPromDedupError ? 4 : promCurAttempt === 1 ? 2 : 4
              var retryPromIso = computeNextBusinessWindowIso(retryPromDelay)
              pCust.set('next_follow_up_at', retryPromIso)
              app.saveNoValidate(pCust)

              recordCadenceAttempt({
                customerId: pCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: 'promised_followup',
                attemptNumber: promCurAttempt,
                maxAttempts: promMaxLimit,
                status: 'rescheduled',
                failureReason: promErrReason,
                nextAttemptAt: retryPromIso,
                messagePreview: msgText.substring(0, 160),
                details: { error: promErrReason, rescheduled_to: retryPromIso },
              })
            }
          }
        } finally {
          releaseLock(pCustId)
        }
      }
    } catch (pErr) {
      console.warn('[BIA_PERSISTENCE] Erro no bloco de promessas pendentes: ' + pErr.message)
    }

    // 11.2 AGENDADOS: Clientes com next_follow_up_at vencido
    // TETO DIÁRIO DE DISPAROS (26/11/2026, endurecido pelo 12-A do dono em 08/12 e
    // 09/12): o teto vem SEMPRE de app_controls.regua_daily_cap.metadata.cap do
    // registro ATIVO (is_active=true). NÃO existe valor fixo de fallback: registro
    // ausente, is_active falso, metadata.cap vazio/inválido ou erro de leitura =>
    // NENHUMA remessa sai (nunca ilimitado). Contagem pelos envios REAIS do dia
    // (cadence_attempts status=sent + system_logs whatsapp_ai_send).
    // 12-A: teto diário lido UMA vez no topo do callback (__12AreadCap, antes da
    // guarda de entrada) — aqui só consome o resultado. Sem valor válido => régua
    // pausada (nunca ilimitado). Sem fallback fixo (nenhum 120/constante).
    var DAILY_SEND_CAP = __12AcfgCap.cap
    // 12-A (dono): sem teto válido (registro ausente, is_active falso, metadata.cap
    // ausente/inválido ou erro de leitura) => não dispara remessa NENHUMA.
    // Nunca existe caminho sem teto — teto ausente é tratado como bloqueio total.
    // IMPORTANTE: este bloqueio NÃO altera next_batch_at (o agendador 12-A continua
    // dono do próprio ritmo; tocar nele aqui travaria os ticks seguintes).
    if (!DAILY_SEND_CAP) {
      // 12-A CORREÇÃO 09/12: NUNCA tocar no estado do agendador aqui (nem gravar
      // ultimo_minuto_cap_ausente_br) — writeState regravava o registro de estado
      // todo minuto e o app_controls_history registrava o toque. O dedupe de 1 log
      // por minuto fica em memória de tick (este IF só roda 1x por tick).
      if (__12AcapAusenteMinLogado !== __12AnowBrMin) {
        __12AcapAusenteMinLogado = __12AnowBrMin
        console.warn(
          '[BIA_PERSISTENCE] [12A] teto_dia: cap ausente em app_controls.regua_daily_cap ' +
            '(is_active/metadata.cap inválido) — nenhuma remessa sai até o teto ser configurado.',
        )
        __12Aauditoria('regua_anti_spam', {
          tipo: 'teto_dia',
          motivo: 'cap ausente',
          motivo_detalhe: __12AcfgCap.motivo,
          message:
            'teto_dia: cap ausente (' +
            __12AcfgCap.motivo +
            ') — régua pausada (teto vem só de regua_daily_cap)',
        })
      }
      __12AaGate('teto_ausente')
      return
    }

    var sentToday = 0
    // 12-A CORREÇÃO 09/12 (dono): "enviados_hoje" conta desde 00:00 BRT = 03:00 UTC.
    // O código antigo pegava o DIA de Brasília e concatenava ' 00:00:00' SEM
    // converter de volta p/ UTC — contava desde 21:00 BRT do dia anterior (3h a
    // mais) e o dia "virava" às 21:00 BRT. Agora: dia BRT => meia-noite BRT =>
    // ISO UTC real ('YYYY-MM-DD 03:00:00.000Z'). Zera sozinho: à meia-noite BRT a
    // data muda e a janela de contagem desliza.
    var __12AbrDayUtcIso = ''
    try {
      var __12AbrNow = new Date(nowMsGlobal - 3 * 3600 * 1000)
      var __12AbrMidUtc = new Date(
        __12AbrNow.toISOString().substring(0, 10) + 'T00:00:00.000Z',
      ).getTime() // meia-noite BRT escrita em UTC
      __12AbrDayUtcIso = new Date(__12AbrMidUtc + 3 * 3600 * 1000).toISOString().substring(0, 19) // = 'YYYY-MM-DD 03:00:00'
    } catch (_) {}
    try {
      var attemptsToday = app.findRecordsByFilter(
        'cadence_attempts',
        "status = 'sent' && created >= '" + __12AbrDayUtcIso + "'",
        '',
        1000,
        0,
      )
      sentToday = attemptsToday ? attemptsToday.length : 0
    } catch (_) {}
    try {
      var sendLogsToday = app.findRecordsByFilter(
        'system_logs',
        "type = 'whatsapp_ai_send' && created >= '" + __12AbrDayUtcIso + "'",
        '',
        2000,
        0,
      )
      if (sendLogsToday && sendLogsToday.length > sentToday) {
        sentToday = sendLogsToday.length
      }
    } catch (_) {}

    if (sentToday >= DAILY_SEND_CAP) {
      console.log(
        '[BIA_PERSISTENCE] Teto diário atingido (' +
          sentToday +
          '/' +
          DAILY_SEND_CAP +
          '). Régua pausa até amanhã — proteção da qualidade do número.',
      )
      // 12-A (dono): auditoria do teto do dia (payload lido por guarda_envio.py).
      __12Aauditoria('regua_anti_spam', {
        tipo: 'teto_dia',
        enviados_hoje: sentToday,
        teto: DAILY_SEND_CAP,
        message: 'teto_dia: ' + sentToday + '/' + DAILY_SEND_CAP + ' — régua pausa até amanhã',
      })
      // Empurra o agendador para a abertura da janela de amanhã (evita teto_dia
      // repetido a cada minuto com a guarda já vencida).
      try {
        var brTomorrow = new Date(Date.now() - 3 * 3600000 + 24 * 3600000)
        brTomorrow.setUTCHours(__campaignWindowCfg().startHour, 30, 0, 0)
        if (brTomorrow.getUTCDay() === 0) brTomorrow.setUTCDate(brTomorrow.getUTCDate() + 1)
        __12AwriteState(
          {},
          { next_batch_at: new Date(brTomorrow.getTime() + 3 * 3600000).toISOString() },
        )
      } catch (_) {}
      __12AaGate('teto')
      return
    }

    try {
      // 12-A: tamanho de remessa SORTEADO (1-12), nunca igual ao da remessa anterior
      var scheduledBatchLimit = __12Atamanho
      var scheduledCustomers = app.findRecordsByFilter(
        'customers',
        "next_follow_up_at != '' && next_follow_up_at <= '" +
          nowIso +
          "' && tags !~ 'opt_out' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && (persistence_status = 'ativo' || persistence_status = 'aguardando_momento' || persistence_status = '') && is_blocked = false",
        // CORRECAO 01/12/2026: era ascendente ('next_follow_up_at'), o que servia
        // PRIMEIRO o agendamento mais ANTIGO. Com 25 clientes vencidos ha mais de
        // 30 dias, eles eram atendidos antes de qualquer busca recente e recebiam
        // um D+14 sobre conversa de um mes atras. Agora: mais recente primeiro.
        '-next_follow_up_at',
        50,
        0,
      )

      for (var sIdx = 0; sIdx < scheduledCustomers.length; sIdx++) {
        if (!isReguaActiveNow()) {
          console.log(
            '[BIA_PERSISTENCE] Régua pausada durante processamento de agendados. Abortando lote.',
          )
          break
        }
        if (executedCount >= scheduledBatchLimit) {
          console.log(
            '[BIA_PERSISTENCE] Limite de lote seguro por execução alcançado (' +
              scheduledBatchLimit +
              '). Fila continua na próxima execução.',
          )
          break
        }
        // 12-A (dono): teto diário é OBRIGATÓRIO também DENTRO do lote —
        // nada de estourar o cap por até 11 envios no meio da remessa.
        if (sentToday + executedCount >= DAILY_SEND_CAP) {
          console.log(
            '[BIA_PERSISTENCE] [12A] Teto diário alcançado DURANTE o lote (' +
              (sentToday + executedCount) +
              '/' +
              DAILY_SEND_CAP +
              '). Interrompendo remessa.',
          )
          break
        }

        var sCust = scheduledCustomers[sIdx]
        var sCustId = sCust.id

        // ==========================================================
        // CORRECAO 01/12/2026 — TETO DE IDADE DA FILA
        // Agendamento vencido ha mais de REGUA_MAX_IDADE_HORAS nao dispara:
        // e trazido para agora, sem envio. Motivo medido: 227 vencidos, 25 deles
        // com mais de 30 dias. Mensagem fora de contexto nao gera resposta e
        // queima a qualidade do numero com a Meta.
        // Ajustavel por app_controls.regua_max_idade_horas (is_active = horas).
        // ==========================================================
        var reguaMaxIdadeHoras = 168
        try {
          var ctrlIdade = app.findFirstRecordByFilter(
            'app_controls',
            "key = 'regua_max_idade_horas'",
          )
          if (ctrlIdade) {
            var vIdadeHoras = ctrlIdade.getInt('is_active')
            if (vIdadeHoras > 0) reguaMaxIdadeHoras = vIdadeHoras
          }
        } catch (_) {}

        try {
          var agendadoIso = String(sCust.getString('next_follow_up_at') || '')
          var agendadoMs = new Date(agendadoIso).getTime()
          if (!isNaN(agendadoMs) && nowMsGlobal - agendadoMs > reguaMaxIdadeHoras * 3600 * 1000) {
            sCust.set('next_follow_up_at', new Date(nowMsGlobal).toISOString())
            app.saveNoValidate(sCust)
            console.log(
              '[BIA_PERSISTENCE] Agendamento vencido ha mais de ' +
                reguaMaxIdadeHoras +
                'h — reagendado sem envio (cliente ' +
                sCustId +
                ').',
            )
            continue
          }
        } catch (_) {}

        // REGRA DO MAURO: Isolamento de campanha Vistage
        // 1) Se este cliente for lead de campanha (source='landing_vistage' ou tags de campanha),
        // a régua de campanha só dispara se o controle 'convite_vistage' estiver expressamente ativo.
        // Se estiver desativado/em revisão, NADA é disparado para leads de campanha.
        // 2) Clientes da base geral (sem tags/source de campanha) seguem na régua geral de remarketing
        // e JAMAIS recebem textos específicos da campanha Vistage.
        var isCampLead = isCampaignLeadRecord(sCust)
        if (isCampLead) {
          var campCtrlActive = false
          try {
            var cCtrl = app.findFirstRecordByFilter('app_controls', "key = 'convite_vistage'")
            if (cCtrl && cCtrl.getBool('is_active')) {
              campCtrlActive = true
            }
          } catch (_) {}
          if (!campCtrlActive) {
            // Campanha em revisão / desligada pelo Mauro: não dispara régua para leads da campanha
            continue
          }
          // Campanha ATIVA: o lead de campanha recebe a mensagem específica da
          // campanha (injetada APÓS as guardas de silêncio/anti-bot, mais abaixo)
          // e NUNCA cai nos textos genéricos da régua.
        }

        // Guarda 1: ai_paused ou cliente bloqueado
        var sTagsRaw = sCust.get('tags') || []
        var sTagsStr = JSON.stringify(sTagsRaw).toLowerCase()
        if (sTagsStr.includes('ai_paused') || sCust.getBool('is_blocked')) continue

        // Guarda 2: Não disparar se marcado como frio ou recusa ("não é o momento")
        if (sTagsStr.includes('frio') || sTagsStr.includes('não é o momento')) continue

        var currentStep = sCust.getString('follow_up_step') || 'd1'

        // Guarda 3: Se o cliente já foi finalizado explicitamente, não processar
        if (currentStep === 'finalizado') {
          continue
        }

        // Guarda 4: Verificar conversas e última interação para assegurar silêncio real > 24h
        var sConvs = []
        try {
          sConvs = app.findRecordsByFilter(
            'conversations',
            "customer_id = '" + sCustId + "'",
            '-created',
            20,
            0,
          )
        } catch (_) {}

        var sLatestTime = 0
        var sLatest = null
        if (sConvs.length > 0) {
          sLatest = sConvs[0]
          var sDateStr = sLatest.getString('created') || sLatest.get('created')
          if (sDateStr) sLatestTime = new Date(sDateStr).getTime()
        }

        if (!sLatestTime) {
          var lastFuStr = sCust.getString('last_follow_up_at')
          if (lastFuStr) sLatestTime = new Date(lastFuStr).getTime()
        }
        if (!sLatestTime) {
          var lastSentStr = sCust.getString('last_sent_at')
          if (lastSentStr) sLatestTime = new Date(lastSentStr).getTime()
        }
        if (!sLatestTime) {
          var updStr = sCust.getString('updated') || sCust.get('updated')
          if (updStr) sLatestTime = new Date(updStr).getTime()
        }

        // Guarda estrita de silêncio: não disparar se houve qualquer interação/envio nas últimas 24h
        if (sLatestTime && nowMsGlobal - sLatestTime < oneDayMs) {
          continue
        }

        // Guarda de resposta recente do cliente
        if (
          sLatest &&
          sLatest.getString('sender') === 'customer' &&
          nowMsGlobal - sLatestTime < oneDayMs
        ) {
          continue
        }

        // Guarda 5: Anti-bot
        if (isAutomatedThreadOrBot(sCust, sLatest)) continue

        // ======================================================================
        // GATE DE APRESENTAÇÃO PRÉVIA E DETERMINAÇÃO DO DEGRAU:
        //
        // REGRA:
        // Se o cliente NUNCA recebeu apresentação prévia de imóvel (caso típico do
        // backfill de Google Contacts ou leads sem histórico de produto enviado),
        // o cliente NÃO PODE receber degraus de seguimento (D+1, D+3, D+7) que afirmam
        // "passando para saber se você conseguiu dar uma olhada na opção/imóvel".
        // Nesses casos, o toque DEVE ser obrigatoriamente o REMARKETING de oportunidade.
        //
        // Só avança para D+3/D+7/D+14 se o cliente já tiver recebido apresentação prévia.
        // Se não tiver apresentação prévia e já recebeu remarketing, vai para nutrição mensal.
        // ======================================================================
        var presHistScheduled = checkCustomerPresentationHistory(sCust, sConvs)
        var followUpCount = sCust.getInt('follow_up_count') || 0
        var lastFollowUpAt = sCust.getString('last_follow_up_at') || ''
        var stepToExecute = currentStep
        var nextStepAfterSend = 'd3'

        var elapsedSinceInteraction = sLatestTime ? nowMsGlobal - sLatestTime : sevenDaysMs + 1000

        // DETERMINAÇÃO DO DEGRAU E PROGRESSÃO CORRETA DA CADÊNCIA:
        // Se não há apresentação prévia (base importada), o 1º toque é remarketing,
        // e os seguintes avançam na cadência ou nutrição mensal conforme rotação.
        // CORRIGIDO 03/12/2026: tended a enviar clientes sem saída para o
        // ciclo mensal perpétuo do Vistage. Quem JÁ está no ciclo continua
        // (não desfaz o que saiu), mas NINGUÉM NOVO entra. Os degraus d1..d14
        // vão para 'finalizado' e o cliente só volta a receber se escrever.
        var PERMITE_CICLO_MENSAL_VISTAGE = false // ver buildPersistenceMessageWithVariance
        if (!presHistScheduled.hasPresentation) {
          if (!lastFollowUpAt || followUpCount === 0) {
            stepToExecute =
              currentStep === 'd1' || currentStep === 'remarketing' ? 'remarketing' : currentStep
            nextStepAfterSend = stepToExecute === 'remarketing' ? 'd1' : 'nurturing_monthly'
          } else {
            if (currentStep === 'remarketing') {
              stepToExecute = 'd1'
              nextStepAfterSend = 'd3'
            } else if (currentStep === 'd1') {
              stepToExecute = 'd3'
              nextStepAfterSend = 'd7'
            } else if (currentStep === 'd3') {
              stepToExecute = 'd7'
              nextStepAfterSend = 'd14'
            } else if (currentStep === 'd7') {
              stepToExecute = 'd14'
              nextStepAfterSend = ''
            } else {
              stepToExecute = ''
              nextStepAfterSend = ''
            }
          }
        } else {
          // CLIENTE COM HISTÓRICO DE APRESENTAÇÃO:
          if (!lastFollowUpAt || followUpCount === 0) {
            if (elapsedSinceInteraction >= sevenDaysMs) {
              stepToExecute = 'remarketing'
              nextStepAfterSend = 'd1'
            } else {
              stepToExecute = 'd1'
              nextStepAfterSend = 'd3'
            }
          } else {
            if (currentStep === 'remarketing') {
              stepToExecute = 'd1'
              nextStepAfterSend = 'd3'
            } else if (currentStep === 'd1') {
              stepToExecute = 'd3'
              nextStepAfterSend = 'd7'
            } else if (currentStep === 'd3') {
              stepToExecute = 'd7'
              nextStepAfterSend = 'd14'
            } else if (currentStep === 'd7') {
              stepToExecute = 'd14'
              nextStepAfterSend = ''
            } else {
              stepToExecute = ''
              nextStepAfterSend = ''
            }
          }
        }

        if (!acquireLock(sCustId)) continue

        try {
          // ====================================================================
          // CAMPANHA VISTAGE (isolamento 11/11): lead de campanha NUNCA recebe
          // texto da régua genérica ("planejamento imobiliário...", nome antigo
          // "Barreiros - AJ Coelho"). Quem atende lead de campanha é EXCLUSIVA-
          // MENTE o motor próprio da campanha (cron convite_vistage_disparo, em
          // convite_vistage_landing.js) com a mensagem oficial: nome correto
          // "Residencial Vistage Residence" + link /lancamento/vistage + e-book.
          // Aqui na régua genérica o lead de campanha é simplesmente IGNORADO.
          // ====================================================================
          if (isCampLead) {
            console.log(
              '[BIA_PERSISTENCE] Lead da campanha Convite Vistage (' +
                sCustId +
                ') ignorado pela régua genérica — texto sai só pelo motor próprio da campanha.',
            )
            continue
          }

          var launchInfo = resolveLaunchAndKnowledgeData(
            sCust,
            stepToExecute,
            sConvs,
            presHistScheduled,
          )
          var msgTextScheduled = buildPersistenceMessageWithVariance(
            stepToExecute,
            sCust,
            launchInfo,
          )

          // REGRA DE OURO (Mauro):
          // NENHUM anexo e NENHUM link no primeiro disparo da régua de retomada/remarketing
          var docToSend = null

          var stepAttemptInfo = getCustomerStepAttemptInfo(sCustId, stepToExecute)
          var sendOutcome = sendPersistenceMarketingMessage(
            sCust,
            msgTextScheduled,
            activeUserRecord,
            stepToExecute,
            docToSend,
          )

          if (sendOutcome && sendOutcome.ok) {
            // (a) SUCESSO: AVANÇAR follow_up_step PARA O PRÓXIMO DEGRAU
            sCust.set('follow_up_step', nextStepAfterSend)
            sCust.set('follow_up_count', followUpCount + 1)
            sCust.set('last_follow_up_at', nowIso)
            var nextScheduledIso = calculateNextFollowUp(stepToExecute)
            sCust.set('next_follow_up_at', nextScheduledIso)
            sCust.set('persistence_status', 'ativo')
            app.saveNoValidate(sCust)

            // Grava auditoria na coleção cadence_attempts
            recordCadenceAttempt({
              customerId: sCustId,
              userId: activeUserRecord ? activeUserRecord.id : '',
              step: stepToExecute,
              attemptNumber: stepAttemptInfo.attemptNumber,
              maxAttempts: stepAttemptInfo.maxAttempts,
              status: 'sent',
              sentAt: nowIso,
              nextAttemptAt: nextScheduledIso,
              wamid: sendOutcome.wamid || '',
              messagePreview: sendOutcome.preview || msgTextScheduled.substring(0, 160),
              details: {
                nextStep: nextStepAfterSend,
                followUpCount: followUpCount + 1,
              },
            })

            executedCount++
            console.log(
              '[BIA_PERSISTENCE] Retomada (' +
                stepToExecute +
                ') enviada para ' +
                sCustId +
                '. Próximo degrau (' +
                nextStepAfterSend +
                ') agendado com sucesso.',
            )
          } else {
            __12Afalhos++
            // (b) FALHA: O DEGRAU NÃO AVANÇA!
            // A MESMA tentativa do degrau é reagendada automaticamente para o próximo
            // horário válido dentro da janela 8h-18h (regra de ouro do Mauro).
            // Limite de 3 tentativas antes de marcar falha permanente visível.
            var currentAttemptNum = stepAttemptInfo.attemptNumber
            var maxAttemptsLimit = stepAttemptInfo.maxAttempts || 3
            var errReason = (sendOutcome && sendOutcome.error) || 'FALHA_ENVIO_META'
            // REGRA (Mauro, 20/11): DEDUP_MENSAGEM_JA_ENVIADA NUNCA é falha permanente.
            // O dedup de anti-spam da META é comportamento correto; o degrau deve VARIAR
            // o texto (buildPersistenceMessageWithVariance roda de novo no próximo ciclo)
            // e reenviar — status 'rescheduled', nunca 'permanent_failure'.
            var isDedupError = errReason.indexOf('DEDUP_MENSAGEM_JA_ENVIADA') !== -1
            var isPermanent = !isDedupError && currentAttemptNum >= maxAttemptsLimit

            if (isPermanent) {
              // (c) FALHA PERMANENTE VISÍVEL: status 'permanent_failure'
              // O cliente fica com o degrau travado nele e status permanente transparente
              sCust.set('persistence_status', 'pausado')
              app.saveNoValidate(sCust)

              recordCadenceAttempt({
                customerId: sCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: stepToExecute,
                attemptNumber: currentAttemptNum,
                maxAttempts: maxAttemptsLimit,
                status: 'permanent_failure',
                failureReason: errReason + ' (esgotadas ' + currentAttemptNum + ' tentativas)',
                nextAttemptAt: '',
                messagePreview: msgTextScheduled.substring(0, 160),
                details: {
                  error: errReason,
                  permanent: true,
                  attempts_exhausted: currentAttemptNum,
                },
              })

              console.error(
                '[BIA_PERSISTENCE] FALHA PERMANENTE no degrau ' +
                  stepToExecute +
                  ' para cliente ' +
                  sCustId +
                  ': esgotadas ' +
                  currentAttemptNum +
                  ' tentativas. Motivo: ' +
                  errReason,
              )
            } else {
              // Reagendamento automático na janela comercial 8h-18h
              // Intervalo progressivo: 2h na 1ª falha, 4h na 2ª
              var retryDelayHours = isDedupError ? 4 : currentAttemptNum === 1 ? 2 : 4
              var nextRetryIso = computeNextBusinessWindowIso(retryDelayHours)
              sCust.set('next_follow_up_at', nextRetryIso)
              app.saveNoValidate(sCust)

              recordCadenceAttempt({
                customerId: sCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: stepToExecute,
                attemptNumber: currentAttemptNum,
                maxAttempts: maxAttemptsLimit,
                status: 'rescheduled',
                failureReason: errReason,
                nextAttemptAt: nextRetryIso,
                messagePreview: msgTextScheduled.substring(0, 160),
                details: {
                  error: errReason,
                  retryDelayHours: retryDelayHours,
                  rescheduled_to: nextRetryIso,
                },
              })

              console.warn(
                '[BIA_PERSISTENCE] Degrau ' +
                  stepToExecute +
                  ' falhou para ' +
                  sCustId +
                  ' (tentativa ' +
                  currentAttemptNum +
                  '/' +
                  maxAttemptsLimit +
                  '). Degrau NÃO avançou. Reagendado para janela 8h-18h: ' +
                  nextRetryIso,
              )
            }
          }
        } finally {
          releaseLock(sCustId)
        }
      }
    } catch (schErr) {
      console.warn(
        '[BIA_PERSISTENCE] Erro no bloco de next_follow_up_at agendados: ' + schErr.message,
      )
    }

    // =========================================================================
    // HELPER DE ISOLAMENTO: distingue leads de campanha de contatos da base geral.
    // Regra do Mauro: clientes da base geral (sem tags/source de campanha) JAMAIS
    // entram na régua de campanha específica do Vistage.
    // =========================================================================
    function isCampaignLeadRecord(custRec) {
      if (!custRec) return false
      var src = String(custRec.getString('source') || '')
        .toLowerCase()
        .trim()
      if (src === 'landing_vistage' || src === 'campanha_vistage') return true
      var tRaw = custRec.get('tags') || []
      var tStr = (typeof tRaw === 'string' ? tRaw : JSON.stringify(tRaw)).toLowerCase()
      return tStr.indexOf('landing_vistage') !== -1 || tStr.indexOf('lead_campanha') !== -1
    }

    // 11.3 ENTRADA NA RÉGUA GERAL DE REMARKETING: Clientes da base geral em silêncio > 24h sem agendamento
    // REGRA DO MAURO: Clientes da base geral (sem tags/source de campanha) entram APENAS na régua de remarketing geral.
    // Leads da campanha (landing_vistage / lead_campanha) são EXCLUÍDOS daqui e só rodam se a campanha for expressamente ativada.
    try {
      // 12-A: remessa única por ciclo — se os agendados não consumiram o sorteio,
      // o resto é usado pelos novos entrantes (nunca além do tamanho sorteado).
      var idleBatchLimit = Math.max(0, __12Atamanho - executedCount)
      var idleCustomers = app.findRecordsByFilter(
        'customers',
        "tags !~ 'opt_out' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && tags !~ 'lead_campanha' && tags !~ 'landing_vistage' && tags !~ 'campanha_vistage' && source != 'landing_vistage' && source != 'campanha_vistage' && (persistence_status = 'ativo' || persistence_status = '' || persistence_status = null) && is_blocked = false && (next_follow_up_at = '' || next_follow_up_at = null) && (follow_up_step = '' || follow_up_step = null)",
        '-updated',
        25,
        0,
      )

      for (var idIdx = 0; idIdx < idleCustomers.length; idIdx++) {
        if (!isReguaActiveNow()) {
          console.log(
            '[BIA_PERSISTENCE] Régua pausada durante processamento de novos entrantes. Abortando lote.',
          )
          break
        }
        if (executedCount >= idleBatchLimit) {
          break
        }
        // 12-A (dono): teto diário obrigatório também no bloco de novos entrantes.
        if (sentToday + executedCount >= DAILY_SEND_CAP) {
          break
        }

        var iCust = idleCustomers[idIdx]
        var iCustId = iCust.id

        // Guarda estrita: Se for lead de campanha Vistage, não entra no remarketing da base geral
        if (isCampaignLeadRecord(iCust)) {
          continue
        }

        // Guarda 1: ai_paused ou cliente bloqueado
        var iTagsRaw = iCust.get('tags') || []
        var iTagsStr = JSON.stringify(iTagsRaw).toLowerCase()
        if (iTagsStr.includes('ai_paused') || iCust.getBool('is_blocked')) continue

        // Guarda 2: Não disparar se frio ou recusa
        if (iTagsStr.includes('frio') || iTagsStr.includes('não é o momento')) continue

        var lastConvs = []
        try {
          lastConvs = app.findRecordsByFilter(
            'conversations',
            "customer_id = '" + iCustId + "'",
            '-created',
            15,
            0,
          )
        } catch (_) {}

        var latestCreated = 0
        var latestMsg = null
        if (lastConvs.length > 0) {
          latestMsg = lastConvs[0]
          var lDateStr = latestMsg.getString('created') || latestMsg.get('created')
          if (lDateStr) latestCreated = new Date(lDateStr).getTime()
        }

        if (!latestCreated) {
          var iLastSent = iCust.getString('last_sent_at')
          if (iLastSent) latestCreated = new Date(iLastSent).getTime()
        }
        if (!latestCreated) {
          var iUpd = iCust.getString('updated') || iCust.get('updated')
          if (iUpd) latestCreated = new Date(iUpd).getTime()
        }

        var elapsedMs = latestCreated ? nowMsGlobal - latestCreated : oneDayMs + 1000

        // Guarda: só ativa follow-up se já se passaram pelo menos 24 horas de silêncio
        if (elapsedMs < oneDayMs) {
          continue
        }

        // Guarda: Se a última mensagem partiu do cliente há menos de 24h, ai_auto_reply deve responder
        if (latestMsg && latestMsg.getString('sender') === 'customer' && elapsedMs < oneDayMs) {
          continue
        }

        // Guarda: anti-bot
        if (isAutomatedThreadOrBot(iCust, latestMsg)) continue

        // ======================================================================
        // GATE DE APRESENTAÇÃO PRÉVIA PARA NOVOS ENTRANTES NA RÉGUA:
        // Se não tem apresentação prévia registrada -> REMARKETING.
        // Se tem apresentação prévia E interação recente (24h - 7d) -> D+1.
        // Se tem apresentação prévia E interação antiga (> 7d) -> REMARKETING.
        // ======================================================================
        var presHistIdle = checkCustomerPresentationHistory(iCust, lastConvs)
        var entryStep = 'remarketing'
        if (presHistIdle.hasPresentation && elapsedMs < sevenDaysMs) {
          entryStep = 'd1'
        } else {
          entryStep = 'remarketing'
        }

        if (!acquireLock(iCustId)) continue

        try {
          var lInfoIdle = resolveLaunchAndKnowledgeData(iCust, entryStep, lastConvs, presHistIdle)
          var entryText = buildPersistenceMessageWithVariance(entryStep, iCust, lInfoIdle)
          // REGRA DE OURO (Mauro): NENHUM link e NENHUM anexo no primeiro disparo da régua de retomada/remarketing
          var docEntry = null

          var idleAttemptInfo = getCustomerStepAttemptInfo(iCustId, entryStep)
          var entryOutcome = sendPersistenceMarketingMessage(
            iCust,
            entryText,
            activeUserRecord,
            entryStep,
            docEntry,
          )
          if (entryOutcome && entryOutcome.ok) {
            var nextStepForIdle = entryStep === 'remarketing' ? 'd1' : 'd3'
            iCust.set('follow_up_step', nextStepForIdle)
            var updatedIdleCount = (iCust.getInt('follow_up_count') || 0) + 1
            iCust.set('follow_up_count', updatedIdleCount)
            iCust.set('last_follow_up_at', nowIso)
            var idleNextIso = calculateNextFollowUp(entryStep)
            iCust.set('next_follow_up_at', idleNextIso)
            iCust.set('persistence_status', 'ativo')
            app.saveNoValidate(iCust)

            recordCadenceAttempt({
              customerId: iCustId,
              userId: activeUserRecord ? activeUserRecord.id : '',
              step: entryStep,
              attemptNumber: idleAttemptInfo.attemptNumber,
              maxAttempts: idleAttemptInfo.maxAttempts,
              status: 'sent',
              sentAt: nowIso,
              nextAttemptAt: idleNextIso,
              wamid: entryOutcome.wamid || '',
              messagePreview: entryOutcome.preview || entryText.substring(0, 160),
              details: {
                nextStep: nextStepForIdle,
                followUpCount: updatedIdleCount,
              },
            })

            executedCount++
            console.log(
              '[BIA_PERSISTENCE] Retomada (' +
                entryStep +
                ') iniciada para ' +
                iCustId +
                '. Próximo degrau: ' +
                nextStepForIdle,
            )
          } else {
            var idleCurAttempt = idleAttemptInfo.attemptNumber
            var idleMaxLimit = idleAttemptInfo.maxAttempts || 3
            var idleErrReason = (entryOutcome && entryOutcome.error) || 'FALHA_ENVIO_META'
            // REGRA (Mauro, 20/11): DEDUP NUNCA é falha permanente — o cliente repetido
            // é REAGENDADO com mensagem variada (buildPersistenceMessageWithVariance roda
            // de novo no próximo ciclo). Desistência só para erro irrecuperável de envio.
            var isIdleDedupError = idleErrReason.indexOf('DEDUP_MENSAGEM_JA_ENVIADA') !== -1
            var isIdlePermanent = !isIdleDedupError && idleCurAttempt >= idleMaxLimit

            if (isIdlePermanent) {
              iCust.set('follow_up_step', entryStep)
              iCust.set('persistence_status', 'pausado')
              app.saveNoValidate(iCust)

              recordCadenceAttempt({
                customerId: iCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: entryStep,
                attemptNumber: idleCurAttempt,
                maxAttempts: idleMaxLimit,
                status: 'permanent_failure',
                failureReason: idleErrReason + ' (esgotadas ' + idleCurAttempt + ' tentativas)',
                nextAttemptAt: '',
                messagePreview: entryText.substring(0, 160),
                details: {
                  error: idleErrReason,
                  permanent: true,
                  attempts_exhausted: idleCurAttempt,
                },
              })

              console.error(
                '[BIA_PERSISTENCE] FALHA PERMANENTE na entrada da régua (' +
                  entryStep +
                  ') para cliente ' +
                  iCustId +
                  ': ' +
                  idleErrReason,
              )
            } else {
              __12Afalhos++
              var idleRetryDelay = isIdleDedupError ? 4 : idleCurAttempt === 1 ? 2 : 4
              var idleRetryIso = computeNextBusinessWindowIso(idleRetryDelay)
              iCust.set('follow_up_step', entryStep)
              iCust.set('next_follow_up_at', idleRetryIso)
              app.saveNoValidate(iCust)

              recordCadenceAttempt({
                customerId: iCustId,
                userId: activeUserRecord ? activeUserRecord.id : '',
                step: entryStep,
                attemptNumber: idleCurAttempt,
                maxAttempts: idleMaxLimit,
                status: 'rescheduled',
                failureReason: idleErrReason,
                nextAttemptAt: idleRetryIso,
                messagePreview: entryText.substring(0, 160),
                details: {
                  error: idleErrReason,
                  retryDelayHours: idleRetryDelay,
                  rescheduled_to: idleRetryIso,
                },
              })

              console.warn(
                '[BIA_PERSISTENCE] Entrada da régua (' +
                  entryStep +
                  ') falhou para ' +
                  iCustId +
                  '. Degrau NÃO avançou. Reagendado para janela 8h-18h: ' +
                  idleRetryIso,
              )
            }
          }
        } finally {
          releaseLock(iCustId)
        }
      }
    } catch (idleErr) {
      console.warn('[BIA_PERSISTENCE] Erro no bloco de clientes em silêncio: ' + idleErr.message)
    }

    console.log(
      '[BIA_PERSISTENCE] Execução concluída. Total de retomadas disparadas: ' + executedCount,
    )

    // ===========================================================================
    // 12-A (E): APÓS EXECUTAR — só agora sorteia o intervalo (15-50) e grava
    // next_batch_at. O valor gravado vira a GUARDA de entrada do próximo tick e
    // só é sobrescrito quando a remessa correspondente for executada.
    // ===========================================================================
    try {
      __12AintervaloMin = Math.floor(Math.random() * 36) + 15 // 15-50
      var __12AbrNext = new Date(Date.now() + __12AintervaloMin * 60000 - 3 * 3600000)
      var __12AbrNextDay = __12AbrNext.getUTCDay()
      var __12AbrNextHour = __12AbrNext.getUTCHours()
      if (
        __12AbrNextDay === 0 ||
        __12AbrNextHour < __campaignWindowCfg().startHour ||
        __12AbrNextHour >= __campaignWindowCfg().endHour
      ) {
        __12AbrNext.setUTCDate(__12AbrNext.getUTCDate() + 1)
        if (__12AbrNext.getUTCDay() === 0) {
          __12AbrNext.setUTCDate(__12AbrNext.getUTCDate() + 1)
        }
        __12AbrNext.setUTCHours(__campaignWindowCfg().startHour, 30, 0, 0)
      }
      __12AnextIso = new Date(__12AbrNext.getTime() + 3 * 3600000).toISOString()

      __12AwriteState({
        next_batch_at: __12AnextIso,
        ultimo_tamanho: __12Atamanho,
        ultimo_segundo: __12AsegReal,
        ultimo_minuto_br: new Date(Date.now() - 3 * 3600000).toISOString().substring(0, 16),
      })

      // Payloads canônicos consumidos por scripts/guarda_envio.py — nomes EXATOS.
      if (executedCount > 0) {
        __12Aauditoria('regua_anti_spam', {
          tipo: 'remessa_executada',
          segundo_real: __12AsegReal,
          tamanho: __12Atamanho,
          intervalo_sorteado_min: __12AintervaloMin,
          next_batch_at_anterior: __12Astate.next_batch_at || '',
          next_batch_at_novo: __12AnextIso,
          contatos_enviados: executedCount,
          contatos_falhos: __12Afalhos,
          enviados_hoje: sentToday,
          teto: DAILY_SEND_CAP,
          message:
            'remessa_executada: enviados=' +
            executedCount +
            '/' +
            __12Atamanho +
            ' intervalo=' +
            __12AintervaloMin +
            'min next_batch_at=' +
            __12AnextIso,
        })
      } else {
        __12Aauditoria('regua_anti_spam', {
          tipo: 'remessa_vazia',
          motivo: 'sem_cliente_elegivel',
          next_batch_at_novo: __12AnextIso,
          message: 'remessa_vazia: sem cliente elegível; próximo agendamento ' + __12AnextIso,
        })
      }
      console.log(
        '[BIA_PERSISTENCE] [12A] Remessa concluída: enviados=' +
          executedCount +
          ' falhos=' +
          __12Afalhos +
          ' próximo agendamento=' +
          __12AnextIso,
      )
    } catch (fimErr) {
      console.warn(
        '[BIA_PERSISTENCE] [12A] Falha ao gravar auditoria de remessa: ' + fimErr.message,
      )
    }
  } catch (__reguaFatal) {
    // GUARDA GLOBAL 12-A (dono, 09/12): qualquer exceção do handler da régua
    // grava system_logs type='regua_erro' com mensagem e stack. Sem isto, o job
    // morria em silêncio e ninguém sabia por quê.
    var __fatalMsg = String(
      (__reguaFatal && __reguaFatal.message) || __reguaFatal || 'erro desconhecido',
    )
    var __fatalStack = String((__reguaFatal && __reguaFatal.stack) || '')
    console.error('[BIA_PERSISTENCE] [12A] regua_erro: ' + __fatalMsg + ' | stack: ' + __fatalStack)
    try {
      var __fatalCol2 = app.findCollectionByNameOrId('system_logs')
      var __fatalGate2 = new Record(__fatalCol2)
      __fatalGate2.set('type', 'regua_gate')
      __fatalGate2.set('message', '[12A] gate: excecao_fatal (handler abortado no meio da remessa)')
      __fatalGate2.set('payload', JSON.stringify({ tipo: 'regua_gate', motivo: 'excecao_fatal' }))
      app.saveNoValidate(__fatalGate2)
    } catch (_) {}
    try {
      var __errCol = $app.findCollectionByNameOrId('system_logs')
      var __errRec = new Record(__errCol)
      __errRec.set('type', 'regua_erro')
      __errRec.set('message', 'EXCEÇÃO no handler da régua: ' + __fatalMsg)
      __errRec.set('payload', JSON.stringify({ message: __fatalMsg, stack: __fatalStack }))
      $app.saveNoValidate(__errRec)
    } catch (_) {}
  }
}

// TRANSPORTE DO HANDLER (dono, 10/12): o globalThis do JSVM NÃO é compartilhado
// entre arquivos de hook (a ponte gravava 'nao_carregado' todo minuto). O
// transporte agora é require CommonJS — o job VIVO process_remarketing_batches_cron
// (meta_whatsapp_campaign_send.js) faz require(`${__hooks}/cron_bia_persistence.js`)
// e chama __regua12AHandler() a cada minuto. module.exports é avaliado 1x e
// cacheado pelo JSVM (registro compartilhado) — nenhuma mutação após a carga.
// O globalThis é mantido como fallback (mesmo rito já provado em
// regua_automation_control.js), sem custo de comportamento.
if (typeof module !== 'undefined' && module.exports !== undefined) {
  module.exports = { __regua12AHandler: __regua12AHandler }
}
if (typeof globalThis !== 'undefined') {
  globalThis.__regua12AHandler = __regua12AHandler
}

// cronAdd PRESERVADO como está (dono, tarefa 10/12): se um dia a instância
// reiniciar e o escalonador voltar a registrar este job, a guarda next_batch_at
// lida do banco na entrada impede execução dupla contra a chamada do job vivo —
// quem correr primeiro consome a janela (grava next_batch_at provisório ANTES
// de qualquer envio) e o segundo sai pelo gate 'aguardando_next_batch'.
cronAdd('regua_12a_tick', '* * * * *', __regua12AHandler)
