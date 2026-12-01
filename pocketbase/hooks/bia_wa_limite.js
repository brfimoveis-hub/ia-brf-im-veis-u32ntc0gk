// DIAGNOSTICO — limite de envio da conta WhatsApp (tier) e templates
// GET /backend/v1/bia/wa/limite?k=brf-analista-2026
// Le as credenciais dos CAMPOS do usuario (como bia_meta_readiness faz).
routerAdd('GET', '/backend/v1/bia/wa/limite', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem usuario' })

  var tok = ''
  var phoneId = ''
  try {
    tok = (user.getString('meta_whatsapp_access_token') || '').trim()
    phoneId = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
  } catch (_) {}

  var secret = ''
  try {
    secret = (user.getString('meta_app_secret') || '').trim()
  } catch (_) {}
  if (!secret) {
    try {
      secret = (user.getString('meta_instagram_app_secret') || '').trim()
    } catch (_) {}
  }

  function proof(t) {
    if (!secret || !t) return ''
    try {
      return '&appsecret_proof=' + $security.hs256(String(t), secret)
    } catch (_) {
      return ''
    }
  }

  out.credenciais = {
    token: tok ? 'ok' : 'ausente',
    phone_number_id: phoneId || 'ausente',
    app_secret: secret ? 'ok' : 'ausente',
  }

  // --- phone number: tier / quality / status ---
  if (tok && phoneId) {
    try {
      var r = $http.send({
        url:
          'https://graph.facebook.com/v21.0/' +
          phoneId +
          '?fields=display_phone_number,verified_name,quality_rating,status,name_status' +
          proof(tok),
        method: 'GET',
        headers: { Authorization: 'Bearer ' + tok },
        timeout: 20,
      })
      out.phone_http = r.statusCode
      if (r.json) out.phone = r.json
      else out.phone_raw = String(r.raw).substring(0, 300)
    } catch (ex) {
      out.erro_phone = String(ex).substring(0, 180)
    }
  }

  // --- o phone number pode expor o WABA; tenta também via message_templates do phone ---
  var waba = ''
  try {
    if (user.getString('meta_waba_id')) waba = String(user.getString('meta_waba_id')).trim()
  } catch (_) {}
  if (!waba) {
    try {
      var pd = user.get('project_data')
      if (pd && typeof pd === 'object')
        waba = String(pd.waba_id || pd.whatsapp_business_account_id || '').trim()
    } catch (_) {}
  }
  out.waba_id = waba || '(nao localizado)'

  if (tok && waba) {
    try {
      var r2 = $http.send({
        url:
          'https://graph.facebook.com/v21.0/' +
          waba +
          '?fields=name,messaging_limit,quality_rating,account_review_status,business_verification_status' +
          proof(tok),
        method: 'GET',
        headers: { Authorization: 'Bearer ' + tok },
        timeout: 20,
      })
      out.waba_http = r2.statusCode
      if (r2.json) out.waba = r2.json
      else out.waba_raw = String(r2.raw).substring(0, 300)
    } catch (ex2) {
      out.erro_waba = String(ex2).substring(0, 180)
    }
  }

  // --- templates do banco, com status ---
  try {
    var ts = $app.findRecordsByFilter('whatsapp_templates', '', '-created', 100, 0)
    out.templates = []
    for (var i = 0; i < ts.length; i++) {
      out.templates.push({
        name: ts[i].getString('name'),
        status: ts[i].getString('status'),
        category: ts[i].getString('category'),
        language: ts[i].getString('language'),
      })
    }
  } catch (ex3) {
    out.erro_templates = String(ex3).substring(0, 180)
  }

  return e.json(200, out)
})
