// ===========================================================================
// CORRIGIR FICHA DE IMÓVEL — nome, preço e dados conferidos na página oficial
//
// GET /backend/v1/bia/imovel/corrigir?k=brf-analista-2026&code=LM311
//     &titulo=...&preco=349000&suites=1&quartos=2&vagas=1
//     &descricao_extra=...&confirmar=SIM
//
// POR QUE EXISTE (05/12/2026): o mesmo imóvel aparecia na Bia com dois nomes e
// dois preços — a página oficial diz "Residencial Villa dos Açores, a partir de
// R$ 349.000,00", mas o cadastro dizia "Lançamento Biguaçu Rio Caveiras" por
// R$ 310.000. Ela ofereceria o imóvel pelo nome errado e pelo preço errado.
// A fonte da verdade é a página oficial do site; este hook só grava o que foi
// conferido nela.
//
// Só altera os campos informados. Idempotente.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/imovel/corrigir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var code = String(q.get('code') || '').trim()
    if (!code) return e.json(400, { ok: false, erro: 'informe &code=LM311' })

    var ps = $app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: code })
    if (!ps || !ps.length) return e.json(200, { ok: false, erro: 'imovel nao encontrado' })
    var p = ps[0]

    var antes = {}
    var depois = {}
    var campos = ['title', 'price', 'suites', 'bedrooms', 'parking_spaces', 'neighborhood', 'city']

    for (var i = 0; i < campos.length; i++) {
      var f = campos[i]
      var novo = q.get(f)
      if (novo === null || novo === undefined || String(novo) === '') continue
      var atual = ''
      try {
        atual = String(p.get(f))
      } catch (_) {}
      antes[f] = atual
      if (f === 'price') {
        var novoNum = parseFloat(String(novo))
        p.set(f, novoNum)
        // 05/12/2026 — O campo price_formatted é o que a Bia LÊ e ele não é
        // recalculado sozinho. No Villa ficou "R$ 310.000,00" com price 349000,
        // e ela anunciava o preço velho. Agora os dois andam juntos.
        var inteiro = Math.floor(novoNum)
        var sInt = String(inteiro)
        var comPonto = ''
        for (var ci2 = 0; ci2 < sInt.length; ci2++) {
          var falta2 = sInt.length - ci2
          comPonto += sInt.charAt(ci2)
          if (falta2 > 1 && falta2 % 3 === 1) comPonto += '.'
        }
        var cents2 = Math.round((novoNum - inteiro) * 100)
        p.set(
          'price_formatted',
          'R$ ' + comPonto + ',' + (cents2 < 10 ? '0' + cents2 : String(cents2)),
        )
        try {
          depois['price_formatted'] = String(p.get('price_formatted'))
        } catch (_) {}
      } else if (f === 'suites' || f === 'bedrooms' || f === 'parking_spaces')
        p.set(f, parseInt(String(novo), 10))
      else p.set(f, String(novo))
      try {
        depois[f] = String(p.get(f))
      } catch (_) {}
    }

    // descrição complementar (vai no fim, marcada)
    var extra = String(q.get('descricao_extra') || '').trim()
    var MARCA = '=== DADOS CONFERIDOS NA PAGINA OFICIAL'
    if (extra) {
      var atualD = String(p.getString('description') || '')
      if (atualD.indexOf(MARCA) === -1) {
        p.set(
          'description',
          atualD +
            '\n\n' +
            MARCA +
            ' (' +
            new Date().toISOString().substring(0, 10) +
            ') ===\n' +
            extra +
            '\n',
        )
        antes['description_extra'] = 'adicionado'
      } else {
        antes['description_extra'] = 'ja existia'
      }
    }

    var confirmar = String(q.get('confirmar') || '') === 'SIM'
    if (!confirmar) {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        nada_alterado: true,
        antes: antes,
        ficaria: depois,
      })
    }

    $app.saveNoValidate(p)

    // confere relendo do banco
    var conf = $app.findRecordById('properties', p.id)
    var verificado = {}
    for (var j = 0; j < campos.length; j++) {
      var ff = campos[j]
      if (depois[ff] === undefined) continue
      try {
        verificado[ff] = String(conf.get(ff))
      } catch (_) {}
    }

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'imovel_corrigido')
      lg.set('message', 'Ficha de imovel corrigida com dado da pagina oficial')
      lg.set('details', JSON.stringify({ code: code, antes: antes, depois: verificado }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: true,
      code: code,
      antes: antes,
      depois: verificado,
      titulo_final: String(conf.getString('title') || ''),
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
