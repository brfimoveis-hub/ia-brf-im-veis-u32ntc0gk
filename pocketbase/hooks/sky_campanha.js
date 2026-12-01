// ============================================================================
// SKY — CAMPANHA COM ANTI-SPAM (usa sky_campanha + sky_destinatario)
//
// GET  /backend/v1/sky/campanha/estado?k=...
// GET  /backend/v1/sky/campanha/testar?k=...&n=20      (DRY RUN)
// POST /backend/v1/sky/campanha/ativar?k=...&confirmar=SIM
// POST /backend/v1/sky/campanha/pausar?k=...
// POST /backend/v1/sky/campanha/enviar?k=...&confirmar=SIM&n=25
//
// ANTI-SPAM, checado em CADA contato antes de enviar:
//   1. está em wa_optout?          -> opted_out (nunca recebe)
//   2. já está no wa_send_ledger?  -> skipped (duplicado)
//   3. já é cliente/lead ativo?    -> skipped (a Bia cuida)
//   4. celular válido?             -> failed
//   5. teto do dia atingido?       -> para tudo
//   6. template APROVADO na Meta?  -> senão recusa o envio inteiro
//
// Nada aqui toca customers, conversations, properties ou a régua.
// Tudo inline: o JSVM do PocketBase não compartilha escopo entre callbacks.
// ============================================================================

routerAdd('GET', '/backend/v1/sky/campanha/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var hoje = new Date().toISOString().substring(0, 10)
  var out = { ok: true, hoje: hoje }

  try {
    var cs = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    out.campanha = cs.length
      ? {
          id: cs[0].id,
          nome: cs[0].getString('nome'),
          status: cs[0].getString('status'),
          template: cs[0].getString('template_name'),
          daily_cap: cs[0].getInt('daily_cap'),
          total: cs[0].getInt('total'),
          sent_count: cs[0].getInt('sent_count'),
          failed_count: cs[0].getInt('failed_count'),
          last_send_day: cs[0].getString('last_send_day'),
        }
      : null
  } catch (ex) {
    out.erro_campanha = String(ex).substring(0, 160)
  }

  try {
    out.fila = $app.findRecordsByFilter(
      'sky_destinatario',
      "status = 'queued'",
      '',
      20000,
      0,
    ).length
  } catch (_) {}
  try {
    out.enviados_total = $app.findRecordsByFilter(
      'sky_destinatario',
      "status = 'sent'",
      '',
      20000,
      0,
    ).length
  } catch (_) {}
  try {
    out.falhas = $app.findRecordsByFilter(
      'sky_destinatario',
      "status = 'failed'",
      '',
      20000,
      0,
    ).length
  } catch (_) {}
  try {
    out.enviados_hoje = $app.findRecordsByFilter(
      'wa_send_ledger',
      "dia = '" + hoje + "' && status = 'enviado'",
      '',
      5000,
      0,
    ).length
  } catch (_) {}
  try {
    out.optout = $app.findRecordsByFilter('wa_optout', '', '', 20000, 0).length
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

  var out = { ok: true, dry_run: true, enviaria: [], pularia: [], nao_enviaria_nada: true }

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
      }
      tplOk = String(ts[0].getString('status')).toUpperCase() === 'APPROVED'
    }
  } catch (_) {}
  out.template_aprovado = tplOk

  // opt-out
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

  // ledger
  var jaEnv = {}
  try {
    var ls = $app.findRecordsByFilter('wa_send_ledger', "status = 'enviado'", '', 20000, 0)
    for (var j = 0; j < ls.length; j++) {
      var t2 = String(ls[j].getString('phone') || '').replace(/[^0-9]/g, '')
      if (t2) jaEnv[t2] = true
    }
  } catch (_) {}

  // clientes ativos
  var ehCli = {}
  try {
    var cs = $app.findRecordsByFilter('customers', '', '', 5000, 0)
    for (var k = 0; k < cs.length; k++) {
      var t3 = String(cs[k].getString('phone') || '').replace(/[^0-9]/g, '')
      if (t3.length === 13 && t3.substring(0, 2) === '55') t3 = t3.substring(2)
      if (t3) ehCli[t3] = true
    }
  } catch (_) {}

  var fila = []
  try {
    fila = $app.findRecordsByFilter('sky_destinatario', "status = 'queued'", 'created', n, 0)
  } catch (ex2) {
    out.erro_fila = String(ex2).substring(0, 160)
  }

  for (var m = 0; m < fila.length; m++) {
    var r = fila[m]
    var tel = String(r.getString('phone') || '').replace(/[^0-9]/g, '')
    if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    if (tel.length === 12 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    var nome = r.getString('nome_saudacao') || ''
    var item = { telefone: tel, nome: nome }
    var celOk = (tel.length === 11 || tel.length === 10) && tel.charAt(2) === '9'

    if (!celOk) {
      item.motivo = 'telefone nao e celular valido'
      out.pularia.push(item)
    } else if (opts[tel]) {
      item.motivo = 'lista de opt-out'
      out.pularia.push(item)
    } else if (jaEnv[tel]) {
      item.motivo = 'ja recebeu (ledger)'
      out.pularia.push(item)
    } else if (ehCli[tel]) {
      item.motivo = 'ja e cliente ativo — a Bia cuida'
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
      5000,
      0,
    ).length
  } catch (_) {}

  var teto = 150
  try {
    var cc = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    if (cc.length && cc[0].getInt('daily_cap') > 0) teto = cc[0].getInt('daily_cap')
  } catch (_) {}

  out.resumo = {
    avaliados: fila.length,
    enviaria: out.enviaria.length,
    pularia: out.pularia.length,
    enviados_hoje: feitos,
    teto_dia: teto,
    restante_hoje: Math.max(0, teto - feitos),
    pode_enviar: tplOk && out.enviaria.length > 0,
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
    var cs0 = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    if (cs0.length) camp = cs0[0]
  } catch (_) {}
  if (!camp) return e.json(404, { erro: 'campanha nao criada' })
  if (camp.getString('status') !== 'sending') {
    return e.json(400, { erro: 'campanha nao esta ativa (' + camp.getString('status') + ')' })
  }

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

  var opts = {}
  try {
    var os2 = $app.findRecordsByFilter('wa_optout', '', '', 20000, 0)
    for (var a = 0; a < os2.length; a++) {
      var ta = String(os2[a].getString('phone') || '').replace(/[^0-9]/g, '')
      if (ta.length === 13 && ta.substring(0, 2) === '55') ta = ta.substring(2)
      if (ta.length === 12 && ta.substring(0, 2) === '55') ta = ta.substring(2)
      if (ta) opts[ta] = true
    }
  } catch (_) {}

  var jaEnv = {}
  try {
    var ls2 = $app.findRecordsByFilter('wa_send_ledger', "status = 'enviado'", '', 20000, 0)
    for (var b = 0; b < ls2.length; b++) {
      var tb = String(ls2[b].getString('phone') || '').replace(/[^0-9]/g, '')
      if (tb) jaEnv[tb] = true
    }
  } catch (_) {}

  var ehCli = {}
  try {
    var cs2 = $app.findRecordsByFilter('customers', '', '', 5000, 0)
    for (var c2 = 0; c2 < cs2.length; c2++) {
      var tc = String(cs2[c2].getString('phone') || '').replace(/[^0-9]/g, '')
      if (tc.length === 13 && tc.substring(0, 2) === '55') tc = tc.substring(2)
      if (tc) ehCli[tc] = true
    }
  } catch (_) {}

  var fila = []
  try {
    fila = $app.findRecordsByFilter(
      'sky_destinatario',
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
    var nome = rec.getString('nome_saudacao') || ''
    var celOk = (tel.length === 11 || tel.length === 10) && tel.charAt(2) === '9'

    if (opts[tel]) {
      rec.set('status', 'opted_out')
      rec.set('motivo', 'opt-out')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'opt-out' })
      continue
    }
    if (jaEnv[tel]) {
      rec.set('status', 'skipped')
      rec.set('motivo', 'duplicado')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'duplicado' })
      continue
    }
    if (ehCli[tel]) {
      rec.set('status', 'skipped')
      rec.set('motivo', 'ja e cliente ativo')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'ja e cliente' })
      continue
    }
    if (!celOk) {
      rec.set('status', 'failed')
      rec.set('motivo', 'telefone invalido')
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
      lg.set('campanha', camp.getString('nome') || 'SKY')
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
      rec.set('wamid', wamid)
      rec.set('enviado_em', new Date().toISOString().replace('T', ' ').substring(0, 19))
      res.enviados.push({ tel: tel, nome: nomeOk })
    } else {
      rec.set('status', 'failed')
      rec.set('motivo', erroTxt.substring(0, 180))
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
    var cs = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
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

// ---------------------------------------------------------- OPT-OUT (admin)
// POST /backend/v1/sky/optout?k=...&tel=...&motivo=...&nome=...
// Registra a exclusão. Roda no servidor, então funciona mesmo com as regras
// de acesso fechadas (que é o estado seguro das coleções novas).
routerAdd('POST', '/backend/v1/sky/optout', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var tel = String(e.request.url.query().get('tel') || '').replace(/[^0-9]/g, '')
  if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
  if (tel.length === 12 && tel.substring(0, 2) === '55') tel = tel.substring(2)
  if (!tel) return e.json(400, { erro: 'tel obrigatorio' })

  var motivo = String(e.request.url.query().get('motivo') || 'manual')
  var nome = String(e.request.url.query().get('nome') || '')
  var origem = String(e.request.url.query().get('origem') || 'api')

  try {
    var ja = $app.findRecordsByFilter('wa_optout', "phone = '" + tel + "'", '', 1, 0)
    if (ja.length) {
      return e.json(200, { ok: true, ja_existia: true, phone: tel })
    }
  } catch (_) {}

  try {
    var col = $app.findCollectionByNameOrId('wa_optout')
    var rec = new Record(col)
    rec.set('phone', tel)
    rec.set('phone_e164', '55' + tel)
    rec.set('nome', nome.substring(0, 130))
    rec.set('motivo', motivo)
    rec.set('origem', origem.substring(0, 110))
    rec.set('permanente', true)
    $app.saveNoValidate(rec)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 200) })
  }

  // marca os destinatários pendentes desse telefone como opted_out
  try {
    var ds = $app.findRecordsByFilter('sky_destinatario', "phone = '" + tel + "'", '', 20, 0)
    for (var i = 0; i < ds.length; i++) {
      ds[i].set('status', 'opted_out')
      ds[i].set('motivo', 'opt-out')
      $app.saveNoValidate(ds[i])
    }
  } catch (_) {}

  return e.json(200, { ok: true, phone: tel, registrado: true })
})

// DELETE de um opt-out (para corrigir registro indevido)
// POST /backend/v1/sky/optout/remover?k=...&tel=...
routerAdd('POST', '/backend/v1/sky/optout/remover', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var tel = String(e.request.url.query().get('tel') || '').replace(/[^0-9]/g, '')
  if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
  if (!tel) return e.json(400, { erro: 'tel obrigatorio' })

  var removidos = 0
  try {
    var os = $app.findRecordsByFilter('wa_optout', "phone = '" + tel + "'", '', 10, 0)
    for (var i = 0; i < os.length; i++) {
      try {
        $app.delete(os[i])
        removidos++
      } catch (_) {}
    }
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }

  // devolve o destinatário para a fila
  try {
    var ds = $app.findRecordsByFilter('sky_destinatario', "phone = '" + tel + "'", '', 10, 0)
    for (var j = 0; j < ds.length; j++) {
      if (String(ds[j].getString('status')) === 'opted_out') {
        ds[j].set('status', 'queued')
        ds[j].set('motivo', '')
        $app.saveNoValidate(ds[j])
      }
    }
  } catch (_) {}

  return e.json(200, { ok: true, phone: tel, removidos: removidos })
})

// GET /backend/v1/sky/optout/lista?k=...
routerAdd('GET', '/backend/v1/sky/optout/lista', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  try {
    var todos = $app.findRecordsByFilter('wa_optout', '', '-created', 1000, 0)
    var out = { ok: true, total: todos.length, itens: [] }
    for (var i = 0; i < todos.length; i++) {
      out.itens.push({
        phone: todos[i].getString('phone'),
        nome: todos[i].getString('nome'),
        motivo: todos[i].getString('motivo'),
        origem: todos[i].getString('origem'),
        quando: String(todos[i].getString('created') || '').substring(0, 16),
      })
    }
    return e.json(200, out)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }
})

routerAdd('POST', '/backend/v1/sky/campanha/pausar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  try {
    var cs = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    if (!cs.length) return e.json(404, { erro: 'campanha nao criada' })
    cs[0].set('status', 'paused')
    $app.save(cs[0])
    return e.json(200, { ok: true, status: 'paused' })
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 200) })
  }
})
