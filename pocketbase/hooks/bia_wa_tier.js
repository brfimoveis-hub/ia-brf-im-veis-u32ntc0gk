// TIER DE ENVIO DA CONTA WHATSAPP + template novo do SKY
// GET  /backend/v1/bia/wa/tier?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/wa/tier', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, passos: [] }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem usuario' })

  var tok = (user.getString('meta_whatsapp_access_token') || '').trim()
  var phoneId = (user.getString('meta_whatsapp_phone_number_id') || '').trim()
  var secret = ''
  try {
    secret = (user.getString('meta_app_secret') || '').trim()
  } catch (_) {}
  function proof(t) {
    if (!secret || !t) return ''
    try {
      return '&appsecret_proof=' + $security.hs256(String(t), secret)
    } catch (_) {
      return ''
    }
  }

  // 1) descobre o WABA: campos possiveis no phone, e depois subscribed_apps
  var cands = []
  try {
    var r0 = $http.send({
      url: 'https://graph.facebook.com/v21.0/me?fields=id,name' + proof(tok),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 20,
    })
    out.me = r0.json || String(r0.raw).substring(0, 200)
    out.me_http = r0.statusCode
  } catch (ex0) {
    out.erro_me = String(ex0).substring(0, 160)
  }

  try {
    var r1 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        phoneId +
        '?fields=display_phone_number,quality_rating,status,whatsapp_business_account,platform_type,throughput' +
        proof(tok),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 20,
    })
    if (r1.json) {
      out.phone_full = r1.json
      var wb = r1.json.whatsapp_business_account
      if (wb && wb.id) cands.push(wb.id)
    }
  } catch (ex1) {
    out.erro_phone_full = String(ex1).substring(0, 160)
  }

  // 2) tenta listar os WABAs do usuario da base
  var wabaId = cands.length ? cands[0] : ''
  if (!wabaId) {
    var pd = null
    try {
      pd = user.get('project_data')
    } catch (_) {}
    if (pd && typeof pd === 'object' && pd.waba_id) wabaId = String(pd.waba_id)
  }
  // historico: 3542548689255402 apareceu em relatorio anterior
  if (!wabaId) wabaId = '3542548689255402'
  out.waba_usado = wabaId

  try {
    var r2 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        wabaId +
        '?fields=name,messaging_limit,quality_rating,account_review_status,business_verification_status,timezone_id,currency' +
        proof(tok),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 20,
    })
    out.waba_http = r2.statusCode
    out.waba = r2.json || String(r2.raw).substring(0, 300)
  } catch (ex2) {
    out.erro_waba = String(ex2).substring(0, 160)
  }

  // 2.b) o limite de mensagens costuma estar NO NUMERO, com outro nome de campo
  try {
    var tentativas = [
      'messaging_limit',
      'messaging_limit_tier',
      'throughput',
      'quality_rating',
      'name_status',
      'platform_type',
      'eligibility_for_authentication',
    ]
    out.limites = {}
    for (var ti = 0; ti < tentativas.length; ti++) {
      var f = tentativas[ti]
      try {
        var rr = $http.send({
          url: 'https://graph.facebook.com/v21.0/' + phoneId + '?fields=' + f + proof(tok),
          method: 'GET',
          headers: { Authorization: 'Bearer ' + tok },
          timeout: 15,
        })
        if (rr.json && !rr.json.error) out.limites[f] = rr.json[f]
        else
          out.limites[f] =
            'erro: ' +
            String((rr.json && rr.json.error && rr.json.error.message) || '').substring(0, 70)
      } catch (_e) {
        out.limites[f] = 'falha'
      }
    }
  } catch (_) {}

  // 3) templates direto da Meta (status real)
  try {
    var r3 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        wabaId +
        '/message_templates?fields=name,status,category,language,quality_score,rejected_reason&limit=50' +
        proof(tok),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 25,
    })
    out.templates_http = r3.statusCode
    if (r3.json && r3.json.data) {
      out.templates_meta = r3.json.data.map(function (t) {
        return {
          name: t.name,
          status: t.status,
          category: t.category,
          language: t.language,
          motivo: t.rejected_reason || '',
        }
      })
    } else {
      out.templates_raw = String(r3.raw).substring(0, 300)
    }
  } catch (ex3) {
    out.erro_templates = String(ex3).substring(0, 160)
  }

  return e.json(200, out)
})
