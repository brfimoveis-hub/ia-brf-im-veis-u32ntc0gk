// ============================================================
// BIA QUEUE PROCESSOR (v0.0.1545) — 28/11/2026
//
// BUG CORRIGIDO: o webhook do WhatsApp, quando uma mensagem chega fora
// da janela de atendimento, gravava a mensagem com
// `conversations.next_follow_up_at` preenchido e um comentário dizendo
// "o motor da Bia consulta conversations.next_follow_up_at para decidir
// o disparo". Mas NENHUM hook lia esse campo: a mensagem nunca era
// respondida. Era o caso dos áudios das 00:12/00:13 (Bia "muda").
//
// Este cron fecha o buraco: a cada 5 minutos procura mensagens de
// cliente com agendamento vencido e reativa o atendimento, regravando a
// mensagem como sender='customer' (o mesmo mecanismo do /bia_reprocess).
// O motor ai_auto_reply responde normalmente.
// Handler autocontido (o Skip não compartilha escopo entre handlers).
// ============================================================
cronAdd('bia_queue_processor', '*/5 * * * *', () => {
  try {
    // REGRA DO MAURO (auditoria 08/12/2026): esta fila é 100% conversacional —
    // reprocessa mensagens de CLIENTE que ficaram presas e reativa o motor da
    // Bia. A porta da Bia é 24h/7 dias: NENHUMA restrição de horário aqui.
    // A janela comercial 8h-18h pertence SOMENTE à porta da régua/campanha
    // (cron_bia_persistence, ebook_resend, convite_vistage) — as duas janelas
    // nunca se misturam.
    // REGISTRO ÚNICO DE REGRAS (bia_rules_registry.js): o interruptor 24h é
    // lido da chave bia_window_24h em app_controls. Fallback: ligado (24h) —
    // se a chave sumir, o comportamento atual se mantém.
    var __bia24h = true
    try {
      var __ctrl24h = $app.findFirstRecordByFilter('app_controls', "key = 'bia_window_24h'")
      if (__ctrl24h) {
        __bia24h = !!__ctrl24h.getBool('is_active')
        console.log(
          '[BIA_QUEUE] bia_window_24h=' + __bia24h + ' (registro único de regras)',
        )
      }
    } catch (_) {}
    if (!__bia24h) {
      console.log('[BIA_QUEUE] bia_window_24h=false no registro — fila conversacional pausada.')
      return
    }
    var now = new Date()
    var br = new Date(now.getTime() - 3 * 3600 * 1000)
    var brHour = br.getUTCHours()

    // 2. Trava global da régua: se o Mauro desligou, não processa
    try {
      var ctrl = $app.findFirstRecordByFilter('app_controls', "key = 'regua_automations_active'")
      if (ctrl && !ctrl.getBool('is_active')) {
        console.log('[BIA_QUEUE] Régua desligada pelo Mauro. Fila aguarda.')
        return
      }
    } catch (_) {}

    // 3. Mensagens cujo agendamento venceu
    var agoraIso = now.toISOString()
    var pendentes = []
    try {
      pendentes = $app.findRecordsByFilter(
        'conversations',
        "next_follow_up_at != '' && next_follow_up_at <= {:agora}",
        'next_follow_up_at',
        10,
        0,
        { agora: agoraIso },
      )
    } catch (qErr) {
      // (fallback abaixo compara datas em JS)
      // Fallback: compara em JS (filtro de data em string falha no PocketBase)
      try {
        var todos = $app.findRecordsByFilter('conversations', "next_follow_up_at != ''", '', 300, 0)
        for (var t = 0; t < todos.length; t++) {
          var quando = dadosData(todos[t].getString('next_follow_up_at'))
          if (quando && quando <= now.getTime()) pendentes.push(todos[t])
        }
      } catch (fbErr) {
        console.warn('[BIA_QUEUE] Falha ao consultar fila: ' + String(fbErr))
        return
      }
    }

    function dadosData(v) {
      if (!v) return 0
      var ms = new Date(v).getTime()
      return isNaN(ms) ? 0 : ms
    }

    if (!pendentes || pendentes.length === 0) return

    var processados = 0
    for (var i = 0; i < pendentes.length; i++) {
      if (processados >= 8) break
      var msg = pendentes[i]

      try {
        // Limpa o agendamento sempre — evita reprocessar em loop
        msg.set('next_follow_up_at', '')
        $app.saveNoValidate(msg)
      } catch (clearErr) {
        continue
      }

      var customerId = msg.getString('customer_id') || ''
      var content = msg.getString('content') || ''
      var sender = msg.getString('sender') || ''
      if (!customerId || !content) continue

      // Só mensagens do cliente, e nunca marcadores internos
      if (sender !== 'customer' && sender !== 'lead' && sender !== 'user') continue
      if (
        content.indexOf('[Áudio Recebido') !== -1 ||
        content.indexOf('[sistema') !== -1 ||
        content.indexOf('não foi possível transcrever') !== -1
      ) {
        console.log('[BIA_QUEUE] Pulada: conteúdo interno/sem valor.')
        continue
      }

      // Cliente pausado/bloqueado: respeita e não responde
      var customer = null
      try {
        customer = $app.findRecordById('customers', customerId)
      } catch (_) {
        continue
      }
      var tags = customer.get('tags')
      var tagsStr = Array.isArray(tags) ? tags.join(',') : String(tags || '')
      if (customer.getBool('is_blocked') || tagsStr.indexOf('ai_paused') !== -1) {
        console.log('[BIA_QUEUE] Pulada: cliente pausado/bloqueado ' + customerId)
        continue
      }

      // Já existe resposta da Bia DEPOIS desta mensagem? Então não repete.
      var jaRespondido = false
      try {
        var depois = $app.findRecordsByFilter(
          'conversations',
          "customer_id = {:cid} && sender = 'ai'",
          '-created',
          5,
          0,
          { cid: customerId },
        )
        var msgMs = dadosData(msg.getString('created'))
        for (var d = 0; d < depois.length; d++) {
          var aiMs = dadosData(depois[d].getString('created'))
          if (aiMs > msgMs) {
            jaRespondido = true
            break
          }
        }
      } catch (_) {}

      if (jaRespondido) {
        console.log('[BIA_QUEUE] Pulada: já respondida (' + customerId + ')')
        continue
      }

      // Reativa o atendimento regravando a mensagem (dispara o motor)
      try {
        var convCol = $app.findCollectionByNameOrId('conversations')
        var novo = new Record(convCol)
        novo.set('customer_id', customerId)
        novo.set('user_id', msg.getString('user_id') || '')
        novo.set('channel', msg.getString('channel') || 'whatsapp')
        novo.set('sender', 'customer')
        novo.set('content', content)
        $app.saveNoValidate(novo)
        processados++
        console.log('[BIA_QUEUE] Fila liberada: resposta reativada para ' + customerId)
      } catch (reErr) {
        console.warn('[BIA_QUEUE] Falha ao reativar ' + customerId + ': ' + String(reErr))
      }
    }

    if (processados > 0) {
      try {
        var logsCol = $app.findCollectionByNameOrId('system_logs')
        var log = new Record(logsCol)
        log.set('type', 'bia_queue_processed')
        log.set(
          'message',
          'Fila de mensagens da Bia reativada (24h): ' + processados + ' conversa(s)',
        )
        log.set('details', JSON.stringify({ processados: processados, hora_br: brHour }))
        $app.saveNoValidate(log)
      } catch (_) {}
    }
  } catch (outerErr) {
    console.warn('[BIA_QUEUE] Erro seguro: ' + String(outerErr))
  }
})
