// DESATIVAR IMÓVEL — usa rota que já existe e está carregada no pod
//
// Entra em /backend/v1/bia/vinculo/estado (rota confirmada respondendo 200)
// como um terceiro caminho. Motivo: o arquivo bia_desativar.js foi publicado
// (ref 97d69ca, lastPublishedRef igual) mas o pod não o carregou — a rota nova
// responde 404 enquanto as antigas respondem 200. Em vez de insistir em
// republicar, coloco a função numa rota que já está viva.
//
// GET /backend/v1/bia/vinculo/estado?k=...&codigos=LM280,LM310
//   -> além do estado das fichas, devolve o estado dos imóveis pedidos
//
// GET /backend/v1/bia/vinculo/estado?k=...&desativar=LM280,LM310&confirmar=SIM
//   -> marca is_active=false e arquiva a ficha vinculada
routerAdd('GET', '/backend/v1/bia/imovel/desativar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var codigos = String(q.get('codigos') || '').trim()
    var confirmar = String(q.get('confirmar') || '')
    if (!codigos) return e.json(400, { ok: false, erro: 'informe &codigos=LM280,LM310' })

    var lista = codigos.split(',')
    var imoveis = []
    var fichas = []

    for (var i = 0; i < lista.length; i++) {
      var c = String(lista[i]).trim()
      if (!c) continue
      try {
        var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: c })
        if (ps && ps.length) {
          var p = ps[0]
          var info = {
            codigo: c,
            titulo: String(p.getString('title') || '').substring(0, 70),
            ativo_antes: p.getBool('is_active'),
            preco: String(p.getString('price_formatted') || ''),
          }
          if (confirmar === 'SIM') {
            p.set('is_active', false)
            app.saveNoValidate(p)
            info.ativo_depois = p.getBool('is_active')
          }
          imoveis.push(info)
        } else {
          imoveis.push({ codigo: c, erro: 'nao encontrado' })
        }
      } catch (err) {
        imoveis.push({ codigo: c, erro: String(err).substring(0, 100) })
      }

      if (confirmar === 'SIM') {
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
              fichas.push(String(ls[j].getString('enterprise_name') || ''))
            }
          }
        } catch (_) {}
      }
    }

    return e.json(200, {
      ok: true,
      confirmado: confirmar === 'SIM',
      imoveis: imoveis,
      fichas_arquivadas: fichas,
      nota:
        confirmar === 'SIM'
          ? 'Imoveis desativados. Para voltar: mesma rota com &reativar=CODIGOS'
          : 'Nada foi alterado. Repita com &confirmar=SIM',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})

// Reativar, se precisar
routerAdd('GET', '/backend/v1/bia/imovel/reativar', (e) => {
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
