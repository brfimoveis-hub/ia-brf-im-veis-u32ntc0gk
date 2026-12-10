// FOTO NOS POSTS DA AGENDA SKY (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/agenda/foto?k=...&quando=<iso>&url=<url da foto>
//
// Grava `image_urls` (campo JSON) do post da agenda naquele horário. O publicador
// do projeto (instagram_scheduled_posts.js) já sabe usar esse campo:
// resolvePostImageUrl() tenta `images` (arquivo) e, se vazio, cai para
// `image_urls` — que é o nosso caso. A Meta baixa a imagem pela URL.
//
// As URLs são as fotos ORIGINAIS do empreendimento, do storage da ConectaImob
// (links assinados, validade até 07/03/2027 — cobrem toda a agenda).
routerAdd('GET', '/backend/v1/bia/sky/agenda/foto', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var quando = String(q.get('quando') || '').trim()
    var url = String(q.get('url') || '').trim()
    if (!quando || !url) {
      return e.json(400, { ok: false, erro: 'quando e url obrigatorios' })
    }

    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
      '',
      1,
      0,
    )
    if (!lista || !lista.length) {
      return e.json(404, { ok: false, erro: 'post da agenda nao encontrado', quando: quando })
    }

    var P = lista[0]
    P.set('image_urls', [url])
    $app.saveNoValidate(P)

    // prova: relê do banco
    var conf = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
      '',
      1,
      0,
    )[0]
    var lido = conf.get('image_urls')
    var okLista = Array.isArray(lido) && lido.length > 0
    return e.json(200, {
      ok: okLista,
      quando: quando,
      fotos: okLista ? lido.length : 0,
      trecho_url: okLista ? String(lido[0]).substring(0, 60) : '',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

// CONFERÊNCIA: GET /backend/v1/bia/sky/agenda/fotos?k=...
routerAdd('GET', '/backend/v1/bia/sky/agenda/fotos', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var comFoto = 0
    var semFoto = []
    for (var i = 0; i < lista.length; i++) {
      var f = lista[i].get('image_urls')
      if (Array.isArray(f) && f.length > 0) comFoto++
      else semFoto.push(lista[i].getString('scheduled_at'))
    }
    return e.json(200, {
      ok: true,
      total: lista.length,
      com_foto: comFoto,
      sem_foto: semFoto.length,
      sem_foto_quando: semFoto,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
