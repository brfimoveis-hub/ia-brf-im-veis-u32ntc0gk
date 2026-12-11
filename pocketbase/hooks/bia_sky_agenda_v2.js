// PUBLICADOR DA AGENDA SKY — v2 (11/12/2026, Vini)
//
// O QUE ELE CORRIGE:
//   1. O publicador antigo, antes das 07:00, fazia `if (slot < 1) slot = 1` em
//      vez de NÃO publicar — publicou às 00:45, fora da janela.
//   2. Publicava de um array fixo no código, então a AGENDA (scheduled_posts)
//      nunca refletia o que saía: ficava sempre com "os antigos".
//
// COMO FUNCIONA AGORA: a fonte é a coleção `scheduled_posts` (created_by
// 'sky-agenda-30'). A cada 5 minutos o cron:
//   - só age entre 07:00 e 21:30 de Brasília; fora disso, NÃO faz nada;
//   - calcula o slot do dia (1 a 30, de 30 em 30 minutos);
//   - publica o criativo cujo `scheduled_at` cai naquele slot de hoje;
//   - não repete slot (idempotência por `dia#slot`), respeitando a isenção
//     `sky_pub_slot_reaberto`.
//
// REGRA DESTE PROJETO: nenhuma função de topo — o JSVM roda cada callback em um
// pool separado e o QA recusa (`top-level declaration ... referenced inside a
// callback`). Por isso todo helper é declarado DENTRO de cada handler.
//
// ROTAS:
//   GET /bia/sky/v2/status?k=...                    o que vai sair agora
//   GET /bia/sky/v2/testar?k=...                    lista os criativos
//   GET /bia/sky/v2/reagendar?k=...&confirmar=SIM   põe os 30 de HOJE, 07:00-21:30
//   GET /bia/sky/v2/ligar?k=...&confirmar=SIM       marca 'agendado'
//   GET /bia/sky/v2/reabrir?k=...&confirmar=SIM     reabre um slot já publicado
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

    var isento = false
    try {
      var re = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_slot_reaberto' && message ~ {:c}",
        '',
        1,
        0,
        { c: chave },
      )
      isento = re.length > 0
    } catch (_) {}
    var jaSaiu = false
    if (!isento) {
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
    }

    // qual criativo corresponde a este slot hoje
    var alvo = ''
    var mm2 = 600 + (slot - 1) * 30
    var hhAlvo = String(Math.floor(mm2 / 60)).padStart(2, '0')
    var mimAlvo = String(mm2 % 60).padStart(2, '0')
    for (var a = 0; a < agenda.length; a++) {
      var quando = String(agenda[a].getString('scheduled_at') || '')
      if (quando.indexOf(dia) === 0 && quando.indexOf(hhAlvo + ':' + mimAlvo) >= 0) {
        alvo = String(agenda[a].getString('caption') || '').substring(0, 60)
        break
      }
    }

    var proximo = ''
    if (!naJanela) {
      proximo = 'fora da janela (publica das 07:00 as 21:30)'
    } else if (jaSaiu) {
      proximo = 'slot ' + slot + ' de hoje ja foi publicado'
    } else if (alvo) {
      proximo = 'slot ' + slot + ' (' + hhAlvo + ':' + mimAlvo + ' UTC) -> ' + alvo
    } else {
      proximo = 'slot ' + slot + ': nenhum criativo no horario de hoje — rode /v2/reagendar'
    }

    return e.json(200, {
      ok: true,
      agora_brasilia: horaLocal,
      dia: dia,
      na_janela: naJanela,
      slot: slot,
      chave: chave,
      slot_ja_saiu: jaSaiu,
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

// Põe os 30 criativos no DIA DE HOJE, de 30 em 30 minutos, das 07:00 às 21:30.
routerAdd('GET', '/backend/v1/bia/sky/v2/reagendar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var ano = br.getUTCFullYear()
    var mes = br.getUTCMonth()
    var diaNum = br.getUTCDate()

    // ordem de criação = ordem dos criativos 1..30
    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!agenda.length) return e.json(200, { ok: false, erro: 'agenda vazia' })

    // guarda a legenda para reordenar depois (a ordem atual é por data antiga)
    var ordem = []
    for (var i = 0; i < agenda.length; i++) ordem.push(agenda[i])

    var mudados = 0
    var erros = []
    for (var j = 0; j < ordem.length; j++) {
      // slot j+1 => 07:00 BRT + 30*j  => 10:00 UTC + 30*j
      var mm = 600 + j * 30
      var quando =
        ano +
        '-' +
        String(mes + 1).padStart(2, '0') +
        '-' +
        String(diaNum).padStart(2, '0') +
        ' ' +
        String(Math.floor(mm / 60)).padStart(2, '0') +
        ':' +
        String(mm % 60).padStart(2, '0') +
        ':00.000Z'
      try {
        ordem[j].set('scheduled_at', quando)
        ordem[j].set('status', 'agendado')
        $app.saveNoValidate(ordem[j])
        mudados++
      } catch (err) {
        erros.push(j + 1 + ': ' + String(err).substring(0, 90))
      }
    }

    var conf = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    return e.json(200, {
      ok: erros.length === 0,
      reagendados: mudados,
      primeiro: conf.length ? String(conf[0].getString('scheduled_at')) : '',
      ultimo: conf.length ? String(conf[conf.length - 1].getString('scheduled_at')) : '',
      erros: erros,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})

routerAdd('GET', '/backend/v1/bia/sky/v2/reabrir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var chave = String(q.get('chave') || '').trim()
    if (!chave) {
      var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
      var dia =
        br.getUTCFullYear() +
        '-' +
        String(br.getUTCMonth() + 1).padStart(2, '0') +
        '-' +
        String(br.getUTCDate()).padStart(2, '0')
      chave = dia + '#1'
    }
    var col = $app.findCollectionByNameOrId('system_logs')
    var r = new Record(col)
    r.set('type', 'sky_pub_slot_reaberto')
    r.set('message', 'slot reaberto: ' + chave)
    $app.saveNoValidate(r)
    return e.json(200, { ok: true, chave_reaberta: chave })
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

    // idempotência (com isenção por `sky_pub_slot_reaberto`)
    var isento = false
    try {
      var re = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_slot_reaberto' && message ~ {:c}",
        '',
        1,
        0,
        { c: chave },
      )
      isento = re.length > 0
    } catch (_) {}
    if (!isento) {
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
    }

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

    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!agenda.length) return loga('sky_pub_tick_erro', 'v2: agenda vazia')

    // criativo do slot de hoje (10:00 UTC + 30*(slot-1) min)
    var mmAlvo = 600 + (slot - 1) * 30
    var hhAlvo = String(Math.floor(mmAlvo / 60)).padStart(2, '0')
    var mimAlvo = String(mmAlvo % 60).padStart(2, '0')

    var post = null
    var idx = -1
    for (var a = 0; a < agenda.length; a++) {
      var quando = String(agenda[a].getString('scheduled_at') || '')
      if (quando.indexOf(dia) === 0 && quando.indexOf(hhAlvo + ':' + mimAlvo) >= 0) {
        post = agenda[a]
        idx = a
        break
      }
    }
    // se a agenda não estiver no horário de hoje, usa a rotação por ordem
    if (!post) {
      idx = (slot - 1) % agenda.length
      post = agenda[idx]
    }

    var caption = String(post.getString('caption') || '')
    var cta = String(post.getString('link_cta') || '').trim()
    if (cta) caption = caption ? caption + '\n\n🔗 ' + cta : '🔗 ' + cta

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
