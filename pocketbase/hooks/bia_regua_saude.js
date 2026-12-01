// ENDPOINT — saude real da regua: quem recebe, com que idade, quem responde
// GET /backend/v1/bia/regua/saude?k=brf-analista-2026
// Read-only. Mede antes de qualquer mudanca.
routerAdd('GET', '/backend/v1/bia/regua/saude', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = {
    agora: new Date().toISOString(),
    fila: {},
    idade_do_agendamento: {},
    respostas_por_step: {},
    quem_respondeu: [],
  }

  var cs = []
  try {
    cs = $app.findRecordsByFilter('customers', '', '-updated', 800, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 150) })
  }

  var agoraMs = Date.now()
  var vencidos = 0,
    futuros = 0,
    sem = 0
  var idadeBuckets = { '0-3d': 0, '4-7d': 0, '8-15d': 0, '16-30d': 0, '>30d': 0 }
  var porTeto = {}

  for (var i = 0; i < cs.length; i++) {
    var c = cs[i]
    var nf = String(c.getString('next_follow_up_at') || '')
    if (!nf) {
      sem++
      continue
    }
    var ms = new Date(nf.replace(' ', 'T')).getTime()
    if (isNaN(ms)) {
      sem++
      continue
    }
    if (ms <= agoraMs) {
      vencidos++
      var dias = Math.floor((agoraMs - ms) / 86400000)
      if (dias <= 3) idadeBuckets['0-3d']++
      else if (dias <= 7) idadeBuckets['4-7d']++
      else if (dias <= 15) idadeBuckets['8-15d']++
      else if (dias <= 30) idadeBuckets['16-30d']++
      else idadeBuckets['>30d']++
    } else {
      futuros++
    }
  }

  out.fila = {
    clientes_analisados: cs.length,
    agendamentos_vencidos: vencidos,
    agendamentos_futuros: futuros,
    sem_agendamento: sem,
  }
  out.idade_do_agendamento = idadeBuckets

  // respostas por step: para cada envio, o cliente respondeu em 72h?
  try {
    var logs = $app.findRecordsByFilter(
      'system_logs',
      "type = 'regua_retomada_send'",
      '-created',
      400,
      0,
    )
    var porStep = {
      d1: { envios: 0, respostas: 0 },
      d3: { envios: 0, respostas: 0 },
      d7: { envios: 0, respostas: 0 },
      d14: { envios: 0, respostas: 0 },
      outro: { envios: 0, respostas: 0 },
    }
    var jaContado = {}

    for (var j = 0; j < logs.length; j++) {
      var det = String(logs[j].getString('details') || '')
      var st = 'outro'
      if (det.indexOf('d1') !== -1) st = 'd1'
      else if (det.indexOf('d3') !== -1) st = 'd3'
      else if (det.indexOf('d7') !== -1) st = 'd7'
      else if (det.indexOf('d14') !== -1) st = 'd14'
      porStep[st].envios++

      // acha o cliente
      var cid = ''
      var pd =
        String(logs[j].getString('payload') || '') + String(logs[j].getString('details') || '')
      var mm = pd.match(/"(?:customer_id|customer)"\s*:\s*"([a-z0-9]+)"/)
      if (mm) cid = mm[1]
      if (!cid) continue

      var chave = cid + '|' + st
      if (jaContado[chave]) continue
      jaContado[chave] = 1

      var enviadoMs = new Date(String(logs[j].getString('created')).replace(' ', 'T')).getTime()
      if (isNaN(enviadoMs)) continue

      try {
        var resp = $app.findRecordsByFilter(
          'conversations',
          "customer_id = {:c} && sender = 'customer'",
          '-created',
          5,
          0,
          { c: cid },
        )
        for (var k = 0; k < resp.length; k++) {
          var rMs = new Date(String(resp[k].getString('created')).replace(' ', 'T')).getTime()
          if (!isNaN(rMs) && rMs > enviadoMs && rMs - enviadoMs <= 72 * 3600 * 1000) {
            porStep[st].respostas++
            break
          }
        }
      } catch (_) {}
    }
    out.respostas_por_step = porStep
  } catch (ex2) {
    out.erro_logs = String(ex2).substring(0, 150)
  }

  // achar quem REALMENTE respondeu e ver o que a Bia fez
  try {
    var inb = $app.findRecordsByFilter('conversations', "sender = 'customer'", '-created', 60, 0)
    var vistos = {}
    for (var x = 0; x < inb.length; x++) {
      var cid2 = inb[x].getString('customer_id')
      if (!cid2 || vistos[cid2]) continue
      vistos[cid2] = 1
      var nome = '',
        est = ''
      try {
        var cl = $app.findRecordById('customers', cid2)
        nome = cl.getString('name')
        est = cl.getString('status')
      } catch (_) {}
      var dialogo = []
      try {
        var ms = $app.findRecordsByFilter(
          'conversations',
          'customer_id = {:c}',
          '-created',
          14,
          0,
          { c: cid2 },
        )
        for (var y = ms.length - 1; y >= 0; y--) {
          dialogo.push(
            (ms[y].getString('sender') === 'ai' ? 'BIA: ' : 'CLI: ') +
              String(ms[y].getString('content') || '').substring(0, 200),
          )
        }
      } catch (_) {}
      if (out.quem_respondeu.length < 6) {
        out.quem_respondeu.push({ cliente: nome, estagio: est, dialogo: dialogo })
      }
    }
  } catch (ex3) {
    out.erro_dialogos = String(ex3).substring(0, 150)
  }

  return e.json(200, out)
})
