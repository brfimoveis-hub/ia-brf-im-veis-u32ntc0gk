// ===========================================================================
// SKY (LM347) — TIRA A CONTA QUE NÃO FECHA DA FICHA
//
// GET /backend/v1/bia/sky/andares_limpo?k=brf-analista-2026&confirmar=SIM
//
// O que a página do site afirma (fonte): "56 apartamentos em 33 andares".
// O que eu havia escrito: "56 apartamentos (28 andares, 2 por andar)" — conta
// inventada (56/2), errada.
// Depois troquei por "56 apartamentos em 33 andares (2 por andar no pavimento
// tipo)" — que também não fecha: 33 x 2 = 66, não 56.
//
// Regra daqui em diante, na ficha: dizer "56 apartamentos em 33 andares" e
// parar aí. Não derivar andar de unidade nem unidade de andar. O "2 por andar"
// só aparece onde é fato: na descrição do pavimento tipo da tabela.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/andares_limpo', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var out = { ok: true, passos: [] }

    function limpa(txt) {
      var s = txt
      s = s
        .split('56 apartamentos em 33 andares (2 por andar no pavimento tipo)')
        .join('56 apartamentos em 33 andares')
      s = s
        .split('56 apartamentos em 33 andares, 2 por andar no pavimento tipo')
        .join('56 apartamentos em 33 andares')
      s = s.split('56 apartamentos (28 andares, 2 por andar)').join('56 apartamentos em 33 andares')
      return s
    }

    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (ls && ls.length) {
      var L = ls[0]
      var campos = ['description', 'sales_arguments', 'headline', 'differentials', 'payment_terms']
      for (var i = 0; i < campos.length; i++) {
        var c = campos[i]
        var v = String(L.getString(c) || '')
        if (!v) continue
        var nv = limpa(v)
        if (nv !== v) {
          L.set(c, nv)
          out.passos.push('launch.' + c + ': conta que nao fecha removida')
        }
      }
      $app.saveNoValidate(L)
    }

    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (ps && ps.length) {
      var P = ps[0]
      var d = String(P.getString('description') || '')
      var nd = limpa(d)
      if (nd !== d) {
        P.set('description', nd)
        out.passos.push('LM347 description: conta que nao fecha removida')
      }
      $app.saveNoValidate(P)
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
