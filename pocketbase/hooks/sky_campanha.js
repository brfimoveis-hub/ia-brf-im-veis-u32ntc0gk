// ============================================================================
// CAMPANHA SKY — ENVIO COM ANTI-SPAM
// Rotas:
//   GET  /backend/v1/sky/campanha/estado?k=...      -> situação da campanha
//   GET  /backend/v1/sky/campanha/testar?k=...      -> DRY RUN: valida 20 sem enviar
//   POST /backend/v1/sky/campanha/ativar?k=...      -> liga a campanha (após ok)
//   POST /backend/v1/sky/campanha/pausar?k=...      -> desliga na hora
//   POST /backend/v1/sky/campanha/enviar?k=...&n=30 -> envia N (respeitando teto)
//
// REGRAS DE OURO (checadas em cada contato, nesta ordem):
//   1. está em wa_optout?            -> não envia, marca bloqueado_optout
//   2. já está no ledger?            -> não envia, marca duplicado
//   3. já tem conversa com a BRF?     -> NÃO entra (é lead ativo; a Bia cuida)
//   4. telefone é celular válido?     -> senão marca falhou
//   5. teto do dia atingido?          -> para tudo
//   6. template aprovado?             -> senão recusa
// Nada disso toca customers, conversations nem a régua.
// ============================================================================

var SKY_KEY = 'brf-analista-2026'
var TPL_NOME = 'brf_sky_convite'
var TPL_LANG = 'pt_BR'
var TETO_DIA = 150

function getCtx(e) {
  var user = null
  var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
  if (us.length) user = us[0]
  var u = {
    user: user,
    tok: '',
    pid: '',
    sec: '',
  }
  if (user) {
    u.tok = (user.getString('meta_whatsapp_access_token') || '').trim()
    u.pid = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
    u.sec = (user.getString('meta_app_secret') || '').trim()
  }
  return u
}

function prova(tok, sec) {
  if (!tok || !sec) return ''
  try {
    return '&appsecret_proof=' + $security.hs256(String(tok), sec)
  } catch (_) {
    return ''
  }
}

function limpaTel(t) {
  var d = String(t || '').replace(/[^0-9]/g, '')
  if (d.length === 13 && d.substring(0, 2) === '55') d = d.substring(2)
  if (d.length === 12 && d.substring(0, 2) === '55') d = d.substring(2)
  return d
}

function celularValido(d) {
  if (d.length === 11 && d.charAt(2) === '9') return true
  if (d.length === 10 && d.charAt(2) === '9') return true
  return false
}

function hoje() {
  return new Date().toISOString().substring(0, 10)
}

// quantos envios de template saíram hoje (do ledger, é a fonte da verdade)
function enviadosHoje() {
  try {
    var r = $app.findRecordsByFilter(
      'wa_send_ledger',
      "dia = '" + hoje() + "' && status = 'enviado'",
      '',
      500,
      0,
    )
    return r.length
  } catch (_) {
    return 0
  }
}

// ---------------------------------------------------------------- ESTADO
routerAdd('GET', '/backend/v1/sky/campanha/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== SKY_KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }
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
        teto_dia: c.getInt('daily_cap') || TETO_DIA,
        enviados_hoje_no_ledger: enviadosHoje(),
      }
    } else {
      out.campanha = null
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 200)
  }
  try {
    var fila = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      'created',
      1,
      0,
    )
    out.fila_queued = fila.length
  } catch (_) {}
  try {
    var opt = $app.findRecordsByFilter('wa_optout', '', '', 500, 0)
    out.optout_total = opt.length
  } catch (_) {}
  return e.json(200, out)
})

// ---------------------------------------------------------------- DRY RUN
// Valida sem enviar absolutamente nada. É o passo de revisão antes de ligar.
routerAdd('GET', '/backend/v1/sky/campanha/testar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== SKY_KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  var n = 20
  try {
    var qn = parseInt(String(e.request.url.query().get('n') || '20'), 10)
    if (qn > 0 && qn <= 100) n = qn
  } catch (_) {}

  var out = { ok: true, dry_run: true, enviaria: [], pularia: [], motivos: {} }

  // template tem que existir e estar aprovado
  var tplOk = false
  try {
    var ts = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = '" + TPL_NOME + "'",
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
      out.template = { nome: TPL_NOME, status: 'nao cadastrado no CRM' }
    }
  } catch (_) {}
  out.template_aprovado = tplOk

  // opt-outs
  var opts = {}
  try {
    var os = $app.findRecordsByFilter('wa_optout', '', '', 2000, 0)
    for (var i = 0; i < os.length; i++) opts[limpaTel(os[i].getString('phone'))] = true
  } catch (_) {}

  // ledger
  var jaEnviados = {}
  try {
    var ls = $app.findRecordsByFilter('wa_send_ledger', '', '', 5000, 0)
    for (var j = 0; j < ls.length; j++) jaEnviados[limpaTel(ls[j].getString('phone'))] = true
  } catch (_) {}

  // clientes existentes (não mandar para quem já é lead ativo)
  var ehCliente = {}
  try {
    var cs = $app.findRecordsByFilter('customers', '', '', 2000, 0)
    for (var k = 0; k < cs.length; k++) {
      var tel = limpaTel(cs[k].getString('phone'))
      if (tel) ehCliente[tel] = true
    }
  } catch (_) {}

  // fila
  var fila = []
  try {
    fila = $app.findRecordsByFilter('remarketing_recipients', "status = 'queued'", 'created', n, 0)
  } catch (ex) {
    out.erro_fila = String(ex).substring(0, 160)
  }

  for (var m = 0; m < fila.length; m++) {
    var r = fila[m]
    var tel2 = limpaTel(r.getString('phone'))
    var nome = r.getString('customer_name') || r.getString('primeiro_nome') || ''
    var item = { telefone: tel2, nome: nome }

    if (!celularValido(tel2)) {
      item.motivo = 'telefone nao e celular valido'
      out.pularia.push(item)
    } else if (opts[tel2]) {
      item.motivo = 'esta na lista de opt-out'
      out.pularia.push(item)
    } else if (jaEnviados[tel2]) {
      item.motivo = 'ja recebeu este template (ledger)'
      out.pularia.push(item)
    } else if (ehCliente[tel2]) {
      item.motivo = 'ja e cliente/lead ativo — a Bia cuida'
      out.pularia.push(item)
    } else {
      out.enviaria.push(item)
    }
  }

  out.resumo = {
    avaliados: fila.length,
    enviaria: out.enviaria.length,
    pularia: out.pularia.length,
    enviados_hoje: enviadosHoje(),
    teto_dia: TETO_DIA,
    restante_hoje: Math.max(0, TETO_DIA - enviadosHoje()),
  }
  return e.json(200, out)
})

// ---------------------------------------------------------------- ENVIAR
routerAdd('POST', '/backend/v1/sky/campanha/enviar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== SKY_KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  var confirmar = String(e.request.url.query().get('confirmar') || '')
  if (confirmar !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM. Sem isso nada e enviado.' })
  }

  var u = getCtx(e)
  if (!u.tok || !u.pid) return e.json(500, { erro: 'credenciais ausentes' })

  var querN = 25
  try {
    var qn2 = parseInt(String(e.request.url.query().get('n') || '25'), 10)
    if (qn2 > 0 && qn2 <= 100) querN = qn2
  } catch (_) {}

  // campanha tem que existir e estar ligada
  var camp = null
  try {
    var cs2 = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (cs2.length) camp = cs2[0]
  } catch (_) {}
  if (!camp) return e.json(404, { erro: 'campanha do SKY nao criada' })
  if (camp.getString('status') !== 'sending') {
    return e.json(400, {
      erro: 'campanha nao esta ativa (status: ' + camp.getString('status') + ')',
    })
  }

  // template aprovado?
  var tplName = camp.getString('template_name') || TPL_NOME
  var tplLang = camp.getString('template_language') || TPL_LANG
  var aprovado = false
  try {
    var ts2 = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = '" + tplName + "'",
      '-created',
      1,
      0,
    )
    if (ts2.length) aprovado = String(ts2[0].getString('status')).toUpperCase() === 'APPROVED'
  } catch (_) {}
  if (!aprovado) {
    return e.json(400, {
      erro: 'template ' + tplName + ' nao esta APROVADO na Meta. Aguarde a aprovacao.',
    })
  }

  // teto do dia
  var teto = camp.getInt('daily_cap') || TETO_DIA
  var feitos = enviadosHoje()
  var restante = Math.max(0, teto - feitos)
  if (restante <= 0) {
    return e.json(429, { erro: 'teto diario atingido', enviados_hoje: feitos, teto: teto })
  }
  var limite = Math.min(querN, restante)

  // opt-outs, ledger e clientes
  var opts2 = {}
  try {
    var os2 = $app.findRecordsByFilter('wa_optout', '', '', 5000, 0)
    for (var a = 0; a < os2.length; a++) opts2[limpaTel(os2[a].getString('phone'))] = true
  } catch (_) {}
  var jaEnv2 = {}
  try {
    var ls2 = $app.findRecordsByFilter('wa_send_ledger', "status = 'enviado'", '', 20000, 0)
    for (var b = 0; b < ls2.length; b++) jaEnv2[limpaTel(ls2[b].getString('phone'))] = true
  } catch (_) {}
  var ehCli2 = {}
  try {
    var cs3 = $app.findRecordsByFilter('customers', '', '', 5000, 0)
    for (var c2 = 0; c2 < cs3.length; c2++) {
      var t3 = limpaTel(cs3[c2].getString('phone'))
      if (t3) ehCli2[t3] = true
    }
  } catch (_) {}

  var fila2 = []
  try {
    fila2 = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      'created',
      limite * 3,
      0,
    )
  } catch (ex2) {
    return e.json(500, { erro: 'fila: ' + String(ex2).substring(0, 160) })
  }

  var res = { ok: true, enviados: [], pulados: [], falhas: [], parou_por: '' }
  var conta = 0

  for (var f = 0; f < fila2.length && conta < limite; f++) {
    var rec = fila2[f]
    var tel = limpaTel(rec.getString('phone'))
    var nome = rec.getString('primeiro_nome') || rec.getString('customer_name') || ''

    // ---- regra 1: opt-out
    if (opts2[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'opt-out')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'opt-out' })
      continue
    }
    // ---- regra 2: duplicado
    if (jaEnv2[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'duplicado')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'duplicado' })
      continue
    }
    // ---- regra 3: já é cliente ativo
    if (ehCli2[tel]) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'ja e cliente ativo')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'ja e cliente' })
      continue
    }
    // ---- regra 4: celular valido
    if (!celularValido(tel)) {
      rec.set('status', 'failed')
      rec.set('motivo_falha', 'telefone invalido')
      try {
        $app.save(rec)
      } catch (_) {}
      res.pulados.push({ tel: tel, motivo: 'telefone invalido' })
      continue
    }

    // ---- envio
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
        url: 'https://graph.facebook.com/v21.0/' + u.pid + '/messages' + prova(u.tok, u.sec),
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + u.tok },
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
      erroTxt = 'rede: ' + String(exE).substring(0, 120)
    }

    // ---- ledger (sempre)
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
      lg.set('dia', hoje())
      $app.saveNoValidate(lg)
    } catch (exL) {
      res.erro_ledger = String(exL).substring(0, 140)
    }

    if (okEnvio) {
      conta++
      jaEnv2[tel] = true
      rec.set('status', 'sent')
      rec.set('whatsapp_message_id', wamid)
      rec.set('sent_at', new Date().toISOString().replace('T', ' ').substring(0, 19))
      res.enviados.push({ tel: tel, nome: nomeOk, wamid: wamid.substring(0, 20) })
    } else {
      rec.set('status', 'failed')
      rec.set('motivo_falha', erroTxt.substring(0, 180))
      res.falhas.push({ tel: tel, erro: erroTxt.substring(0, 140) })
    }
    try {
      $app.save(rec)
    } catch (_) {}
  }

  // atualiza contadores da campanha
  try {
    var enviadosTotal = camp.getInt('sent_count') + res.enviados.length
    var falhasTotal = camp.getInt('failed_count') + res.falhas.length
    camp.set('sent_count', enviadosTotal)
    camp.set('failed_count', falhasTotal)
    camp.set('sent_today', feitos + res.enviados.length)
    camp.set('last_send_day', hoje())
    if (enviadosTotal + falhasTotal >= camp.getInt('total_recipients')) {
      camp.set('status', 'completed')
    }
    $app.saveNoValidate(camp)
  } catch (exC) {
    res.erro_contador = String(exC).substring(0, 140)
  }

  res.resumo = {
    enviados: res.enviados.length,
    pulados: res.pulados.length,
    falhas: res.falhas.length,
    enviados_hoje_total: feitos + res.enviados.length,
    teto_dia: teto,
  }
  return e.json(200, res)
})

// ---------------------------------------------------------------- ATIVAR/PAUSAR
routerAdd('POST', '/backend/v1/sky/campanha/ativar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== SKY_KEY) {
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
    // só ativa com template aprovado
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
    if (!ok) return e.json(400, { erro: 'template ' + tpl + ' nao aprovado. Nao ativo.' })
    c.set('status', 'sending')
    $app.save(c)
    return e.json(200, { ok: true, status: 'sending', template: tpl })
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 200) })
  }
})

routerAdd('POST', '/backend/v1/sky/campanha/pausar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== SKY_KEY) {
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
