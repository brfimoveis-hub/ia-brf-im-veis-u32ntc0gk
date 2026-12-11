// PROVA DO MOTOR v2 SEM ESPERAR AS 07:00 (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/provar?k=...&slot=5
//
// Roda a MESMA lógica do cron para o slot pedido, mas sem publicar de fato:
// escolhe o criativo daquele slot de hoje, lê a foto (campo JSON em BYTES) e
// cria o CONTAINER na Meta (que baixa a imagem e valida a legenda). Nada
// aparece no perfil — o container expira sozinho.
//
// Serve para provar, antes das 07:00, que o motor v2 vai conseguir publicar.
routerAdd('GET', '/backend/v1/bia/sky/v2/provar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slot = parseInt(String(q.get('slot') || '1'), 10)
    if (isNaN(slot) || slot < 1) slot = 1
    if (slot > 30) slot = 30

    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')

    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(us[0].getString('meta_instagram_page_token') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()
    var igId = String(us[0].getString('meta_instagram_business_id') || '').trim()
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
    if (!post) {
      idx = (slot - 1) % agenda.length
      post = agenda[idx]
    }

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
    if (!url) return e.json(200, { ok: false, erro: 'criativo sem foto', criativo: idx + 1 })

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

    var out = {
      slot: slot,
      horario_utc: hhAlvo + ':' + mimAlvo,
      criativo: idx + 1,
      caption_chars: caption.length,
      foto_chars: url.length,
      container_status: r1.statusCode,
      nada_publicado: true,
    }
    if (r1.statusCode >= 200 && r1.statusCode < 300 && r1.json && r1.json.id) {
      out.ok = true
      out.container_id = String(r1.json.id)
      // consulta o estado do container
      var st = ''
      for (var t = 0; t < 8; t++) {
        var r2 = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(out.container_id) +
            '?fields=status_code&access_token=' +
            encodeURIComponent(token) +
            pf,
          method: 'GET',
          timeout: 25,
        })
        if (r2.statusCode === 200 && r2.json && r2.json.status_code) {
          st = String(r2.json.status_code)
          if (st === 'FINISHED' || st === 'ERROR' || st === 'EXPIRED') break
        }
        var t0 = Date.now()
        while (Date.now() - t0 < 2500) {}
      }
      out.container_estado = st
      out.ok = st === 'FINISHED'
      out.veredito =
        st === 'FINISHED'
          ? 'PROVADO: o motor v2 consegue publicar este slot. A Meta baixou a foto e aceitou a legenda.'
          : 'container criado, estado ' + (st || 'desconhecido')
    } else {
      out.ok = false
      try {
        out.erro = r1.json && r1.json.error ? String(r1.json.error.message) : String(r1.raw || '')
      } catch (_) {}
    }
    return e.json(200, out)
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
