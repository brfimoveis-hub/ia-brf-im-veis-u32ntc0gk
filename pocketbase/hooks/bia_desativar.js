// TIRAR DO AR — desativa imóveis e fichas que o Mauro confirmou não existirem
//
// GET /backend/v1/bia/desativar/estado?k=brf-analista-2026
//   -> mostra o estado atual dos códigos alvo (imóvel e ficha)
//
// GET /backend/v1/bia/desativar?k=brf-analista-2026&codigos=LM280,LM310&confirmar=SIM
//   -> marca is_active=false no imóvel, status='arquivado' na ficha vinculada e
//      registra em system_logs quem saiu do ar e quando.
//
// POR QUE DESATIVAR E NÃO APAGAR: o motor filtra por is_active = true, então
// desativar já tira do atendimento. Apagar perderia o histórico e não teria
// volta. Aqui a volta é um clique.
//
// MOTIVO (04/12/2026): o Mauro confirmou que LM280 e LM310 não existem. Eram o
// mesmo empreendimento (Villa dos Açores, Rio Caveiras/Biguaçu) cadastrado duas
// vezes, com preços diferentes (R$ 489.000 e R$ 310.000) e ambos fora da faixa
// real de mercado.
routerAdd('GET', '/backend/v1/bia/desativar/estado', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var lista = String(q.get('codigos') || 'LM280,LM310').split(',')
    var out = { ok: true, imoveis: [], fichas: [] }

    for (var i = 0; i < lista.length; i++) {
      var c = String(lista[i]).trim()
      if (!c) continue
      try {
        var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: c })
        if (ps && ps.length) {
          out.imoveis.push({
            codigo: c,
            id: ps[0].id,
            titulo: String(ps[0].getString('title') || '').substring(0, 70),
            ativo: ps[0].getBool('is_active'),
            preco: String(ps[0].getString('price_formatted') || ''),
          })
        } else {
          out.imoveis.push({ codigo: c, erro: 'imovel nao encontrado' })
        }
      } catch (err) {
        out.imoveis.push({ codigo: c, erro: String(err).substring(0, 100) })
      }
    }

    try {
      var ls = app.findRecordsByFilter('launches', '', '-created', 100, 0)
      for (var j = 0; j < ls.length; j++) {
        var pc = ''
        try {
          pc = String(ls[j].getString('property_code') || '')
        } catch (_) {}
        if (pc && lista.indexOf(pc) !== -1) {
          out.fichas.push({
            ficha: String(ls[j].getString('enterprise_name') || '').substring(0, 50),
            codigo_vinculado: pc,
            id: ls[j].id,
            status: String(ls[j].getString('status') || ''),
          })
        }
      }
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})

routerAdd('GET', '/backend/v1/bia/desativar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM' })
    }
    var lista = String(q.get('codigos') || '').split(',')
    if (!lista.length || !String(q.get('codigos') || '').trim()) {
      return e.json(400, { ok: false, erro: 'informe &codigos=LM280,LM310' })
    }

    var imoveisFora = []
    var fichasFora = []
    var falhas = []

    for (var i = 0; i < lista.length; i++) {
      var c = String(lista[i]).trim()
      if (!c) continue

      // 1. imóvel: is_active = false (o motor só atende is_active = true)
      try {
        var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: c })
        if (ps && ps.length) {
          var p = ps[0]
          var jaEstava = !p.getBool('is_active')
          p.set('is_active', false)
          app.saveNoValidate(p)
          imoveisFora.push({ codigo: c, ja_estava_inativo: jaEstava })
        } else {
          falhas.push(c + ': imovel nao encontrado')
        }
      } catch (err) {
        falhas.push(c + ': ' + String(err).substring(0, 100))
      }

      // 2. ficha vinculada: status = arquivado (sai do relatório de tabelas)
      try {
        var ls = app.findRecordsByFilter('launches', '', '-created', 100, 0)
        for (var j = 0; j < ls.length; j++) {
          var pc = ''
          try {
            pc = String(ls[j].getString('property_code') || '')
          } catch (_) {}
          if (pc === c) {
            ls[j].set('status', 'arquivado')
            app.saveNoValidate(ls[j])
            fichasFora.push(String(ls[j].getString('enterprise_name') || ''))
          }
        }
      } catch (err2) {
        falhas.push(c + ' (ficha): ' + String(err2).substring(0, 100))
      }
    }

    // 3. auditoria
    try {
      var lgCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'imoveis_desativados')
      lg.set('message', 'Imoveis tirados do ar por confirmacao do proprietario')
      lg.set(
        'details',
        JSON.stringify({
          codigos: lista,
          imoveis: imoveisFora,
          fichas: fichasFora,
          falhas: falhas,
        }),
      )
      app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: true,
      imoveis_desativados: imoveisFora,
      fichas_arquivadas: fichasFora,
      falhas: falhas,
      reversivel: 'GET /backend/v1/bia/reativar?k=...&codigos=...&confirmar=SIM',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})

// Volta atrás, se o Mauro precisar.
routerAdd('GET', '/backend/v1/bia/reativar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM' })
    }
    var lista = String(q.get('codigos') || '').split(',')
    var voltaram = []
    for (var i = 0; i < lista.length; i++) {
      var c = String(lista[i]).trim()
      if (!c) continue
      try {
        var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: c })
        if (ps && ps.length) {
          ps[0].set('is_active', true)
          app.saveNoValidate(ps[0])
          voltaram.push(c)
        }
        var ls = app.findRecordsByFilter('launches', '', '-created', 100, 0)
        for (var j = 0; j < ls.length; j++) {
          var pc = ''
          try {
            pc = String(ls[j].getString('property_code') || '')
          } catch (_) {}
          if (pc === c) {
            ls[j].set('status', 'publicado')
            app.saveNoValidate(ls[j])
          }
        }
      } catch (_) {}
    }
    return e.json(200, { ok: true, reativados: voltaram })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
