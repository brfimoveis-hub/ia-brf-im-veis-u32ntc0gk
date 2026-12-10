// ===========================================================================
// SKY (LM347) — LIMPEZA FINAL DOS RESTOS DE "44 COMO TOTAL"
//
// GET /backend/v1/bia/sky/limpa44?k=brf-analista-2026&confirmar=SIM
//
// Roda depois do bia_sky_ajuste56.js. Corrige o que sobrou no imovel LM347:
//   - "Total: 36 apartamentos disponiveis e 8 reservados, de 44"
//   - "Dois por andar, 44 apartamentos, todos com vista para a Baia Norte"
// A regra: 56 e o predio; 44 e a tabela desta fase. Idempotente.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/limpa44', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var out = { ok: true, passos: [] }

    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (!ps || !ps.length) return e.json(404, { ok: false, erro: 'LM347 nao encontrado' })
    var P = ps[0]
    var d = String(P.getString('description') || '')
    var antes = d

    d = d
      .split('Total: 36 apartamentos disponiveis e 8 reservados, de 44')
      .join(
        'Total: 36 apartamentos disponiveis e 8 reservados na tabela desta fase (de 44 listadas em 56 no predio)',
      )
    d = d
      .split('Dois por andar, 44 apartamentos, todos com vista para a Baia Norte')
      .join('Dois por andar, 56 apartamentos, todos com vista para a Baia Norte')
    d = d
      .split('Dois por andar, 44 apartamentos, todos com vista para a Baía Norte')
      .join('Dois por andar, 56 apartamentos, todos com vista para a Baía Norte')

    if (d !== antes) {
      P.set('description', d)
      $app.saveNoValidate(P)
      out.passos.push('LM347 description: restos de 44 corrigidos')
    } else {
      out.passos.push('LM347 description: nada a corrigir')
    }

    // o launch tambem pode ter o mesmo trecho
    try {
      var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
      if (ls && ls.length) {
        var L = ls[0]
        var ld = String(L.getString('description') || '')
        var lAntes = ld
        ld = ld
          .split('Total: 36 apartamentos disponiveis e 8 reservados, de 44')
          .join(
            'Total: 36 apartamentos disponiveis e 8 reservados na tabela desta fase (de 44 listadas em 56 no predio)',
          )
        ld = ld
          .split('Dois por andar, 44 apartamentos, todos com vista para a Baia Norte')
          .join('Dois por andar, 56 apartamentos, todos com vista para a Baia Norte')
        ld = ld
          .split('Dois por andar, 44 apartamentos, todos com vista para a Baía Norte')
          .join('Dois por andar, 56 apartamentos, todos com vista para a Baía Norte')
        if (ld !== lAntes) {
          L.set('description', ld)
          $app.saveNoValidate(L)
          out.passos.push('launch description: restos de 44 corrigidos')
        } else {
          out.passos.push('launch description: nada a corrigir')
        }
      }
    } catch (_) {}

    // prova: relê e conta
    var confL = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)[0]
    var conf = String(confL.getString('description') || '')
    out.prova = {
      ainda_tem_total_de_44: conf.indexOf('reservados, de 44') !== -1,
      ainda_tem_44_apartamentos_dois_por_andar: conf.indexOf('44 apartamentos, todos') !== -1,
      tem_56: conf.indexOf('56 apartamentos') !== -1,
    }
    out.ok = !out.prova.ainda_tem_total_de_44 && !out.prova.ainda_tem_44_apartamentos_dois_por_andar
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
