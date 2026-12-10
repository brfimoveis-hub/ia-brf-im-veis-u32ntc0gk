// ===========================================================================
// SKY (LM347) — CORRIGE UM ITEM DO ARRAY `features`
//
// GET /backend/v1/bia/sky/features33?k=brf-analista-2026&confirmar=SIM
//
// O `features` do LM347 é uma LISTA. A tentativa anterior mudou o array em
// memória mas a prova releu errado e o item continuou "56 apartamentos em 22
// andares". Aqui o array é RECONSTRUÍDO item a item e gravado de novo, e a
// conferência é feita pelo texto bruto da lista.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/features33', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (!ps || !ps.length) return e.json(404, { ok: false, erro: 'LM347 nao encontrado' })
    var P = ps[0]

    var atual = P.get('features')
    if (!Array.isArray(atual)) {
      return e.json(200, { ok: false, erro: 'features nao e lista', tipo: typeof atual })
    }

    var novo = []
    var trocados = 0
    for (var i = 0; i < atual.length; i++) {
      var item = String(atual[i] || '')
      var n = item
      n = n.split('56 apartamentos em 22 andares').join('56 apartamentos em 33 andares')
      n = n.split('56 apartamentos em 28 andares').join('56 apartamentos em 33 andares')
      n = n.split('44 apartamentos').join('56 apartamentos')
      if (n !== item) trocados++
      novo.push(n)
    }

    P.set('features', novo)
    $app.saveNoValidate(P)

    // prova feita no texto bruto da lista relida do banco
    var conf = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)[0]
    var lista = conf.get('features')
    var bruto = JSON.stringify(lista)
    var item33 = ''
    for (var j = 0; j < lista.length; j++) {
      if (String(lista[j]).indexOf('56 apartamentos em 33 andares') !== -1)
        item33 = String(lista[j])
    }
    var out = {
      ok: false,
      trocados: trocados,
      itens: lista.length,
      prova: {
        bruto_tem_22: bruto.indexOf('22 andares') !== -1,
        bruto_tem_28: bruto.indexOf('28 andares') !== -1,
        bruto_tem_33: bruto.indexOf('33 andares') !== -1,
        item: item33,
      },
    }
    out.ok = out.prova.bruto_tem_33 === true && out.prova.bruto_tem_22 === false
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
