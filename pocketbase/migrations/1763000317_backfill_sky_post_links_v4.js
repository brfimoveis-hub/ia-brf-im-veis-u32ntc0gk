// Migration 1763000317 — BACKFILL v4 + DIAGNÓSTICO: mesmo trabalho da 1763000316
// (correlaciona system_logs type='sky_pub_v2_ok' a posts publicados por
// published_at ≈ log.created ± 5 min e grava meta_media_id/meta_permalink),
// mas grava um registro sky_backfill_diag em system_logs com TODAS as provas
// (nº de logs lidos, teste de filtro com e sem params, candidatos, gravados) —
// migration roda fora do stream de hooks e o console.log dela é invisível.
//
// Idempotente: nunca sobrescreve meta_* já preenchidos; só toca nesses dois
// campos; saveNoValidate; nada de status/caption/imagens/published_at.
migrate(
  (app) => {
    var JANELA_MS = 5 * 60 * 1000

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

    function diag(msg) {
      try {
        var r = app.newRecord('system_logs')
        r.set('type', 'sky_backfill_diag')
        r.set('message', String(msg).substring(0, 1500))
        app.saveNoValidate(r)
      } catch (_) {}
    }

    var corrigidos = 0
    var ambiguous = 0
    var semCandidato = 0
    var jaPreenchidos = 0
    var errosFiltro = 0
    var logs = null
    var nLogs = -1
    var erroLogs = ''
    try {
      logs = app.findRecordsByFilter('system_logs', "type = 'sky_pub_v2_ok'", 'created', 500, 0)
      nLogs = logs ? logs.length : -1
    } catch (e2) {
      erroLogs = String(e2).substring(0, 200)
    }
    diag('inicio: nLogs=' + nLogs + ' erro=' + erroLogs)

    if (logs && logs.length) {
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

        var createdBruto = String(log.get('created') || '')
        var logMs = paraMs(createdBruto)
        if (isNaN(logMs)) {
          diag('created nao-parseavel idx=' + i + ' [' + createdBruto + ']')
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
          errosFiltro++
          if (errosFiltro <= 3) {
            diag(
              'filtro falhou idx=' +
                i +
                ' ini=' +
                ini +
                ' fim=' +
                fim +
                ' err=' +
                String(e3).substring(0, 300),
            )
          }
          continue
        }
        if (candidatos.length > 1) {
          ambiguous++
          if (ambiguous <= 2) {
            var ids = []
            for (var k = 0; k < candidatos.length; k++) ids.push(candidatos[k].getString('id'))
            diag('ambiguo idx=' + i + ' janela=' + ini + '..' + fim + ' ids=' + ids.join(','))
          }
          continue
        }
        if (candidatos.length === 0) {
          semCandidato++
          if (semCandidato <= 3) {
            // prova: o post do exemplo está dentro da janela?
            var prova = null
            var provaErr = ''
            try {
              prova = app.findRecordsByFilter('scheduled_posts', "id = 'j05lbjnftdc6l7x'", '', 1, 0)
            } catch (e4) {
              provaErr = String(e4).substring(0, 150)
            }
            var pubAlvo =
              prova && prova.length
                ? String(prova[0].get('published_at') || '')
                : '(nao achou: ' + provaErr + ')'
            diag(
              'sem candidato idx=' +
                i +
                ' janela=' +
                ini +
                '..' +
                fim +
                ' pubDoExemplo=[' +
                pubAlvo +
                ']',
            )
          }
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
    }

    // teste de sanidade do filtro COM params vs SEM params
    var semParams = -1
    var semParamsErr = ''
    try {
      var t = app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && status = 'publicado'",
        '',
        3,
        0,
      )
      semParams = t.length
    } catch (e5) {
      semParamsErr = String(e5).substring(0, 200)
    }
    var comParams = -1
    var comParamsErr = ''
    try {
      var t2 = app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && status = 'publicado' && published_at >= {:ini} && published_at <= {:fim}",
        '',
        3,
        0,
        { ini: '2026-12-14 17:25:13.000', fim: '2026-12-14 17:35:13.000' },
      )
      comParams = t2.length
    } catch (e6) {
      comParamsErr = String(e6).substring(0, 200)
    }

    diag(
      'fim: corrigidos=' +
        corrigidos +
        ' jaPreenchidos=' +
        jaPreenchidos +
        ' ambiguous=' +
        ambiguous +
        ' semCandidato=' +
        semCandidato +
        ' errosFiltro=' +
        errosFiltro +
        ' | teste semParams=' +
        semParams +
        (semParamsErr ? ' err=' + semParamsErr : '') +
        ' comParams=' +
        comParams +
        (comParamsErr ? ' err=' + comParamsErr : ''),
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
