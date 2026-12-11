// TERRÁ JURERÊ (LM329) — agenda de 30 criativos (11/12/2026, Vini)
//
// GET /backend/v1/bia/terra/criar?k=...&confirmar=SIM
//
// Monta a agenda do TERRÁ JURERÊ no mesmo molde do SKY: 30 criativos,
// created_by 'terra-agenda-30', que o motor `bia_sky_agenda_v2` publica de 30
// em 30 minutos entre 07:00 e 21:30.
//
// O TERRÁ ocupa os slots PARES (07:30, 08:30, ... 21:30) e o SKY os ÍMPARES
// (07:00, 08:00, ... 21:00). Assim sai um post a cada 30 minutos, sempre
// alternando de empreendimento — nenhum dos dois satura o perfil.
//
// ORIGEM DOS DADOS (conferidos na página oficial, nada inventado):
//   https://www.brfimoveis.com.br/329/imoveis/venda-lancamento-3-quartos-florianopolis-sc
//   código LM329 · R$ 3.246.735,84 · 3 suítes · 3 banheiros · 2 vagas cobertas
//   327,85 m² privativos (168 m² internos) · unidade 712 · frente norte
//   entrada R$ 900.000,00 em até 8x · 57 parcelas de R$ 25.233,72
//   9 reforços semestrais de R$ 100.934,87
//   lazer: piscina externa, piscina aquecida, spa, sauna, deck, academia,
//          espaço kids, salão de festas, espaço gourmet
//   23 fotos do próprio site (públicas — a Meta baixa por URL)
routerAdd('GET', '/backend/v1/bia/terra/criar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var FOTOS = [
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1711030300-945589921.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1711330300-398170610.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834310300-911152063.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834320300-401824704.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834360300-889023829.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834370300-258887025.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834370300-550542466.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834430300-415842757.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834440300-140710415.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834440300-66854982.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834470300-565069375.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834490300-237715342.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834530300-624914919.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834560300-161296165.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834560300-325061862.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1834590300-136946317.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835000300-452252673.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835010300-369093412.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835040300-107511439.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835060300-534110939.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835070300-8544138.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835200300-9651240.jpg',
      'https://www.brfimoveis.com.br/exportacao/fotos/20260410T1835210300-873419896.jpg',
    ]

    var POSTS = __POSTS__

    var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
    if (!us || !us.length) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })
    var user = us[0]

    var col = $app.findCollectionByNameOrId('scheduled_posts')

    // limpa a agenda do TERRÁ antes de gravar (idempotente)
    var antes = 0
    try {
      var velhos = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'terra-agenda-30'",
        '',
        200,
        0,
      )
      for (var i = 0; i < velhos.length; i++) {
        try {
          $app.delete(velhos[i])
          antes++
        } catch (_) {}
      }
    } catch (_) {}

    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var baseUtc = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 10, 0, 0)
    function p2(n) {
      return String(n).padStart(2, '0')
    }

    var criados = 0
    var comFoto = 0
    var erros = []
    for (var j = 0; j < POSTS.length; j++) {
      var d = POSTS[j]
      // slots PARES: 10:30 UTC + 60*j  ->  07:30 BRT, 08:30 BRT, ...
      var dt = new Date(baseUtc + (2 * j + 1) * 30 * 60 * 1000)
      var quando =
        dt.getUTCFullYear() +
        '-' +
        p2(dt.getUTCMonth() + 1) +
        '-' +
        p2(dt.getUTCDate()) +
        ' ' +
        p2(dt.getUTCHours()) +
        ':' +
        p2(dt.getUTCMinutes()) +
        ':00.000Z'
      try {
        var rec = new Record(col)
        rec.set('user_id', user.id)
        rec.set('created_by', 'terra-agenda-30')
        rec.set('status', 'agendado')
        rec.set('scheduled_at', quando)
        rec.set('caption', d.c)
        rec.set('image_urls', [FOTOS[d.f]])
        rec.set('attempt_count', 0)
        rec.set('error_message', '')
        $app.saveNoValidate(rec)
        criados++
        if (FOTOS[d.f]) comFoto++
      } catch (err) {
        erros.push(d.n + ': ' + String(err).substring(0, 90))
      }
    }

    var conf = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'terra-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    return e.json(200, {
      ok: erros.length === 0 && conf.length === POSTS.length,
      apagados_antes: antes,
      criados: criados,
      relidos: conf.length,
      com_foto: comFoto,
      primeiro: conf.length ? String(conf[0].getString('scheduled_at')) : '',
      ultimo: conf.length ? String(conf[conf.length - 1].getString('scheduled_at')) : '',
      erros: erros,
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
