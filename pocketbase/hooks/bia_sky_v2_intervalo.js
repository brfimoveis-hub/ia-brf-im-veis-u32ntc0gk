// INTERVALO ENTRE POSTS (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/intervalo?k=...&min=30&confirmar=SIM
//
// POR QUE EXISTE: o hook `on_scheduled_post_spacing.js` exige, por padrão, 60
// minutos entre posts 'agendado' do mesmo usuário. O desenho do Mauro é um post
// a cada 30 minutos, então metade da agenda era RECUSADA ao salvar (erro
// "...muito perto do post das 07:00...").
//
// O hook lê `users.posts_min_interval_minutes` e respeita quando o valor é > 0.
// Esta rota grava esse campo em 30 (ou no valor pedido).
//
// Também mostra o estado atual, para conferência.
routerAdd('GET', '/backend/v1/bia/sky/v2/intervalo', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var user = us[0]

    var atual = 0
    try {
      atual = user.getInt('posts_min_interval_minutes') || 0
    } catch (_) {}

    var pedido = parseInt(String(q.get('min') || '0'), 10)
    if (pedido > 0) {
      if (String(q.get('confirmar') || '') !== 'SIM') {
        return e.json(400, {
          ok: false,
          erro: 'passe &confirmar=SIM para gravar',
          intervalo_atual: atual,
          vai_gravar: pedido,
          nada_alterado: true,
        })
      }
      try {
        user.set('posts_min_interval_minutes', pedido)
        $app.saveNoValidate(user)
      } catch (err) {
        return e.json(200, {
          ok: false,
          erro: 'falha ao gravar: ' + String(err).substring(0, 180),
          intervalo_atual: atual,
        })
      }
      // confere relendo
      var conf = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      var depois = 0
      try {
        depois = conf[0].getInt('posts_min_interval_minutes') || 0
      } catch (_) {}
      return e.json(200, {
        ok: depois === pedido,
        intervalo_antes: atual,
        intervalo_agora: depois,
        efeito: 'a trava de espacamento passa a exigir ' + depois + ' min entre posts',
      })
    }

    return e.json(200, { ok: true, intervalo_atual: atual })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
