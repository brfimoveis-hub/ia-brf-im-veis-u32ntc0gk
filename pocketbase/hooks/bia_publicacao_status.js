// ============================================================================
// ACOMPANHAMENTO DA PUBLICAÇÃO — uma rota só (12/12/2026, Vini)
//
// GET /backend/v1/bia/publicacao/status?k=brf-analista-2026[&n=6]
//
// POR QUE EXISTE: o dono pediu "uma coisa consistente, onde eu acompanho".
// Antes era preciso olhar três lugares (agenda, log, perfil). Agora esta rota
// responde a pergunta inteira, lendo O PERFIL e não só a nossa agenda:
//
//   1. quantos posts saíram HOJE (pelo horário real do perfil);
//   2. quantos saíram COM contato no texto (a Bia citada);
//   3. qual foi a última falha e por quê;
//   4. para onde leva a bio do perfil;
//   5. o VEREDITO do caminho: o cliente que vê o post consegue chegar na Bia?
//
// A ordem é a do caminho real do cliente:
//     post -> perfil -> link da bio -> site -> botão -> WhatsApp
// Basta um elo quebrado para o post perder o cliente.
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
      // timestamp vem em UTC: converte para o dia de Brasília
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

    // ---------- 3) agenda interna (o que ainda está por sair) ----------
    var pendentes = []
    try {
      var agenda = $app.findRecordsByFilter(
        'scheduled_posts',
        'created_by = "sky-agenda-30" || created_by = "terra-agenda-30"',
        'scheduled_at',
        200,
        0,
      )
      for (var a = 0; a < agenda.length; a++) {
        if (String(agenda[a].getString('status')) !== 'publicado') {
          pendentes.push({
            quando: String(agenda[a].getString('scheduled_at') || ''),
            criado_por: String(agenda[a].getString('created_by') || ''),
          })
        }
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

    // ---------- 5) a bio: para onde o post manda o cliente ----------
    var bio = ''
    var linkBio = ''
    var bioLevaWhats = false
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
        linkBio = String(r2.json.website || '')
        if (linkBio.indexOf('wa.me') !== -1) bioLevaWhats = true
        if (linkBio.indexOf('whatsapp') !== -1) bioLevaWhats = true
        if (linkBio.indexOf('99209') !== -1) bioLevaWhats = true
      }
    } catch (_) {}

    // ---------- 6) veredito do caminho ----------
    // O elo do SITE é medido por fora: o botão flutuante do site abre um
    // formulário que bloqueia o Enviar quando falta campo. Está registrado
    // aqui como constante porque a rota não pode navegar no site do dono.
    var elos = []
    elos.push({
      elo: 'post com convite para a Bia',
      ok: hojeComContato > 0,
      detalhe: hojeComContato + ' de ' + hoje + ' posts de hoje',
    })
    elos.push({ elo: 'bio do perfil', ok: !!linkBio, detalhe: linkBio || 'sem link' })
    var vaiParaSite = linkBio.indexOf('brfimoveis.com.br') !== -1
    elos.push({
      elo: 'bio manda para o WhatsApp',
      ok: bioLevaWhats,
      detalhe: bioLevaWhats ? 'sim' : 'nao — manda para ' + (linkBio || 'nada'),
    })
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

    return e.json(200, {
      ok: true,
      dia_brasilia: dia,
      perfil: {
        usuario: String(r2 && r2.json ? r2.json.username || '' : ''),
        link_da_bio: linkBio,
        bio: bio,
      },
      hoje: { posts: hoje, com_convite_para_bia: hojeComContato },
      ultimos: lista,
      ainda_na_agenda: pendentes.length,
      ultima_falha: ultimaFalha,
      ultima_falha_quando: ultimaFalhaQuando,
      caminho_ate_a_bia: elos,
      elos_quebrados: quebrados,
      veredito:
        quebrados === 0
          ? 'O caminho do post ate a Bia esta inteiro.'
          : quebrados + ' elo(s) quebrado(s) no caminho do post ate a Bia.',
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
