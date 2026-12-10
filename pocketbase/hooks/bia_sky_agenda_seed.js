// SEMEADOR DA AGENDA SKY — 30 posts (10/12/2026, Vini)
//
// Põe os posts do material "SKY_30_posts_prontos" na coleção scheduled_posts,
// um por dia, em sequência, com data e hora marcadas.
//
// UM POST POR CHAMADA, tudo por query string (o JSVM deste projeto não lê corpo
// de POST de forma confiável — testado 10/12: e.requestInfo().body e
// e.request.body voltam vazios):
//   GET /backend/v1/bia/sky/agenda/add?k=...&n=1&quando=2026-12-11 15:10:00.000Z
//       &formato=Reels&legenda=<urlencoded>
//
// POR QUE status='rascunho': o cron cron_publish_scheduled_posts só publica o que
// está 'agendado', e o hook on_scheduled_post_spacing exige 60 min entre posts
// 'agendado'. Rascunho guarda a agenda sem disparar publicação nem tocar a trava.
//
// IDEMPOTENTE: created_by='sky-agenda-30'; rodar de novo não duplica.
routerAdd('GET', '/backend/v1/bia/sky/agenda/add', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var quando = String(q.get('quando') || '').trim()
    var legenda = String(q.get('legenda') || '')
    var formato = String(q.get('formato') || '')
    var n = String(q.get('n') || '')
    if (!quando || !legenda) {
      return e.json(400, { ok: false, erro: 'quando e legenda sao obrigatorios' })
    }

    // idempotência: já existe um post desta agenda nesse horário?
    try {
      var ja = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
        '',
        1,
        0,
      )
      if (ja && ja.length > 0) {
        return e.json(200, { ok: true, n: n, pulado: true, quando: quando })
      }
    } catch (_) {}

    var col = $app.findCollectionByNameOrId('scheduled_posts')
    var rec = new Record(col)
    rec.set('caption', legenda)
    rec.set('scheduled_at', quando)
    rec.set('status', 'rascunho')
    rec.set('created_by', 'sky-agenda-30')
    rec.set('link_cta', 'https://wa.me/5548992098050')
    $app.save(rec)

    return e.json(200, { ok: true, n: n, criado: true, quando: quando, formato: formato })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

// CONFERÊNCIA: GET /backend/v1/bia/sky/agenda/ver?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/sky/agenda/ver', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var lista = []
    try {
      lista = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30'",
        'scheduled_at',
        60,
        0,
      )
    } catch (_) {}
    var out = []
    for (var i = 0; i < lista.length; i++) {
      var r = lista[i]
      out.push({
        quando: r.getString('scheduled_at'),
        status: r.getString('status'),
        chars: String(r.getString('caption') || '').length,
      })
    }
    return e.json(200, { ok: true, total: out.length, itens: out })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

// LIMPEZA (só o que esta agenda criou):
// GET /backend/v1/bia/sky/agenda/limpar?k=...
routerAdd('GET', '/backend/v1/bia/sky/agenda/limpar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      '',
      100,
      0,
    )
    var apagados = 0
    for (var i = 0; i < lista.length; i++) {
      try {
        $app.delete(lista[i])
        apagados++
      } catch (_) {}
    }
    return e.json(200, { ok: true, apagados: apagados })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
