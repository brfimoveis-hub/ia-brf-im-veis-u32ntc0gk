// ============================================================
// CADASTRO DO LANÇAMENTO SKY (Planner — Agronômica, Florianópolis)
// Fonte: https://lancamentos.conectaimob.app.br/empreendimento/336e18...
// POST /backend/v1/bia/sky/cadastrar?confirmar=SIM&k=brf-analista-2026
//
// IMPORTANTE — dados QUE NÃO estão na fonte e por isso NÃO são inventados:
//   • preço / valores por unidade  -> fica "sob consulta"
//   • tabela de pagamento           -> vazio, para o Mauro fornecer
//   • prazo de entrega              -> vazio
//   • número exato de vagas         -> a fonte cita "uma das suas vagas",
//                                      sem número; fica 0 (não informado)
// ============================================================
routerAdd('POST', '/backend/v1/bia/sky/cadastrar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var out = { passos: [], ok: true }

  // 1) já existe?
  try {
    var ja = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (ja.length > 0) {
      out.passos.push('lancamento ja existia id=' + ja[0].id + ' — nada duplicado')
      return e.json(200, out)
    }
  } catch (_) {}

  var userRec = null
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) userRec = us[0]
  } catch (_) {}
  var userId = userRec ? userRec.id : ''

  var DESCRICAO =
    'Na Agronômica, entre o Centro e a Trindade, a 350 metros da Beira-Mar Norte. ' +
    'Apenas dois apartamentos por andar, 56 unidades no total, todas com vista para a Baía Norte. ' +
    'Plantas de 180 a 278,50 m², com 3 ou 4 suítes. ' +
    'O lazer principal fica no topo da torre, a mais de 100 metros de altura: piscina aquecida, fitness, sauna e massagem. ' +
    'No 3º pavimento: salão de festas, gourmet, jogos, espaço kids e piscina com deck. ' +
    'Realização: Planner. ' +
    'Acabamentos: porcelanato Portobello 1,20x1,20m nas áreas sociais, piso vinílico nas áreas íntimas, ' +
    'piso aquecido no banheiro, forro de gesso em 100% do apartamento, portas até o teto e rodapé negativo. ' +
    'Esquadrias Schüco em alumínio anodizado, vidros Sunlight 6+8 mm (controle solar), fachada ventilada e guarda-corpo slim em vidro. ' +
    'Conforto acústico: paredes duplas entre apartamentos com manta acústica de alta densidade e atenuante acústico entre lajes. ' +
    'Infraestrutura: preparação para automação, aspiração central, ponto para adega climatizada e desumidificação nas áreas íntimas. ' +
    'Esgoto Tigre Redux, tubulação PERT para água quente e fria, elevadores Atlas. ' +
    'Cada apartamento recebe na entrega um carregador para carro elétrico instalado em uma das vagas; as demais recebem infraestrutura. ' +
    'Proximidades: Beira-Mar Norte a ~350 m, Beiramar Shopping ~3 min, Colégio Catarinense ~4 min, Centro (Praça XV) ~6 min de carro.'

  var DIFERENCIAIS =
    'Vista para a Baía Norte em todas as unidades; apenas 2 apartamentos por andar; ' +
    '56 apartamentos; plantas de 180 a 278,50 m²; 3 ou 4 suítes; ' +
    'lazer no topo a mais de 100 m de altura (piscina aquecida, fitness, sauna, massagem); ' +
    '3º pavimento com festas, gourmet, jogos, kids e piscina com deck; ' +
    'esquadrias Schüco; vidros Sunlight 6+8 mm; fachada ventilada; paredes duplas com manta acústica; ' +
    'piso aquecido no banheiro; automação; aspiração central; adega climatizada; carregador de carro elétrico; ' +
    'elevadores Atlas; a 350 m da Beira-Mar Norte; realização Planner.'

  var ARGUMENTOS =
    '1. Vista para a Baía Norte em cada unidade — 2 apartamentos por andar, todos com mar no horizonte. ' +
    '2. Lazer no topo da torre, a mais de 100 m de altura: piscina aquecida, fitness, sauna e massagem. ' +
    '3. Engenharia que não aparece na foto: esquadrias Schüco, fachada ventilada, paredes duplas com manta acústica e piso aquecido. ' +
    '4. Endereço na Agronômica, a 350 m da Beira-Mar Norte, entre o Centro e a Trindade. ' +
    '5. Realização Planner.'

  var UNIDADES = [
    { typology: '3 suítes', area: 'a partir de 180 m²', price: 'sob consulta', available: true },
    { typology: '4 suítes', area: 'até 278,50 m²', price: 'sob consulta', available: true },
  ]

  // ---- 2) cria o LANÇAMENTO ----
  var launchId = ''
  try {
    var colL = $app.findCollectionByNameOrId('launches')
    var rec = new Record(colL)
    rec.set('user_id', userId)
    rec.set('name', 'SKY')
    rec.set('enterprise_name', 'SKY — Agronômica, Florianópolis')
    rec.set('slug', 'sky-agronomica')
    rec.set('status', 'publicado')
    rec.set(
      'headline',
      'Dois apartamentos por andar, apenas 56 unidades — todos com vista para a Baía Norte, na Agronômica a 350 m da Beira-Mar Norte.',
    )
    rec.set('description', DESCRICAO)
    rec.set('differentials', DIFERENCIAIS)
    rec.set('sales_arguments', ARGUMENTOS)
    rec.set(
      'location',
      'Agronômica, Florianópolis — SC. A 350 m da Beira-Mar Norte, entre o Centro e a Trindade.',
    )
    rec.set('units', UNIDADES)
    // Tabela e prazo: VAZIOS de proposito (a fonte nao informa)
    rec.set('payment_terms', '')
    rec.set(
      'website_url',
      'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f',
    )
    rec.set(
      'keywords',
      JSON.stringify([
        'sky',
        'sky agronomica',
        'agronomica',
        'planner',
        'baia norte',
        'beira mar norte',
        'alto padrao florianopolis',
      ]),
    )
    rec.set(
      'raw_material',
      'Fonte: pagina oficial do empreendimento na plataforma ConectaImob (Planner). Imagens e especificacoes previstas, sujeitas ao projeto aprovado.',
    )
    $app.saveNoValidate(rec)
    launchId = rec.id
    out.passos.push('lancamento criado id=' + launchId)
  } catch (exL) {
    out.ok = false
    out.erro_lancamento = String(exL).substring(0, 220)
  }

  // ---- 3) cria o IMÓVEL no catálogo (código LM343) ----
  try {
    var colP = $app.findCollectionByNameOrId('properties')
    var p = new Record(colP)
    p.set('code', 'LM343')
    p.set('title', 'SKY — Agronômica: 2 aptos por andar, 3 e 4 suítes, vista Baía Norte')
    p.set(
      'url',
      'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f',
    )
    p.set('city', 'Florianópolis')
    p.set('neighborhood', 'Agronômica')
    p.set('property_type', 'Lançamento')
    p.set('transaction_type', 'Venda')
    p.set('price', 0)
    p.set('price_formatted', 'A partir de sob consulta')
    p.set('bedrooms', 4)
    p.set('suites', 3)
    p.set('bathrooms', 0)
    p.set('parking_spaces', 0)
    p.set('area_privativa', 180)
    p.set('area_total', 278.5)
    p.set('description', DESCRICAO)
    p.set(
      'features',
      JSON.stringify([
        'Vista para a Baía Norte',
        '2 apartamentos por andar',
        '56 unidades',
        '3 e 4 suítes',
        '180 a 278,50 m²',
        'Piscina aquecida no topo',
        'Fitness, sauna e massagem',
        'Salão de festas e gourmet',
        'Espaço kids',
        'Esquadrias Schüco',
        'Fachada ventilada',
        'Paredes duplas com manta acústica',
        'Piso aquecido no banheiro',
        'Carregador de carro elétrico',
        'A 350 m da Beira-Mar Norte',
        'Realização Planner',
      ]),
    )
    p.set('is_active', true)
    $app.saveNoValidate(p)
    out.passos.push('imovel criado codigo=LM343 id=' + p.id)
  } catch (exP) {
    out.ok = false
    out.erro_imovel = String(exP).substring(0, 220)
  }

  return e.json(200, out)
})

// GET /backend/v1/bia/sky/estado?k=...
routerAdd('GET', '/backend/v1/bia/sky/estado', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { lancamento: null, imovel: null }
  try {
    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (ls.length) {
      var l = ls[0]
      out.lancamento = {
        id: l.id,
        nome: l.getString('enterprise_name'),
        status: l.getString('status'),
        descricao_chars: String(l.getString('description') || '').length,
        diferenciais_chars: String(l.getString('differentials') || '').length,
        tabela_chars: String(l.getString('payment_terms') || '').length,
        tem_tabela: String(l.getString('payment_terms') || '').length > 20,
      }
    }
  } catch (_) {}
  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'LM343'", '', 1, 0)
    if (ps.length) {
      var p = ps[0]
      out.imovel = {
        id: p.id,
        code: p.getString('code'),
        titulo: String(p.getString('title') || '').substring(0, 60),
        bairro: p.getString('neighborhood'),
        cidade: p.getString('city'),
        ativo: p.getBool('is_active'),
      }
    }
  } catch (_) {}
  return e.json(200, out)
})
