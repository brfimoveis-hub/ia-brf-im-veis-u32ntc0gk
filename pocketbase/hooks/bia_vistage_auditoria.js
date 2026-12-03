// MEDIÇÃO — quem manifestou interesse e quem nunca respondeu
// GET /backend/v1/bia/vistage/auditoria
// Read-only. Não altera nada. Escrito sem funções aninhadas (JSVM por callback).
routerAdd('GET', '/backend/v1/bia/vistage/auditoria', (e) => {
  var out = { ok: true, agora: new Date().toISOString() }

  // ---- 1. Quantos clientes têm alguma resposta? ----
  try {
    var todos = $app.findRecordsByFilter('customers', '', '-created', 3000, 0)
    out.total_clientes = todos.length

    var comResposta = 0
    var semResposta = 0
    var semTelefone = 0
    var bloqueados = 0
    var comAgendamento = 0
    var comStepAvancado = {}
    var porOrigem = {}

    for (var i = 0; i < todos.length; i++) {
      var cu = todos[i]
      var tel = String(cu.getString('phone') || '').replace(/\D/g, '')
      if (tel.length < 10) semTelefone++
      if (cu.getBool('is_blocked')) bloqueados++

      var step = String(cu.getString('follow_up_step') || '(vazio)')
      comStepAvancado[step] = (comStepAvancado[step] || 0) + 1

      var src = String(cu.getString('source') || '(vazio)')
      porOrigem[src] = (porOrigem[src] || 0) + 1

      var nf = String(cu.getString('next_follow_up_at') || '').trim()
      if (nf) comAgendamento++

      // Já respondeu alguma vez?
      var respondeu = false
      try {
        var convs = $app.findRecordsByFilter(
          'conversations',
          "customer_id = {:c} && sender = 'customer'",
          '-created',
          1,
          0,
          { c: cu.id },
        )
        if (convs && convs.length > 0) respondeu = true
      } catch (_) {}

      if (respondeu) comResposta++
      else semResposta++
    }

    out.clientes = {
      total: todos.length,
      responderam_alguma_vez: comResposta,
      nunca_responderam: semResposta,
      sem_telefone_valido: semTelefone,
      bloqueados: bloqueados,
      com_data_agendada: comAgendamento,
    }
    out.por_step = comStepAvancado
    out.por_origem = porOrigem
  } catch (err1) {
    out.erro_clientes = String(err1).substring(0, 200)
  }

  // ---- 2. Tentativas da régua: quantas, por status ----
  try {
    var atts = $app.findRecordsByFilter('cadence_attempts', '', '-created', 5000, 0)
    var porStatus = {}
    var porStep = {}
    for (var j = 0; j < atts.length; j++) {
      var st = String(atts[j].getString('status') || '?')
      porStatus[st] = (porStatus[st] || 0) + 1
      var sp = String(atts[j].getString('step') || '?')
      porStep[sp] = (porStep[sp] || 0) + 1
    }
    out.regua = { total_tentativas: atts.length, por_status: porStatus, por_step: porStep }
  } catch (err2) {
    out.erro_regua = String(err2).substring(0, 200)
  }

  // ---- 3. Controles atuais ----
  try {
    var ctrls = $app.findRecordsByFilter('app_controls', '', '', 100, 0)
    var mapa = {}
    for (var k = 0; k < ctrls.length; k++) {
      mapa[String(ctrls[k].getString('key'))] = ctrls[k].getBool('is_active')
    }
    out.controles = mapa
  } catch (err3) {
    out.erro_controles = String(err3).substring(0, 200)
  }

  return e.json(200, out)
})
