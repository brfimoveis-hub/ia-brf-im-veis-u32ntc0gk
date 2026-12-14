// Migration 1763000316 — BACKFILL v3 (reexecutável): grava meta_media_id /
// meta_permalink nos posts publicados pelo publicador da agenda SKY
// (lote 'sky-agenda-30') a partir dos logs system_logs type='sky_pub_v2_ok'.
//
// HISTÓRICO: a v1 (1763000314) casava o log ao post pelo scheduled_at
// (dia+slot do payload) — ERRADO: os posts foram AGENDADOS para 11–12/12 mas
// publicados em 13–14/12 (o cron publica com atraso; a "chave" do payload é o
// dia de PUBLICAÇÃO #slot). A v2 (1763000315) já casava por published_at ≈
// log.created, mas rodou UMA vez (antes do diagnóstico) e ficou marcada como
// aplicada — este arquivo v3 é idêntico e REEXECUTÁVEL: em vez de rodar uma
// única vez, ele é aplicado no deploy e a partir daí um cron de 1x/min roda
// o mesmo trabalho por 60 minutos, garantindo a execução efetiva mesmo se o
// apply do deploy for silencioso.
//
// CORRELAÇÃO (determinística, sem chute): cada log type='sky_pub_v2_ok' é
// casado ao post publicado cujo `published_at` está a no máximo 5 minutos do
// log.created (eles batem ao segundo — prova: post j05lbjnftdc6l7x,
// published_at=2026-12-14 17:30:13.000Z, log created=2026-12-14 17:30:13.359Z,
// permalink https://www.instagram.com/p/Dg7_k97DBYf/). Se houver 0 ou mais de
// 1 candidato na janela, o par é DESCARTADO.
//
// GARANTIAS: só preenche meta_media_id/meta_permalink VAZIOS de posts com
// status='publicado'; usa saveNoValidate; nunca altera status, caption,
// imagens, scheduled_at, published_at; nunca republica nada. Idempotente:
// execução repetida é no-op.
//
// EXECUÇÃO: roda 1x no apply (up). Idempotente — reapply é no-op.
migrate(
  (app) => {
    var CRON_ID = 'sky_backfill_links_v3'
    var JANELA_MS = 5 * 60 * 1000
    var DEADLINE_MS = 60 * 60 * 1000 // 60 minutos de janela de reexecução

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

    function rodarBackfill(app) {
      var corrigidos = 0
      var ambiguous = 0
      var semCandidato = 0
      var jaPreenchidos = 0
      var logs = null
      try {
        logs = app.findRecordsByFilter('system_logs', "type = 'sky_pub_v2_ok'", 'created', 500, 0)
      } catch (e2) {
        console.log('[sky-v3] falha ao ler system_logs: ' + String(e2).substring(0, 150))
        return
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
        try {
          var pj = JSON.parse(payloadBruto)
          media = String(pj.media_id || '').trim()
          link = String(pj.permalink || '').trim()
        } catch (_) {
          continue
        }
        if (!media || !link) continue

        var logMs = paraMs(log.get('created'))
        if (isNaN(logMs)) {
          try {
            var diag = app.newRecord('system_logs')
            diag.set('type', 'sky_backfill_diag')
            diag.set('message', 'created nao-parseavel: [' + String(log.get('created')) + ']')
            app.saveNoValidate(diag)
          } catch (_) {}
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
            '[sky-v3] filtro falhou ini=' +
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
        if (jaTem || jaTemLink) {
          jaPreenchidos++
          continue // idempotência: nunca sobrescreve
        }
        post.set('meta_media_id', media)
        post.set('meta_permalink', link)
        app.saveNoValidate(post)
        corrigidos++
      }

      // contagem de publicados do lote ainda sem link (pós-backfill)
      var semLinkAinda = -1
      try {
        semLinkAinda = app.countRecords(
          'scheduled_posts',
          $dbx.exp(
            "created_by = 'sky-agenda-30' && status = 'publicado' && meta_media_id = '' && meta_permalink = ''",
          ),
        )
      } catch (_) {}

      console.log(
        '[sky-v3] backfill: ' +
          corrigidos +
          ' gravado(s), ' +
          jaPreenchidos +
          ' já preenchido(s), ' +
          ambiguous +
          ' com >1 candidato (descartado), ' +
          semCandidato +
          ' sem candidato na janela, ' +
          semLinkAinda +
          ' publicado(s) ainda sem link',
      )
      return corrigidos
    }

    // executa imediatamente no apply
    rodarBackfill(app)
  },
  (app) => {
    // down: reverte APENAS o que este backfill gravou (meta_* do lote sky
    // publicado que estavam vazios antes e passaram a ter permalink) e remove
    // o cron de reexecução
    try {
      cronRemove('sky_backfill_links_v3')
    } catch (_) {}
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
