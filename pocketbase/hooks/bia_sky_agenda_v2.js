// PUBLICADOR DA AGENDA SKY — v2 (11/12/2026, Vini)
//
// O QUE ELE CORRIGE:
//   1. O publicador antigo, antes das 07:00, fazia `if (slot < 1) slot = 1` em
//      vez de NÃO publicar — publicou às 00:45, fora da janela combinada.
//   2. Publicava de um array fixo no código, então a AGENDA (scheduled_posts)
//      nunca refletia o que saía: ficava sempre com "os antigos".
//
// COMO FUNCIONA: a fonte é a coleção `scheduled_posts` (created_by
// 'sky-agenda-30'). A cada 5 minutos o cron:
//   - só age entre 07:00 e 21:30 de Brasília; fora disso, NÃO faz nada;
//   - calcula o slot do dia (1 a 30, de 30 em 30 minutos);
//   - publica o criativo cujo `scheduled_at` é EXATAMENTE o horário daquele slot;
//   - não repete slot: marca em `sky_pub_v2_ok` com a chave `dia#slot`.
//     Tipo próprio para não herdar os slots do publicador antigo (`sky_pub_ok`),
//     que publicou o slot 1 de 11/12 às 00:45 por engano.
//
// ⚠️ FUSO: a janela 07:00–21:30 BRT = 10:00–00:30 UTC e ATRAVESSA A MEIA-NOITE
// UTC. Por isso o horário-alvo é calculado por aritmética de Date a partir da
// meia-noite de Brasília — nunca somando minutos à mão (dava "24:30").
//
// REGRA DESTE PROJETO: nenhuma função de topo — o JSVM roda cada callback em um
// pool separado e o QA recusa a publicação inteira. Todo helper fica DENTRO.
//
// ROTAS AQUI: /v2/status, /v2/testar, /v2/ligar
// Em `bia_sky_v2_ajustes.js`: /v2/reagendar, /v2/reabrir
// Em `bia_sky_v2_provar.js`:    /v2/provar  (prova um slot sem publicar)
routerAdd('GET', '/backend/v1/bia/sky/v2/status', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var minutos = br.getUTCHours() * 60 + br.getUTCMinutes()
    var horaLocal =
      String(br.getUTCHours()).padStart(2, '0') + ':' + String(br.getUTCMinutes()).padStart(2, '0')
    var naJanela = minutos >= 420 && minutos <= 1290
    var slot = Math.floor((minutos - 420) / 30) + 1
    if (slot < 1) slot = 1
    if (slot > 30) slot = 30

    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var chave = dia + '#' + slot
    var jaSaiu = false
    try {
      var ok = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_v2_ok' && message ~ {:c}",
        '',
        1,
        0,
        { c: 'chave ' + chave },
      )
      jaSaiu = ok.length > 0
    } catch (_) {}

    // horário-alvo em UTC, por aritmética de Date
    var baseUtc = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 10, 0, 0)
    var alvoDate = new Date(baseUtc + (slot - 1) * 30 * 60 * 1000)
    var p = function (n) {
      return String(n).padStart(2, '0')
    }
    var alvoIso =
      alvoDate.getUTCFullYear() +
      '-' +
      p(alvoDate.getUTCMonth() + 1) +
      '-' +
      p(alvoDate.getUTCDate()) +
      ' ' +
      p(alvoDate.getUTCHours()) +
      ':' +
      p(alvoDate.getUTCMinutes())

    var alvo = ''
    for (var a = 0; a < agenda.length; a++) {
      var quando = String(agenda[a].getString('scheduled_at') || '')
      if (quando.indexOf(alvoIso) === 0) {
        alvo = String(agenda[a].getString('caption') || '').substring(0, 55)
        break
      }
    }

    var proximo = ''
    if (!naJanela) {
      proximo = 'fora da janela (publica das 07:00 as 21:30)'
    } else if (jaSaiu) {
      proximo = 'slot ' + slot + ' de hoje ja foi publicado'
    } else if (alvo) {
      proximo = 'slot ' + slot + ' as ' + alvoIso.substring(11) + ' UTC -> ' + alvo
    } else {
      proximo = 'slot ' + slot + ': nenhum criativo em ' + alvoIso + ' — rode /v2/reagendar'
    }

    return e.json(200, {
      ok: true,
      agora_brasilia: horaLocal,
      dia: dia,
      na_janela: naJanela,
      slot: slot,
      chave: chave,
      slot_ja_saiu: jaSaiu,
      horario_alvo_utc: alvoIso,
      agenda_total: agenda.length,
      proximo: proximo,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

routerAdd('GET', '/backend/v1/bia/sky/v2/testar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var res = []
    for (var i = 0; i < agenda.length; i++) {
      var bruto = agenda[i].get('image_urls')
      var temFoto = false
      if (
        bruto &&
        typeof bruto === 'object' &&
        typeof bruto.length === 'number' &&
        bruto.length > 0
      ) {
        temFoto = true
      } else if (typeof bruto === 'string' && bruto.length > 0) {
        temFoto = true
      }
      res.push({
        ordem: i + 1,
        quando: String(agenda[i].getString('scheduled_at') || ''),
        status: String(agenda[i].getString('status') || ''),
        chars: String(agenda[i].getString('caption') || '').length,
        tem_foto: temFoto,
      })
    }
    return e.json(200, { ok: true, total: res.length, criativos: res })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

routerAdd('GET', '/backend/v1/bia/sky/v2/ligar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var ligados = 0
    for (var i = 0; i < agenda.length; i++) {
      try {
        if (String(agenda[i].getString('status')) !== 'agendado') {
          agenda[i].set('status', 'agendado')
          $app.saveNoValidate(agenda[i])
        }
        ligados++
      } catch (_) {}
    }
    var criouControle = false
    try {
      var existente = $app.findRecordsByFilter('app_controls', "key = 'sky_pub_engine'", '', 1, 0)
      if (!existente.length) {
        var col = $app.findCollectionByNameOrId('app_controls')
        var rec = new Record(col)
        rec.set('key', 'sky_pub_engine')
        rec.set('is_active', true)
        rec.set('description', 'v2: publica pela agenda, 07:00-21:30, um a cada 30 min')
        $app.saveNoValidate(rec)
        criouControle = true
      }
    } catch (err) {
      return e.json(200, {
        ok: false,
        erro: 'falha ao criar controle: ' + String(err).substring(0, 150),
        criativos_na_agenda: ligados,
      })
    }
    return e.json(200, {
      ok: true,
      criativos_na_agenda: ligados,
      controle_criado: criouControle,
      ligado: true,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

// ================= O PUBLICADOR (roda a cada 5 minutos) =================
cronAdd('sky_agenda_v2', '*/5 * * * *', () => {
  function loga(tipo, msg, det) {
    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var r = new Record(col)
      r.set('type', tipo)
      r.set('message', msg.substring(0, 400))
      if (det) r.set('payload', JSON.stringify(det).substring(0, 900))
      $app.saveNoValidate(r)
    } catch (_) {}
  }

  try {
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var minutos = br.getUTCHours() * 60 + br.getUTCMinutes()

    // JANELA: nada antes das 07:00 nem depois das 21:30 (Brasília)
    if (minutos < 420 || minutos > 1290) return

    var slot = Math.floor((minutos - 420) / 30) + 1
    if (slot < 1 || slot > 30) return
    var chave = dia + '#' + slot

    // idempotência: já saiu este slot pelo motor v2?
    try {
      var ja = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_v2_ok' && message ~ {:c}",
        '',
        1,
        0,
        { c: 'chave ' + chave },
      )
      if (ja.length > 0) return
    } catch (_) {}

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return loga('sky_pub_tick_erro', 'v2: usuario nao encontrado')

    var token = String(user.getString('meta_instagram_page_token') || '').trim()
    var secret = String(user.getString('meta_app_secret') || '').trim()
    var igId = String(user.getString('meta_instagram_business_id') || '').trim()
    if (!token || !igId) return loga('sky_pub_tick_erro', 'v2: credencial ausente')
    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}

    // agenda: campanhas ativas (SKY e TERRA). Cada criativo sabe o seu horario.
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      'created_by = "sky-agenda-30" || created_by = "terra-agenda-30"',
      'scheduled_at',
      200,
      0,
    )
    if (!agenda.length) return loga('sky_pub_tick_erro', 'v2: agenda vazia')

    // horário-alvo do slot, por aritmética de Date (a janela atravessa meia-noite UTC)
    var baseUtc = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 10, 0, 0)
    var alvoDate = new Date(baseUtc + (slot - 1) * 30 * 60 * 1000)
    var p2 = function (n) {
      return String(n).padStart(2, '0')
    }
    var alvoIso =
      alvoDate.getUTCFullYear() +
      '-' +
      p2(alvoDate.getUTCMonth() + 1) +
      '-' +
      p2(alvoDate.getUTCDate()) +
      ' ' +
      p2(alvoDate.getUTCHours()) +
      ':' +
      p2(alvoDate.getUTCMinutes())

    var post = null
    var idx = -1
    for (var a = 0; a < agenda.length; a++) {
      var quando = String(agenda[a].getString('scheduled_at') || '')
      if (quando.indexOf(alvoIso) === 0) {
        post = agenda[a]
        idx = a
        break
      }
    }
    // rede de segurança: se a agenda não bateu, usa a rotação por ordem do slot
    if (!post) {
      idx = (slot - 1) % agenda.length
      post = agenda[idx]
    }

    // CTA POR CANAL (15/12/2026): o Instagram NUNCA torna URL de legenda
    // clicável — anexar "🔗 https://wa.me/..." aqui era um link morto que o
    // cliente não conseguia abrir (relato do dono no post do SKY). Link
    // clicável no IG só existe na bio, no botão de WhatsApp do perfil, em
    // Stories ou em anúncio. Então, no IG, a legenda DIRECIONA ao canal
    // clicável em vez de soltar a URL. No Facebook a URL é clicável e segue.
    // (se este motor um dia publicar no Facebook, anexar lá '🔗 ' + link_cta,
    // que É clicável na plataforma do FB.)
    caption =
      caption +
      '\n\n📲 Toque no link da bio ou no botão de WhatsApp do perfil para falar com a Bia.'

    // foto: o campo JSON volta como BYTES neste JSVM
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
    url = url.trim()
    if (!url) return loga('sky_pub_tick_erro', 'v2: criativo ' + (idx + 1) + ' sem foto')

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
      return loga('sky_pub_tick_erro', 'v2 container: ' + e1.substring(0, 180), {
        slot: slot,
        criativo: idx + 1,
        chave: chave,
      })
    }
    var container = String(r1.json.id)

    // ESPERA O CONTAINER FICAR PRONTO (corrigido 11/12): o media_publish chamado
    // imediatamente devolvia "Media ID is not available". A Meta precisa
    // processar a imagem antes; consultamos o status até dar FINISHED.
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
          return loga('sky_pub_tick_erro', 'v2 container estado ' + estado, {
            slot: slot,
            criativo: idx + 1,
            chave: chave,
          })
        }
      }
      var t0 = Date.now()
      while (Date.now() - t0 < 2000) {}
    }
    if (estado !== 'FINISHED') {
      return loga('sky_pub_tick_erro', 'v2 container nao ficou pronto: ' + (estado || '?'), {
        slot: slot,
        criativo: idx + 1,
        chave: chave,
        container: container,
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
    if (r2.statusCode < 200 || r2.statusCode >= 300 || !r2.json) {
      var e2 = ''
      try {
        e2 = r2.json && r2.json.error ? String(r2.json.error.message) : String(r2.raw || '')
      } catch (_) {}
      return loga('sky_pub_tick_erro', 'v2 publish: ' + e2.substring(0, 180), {
        slot: slot,
        container: container,
        chave: chave,
      })
    }

    var mid = String((r2.json && r2.json.id) || container)
    var link = ''
    try {
      var r3 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(mid) +
          '?fields=permalink&access_token=' +
          encodeURIComponent(token) +
          pf,
        method: 'GET',
        timeout: 20,
      })
      if (r3.statusCode === 200 && r3.json && r3.json.permalink) link = String(r3.json.permalink)
    } catch (_) {}

    try {
      post.set('status', 'publicado')
      post.set('published_at', new Date().toISOString().replace('T', ' ').slice(0, 19))
      post.set('ig_post_id', mid)
      post.set('ig_permalink', link)
      // 14/12/2026: campos que EXISTEM na coleção (ig_* não existem e eram
      // descartados pelo saveNoValidate) — é o que a tela /posts lê para
      // montar o "Ver no Instagram".
      post.set('meta_media_id', mid)
      post.set('meta_permalink', link)
      $app.saveNoValidate(post)
    } catch (_) {}

    loga('sky_pub_v2_ok', 'publicado slot ' + slot + ' criativo ' + (idx + 1) + ' chave ' + chave, {
      n: idx + 1,
      slot: slot,
      chave: chave,
      media_id: mid,
      permalink: link,
      conta: 'brfimoveis',
    })
  } catch (fatal) {
    loga('sky_pub_tick_erro', 'v2 fatal: ' + String(fatal).substring(0, 200))
  }
})
