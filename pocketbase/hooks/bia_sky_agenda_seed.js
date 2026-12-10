// SEMEADOR DA AGENDA SKY — 30 posts (10/12/2026, Vini)
//
// Põe os 30 posts do material "SKY_30_posts_prontos" na coleção scheduled_posts,
// um por dia, em sequência, com data e hora marcadas.
//
// POR QUE status='rascunho': o cron cron_publish_scheduled_posts só publica o que
// está 'agendado'; e o hook on_scheduled_post_spacing exige 60 min entre posts
// 'agendado'. Rascunho preserva a agenda sem disparar publicação nem mexer na trava.
//
// IDEMPOTENTE: marca cada registro com created_by='sky-agenda-30' e, ao rodar de
// novo, não duplica (pula o que já existe com a mesma data).
//
// Uso: POST /backend/v1/bia/sky/agenda/seed?k=brf-analista-2026
//      corpo = JSON [ {n, quando, formato, legenda}, ... ]
routerAdd('POST', '/backend/v1/bia/sky/agenda/seed', (e) => {
  try {
    var info = null
    try {
      info = e.requestInfo()
    } catch (_) {}
    var q = info && info.query ? info.query : e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var corpo = null
    if (info && info.body) corpo = info.body
    if (!corpo) {
      try {
        corpo = e.request.body
      } catch (_) {}
    }
    if (typeof corpo === 'string') corpo = JSON.parse(corpo)
    if (!corpo || typeof corpo !== 'object' || !corpo.length) {
      return e.json(400, { ok: false, erro: 'corpo vazio ou invalido' })
    }

    var col = $app.findCollectionByNameOrId('scheduled_posts')
    var criados = 0
    var pulados = 0
    var erros = []

    for (var i = 0; i < corpo.length; i++) {
      var it = corpo[i]
      var quando = String(it.quando || '')
      if (!quando) {
        erros.push('item ' + (i + 1) + ': sem data')
        continue
      }
      // idempotência: já existe um post desta agenda nesse horário?
      var existe = false
      try {
        var ja = $app.findRecordsByFilter(
          'scheduled_posts',
          "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
          '',
          1,
          0,
        )
        existe = ja && ja.length > 0
      } catch (_) {}
      if (existe) {
        pulados++
        continue
      }
      try {
        var rec = new Record(col)
        rec.set('caption', String(it.legenda || ''))
        rec.set('scheduled_at', quando)
        rec.set('status', 'rascunho')
        rec.set('created_by', 'sky-agenda-30')
        rec.set('link_cta', 'https://wa.me/5548992098050')
        $app.save(rec)
        criados++
      } catch (errC) {
        erros.push('item ' + (i + 1) + ': ' + String(errC).substring(0, 120))
      }
    }

    return e.json(200, {
      ok: true,
      recebidos: corpo.length,
      criados: criados,
      pulados: pulados,
      erros: erros,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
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
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
