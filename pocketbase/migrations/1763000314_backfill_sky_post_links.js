// Migration 1763000314 — BACKFILL: grava meta_media_id / meta_permalink nos
// posts publicados pelo publicador da agenda SKY (lote 'sky-agenda-30').
//
// SINTOMA: em /posts, posts com status='publicado' mostram "Publicado sem link
// do Instagram". O hook bia_sky_agenda_v2.js gravava a confirmação da Meta
// (media id + permalink) APENAS em system_logs, tipo 'sky_pub_v2_ok', cujo
// payload é {"n":<criativo>,"slot":<n>,"chave":"<dia>#<slot>","media_id":"...",
// "permalink":"https://www.instagram.com/p/<code>/","conta":"brfimoveis"}.
// O post em si saía com meta_media_id/meta_permalink vazios porque o hook
// também gravava ig_post_id/ig_permalink — campos que NÃO existem na coleção.
//
// CORRELAÇÃO POST→LOG (determinística, sem chute):
//   o log guarda slot=1..30; o slot s do dia D cobre a janela 07:00–21:30 BRT
//   = 10:00–00:30 UTC, começando no slot 1 às 10:00 UTC do D e avançando de
//   30 em 30 min (slot 30 = 00:30 UTC de D+1). O alvo UTC é calculado por
//   Date.UTC(dia, 10, 0) + (slot-1)*30min — exatamente a aritmética do hook.
//   O hook escolhe o post com scheduled_at começando com esse ISO, e como
//   todos os criativos do lote usam minutagem única (00 ou 30), só HÁ UM
//   candidato por slot. A tela de status do próprio hook (/v2/status) usa o
//   mesmo par "chave dia#slot" como prova de idempotência.
//
// GARANTIAS: apenas preenche os campos meta_media_id/meta_permalink VAZIOS de
// posts com status='publicado'; nunca altera status, caption, imagens,
// agendamento, published_at; nunca republica nada. Idempotente: segunda
// execução é no-op (todos os campos já preenchidos).
migrate(
  (app) => {
    var SLOT_LEN_MS = 30 * 60 * 1000

    function alvoIsoUtc(dia, slot) {
      var y = parseInt(String(dia).substring(0, 4), 10)
      var mo = parseInt(String(dia).substring(5, 7), 10)
      var d = parseInt(String(dia).substring(8, 10), 10)
      var base = Date.UTC(y, mo - 1, d, 10, 0, 0)
      var alvo = new Date(base + (slot - 1) * SLOT_LEN_MS)
      var p = function (n) {
        return String(n).padStart(2, '0')
      }
      return (
        alvo.getUTCFullYear() +
        '-' +
        p(alvo.getUTCMonth() + 1) +
        '-' +
        p(alvo.getUTCDate()) +
        ' ' +
        p(alvo.getUTCHours()) +
        ':' +
        p(alvo.getUTCMinutes())
      )
    }

    function postParaSlot(dia, slot) {
      var alvo = alvoIsoUtc(dia, slot)
      var candidatos = app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && status = 'publicado' && scheduled_at >= {:ini} && scheduled_at < {:fim}",
        'scheduled_at',
        2,
        0,
        { ini: alvo + ':00', fim: alvo + ':59' },
      )
      return candidatos.length === 1 ? { post: candidatos[0], alvo: alvo } : null
    }

    var corrigidos = 0
    var ignorados = 0
    var logs = null
    try {
      logs = app.findRecordsByFilter('system_logs', "type = 'sky_pub_v2_ok'", 'created', 500, 0)
    } catch (e2) {
      throw new Error('falha ao ler system_logs: ' + String(e2).substring(0, 150))
    }

    for (var i = 0; i < logs.length; i++) {
      var log = logs[i]
      var payloadBruto = ''
      try {
        var pl = log.get('payload')
        payloadBruto = typeof pl === 'string' ? pl : JSON.stringify(pl || {})
      } catch (_) {
        payloadBruto = String(log.get('payload') || '')
      }
      if (payloadBruto.indexOf('brfimoveis') === -1) continue

      var media = ''
      var link = ''
      var slot = 0
      try {
        var pj = JSON.parse(payloadBruto)
        media = String(pj.media_id || '').trim()
        link = String(pj.permalink || '').trim()
        slot = parseInt(String(pj.slot || '0'), 10)
      } catch (_) {
        continue
      }
      if (!media || !link || !slot) continue

      var chave = String(log.get('message') || '')
      var sep = chave.indexOf('#')
      if (sep === -1) continue
      var dia = chave.substring(sep - 10, sep)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue

      var alvo = postParaSlot(dia, slot)
      if (!alvo) {
        ignorados++
        continue
      }
      var post = alvo.post
      var jaTem = String(post.getString('meta_media_id') || '').trim()
      var jaTemLink = String(post.getString('meta_permalink') || '').trim()
      if (jaTem || jaTemLink) continue // idempotência: nunca sobrescreve
      post.set('meta_media_id', media)
      post.set('meta_permalink', link)
      app.saveNoValidate(post)
      corrigidos++
    }

    console.log(
      'Migration 1763000314 backfill sky: ' +
        corrigidos +
        ' post(s) com link gravado, ' +
        ignorados +
        ' log(s) sem correspondencia unica',
    )
  },
  (app) => {
    // down: reverte APENAS o que este backfill gravou (meta_* que estavam
    // vazios antes e passaram a ter permalink do lote sky-agenda-30 publicado)
    try {
      var alvos = app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && status = 'publicado' && meta_media_id != '' && meta_permalink != ''",
        '',
        500,
        0,
      )
      for (var i = 0; i < alvos.length; i++) {
        alvos[i].set('meta_media_id', '')
        alvos[i].set('meta_permalink', '')
        app.saveNoValidate(alvos[i])
      }
    } catch (_) {}
  },
)
