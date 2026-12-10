// LIGAR / DESLIGAR A AGENDA SKY (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/agenda/ligar?k=...&confirmar=SIM
//   passa os 30 posts de 'rascunho' para 'agendado' -> o cron do projeto
//   (cron_publish_scheduled_posts, */5) publica cada um no seu horário.
//
// GET /backend/v1/bia/sky/agenda/desligar?k=...&confirmar=SIM
//   volta tudo para 'rascunho' (para a publicação imediatamente).
//
// O QUE O PUBLICADOR EXIGE (lido em instagram_scheduled_posts.js):
//   status = 'agendado' && scheduled_at != '' && scheduled_at <= agora
//   imagem: image_urls (nosso caso) ou images (arquivo)
//   canais: sem o campo `channels`, publica SÓ no Instagram (legado do piloto)
//   token: meta_instagram_page_token da Pagina; IG em meta_instagram_business_id
//
// TRAVA DE ESPAÇAMENTO: on_scheduled_post_spacing exige >=60 min entre posts
// 'agendado' do mesmo usuário. Nossa agenda é 1 por dia, muito acima disso —
// se der erro, a mensagem diz qual horário conflitou.
routerAdd('GET', '/backend/v1/bia/sky/agenda/ligar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var mudados = 0
    var erros = []
    for (var i = 0; i < lista.length; i++) {
      var P = lista[i]
      try {
        P.set('status', 'agendado')
        $app.saveNoValidate(P)
        mudados++
      } catch (err) {
        erros.push(P.getString('scheduled_at') + ': ' + String(err).substring(0, 100))
      }
    }

    // prova: conta por status
    var conf = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    var agendados = 0
    var rascunhos = 0
    var comFoto = 0
    var primeiro = ''
    for (var j = 0; j < conf.length; j++) {
      var st = conf[j].getString('status')
      if (st === 'agendado') agendados++
      if (st === 'rascunho') rascunhos++
      var f = conf[j].get('image_urls')
      if (Array.isArray(f) && f.length > 0) comFoto++
      if (!primeiro) primeiro = conf[j].getString('scheduled_at')
    }

    return e.json(200, {
      ok: erros.length === 0,
      mudados: mudados,
      total: conf.length,
      agendados: agendados,
      rascunhos: rascunhos,
      com_foto: comFoto,
      primeiro: primeiro,
      erros: erros,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})

routerAdd('GET', '/backend/v1/bia/sky/agenda/desligar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30' && status = 'agendado'",
      '',
      60,
      0,
    )
    var voltou = 0
    for (var i = 0; i < lista.length; i++) {
      try {
        lista[i].set('status', 'rascunho')
        $app.saveNoValidate(lista[i])
        voltou++
      } catch (_) {}
    }
    return e.json(200, { ok: true, voltaram_para_rascunho: voltou })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
