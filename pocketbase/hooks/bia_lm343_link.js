// CORREÇÃO — o LM343 foi criado com a URL da ConectaImob, que NÃO é o padrão
// que os outros 51 imóveis usam (todos usam brfimoveis.com.br/<n>/imoveis/venda-...).
// Isso quebra a consistencia: a Bia manda link para o site em todos os imóveis,
// menos no SKY. Alinha o LM343 ao mesmo padrão.
// POST /backend/v1/bia/lm343/corrigir-link?k=brf-analista-2026&confirmar=SIM
routerAdd('POST', '/backend/v1/bia/lm343/corrigir-link', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var NOVA =
    'https://www.brfimoveis.com.br/343/imoveis/venda-lancamento-agronomica-florianopolis-sc'
  var out = { ok: true, antes: '', depois: '', backup: '' }

  var ps = []
  try {
    ps = $app.findRecordsByFilter('properties', "code = 'LM343'", '', 1, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }
  if (!ps.length) return e.json(404, { erro: 'LM343 nao encontrado' })

  var p = ps[0]
  out.antes = p.getString('url')
  out.backup = p.getString('raw_material')

  p.set('url', NOVA)
  // guarda a fonte original no material bruto, para nao perder o rastro
  p.set(
    'raw_material',
    'Fonte original (pagina oficial ConectaImob/Planner): ' +
      'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f' +
      ' | Link de atendimento alinhado ao padrao do catalogo: ' +
      NOVA,
  )
  try {
    $app.saveNoValidate(p)
    out.depois = p.getString('url')
  } catch (ex2) {
    out.ok = false
    out.erro = String(ex2).substring(0, 200)
  }
  return e.json(200, out)
})
