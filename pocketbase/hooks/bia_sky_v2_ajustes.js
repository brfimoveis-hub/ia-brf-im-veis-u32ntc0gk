// ROTAS DE AJUSTE DA AGENDA SKY (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/reagendar?k=...&confirmar=SIM
//   Põe os 30 criativos no DIA DE HOJE, de 30 em 30 minutos, das 07:00 às 21:30
//   (horário de Brasília). É o que faz a AGENDA do CRM mostrar exatamente o que
//   vai sair hoje.
//
// ⚠️ ARMADILHA DO FUSO (corrigida aqui): a janela 07:00–21:30 BRT é 10:00–00:30
// em UTC, ou seja ATRAVESSA A MEIA-NOITE UTC. Fazer a conta em minutos
// (600 + 30*i) gera "24:30" para o último slot — hora inválida. Por isso o
// horário é calculado por aritmética de Date, deixando o dia rolar sozinho.
//
// GET /backend/v1/bia/sky/v2/reabrir?...  — reabre um slot já publicado
//
// Regra do projeto: nada de função de topo (o JSVM roda cada callback em pool
// separado e o QA recusa). Todo helper fica dentro do handler.
routerAdd('GET', '/backend/v1/bia/sky/v2/reagendar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    // meia-noite de hoje em Brasília, expressa em UTC
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var baseUtc = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 10, 0, 0)

    var agenda = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30'",
      'scheduled_at',
      60,
      0,
    )
    if (!agenda.length) return e.json(200, { ok: false, erro: 'agenda vazia' })

    function iso(d) {
      var p = function (n) {
        return String(n).padStart(2, '0')
      }
      return (
        d.getUTCFullYear() +
        '-' +
        p(d.getUTCMonth() + 1) +
        '-' +
        p(d.getUTCDate()) +
        ' ' +
        p(d.getUTCHours()) +
        ':' +
        p(d.getUTCMinutes()) +
        ':00.000Z'
      )
    }

    var mudados = 0
    var erros = []
    var feitos = []
    for (var j = 0; j < agenda.length; j++) {
      // slot j+1 => 10:00 UTC + 30*j minutos (07:00 BRT + 30*j)
      var quando = iso(new Date(baseUtc + j * 30 * 60 * 1000))
      try {
        agenda[j].set('scheduled_at', quando)
        agenda[j].set('status', 'agendado')
        $app.saveNoValidate(agenda[j])
        mudados++
        if (feitos.length < 3) feitos.push('criativo ' + (j + 1) + ' -> ' + quando)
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
      total: conf.length,
      primeiro: conf.length ? String(conf[0].getString('scheduled_at')) : '',
      ultimo: conf.length ? String(conf[conf.length - 1].getString('scheduled_at')) : '',
      primeiros3: feitos,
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
