// ===========================================================================
// SKY (LM347) — CORREÇÃO DOS ANDARES: 33, não 28
//
// GET /backend/v1/bia/sky/andares33?k=brf-analista-2026&confirmar=SIM
//
// POR QUE (10/12/2026, dono, com a página do site):
// A ficha do imóvel em brfimoveis.com.br/348 diz: "Apartamentos 56 em 33 andares".
// Eu tinha escrito "28 andares" fazendo a conta 56/2 — conta que eu inventei e
// que está ERRADA: 33 andares x 2 = 66, não 56. O prédio tem 56 apartamentos
// distribuídos em 33 andares, e é isso que se diz. Não deduzir andar a partir
// do número de unidades.
//
// Corrige:
//   launches.description   : "56 apartamentos (28 andares, 2 por andar)" -> 33
//   launches.sales_arguments: "56 aptos (28 andares)" -> 33
//   properties LM347 title  : "56 aptos em 28 andares" -> 33
//   properties LM347 features: "56 apartamentos em 22 andares" -> 33
// Idempotente. Relê e devolve o que ficou.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/andares33', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var out = { ok: true, passos: [] }

    // Troca as variações que eu havia escrito. Cada uma é substituída pela
    // versão correta, sem inventar relação entre andares e unidades.
    function corrige(txt) {
      var s = txt
      s = s
        .split('O predio tem 56 apartamentos (28 andares, 2 por andar) + 1 loja no terreo')
        .join(
          'O predio tem 56 apartamentos em 33 andares (2 por andar no pavimento tipo) + 1 loja no terreo',
        )
      s = s
        .split('O prédio tem 56 apartamentos (28 andares, 2 por andar) + 1 loja no térreo')
        .join(
          'O prédio tem 56 apartamentos em 33 andares (2 por andar no pavimento tipo) + 1 loja no térreo',
        )
      s = s
        .split('56 apartamentos (28 andares, 2 por andar)')
        .join('56 apartamentos em 33 andares (2 por andar no pavimento tipo)')
      s = s.split('56 aptos (28 andares)').join('56 aptos em 33 andares')
      s = s.split('56 aptos em 28 andares').join('56 aptos em 33 andares')
      s = s.split('56 apartamentos em 22 andares').join('56 apartamentos em 33 andares')
      return s
    }

    // 1) launch
    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (ls && ls.length) {
      var L = ls[0]
      var antes = 0
      var depois = 0
      var campos = ['description', 'sales_arguments', 'headline', 'differentials', 'payment_terms']
      for (var i = 0; i < campos.length; i++) {
        var c = campos[i]
        var v = String(L.getString(c) || '')
        if (!v) continue
        var nv = corrige(v)
        if (nv !== v) {
          L.set(c, nv)
          out.passos.push('launch.' + c + ': andares corrigidos')
          depois++
        }
        antes++
      }
      $app.saveNoValidate(L)
    } else {
      out.aviso_launch = 'lancamento sky nao encontrado'
    }

    // 2) imovel LM347
    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (ps && ps.length) {
      var P = ps[0]
      var t = String(P.getString('title') || '')
      var nt = corrige(t)
      if (nt !== t) {
        P.set('title', nt)
        out.passos.push('LM347 title: 28 -> 33 andares')
      }
      var d = String(P.getString('description') || '')
      var nd = corrige(d)
      if (nd !== d) {
        P.set('description', nd)
        out.passos.push('LM347 description: andares corrigidos')
      }
      // features é lista ou texto — tratar os dois
      var f = P.get('features')
      if (Array.isArray(f)) {
        var mudo = false
        for (var k = 0; k < f.length; k++) {
          var fv = String(f[k] || '')
          var fnv = corrige(fv)
          if (fnv !== fv) {
            f[k] = fnv
            mudo = true
          }
        }
        if (mudo) {
          P.set('features', f)
          out.passos.push('LM347 features: andares corrigidos')
        }
      } else if (typeof f === 'string' && f) {
        var nf = corrige(f)
        if (nf !== f) {
          P.set('features', nf)
          out.passos.push('LM347 features: andares corrigidos')
        }
      }
      $app.saveNoValidate(P)
    } else {
      out.aviso_imovel = 'LM347 nao encontrado'
    }

    // 3) prova: relê do banco
    var cL = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)[0]
    var descL = String(cL.getString('description') || '')
    var cP = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)[0]
    var featP = cP.get('features')
    var featTxt = typeof featP === 'string' ? featP : JSON.stringify(featP)
    out.prova = {
      desc_launch_tem_33: descL.indexOf('33 andares') !== -1,
      desc_launch_tem_28: descL.indexOf('28 andares') !== -1,
      title_lm347: String(cP.getString('title') || ''),
      features_tem_33: featTxt.indexOf('33 andares') !== -1,
      features_tem_22: featTxt.indexOf('22 andares') !== -1,
      features_tem_28: featTxt.indexOf('28 andares') !== -1,
    }
    out.ok =
      out.prova.desc_launch_tem_33 === true &&
      out.prova.desc_launch_tem_28 === false &&
      out.prova.features_tem_33 === true &&
      out.prova.features_tem_22 === false

    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(col)
      lg.set('type', 'ficha_corrigida')
      lg.set(
        'message',
        'SKY: andares corrigidos para 33 (pagina do site: 56 apartamentos em 33 andares)',
      )
      lg.set('payload', JSON.stringify(out.prova))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
