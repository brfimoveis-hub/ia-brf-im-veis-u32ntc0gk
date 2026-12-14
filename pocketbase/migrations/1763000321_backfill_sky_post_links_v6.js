// Migration 1763000321 — BACKFILL v6: resgate dos links de Instagram dos posts
// publicados pelo lote sky-agenda-30 (status='publicado' com meta_media_id e
// meta_permalink vazios), usando a prova que já existe em system_logs
// (type='sky_pub_v2_ok', payload com media_id/permalink).
//
// ACHADO da v5 (diag sky_backfill_diag 18:26): logsLidos=106 logsIgnorados=106
// — o record.get('payload') do campo json no JSVM não sobrevive a
// JSON.stringify/JSON.parse (falha silenciosa; explica as versões 0314-0319
// gravarem 0). Correção: payload lido como TEXTO BRUTO via SQL
// (CAST(payload AS TEXT)), que nunca passa pelo wrapper do campo json.
//
// Correlação: minuto UTC de log.created === minuto UTC de post.published_at
// (diff <= 60s), sem NENHUM filtro de data em query. Se houver mais de um post
// candidato no mesmo minuto, o par é descartado (sem chute). Idempotente: só
// grava em post com meta_permalink vazio, via saveNoValidate, tocando APENAS
// meta_media_id e meta_permalink (nunca status, caption, images, datas).
//
// Prova: grava diag em system_logs type='sky_backfill_diag' (record com
// fallback SQL bruto — console.log de migration é invisível no JSVM).
migrate(
  (app) => {
    // ---------- helpers de data (UTC, sem Date/toLocaleString) ----------
    function paraMs(bruto) {
      var s = String(bruto || '').trim()
      if (!s) return NaN
      s = s
        .replace('T', ' ')
        .replace(/Z$/i, '')
        .replace(/\.\d+$/, '')
        .trim()
      var m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ ](\d{2}):(\d{2}):(\d{2})$/)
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

    function minutoChave(ms) {
      var t = Math.floor(ms / 60000)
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
      return y + '-' + p(mo) + '-' + p(d) + ' ' + p(h) + ':' + p(mi)
    }

    // ---------- diag: system_logs com fallback SQL bruto ----------
    var diagErros = []
    function diag(msg) {
      var texto = String(msg).substring(0, 1400)
      try {
        var r = app.newRecord('system_logs')
        r.set('type', 'sky_backfill_diag')
        r.set('message', texto)
        app.saveNoValidate(r)
        return
      } catch (e1) {
        diagErros.push('save: ' + String(e1).substring(0, 120))
      }
      try {
        app
          .db()
          .newQuery(
            "INSERT INTO system_logs (id, type, message, created, updated) VALUES ({:id}, 'sky_backfill_diag', {:msg}, {:now}, {:now})",
          )
          .bind({
            id: 'bfdiag' + Math.floor(Math.random() * 1e9).toString(36),
            msg: texto,
            now: new Date().toISOString().replace('T', ' ').substring(0, 19),
          })
          .execute()
        diagErros.push('ok-via-sql')
      } catch (e2) {
        diagErros.push('sql: ' + String(e2).substring(0, 200))
      }
    }

    // ---------- 1) logs via SQL: payload como TEXTO BRUTO ----------
    var nLogs = 0
    var parseFail = 0
    var semCampos = 0
    var createdFail = 0
    var paresLogs = [] // {media, link, min, logId}
    var payloadSample = ''
    try {
      var rows = app
        .db()
        .newQuery(
          "SELECT id, CAST(payload AS TEXT) AS payload_txt, CAST(created AS TEXT) AS created_txt FROM system_logs WHERE type = 'sky_pub_v2_ok'",
        )
        .all()
      nLogs = rows.length
      for (var i = 0; i < rows.length; i++) {
        var plBruto = String(rows[i].payload_txt || '')
        if (i < 2 && !payloadSample) payloadSample = plBruto.substring(0, 180)
        var media = ''
        var link = ''
        var pj = null
        try {
          pj = JSON.parse(plBruto)
        } catch (_) {
          pj = null
        }
        if (!pj || typeof pj !== 'object') {
          parseFail++
          continue
        }
        media = String(pj.media_id || '').trim()
        link = String(pj.permalink || '').trim()
        if (!media || !link) {
          semCampos++
          continue
        }
        var logMs = paraMs(rows[i].created_txt)
        if (isNaN(logMs)) {
          createdFail++
          continue
        }
        paresLogs.push({
          media: media,
          link: link,
          min: minutoChave(logMs),
          logId: String(rows[i].id || ''),
        })
      }
    } catch (eLogs) {
      diag('ERRO SQL lendo system_logs: ' + String(eLogs).substring(0, 250))
      return
    }

    // ---------- 2) posts publicados sem link (filtro SEM data) ----------
    var nPostsVazios = 0
    var porMinuto = {}
    try {
      var posts = app.findRecordsByFilter(
        'scheduled_posts',
        "status = 'publicado' && meta_permalink = ''",
        '-published_at',
        500,
        0,
      )
      nPostsVazios = posts.length
      for (var j = 0; j < posts.length; j++) {
        var pubMs = paraMs(posts[j].get('published_at'))
        if (isNaN(pubMs)) continue
        var k = minutoChave(pubMs)
        if (!porMinuto[k]) porMinuto[k] = []
        porMinuto[k].push(posts[j])
      }
    } catch (ePosts) {
      diag('ERRO lendo scheduled_posts: ' + String(ePosts).substring(0, 250))
      return
    }

    // ---------- 3) casa em memória e grava ----------
    var corrigidos = 0
    var ambiguos = 0
    var semCandidato = 0
    var errosSave = 0
    var exemplosOk = []
    var exemplosFalha = []
    for (var c = 0; c < paresLogs.length; c++) {
      var par = paresLogs[c]
      var cand = porMinuto[par.min]
      if (!cand || cand.length === 0) {
        semCandidato++
        if (exemplosFalha.length < 8) exemplosFalha.push(par.min)
        continue
      }
      if (cand.length > 1) {
        ambiguos++
        if (exemplosFalha.length < 8) exemplosFalha.push(par.min + ' (x' + cand.length + ')')
        continue
      }
      var post = cand[0]
      if (String(post.getString('meta_permalink') || '').trim()) continue // idempotência
      try {
        post.set('meta_media_id', par.media)
        post.set('meta_permalink', par.link)
        app.saveNoValidate(post)
        corrigidos++
        if (exemplosOk.length < 6) exemplosOk.push(par.min + '=' + par.link)
      } catch (eSave) {
        errosSave++
        if (errosSave <= 3) {
          diag(
            'ERRO gravando post ' + post.getString('id') + ': ' + String(eSave).substring(0, 250),
          )
        }
      }
    }

    // ---------- 4) diagnóstico final ----------
    diag(
      'backfill_v6 fim: logsLidos=' +
        nLogs +
        ' parseFail=' +
        parseFail +
        ' semCampos=' +
        semCampos +
        ' createdFail=' +
        createdFail +
        ' paresOk=' +
        paresLogs.length +
        ' | postsVaziosLidos=' +
        nPostsVazios +
        ' gravados=' +
        corrigidos +
        ' ambiguosDescartados=' +
        ambiguos +
        ' semCandidato=' +
        semCandidato +
        ' errosSave=' +
        errosSave +
        ' | payloadSample=' +
        payloadSample +
        ' | okExemplos=' +
        exemplosOk.join('; ') +
        ' | falhaExemplos=' +
        exemplosFalha.join('; '),
    )
  },
  (app) => {
    // down: limpa APENAS meta_media_id/meta_permalink de posts publicados do
    // lote sky que este backfill preencheu (post vazio antes, com link agora)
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
