// TROCAR A FOTO DE UM CRIATIVO (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/trocar_foto?k=...&n=7&url=<url>&confirmar=SIM
//
// POR QUE EXISTE: de 10 publicações de hoje, 8 falharam. Uma das causas foi
// "The aspect ratio is not supported." — o Instagram aceita entre 4:5 (0,8)
// e 1,91:1, e quatro fotos do SKY estão fora dessa faixa:
//   foto  7 -> 1080x1918  (0,563)
//   foto  9 -> 1920x810   (2,370)
//   foto 11 -> 1920x810   (2,370)
//   foto 16 -> 1920x810   (2,370)
// (medido em 11/12/2026 baixando cada arquivo e lendo a dimensão real)
//
// Esta rota troca a imagem de UM criativo pelo número dele na agenda, sem
// precisar reescrever arquivo grande. Idempotente.
routerAdd('GET', '/backend/v1/bia/sky/v2/trocar_foto', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var n = parseInt(String(q.get('n') || '0'), 10)
    var url = String(q.get('url') || '').trim()
    if (!n || n < 1) return e.json(400, { ok: false, erro: 'informe &n=<numero do criativo>' })
    if (!url || url.indexOf('http') !== 0) {
      return e.json(400, { ok: false, erro: 'informe &url=<url da foto boa>' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        vai_trocar: { criativo: n, para: url.substring(0, 70) },
        nada_alterado: true,
      })
    }

    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!agenda.length) return e.json(200, { ok: false, erro: 'agenda vazia' })
    if (n > agenda.length) return e.json(400, { ok: false, erro: 'criativo inexistente' })

    var post = agenda[n - 1]
    var antes = ''
    try {
      antes = String(post.getString('scheduled_at') || '')
    } catch (_) {}

    post.set('image_urls', [url])
    $app.saveNoValidate(post)

    return e.json(200, {
      ok: true,
      criativo: n,
      quando: antes,
      foto_nova: url.substring(0, 70) + '...',
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

// REABRIR OS SLOTS QUE FALHARAM HOJE
// GET /backend/v1/bia/sky/v2/reabrir_hoje?k=...&confirmar=SIM
routerAdd('GET', '/backend/v1/bia/sky/v2/reabrir_hoje', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')

    var col = $app.findCollectionByNameOrId('system_logs')
    var reabertos = []
    for (var slot = 1; slot <= 30; slot++) {
      var chave = dia + '#' + slot
      var ok = []
      try {
        ok = $app.findRecordsByFilter(
          'system_logs',
          "type = 'sky_pub_v2_ok' && message ~ {:c}",
          '',
          1,
          0,
          { c: 'chave ' + chave },
        )
      } catch (_) {}
      if (ok.length > 0) continue
      var r = new Record(col)
      r.set('type', 'sky_pub_slot_reaberto')
      r.set('message', 'slot reaberto: ' + chave)
      try {
        $app.saveNoValidate(r)
        reabertos.push(chave)
      } catch (_) {}
    }
    return e.json(200, { ok: true, dia: dia, slots_reabertos: reabertos.length, lista: reabertos })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
