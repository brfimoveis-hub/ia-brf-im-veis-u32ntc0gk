// DIAGNOSTICO — limite de envio da conta WhatsApp (tier) e templates
// GET /backend/v1/bia/wa/limite?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/wa/limite', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  var cfg = {}
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) {
      var pd = us[0].getString('project_data')
      if (pd) cfg = JSON.parse(String(pd))
    }
  } catch (_) {}

  var ph = String(cfg.phone_number_id || cfg.whatsapp_phone_number_id || '')
  var waba = String(cfg.waba_id || cfg.whatsapp_business_account_id || '')
  var tok = String(cfg.whatsapp_token || cfg.meta_access_token || '')
  var appsec = ''
  try {
    appsec = String($secrets.get('META_APP_SECRET') || '')
  } catch (_) {}
  out.config = {
    phone_number_id: ph ? '(definido)' : '(ausente)',
    waba_id: waba ? waba : '(ausente)',
    token: tok ? '(definido)' : '(ausente)',
    appsecret: appsec ? '(definido)' : '(ausente)',
  }

  // tier de conversas
  if (waba && tok) {
    try {
      var url =
        'https://graph.facebook.com/v21.0/' +
        waba +
        '?fields=name,messaging_limit,quality_rating,account_review_status,business_verification_status,currency&access_token=' +
        encodeURIComponent(tok)
      var r = $http.send({ url: url, method: 'GET', timeout: 30 })
      try {
        out.waba = JSON.parse(r.raw)
      } catch (_) {
        out.waba_raw = String(r.raw).substring(0, 400)
      }
      out.waba_status = r.statusCode
    } catch (ex1) {
      out.erro_waba = String(ex1).substring(0, 200)
    }
  }

  // limite por phone number
  if (ph && tok) {
    try {
      var url2 =
        'https://graph.facebook.com/v21.0/' +
        ph +
        '?fields=display_phone_number,verified_name,quality_rating,messaging_limit,throughput,status&access_token=' +
        encodeURIComponent(tok)
      var r2 = $http.send({ url: url2, method: 'GET', timeout: 30 })
      try {
        out.phone = JSON.parse(r2.raw)
      } catch (_) {
        out.phone_raw = String(r2.raw).substring(0, 400)
      }
      out.phone_status = r2.statusCode
    } catch (ex2) {
      out.erro_phone = String(ex2).substring(0, 200)
    }
  }

  // templates com status
  if (waba && tok) {
    try {
      var url3 =
        'https://graph.facebook.com/v21.0/' +
        waba +
        '/message_templates?fields=name,status,category,language,quality_score&limit=50&access_token=' +
        encodeURIComponent(tok)
      var r3 = $http.send({ url: url3, method: 'GET', timeout: 30 })
      var j3 = {}
      try {
        j3 = JSON.parse(r3.raw)
      } catch (_) {}
      out.templates = (j3.data || []).map(function (t) {
        return { name: t.name, status: t.status, category: t.category, language: t.language }
      })
    } catch (ex3) {
      out.erro_templates = String(ex3).substring(0, 200)
    }
  }

  return e.json(200, out)
})
