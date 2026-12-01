// ============================================================================
// CAMPANHA SKY — ENVIO COM ANTI-SPAM
//
// Rotas:
//   GET  /backend/v1/sky/campanha/estado?k=...
//   GET  /backend/v1/sky/campanha/testar?k=...      (DRY RUN, não envia)
//   POST /backend/v1/sky/campanha/ativar?k=...&confirmar=SIM
//   POST /backend/v1/sky/campanha/pausar?k=...
//   POST /backend/v1/sky/campanha/enviar?k=...&confirmar=SIM&n=25
//
// ANTI-SPAM (checado em CADA contato):
//   1. wa_optout?            -> bloqueado
//   2. já no ledger?         -> duplicado
//   3. já é cliente ativo?   -> pula (a Bia cuida)
//   4. celular válido?       -> senão falha
//   5. teto diário?          -> para
//   6. template aprovado?    -> senão recusa
//
// NOTA TÉCNICA: o JSVM do PocketBase executa cada callback em VM separada, então
// NÃO se pode usar função nem constante no topo do arquivo. Tudo é inline.
// ============================================================================

routerAdd('GET', '/backend/v1/sky/campanha/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }
  var hoje = new Date().toISOString().substring(0, 10)

  try {
    var camps = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      5,
      0,
    )
    if (camps.length) {
      var c = camps[0]
      out.campanha = {
        id: c.id,
        nome: c.getString('name'),
        status: c.getString('status'),
        template: c.getString('template_name'),
        total: c.getInt('total_recipients'),
        enviados: c.getInt('sent_count'),
        falhas: c.getInt('failed_count'),
        teto_dia: c.getInt('daily_cap'),
      }
    } else {
      out.campanha = null
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 200)
  }

  try {
    out.enviados_hoje = $app.findRecordsByFilter(
      'wa_send_ledger',
      "dia = '" + hoje + "' && status = 'enviado'",
      '',
      2000,
      0,
    ).length
  } catch (_) {
    out.enviados_hoje = 'erro'
  }

  try {
    out.fila_queued = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      '',
      10000,
      0,
    ).length
  } catch (_) {}

  try {
    out.optout_total = $app.findRecordsByFilter('wa_optout', '', '', 10000, 0).length
  } catch (_) {}

  return e.json(200, out)
})

routerAdd('GET', '/backend/v1/sky/campanha/testar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var n = 20
  try {
    var qn = parseInt(String(e.request.url.query().get('n') || '20'), 10)
    if (qn > 0 && qn <= 100) n = qn
  } catch (_) {}
  var hoje = new Date().toISOString().substring(0, 10)

  var out = { ok: true, dry_run: true, enviaria: [], pularia: [] }

  // template
  var tplOk = false
  try {
    var ts = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = 'brf_sky_convite'",
      '-created',
      1,
      0,
    )
    if (ts.length) {
      out.template = {
        nome: ts[0].getString('name'),
        status: ts[0].getString('status'),
        categoria: ts[0].getString('category'),
        idioma: ts[0].getString('language'),
      }
      tplOk = String(ts[0].getString('status')).toUpperCase() === 'APPROVED'
    } else {
      out.template = null
    }
  } catch (_) {}
  out.template_aprovado = tplOk

  // conjuntos de bloqueio
  var opts = {}
  try {
    var os = $app.findRecordsByFilter('wa_optout', '', '', 20000, 0)
    for (var i = 0; i < os.length; i++) {
      var t1 = String(os[i].getString('phone') || '').replace(/[^0-9]/g, '')
      if (t1.length === 13 && t1.substring(0, 2) === '55') t1 = t1.substring(2)
      if (t1.length === 12 && t1.substring(0, 2) === '55') t1 = t1.substring(2)
      if (t1) opts[t1] = true
    }
  } catch (_) {}

  var jaEnv = {}
  try {
    var ls = $app.findRecordsByFilter('wa_send_ledger', "status = 'enviado'", '', 20000, 0)
    for (var j = 0; j < ls.length; j++) {
      var t2 = String(ls[j].getString('phone') || '').replace(/[^0-9]/g, '')
      if (t2) jaEnv[t2] = true
    }
  } catch (_) {}

  var ehCli = {}
  try {
    var cs = $app.findRecordsByFilter('customers', '', '', 5000, 0)
    for (var k = 0; k < cs.length; k++) {
      var t3 = String(cs[k].getString('phone') || '').replace(/[^0-9]/g, '')
      if (t3.length === 13 && t3.substring(0, 2) === '55') t3 = t3.substring(2)
      if (t3) ehCli[t3] = true
    }
  } catch (_) {}

  // fila
  var fila = []
  try {
    fila = $app.findRecordsByFilter('remarketing_recipients', "status = 'queued'", 'created', n, 0)
  } catch (ex2) {
    out.erro_fila = String(ex2).substring(0, 160)
  }

  for (var m = 0; m < fila.length; m++) {
    var r = fila[m]
    var tel = String(r.getString('phone') || '').replace(/[^0-9]/g, '')
    if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    if (tel.length === 12 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    var nome = r.getString('primeiro_nome') || r.getString('customer_name') || ''
    var item = { telefone: tel, nome: nome }
    var celularOk = (tel.length === 11 || tel.length === 10) && tel.charAt(2) === '9'

    if (!celularOk) {
      item.motivo = 'telefone nao e celular valido'
      out.pularia.push(item)
    } else if (opts[tel]) {
      item.motivo = 'lista de opt-out'
      out.pularia.push(item)
    } else if (jaEnv[tel]) {
      item.motivo = 'ja recebeu (ledger)'
      out.pularia.push(item)
    } else if (ehCli[tel]) {
      item.motivo = 'ja e cliente ativo - a Bia cuida'
      out.pularia.push(item)
    } else {
      out.enviaria.push(item)
    }
  }

  var feitos = 0
  try {
    feitos = $app.findRecordsByFilter(
      'wa_send_ledger',
      "dia = '" + hoje + "' && status = 'enviado'",
      '',
      2000,
      0,
    ).length
  } catch (_) {}

  out.resumo = {
    avaliados: fila.length,
    enviaria: out.enviaria.length,
    pularia: out.pularia.length,
    enviados_hoje: feitos,
    teto_dia: 150,
    restante_hoje: Math.max(0, 150 - feitos),
  }
  return e.json(200, out)
})

routerAdd('POST', '/backend/v1/sky/campanha/enviar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  // credenciais
  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem usuario' })
  var tok = (user.getString('meta_whatsapp_access_token') || '').trim()
  var pid = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
  var sec = (user.getString('meta_app_secret') || '').trim()
  if (!tok || !pid) return e.json(500, { erro: 'credenciais ausentes' })
  var proof = ''
  try {
    if (sec) proof = '&appsecret_proof=' + $security.hs256(String(tok), sec)
  } catch (_) {}

  var querN = 25
  try {
    var qn = parseInt(String(e.request.url.query().get('n') || '25'), 10)
    if (qn > 0 && qn <= 100) querN = qn
  } catch (_) {}

  // campanha ligada?
  var camp = null
  try {
    var cs0 = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (cs0.length) camp = cs0[0]
  } catch (_) {}
  if (!camp) return e.json(404, { erro: 'campanha do SKY nao criada' })
  if (camp.getString('status') !== 'sending') {
    return e.json(400, { erro: 'campanha nao esta ativa (' + camp.getString('status') + ')' })
  }

  // template aprovado?
  var tplName = camp.getString('template_name') || 'brf_sky_convite'
  var tplLang = camp.getString('template_language') || 'pt_BR'
  var aprovado = false
  try {
    var ts0 = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = '" + tplName + "'",
      '-created',
      1,
      0,
    )
    if (ts0.length) aprovado = String(ts0[0].getString('status')).toUpperCase() === 'APPROVED'
  } catch (_) {}
  if (!aprovado) {
    return e.json(400, { erro: 'template ' + tplName + ' nao APROVADO. Aguarde a Meta.' })
  }

  // teto diário
  var hoje = new Date().toISOString().substring(0, 10)
  var teto = camp.getInt('daily_cap')
  if (!teto || teto < 1) teto = 150
  var feitos = 0
  try {
    feitos = $app.findRecordsByFilter(
      'wa_send_ledger',
      "dia = '" + hoje + "' && status = 'enviado'",
      '',
      5000,
      0,
    ).length
  } catch (_) {}
  var restante = Math.max(0, teto - feitos)
  if (restante <= 0) {
    return e.json(429, { erro: 'teto diario atingido', enviados_hoje: feitos, teto: teto })
  }
  var limite = Math.min(querN, restante)

  // conjuntos
  var opts = {}
  try {
    var os = $app.findRecordsByFilter('wa_optout', '', '', 20000, 0)
    for (var a = 0; a < os.length; a++) {
      var ta = String(os[a].getString('phone') || '').replace(/[^0-9]/g, '')
      if (ta.length === 13 && ta.substring(0, 2) === '55') ta = ta.substring(2)
      if (ta.length === 12 && ta.substring(0, 2) === '55') ta = ta.substring(2)
      if (ta) opts[ta] = true
    }
  } catch (_) {}

  var jaEnv = {}
  try {
    var ls = $app.findRecordsByFilter('wa_send_ledger', "status = 'enviado'", '', 20000, 0)
    for (var b = 0; b < ls.length; b++) {
      var tb = String(ls[b].getString('phone') || '').replace(/[^0-9]/g, '')
      if (tb) jaEnv[tb] = true
    }
  } catch (_) {}

  var ehCli = {}
  try {
    var cs = $app.findRecordsByFilter('customers', '', '', 5000, 0)
    for (var c2 = 0; c2 < cs.length; c2++) {
      var tc = String(cs[c2].getString('phone') || '').replace(/[^0-9]/g, '')
      if (tc.length === 13 && tc.substring(0, 2) === '55') tc = tc.substring(2)
      if (tc) ehCli[tc] = true
    }
  } catch (_) {}

  // fila
  var fila = []
  try {
    fila = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      'created',
      limite * 4,
      0,
    )
  } catch (exF) {
    return e.json(500, { erro: 'fila: ' + String(exF).substring(0, 160) })
  }

  var res = { ok: true, enviados: [], pulados: [], falhas: [] }
  var conta = 0

  for (var f = 0; f < fila.length && conta < limite; f++) {
    var rec = fila[f]
    var tel = String(rec.getString('phone') || '').replace(/[^0-9]/g, '')
    if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    if (tel.length === 12 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    var nome = rec.getString('primeiro_nome') || rec.getString('customer_name') || ''
    var celularOk = (tel.length === 11 || tel.length === 10) && tel.charAt(2) === '9'

    if (opts[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'opt-out')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'opt-out' })
      continue
    }
    if (jaEnv[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'duplicado')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'duplicado' })
      continue
    }
    if (ehCli[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'ja e cliente ativo')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'ja e cliente' })
      continue
    }
    if (!celularOk) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'telefone invalido')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'telefone invalido' })
      continue
    }

    var nomeOk = String(nome || '').trim()
    if (!nomeOk) nomeOk = 'tudo bem'

    var payload = {
      messaging_product: 'whatsapp',
      to: '55' + tel,
      type: 'template',
      template: {
        name: tplName,
        language: { code: tplLang },
        components: [{ type: 'body', parameters: [{ type: 'text', text: nomeOk }] }],
      },
    }

    var wamid = ''
    var okEnvio = false
    var erroTxt = ''
    try {
      var r1 = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + pid + '/messages' + proof,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify(payload),
        timeout: 30,
      })
      if (r1.statusCode >= 200 && r1.statusCode < 300 && r1.json) {
        okEnvio = true
        try {
          wamid = String(r1.json.messages[0].id || '')
        } catch (_) {}
      } else {
        var ej = (r1.json && r1.json.error) || {}
        erroTxt = String(ej.message || r1.statusCode) + ' | ' + String(ej.error_user_msg || '')
      }
    } catch (exE) {
      erroTxt = 'rede: ' + String(exE).substring(0, 110)
    }

    try {
      var colL = $app.findCollectionByNameOrId('wa_send_ledger')
      var lg = new Record(colL)
      lg.set('phone', tel)
      lg.set('nome_saudacao', nomeOk)
      lg.set('template_name', tplName)
      lg.set('campanha', camp.getString('name') || 'SKY')
      lg.set('status', okEnvio ? 'enviado' : 'falhou')
      lg.set('wamid', wamid)
      lg.set('erro', erroTxt.substring(0, 380))
      lg.set('dia', hoje)
      $app.saveNoValidate(lg)
    } catch (_) {}

    if (okEnvio) {
      conta++
      jaEnv[tel] = true
      rec.set('status', 'sent')
      rec.set('whatsapp_message_id', wamid)
      rec.set('sent_at', new Date().toISOString().replace('T', ' ').substring(0, 19))
      res.enviados.push({ tel: tel, nome: nomeOk })
    } else {
      rec.set('status', 'failed')
      rec.set('motivo_falha', erroTxt.substring(0, 180))
      res.falhas.push({ tel: tel, erro: erroTxt.substring(0, 130) })
    }
    try {
      $app.save(rec)
    } catch (_) {}
  }

  try {
    var eTot = camp.getInt('sent_count') + res.enviados.length
    var fTot = camp.getInt('failed_count') + res.falhas.length
    camp.set('sent_count', eTot)
    camp.set('failed_count', fTot)
    camp.set('sent_today', feitos + res.enviados.length)
    camp.set('last_send_day', hoje)
    if (eTot + fTot >= camp.getInt('total_recipients')) camp.set('status', 'completed')
    $app.saveNoValidate(camp)
  } catch (_) {}

  res.resumo = {
    enviados: res.enviados.length,
    pulados: res.pulados.length,
    falhas: res.falhas.length,
    enviados_hoje_total: feitos + res.enviados.length,
    teto_dia: teto,
  }
  return e.json(200, res)
})

routerAdd('POST', '/backend/v1/sky/campanha/ativar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  try {
    var cs = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (!cs.length) return e.json(404, { erro: 'campanha nao criada' })
    var c = cs[0]
    var tpl = c.getString('template_name')
    var ok = false
    try {
      var ts = $app.findRecordsByFilter(
        'whatsapp_templates',
        "name = '" + tpl + "'",
        '-created',
        1,
        0,
      )
      if (ts.length) ok = String(ts[0].getString('status')).toUpperCase() === 'APPROVED'
    } catch (_) {}
    if (!ok) return e.json(400, { erro: 'template ' + tpl + ' nao aprovado' })
    c.set('status', 'sending')
    $app.save(c)
    return e.json(200, { ok: true, status: 'sending', template: tpl })
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 200) })
  }
})

routerAdd('POST', '/backend/v1/sky/campanha/pausar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  try {
    var cs = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (!cs.length) return e.json(404, { erro: 'campanha nao criada' })
    cs[0].set('status', 'paused')
    $app.save(cs[0])
    return e.json(200, { ok: true, status: 'paused' })
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 200) })
  }
})
