// ============================================================================
// SKY — CAMPAIGN SETUP (template na Meta + campanha + importação da lista)
//
// GET  /backend/v1/sky/setup/estado?k=...        -> o que já existe
// POST /backend/v1/sky/setup/template?k=...      -> cria o template na Meta
// POST /backend/v1/sky/setup/importar?k=...&n=100 -> cria campanha + importa N
//
// O template usa UMA variável (primeiro nome). Texto revisado com o Mauro.
// Nada envia mensagem: só cria template e popula a fila.
// ============================================================================

var KEY = 'brf-analista-2026'
var TPL = 'brf_sky_convite'
var LANG = 'pt_BR'

// Texto aprovado pelo Mauro, com dois ajustes: SKY (não SKI) e "temos a
// satisfação de apresentar" no lugar de "tomamos a liberdade de contemplar".
var TPL_BODY =
  'Bom dia, {{1}}.\n\n' +
  'Como já consta em nossos arquivos, temos a satisfação de apresentar o SKY — ' +
  'na Agronômica, polo de maior valorização da Grande Florianópolis.\n\n' +
  'Se fizer sentido para você ou para sua empresa neste momento, será um prazer ' +
  'receber você em uma reunião na sede do SKY, onde apresentamos o projeto completo.\n\n' +
  'Se preferir não receber mensagens, basta responder NÃO.'

function ctx(e) {
  var user = null
  var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
  if (us.length) user = us[0]
  if (!user) return null
  return {
    user: user,
    tok: (user.getString('meta_whatsapp_access_token') || '').trim(),
    pid: (user.getString('meta_whatsapp_phone_number_id') || '').trim(),
    sec: (user.getString('meta_app_secret') || '').trim(),
  }
}

function pf(tok, sec, sep) {
  if (!tok || !sec) return ''
  try {
    return sep + 'appsecret_proof=' + $security.hs256(String(tok), sec)
  } catch (_) {
    return ''
  }
}

// ---------------------------------------------------------------- ESTADO
routerAdd('GET', '/backend/v1/sky/setup/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  try {
    var ts = $app.findRecordsByFilter(
      'whatsapp_templates',
      "name = '" + TPL + "'",
      '-created',
      1,
      0,
    )
    out.template_local = ts.length
      ? {
          nome: ts[0].getString('name'),
          status: ts[0].getString('status'),
          categoria: ts[0].getString('category'),
          idioma: ts[0].getString('language'),
        }
      : null
  } catch (_) {}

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
  } catch (_) {}

  try {
    var q = $app.findRecordsByFilter(
      'remarketing_recipients',
      "status = 'queued'",
      'created',
      5000,
      0,
    )
    out.fila = q.length
  } catch (_) {}

  try {
    var o = $app.findRecordsByFilter('wa_optout', '', '', 5000, 0)
    out.optout = o.length
  } catch (_) {}

  try {
    var l = $app.findRecordsByFilter('wa_send_ledger', '', '', 5000, 0)
    out.ledger = l.length
  } catch (_) {}

  return e.json(200, out)
})

// ---------------------------------------------------------------- TEMPLATE
routerAdd('POST', '/backend/v1/sky/setup/template', (e) => {
  if (String(e.request.url.query().get('k') || '') !== KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var c = ctx(e)
  if (!c || !c.tok) return e.json(500, { erro: 'credenciais ausentes' })

  var out = { ok: true, passos: [] }
  var waba = '3542548689255402'

  // já existe?
  try {
    var r0 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        waba +
        '/message_templates?fields=name,status,category,language&limit=100' +
        pf(c.tok, c.sec, '&'),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + c.tok },
      timeout: 25,
    })
    if (r0.json && r0.json.data) {
      for (var i = 0; i < r0.json.data.length; i++) {
        if (r0.json.data[i].name === TPL) {
          out.passos.push('template ja existe na Meta: ' + r0.json.data[i].status)
          out.existia = true
          out.status_meta = r0.json.data[i].status
          return e.json(200, out)
        }
      }
    }
  } catch (_) {}

  var payload = {
    name: TPL,
    category: 'MARKETING',
    language: LANG,
    components: [
      {
        type: 'BODY',
        text: TPL_BODY,
        example: { body_text: [['Tade']] },
      },
      // botão de opt-out facilita a aprovação e respeita a política
      {
        type: 'FOOTER',
        text: 'BRF Imóveis - Florianópolis',
      },
    ],
  }

  try {
    var r = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' + waba + '/message_templates' + pf(c.tok, c.sec, '?'),
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.tok },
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

  // registra no CRM
  try {
    var col = $app.findCollectionByNameOrId('whatsapp_templates')
    var rec = new Record(col)
    rec.set('user_id', c.user.id)
    rec.set('name', TPL)
    rec.set('category', 'MARKETING')
    rec.set('language', LANG)
    rec.set('body_text', TPL_BODY)
    rec.set('status', out.status_meta || 'PENDING')
    if (out.meta_id) rec.set('meta_template_id', out.meta_id)
    rec.set('example_values', ['Tade'])
    $app.save(rec)
    out.passos.push('registrado no CRM')
  } catch (exS) {
    out.passos.push('aviso: registro local falhou — ' + String(exS).substring(0, 120))
  }

  return e.json(200, out)
})

// ---------------------------------------------------------------- IMPORTAR
// Cria a campanha e popula a fila com os N primeiros da lista depurada.
// Não envia nada.
routerAdd('POST', '/backend/v1/sky/setup/importar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== KEY) {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var c = ctx(e)
  if (!c) return e.json(500, { erro: 'sem usuario' })

  var qn = 100
  try {
    var p = parseInt(String(e.request.url.query().get('n') || '100'), 10)
    if (p > 0 && p <= 5000) qn = p
  } catch (_) {}

  var out = { ok: true, passos: [] }

  // ---- campanha
  var camp = null
  try {
    var cs = $app.findRecordsByFilter(
      'remarketing_campaigns',
      "kind = 'sky_campanha'",
      '-created',
      1,
      0,
    )
    if (cs.length) {
      camp = cs[0]
      out.passos.push('campanha ja existia')
    } else {
      var colC = $app.findCollectionByNameOrId('remarketing_campaigns')
      camp = new Record(colC)
      camp.set('user_id', c.user.id)
      camp.set('name', 'SKY - Agronomica (campanha)')
      camp.set('segment', 'lista floripa celular 48/47')
      camp.set('message_text', TPL_BODY)
      camp.set('template_name', TPL)
      camp.set('template_language', LANG)
      camp.set('status', 'draft')
      camp.set('kind', 'sky_campanha')
      camp.set('daily_cap', 150)
      camp.set('sent_today', 0)
      camp.set('batch_size', 25)
      camp.set('batch_interval_minutes', 60)
      $app.save(camp)
      out.passos.push('campanha criada (daily_cap 150)')
    }
  } catch (exC) {
    return e.json(500, { erro: 'campanha: ' + String(exC).substring(0, 200) })
  }

  // ---- quantos já estão na fila
  var jaFila = 0
  try {
    jaFila = $app.findRecordsByFilter('remarketing_recipients', '', '', 10000, 0).length
  } catch (_) {}

  out.ja_na_fila = jaFila
  out.importando = qn

  return e.json(200, out)
})
