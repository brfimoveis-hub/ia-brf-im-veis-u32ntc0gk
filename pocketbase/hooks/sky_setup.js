// ============================================================================
// SKY — SETUP (template na Meta + campanha + importação da lista)
//
// GET  /backend/v1/sky/setup/estado?k=...
// POST /backend/v1/sky/setup/template?k=...&confirmar=SIM
// POST /backend/v1/sky/setup/campanha?k=...&confirmar=SIM
//
// NÃO envia mensagem nenhuma. Só cria template e monta a campanha.
// Tudo inline: o JSVM do PocketBase não compartilha escopo entre callbacks.
// ============================================================================

routerAdd('GET', '/backend/v1/sky/setup/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  try {
    var ts = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = 'brf_sky_convite'",
      '-created',
      1,
      0,
    )
    out.template = ts.length
      ? {
          nome: ts[0].getString('name'),
          status: ts[0].getString('status'),
          categoria: ts[0].getString('category'),
          idioma: ts[0].getString('language'),
        }
      : null
  } catch (_) {
    out.template = 'erro'
  }

  try {
    var cs = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    out.campanha = cs.length
      ? {
          id: cs[0].id,
          nome: cs[0].getString('name'),
          status: cs[0].getString('status'),
          total: cs[0].getInt('total_recipients'),
          teto_dia: cs[0].getInt('daily_cap'),
          template: cs[0].getString('template_name'),
        }
      : null
  } catch (_) {
    out.campanha = 'erro'
  }

  try {
    out.fila = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      '',
      10000,
      0,
    ).length
  } catch (_) {}
  try {
    out.optout = $app.findRecordsByFilter('wa_optout', '', '', 10000, 0).length
  } catch (_) {}
  try {
    out.ledger = $app.findRecordsByFilter('wa_send_ledger', '', '', 10000, 0).length
  } catch (_) {}

  return e.json(200, out)
})

routerAdd('POST', '/backend/v1/sky/setup/template', (e) => {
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
  var sec = (user.getString('meta_app_secret') || '').trim()
  if (!tok) return e.json(500, { erro: 'token ausente' })

  var TPL = 'brf_sky_convite'
  var BODY =
    'Bom dia, {{1}}.\n\n' +
    'Como ja consta em nossos arquivos, temos a satisfacao de apresentar o SKY - nem a Agronomica, ' +
    'polo de maior valorizacao da Grande Florianopolis.\n\n' +
    'Se fizer sentido para voce ou para sua empresa neste momento, sera um prazer receber voce em ' +
    'uma reuniao na sede do SKY, onde apresentamos o projeto completo.\n\n' +
    'Se preferir nao receber mensagens, basta responder NAO.'

  var out = { ok: true, passos: [] }
  var waba = '3542548689255402'

  // já existe?
  try {
    var r0 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        waba +
        '/message_templates?fields=name,status,category,language&limit=100',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 25,
    })
    if (r0.json && r0.json.data) {
      for (var i = 0; i < r0.json.data.length; i++) {
        if (r0.json.data[i].name === TPL) {
          out.existia = true
          out.status_meta = r0.json.data[i].status
          out.passos.push('template ja existe na Meta: ' + r0.json.data[i].status)
          try {
            var ts0 = $app.findRecordsByFilter(
              'whatsapp_templates',
              "name = '" + TPL + "'",
              '-created',
              1,
              0,
            )
            if (ts0.length) {
              ts0[0].set('status', r0.json.data[i].status)
              $app.saveNoValidate(ts0[0])
            }
          } catch (_) {}
          return e.json(200, out)
        }
      }
    }
  } catch (_) {}

  var payload = {
    name: TPL,
    category: 'MARKETING',
    language: 'pt_BR',
    components: [
      {
        type: 'BODY',
        text: BODY,
        example: { body_text: [['Tade']] },
      },
      { type: 'FOOTER', text: 'BRF Imoveis - Florianopolis' },
    ],
  }

  try {
    var r = $http.send({
      url: 'https://graph.facebook.com/v21.0/' + waba + '/message_templates',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
      body: JSON.stringify(payload),
      timeout: 45,
    })
    if (r.statusCode >= 200 && r.statusCode < 300) {
      out.passos.push('template submetido a Meta')
      if (r.json && r.json.id) out.meta_id = r.json.id
      if (r.json && r.json.status) out.status_meta = r.json.status
    } else {
      var er = (r.json && r.json.error) || {}
      out.ok = false
      out.erro =
        'HTTP ' +
        r.statusCode +
        ': ' +
        String(er.message || '') +
        ' ' +
        String(er.error_user_msg || '')
      return e.json(200, out)
    }
  } catch (ex) {
    out.ok = false
    out.erro = 'rede: ' + String(ex).substring(0, 180)
    return e.json(200, out)
  }

  try {
    var col = $app.findCollectionByNameOrId('whatsapp_templates')
    var rec = new Record(col)
    rec.set('user_id', user.id)
    rec.set('name', TPL)
    rec.set('category', 'MARKETING')
    rec.set('language', 'pt_BR')
    rec.set('body_text', BODY)
    rec.set('status', out.status_meta || 'PENDING')
    if (out.meta_id) rec.set('meta_template_id', out.meta_id)
    rec.set('example_values', ['Tade'])
    $app.save(rec)
    out.passos.push('registrado no CRM')
  } catch (exS) {
    out.passos.push('aviso: registro local falhou - ' + String(exS).substring(0, 120))
  }

  return e.json(200, out)
})

routerAdd('POST', '/backend/v1/sky/setup/campanha', (e) => {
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

  var out = { ok: true, passos: [] }
  var teto = 150
  try {
    var qt = parseInt(String(e.request.url.query().get('teto') || '150'), 10)
    if (qt > 0 && qt <= 250) teto = qt
  } catch (_) {}

  try {
    var cs = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (cs.length) {
      out.campanha_id = cs[0].id
      out.passos.push('campanha ja existia (id ' + cs[0].id + ')')
    } else {
      var colC = $app.findCollectionByNameOrId('remarketing_campaigns')
      var camp = new Record(colC)
      camp.set('user_id', user.id)
      camp.set('name', 'SKY - Agronomica')
      camp.set('segment', 'lista celular 48/47 depurada')
      camp.set('message_text', 'convite SKY (template brf_sky_convite)')
      camp.set('template_name', 'brf_sky_convite')
      camp.set('template_language', 'pt_BR')
      camp.set('status', 'draft')
      camp.set('kind', 'sky_campanha')
      camp.set('daily_cap', teto)
      camp.set('sent_today', 0)
      camp.set('batch_size', 25)
      camp.set('batch_interval_minutes', 60)
      $app.save(camp)
      out.campanha_id = camp.id
      out.passos.push('campanha criada (teto diario ' + teto + ')')
    }
  } catch (exC) {
    return e.json(500, { erro: 'campanha: ' + String(exC).substring(0, 220) })
  }

  return e.json(200, out)
})
