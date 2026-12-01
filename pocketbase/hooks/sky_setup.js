// ============================================================================
// SKY — SETUP: template na Meta + campanha + importação da lista
//
// GET  /backend/v1/sky/setup/estado?k=...
// POST /backend/v1/sky/setup/template?k=...&confirmar=SIM
// POST /backend/v1/sky/setup/campanha?k=...&confirmar=SIM
// POST /backend/v1/sky/setup/importar?k=...&confirmar=SIM&n=100&lote=1
//
// NÃO envia mensagem nenhuma. Só cria template e popula a fila.
// Tudo inline: o JSVM não compartilha escopo entre callbacks.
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
        }
      : null
  } catch (_) {}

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
        }
      : null
  } catch (_) {}

  try {
    out.fila = $app.findRecordsByFilter('sky_destinatario', '', '', 20000, 0).length
  } catch (_) {}
  try {
    out.fila_queued = $app.findRecordsByFilter(
      'sky_destinatario',
      "status = 'queued'",
      '',
      20000,
      0,
    ).length
  } catch (_) {}
  try {
    out.optout = $app.findRecordsByFilter('wa_optout', '', '', 20000, 0).length
  } catch (_) {}
  try {
    out.ledger = $app.findRecordsByFilter('wa_send_ledger', '', '', 20000, 0).length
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
  if (!tok) return e.json(500, { erro: 'token ausente' })

  // appsecret_proof é OBRIGATÓRIO em todas as chamadas de servidor à Meta.
  var sec = (user.getString('meta_app_secret') || '').trim()
  var proofQ = ''
  var proofA = ''
  try {
    if (sec) {
      var h = $security.hs256(String(tok), sec)
      proofQ = '?appsecret_proof=' + h
      proofA = '&appsecret_proof=' + h
    }
  } catch (_) {}
  if (!proofQ) return e.json(500, { erro: 'meta_app_secret ausente — sem ele a Meta recusa' })

  var TPL = 'brf_sky_convite'
  var out = { ok: true, passos: [] }
  var waba = '3542548689255402'

  // já existe na Meta?
  try {
    var r0 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        waba +
        '/message_templates?fields=name,status,category,language&limit=100' +
        proofA,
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
            var t0 = $app.findRecordsByFilter(
              'whatsapp_templates',
              "name = '" + TPL + "'",
              '-created',
              1,
              0,
            )
            if (t0.length) {
              t0[0].set('status', r0.json.data[i].status)
              $app.saveNoValidate(t0[0])
              out.passos.push('status sincronizado no CRM')
            }
          } catch (_) {}
          return e.json(200, out)
        }
      }
    }
  } catch (_) {}

  var BODY =
    'Bom dia, {{1}}.\n\n' +
    'Como ja consta em nossos arquivos, temos a satisfacao de apresentar o SKY, na Agronomica, ' +
    'polo de maior valorizacao da Grande Florianopolis.\n\n' +
    'Se fizer sentido para voce ou para sua empresa neste momento, sera um prazer receber voce em ' +
    'uma reuniao na sede do SKY, onde apresentamos o projeto completo.\n\n' +
    'Se preferir nao receber mensagens, basta responder NAO.'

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
      url: 'https://graph.facebook.com/v21.0/' + waba + '/message_templates' + proofQ,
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

  var teto = 150
  try {
    var qt = parseInt(String(e.request.url.query().get('teto') || '150'), 10)
    if (qt > 0 && qt <= 250) teto = qt
  } catch (_) {}

  var out = { ok: true, passos: [] }

  try {
    var cs = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    if (cs.length) {
      cs[0].set('daily_cap', teto)
      $app.saveNoValidate(cs[0])
      out.campanha_id = cs[0].id
      out.passos.push('campanha ja existia — teto atualizado para ' + teto)
    } else {
      var colC = $app.findCollectionByNameOrId('sky_campanha')
      var camp = new Record(colC)
      camp.set('nome', 'SKY - Agronomica')
      camp.set('template_name', 'brf_sky_convite')
      camp.set('template_language', 'pt_BR')
      camp.set('status', 'draft')
      camp.set('daily_cap', teto)
      camp.set('total', 0)
      camp.set('sent_count', 0)
      camp.set('failed_count', 0)
      camp.set('sent_today', 0)
      camp.set('observacao', 'lista celular 48/47 depurada - convite SKY')
      $app.save(camp)
      out.campanha_id = camp.id
      out.passos.push('campanha criada com teto diario ' + teto)
    }
  } catch (exC) {
    return e.json(500, { erro: 'campanha: ' + String(exC).substring(0, 220) })
  }

  return e.json(200, out)
})
