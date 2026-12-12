// ESTADO DO PERFIL DO INSTAGRAM (12/12/2026, Vini)
//
// GET /backend/v1/bia/ig/perfil?k=brf-analista-2026
//
// Lê a bio do @brfimoveis: nome, biografia, site/link da bio e quantos
// seguidores/posts tem. É o elo que liga o POST à BIA.
//
// POR QUE: o Instagram NÃO aceita link clicável na legenda de um post —
// nenhum perfil tem isso. O caminho do cliente é:
//     post (legenda com o convite) -> perfil -> botão "Enviar mensagem"
//     ou o link da bio -> WhatsApp da Bia
// Se a bio não leva ao WhatsApp nem tem mensagem direta ligada, o post
// chama o cliente e não tem para onde mandá-lo.
//
// ⚠️ Corrigido em 12/12/2026: a versão anterior foi escrita com o operador
// `filter(function(x){...})` dentro do e.json e o Hook falhou ao carregar
// (404 na rota). Toda a lógica ficou em variáveis simples antes do retorno.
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
    var site = String(r.json.website || '')
    var achouWa = false
    if (site.indexOf('wa.me') !== -1) achouWa = true
    if (site.indexOf('whatsapp') !== -1) achouWa = true
    if (site.indexOf('99209') !== -1) achouWa = true

    var veredito =
      'ATENCAO: a bio NAO leva ao WhatsApp; o cliente que vem do post nao tem para onde ir'
    if (achouWa) veredito = 'OK: a bio leva ao WhatsApp, o caminho do post ate a Bia esta fechado'

    return e.json(200, {
      ok: true,
      usuario: String(r.json.username || ''),
      nome: String(r.json.name || ''),
      seguidores: r.json.followers_count,
      posts: r.json.media_count,
      bio: bio,
      link_da_bio: site,
      link_da_bio_e_whatsapp: achouWa,
      veredito: veredito,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
