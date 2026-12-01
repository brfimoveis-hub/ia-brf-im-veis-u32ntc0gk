// ============================================================
// LM347 = SKY (Planner - Agronomica, Florianopolis)
// Alimentado com TUDO que a pagina oficial tem, extraido do payload
// estruturado (JSON) e nao de leitura de tela, em 01/12/2026.
//
// DA FONTE, O QUE IMPORTA:
//   tipo_empreendimento: "preco_de_custo"  -> venda a preco de custo
//   preco por unidade: NAO EXISTE na pagina
//   tabela de pagamento: NAO EXISTE na pagina
//   prazo de entrega: NAO EXISTE na pagina
//   vagas por apto: NAO informado ("uma das suas vagas")
//   Tudo isso segue VAZIO de proposito.
//
// POST /backend/v1/bia/lm347/gravar?k=brf-analista-2026&confirmar=SIM
// ============================================================
routerAdd('POST', '/backend/v1/bia/lm347/gravar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var DESCRICAO =
    'SOBRE O EMPREENDIMENTO: Dois por andar, apenas 56 apartamentos - todos com vista para a Baía Norte. Na Agronômica, a 350 m da Beira-Mar Norte. Lazer no topo da torre, a mais de 100 m de altura.\n\nCONCEITO: Tudo começa pela vista para a Baía Norte. O SKY foi concebido para privilegiar a vista para a Baía Norte, em uma das áreas mais valorizadas de Florianópolis. São apenas dois apartamentos por andar, cada um com a Baía Norte no horizonte, em plantas de 180 a 278,50 m², com 3 ou 4 suítes. O lazer principal fica no topo, a mais de 100 m de altura: piscina aquecida, fitness, sauna e massagem. No 3º pavimento, festas, gourmet, jogos, espaço kids e piscina com deck. Tudo na Agronômica, a 350 m da Beira-Mar Norte.\n\nDIFERENCIAIS: Vista para a Baía Norte - Cada apartamento foi pensado a partir da vista para a Baía Norte. | Dois por Andar - Só dois apartamentos por andar: a vista para a Baía Norte é de cada um. | Lazer no Topo - Piscina aquecida, fitness, sauna e massagem a mais de 100 m de altura. | O Que Não Aparece na Imagem - Silêncio e conforto térmico: a engenharia que se sente no dia a dia.\n\nO QUE NÃO APARECE NAS IMAGENS: O que define o SKY também está onde a imagem não alcança: esquadrias Schüco, fachada ventilada, paredes duplas com manta acústica e piso aquecido. Especificações previstas, que se sentem no silêncio e no conforto de cada dia.\n- Acabamentos: Porcelanato Portobello 1,20 × 1,20 m (Nas áreas sociais: placas de grande formato com juntas mínimas, visual contínuo e fácil manutenção.); Piso vinílico nas áreas íntimas (Conforto ao caminhar e conforto acústico nas suítes e quartos.); Piso aquecido no banheiro (Aquecimento no piso para os dias frios.); Forro de gesso em 100% do apartamento (Teto acabado em todos os ambientes, pronto para a iluminação.); Portas até o teto (Portas em altura total, que ampliam a percepção dos ambientes.); Rodapé negativo (Detalhe arquitetônico embutido, que limpa o encontro entre parede e piso.)\n- Esquadrias, fachada e sacadas: Esquadrias Schüco (Sistema europeu em alumínio anodizado, com perfis esbeltos que ampliam a área envidraçada e reforçam a vedação acústica e térmica.); Vidros Sunlight 6+8 mm (Vidros de controle solar que reduzem a entrada de calor e bloqueiam os raios UV, protegendo móveis e obras de arte.); Fachada ventilada (Câmara de ar entre o revestimento externo e a estrutura, que funciona como isolamento térmico e protege a fachada.); Guarda-corpo slim (Guarda-corpo de vidro com perfis mínimos nas sacadas, para que nada fique entre o morador e a vista.)\n- Conforto acústico: Paredes duplas entre apartamentos (Parede dupla na divisa entre unidades vizinhas, com manta acústica de alta densidade e espaçamento estrutural reforçado.); Atenuante acústico entre lajes (Camada atenuante sob o piso, que reduz o ruído de impacto entre um andar e outro.); Menos ruído, dentro e fora (Redução de ruídos entre apartamentos, de impacto e vindos da rua.)\n- Infraestrutura do apartamento: Infraestrutura para automação (Pontos e tubulação preparados para integrar sistemas de automação.); Aspiração central (Sistema centralizado com pontos em todos os ambientes.); Infraestrutura para adega climatizada (Ponto dedicado para adega com controle de temperatura e umidade.); Desumidificação (Sistema de desumidificação nas áreas íntimas, para os dias úmidos.)\n- Hidráulica, elevadores e mobilidade: Esgoto Tigre Redux (Tubulações de esgoto da linha premium Redux, de alto desempenho e instalação de alta precisão.); Tubulação PERT (Água quente e fria em PERT: mais resistência térmica, flexibilidade e durabilidade que o PVC convencional.); Elevadores Atlas (Elevadores Atlas de alto desempenho.); Carregador para carro elétrico (Cada apartamento recebe na entrega um carregador instalado e funcionando em uma das suas vagas. As demais vagas recebem a infraestrutura.)\n\nLOCALIZAÇÃO: Agronômica, Florianópolis — SC | Na Agronômica, entre o Centro e a Trindade, a 350 m da Beira-Mar Norte. Vizinho do complexo residencial Simphonia WOA Beiramar. | Beira-Mar Norte a cerca de 350 m; Beiramar Shopping a ~3 min de carro; Colégio Catarinense a ~4 min de carro; Centro (Praça XV) a ~6 min de carro\n\nAVISO LEGAL (repassar quando o cliente pedir detalhes): Imagens ilustrativas; a vista varia conforme o andar e a posição da unidade. Especificações, áreas e itens de lazer previstos; podem mudar com o projeto aprovado. Mobiliário e decoração não fazem parte da entrega. Distâncias aproximadas; tempos de carro sem trânsito. O SKY não tem relação com a WOA Empreendimentos. Material informativo, sem valor de proposta ou de contrato.'
  var FEATURES = [
    'Vista para a Baía Norte em todas as unidades',
    'Apenas 2 apartamentos por andar',
    '56 apartamentos no total',
    'Plantas de 180 a 278,50 m²',
    '3 ou 4 suítes',
    'Lazer no topo da torre acima de 100 m',
    'Piscina aquecida',
    'Fitness',
    'Sauna',
    'Massagem',
    'Salão de festas',
    'Gourmet',
    'Jogos',
    'Espaço kids',
    'Piscina com deck no 3º pavimento',
    'Porcelanato Portobello 1,20x1,20 m',
    'Piso vinílico nas áreas íntimas',
    'Piso aquecido no banheiro',
    'Forro de gesso em 100% do apartamento',
    'Portas até o teto',
    'Rodapé negativo',
    'Esquadrias Schüco',
    'Vidros Sunlight 6+8 mm',
    'Fachada ventilada',
    'Guarda-corpo slim em vidro',
    'Paredes duplas com manta acústica',
    'Atenuante acústico entre lajes',
    'Infraestrutura para automação',
    'Aspiração central',
    'Infraestrutura para adega climatizada',
    'Desumidificação',
    'Esgoto Tigre Redux',
    'Tubulação PERT',
    'Elevadores Atlas',
    'Carregador para carro elétrico',
    'A 350 m da Beira-Mar Norte',
    'Beiramar Shopping a ~3 min',
    'Colégio Catarinense a ~4 min',
    'Centro (Praça XV) a ~6 min',
    'Realização Planner',
    'Venda a preço de custo',
  ]
  var UNIDADES = [
    { typology: '3 suítes', area: 'a partir de 180 m²', price: 'sob consulta', available: true },
    { typology: '4 suítes', area: 'até 278,50 m²', price: 'sob consulta', available: true },
  ]
  // Complemento: dois pontos que a fonte trata de um jeito que a IA confunde.
  DESCRICAO +=
    '\n\nREALIZACAO: Planner (responsavel pelo empreendimento).\n\nVAGAS: a pagina oficial NAO informa quantas vagas cada apartamento tem. O que ela diz: cada apartamento recebe, na entrega, um carregador de carro eletrico instalado e funcionando em UMA das suas vagas; as demais vagas recebem apenas a infraestrutura. Portanto NAO afirme numero de vagas: diga que vai confirmar com o responsavel.\n\nTIPO DE VENDA: preco de custo. O valor final depende da unidade, do andar e da posicao, e nao esta publicado.'

  var URL_SKY =
    'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f'

  var out = { ok: true, passos: [], pendencias: [] }

  // O codigo antigo (LM343) foi substituido pelo LM347; garante que nenhum
  // resquicio do LM343 fique ativo no catalogo nem na descricao.
  try {
    var antigos = $app.findRecordsByFilter('properties', "code = 'LM343'", '', 5, 0)
    for (var ai = 0; ai < antigos.length; ai++) {
      try {
        $app.delete(antigos[ai])
        out.passos.push('LM343 residual removido')
      } catch (_) {}
    }
  } catch (_) {}

  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    var p = null
    if (ps.length) {
      p = ps[0]
      out.passos.push('LM347 ja existia, atualizando')
    } else {
      var colP = $app.findCollectionByNameOrId('properties')
      p = new Record(colP)
      p.set('code', 'LM347')
      out.passos.push('LM347 criado')
    }
    p.set('title', 'SKY - Agronômica: 2 aptos por andar, 3 e 4 suítes, vista Baía Norte')
    p.set('url', URL_SKY)
    p.set('city', 'Florianópolis')
    p.set('neighborhood', 'Agronômica')
    p.set('property_type', 'Lançamento')
    p.set('transaction_type', 'Venda')
    p.set('price', 0)
    p.set('price_formatted', 'Sob consulta (venda a preço de custo)')
    p.set('bedrooms', 4)
    p.set('suites', 4)
    p.set('area_privativa', 180)
    p.set('area_total', 278.5)
    p.set('description', DESCRICAO)
    p.set('features', JSON.stringify(FEATURES))
    p.set('is_active', true)
    p.set(
      'raw_material',
      'tipo_empreendimento=preco_de_custo; realizacao=Planner; 56 unidades; 2 por andar; 180 a 278,50m2; 3 ou 4 suites; lazer no topo acima de 100m; fonte=' +
        URL_SKY,
    )
    $app.saveNoValidate(p)
    out.imovel_id = p.id
    out.passos.push(
      'LM347 gravado: ' + DESCRICAO.length + ' chars de descricao, ' + FEATURES.length + ' itens',
    )
  } catch (ex1) {
    out.ok = false
    out.erro_imovel = String(ex1).substring(0, 240)
  }

  try {
    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    var l = null
    if (ls.length) {
      l = ls[0]
    } else {
      var colL = $app.findCollectionByNameOrId('launches')
      l = new Record(colL)
      l.set('slug', 'sky-agronomica')
      l.set('name', 'SKY')
    }
    l.set('enterprise_name', 'SKY - Agronômica, Florianópolis')
    l.set('status', 'publicado')
    l.set(
      'headline',
      'Dois por andar, apenas 56 apartamentos - todos com vista para a Baía Norte. Na Agronômica, a 350 m da Beira-Mar Norte.',
    )
    l.set('description', DESCRICAO)
    l.set(
      'location',
      'Agronômica, Florianópolis - SC. Entre o Centro e a Trindade, a 350 m da Beira-Mar Norte. Vizinho do complexo Simphonia WOA Beiramar. Beira-Mar Norte ~350 m; Beiramar Shopping ~3 min; Colégio Catarinense ~4 min; Centro (Praça XV) ~6 min de carro.',
    )
    l.set('units', UNIDADES)
    l.set('website_url', URL_SKY)
    l.set('payment_terms', '')
    $app.saveNoValidate(l)
    out.lancamento_id = l.id
    out.passos.push('lancamento publicado/atualizado')
  } catch (ex2) {
    out.ok = false
    out.erro_lancamento = String(ex2).substring(0, 240)
  }

  out.pendencias = [
    'TABELA DE PAGAMENTO: a pagina nao tem. Precisa do Mauro/construtora.',
    'PRECO POR UNIDADE: e venda a preco de custo; a pagina nao publica valor.',
    'PRAZO DE ENTREGA: nao consta na pagina.',
    'VAGAS POR APARTAMENTO: a pagina so diz "uma das suas vagas".',
    'PLANTAS EM PDF: a pagina tem fotos, nao arquivo de planta.',
  ]

  try {
    var c = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (c.length) {
      out.confirmado = {
        code: c[0].getString('code'),
        bairro: c[0].getString('neighborhood'),
        preco: c[0].getString('price_formatted'),
        descricao_chars: String(c[0].getString('description') || '').length,
        ativo: c[0].getBool('is_active'),
      }
    }
  } catch (_) {}

  return e.json(200, out)
})

// Remove o cadastro ANTIGO do SKY (LM343), que foi substituido pelo LM347.
// POST /backend/v1/bia/lm347/limpar-antigo?k=brf-analista-2026&confirmar=SIM
routerAdd('POST', '/backend/v1/bia/lm347/limpar-antigo', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var out = { ok: true, passos: [] }
  var ps = []
  try {
    ps = $app.findRecordsByFilter('properties', "code = 'LM343'", '', 5, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }
  for (var i = 0; i < ps.length; i++) {
    var titulo = String(ps[i].getString('title') || '').substring(0, 40)
    try {
      $app.delete(ps[i])
      out.passos.push('LM343 removido (era: ' + titulo + ')')
    } catch (ex2) {
      out.ok = false
      out.passos.push('falha ao remover LM343: ' + String(ex2).substring(0, 120))
    }
  }
  if (!ps.length) out.passos.push('LM343 nao encontrado (ja limpo)')

  try {
    var rest = $app.findRecordsByFilter('properties', "code ~ 'LM343' || code ~ 'LM347'", '', 10, 0)
    out.restantes = []
    for (var j = 0; j < rest.length; j++) {
      out.restantes.push(rest[j].getString('code'))
    }
    var tot = $app.findRecordsByFilter('properties', 'is_active = true', '', 500, 0)
    out.total_ativos = tot.length
  } catch (_) {}

  return e.json(200, out)
})
