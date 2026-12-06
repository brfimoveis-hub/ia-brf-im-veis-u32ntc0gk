// AUDITORIA 24h — quem escreveu, quem foi respondido, quem ficou sem resposta.
// GET /backend/v1/bia/auditoria24?k=brf-analista-2026&horas=24&detalhes=tipo1,tipo2
// Read-only. Existe porque o painel so da totais e o logs_24h estoura timeout.
routerAdd('GET', '/backend/v1/bia/auditoria24', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var horas = parseInt(e.request.url.query().get('horas') || '24', 10)
  if (isNaN(horas) || horas < 1) horas = 24
  if (horas > 168) horas = 168
  var tiposPedidos = String(e.request.url.query().get('detalhes') || '')
    .split(',')
    .filter(function (x) {
      return x.length > 2
    })
  var comDialogo = String(e.request.url.query().get('dialogos') || '1') === '1'

  var agoraMs = new Date().getTime()
  var inicioMs = agoraMs - horas * 3600 * 1000
  var inicio = new Date(inicioMs).toISOString().replace('T', ' ').substring(0, 19)

  var out = {
    ok: true,
    janela: { horas: horas, inicio: inicio, agora: new Date(agoraMs).toISOString() },
    resumo: {},
    sem_resposta: [],
    atendidas: [],
    dialogos: [],
    logs: {},
    detalhes: {},
    estagios: {},
    erros: [],
  }

  // ---------- 1) conversas da janela ----------
  var convs = []
  try {
    convs = $app.findRecordsByFilter('conversations', 'created >= {:d}', 'created', 3000, 0, {
      d: inicio,
    })
  } catch (ex1) {
    out.erros.push('conversations: ' + String(ex1).substring(0, 150))
  }

  var porCli = {}
  var ordem = []
  for (var i = 0; i < convs.length; i++) {
    var c = convs[i]
    var cid = String(c.getString('customer_id') || '')
    if (!cid) continue
    var snd = String(c.getString('sender') || '')
    var q = String(c.getString('created') || '')
    if (!porCli[cid]) {
      porCli[cid] = {
        id: cid,
        cli: 0,
        bia: 0,
        agente: 0,
        primeira: q,
        ultima: q,
        ultimo_sender: '',
        msgs: [],
      }
      ordem.push(cid)
    }
    var r = porCli[cid]
    if (snd === 'customer') r.cli++
    else if (snd === 'ai') r.bia++
    else if (snd === 'agent') r.agente++
    if (q < r.primeira) r.primeira = q
    if (q > r.ultima) {
      r.ultima = q
      r.ultimo_sender = snd
    }
    if (r.msgs.length < 20)
      r.msgs.push({ s: snd, q: q, t: String(c.getString('content') || '').substring(0, 400) })
  }

  var respondidas = 0
  var semResp = 0
  for (var j = 0; j < ordem.length; j++) {
    var cid2 = ordem[j]
    var rr = porCli[cid2]
    var nome = '',
      est = '',
      nf = ''
    try {
      var cl = $app.findRecordById('customers', cid2)
      nome = cl.getString('name') || ''
      est = cl.getString('status') || ''
      nf = cl.getString('next_follow_up_at') || ''
    } catch (_) {}
    rr.nome = nome
    rr.estagio = est
    var esperouMs = 0
    try {
      esperouMs = agoraMs - new Date(rr.ultima.replace(' ', 'T')).getTime()
    } catch (_) {
      esperouMs = 0
    }
    rr.ha_min = Math.round(esperouMs / 60000)
    var item = {
      cliente: nome || cid2,
      id: cid2,
      estagio: est,
      cli: rr.cli,
      bia: rr.bia,
      ultima: rr.ultima,
      ultimo_sender: rr.ultimo_sender,
      ha_min: rr.ha_min,
      next_follow_up_at: nf,
    }
    if (rr.cli > 0 && rr.bia + rr.agente === 0) {
      semResp++
      out.sem_resposta.push(item)
    } else if (rr.cli > 0) {
      respondidas++
      if (out.atendidas.length < 30) out.atendidas.push(item)
    } else if (rr.bia + rr.agente > 0) {
      if (out.atendidas.length < 30) out.atendidas.push(item)
    }
    if (comDialogo && rr.cli > 0 && out.dialogos.length < 25) {
      var dlg = rr.msgs.slice().sort(function (a, b) {
        return a.q.localeCompare(b.q)
      })
      var lin = []
      for (var z2 = 0; z2 < dlg.length; z2++) {
        lin.push((dlg[z2].s === 'ai' ? 'BIA: ' : 'CLI: ') + dlg[z2].t)
      }
      out.dialogos.push({
        cliente: nome || cid2,
        id: cid2,
        estagio: est,
        cli: rr.cli,
        bia: rr.bia,
        ultima: rr.ultima,
        linhas: lin,
      })
    }
  }

  out.sem_resposta.sort(function (a, b) {
    return b.ha_min - a.ha_min
  })

  var nEscreveram = 0
  var nPendentes = 0
  var nCliMsgs = 0
  var nBiaMsgs = 0
  for (var k = 0; k < ordem.length; k++) {
    var o = porCli[ordem[k]]
    if (o.cli > 0) nEscreveram++
    if (o.ultimo_sender === 'customer') nPendentes++
    nCliMsgs += o.cli
    nBiaMsgs += o.bia
  }

  out.resumo = {
    clientes_com_conversa: ordem.length,
    clientes_escreveram: nEscreveram,
    clientes_respondidos: respondidas,
    clientes_sem_resposta: semResp,
    pendentes_ultimo_cliente: nPendentes,
    mensagens_total: convs.length,
    mensagens_cliente: nCliMsgs,
    mensagens_bia: nBiaMsgs,
  }

  // ---------- 2) logs da janela por tipo ----------
  try {
    var lg = $app.findRecordsByFilter('system_logs', 'created >= {:d}', '-created', 3000, 0, {
      d: inicio,
    })
    var tipos = {}
    for (var m = 0; m < lg.length; m++) {
      var t = String(lg[m].getString('type') || '(vazio)')
      tipos[t] = (tipos[t] || 0) + 1
    }
    out.logs = tipos
    out.logs_total = lg.length
  } catch (ex2) {
    out.erros.push('system_logs: ' + String(ex2).substring(0, 150))
  }

  // ---------- 2.b) detalhe dos tipos pedidos ----------
  for (var tp = 0; tp < tiposPedidos.length && tp < 8; tp++) {
    var alvo = tiposPedidos[tp]
    var achados = []
    try {
      var rr2 = $app.findRecordsByFilter(
        'system_logs',
        'type = {:t} && created >= {:d}',
        '-created',
        12,
        0,
        { t: alvo, d: inicio },
      )
      for (var x = 0; x < rr2.length; x++) {
        achados.push({
          quando: String(rr2[x].getString('created') || '').substring(0, 19),
          msg: String(rr2[x].getString('message') || '').substring(0, 200),
          det: String(rr2[x].getString('details') || '').substring(0, 400),
        })
      }
    } catch (ex4) {
      achados.push({ erro: String(ex4).substring(0, 120) })
    }
    out.detalhes[alvo] = achados
  }

  // ---------- 3) estagios de TODOS os clientes ----------
  try {
    var cs = $app.findRecordsByFilter('customers', '', '-created', 2000, 0)
    var est2 = {}
    for (var n2 = 0; n2 < cs.length; n2++) {
      var s2 = String(cs[n2].getString('status') || '(vazio)')
      est2[s2] = (est2[s2] || 0) + 1
    }
    out.estagios = est2
    out.clientes_total = cs.length
  } catch (ex3) {
    out.erros.push('customers: ' + String(ex3).substring(0, 150))
  }

  return e.json(200, out)
})
