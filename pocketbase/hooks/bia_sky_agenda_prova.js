// PROVA DE PUBLICAÇÃO SEM PUBLICAR (10/12/2026, Vini) — v2
//
// GET /backend/v1/bia/sky/agenda/prova?k=...&i=1
//
// O fluxo do Instagram é em duas etapas:
//   1) POST /{ig}/media        -> cria o CONTAINER (a Meta baixa a imagem e
//                                 valida a legenda). NADA aparece no perfil.
//   2) POST /{ig}/media_publish -> publica de verdade.
//
// Esta rota faz SÓ a etapa 1. Se o container volta FINISHED, está provado que
// o token serve, o appsecret_proof está certo, a Meta consegue BAIXAR a foto
// pela URL e a legenda é aceita. O container expira sozinho e nunca vira post.
//
// ARMADILHA CORRIGIDA AQUI (v2): `record.get('image_urls')` neste JSVM devolve
// os BYTES do JSON. A v1 fazia `String(fotos[0])` e mandava "91" para a Meta,
// que respondia 400 "Only photo or video can be accepted as media type".
// O erro era da sonda, não do publicador.
routerAdd('GET', '/backend/v1/bia/sky/agenda/prova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var idx = parseInt(String(q.get('i') || '1'), 10)
    if (isNaN(idx) || idx < 1) idx = 1

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = ''
    try {
      token = String(user.getString('meta_instagram_page_token') || '').trim()
      if (!token) token = String(user.getString('meta_page_access_token') || '').trim()
    } catch (_) {}
    var appSecret = ''
    try {
      appSecret = String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}
    var igId = ''
    try {
      igId = String(user.getString('meta_instagram_business_id') || '').trim()
    } catch (_) {}
    if (!token || !igId) {
      return e.json(200, {
        ok: false,
        erro: 'token ou instagram_business_id ausente',
        tem_token: !!token,
        tem_ig_id: !!igId,
      })
    }

    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!lista.length) return e.json(200, { ok: false, erro: 'agenda vazia' })
    var P = lista[Math.min(idx - 1, lista.length - 1)]

    var caption = String(P.getString('caption') || '')

    // ---- leitura correta do campo JSON (bytes -> estrutura) ----
    var bruto = P.get('image_urls')
    var urls = []
    if (typeof bruto === 'string') {
      try {
        var pj = JSON.parse(bruto)
        if (Array.isArray(pj)) urls = pj
      } catch (_) {
        urls = [bruto]
      }
    } else if (bruto && typeof bruto === 'object' && typeof bruto.length === 'number') {
      var todosNum = bruto.length > 0
      for (var z = 0; z < bruto.length; z++) {
        if (typeof bruto[z] !== 'number') {
          todosNum = false
          break
        }
      }
      if (todosNum) {
        try {
          var s = ''
          for (var z2 = 0; z2 < bruto.length; z2++) s += String.fromCharCode(bruto[z2] & 0xff)
          var pj2 = JSON.parse(s)
          if (Array.isArray(pj2)) urls = pj2
        } catch (_) {}
      } else {
        urls = bruto
      }
    }
    if (!urls.length) return e.json(200, { ok: false, erro: 'post sem foto', tipo: typeof bruto })
    var imagem = String(urls[0]).trim()

    var G = 'https://graph.facebook.com/v22.0'
    var proof = ''
    try {
      if (appSecret) proof = '&appsecret_proof=' + $security.hs256(token, appSecret)
    } catch (_) {}

    var out = {
      ok: false,
      post: P.getString('scheduled_at'),
      caption_chars: caption.length,
      imagem_chars: imagem.length,
      imagem_comeca: imagem.substring(0, 60),
    }

    // ETAPA 1 — cria o container (não publica)
    var r1 = null
    try {
      r1 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(igId) +
          '/media?image_url=' +
          encodeURIComponent(imagem) +
          '&caption=' +
          encodeURIComponent(caption) +
          '&access_token=' +
          encodeURIComponent(token) +
          proof,
        method: 'POST',
        timeout: 90,
      })
    } catch (err) {
      out.erro_rede = String(err).substring(0, 200)
      return e.json(200, out)
    }
    out.container_status = r1.statusCode
    var cid = ''
    if (r1.statusCode >= 200 && r1.statusCode < 300 && r1.json && r1.json.id) {
      cid = String(r1.json.id)
      out.container_id = cid
    } else {
      try {
        out.erro_meta = r1.json && r1.json.error ? String(r1.json.error.message) : ''
        out.codigo = r1.json && r1.json.error ? r1.json.error.code : ''
      } catch (_) {
        out.raw = String(r1.raw || '').substring(0, 250)
      }
      return e.json(200, out)
    }

    // ETAPA 2 — pergunta o status do container
    var tentativas = 0
    var st = ''
    while (tentativas < 12) {
      try {
        var r2 = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(cid) +
            '?fields=status_code,status&access_token=' +
            encodeURIComponent(token) +
            proof,
          method: 'GET',
          timeout: 25,
        })
        if (r2.statusCode === 200 && r2.json) {
          st = String(r2.json.status_code || '')
          if (st === 'FINISHED' || st === 'ERROR' || st === 'EXPIRED') break
        }
      } catch (_) {}
      tentativas++
      var t0 = Date.now()
      while (Date.now() - t0 < 3000) {}
    }
    out.container_estado = st
    out.consultas = tentativas

    out.ok = st === 'FINISHED'
    if (st === 'FINISHED') {
      out.veredito =
        'PROVADO: a Meta baixou a foto, aceitou a legenda e o container esta FINISHED. ' +
        'O media_publish no horario e so o ultimo passo.'
    } else if (st === 'ERROR') {
      out.veredito = 'A Meta criou o container mas deu ERROR ao processar a imagem.'
    } else {
      out.veredito = 'Container criado (' + cid + '), estado ' + (st || 'desconhecido') + '.'
    }

    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(col)
      lg.set('type', 'sky_prova_publicacao')
      lg.set('message', 'Prova de container IG: ' + (st || 'sem estado') + ' (nada publicado)')
      lg.set('payload', JSON.stringify({ container: cid, estado: st, post: out.post }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
