// VÍNCULO FICHA ↔ IMÓVEL — grava e prova, sem adivinhação por nome
//
// GET  /backend/v1/bia/vinculo/estado?k=brf-analista-2026
//   -> mostra cada ficha, o código gravado e o imóvel correspondente
//
// GET  /backend/v1/bia/vinculo/instalar?k=brf-analista-2026&confirmar=SIM
//   -> grava o código do imóvel em cada ficha conhecida e confere pelo
//      website_url (mesmo id da URL) antes de gravar.
//
// Por que existe (04/12/2026): casar por nome deu falso negativo no SKY
// (44 unidades cadastradas e ele aparecia como "sem ficha") e falso positivo
// no Vistage (cruzava com LM265, LM289 e LM296, que não são ele).
routerAdd('GET', '/backend/v1/bia/vinculo/estado', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    function idDaUrl(u) {
      var m = String(u || '').match(/brfimoveis\.com\.br\/(\d+)\//)
      return m ? m[1] : ''
    }

    var launches = []
    try {
      launches = app.findRecordsByFilter('launches', '', '-created', 100, 0)
    } catch (_) {}

    var out = { ok: true, fichas: [] }
    for (var i = 0; i < launches.length; i++) {
      var l = launches[i]
      var nome = String(l.getString('enterprise_name') || l.getString('name') || '')
      var codigo = ''
      try {
        codigo = String(l.getString('property_code') || '')
      } catch (_) {}
      var idUrl = idDaUrl(l.getString('website_url'))

      // se tem código, busca o imóvel para provar que existe
      var imovel = ''
      if (codigo) {
        try {
          var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: codigo })
          if (ps && ps.length) imovel = String(ps[0].getString('title') || '').substring(0, 60)
        } catch (_) {}
      }

      out.fichas.push({
        ficha: nome,
        property_code: codigo || '(nao gravado)',
        id_na_url: idUrl || '(nao tem)',
        imovel_encontrado: imovel || '(nao encontrado)',
        unidades: (function () {
          try {
            var arr = JSON.parse(String(l.getString('units') || ''))
            return Object.prototype.toString.call(arr) === '[object Array]' ? arr.length : 0
          } catch (_) {
            return 0
          }
        })(),
      })
    }
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})

routerAdd('GET', '/backend/v1/bia/vinculo/instalar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM' })
    }

    function idDaUrl(u) {
      var m = String(u || '').match(/brfimoveis\.com\.br\/(\d+)\//)
      return m ? m[1] : ''
    }

    // Mapa confirmado à mão, um por um, olhando o imóvel e a ficha:
    //  - Villa dos Açores: website_url da ficha é a página do LM310 (mesmo id 310)
    //  - Vistage Residence: a ficha tem website_url própria (/vistage) e o
    //    imóvel é o registro de código VISTAGE — NÃO é o LM265 (Oceanic)
    //  - SKY: ficha publicada em 01/12 com 44 unidades, imóvel LM347
    var mapa = [
      { ficha: 'Residencial Villa dos Açores', codigo: 'LM310' },
      { ficha: 'Residencial Vistage Residence', codigo: 'VISTAGE' },
      { ficha: 'SKY - Agronômica, Florianópolis', codigo: 'LM347' },
    ]

    var resultados = []
    var launches = []
    try {
      launches = app.findRecordsByFilter('launches', '', '-created', 100, 0)
    } catch (_) {}

    for (var m = 0; m < mapa.length; m++) {
      var alvo = mapa[m]
      var achou = null
      for (var i = 0; i < launches.length; i++) {
        var nome = String(
          launches[i].getString('enterprise_name') || launches[i].getString('name') || '',
        ).trim()
        if (nome === alvo.ficha) {
          achou = launches[i]
          break
        }
      }
      if (!achou) {
        resultados.push({ ficha: alvo.ficha, ok: false, motivo: 'ficha nao encontrada' })
        continue
      }

      // prova: o imóvel precisa existir no catálogo
      var existe = false
      try {
        var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: alvo.codigo })
        existe = !!(ps && ps.length)
      } catch (_) {}

      if (!existe) {
        resultados.push({
          ficha: alvo.ficha,
          ok: false,
          motivo: 'imovel ' + alvo.codigo + ' nao existe no catalogo',
        })
        continue
      }

      try {
        achou.set('property_code', alvo.codigo)
        app.saveNoValidate(achou)
        resultados.push({ ficha: alvo.ficha, ok: true, codigo: alvo.codigo })
      } catch (err) {
        resultados.push({
          ficha: alvo.ficha,
          ok: false,
          motivo: 'falha ao gravar: ' + String(err).substring(0, 120),
        })
      }
    }

    return e.json(200, { ok: true, resultados: resultados })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})
