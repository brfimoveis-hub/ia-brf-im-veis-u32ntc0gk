// CORREÇÕES PONTUAIS DE INTEGRAÇÃO (01/12/2026)
// POST /backend/v1/bia/integridade/corrigir?k=brf-analista-2026&confirmar=SIM
//
// 1) VILLA DOS AÇORES (LM280): o Mauro confirmou que é LANÇAMENTO COM MUITAS
//    UNIDADES e continua à venda. O lançamento estava em 'rascunho' -> publicar.
//    As unidades já cadastradas no lançamento são mantidas.
// 2) AP346: a URL do site responde AP346 e mostra R$ 420.000, mas o catálogo diz
//    "A partir de R$ 490.000 (consultar tabela atualizada)" -> alinhar ao site.
//
// Nada é apagado: os valores anteriores ficam registrados na resposta.
routerAdd('POST', '/backend/v1/bia/integridade/corrigir', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var out = { ok: true, passos: [] }

  // ---- 1) publica o lancamento Villa dos Acores ----
  try {
    var ls = $app.findRecordsByFilter('launches', "slug ~ 'villa'", '', 5, 0)
    if (!ls.length) {
      ls = $app.findRecordsByFilter(
        'launches',
        "enterprise_name ~ 'Açores' || enterprise_name ~ 'Acordes'",
        '',
        5,
        0,
      )
    }
    if (!ls.length) {
      out.passos.push('VILLA: lancamento NAO encontrado por slug/nome')
    } else {
      var l = ls[0]
      var antes = l.getString('status')
      var units = l.get('units')
      var nU = 0
      try {
        if (units) {
          if (Object.prototype.toString.call(units) === '[object Array]') nU = units.length
          else if (typeof units === 'string') {
            var pu = JSON.parse(units)
            if (Object.prototype.toString.call(pu) === '[object Array]') nU = pu.length
          }
        }
      } catch (_) {}
      l.set('status', 'publicado')
      $app.saveNoValidate(l)
      out.passos.push('VILLA: status ' + antes + ' -> publicado (unidades cadastradas: ' + nU + ')')
    }
  } catch (ex1) {
    out.ok = false
    out.erro_villa = String(ex1).substring(0, 200)
  }

  // ---- 2) AP346: alinha o preco ao site ----
  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'AP346'", '', 1, 0)
    if (!ps.length) {
      out.passos.push('AP346: NAO encontrado')
    } else {
      var p = ps[0]
      var precoAntes = p.getString('price_formatted')
      p.set('price', 420000)
      p.set('price_formatted', 'R$ 420.000,00')
      $app.saveNoValidate(p)
      out.passos.push(
        'AP346: preco "' + precoAntes + '" -> "R$ 420.000,00" (o que a pagina do site mostra)',
      )
    }
  } catch (ex2) {
    out.ok = false
    out.erro_ap346 = String(ex2).substring(0, 200)
  }

  // ---- 3) estado final ----
  try {
    var lsF = $app.findRecordsByFilter('launches', '', '-created', 50, 0)
    out.lancamentos = []
    for (var i = 0; i < lsF.length; i++) {
      out.lancamentos.push({
        nome: (lsF[i].getString('enterprise_name') || lsF[i].getString('name') || '').substring(
          0,
          40,
        ),
        status: lsF[i].getString('status'),
        tabela_chars: String(lsF[i].getString('payment_terms') || '').length,
      })
    }
  } catch (_) {}

  return e.json(200, out)
})
