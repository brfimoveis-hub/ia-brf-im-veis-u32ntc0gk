// REGRAS DE DISPONIBILIDADE DO SKY (LM347)
// A tabela oficial de 19/11/2026 marca 8 unidades como RESERVADAS. A Bia estava
// oferecendo unidade reservada como livre (chegou a listar 1801 e 1802, ambas
// reservadas). Numa venda de alto padrão isso é gafe: o cliente escolhe, o
// corretor diz que não tem mais.
//
// POST /backend/v1/bia/lm347/regras?k=brf-analista-2026&confirmar=SIM
// grava o texto de disponibilidade no inicio da descricao do LM347.
routerAdd('POST', '/backend/v1/bia/lm347/regras', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var RESERVADAS = ['1501', '1701', '1702', '1801', '1802', '3001', '3002', '3101']
  var LIVRES_3 = [
    '1901',
    '1902',
    '2001',
    '2002',
    '2101',
    '2102',
    '2201',
    '2202',
    '2301',
    '2302',
    '2401',
    '2402',
    '2501',
    '2502',
    '2601',
    '2602',
    '2701',
    '2702',
    '2801',
    '2802',
    '2901',
    '2902',
  ]
  var LIVRES_4 = [
    '1001',
    '1002',
    '1101',
    '1102',
    '1201',
    '1202',
    '1301',
    '1302',
    '1401',
    '1402',
    '1502',
    '1601',
    '1602',
    '3102',
  ]
  var LOJA = 'LOJA 01'

  var REGRAS =
    '=== DISPONIBILIDADE — CONFERIR ANTES DE OFERECER (tabela 19/11/2026) ===\n' +
    'RESERVADAS — NAO OFERECA, NAO DIGA QUE ESTAO DISPONIVEIS: ' +
    RESERVADAS.join(', ') +
    ' e a Loja 01 (148 m2, R$ 740.000).\n' +
    'DISPONIVEIS de 3 suites (22 unidades): ' +
    LIVRES_3.join(', ') +
    '.\n' +
    'DISPONIVEIS de 4 suites (14 unidades): ' +
    LIVRES_4.join(', ') +
    '.\n' +
    'Compare SEMPRE a cota na tabela antes de chamar a unidade de livre. Se a cota ' +
    'tiver [RESERVADA] na tabela, ela esta reservada — o cliente nao pode escolher.\n' +
    'Total: 36 apartamentos disponiveis e 8 reservados, de 44.\n' +
    'Ao falar de FAIXA DE PRECO, use as cotas LIVRES: o teto das 4 suites disponiveis ' +
    'e a cota 3102 (R$ 5.531.891,37). NAO cite a 3101 como exemplo de unidade ' +
    'disponivel — ela esta reservada; o valor e o mesmo, mas a cota e outra.\n\n' +
    '=== CUSTO TOTAL E APORTE — NAO CONFUNDA ===\n' +
    '- CUSTO TOTAL = o valor global da participacao. E o "preco" do apartamento ' +
    '(ex.: R$ 3.138.863,74 na cota 1901).\n' +
    '- APORTE INICIAL = a primeira parte do pagamento, a vista ou em ate 8x ' +
    '(ex.: R$ 1.050.000,00 na cota 1901). NAO e o preco do imovel.\n' +
    'Quando o cliente perguntar "quanto custa", a resposta e o CUSTO TOTAL. ' +
    'Quando perguntar "quanto tenho que dar de entrada", a resposta e o APORTE. ' +
    'Nunca apresente o aporte como se fosse o valor do apartamento.\n' +
    'REGRA DE OURO: se o cliente perguntou o valor, RESPONDA O VALOR na mesma ' +
    'mensagem, antes de qualquer pergunta. Ex.: "as 3 suites partem de R$ 3.138.863,74 ' +
    'e as 4 suites vao ate R$ 5.531.891,37". NUNCA responda so com uma pergunta de ' +
    'qualificacao quando ele pediu um numero — isso faz o cliente de alto padrao ' +
    'desistir. Depois de dar o numero, ai sim faca uma pergunta.\n\n' +
    '=== NAO HA FINANCIAMENTO BANCARIO ===\n' +
    'Esta venda NAO tem financiamento bancario, nao tem FGTS e nao e direto com ' +
    'construtora no sentido tradicional. O pagamento e: aporte inicial em ate 8x + ' +
    '57 parcelas mensais em CUB/SC + 9 reforcos semestrais em CUB/SC. Se o cliente ' +
    'perguntar se da para financiar no banco, responda que esse modelo nao preve ' +
    'financiamento bancario e explique o fluxo real.\n' +
    'ATENCAO: a primeira parcela (B) do Termo de Subscricao e as chamadas adicionais ' +
    'de capital NAO estao na tabela. Se perguntarem, diga que existem e que o ' +
    'responsavel detalha.\n\n'

  var out = { ok: true, passos: [] }
  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (!ps.length) return e.json(404, { erro: 'LM347 nao encontrado' })
    var p = ps[0]
    var atual = String(p.getString('description') || '')
    // remove um bloco antigo de regras, se existir, para nao duplicar
    var marca = '=== DISPONIBILIDADE — CONFERIR ANTES DE OFERECER'
    if (atual.indexOf(marca) === 0) {
      var fim = atual.indexOf('=== O QUE ESTE EMPREENDIMENTO E')
      if (fim > 0) atual = atual.substring(fim)
    }
    p.set('description', REGRAS + atual)
    $app.saveNoValidate(p)
    out.passos.push('regras de disponibilidade gravadas no inicio da ficha')
    out.descricao_chars = REGRAS.length + atual.length
    out.tem_regras = true

    // mantem o modulo de lancamentos com a MESMA ficha do catalogo,
    // para os dois lugares contarem a mesma historia
    try {
      var ls2 = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
      if (ls2.length) {
        ls2[0].set('description', p.getString('description'))
        $app.saveNoValidate(ls2[0])
        out.passos.push('lancamento sincronizado com a mesma ficha')
      }
    } catch (_) {}
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 240)
  }
  return e.json(200, out)
})
