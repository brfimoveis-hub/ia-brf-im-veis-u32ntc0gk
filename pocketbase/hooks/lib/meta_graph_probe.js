// Lib única para chamadas Graph API com appsecret_proof (v0.0.1888+)
// Padrão provado no projeto (v0.0.1455, ~40 hooks):
//   proof = $security.hs256(String(token), String(appSecret)) → hex minúsculo
//   anexado como ?appsecret_proof=... ou &appsecret_proof=... (joiner correto!)
// Cadeia de app_secret: users.meta_app_secret → meta_instagram_app_secret → env META_APP_SECRET.
//
// Uso:
//   const { graphFetch, resolveAppSecret } = require('lib/meta_graph_probe.js')
//   const res = graphFetch('/v21.0/' + phoneId + '?fields=status', { token, appSecret })
//   // → resposta de $http.send, ou { statusCode: 0, json: { error: {...} } } quando não chamou
//
// ATENÇÃO: quando o token é um app-access-token composto (appId|appSecret),
// o proof deve ser HMAC DESE token composto — passe o token composto em `token`.

// Resolve o app_secret na cadeia consagrada do projeto.
function resolveAppSecret(userRecord) {
  let secret = ''
  try {
    secret = (userRecord ? userRecord.getString('meta_app_secret') : '') || ''
    secret = String(secret).trim()
    if (!secret && userRecord) {
      secret = (userRecord.getString('meta_instagram_app_secret') || '').trim()
    }
    if (!secret) {
      secret = String($os.getenv('META_APP_SECRET') || '').trim()
    }
  } catch (err) {
    console.error('[GRAPH] Falha ao carregar app_secret: ' + (err.message || String(err)))
    secret = ''
  }
  return secret
}

// Calcula o sufixo de query com o proof, respeitando o joiner (? vs &).
function proofSuffix(pathWithQuery, token, appSecret) {
  if (!appSecret || !token) {
    console.error(
      '[GRAPH] app_secret vazio — chamada Graph API bloqueada (app exige appsecret_proof).',
    )
    return { ok: false, suffix: '' }
  }
  const proof = $security.hs256(String(token), String(appSecret))
  const joiner = String(pathWithQuery || '').indexOf('?') !== -1 ? '&' : '?'
  return { ok: true, suffix: joiner + 'appsecret_proof=' + proof }
}

// Função única de chamada Graph API com proof.
// path: começa com '/' e PODE já conter query ('?fields=...' ou '?...&limit=100')
// opts: { method, token, body, headers, timeout, version }
function graphFetch(path, opts) {
  const o = opts || {}
  const method = (o.method || 'GET').toUpperCase()
  const version = o.version || 'v21.0'
  const token = String(o.token || '').trim()
  const appSecret = String(o.appSecret || '').trim()

  if (!token) {
    console.error('[GRAPH] token vazio — chamada não enviada: ' + path)
    return { statusCode: 0, json: { error: { code: 0, message: 'Token ausente' } } }
  }

  // Se o path já tem versão (/v21.0/...), respeita; senão prefixa.
  let apiPath = String(path || '/')
  if (apiPath.indexOf('/v') !== 0 && apiPath.indexOf('debug_token') !== 0) {
    apiPath = '/' + version + (apiPath.indexOf('/') === 0 ? apiPath : '/' + apiPath)
  }

  const proof = proofSuffix(apiPath, token, appSecret)
  if (!proof.ok) {
    return {
      statusCode: 0,
      json: {
        error: { code: 0, message: 'app_secret ausente: chamada Graph API bloqueada pela lib' },
      },
    }
  }

  const url = 'https://graph.facebook.com' + apiPath + proof.suffix
  const headers = o.headers || {}
  if (!headers.Authorization) headers.Authorization = 'Bearer ' + token

  try {
    const res = $http.send({
      url: url,
      method: method,
      headers: headers,
      body: o.body !== undefined && o.body !== null ? o.body : undefined,
      timeout: o.timeout || 20,
    })
    if (res.statusCode >= 400) {
      let errCode = 0
      let errMsg = ''
      try {
        const j = res.json || {}
        errCode = j.error && j.error.code ? j.error.code : 0
        errMsg = j.error && j.error.message ? j.error.message : ''
      } catch (_) {}
      console.error(
        '[GRAPH] ' +
          method +
          ' ' +
          apiPath +
          ' → HTTP ' +
          res.statusCode +
          ' code=' +
          errCode +
          ' msg=' +
          errMsg,
      )
    }
    return res
  } catch (err) {
    console.error('[GRAPH] Exceção ' + method + ' ' + apiPath + ': ' + (err.message || String(err)))
    return {
      statusCode: 0,
      json: { error: { code: 0, message: 'Falha de rede: ' + (err.message || String(err)) } },
    }
  }
}

module.exports = { graphFetch, resolveAppSecret, proofSuffix }
