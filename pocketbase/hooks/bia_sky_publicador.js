// PUBLICADOR DA CAMPANHA SKY — publica em @brfimoveis (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/publicar?k=brf-analista-2026[&n=7][&slot=3][&sim=SIM]
// GET /backend/v1/bia/sky/teste_cron?k=brf-analista-2026
// GET /backend/v1/bia/sky/status?k=brf-analista-2026
//
// POR QUE ESTE ARQUIVO: o conector do Maestro só alcança a conta pessoal
// (@maurobrfimoveis). O token de PÁGINA gravado no CRM aponta para a Página
// "www.brfimoveis.com.br", cujo Instagram vinculado é @brfimoveis
// (id 17841418593400936). É por aqui que a campanha publica.
//
// ============================================================================
// ⚠️ MUDANÇA DE 11/12/2026 — ESTE ARQUIVO NÃO PUBLICA MAIS SOZINHO
// ============================================================================
// O cron `sky_publicador` foi DESATIVADO. Dois defeitos:
//   1. Antes das 07:00 ele fazia `if (slot < 1) slot = 1` em vez de não agir —
//      publicou o criativo 1 às 00:45, fora da janela combinada.
//   2. Ele publicava de um array fixo aqui no código, então a AGENDA
//      (`scheduled_posts`) nunca refletia o que saía.
// A publicação agora é do `bia_sky_agenda_v2.js`, que lê a agenda e só age
// entre 07:00 e 21:30. AS ROTAS ABAIXO CONTINUAM VALENDO para teste manual.
//
// Rotas mantidas: /bia/sky/publicar (força um agora), /bia/sky/teste_cron
// (mostra sem publicar), /bia/sky/status (o que já saiu por criativo).
// ============================================================================

// ============================================================================
// STATUS — o que saiu por criativo, os ticks e as falhas
// ============================================================================
routerAdd('GET', '/backend/v1/bia/sky/status', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var porCriativo = []
    try {
      var ok = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_ok'", '-created', 400, 0)
      var mapa = {}
      for (var i = 0; i < ok.length; i++) {
        var det = null
        try {
          det = JSON.parse(String(ok[i].getString('payload') || '{}'))
        } catch (_) {}
        if (!det || !det.n) continue
        var n = det.n
        if (!mapa[n]) mapa[n] = { n: n, vezes: 0, permalink: '', quando: '' }
        mapa[n].vezes++
        if (!mapa[n].permalink && det.permalink) mapa[n].permalink = det.permalink
        if (!mapa[n].quando) mapa[n].quando = String(ok[i].getString('created') || '')
      }
      for (var k in mapa) porCriativo.push(mapa[k])
      porCriativo.sort(function (a, b) {
        return a.n - b.n
      })
    } catch (_) {}

    var ticks = 0
    var falhas = []
    try {
      var t = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_tick'", '-created', 50, 0)
      ticks = t.length
    } catch (_) {}
    try {
      var f = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_tick_erro'",
        '-created',
        10,
        0,
      )
      for (var j = 0; j < f.length; j++) {
        falhas.push({
          quando: String(f[j].getString('created') || ''),
          msg: String(f[j].getString('message') || '').substring(0, 160),
        })
      }
    } catch (_) {}

    return e.json(200, {
      ok: true,
      motor: 'v2 (bia_sky_agenda_v2)',
      criativos_publicados: porCriativo.length,
      por_criativo: porCriativo,
      ticks_recentes: ticks,
      falhas_recentes: falhas,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

// ============================================================================
// TESTE — mostra o que sairia agora, sem publicar
// ============================================================================
routerAdd('GET', '/backend/v1/bia/sky/teste_cron', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var minutos = br.getUTCHours() * 60 + br.getUTCMinutes()
    var naJanela = minutos >= 420 && minutos <= 1290
    var slot = Math.floor((minutos - 420) / 30) + 1
    if (slot < 1) slot = 1
    if (slot > 30) slot = 30
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var idx = agenda.length ? (slot - 1) % agenda.length : -1
    return e.json(200, {
      ok: true,
      motor: 'v2',
      hora_brasilia:
        String(br.getUTCHours()).padStart(2, '0') +
        ':' +
        String(br.getUTCMinutes()).padStart(2, '0'),
      na_janela: naJanela,
      slot: slot,
      chave: dia + '#' + slot,
      criativo: idx >= 0 ? idx + 1 : null,
      simulacao: 'nada foi publicado por esta rota',
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

// ============================================================================
// PUBLICAR AGORA — teste manual de UM criativo (não é o caminho automático)
// ============================================================================
routerAdd('GET', '/backend/v1/bia/sky/publicar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var sim = String(q.get('sim') || '') === 'SIM'
    var nPedido = parseInt(String(q.get('n') || '0'), 10)

    var user = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!user || !user.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(user[0].getString('meta_instagram_page_token') || '').trim()
    var secret = String(user[0].getString('meta_app_secret') || '').trim()
    var igId = String(user[0].getString('meta_instagram_business_id') || '').trim()
    if (!token || !igId) return e.json(200, { ok: false, erro: 'credencial ausente' })
    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!agenda.length) return e.json(200, { ok: false, erro: 'agenda vazia' })

    var idx = nPedido > 0 ? (nPedido - 1) % agenda.length : 0
    var post = agenda[idx]
    var caption = String(post.getString('caption') || '')

    var bruto = post.get('image_urls')
    var url = ''
    if (typeof bruto === 'string') {
      try {
        var pj = JSON.parse(bruto)
        if (Array.isArray(pj) && pj.length) url = String(pj[0])
      } catch (_) {
        if (bruto.indexOf('http') === 0) url = bruto
      }
    } else if (bruto && typeof bruto === 'object' && typeof bruto.length === 'number') {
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
          var pj2 = JSON.parse(s)
          if (Array.isArray(pj2) && pj2.length) url = String(pj2[0])
        } catch (_) {}
      } else if (bruto.length) {
        url = String(bruto[0])
      }
    }
    if (!url) return e.json(200, { ok: false, erro: 'criativo sem foto' })

    if (sim) {
      return e.json(200, {
        ok: true,
        sim: true,
        criativo: idx + 1,
        caption_chars: caption.length,
        foto_chars: url.length,
        simulacao: 'nada foi publicado',
      })
    }

    var G = 'https://graph.facebook.com/v22.0'
    var r1 = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media?image_url=' +
        encodeURIComponent(url) +
        '&caption=' +
        encodeURIComponent(caption) +
        '&access_token=' +
        encodeURIComponent(token) +
        pf,
      method: 'POST',
      timeout: 90,
    })
    if (r1.statusCode < 200 || r1.statusCode >= 300 || !r1.json || !r1.json.id) {
      var e1 = ''
      try {
        e1 = r1.json && r1.json.error ? String(r1.json.error.message) : String(r1.raw || '')
      } catch (_) {}
      return e.json(200, { ok: false, etapa: 'container', erro: e1.substring(0, 200) })
    }
    var container = String(r1.json.id)

    // ESPERA O CONTAINER FICAR PRONTO (11/12): publicar imediatamente devolve
    // "Media ID is not available". Consulta o status ate FINISHED.
    var estado = ''
    for (var tent = 0; tent < 15; tent++) {
      var rc = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(container) +
          '?fields=status_code&access_token=' +
          encodeURIComponent(token) +
          pf,
        method: 'GET',
        timeout: 25,
      })
      if (rc.statusCode === 200 && rc.json && rc.json.status_code) {
        estado = String(rc.json.status_code)
        if (estado === 'FINISHED') break
        if (estado === 'ERROR' || estado === 'EXPIRED') {
          return e.json(200, { ok: false, etapa: 'container', erro: 'estado ' + estado })
        }
      }
      var t0 = Date.now()
      while (Date.now() - t0 < 2000) {}
    }
    if (estado !== 'FINISHED') {
      return e.json(200, {
        ok: false,
        etapa: 'container',
        erro: 'nao ficou pronto: ' + (estado || '?'),
      })
    }

    var r2 = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media_publish?creation_id=' +
        encodeURIComponent(container) +
        '&access_token=' +
        encodeURIComponent(token) +
        pf,
      method: 'POST',
      timeout: 60,
    })
    if (r2.statusCode < 200 || r2.statusCode >= 300) {
      var e2 = ''
      try {
        e2 = r2.json && r2.json.error ? String(r2.json.error.message) : String(r2.raw || '')
      } catch (_) {}
      return e.json(200, { ok: false, etapa: 'publish', erro: e2.substring(0, 200) })
    }

    return e.json(200, {
      ok: true,
      criativo: idx + 1,
      media_id: String((r2.json && r2.json.id) || container),
      aviso: 'publicado manualmente por esta rota',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
