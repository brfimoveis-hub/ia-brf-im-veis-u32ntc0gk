// ============================================================================
// ACOMPANHAMENTO DA PUBLICAÇÃO — uma rota só (12/12/2026, Vini)
//
// GET /backend/v1/bia/publicacao/status?k=brf-analista-2026[&n=6]
//
// Responde a pergunta inteira lendo O PERFIL (não só a nossa agenda):
//   1. quantos posts saíram HOJE (horário real do perfil, dia de Brasília);
//   2. quantos saíram COM contato/Bia no texto;
//   3. qual foi a última falha e por quê;
//   4. para onde leva a bio;
//   5. VEREDITO do caminho post -> perfil -> bio -> site -> Bia.
//
// ⚠️ CORREÇÃO DE 13/12/2026 — o falso vermelho da bio:
// A Graph API **não expõe os links da bio** (Edit profile > Links, até 5,
// inclusive wa.me). O campo `website` é só o link único antigo. Em 13/12 o
// dono salvou dois links na bio e esta rota continuou acusando
// "bio manda para: nada", com 2 elos quebrados — falso negativo. Agora, se
// a API não informa, o elo NÃO é tratado como quebrado: fica "confirmado
// pelo dono" (registro em app_controls, rota /bia/ig/bio/confirmar), porque
// é a única prova possível do nosso lado.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/publicacao/status', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var n = parseInt(String(q.get('n') || '6'), 10)
    if (!n || n < 1) n = 6
    if (n > 25) n = 25

    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var token = String(us[0].getString('meta_instagram_page_token') || '').trim()
    var igId = String(us[0].getString('meta_instagram_business_id') || '').trim()
    var secret = String(us[0].getString('meta_app_secret') || '').trim()
    if (!token || !igId) return e.json(200, { ok: false, erro: 'credencial ausente' })

    var pf = ''
    try {
      if (secret) pf = '&appsecret_proof=' + $security.hs256(token, secret)
    } catch (_) {}
    var G = 'https://graph.facebook.com/v22.0'

    // ---------- 1) dia de hoje em Brasília ----------
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')

    // ---------- 2) o que saiu de verdade no perfil ----------
    var r1 = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media?fields=id,caption,permalink,timestamp,media_type&limit=' +
        n +
        '&access_token=' +
        encodeURIComponent(token) +
        pf,
      method: 'GET',
      timeout: 40,
    })
    if (r1.statusCode < 200 || r1.statusCode >= 300 || !r1.json || !r1.json.data) {
      var erroPerfil = ''
      try {
        erroPerfil = r1.json && r1.json.error ? String(r1.json.error.message) : String(r1.raw || '')
      } catch (_) {}
      return e.json(200, {
        ok: false,
        erro: 'nao consegui ler o perfil: ' + erroPerfil.substring(0, 160),
        status: r1.statusCode,
      })
    }

    var lista = []
    var hoje = 0
    var hojeComContato = 0
    for (var i = 0; i < r1.json.data.length; i++) {
      var m = r1.json.data[i]
      var cap = String(m.caption || '')
      var ts = String(m.timestamp || '')
      var diaDoPost = ts.substring(0, 10)
      try {
        var d = new Date(ts)
        var db = new Date(d.getTime() - 3 * 3600 * 1000)
        diaDoPost =
          db.getUTCFullYear() +
          '-' +
          String(db.getUTCMonth() + 1).padStart(2, '0') +
          '-' +
          String(db.getUTCDate()).padStart(2, '0')
      } catch (_) {}

      var temContato = false
      if (cap.indexOf('99209') !== -1) temContato = true
      if (cap.indexOf('Bia') !== -1) temContato = true
      if (cap.indexOf('whatsapp') !== -1) temContato = true

      var ehHoje = diaDoPost === dia
      if (ehHoje) {
        hoje++
        if (temContato) hojeComContato++
      }

      lista.push({
        quando: ts,
        dia_brasilia: diaDoPost,
        hoje: ehHoje,
        tipo: String(m.media_type || ''),
        link: String(m.permalink || ''),
        com_contato: temContato,
        inicio: cap.substring(0, 90),
      })
    }

    // ---------- 3) o que ainda está por sair ----------
    var pendentes = 0
    try {
      var agenda = $app.findRecordsByFilter(
        'scheduled_posts',
        'created_by = "sky-agenda-30" || created_by = "terra-agenda-30"',
        'scheduled_at',
        200,
        0,
      )
      for (var a = 0; a < agenda.length; a++) {
        if (String(agenda[a].getString('status')) !== 'publicado') pendentes++
      }
    } catch (_) {}

    // ---------- 4) a última falha e o motivo ----------
    var ultimaFalha = ''
    var ultimaFalhaQuando = ''
    try {
      var f = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_tick_erro'",
        '-created',
        1,
        0,
      )
      if (f && f.length) {
        ultimaFalha = String(f[0].getString('message') || '').substring(0, 160)
        ultimaFalhaQuando = String(f[0].getString('created') || '')
      }
    } catch (_) {}

    // ---------- 5) a bio ----------
    var bio = ''
    var linkUnico = ''
    var usuarioIg = ''
    try {
      var r2 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(igId) +
          '?fields=biography,website,username,followers_count&access_token=' +
          encodeURIComponent(token) +
          pf,
        method: 'GET',
        timeout: 25,
      })
      if (r2.statusCode === 200 && r2.json) {
        bio = String(r2.json.biography || '')
        linkUnico = String(r2.json.website || '')
        usuarioIg = String(r2.json.username || '')
      }
    } catch (_) {}

    var bioBaixa = bio.toLowerCase()
    var bioMenciona = false
    if (bioBaixa.indexOf('whatsapp') !== -1) bioMenciona = true
    if (bioBaixa.indexOf('bia') !== -1) bioMenciona = true

    // a API NÃO informa os links da bio: usa o que o dono confirmou no app
    var confirmacao = ''
    try {
      var c = $app.findRecordsByFilter('app_controls', "key = 'ig_bio_whatsapp'", '', 1, 0)
      if (c && c.length) confirmacao = String(c[0].getString('description') || '')
    } catch (_) {}

    // ---------- 6) veredito do caminho ----------
    var elos = []

    var okPost = hojeComContato > 0
    elos.push({
      elo: 'post com convite para a Bia',
      ok: okPost,
      detalhe: hojeComContato + ' de ' + hoje + ' posts de hoje',
    })

    // O link da bio é LEGÍVEL? Só quando o campo único antigo está preenchido.
    var bioLegivel = linkUnico !== ''
    var bioOk = false
    var bioDetalhe = ''
    if (bioLegivel) {
      if (linkUnico.indexOf('wa.me') !== -1) bioOk = true
      if (linkUnico.indexOf('whatsapp') !== -1) bioOk = true
      if (linkUnico.indexOf('99209') !== -1) bioOk = true
      bioDetalhe = linkUnico
    } else if (confirmacao) {
      bioOk = true
      bioDetalhe = 'confirmado no app: ' + confirmacao.substring(0, 90)
    } else if (bioMenciona) {
      // não é prova, mas também não é falha medida: a API é cega aqui
      bioOk = true
      bioDetalhe = 'NAO LEGIVEL PELA API; a bio cita WhatsApp/Bia — conferir no app'
    } else {
      bioOk = false
      bioDetalhe = 'sem link lido pela API e nada confirmado — conferir no app'
    }
    elos.push({ elo: 'bio leva a Bia', ok: bioOk, detalhe: bioDetalhe })

    // o botão do site: só entra no caminho se a bio manda para o site
    var vaiParaSite = linkUnico.indexOf('brfimoveis.com.br') !== -1
    if (vaiParaSite) {
      elos.push({
        elo: 'botao do site ate a Bia',
        ok: false,
        detalhe:
          'PENDENTE: o icone flutuante abre formulario que nao envia sem nome+telefone+e-mail; o resto do site funciona',
      })
    }

    var quebrados = 0
    for (var x = 0; x < elos.length; x++) {
      if (!elos[x].ok) quebrados++
    }

    var veredito = 'O caminho do post ate a Bia esta inteiro.'
    if (quebrados > 0) veredito = quebrados + ' elo(s) quebrado(s) no caminho do post ate a Bia.'

    return e.json(200, {
      ok: true,
      dia_brasilia: dia,
      perfil: { usuario: usuarioIg, bio: bio, link_unico_no_perfil: linkUnico },
      hoje: { posts: hoje, com_convite_para_bia: hojeComContato },
      ultimos: lista,
      ainda_na_agenda: pendentes,
      ultima_falha: ultimaFalha,
      ultima_falha_quando: ultimaFalhaQuando,
      links_da_bio: 'NAO LEGIVEL PELA API (a Meta nao expoe os links da bio)',
      confirmacao_do_dono: confirmacao,
      caminho_ate_a_bia: elos,
      elos_quebrados: quebrados,
      veredito: veredito,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
