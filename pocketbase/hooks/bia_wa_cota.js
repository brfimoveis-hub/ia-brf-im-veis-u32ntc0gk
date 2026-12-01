// MEDIDOR DA COTA DIÁRIA — quanto do limite de 250 já está sendo usado
// GET /backend/v1/bia/wa/cota?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/wa/cota', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  // ---------- 1) envios de TEMPLATE por dia (últimos 10 dias) ----------
  // Template enviado = conversa NOVA de marketing = consome o tier.
  var porDia = {}
  var porTemplate = {}
  try {
    var logs = $app.findRecordsByFilter('system_logs', '', '-created', 2000, 0)
    for (var i = 0; i < logs.length; i++) {
      var t = String(logs[i].getString('type') || '')
      if (t.indexOf('template') === -1 && t.indexOf('campaign') === -1 && t !== 'whatsapp_ai_send')
        continue
      var c = String(logs[i].getString('created') || '')
      var dia = c.substring(0, 10)
      var det = String(logs[i].getString('details') || '')
      var ehTemplate = t.indexOf('template') !== -1 || det.indexOf('template') !== -1
      if (!ehTemplate) continue
      porDia[dia] = (porDia[dia] || 0) + 1
      var m = det.match(/template[^a-z0-9_]*([a-z0-9_]{4,40})/i)
      var nome = m ? m[1] : '(sem nome)'
      porTemplate[nome] = (porTemplate[nome] || 0) + 1
    }
    out.templates_por_dia = porDia
    out.templates_por_nome = porTemplate
  } catch (ex1) {
    out.erro_logs = String(ex1).substring(0, 160)
  }

  // ---------- 2) campanhas de remarketing do CRM ----------
  try {
    var cs = $app.findRecordsByFilter('remarketing_campaigns', '', '-created', 30, 0)
    out.campanhas = []
    for (var j = 0; j < cs.length; j++) {
      out.campanhas.push({
        nome: cs[j].getString('name'),
        status: cs[j].getString('status'),
        criada: String(cs[j].getString('created') || '').substring(0, 16),
        enviados: cs[j].getInt('sent_count'),
        destinatarios: cs[j].getInt('total_recipients'),
      })
    }
  } catch (ex2) {
    out.erro_campanhas = String(ex2).substring(0, 160)
  }

  // ---------- 3) a régua está ligada? quantos vencidos? ----------
  try {
    var ativo = $app.findRecordsByFilter(
      'app_controls',
      "key = 'regua_automations_active'",
      '',
      1,
      0,
    )
    out.regua_ligada = ativo.length ? ativo[0].getBool('is_active') : 'nao encontrado'
  } catch (_) {
    out.regua_ligada = 'erro'
  }
  try {
    var todos = $app.findRecordsByFilter('customers', '', '-created', 1000, 0)
    var agora = new Date().getTime()
    var venc = 0
    for (var k = 0; k < todos.length; k++) {
      var nf = String(todos[k].getString('next_follow_up_at') || '')
      if (!nf) continue
      var tt = 0
      try {
        tt = new Date(nf.replace(' ', 'T')).getTime()
      } catch (_) {
        continue
      }
      if (tt && tt < agora) venc++
    }
    out.clientes = todos.length
    out.vencidos = venc
  } catch (_) {}

  // ---------- 4) conversas ABERTAS nas últimas 24h (janela de serviço = grátis) ----------
  try {
    var d24 = new Date(new Date().getTime() - 24 * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19)
    var conv = $app.findRecordsByFilter(
      'conversations',
      "created >= '" + d24 + "'",
      '-created',
      500,
      0,
    )
    var dentro = {}
    var fora = {}
    for (var q = 0; q < conv.length; q++) {
      var cid = conv[q].getString('customer_id')
      var snd = conv[q].getString('sender')
      if (!cid) continue
      if (snd === 'customer') dentro[cid] = true
      if (snd === 'ai' || snd === 'agent') fora[cid] = true
    }
    out.janela_24h = {
      clientes_que_escreveram: Object.keys(dentro).length,
      clientes_que_receberam: Object.keys(fora).length,
    }
  } catch (ex4) {
    out.erro_conv = String(ex4).substring(0, 160)
  }

  // ---------- 4.b) envios x falhas de hoje, por tipo de mensagem ----------
  try {
    var hoje = new Date().toISOString().substring(0, 10) + ' 00:00:00'
    var lg = $app.findRecordsByFilter(
      'system_logs',
      "created >= '" + hoje + "'",
      '-created',
      1000,
      0,
    )
    var tipos = {}
    for (var z = 0; z < lg.length; z++) {
      var tz = String(lg[z].getString('type') || '(vazio)')
      tipos[tz] = (tipos[tz] || 0) + 1
    }
    out.hoje_por_tipo = tipos
  } catch (ex6) {
    out.erro_hoje = String(ex6).substring(0, 160)
  }

  // ---------- 4.c) quantos clientes a régua REALMENTE tocou hoje ----------
  try {
    var hoje2 = new Date().toISOString().substring(0, 10)
    var step = $app.findRecordsByFilter(
      'system_logs',
      "type = 'cadence_step_advance' && created >= '" + hoje2 + " 00:00:00'",
      '-created',
      500,
      0,
    )
    out.regua_hoje = step.length
  } catch (_) {
    out.regua_hoje = 'erro'
  }

  // ---------- 5) analytics de conversa da Meta (se a conta expõe) ----------
  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (user) {
    var tok = (user.getString('meta_whatsapp_access_token') || '').trim()
    var pid = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
    var sec = ''
    try {
      sec = (user.getString('meta_app_secret') || '').trim()
    } catch (_) {}
    if (tok && pid && sec) {
      try {
        var proof = '&appsecret_proof=' + $security.hs256(String(tok), sec)
        var r = $http.send({
          url:
            'https://graph.facebook.com/v21.0/' +
            pid +
            '/conversation_analytics?start=' +
            Math.floor((new Date().getTime() - 7 * 86400000) / 1000) +
            '&end=' +
            Math.floor(new Date().getTime() / 1000) +
            '&granularity=DAILY&metric_types=["CONVERSATION","COST"]' +
            proof,
          method: 'GET',
          headers: { Authorization: 'Bearer ' + tok },
          timeout: 25,
        })
        out.analytics_http = r.statusCode
        if (r.json) out.analytics = JSON.stringify(r.json).substring(0, 1200)
        else out.analytics_raw = String(r.raw).substring(0, 400)
      } catch (ex5) {
        out.erro_analytics = String(ex5).substring(0, 160)
      }
    }
  }

  return e.json(200, out)
})
