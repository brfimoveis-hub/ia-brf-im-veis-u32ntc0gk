// ===========================================================================
// SKY (LM347) — CORREÇÃO DO TOTAL DE APARTAMENTOS: 56, não 44
//
// POST /backend/v1/bia/sky/ajuste?k=brf-analista-2026&confirmar=SIM
//
// POR QUE ESTE ARQUIVO EXISTE (10/12/2026, dono):
// Em 07/12 eu troquei "56 apartamentos" por "44" em `differentials`, lendo a
// TABELA DE VENDAS como se fosse o total do prédio. Errado: a tabela vigente
// cobre só do 10º ao 31º andar (22 andares x 2 = 44 unidades). A página oficial
// do empreendimento sempre disse 56 ("Dois por andar, apenas 56 apartamentos"),
// e 56 = 28 andares x 2 por andar. Ou seja: 56 é o PRÉDIO, 44 é o que a tabela
// desta fase lista. O total correto é 56.
//
// O que este ajuste corrige (idempotente, só estes pontos):
//   1) `launches.differentials`  : 44 apartamentos -> 56 apartamentos
//   2) `launches.description`    : bloco "NUMEROS REAIS" reescrito com a conta
//      certa (56 no prédio; 44 na tabela desta fase, 36 livres + 8 reservadas)
//      e removida a frase que afirmava "São 44, NÃO 56".
//   3) `launches.headline`       : 44 -> 56
//   4) `launches.payment_terms`  : "Unidades: 44" -> deixa claro 44 na tabela
//   5) `launches.sales_arguments`: "44 aptos em 22 andares" -> 56
//   6) o imóvel LM347 em `properties` (description, headline, features)
//   7) `launches.units` (lista de 44) NÃO é tocado: é o que a tabela fornece.
//
// Nada mais é reescrito. Relê e devolve o que ficou gravado.
// ===========================================================================
routerAdd('POST', '/backend/v1/bia/sky/ajuste56', (e) => {
  try {
    if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var out = { ok: true, passos: [], verificado: {} }

    // Bloco de numeros corrigido (substitui o trecho antigo do "NUMEROS REAIS")
    var BLOCO_NOVO =
      '=== QUANTOS APARTAMENTOS — RESPONDER 56 ===\n' +
      'O predio tem 56 apartamentos (28 andares, 2 por andar) + 1 loja no terreo. ' +
      'SE PERGUNTAREM QUANTOS APARTAMENTOS: a resposta e 56. Nunca diga 44 como total ' +
      'do predio, e nunca diga que a pagina do site esta errada: ela esta certa.\n' +
      '- O que tem 44 e a TABELA DE VENDAS desta fase: ela lista 22 andares (do 10o ao 31o), ' +
      '2 por andar = 44 unidades, sendo 36 disponiveis e 8 reservadas.\n' +
      '- 28 unidades de 3 suites: 180,00 m2 (as duas do 17o andar tem 200,05 m2)\n' +
      '- 16 unidades de 4 suites: 230,00 m2 ate o 16o andar; 278,50 m2 nos dois ultimos\n' +
      '- Vagas: 01 vaga dupla por apartamento; as duas coberturas de 278,50 m2 tem 02 duplas\n' +
      '- Custo total disponivel: 3 suites de R$ 3.138.863,74 a R$ 3.502.618,66 / 4 suites de R$ 3.538.975,42 a R$ 5.531.891,37\n' +
      '- Loja de 148 m2 por R$ 740.000 (RESERVADA)\n'

    try {
      var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
      if (!ls || !ls.length)
        return e.json(404, { ok: false, erro: 'lancamento sky nao encontrado' })
      var L = ls[0]

      // --- 1) differentials: 44 -> 56 ---
      var dif = String(L.getString('differentials') || '')
      var difNovo = dif.split('44 apartamentos').join('56 apartamentos')
      if (difNovo !== dif) {
        L.set('differentials', difNovo)
        out.passos.push('differentials: 44 -> 56 apartamentos')
      } else out.passos.push('differentials: nada a trocar')

      // --- 2) description: substitui o bloco de numeros inteiro ---
      var d = String(L.getString('description') || '')
      var ini = d.indexOf('=== NUMEROS REAIS')
      if (ini === -1) ini = d.indexOf('=== QUANTOS APARTAMENTOS')
      var fim = d.indexOf('=== COMO SE PAGA ===')
      if (ini !== -1 && fim !== -1 && fim > ini) {
        d = d.slice(0, ini) + BLOCO_NOVO + '\n' + d.slice(fim)
        out.passos.push('description: bloco de numeros reescrito (56 no predio, 44 na tabela)')
      } else {
        out.aviso_desc = 'bloco de numeros nao localizado; nada reescrito na description'
      }
      // limpa qualquer resto da afirmacao antiga
      d = d.split('Sao 44, NAO 56 - a pagina do site estava desatualizada nesse numero.').join('')
      d = d.split('São 44, NÃO 56 - a página do site estava desatualizada nesse número.').join('')
      L.set('description', d)

      // --- 3) headline ---
      var h = String(L.getString('headline') || '')
      var hNovo = h.split('44 apartamentos').join('56 apartamentos')
      if (hNovo !== h) {
        L.set('headline', hNovo)
        out.passos.push('headline: 44 -> 56')
      }

      // --- 4) payment_terms ---
      var pt = String(L.getString('payment_terms') || '')
      var ptNovo = pt
        .split('Unidades: 44 (36 disponiveis, 8 reservadas)')
        .join('Tabela desta fase: 44 unidades (36 disponiveis, 8 reservadas) de 56 no predio')
      if (ptNovo !== pt) {
        L.set('payment_terms', ptNovo)
        out.passos.push('payment_terms: deixa claro 44 na tabela / 56 no predio')
      }

      // --- 5) sales_arguments ---
      var sa = String(L.getString('sales_arguments') || '')
      var saNovo = sa.split('44 aptos em 22 andares').join('56 aptos (28 andares)')
      if (saNovo !== sa) {
        L.set('sales_arguments', saNovo)
        out.passos.push('sales_arguments: 44 -> 56')
      }

      $app.saveNoValidate(L)

      // --- 6) imovel LM347 no catalogo ---
      try {
        var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
        if (ps && ps.length) {
          var P = ps[0]
          var dP = String(P.getString('description') || '')
          var i2 = dP.indexOf('=== NUMEROS REAIS')
          if (i2 === -1) i2 = dP.indexOf('=== QUANTOS APARTAMENTOS')
          var f2 = dP.indexOf('=== COMO SE PAGA ===')
          if (i2 !== -1 && f2 !== -1 && f2 > i2) {
            dP = dP.slice(0, i2) + BLOCO_NOVO + '\n' + dP.slice(f2)
          }
          dP = dP
            .split('Sao 44, NAO 56 - a pagina do site estava desatualizada nesse numero.')
            .join('')
          dP = dP
            .split('São 44, NÃO 56 - a página do site estava desatualizada nesse número.')
            .join('')
          P.set('description', dP)
          var tP = String(P.getString('title') || '')
          P.set('title', tP.split('44 aptos em 22 andares').join('56 aptos em 28 andares'))
          var fP = String(P.getString('features') || '')
          if (fP) P.set('features', fP.split('44 apartamentos').join('56 apartamentos'))
          $app.saveNoValidate(P)
          out.passos.push('imovel LM347: description/title/features corrigidos')
        } else out.aviso_imovel = 'LM347 nao encontrado'
      } catch (exP) {
        out.aviso_imovel = String(exP).substring(0, 160)
      }

      // --- 7) confere relendo ---
      var conf = $app.findRecordById('launches', L.id)
      var difL = String(conf.getString('differentials') || '')
      var descL = String(conf.getString('description') || '')
      out.verificado = {
        diff_tem_56: difL.indexOf('56 apartamentos') !== -1,
        diff_tem_44: difL.indexOf('44 apartamentos') !== -1,
        desc_tem_56: descL.indexOf('56 apartamentos') !== -1,
        desc_tem_frase_antiga: descL.indexOf('NAO 56') !== -1 || descL.indexOf('NÃO 56') !== -1,
        desc_tem_44_tabela: descL.indexOf('36 disponiveis e 8 reservadas') !== -1,
        headline: String(conf.getString('headline') || '').substring(0, 90),
      }
      out.ok = out.verificado.diff_tem_56 === true && out.verificado.desc_tem_frase_antiga === false

      try {
        var col = $app.findCollectionByNameOrId('system_logs')
        var lg = new Record(col)
        lg.set('type', 'ficha_corrigida')
        lg.set(
          'message',
          'SKY: total de apartamentos corrigido para 56 (44 era so a tabela desta fase)',
        )
        lg.set('payload', JSON.stringify(out.verificado))
        $app.saveNoValidate(lg)
      } catch (_) {}

      return e.json(200, out)
    } catch (fatal) {
      return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
    }
  } catch (fatal2) {
    return e.json(200, { ok: false, erro: String(fatal2).substring(0, 300) })
  }
})
