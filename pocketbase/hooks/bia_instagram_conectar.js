/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// CONECTAR O INSTAGRAM — troca o token curto por token de Página permanente
// Rota: GET  /backend/v1/bia/instagram/conectar  -> mostra o formulário
//       POST /backend/v1/bia/instagram/conectar  -> troca e grava
//
// POR QUE (07/12/2026)
// O "Generate Access Token" do Graph API Explorer devolve um token de USUÁRIO
// de curta duração (~1 a 2 horas). Publicar no Instagram exige um token de
// PÁGINA, que não expira. O caminho correto é:
//   1) user token curto  -> /oauth/access_token (long-lived, ~60 dias)
//   2) long-lived        -> /me/accounts (page access token, não expira)
//   3) page             -> /{page}/?fields=instagram_business_account
//
// ⚠️ REGRA DO JSVM (corrigida em 12/12/2026): nenhuma função ou variável de
// TOPO. O PocketBase executa cada callback em um pool separado e o QA recusa
// publicar o projeto inteiro quando encontra. Era o caso da `_formConectar`,
// que travou a publicação da versão 0.0.1969. Cada handler agora monta o seu
// HTML inline.
//
// SEGURANÇA: o token é digitado no SEU navegador e vai direto para este pod.
// Não passa pelo chat, não fica no histórico, não é gravado em log.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/instagram/conectar', (e) => {
  return e.html(
    200,
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conectar Instagram</title>' +
      '<style>' +
      'body{font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#18181b}' +
      'h1{font-size:20px;margin:0 0 6px}p.s{color:#71717a;font-size:13px;margin:0 0 20px}' +
      'label{display:block;font-size:13px;font-weight:600;margin:18px 0 6px}' +
      'textarea,input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #d4d4d8;border-radius:8px;font-family:ui-monospace,monospace;font-size:12px}' +
      'textarea{height:120px;resize:vertical}' +
      'button{margin-top:20px;width:100%;padding:14px;background:#0f172a;color:#fff;border:0;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer}' +
      '</style>' +
      '<h1>Conectar o Instagram</h1>' +
      '<p class="s">Cole aqui o token do Graph API Explorer. Ele é trocado por um token permanente e não fica no histórico do chat.</p>' +
      '<form method="POST" action="/backend/v1/bia/instagram/conectar">' +
      '<label>Token de acesso (começa com EAA...)</label>' +
      '<textarea name="token" required placeholder="EAAxxxxxxxxx..."></textarea>' +
      '<label>ID da Página do Facebook</label>' +
      '<input name="page_id" value="1401557100168686">' +
      '<button type="submit">Conectar</button>' +
      '</form>' +
      '<p class="s" style="margin-top:18px">O token é usado uma vez para gerar o token permanente da Página. Não é gravado em log.</p>' +
      '</html>',
  )
})

routerAdd('POST', '/backend/v1/bia/instagram/conectar', (e) => {
  // monta o formulário de novo com o aviso — inline, sem função de topo
  function formCom(msg, cor) {
    var aviso = msg
      ? '<div class="av" style="background:' +
        (cor || '#fee2e2') +
        ';padding:12px;border-radius:8px;font-size:13px;margin-bottom:16px;line-height:1.5">' +
        msg +
        '</div>'
      : ''
    return (
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conectar Instagram</title>' +
      '<style>' +
      'body{font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#18181b}' +
      'h1{font-size:20px;margin:0 0 6px}p.s{color:#71717a;font-size:13px;margin:0 0 20px}' +
      'label{display:block;font-size:13px;font-weight:600;margin:18px 0 6px}' +
      'textarea,input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #d4d4d8;border-radius:8px;font-family:ui-monospace,monospace;font-size:12px}' +
      'textarea{height:120px;resize:vertical}' +
      'button{margin-top:20px;width:100%;padding:14px;background:#0f172a;color:#fff;border:0;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer}' +
      '.av{padding:12px;border-radius:8px;font-size:13px;margin-bottom:8px;line-height:1.5}' +
      '</style>' +
      '<h1>Conectar o Instagram</h1>' +
      '<p class="s">Cole o token do Graph API Explorer. Ele é trocado por um token permanente e não fica no histórico do chat.</p>' +
      aviso +
      '<form method="POST" action="/backend/v1/bia/instagram/conectar">' +
      '<label>Token de acesso (começa com EAA...)</label>' +
      '<textarea name="token" required placeholder="EAAxxxxxxxxx..."></textarea>' +
      '<label>ID da Página do Facebook</label>' +
      '<input name="page_id" value="1401557100168686">' +
      '<button type="submit">Conectar</button>' +
      '</form></html>'
    )
  }

  var linhas = []
  function log(nome, ok, detalhe) {
    linhas.push(
      '<div class="av" style="background:' +
        (ok ? '#dcfce7' : '#fee2e2') +
        '"><b>' +
        nome +
        '</b> — ' +
        String(detalhe).substring(0, 220) +
        '</div>',
    )
  }

  try {
    var body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {}

    var tokenCurto = String(body.token || '').trim()
    var pageId = String(body.page_id || '').trim() || '1401557100168686'

    if (!tokenCurto) return e.html(400, formCom('Cole o token.'))

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length > 0) user = us[0]
    } catch (_) {}
    if (!user) return e.html(400, formCom('Usuário não encontrado.'))

    var appId = String(user.getString('meta_app_id') || '').trim()
    var appSecret = String(user.getString('meta_app_secret') || '').trim()
    if (!appId || !appSecret) return e.html(400, formCom('App ID ou App Secret ausente no CRM.'))

    // 1) token longo (60 dias)
    var tokenLongo = tokenCurto
    try {
      var r1 = $http.send({
        url:
          'https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token' +
          '&client_id=' +
          encodeURIComponent(appId) +
          '&client_secret=' +
          encodeURIComponent(appSecret) +
          '&fb_exchange_token=' +
          encodeURIComponent(tokenCurto),
        method: 'GET',
        timeout: 25,
      })
      if (r1 && r1.statusCode === 200 && r1.json && r1.json.access_token) {
        tokenLongo = String(r1.json.access_token)
        log('Token de longa duração', true, 'gerado (~60 dias)')
      } else {
        var e1 = ''
        try {
          e1 = String(r1.json.error.message || '')
        } catch (_) {}
        log('Token de longa duração', false, 'nao gerado: ' + e1 + ' — uso o token curto')
      }
    } catch (err1) {
      log('Token de longa duração', false, String(err1).substring(0, 120))
    }

    // 2) token da PÁGINA
    var pageToken = ''
    var pageNome = ''
    try {
      var r2 = $http.send({
        url:
          'https://graph.facebook.com/v22.0/me/accounts?access_token=' +
          encodeURIComponent(tokenLongo),
        method: 'GET',
        timeout: 25,
      })
      if (r2 && r2.statusCode === 200 && r2.json && r2.json.data) {
        var paginas = r2.json.data
        log('Páginas encontradas', paginas.length > 0, paginas.length + ' página(s)')
        for (var i = 0; i < paginas.length; i++) {
          if (String(paginas[i].id) === String(pageId)) {
            pageToken = String(paginas[i].access_token || '')
            pageNome = String(paginas[i].name || '')
            break
          }
        }
        if (!pageToken && paginas.length > 0) {
          pageToken = String(paginas[0].access_token || '')
          pageNome = String(paginas[0].name || '')
          pageId = String(paginas[0].id || pageId)
          log('Página escolhida', true, 'usei a primeira: ' + pageNome)
        }
      } else {
        var e2 = ''
        try {
          e2 = String(r2.json.error.message || '')
        } catch (_) {}
        log('Páginas', false, e2)
      }
    } catch (err2) {
      log('Páginas', false, String(err2).substring(0, 120))
    }

    if (!pageToken) {
      return e.html(
        400,
        formCom(
          linhas.join('') +
            '<div class="av" style="background:#fee2e2">Não consegui obter o token da Página. Confira se você é administrador da Página BRF Imóveis.</div>',
        ),
      )
    }
    log('Token da Página', true, 'obtido' + (pageNome ? ' (' + pageNome + ')' : ''))

    // 3) conta do Instagram ligada à Página
    var igBizId = ''
    var igUser = ''
    try {
      var r3 = $http.send({
        url:
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(pageId) +
          '?fields=instagram_business_account{id,username}&access_token=' +
          encodeURIComponent(pageToken),
        method: 'GET',
        timeout: 25,
      })
      if (r3 && r3.statusCode === 200 && r3.json && r3.json.instagram_business_account) {
        igBizId = String(r3.json.instagram_business_account.id || '')
        igUser = String(r3.json.instagram_business_account.username || '')
        log('Instagram vinculado', !!igBizId, '@' + igUser + ' (id ' + igBizId + ')')
      } else {
        log('Instagram vinculado', false, 'nao encontrado na Página')
      }
    } catch (err3) {
      log('Instagram vinculado', false, String(err3).substring(0, 120))
    }

    // 4) TESTE REAL: cota de publicação
    var podePublicar = false
    if (igBizId) {
      try {
        var r4 = $http.send({
          url:
            'https://graph.facebook.com/v22.0/' +
            encodeURIComponent(igBizId) +
            '/content_publishing_limit?fields=quota_usage,config&access_token=' +
            encodeURIComponent(pageToken) +
            '&appsecret_proof=' +
            $security.hs256(pageToken, appSecret),
          method: 'GET',
          timeout: 25,
        })
        if (r4 && r4.statusCode === 200 && r4.json && r4.json.data && r4.json.data[0]) {
          var d0 = r4.json.data[0]
          podePublicar = true
          log(
            'Cota de publicação',
            true,
            'usado ' +
              d0.quota_usage +
              ' de ' +
              (d0.config ? d0.config.quota_total : '?') +
              ' em 24h',
          )
        } else {
          var e4 = ''
          try {
            e4 = String(r4.json.error.message || '')
          } catch (_) {}
          log('Cota de publicação', false, e4)
        }
      } catch (err4) {
        log('Cota de publicação', false, String(err4).substring(0, 120))
      }
    }

    // gravar
    try {
      user.set('meta_instagram_page_token', pageToken)
      user.set('meta_page_access_token', pageToken)
      user.set('meta_instagram_user_token', tokenLongo)
      if (igBizId) user.set('meta_instagram_business_id', igBizId)
      if (igUser) user.set('instagram_username', igUser)
      user.set('meta_token_status', 'active')
      $app.saveNoValidate(user)
      log('Gravado no CRM', true, 'token da Página salvo')
    } catch (errS) {
      log('Gravado no CRM', false, String(errS).substring(0, 160))
    }

    // relê para provar
    try {
      var u2 = $app.findRecordById('users', user.id)
      var conf = String(u2.getString('meta_instagram_page_token') || '')
      log(
        'Confirmado no banco',
        !!conf,
        conf ? 'token presente (' + conf.length + ' chars)' : 'VAZIO',
      )
    } catch (_) {}

    return e.html(
      200,
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conectado</title>' +
        '<style>body{font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#18181b}' +
        'h1{font-size:20px}.av{padding:12px;border-radius:8px;font-size:13px;margin-bottom:8px;line-height:1.5}' +
        'a{display:block;margin-top:20px;text-align:center;padding:14px;background:#0f172a;color:#fff;border-radius:8px;text-decoration:none;font-weight:600}</style>' +
        '<h1>' +
        (podePublicar
          ? '✅ Instagram conectado e PRONTO para publicar'
          : '⚠️ Conectado, mas ainda falta algo') +
        '</h1>' +
        linhas.join('') +
        '<a href="/backend/v1/bia/instagram/conectar">Voltar</a></html>',
    )
  } catch (fatal) {
    return e.html(400, formCom('Erro: ' + String(fatal).substring(0, 200)))
  }
})
