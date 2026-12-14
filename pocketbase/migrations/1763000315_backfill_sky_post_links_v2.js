// Migration 1763000315 — BACKFILL v2: grava meta_media_id / meta_permalink nos
// posts publicados pelo publicador da agenda SKY (lote 'sky-agenda-30').
//
// A v1 (1763000314) casava o log com o post pelo scheduled_at (dia+slot do
// payload). Isso está ERRADO: os posts foram AGENDADOS para 11–12/12 mas
// publicados em 13–14/12 — o cron publica com atraso e o "chave" do payload é
// o dia de PUBLICAÇÃO #slot, não o dia de scheduled_at. Prova: post
// j05lbjnftdc6l7x tem scheduled_at=2026-12-11 17:30 e published_at=
// 2026-12-14 17:30:13; o log sky_pub_v2_ok correspondente tem created=
// 2026-12-14 17:30:13.359 — batem ao SEGUNDO.
//
// CORRELAÇÃO v2 (determinística): cada log type='sky_pub_v2_ok' é casado ao
// post publicado cujo `published_at` está a no máximo 5 minutos do log.created.
// Se houver 0 ou mais de 1 candidato na janela, o par é DESCARTADO (sem chute).
// media_id e permalink vêm do payload JSON do próprio log.
//
// GARANTIAS: só preenche meta_media_id/meta_permalink VAZIOS de posts com
// status='publicado'; usa saveNoValidate; nunca altera status, caption,
// imagens, scheduled_at, published_at; nunca republica nada. Idempotente:
// segunda execução é no-op.
migrate(
  (app) => {
    var JANELA_MS = 5 * 60 * 1000

    // "2026-12-14 17:30:13.359Z" (ou "2026-12-14 17:30:13" / ISO T) → epoch ms
    function paraMs(bruto) {
      var s = String(bruto || '').trim()
      if (!s) return NaN
      s = s
        .replace('T', ' ')
        .replace('Z', '')
        .replace(/\.\d+$/, '')
      var m = s.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/)
      if (!m) return NaN
      var y = parseInt(m[1], 10)
      var mo = parseInt(m[2], 10)
      var d = parseInt(m[3], 10)
      var h = parseInt(m[4], 10)
      var mi = parseInt(m[5], 10)
      var se = parseInt(m[6], 10)
      // dias desde era (algoritmo days-from-civil, Howard Hinnant)
      var yy = mo <= 2 ? y - 1 : y
      var era = Math.floor(yy / 400)
      var yoe = yy - era * 400
      var dof = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1
      var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + dof
      var dias = era * 146097 + doe - 719468
      return (((dias * 24 + h) * 60 + mi) * 60 + se) * 1000
    }

    function msParaIso(ms) {
      var t = Math.floor(ms / 1000)
      var se = t % 60
      t = Math.floor(t / 60)
      var mi = t % 60
      t = Math.floor(t / 60)
      var h = t % 24
      var dias = Math.floor(t / 24) + 719468
      var era = Math.floor((dias >= 0 ? dias : dias - 146096) / 146097)
      var doe = dias - era * 146097
      var yoe = Math.floor(
        (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
      )
      var y = yoe + era * 400
      var doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
      var mp = Math.floor((5 * doy + 2) / 153)
      var d = doy - Math.floor((153 * mp + 2) / 5) + 1
      var mo = mp + (mp < 10 ? 3 : -9)
      y += mo <= 2 ? 1 : 0
      var p = function (n) {
        return String(n).padStart(2, '0')
      }
      return y + '-' + p(mo) + '-' + p(d) + ' ' + p(h) + ':' + p(mi) + ':' + p(se)
    }

    var corrigidos = 0
    var ambiguous = 0
    var semCandidato = 0
    var logs = null
    try {
      logs = app.findRecordsByFilter('system_logs', "type = 'sky_pub_v2_ok'", 'created', 500, 0)
    } catch (e2) {
      throw new Error('falha ao ler system_logs: ' + String(e2).substring(0, 150))
    }
    console.log('[sky-v2] logs sky_pub_v2_ok encontrados: ' + (logs ? logs.length : 0))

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
      try {
        var pj = JSON.parse(payloadBruto)
        media = String(pj.media_id || '').trim()
        link = String(pj.permalink || '').trim()
      } catch (pjerr) {
        console.log('[sky-v2] payload nao-json: ' + String(pjerr).substring(0, 120))
        continue
      }
      if (!media || !link) {
        console.log('[sky-v2] log sem media/link no payload: ' + payloadBruto.substring(0, 120))
        continue
      }

      var logMs = paraMs(log.get('created'))
      if (isNaN(logMs)) {
        console.log('[sky-v2] created nao-parseavel: ' + String(log.get('created')))
        continue
      }
      var ini = msParaIso(logMs - JANELA_MS)
      var fim = msParaIso(logMs + JANELA_MS)

      var candidatos = null
      try {
        candidatos = app.findRecordsByFilter(
          'scheduled_posts',
          "created_by = 'sky-agenda-30' && status = 'publicado' && published_at >= {:ini} && published_at <= {:fim}",
          'published_at',
          10,
          0,
          { ini: ini, fim: fim },
        )
      } catch (e3) {
        console.log(
          '[sky-v2] filtro falhou ini=' +
            ini +
            ' fim=' +
            fim +
            ' err=' +
            String(e3).substring(0, 200),
        )
        continue
      }
      if (candidatos.length > 1) {
        ambiguous++
        continue
      }
      if (candidatos.length === 0) {
        semCandidato++
        continue
      }

      var post = candidatos[0]
      var jaTem = String(post.getString('meta_media_id') || '').trim()
      var jaTemLink = String(post.getString('meta_permalink') || '').trim()
      if (jaTem || jaTemLink) continue // idempotência: nunca sobrescreve
      post.set('meta_media_id', media)
      post.set('meta_permalink', link)
      app.saveNoValidate(post)
      corrigidos++
    }

    // contagem de publicados do lote ainda sem link (pós-backfill)
    var semLinkAinda = 0
    try {
      semLinkAinda = app.countRecords(
        'scheduled_posts',
        $dbx.exp(
          "created_by = 'sky-agenda-30' && status = 'publicado' && meta_media_id = '' && meta_permalink = ''",
        ),
      )
    } catch (_) {}

    console.log(
      'Migration 1763000315 backfill sky v2: ' +
        corrigidos +
        ' post(s) com link gravado, ' +
        ambiguous +
        ' log(s) com >1 candidato (descartados), ' +
        semCandidato +
        ' log(s) sem candidato na janela de 5min, ' +
        semLinkAinda +
        ' post(s) publicado(s) ainda sem link',
    )
  },
  (app) => {
    // down: reverte APENAS o que este backfill gravou (meta_* do lote sky
    // publicado que estavam vazios antes e passaram a ter permalink)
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
