// ============================================================
// AUDITORIA DA RÉGUA (temporário — remover depois do diagnóstico)
// GET /backend/v1/bia/regua_audit
// Read-only. Diz exatamente por que a régua não dispara:
// janela, trava, teto, e quantos clientes são elegíveis em cada bloco.
// ============================================================
routerAdd('GET', '/backend/v1/bia/regua_audit', (e) => {
  var out = {}
  var now = new Date()
  var br = new Date(now.getTime() - 3 * 3600 * 1000)

  // 1. Gate de horário (mesma lógica do cron)
  var dayOfWeek = br.getUTCDay()
  var hours = br.getUTCHours()
  var businessHours = dayOfWeek !== 0 && hours >= 8 && hours < 18
  out.agora = {
    utc: now.toISOString(),
    brasilia: br.toISOString().substring(0, 19),
    dia_semana: dayOfWeek,
    hora_br: hours,
    dentro_da_janela: businessHours,
    motivo_se_fora:
      dayOfWeek === 0
        ? 'domingo'
        : hours < 8
          ? 'antes das 8h'
          : hours >= 18
            ? 'depois das 18h'
            : 'ok',
  }

  // 2. Trava global
  out.trava_global = 'nao_encontrada'
  try {
    var ctrl = $app.findFirstRecordByFilter('app_controls', "key = 'regua_automations_active'")
    if (ctrl) out.trava_global = ctrl.getBool('is_active') ? 'LIGADA' : 'DESLIGADA'
  } catch (err) {
    out.trava_global = 'erro: ' + String(err).substring(0, 120)
  }

  // 3. Teto diário — SEMPRE de app_controls.regua_daily_cap.metadata.cap
  // (correção 09/12, dono: exibia 120 fixo e lia is_active como número; o cap
  // real (hoje 250) está em metadata.cap e é lido como no cron da régua).
  out.teto = {
    configurado: 0,
    origem: 'app_controls.regua_daily_cap.metadata.cap',
    enviados_hoje: 0,
  }
  try {
    var capCfg = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    if (capCfg) {
      var capMeta = capCfg.get('metadata')
      var capObj = null
      if (capMeta && typeof capMeta === 'object' && !Array.isArray(capMeta)) capObj = capMeta
      else {
        try {
          capObj = JSON.parse(capCfg.getString('metadata') || '')
        } catch (_) {}
      }
      var capNum = parseInt(String(capObj && capObj.cap), 10)
      if (!isNaN(capNum) && capNum > 0) out.teto.configurado = capNum
    }
  } catch (_) {}
  try {
    var brDay = new Date(now.getTime() - 3 * 3600 * 1000).toISOString().substring(0, 10)
    var hoje = $app.findRecordsByFilter('cadence_attempts', "status = 'sent'", '-created', 2000, 0)
    var cnt = 0
    for (var i = 0; i < hoje.length; i++) {
      var c = String(hoje[i].getString('created') || '')
      if (c.substring(0, 10) === brDay) cnt++
    }
    out.teto.enviados_hoje = cnt
    out.teto.dia_br = brDay
  } catch (err) {
    out.teto.erro = String(err).substring(0, 120)
  }
  out.teto.atingido = out.teto.enviados_hoje >= out.teto.configurado

  // 4. Clientes: quantos existem e em que estado
  out.clientes = {}
  try {
    var todos = $app.findRecordsByFilter('customers', '', '-created', 2000, 0)
    out.clientes.total_lido = todos.length
    var ps = {}
    var tagsCount = {}
    var comAgendamento = 0
    var agendamentoVencido = 0
    var elegiveisNovos = 0
    var amostra = []

    for (var j = 0; j < todos.length; j++) {
      var cu = todos[j]
      var p = cu.getString('persistence_status') || '(vazio)'
      ps[p] = (ps[p] || 0) + 1
      var tg = cu.get('tags')
      var tgStr = Array.isArray(tg) ? tg.join(',') : String(tg || '')
      if (tgStr.indexOf('ai_paused') !== -1)
        tagsCount['ai_paused'] = (tagsCount['ai_paused'] || 0) + 1
      if (cu.getBool('is_blocked')) tagsCount['is_blocked'] = (tagsCount['is_blocked'] || 0) + 1

      var nf = String(cu.getString('next_follow_up_at') || '').trim()
      var step = String(cu.getString('follow_up_step') || '').trim()

      if (nf) {
        comAgendamento++
        var ms = new Date(nf).getTime()
        if (!isNaN(ms) && ms <= now.getTime()) agendamentoVencido++
      }

      // Bloco "novos" (query do cron 11.3)
      var passouGuarda =
        tgStr.indexOf('telefone_invalido') === -1 &&
        tgStr.indexOf('erro_numero_whatsapp') === -1 &&
        tgStr.indexOf('lead_campanha') === -1 &&
        tgStr.indexOf('landing_vistage') === -1 &&
        tgStr.indexOf('campanha_vistage') === -1 &&
        String(cu.getString('source') || '') !== 'landing_vistage' &&
        String(cu.getString('source') || '') !== 'campanha_vistage' &&
        (p === 'ativo' || p === '' || p === '(vazio)') &&
        !cu.getBool('is_blocked') &&
        !nf &&
        !step
      if (passouGuarda) elegiveisNovos++

      if (amostra.length < 12) {
        amostra.push({
          id: cu.id,
          nome: String(cu.getString('name') || '').substring(0, 30),
          persistence_status: p,
          follow_up_step: step,
          next_follow_up_at: nf,
          tags: tgStr.substring(0, 80),
          is_blocked: cu.getBool('is_blocked'),
          source: String(cu.getString('source') || '').substring(0, 30),
          elegivel_novos: passouGuarda,
        })
      }
    }

    out.clientes.por_persistence_status = ps
    out.clientes.tags_relevantes = tagsCount
    out.clientes.com_agendamento = comAgendamento
    out.clientes.agendamento_vencido = agendamentoVencido
    out.clientes.elegiveis_bloco_novos = elegiveisNovos
    out.clientes.amostra = amostra
  } catch (err) {
    out.clientes.erro = String(err).substring(0, 200)
  }

  // 5. Últimos disparos reais
  out.ultimos_disparos = []
  try {
    var recentes = $app.findRecordsByFilter('cadence_attempts', '', '-created', 5, 0)
    for (var k = 0; k < recentes.length; k++) {
      out.ultimos_disparos.push({
        quando: recentes[k].getString('created'),
        status: recentes[k].getString('status'),
        customer: recentes[k].getString('customer_id'),
        detalhe: String(recentes[k].getString('details') || '').substring(0, 100),
      })
    }
  } catch (err) {
    out.ultimos_disparos_erro = String(err).substring(0, 120)
  }

  return e.json(200, out)
})
