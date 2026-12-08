// ============================================================================
// FUNÇÃO ÚNICA DE CHAMADA À GRAPH API COM appsecret_proof
// (ordem do dono Mauro, 08/12/2026 — correção definitiva do code=100
// "API calls from the server require an appsecret_proof argument")
//
// REGRA INVIOLÁVEL (JSVM PocketBase): hooks NÃO compartilham escopo e NÃO
// existe require entre hooks. Este arquivo NÃO é importável — é a definição
// canônica. Cada hook que chamar graph.facebook.com COPIA estas funções
// (mesmo padrão já provado em bia_rules_registry.js e bia_instruction_source.js).
//
// PROOF: appsecret_proof = HMAC-SHA256(access_token, app_secret) em hex
// minúsculo. O JSVM expõe $security.hs256(text, secret) que, por definição do
// PocketBase (tools/security/crypto.go), já devolve exatamente isso:
//   func HS256(text, secret string) string { hmac sha256; return fmt.Sprintf("%x", ...) }
// (fmt %x = hex minúsculo). Mesma primitiva já usada em produção pelos hooks
// de Instagram/lead/templates que respondem 200.
//
// VALIDAÇÃO (ordem do dono): se app_secret estiver vazio, logar erro claro no
// stream hooks e NÃO chamar a API às cegas — graphFetch devolve null.
// ============================================================================

var __META_GRAPH_VERSION = 'v21.0'

// HMAC-SHA256(token, app_secret) em hex minúsculo — a primitiva do PocketBase
// já devolve o formato exato que a Meta exige. Prova: pocketbase
// tools/security/crypto.go HS256() usa fmt.Sprintf("%x", h.Sum(nil)).
function metaAppsecretProof(access_token, app_secret) {
  var token = String(access_token || '')
  var secret = String(app_secret || '')
  if (!token || !secret) return ''
  try {
    return String($security.hs256(token, secret))
  } catch (e) {
    console.error('[GRAPH_FETCH] Falha ao gerar appsecret_proof: ' + String(e))
    return ''
  }
}

// Lê o app_secret do usuário dono (mesma origem usada pelos hooks de Instagram:
// users.meta_app_secret do primeiro user, app 2442476629610638).
function getMetaAppSecret(db) {
  var database = db || $app
  try {
    var users = database.findRecordsByFilter('users', "meta_app_secret != ''", '-updated', 1, 0)
    if (users && users.length > 0) {
      var s = users[0].getString('meta_app_secret') || ''
      if (String(s).trim()) return String(s).trim()
    }
  } catch (_) {}
  try {
    var users2 = database.findRecordsByFilter(
      'users',
      "meta_instagram_app_secret != ''",
      '-updated',
      1,
      0,
    )
    if (users2 && users2.length > 0) {
      var s2 = users2[0].getString('meta_instagram_app_secret') || ''
      if (String(s2).trim()) return String(s2).trim()
    }
  } catch (_) {}
  return ''
}

// ---------------------------------------------------------------------------
// FUNÇÃO ÚNICA: graphFetch(path, params, token, options)
//   path    -> ex.: 'v21.0/123456/messages' (com ou sem versão)
//   params  -> objeto de query (access_token e appsecret_proof são automáticos)
//   token   -> access token da chamada (user, page ou system user)
//   options -> { method: 'GET'|'POST', body: objeto JS, timeout: segundos }
// Retorna a resposta crua de $http.send ou null quando:
//   - app_secret vazio (erro claro logado no stream hooks — nunca chama às cegas)
//   - falha de rede/HTTP (logada)
// TODO ponto de graph.facebook.com passa por aqui (ordem do dono).
// ---------------------------------------------------------------------------
function graphFetch(path, params, token, options) {
  var opts = options || {}
  var method = String(opts.method || 'GET').toUpperCase()

  var appSecret = getMetaAppSecret($app)
  if (!appSecret) {
    console.error(
      '[GRAPH_FETCH] ERRO FATAL: app_secret vazio no banco (users.meta_app_secret). ' +
        'Chamada à Graph API ABORTADA — sem appsecret_proof a Meta recusa com code=100. ' +
        'Corrija o campo "Segredo do App do Instagram" no CRM antes de chamar a Meta.',
    )
    return null
  }

  var proof = metaAppsecretProof(token, appSecret)
  if (!proof) {
    console.error(
      '[GRAPH_FETCH] ERRO FATAL: não foi possível gerar appsecret_proof ' +
        '(token ou app_secret inválidos). Chamada ABORTADA.',
    )
    return null
  }

  // monta query string
  var qs = []
  var p = params || {}
  for (var k in p) {
    if (Object.prototype.hasOwnProperty.call(p, k) && p[k] !== undefined && p[k] !== null) {
      qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(p[k])))
    }
  }
  qs.push('access_token=' + encodeURIComponent(String(token || '')))
  qs.push('appsecret_proof=' + proof)

  var cleanPath = String(path || '').replace(/^https?:\/\/graph\.facebook\.com\//, '')
  if (!/^v\d+\.\d+\//.test(cleanPath)) cleanPath = __META_GRAPH_VERSION + '/' + cleanPath
  var url = 'https://graph.facebook.com/' + cleanPath + '?' + qs.join('&')

  var reqOpts = {
    url: url,
    method: method,
    timeout: opts.timeout || 20,
    headers: {
      Authorization: 'Bearer ' + String(token || ''),
      'Content-Type': 'application/json',
    },
  }
  if (opts.body !== undefined && opts.body !== null) {
    reqOpts.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)
  }

  try {
    var res = $http.send(reqOpts)
    // diagnóstico claro no stream hooks quando a Meta recusar
    if (res && res.statusCode >= 400) {
      try {
        var errObj = res.json && res.json.error ? res.json.error : {}
        console.warn(
          '[GRAPH_FETCH] Meta HTTP ' +
            res.statusCode +
            ' path=' +
            cleanPath +
            ' code=' +
            (errObj.code !== undefined ? errObj.code : 'none') +
            ' msg="' +
            (errObj.message || '') +
            '"',
        )
      } catch (_) {}
    }
    return res
  } catch (httpErr) {
    console.error('[GRAPH_FETCH] Falha HTTP: ' + String(httpErr) + ' path=' + cleanPath)
    return null
  }
}
