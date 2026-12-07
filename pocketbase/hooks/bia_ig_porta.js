/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// CONECTAR INSTAGRAM — formulário que usa a troca OFICIAL que já existe
// Rota: GET  /backend/v1/bia/ig/conectar  -> formulário (token não passa no chat)
//       POST /backend/v1/bia/ig/conectar  -> chama POST /instagram/oauth/exchange
//
// POR QUE (07/12/2026)
// O Mauro lembrou (com razão) que o Skip JÁ tem a troca que gera o token
// permanente: `instagram_oauth_exchange.js` -> POST /backend/v1/instagram/oauth/exchange.
// Essa rota faz:
//   token curto -> fb_exchange_token (60 dias) -> /me/accounts (page token,
//   que não expira) -> descobre instagram_business_account -> grava no CRM.
// Falta só uma PORTA para colar o token sem passar pelo histórico do chat.
//
// Esta rota é essa porta. Não reimplementa nada: repassa o token para a oficial.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/ig/conectar', (e) => {
  var html =
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Conectar Instagram</title>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>' +
    'body{font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:32px auto;padding:0 18px;color:#18181b}' +
    'h1{font-size:20px;margin:0 0 6px}p.s{color:#71717a;font-size:13px;margin:0 0 18px;line-height:1.5}' +
    'label{display:block;font-size:13px;font-weight:600;margin:16px 0 6px}' +
    'textarea,input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #d4d4d8;border-radius:8px;font-family:ui-monospace,monospace;font-size:12px}' +
    'textarea{height:110px;resize:vertical}' +
    'button{margin-top:18px;width:100%;padding:14px;background:#0f172a;color:#fff;border:0;border-radius:8px;font-size:15px;font-weight:600}' +
    '.warn{background:#fef9c3;padding:12px;border-radius:8px;font-size:13px;line-height:1.5}' +
    '</style>' +
    '<h1>Conectar o Instagram</h1>' +
    '<p class="s">Cole o token do Graph API Explorer. Ele vai direto para o servidor e é trocado pelo token permanente da Página — não fica no histórico do chat.</p>' +
    '<div class="warn">O token começa com <b>EAA</b> e é longo. Copie inteiro.</div>' +
    '<form method="POST" action="/backend/v1/bia/ig/conectar">' +
    '<label>Token de acesso</label>' +
    '<textarea name="token" required placeholder="EAA..."></textarea>' +
    '<button type="submit">Conectar</button>' +
    '</form>' +
    '</html>'
  return e.html(200, html)
})

routerAdd('POST', '/backend/v1/bia/ig/conectar', (e) => {
  try {
    var body = {}
    try {
      body = e.requestInfo().body || {}
    } catch (_) {}
    var token = String(body.token || '').trim()
    if (!token) {
      return e.html(
        400,
        '<h1>Token vazio</h1><p><a href="/backend/v1/bia/ig/conectar">Voltar</a></p>',
      )
    }

    // repassa para a troca OFICIAL do projeto (instagram_oauth_exchange.js)
    // No pod, chamamos por HTTP no próprio host.
    var porta = '127.0.0.1:8090'
    try {
      var env = String($os.getenv('PORT') || '')
      if (env) porta = '127.0.0.1:' + env
    } catch (_) {}

    var interno = 'http://' + porta + '/backend/v1/instagram/oauth/exchange'
    var resp = null
    var erro = ''
    try {
      resp = $http.send({
        url: interno,
        method: 'POST',
        timeout: 60,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: token, access_token: token, token: token }),
      })
    } catch (err1) {
      erro = String(err1).substring(0, 200)
    }

    var detalhe = ''
    var ok = false
    if (resp) {
      ok = resp.statusCode >= 200 && resp.statusCode < 300
      try {
        detalhe = JSON.stringify(resp.json).substring(0, 900)
      } catch (_) {
        detalhe = String(resp.body || '').substring(0, 900)
      }
    }

    var cor = ok ? '#dcfce7' : '#fee2e2'
    var html =
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Resultado</title>' +
      '<style>body{font-family:-apple-system,Segoe UI,sans-serif;max-width:620px;margin:32px auto;padding:0 18px}' +
      'h1{font-size:20px}.box{padding:14px;border-radius:8px;background:' +
      cor +
      ';font-size:13px;line-height:1.5;word-break:break-all;font-family:ui-monospace,monospace}' +
      'a{display:block;margin-top:18px;text-align:center;padding:14px;background:#0f172a;color:#fff;border-radius:8px;text-decoration:none;font-weight:600}</style>' +
      '<h1>' +
      (ok ? '✅ Enviado para a troca oficial' : '⚠️ A troca respondeu com erro') +
      '</h1>' +
      '<div class="box">' +
      (erro ? 'falha ao chamar a rota interna: ' + erro : detalhe || 'sem resposta') +
      '</div>' +
      '<a href="/backend/v1/bia/ig/conectar">Voltar</a>' +
      '</html>'
    return e.html(200, html)
  } catch (fatal) {
    return e.html(400, '<h1>Erro</h1><pre>' + String(fatal).substring(0, 400) + '</pre>')
  }
})
