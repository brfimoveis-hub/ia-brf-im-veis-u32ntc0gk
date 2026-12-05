// ===========================================================================
// VAGAS DO SKY — acrescenta o fato que faltava na ficha
//
// GET /backend/v1/bia/ficha/vagas?k=brf-analista-2026&confirmar=SIM
//
// POR QUE: na simulação de 05/12, o cliente perguntou "e se eu quiser mais de
// uma vaga dupla?" e a Bia respondeu "não temos opções com mais de..." e depois
// "nenhum com 2 vagas duplas" — como se fosse falta de estoque. A ficha dizia
// que existe a união de duas unidades, mas não dizia o fato básico: TODA
// unidade tem 1 vaga dupla. Sem isso ela trata como falta de produto.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/ficha/vagas', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'sky-agronomica')
    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]
    var desc = String(L.getString('description') || '')

    var MARCA = 'VAGAS DE GARAGEM — FATO BASICO'
    if (desc.indexOf(MARCA) !== -1) {
      return e.json(200, { ok: true, ja_existia: true, chars: desc.length })
    }

    var BLOCO =
      '\n\n=== ' +
      MARCA +
      ' (conferido na tabela oficial) ===\n' +
      'TODAS as unidades tem 1 vaga dupla, ou seja, 2 vagas. Isso vale para as de ' +
      '3 suites (180 e 200,05 m2) e para as de 4 suites (230 m2).\n' +
      'Excecao: as coberturas de 278,50 m2 tem 2 vagas duplas (4 vagas).\n' +
      'COMO RESPONDER "quero mais de uma vaga dupla":\n' +
      '- NAO responda como falta de estoque. Nao existe unidade com 2 vagas duplas ' +
      'porque a vaga dupla e UMA por apartamento, e nao porque nao temos.\n' +
      '- A resposta certa: "cada apartamento vem com uma vaga dupla, que sao duas ' +
      'vagas. Para ter mais, da para adquirir duas unidades e unificar, e ai ficam ' +
      'duas vagas duplas, quatro vagas no total".\n' +
      '- Se ele perguntar de cobertura, a de 278,50 m2 ja vem com 2 vagas duplas.\n'

    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        previa: BLOCO.substring(0, 300),
      })
    }

    L.set('description', desc + BLOCO)
    $app.saveNoValidate(L)

    var conf = $app.findRecordById('launches', L.id)
    var novo = String(conf.getString('description') || '')

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'ficha_vagas')
      lg.set('message', 'Fato basico de vagas acrescentado a ficha do SKY')
      lg.set('details', JSON.stringify({ chars_antes: desc.length, chars_depois: novo.length }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: novo.indexOf(MARCA) !== -1,
      chars_antes: desc.length,
      chars_depois: novo.length,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
