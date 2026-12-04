// CORRIGIR CÓDIGO DE IMÓVEL — a partir do link oficial, com aprovação
//
// GET /backend/v1/bia/codigo/corrigir?k=brf-analista-2026&de=LM311&para=LM316&confirmar=SIM
//   -> renomeia o código do imóvel. Confere ANTES que o código novo não existe.
//
// GET /backend/v1/bia/codigo/corrigir?k=brf-analista-2026&de=LM311
//   -> só mostra o que seria feito (sem confirmar), lendo o código na página.
//
// POR QUE EXISTE: o catálogo foi montado usando o NÚMERO DA URL como código.
// Na Code49 o número da URL é o id da página; o código real aparece no corpo.
// /310/ mostra LM311 (Villa dos Açores) e /311/ mostra LM316 (Opus Agronômica).
routerAdd('GET', '/backend/v1/bia/codigo/corrigir', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var de = String(q.get('de') || '').trim()
    if (!de) return e.json(400, { ok: false, erro: 'informe &de=CODIGO_ATUAL' })
    var para = String(q.get('para') || '').trim()
    var confirmar = String(q.get('confirmar') || '')

    var props = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: de })
    if (!props || !props.length) {
      return e.json(200, { ok: false, erro: 'imovel ' + de + ' nao encontrado' })
    }
    var p = props[0]

    // lê o código verdadeiro na página, quando não vier por parâmetro
    var lidoNaPagina = ''
    var url = String(p.getString('url') || '')
    if (!para && url) {
      try {
        var res = $http.send({
          url: url,
          method: 'GET',
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BRF-confere-codigo)' },
          timeout: 20,
        })
        if (res && res.statusCode === 200) {
          var html = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
          var m = html.match(/C[oó]d(?:igo)?\.?\s*([A-Z]{2}\d{3})/)
          if (m) lidoNaPagina = m[1]
        }
      } catch (_) {}
      para = lidoNaPagina
    }

    if (!para) {
      return e.json(200, {
        ok: false,
        erro: 'nao consegui ler o codigo na pagina; passe &para=CODIGO',
        url: url,
      })
    }
    if (para === de) {
      return e.json(200, { ok: true, nada_a_fazer: true, codigo: de })
    }

    // o código novo não pode existir em outro imóvel
    var ocupado = false
    try {
      var outros = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: para })
      ocupado = !!(outros && outros.length && outros[0].id !== p.id)
    } catch (_) {}

    if (ocupado) {
      return e.json(200, {
        ok: false,
        erro: 'o codigo ' + para + ' JA existe em outro imovel; nada foi alterado',
        imovel: String(p.getString('title') || '').substring(0, 60),
      })
    }

    var antes = de
    if (confirmar !== 'SIM') {
      return e.json(200, {
        ok: true,
        previa: true,
        de: antes,
        para: para,
        lido_na_pagina: lidoNaPagina || '(nao lido)',
        imovel: String(p.getString('title') || '').substring(0, 60),
        nota: 'Nada foi alterado. Repita com &confirmar=SIM',
      })
    }

    p.set('code', para)
    app.saveNoValidate(p)

    // confere na releitura
    var depois = ''
    try {
      var conf = app.findRecordById('properties', p.id)
      depois = String(conf.getString('code') || '')
    } catch (_) {}

    // auditoria
    try {
      var lgCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'imovel_codigo_corrigido')
      lg.set('message', 'Codigo de imovel corrigido a partir do link oficial')
      lg.set('details', JSON.stringify({ de: antes, para: para, url: url, imovel_id: p.id }))
      app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: depois === para,
      de: antes,
      para: para,
      codigo_gravado: depois,
      imovel: String(p.getString('title') || '').substring(0, 60),
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})
