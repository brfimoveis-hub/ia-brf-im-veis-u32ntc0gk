// TESTE PONTA A PONTA DO PUBLICADOR (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/teste/e2e?k=...&acao=preparar|limpar
//
// POR QUE EXISTE: a prova do container só mostra que a Meta aceita a mídia. O
// que ainda não estava provado era o CRON do projeto publicando sozinho. Aqui
// eu crio UM post de teste (created_by='sky-teste'), com horário já vencido,
// para o cron `cron_publish_scheduled_posts` pegá-lo na próxima rodada e
// publicar. Depois eu confiro o resultado e removo tudo:
//   - a mídia do Instagram (DELETE /{media_id})
//   - o registro de teste
//
// A legenda é neutra e curta, para o caso de ficar alguns segundos no perfil.
//
// acao=preparar  cria 1 post com scheduled_at = agora (vencido)
// acao=verificar lê o que o cron fez (status, ig_post_id, erros)
// acao=limpar    apaga a mídia do IG e o registro de teste
routerAdd('GET', '/backend/v1/bia/sky/teste/e2e', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var acao = String(q.get('acao') || 'preparar')

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(user.getString('meta_instagram_page_token') || '').trim()
    var appSecret = String(user.getString('meta_app_secret') || '').trim()
    var igId = String(user.getString('meta_instagram_business_id') || '').trim()
    var G = 'https://graph.facebook.com/v22.0'
    var proof = ''
    try {
      if (appSecret) proof = 'appsecret_proof=' + $security.hs256(token, appSecret)
    } catch (_) {}

    // ---------------- PREPARAR ----------------
    if (acao === 'preparar') {
      // limpa teste anterior
      try {
        var v = $app.findRecordsByFilter('scheduled_posts', "created_by = 'sky-teste'", '', 50, 0)
        for (var i = 0; i < v.length; i++) {
          try {
            $app.delete(v[i])
          } catch (_) {}
        }
      } catch (_) {}

      // usa a foto do primeiro post da agenda
      var agenda = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30'",
        'scheduled_at',
        1,
        0,
      )
      if (!agenda.length) return e.json(200, { ok: false, erro: 'agenda vazia' })
      var bruto = agenda[0].get('image_urls')
      var urls = []
      if (bruto && typeof bruto === 'object' && typeof bruto.length === 'number') {
        var soNum = bruto.length > 0
        for (var z = 0; z < bruto.length; z++) {
          if (typeof bruto[z] !== 'number') {
            soNum = false
            break
          }
        }
        if (soNum) {
          try {
            var s = ''
            for (var z2 = 0; z2 < bruto.length; z2++) s += String.fromCharCode(bruto[z2] & 0xff)
            var pj = JSON.parse(s)
            if (Array.isArray(pj)) urls = pj
          } catch (_) {}
        } else {
          urls = bruto
        }
      }
      if (!urls.length) return e.json(200, { ok: false, erro: 'sem foto na agenda' })

      var agora = new Date()
      var quando = agora.toISOString().replace('T', ' ').substring(0, 19) + '.000Z'

      var col = $app.findCollectionByNameOrId('scheduled_posts')
      var rec = new Record(col)
      rec.set('user_id', user.id)
      rec.set('created_by', 'sky-teste')
      rec.set('status', 'agendado')
      rec.set('scheduled_at', quando)
      rec.set('caption', 'SKY · teste interno de publicação. Sem compromisso.')
      rec.set('image_urls', [String(urls[0])])
      rec.set('attempt_count', 0)
      $app.saveNoValidate(rec)

      return e.json(200, {
        ok: true,
        criado: rec.id,
        quando: quando,
        aviso: 'o cron roda a cada 5 min; confira com acao=verificar em ~5 min',
      })
    }

    // ---------------- VERIFICAR ----------------
    if (acao === 'verificar') {
      var ts = $app.findRecordsByFilter('scheduled_posts', "created_by = 'sky-teste'", '', 10, 0)
      var res = []
      for (var t = 0; t < ts.length; t++) {
        res.push({
          id: ts[t].id,
          status: String(ts[t].getString('status') || ''),
          ig_post_id: String(ts[t].getString('ig_post_id') || ''),
          ig_permalink: String(ts[t].getString('ig_permalink') || ''),
          erro: String(ts[t].getString('error_message') || ''),
          tentativas: ts[t].getInt('attempt_count') || 0,
          quando: String(ts[t].getString('scheduled_at') || ''),
        })
      }
      var publicou = false
      for (var r = 0; r < res.length; r++) {
        if (res[r].status === 'publicado' && res[r].ig_post_id) publicou = true
      }
      return e.json(200, {
        ok: publicou,
        veredito: publicou
          ? 'CRON PUBLICOU SOZINHO: o publicador funciona de ponta a ponta.'
          : 'ainda nao publicou (ou falhou) — veja o campo erro',
        registros: res,
      })
    }

    // ---------------- LIMPAR ----------------
    if (acao === 'limpar') {
      var ts2 = $app.findRecordsByFilter('scheduled_posts', "created_by = 'sky-teste'", '', 10, 0)
      var apagadosIg = []
      var errosIg = []
      for (var m = 0; m < ts2.length; m++) {
        var mid = String(ts2[m].getString('ig_post_id') || '')
        if (mid && token) {
          try {
            var del = $http.send({
              url:
                G +
                '/' +
                encodeURIComponent(mid) +
                '?media_type=IMAGE&access_token=' +
                encodeURIComponent(token) +
                '&' +
                proof,
              method: 'DELETE',
              timeout: 30,
            })
            apagadosIg.push({
              id: mid,
              status: del.statusCode,
              resposta: String(del.raw || '').substring(0, 120),
            })
          } catch (err) {
            errosIg.push(mid + ': ' + String(err).substring(0, 100))
          }
        }
        try {
          $app.delete(ts2[m])
        } catch (_) {}
      }
      var restam = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-teste'",
        '',
        10,
        0,
      )
      return e.json(200, {
        ok: restam.length === 0,
        removidos_do_ig: apagadosIg,
        erros_ig: errosIg,
        restam_registros: restam.length,
      })
    }

    return e.json(400, { ok: false, erro: 'acao invalida (preparar|verificar|limpar)' })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
