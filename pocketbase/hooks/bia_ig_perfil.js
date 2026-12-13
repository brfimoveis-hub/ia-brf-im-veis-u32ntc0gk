// ESTADO DO PERFIL DO INSTAGRAM (12-13/12/2026, Vini)
//
// GET /backend/v1/bia/ig/perfil?k=brf-analista-2026
//
// ⚠️ LIMITE DESCOBERTO EM 13/12/2026 (o dono salvou 2 links na bio e esta rota
// continuou dizendo "sem link"):
//   O campo `website` da Graph API é o link ÚNICO do perfil antigo. Os LINKS
//   da bio (Edit profile > Links, até 5, incluindo wa.me) **não são expostos
//   pela API**. Portanto esta rota NÃO CONSEGUE provar se a bio leva ao
//   WhatsApp — quem prova é o app, ou o registro de confirmação do dono.
// Antes ela dava veredito "a bio NAO leva ao WhatsApp" com base nesse campo
// vazio: era FALSO NEGATIVO. Agora ela diz que não é verificável por aqui.
routerAdd('GET', '/backend/v1/bia/ig/perfil', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(us[0].getString('meta_instagram_page_token') || '').trim()
    var igId = String(us[0].getString('meta_instagram_business_id') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()
    if (!token || !igId) return e.json(200, { ok: false, erro: 'credencial ausente' })

    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    var G = 'https://graph.facebook.com/v22.0'
    var r = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '?fields=username,name,biography,website,followers_count,media_count&access_token=' +
        encodeURIComponent(token) +
        pf,
      method: 'GET',
      timeout: 30,
    })
    if (r.statusCode < 200 || r.statusCode >= 300 || !r.json) {
      var erro = ''
      try {
        erro = r.json && r.json.error ? String(r.json.error.message) : String(r.raw || '')
      } catch (_) {}
      return e.json(200, { ok: false, erro: erro.substring(0, 200), status: r.statusCode })
    }

    var bio = String(r.json.biography || '')
    var siteAntigo = String(r.json.website || '')

    // o que o dono confirmou, guardado em app_controls
    var confirmado = ''
    var confirmadoEm = ''
    try {
      var c = $app.findRecordsByFilter('app_controls', "key = 'ig_bio_whatsapp'", '', 1, 0)
      if (c && c.length) {
        confirmado = String(c[0].getString('description') || '')
        confirmadoEm = String(c[0].getString('updated') || '')
      }
    } catch (_) {}

    // a bio escrita fala em WhatsApp?
    var bioMenciona = false
    var bioBaixa = bio.toLowerCase()
    if (bioBaixa.indexOf('whatsapp') !== -1) bioMenciona = true
    if (bioBaixa.indexOf('whats') !== -1) bioMenciona = true
    if (bioBaixa.indexOf('bia') !== -1) bioMenciona = true

    var veredito = ''
    if (confirmado) {
      veredito = 'CONFIRMADO PELO DONO: ' + confirmado
    } else if (bioMenciona) {
      veredito =
        'NAO VERIFICAVEL PELA API: a bio cita WhatsApp/Bia, mas os links da bio nao sao expostos pela Meta — confirmar no app'
    } else {
      veredito = 'NAO VERIFICAVEL PELA API e a bio nao cita WhatsApp — vale olhar no app'
    }

    return e.json(200, {
      ok: true,
      usuario: String(r.json.username || ''),
      nome: String(r.json.name || ''),
      seguidores: r.json.followers_count,
      posts: r.json.media_count,
      bio: bio,
      link_unico_api: siteAntigo,
      bio_menciona_whatsapp: bioMenciona,
      links_da_bio: 'NAO LEGIVEL PELA API (a Meta nao expoe os links da bio)',
      confirmacao_do_dono: confirmado,
      confirmado_em: confirmadoEm,
      veredito: veredito,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

// REGISTRA A CONFIRMAÇÃO DOS LINKS DA BIO (feita pelo dono, no app)
//
// GET /backend/v1/bia/ig/bio/confirmar?k=...&texto=...&confirmar=SIM
//
// Existe porque a API não lê os links da bio: sem isso, o acompanhamento
// ficaria com um elo eternamente "vermelho" que já foi resolvido no app.
// É um registro, não uma verificação — o texto diz isso.
routerAdd('GET', '/backend/v1/bia/ig/bio/confirmar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var texto = String(q.get('texto') || '').trim()
    if (!texto) texto = 'links da bio apontam para o WhatsApp da Bia (wa.me/5548992098050)'

    var existente = []
    try {
      existente = $app.findRecordsByFilter('app_controls', "key = 'ig_bio_whatsapp'", '', 1, 0)
    } catch (_) {}

    if (existente && existente.length) {
      existente[0].set('description', texto.substring(0, 240))
      existente[0].set('is_active', true)
      $app.saveNoValidate(existente[0])
      return e.json(200, { ok: true, atualizado: true, texto: texto.substring(0, 240) })
    }

    var col = $app.findCollectionByNameOrId('app_controls')
    var rec = new Record(col)
    rec.set('key', 'ig_bio_whatsapp')
    rec.set('is_active', true)
    rec.set('description', texto.substring(0, 240))
    $app.saveNoValidate(rec)
    return e.json(200, { ok: true, criado: true, texto: texto.substring(0, 240) })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
