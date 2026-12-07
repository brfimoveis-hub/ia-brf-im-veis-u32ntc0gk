/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// ESTADO DO POSTADOR DO INSTAGRAM — diagnóstico com chave (sem login no CRM)
// Rota: GET /backend/v1/bia/instagram/estado?k=brf-analista-2026
//
// POR QUE (07/12/2026)
// A estrutura de publicação JÁ EXISTE no projeto: `instagram_scheduled_posts.js`
// publica de verdade (container /media -> /media_publish -> permalink), e
// `on_scheduled_post_spacing.js` impõe intervalo mínimo entre posts. Mas a rota
// de status (`/posts/instagram_status`) exige login do CRM, então eu não
// conseguia medir daqui se a conexão está viva.
//
// Esta rota responde: dá para publicar automaticamente hoje? O que falta?
// NÃO publica nada. Só lê credencial e tenta um GET inofensivo na Meta.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/instagram/estado', (e) => {
  var out = { ok: false, medido_em: new Date().toISOString() }
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length > 0) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var igBizId = String(user.getString('meta_instagram_business_id') || '').trim()
    var igUser = String(user.getString('meta_instagram_user_token') || '').trim()
    var pageTok = String(
      user.getString('meta_instagram_page_token') || user.getString('meta_page_access_token') || '',
    ).trim()
    var tokenStatus = String(user.getString('meta_token_status') || '').trim()
    var username = String(user.getString('instagram_username') || '').trim()
    var pageId = String(user.getString('meta_messenger_page_id') || '').trim()
    var appSecret = ''
    try {
      appSecret =
        String(user.getString('meta_instagram_app_secret') || '').trim() ||
        String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}

    var token = pageTok || igUser

    out.credencial = {
      instagram_business_id: igBizId || '(vazio)',
      tem_token: !!token,
      origem_token: pageTok ? 'page_access_token' : igUser ? 'instagram_user_token' : 'nenhum',
      token_status: tokenStatus || '(nao informado)',
      username: username || '(vazio)',
      page_id: pageId || '(vazio)',
      tem_app_secret: !!appSecret,
    }

    // sem token ou sem id: já sabe o veredito sem chamar a Meta
    if (!token || !igBizId) {
      out.ok = true
      out.pode_publicar = false
      out.motivo = !igBizId
        ? 'Conta profissional do Instagram nao vinculada a Pagina no Meta Business Suite'
        : 'Token de acesso ausente'
      return e.json(200, out)
    }

    // chamada INOFENSIVA: só lê o perfil. Nao publica nada.
    var url =
      'https://graph.facebook.com/v22.0/' +
      encodeURIComponent(igBizId) +
      '?fields=username,id,followers_count,media_count' +
      (appSecret ? '&appsecret_proof=' + $security.hs256(String(token), appSecret) : '') +
      '&access_token=' +
      encodeURIComponent(token)

    var res = null
    try {
      res = $http.send({ url: url, method: 'GET', timeout: 20 })
    } catch (errR) {
      out.ok = true
      out.pode_publicar = false
      out.motivo = 'Falha de rede ao consultar a Meta: ' + String(errR).substring(0, 160)
      return e.json(200, out)
    }

    out.meta_http = res ? res.statusCode : null

    if (res && res.statusCode === 200 && res.json) {
      out.ok = true
      out.pode_publicar = tokenStatus !== 'expired'
      out.conta = {
        username: res.json.username || '',
        followers: res.json.followers_count,
        media_count: res.json.media_count,
      }

      // LIMITE REAL DA CONTA: o unico numero que vale e o que a Meta responde.
      // A doc da Meta se contradiz (50 numa pagina, 100 noutra); medir aqui.
      var limite = null
      try {
        var lurl =
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(igBizId) +
          '/content_publishing_limit?fields=quota_usage,config' +
          (appSecret ? '&appsecret_proof=' + $security.hs256(String(token), appSecret) : '') +
          '&access_token=' +
          encodeURIComponent(token)
        var lres = $http.send({ url: lurl, method: 'GET', timeout: 20 })
        if (lres && lres.statusCode === 200 && lres.json && lres.json.data && lres.json.data[0]) {
          var d0 = lres.json.data[0]
          limite = {
            usado_24h: d0.quota_usage,
            teto_24h: d0.config ? d0.config.quota_total : null,
            janela_segundos: d0.config ? d0.config.quota_duration : null,
          }
          if (limite.teto_24h) {
            limite.posts_por_hora_possivel = Math.floor(limite.teto_24h / 24)
            limite.a_cada_30min_cabe = limite.teto_24h >= 48
          }
        } else {
          limite = {
            erro: 'limite nao informado pela Meta (HTTP ' + (lres ? lres.statusCode : '?') + ')',
            resposta_meta:
              lres && lres.json && lres.json.error
                ? {
                    codigo: lres.json.error.code,
                    mensagem: String(lres.json.error.message || '').substring(0, 240),
                  }
                : String(lres ? lres.body : '').substring(0, 240),
          }
        }
      } catch (errL) {
        limite = { erro: String(errL).substring(0, 140) }
      }
      out.limite_publicacao = limite

      out.motivo = out.pode_publicar
        ? 'Credencial valida: publicacao automatica habilitada'
        : 'Token marcado como expirado no CRM — renovar'
      return e.json(200, out)
    }

    // erro da Meta: traduz o codigo mais comum
    var cod = 0
    var msg = ''
    try {
      cod = (res.json && res.json.error && res.json.error.code) || 0
      msg = (res.json && res.json.error && res.json.error.message) || ''
    } catch (_) {}

    out.ok = true
    out.pode_publicar = false
    out.erro_meta = { codigo: cod, mensagem: String(msg).substring(0, 220) }
    out.motivo =
      cod === 190
        ? 'Token expirado ou revogado (code 190) — renovar no Meta Business Suite'
        : cod === 100
          ? 'ID ou parametro invalido (code 100)'
          : 'A Meta recusou a consulta'
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
