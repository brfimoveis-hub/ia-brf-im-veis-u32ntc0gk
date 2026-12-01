// LM347 = SKY (Planner - Agronomica, Florianopolis)
// Ficha do payload oficial do site + TABELA DE CUSTO/RESERVA de 19/11/2026,
// extraida do PDF enviado pelo Mauro. Dados conferidos contra o Acordo de Socios,
// o Termo de Subscricao e o cartao CNPJ da SPE.
//
// POST /backend/v1/bia/lm347/gravar?k=brf-analista-2026&confirmar=SIM
routerAdd('POST', '/backend/v1/bia/lm347/gravar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var DESCRICAO =
    "=== O QUE ESTE EMPREENDIMENTO E, DE VERDADE ===\nO SKY e uma SOCIEDADE (SPE) - nao uma venda de apartamento comum. A pessoa subscreve quotas da SKY EMPREENDIMENTO IMOBILIARIO SPE LTDA (CNPJ 67.314.441/0001-39, aberta em 12/06/2026) e recebe a unidade por DACAO EM PAGAMENTO na dissolucao e liquidacao da sociedade. NAO existe promessa de compra e venda. Nunca diga 'voce vai comprar o apartamento': diga 'voce ingressa na sociedade e a unidade fica vinculada a sua participacao'. Sede: Rua Joaquim Costa 51, Agronomica, Florianopolis/SC. Administrador: Jorge de Castro Teixeira Filho. Administracao e atendimento: Planner.\n\n=== NUMEROS REAIS (tabela oficial de 19/11/2026) ===\n44 apartamentos em 22 andares, 2 por andar, + 1 loja no terreo. Sao 44, NAO 56 - a pagina do site estava desatualizada nesse numero.\n- 28 unidades de 3 suites: 180,00 m2 (as duas do 17o andar tem 200,05 m2)\n- 16 unidades de 4 suites: 230,00 m2 ate o 16o andar; 278,50 m2 nos dois ultimos\n- Vagas: 01 vaga dupla por apartamento; as duas coberturas de 278,50 m2 tem 02 duplas\n- Custo total disponivel: 3 suites de R$ 3.138.863,74 a R$ 3.502.618,66 / 4 suites de R$ 3.538.975,42 a R$ 5.531.891,37\n- Loja de 148 m2 por R$ 740.000 (RESERVADA)\n\n=== COMO SE PAGA ===\nAporte inicial em ate 8x + 57 parcelas mensais em CUB/SC + 9 reforcos semestrais em CUB/SC. Os reais da tabela usam o CUB/SC de OUTUBRO/2026 = R$ 3.171,96 e sao reajustados mensalmente pelo CUB. O contrato tambem preve duas parcelas intermediarias (B) e chamadas adicionais de capital que NAO estao na tabela: se perguntarem, diga que existem e que o responsavel detalha. Venda a CUSTO: o custo total ja embute terreno, estruturacao do projeto, desenvolvimento imobiliario, gestao do grupo e administracao de obra, rateado pela participacao societaria.\n\n=== O QUE O CLIENTE PRECISA SABER ANTES DE ASSINAR - nunca esconda ===\n- Custos e areas sao ESTIMADOS por estudo de viabilidade e podem mudar apos o projeto arquitetonico. O contrato diz que nao ha garantia de conclusao por preco fixo.\n- Nao ha garantia de rentabilidade, valorizacao patrimonial ou estabilidade de custos.\n- Desistencia ou desligamento apos a assinatura: multa compensatoria de 15% sobre o valor global da participacao, nao apenas sobre o que ja foi pago.\n- Atraso de aporte: multa de mora de 10% sobre o valor em atraso + juros de 1% ao mes.\n- Existem chamadas adicionais de capital, se aprovadas.\n- Se perguntarem sobre risco, desistencia ou garantia: explique com franqueza e ofereca passar para o responsavel.\n\n=== PRAZO ===\nObra com inicio estimado em ate 6 meses apos aprovacao do projeto e obtencao do alvara, com conclusao fisica prevista em 36 meses do efetivo inicio. A ENTREGA DA UNIDADE NAO TEM DATA: ocorre na dissolucao e liquidacao da sociedade, apos a conclusao do objeto social e a regularizacao. Nunca prometa data de entrega - explique a diferenca.\n\n=== TABELA UNIDADE POR UNIDADE (oficial, 19/11/2026) ===\nFormato: cota | area | tipologia | vagas | custo total | aporte inicial | parcela mensal em CUB (e em reais) x57 | reforco semestral em CUB (e em reais) x9 | situacao\n1001 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.538.975,42 | aporte R$ 1.030.000,00 | 8,50522 CUB/mes (R$ 26.978,23) x57 | reforco 34,02090 CUB/sem (R$ 107.912,92) x9\n1002 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.538.975,42 | aporte R$ 1.030.000,00 | 8,50522 CUB/mes (R$ 26.978,23) x57 | reforco 34,02090 CUB/sem (R$ 107.912,92) x9\n1101 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.585.455,21 | aporte R$ 1.060.000,00 | 8,56109 CUB/mes (R$ 27.155,43) x57 | reforco 34,24436 CUB/sem (R$ 108.621,73) x9\n1102 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.585.455,21 | aporte R$ 1.060.000,00 | 8,56109 CUB/mes (R$ 27.155,43) x57 | reforco 34,24436 CUB/sem (R$ 108.621,73) x9\n1201 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.631.935,01 | aporte R$ 1.090.000,00 | 8,61695 CUB/mes (R$ 27.332,63) x57 | reforco 34,46782 CUB/sem (R$ 109.330,54) x9\n1202 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.631.935,01 | aporte R$ 1.090.000,00 | 8,61695 CUB/mes (R$ 27.332,63) x57 | reforco 34,46782 CUB/sem (R$ 109.330,54) x9\n1301 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.678.414,80 | aporte R$ 1.120.000,00 | 8,67282 CUB/mes (R$ 27.509,84) x57 | reforco 34,69128 CUB/sem (R$ 110.039,35) x9\n1302 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.678.414,80 | aporte R$ 1.120.000,00 | 8,67282 CUB/mes (R$ 27.509,84) x57 | reforco 34,69128 CUB/sem (R$ 110.039,35) x9\n1401 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.724.894,60 | aporte R$ 1.150.000,00 | 8,72868 CUB/mes (R$ 27.687,04) x57 | reforco 34,91474 CUB/sem (R$ 110.748,15) x9\n1402 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.724.894,60 | aporte R$ 1.150.000,00 | 8,72868 CUB/mes (R$ 27.687,04) x57 | reforco 34,91474 CUB/sem (R$ 110.748,15) x9\n1501 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.771.374,40 | aporte R$ 1.180.000,00 | 8,78455 CUB/mes (R$ 27.864,24) x57 | reforco 35,13820 CUB/sem (R$ 111.456,96) x9 [RESERVADA]\n1502 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.771.374,40 | aporte R$ 1.180.000,00 | 8,78455 CUB/mes (R$ 27.864,24) x57 | reforco 35,13820 CUB/sem (R$ 111.456,96) x9\n1601 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.817.854,19 | aporte R$ 1.210.000,00 | 8,84042 CUB/mes (R$ 28.041,44) x57 | reforco 35,36166 CUB/sem (R$ 112.165,77) x9\n1602 | 230.00 m2 | 4 SUITES | 01 Dupla | custo R$ 3.817.854,19 | aporte R$ 1.210.000,00 | 8,84042 CUB/mes (R$ 28.041,44) x57 | reforco 35,36166 CUB/sem (R$ 112.165,77) x9\n1701 | 200.05 m2 | 3 SUITES | 01 Dupla | custo R$ 3.407.643,65 | aporte R$ 1.240.000,00 | 7,34814 CUB/mes (R$ 23.308,00) x57 | reforco 29,39255 CUB/sem (R$ 93.231,98) x9 [RESERVADA]\n1702 | 200.05 m2 | 3 SUITES | 01 Dupla | custo R$ 3.407.643,65 | aporte R$ 1.240.000,00 | 7,34814 CUB/mes (R$ 23.308,00) x57 | reforco 29,39255 CUB/sem (R$ 93.231,98) x9 [RESERVADA]\n1801 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.102.488,25 | aporte R$ 1.020.000,00 | 7,05947 CUB/mes (R$ 22.392,35) x57 | reforco 28,23787 CUB/sem (R$ 89.569,39) x9 [RESERVADA]\n1802 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.102.488,25 | aporte R$ 1.020.000,00 | 7,05947 CUB/mes (R$ 22.392,35) x57 | reforco 28,23787 CUB/sem (R$ 89.569,39) x9 [RESERVADA]\n1901 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.138.863,74 | aporte R$ 1.050.000,00 | 7,08108 CUB/mes (R$ 22.460,90) x57 | reforco 28,32432 CUB/sem (R$ 89.843,60) x9\n1902 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.138.863,74 | aporte R$ 1.050.000,00 | 7,08108 CUB/mes (R$ 22.460,90) x57 | reforco 28,32432 CUB/sem (R$ 89.843,60) x9\n2001 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.175.239,23 | aporte R$ 1.080.000,00 | 7,10269 CUB/mes (R$ 22.529,45) x57 | reforco 28,41077 CUB/sem (R$ 90.117,82) x9\n2002 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.175.239,23 | aporte R$ 1.080.000,00 | 7,10269 CUB/mes (R$ 22.529,45) x57 | reforco 28,41077 CUB/sem (R$ 90.117,82) x9\n2101 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.211.614,72 | aporte R$ 1.110.000,00 | 7,12430 CUB/mes (R$ 22.598,01) x57 | reforco 28,49722 CUB/sem (R$ 90.392,03) x9\n2102 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.211.614,72 | aporte R$ 1.110.000,00 | 7,12430 CUB/mes (R$ 22.598,01) x57 | reforco 28,49722 CUB/sem (R$ 90.392,03) x9\n2201 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.247.990,22 | aporte R$ 1.140.000,00 | 7,14592 CUB/mes (R$ 22.666,56) x57 | reforco 28,58367 CUB/sem (R$ 90.666,25) x9\n2202 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.247.990,22 | aporte R$ 1.140.000,00 | 7,14592 CUB/mes (R$ 22.666,56) x57 | reforco 28,58367 CUB/sem (R$ 90.666,25) x9\n2301 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.284.365,71 | aporte R$ 1.170.000,00 | 7,16753 CUB/mes (R$ 22.735,12) x57 | reforco 28,67012 CUB/sem (R$ 90.940,46) x9\n2302 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.284.365,71 | aporte R$ 1.170.000,00 | 7,16753 CUB/mes (R$ 22.735,12) x57 | reforco 28,67012 CUB/sem (R$ 90.940,46) x9\n2401 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.320.741,20 | aporte R$ 1.200.000,00 | 7,18914 CUB/mes (R$ 22.803,67) x57 | reforco 28,75657 CUB/sem (R$ 91.214,68) x9\n2402 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.320.741,20 | aporte R$ 1.200.000,00 | 7,18914 CUB/mes (R$ 22.803,67) x57 | reforco 28,75657 CUB/sem (R$ 91.214,68) x9\n2501 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.357.116,69 | aporte R$ 1.230.000,00 | 7,21075 CUB/mes (R$ 22.872,22) x57 | reforco 28,84302 CUB/sem (R$ 91.488,89) x9\n2502 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.357.116,69 | aporte R$ 1.230.000,00 | 7,21075 CUB/mes (R$ 22.872,22) x57 | reforco 28,84302 CUB/sem (R$ 91.488,89) x9\n2601 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.393.492,18 | aporte R$ 1.260.000,00 | 7,23237 CUB/mes (R$ 22.940,78) x57 | reforco 28,92946 CUB/sem (R$ 91.763,10) x9\n2602 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.393.492,18 | aporte R$ 1.260.000,00 | 7,23237 CUB/mes (R$ 22.940,78) x57 | reforco 28,92946 CUB/sem (R$ 91.763,10) x9\n2701 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.429.867,68 | aporte R$ 1.290.000,00 | 7,25398 CUB/mes (R$ 23.009,33) x57 | reforco 29,01591 CUB/sem (R$ 92.037,32) x9\n2702 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.429.867,68 | aporte R$ 1.290.000,00 | 7,25398 CUB/mes (R$ 23.009,33) x57 | reforco 29,01591 CUB/sem (R$ 92.037,32) x9\n2801 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.466.243,17 | aporte R$ 1.320.000,00 | 7,27559 CUB/mes (R$ 23.077,88) x57 | reforco 29,10236 CUB/sem (R$ 92.311,53) x9\n2802 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.466.243,17 | aporte R$ 1.320.000,00 | 7,27559 CUB/mes (R$ 23.077,88) x57 | reforco 29,10236 CUB/sem (R$ 92.311,53) x9\n2901 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.502.618,66 | aporte R$ 1.350.000,00 | 7,29720 CUB/mes (R$ 23.146,44) x57 | reforco 29,18881 CUB/sem (R$ 92.585,75) x9\n2902 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.502.618,66 | aporte R$ 1.350.000,00 | 7,29720 CUB/mes (R$ 23.146,44) x57 | reforco 29,18881 CUB/sem (R$ 92.585,75) x9\n3001 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.538.994,15 | aporte R$ 1.380.000,00 | 7,31882 CUB/mes (R$ 23.214,99) x57 | reforco 29,27526 CUB/sem (R$ 92.859,96) x9 [RESERVADA]\n3002 | 180.00 m2 | 3 SUITES | 01 Dupla | custo R$ 3.538.994,15 | aporte R$ 1.380.000,00 | 7,31882 CUB/mes (R$ 23.214,99) x57 | reforco 29,27526 CUB/sem (R$ 92.859,96) x9 [RESERVADA]\n3101 | 278.50 m2 | 4 SUITES | 02 Duplas | custo R$ 5.531.891,37 | aporte R$ 2.200.000,00 | 11,29484 CUB/mes (R$ 35.826,79) x57 | reforco 45,17937 CUB/sem (R$ 143.307,16) x9 [RESERVADA]\n3102 | 278.50 m2 | 4 SUITES | 02 Duplas | custo R$ 5.531.891,37 | aporte R$ 2.200.000,00 | 11,29484 CUB/mes (R$ 35.826,79) x57 | reforco 45,17937 CUB/sem (R$ 143.307,16) x9\n\n=== SOBRE O EMPREENDIMENTO ===\nDois por andar, 44 apartamentos, todos com vista para a Baia Norte. Na Agronomica, a 350 m da Beira-Mar Norte. O SKY foi concebido para privilegiar a vista para a Baia Norte, em uma das areas mais valorizadas de Florianopolis. O lazer principal fica no topo, a mais de 100 m de altura: piscina aquecida, fitness, sauna e massagem. No 3o pavimento: festas, gourmet, jogos, espaco kids e piscina com deck.\n\n=== ACABAMENTOS E ESPECIFICACOES ===\nAcabamentos: porcelanato Portobello 1,20x1,20 m nas areas sociais; piso vinilico nas areas intimas; piso aquecido no banheiro; forro de gesso em 100% do apartamento; portas ate o teto; rodape negativo.\nEsquadrias, fachada e sacadas: esquadrias Schuco em aluminio anodizado, perfis esbeltos, vedacao acustica e termica; vidros Sunlight 6+8 mm com controle solar; fachada ventilada; guarda-corpo slim de vidro.\nConforto acustico: paredes duplas entre apartamentos com manta acustica de alta densidade; atenuante acustico entre lajes.\nInfraestrutura do apartamento: preparacao para automacao; aspiracao central; ponto para adega climatizada; desumidificacao nas areas intimas.\nHidraulica, elevadores e mobilidade: esgoto Tigre Redux; tubulacao PERT para agua quente e fria; elevadores Atlas; carregador de carro eletrico instalado em uma das vagas (as demais recebem infraestrutura).\n\n=== LOCALIZACAO ===\nAgronomica, Florianopolis - SC. Entre o Centro e a Trindade, a 350 m da Beira-Mar Norte. Vizinho do complexo Simphonia WOA Beiramar. Beira-Mar Norte ~350 m; Beiramar Shopping ~3 min; Colegio Catarinense ~4 min; Centro (Praca XV) ~6 min de carro.\n\n=== AVISO LEGAL ===\nImagens ilustrativas; a vista varia conforme o andar e a posicao da unidade. Especificacoes, areas e itens de lazer previstos; podem mudar com o projeto aprovado. Mobiliario e decoracao nao fazem parte da entrega. Distancias aproximadas; tempos de carro sem transito. O SKY nao tem relacao com a WOA Empreendimentos. Material informativo, sem valor de proposta ou de contrato."
  var FEATURES = [
    'Vista para a Baía Norte em todas as unidades',
    'Apenas 2 apartamentos por andar',
    '44 apartamentos em 22 andares',
    '28 unidades de 3 suítes',
    '16 unidades de 4 suítes',
    '1 loja de 148 m² no térreo',
    'Plantas de 180 a 278,50 m²',
    '3 ou 4 suítes',
    '01 vaga dupla por apartamento',
    'Coberturas de 278,50 m² com 02 vagas duplas',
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
    'Venda a custo - participação societária SPE',
    'Aporte inicial em até 8x',
    '57 parcelas mensais em CUB/SC',
    '9 reforços semestrais em CUB/SC',
    'CUB/SC out/2026: R$ 3.171,96',
  ]
  var URL_SKY =
    'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f'
  var out = { ok: true, passos: [] }

  var UNIDADES = [
    {
      cota: '1001',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.538.975,42',
      aporte: 'R$ 1.030.000,00',
      parcela: '8,50522 CUB (R$ 26.978,23)',
      reforco: '34,02090 CUB (R$ 107.912,92)',
      situacao: 'disponível',
    },
    {
      cota: '1002',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.538.975,42',
      aporte: 'R$ 1.030.000,00',
      parcela: '8,50522 CUB (R$ 26.978,23)',
      reforco: '34,02090 CUB (R$ 107.912,92)',
      situacao: 'disponível',
    },
    {
      cota: '1101',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.585.455,21',
      aporte: 'R$ 1.060.000,00',
      parcela: '8,56109 CUB (R$ 27.155,43)',
      reforco: '34,24436 CUB (R$ 108.621,73)',
      situacao: 'disponível',
    },
    {
      cota: '1102',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.585.455,21',
      aporte: 'R$ 1.060.000,00',
      parcela: '8,56109 CUB (R$ 27.155,43)',
      reforco: '34,24436 CUB (R$ 108.621,73)',
      situacao: 'disponível',
    },
    {
      cota: '1201',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.631.935,01',
      aporte: 'R$ 1.090.000,00',
      parcela: '8,61695 CUB (R$ 27.332,63)',
      reforco: '34,46782 CUB (R$ 109.330,54)',
      situacao: 'disponível',
    },
    {
      cota: '1202',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.631.935,01',
      aporte: 'R$ 1.090.000,00',
      parcela: '8,61695 CUB (R$ 27.332,63)',
      reforco: '34,46782 CUB (R$ 109.330,54)',
      situacao: 'disponível',
    },
    {
      cota: '1301',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.678.414,80',
      aporte: 'R$ 1.120.000,00',
      parcela: '8,67282 CUB (R$ 27.509,84)',
      reforco: '34,69128 CUB (R$ 110.039,35)',
      situacao: 'disponível',
    },
    {
      cota: '1302',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.678.414,80',
      aporte: 'R$ 1.120.000,00',
      parcela: '8,67282 CUB (R$ 27.509,84)',
      reforco: '34,69128 CUB (R$ 110.039,35)',
      situacao: 'disponível',
    },
    {
      cota: '1401',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.724.894,60',
      aporte: 'R$ 1.150.000,00',
      parcela: '8,72868 CUB (R$ 27.687,04)',
      reforco: '34,91474 CUB (R$ 110.748,15)',
      situacao: 'disponível',
    },
    {
      cota: '1402',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.724.894,60',
      aporte: 'R$ 1.150.000,00',
      parcela: '8,72868 CUB (R$ 27.687,04)',
      reforco: '34,91474 CUB (R$ 110.748,15)',
      situacao: 'disponível',
    },
    {
      cota: '1501',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.771.374,40',
      aporte: 'R$ 1.180.000,00',
      parcela: '8,78455 CUB (R$ 27.864,24)',
      reforco: '35,13820 CUB (R$ 111.456,96)',
      situacao: 'reservada',
    },
    {
      cota: '1502',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.771.374,40',
      aporte: 'R$ 1.180.000,00',
      parcela: '8,78455 CUB (R$ 27.864,24)',
      reforco: '35,13820 CUB (R$ 111.456,96)',
      situacao: 'disponível',
    },
    {
      cota: '1601',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.817.854,19',
      aporte: 'R$ 1.210.000,00',
      parcela: '8,84042 CUB (R$ 28.041,44)',
      reforco: '35,36166 CUB (R$ 112.165,77)',
      situacao: 'disponível',
    },
    {
      cota: '1602',
      area: '230,00 m²',
      tip: '4 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.817.854,19',
      aporte: 'R$ 1.210.000,00',
      parcela: '8,84042 CUB (R$ 28.041,44)',
      reforco: '35,36166 CUB (R$ 112.165,77)',
      situacao: 'disponível',
    },
    {
      cota: '1701',
      area: '200,05 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.407.643,65',
      aporte: 'R$ 1.240.000,00',
      parcela: '7,34814 CUB (R$ 23.308,00)',
      reforco: '29,39255 CUB (R$ 93.231,98)',
      situacao: 'reservada',
    },
    {
      cota: '1702',
      area: '200,05 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.407.643,65',
      aporte: 'R$ 1.240.000,00',
      parcela: '7,34814 CUB (R$ 23.308,00)',
      reforco: '29,39255 CUB (R$ 93.231,98)',
      situacao: 'reservada',
    },
    {
      cota: '1801',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.102.488,25',
      aporte: 'R$ 1.020.000,00',
      parcela: '7,05947 CUB (R$ 22.392,35)',
      reforco: '28,23787 CUB (R$ 89.569,39)',
      situacao: 'reservada',
    },
    {
      cota: '1802',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.102.488,25',
      aporte: 'R$ 1.020.000,00',
      parcela: '7,05947 CUB (R$ 22.392,35)',
      reforco: '28,23787 CUB (R$ 89.569,39)',
      situacao: 'reservada',
    },
    {
      cota: '1901',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.138.863,74',
      aporte: 'R$ 1.050.000,00',
      parcela: '7,08108 CUB (R$ 22.460,90)',
      reforco: '28,32432 CUB (R$ 89.843,60)',
      situacao: 'disponível',
    },
    {
      cota: '1902',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.138.863,74',
      aporte: 'R$ 1.050.000,00',
      parcela: '7,08108 CUB (R$ 22.460,90)',
      reforco: '28,32432 CUB (R$ 89.843,60)',
      situacao: 'disponível',
    },
    {
      cota: '2001',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.175.239,23',
      aporte: 'R$ 1.080.000,00',
      parcela: '7,10269 CUB (R$ 22.529,45)',
      reforco: '28,41077 CUB (R$ 90.117,82)',
      situacao: 'disponível',
    },
    {
      cota: '2002',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.175.239,23',
      aporte: 'R$ 1.080.000,00',
      parcela: '7,10269 CUB (R$ 22.529,45)',
      reforco: '28,41077 CUB (R$ 90.117,82)',
      situacao: 'disponível',
    },
    {
      cota: '2101',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.211.614,72',
      aporte: 'R$ 1.110.000,00',
      parcela: '7,12430 CUB (R$ 22.598,01)',
      reforco: '28,49722 CUB (R$ 90.392,03)',
      situacao: 'disponível',
    },
    {
      cota: '2102',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.211.614,72',
      aporte: 'R$ 1.110.000,00',
      parcela: '7,12430 CUB (R$ 22.598,01)',
      reforco: '28,49722 CUB (R$ 90.392,03)',
      situacao: 'disponível',
    },
    {
      cota: '2201',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.247.990,22',
      aporte: 'R$ 1.140.000,00',
      parcela: '7,14592 CUB (R$ 22.666,56)',
      reforco: '28,58367 CUB (R$ 90.666,25)',
      situacao: 'disponível',
    },
    {
      cota: '2202',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.247.990,22',
      aporte: 'R$ 1.140.000,00',
      parcela: '7,14592 CUB (R$ 22.666,56)',
      reforco: '28,58367 CUB (R$ 90.666,25)',
      situacao: 'disponível',
    },
    {
      cota: '2301',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.284.365,71',
      aporte: 'R$ 1.170.000,00',
      parcela: '7,16753 CUB (R$ 22.735,12)',
      reforco: '28,67012 CUB (R$ 90.940,46)',
      situacao: 'disponível',
    },
    {
      cota: '2302',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.284.365,71',
      aporte: 'R$ 1.170.000,00',
      parcela: '7,16753 CUB (R$ 22.735,12)',
      reforco: '28,67012 CUB (R$ 90.940,46)',
      situacao: 'disponível',
    },
    {
      cota: '2401',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.320.741,20',
      aporte: 'R$ 1.200.000,00',
      parcela: '7,18914 CUB (R$ 22.803,67)',
      reforco: '28,75657 CUB (R$ 91.214,68)',
      situacao: 'disponível',
    },
    {
      cota: '2402',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.320.741,20',
      aporte: 'R$ 1.200.000,00',
      parcela: '7,18914 CUB (R$ 22.803,67)',
      reforco: '28,75657 CUB (R$ 91.214,68)',
      situacao: 'disponível',
    },
    {
      cota: '2501',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.357.116,69',
      aporte: 'R$ 1.230.000,00',
      parcela: '7,21075 CUB (R$ 22.872,22)',
      reforco: '28,84302 CUB (R$ 91.488,89)',
      situacao: 'disponível',
    },
    {
      cota: '2502',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.357.116,69',
      aporte: 'R$ 1.230.000,00',
      parcela: '7,21075 CUB (R$ 22.872,22)',
      reforco: '28,84302 CUB (R$ 91.488,89)',
      situacao: 'disponível',
    },
    {
      cota: '2601',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.393.492,18',
      aporte: 'R$ 1.260.000,00',
      parcela: '7,23237 CUB (R$ 22.940,78)',
      reforco: '28,92946 CUB (R$ 91.763,10)',
      situacao: 'disponível',
    },
    {
      cota: '2602',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.393.492,18',
      aporte: 'R$ 1.260.000,00',
      parcela: '7,23237 CUB (R$ 22.940,78)',
      reforco: '28,92946 CUB (R$ 91.763,10)',
      situacao: 'disponível',
    },
    {
      cota: '2701',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.429.867,68',
      aporte: 'R$ 1.290.000,00',
      parcela: '7,25398 CUB (R$ 23.009,33)',
      reforco: '29,01591 CUB (R$ 92.037,32)',
      situacao: 'disponível',
    },
    {
      cota: '2702',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.429.867,68',
      aporte: 'R$ 1.290.000,00',
      parcela: '7,25398 CUB (R$ 23.009,33)',
      reforco: '29,01591 CUB (R$ 92.037,32)',
      situacao: 'disponível',
    },
    {
      cota: '2801',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.466.243,17',
      aporte: 'R$ 1.320.000,00',
      parcela: '7,27559 CUB (R$ 23.077,88)',
      reforco: '29,10236 CUB (R$ 92.311,53)',
      situacao: 'disponível',
    },
    {
      cota: '2802',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.466.243,17',
      aporte: 'R$ 1.320.000,00',
      parcela: '7,27559 CUB (R$ 23.077,88)',
      reforco: '29,10236 CUB (R$ 92.311,53)',
      situacao: 'disponível',
    },
    {
      cota: '2901',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.502.618,66',
      aporte: 'R$ 1.350.000,00',
      parcela: '7,29720 CUB (R$ 23.146,44)',
      reforco: '29,18881 CUB (R$ 92.585,75)',
      situacao: 'disponível',
    },
    {
      cota: '2902',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.502.618,66',
      aporte: 'R$ 1.350.000,00',
      parcela: '7,29720 CUB (R$ 23.146,44)',
      reforco: '29,18881 CUB (R$ 92.585,75)',
      situacao: 'disponível',
    },
    {
      cota: '3001',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.538.994,15',
      aporte: 'R$ 1.380.000,00',
      parcela: '7,31882 CUB (R$ 23.214,99)',
      reforco: '29,27526 CUB (R$ 92.859,96)',
      situacao: 'reservada',
    },
    {
      cota: '3002',
      area: '180,00 m²',
      tip: '3 suítes',
      vagas: '1 dupla',
      custo: 'R$ 3.538.994,15',
      aporte: 'R$ 1.380.000,00',
      parcela: '7,31882 CUB (R$ 23.214,99)',
      reforco: '29,27526 CUB (R$ 92.859,96)',
      situacao: 'reservada',
    },
    {
      cota: '3101',
      area: '278,50 m²',
      tip: '4 suítes',
      vagas: '2 duplas',
      custo: 'R$ 5.531.891,37',
      aporte: 'R$ 2.200.000,00',
      parcela: '11,29484 CUB (R$ 35.826,79)',
      reforco: '45,17937 CUB (R$ 143.307,16)',
      situacao: 'reservada',
    },
    {
      cota: '3102',
      area: '278,50 m²',
      tip: '4 suítes',
      vagas: '2 duplas',
      custo: 'R$ 5.531.891,37',
      aporte: 'R$ 2.200.000,00',
      parcela: '11,29484 CUB (R$ 35.826,79)',
      reforco: '45,17937 CUB (R$ 143.307,16)',
      situacao: 'disponível',
    },
  ]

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
      out.passos.push('LM347 atualizado')
    } else {
      var colP = $app.findCollectionByNameOrId('properties')
      p = new Record(colP)
      p.set('code', 'LM347')
      out.passos.push('LM347 criado')
    }
    p.set('title', 'SKY - Agronomica: 44 aptos em 22 andares, 3 e 4 suites, vista Baia Norte')
    p.set('url', URL_SKY)
    p.set('city', 'Florianópolis')
    p.set('neighborhood', 'Agronômica')
    p.set('property_type', 'Lançamento')
    p.set('transaction_type', 'Venda')
    p.set('price', 3138863.74)
    p.set('price_formatted', 'Custo total a partir de R$ 3.138.863,74')
    p.set('bedrooms', 4)
    p.set('suites', 4)
    p.set('parking_spaces', 2)
    p.set('area_privativa', 180)
    p.set('area_total', 278.5)
    p.set('description', DESCRICAO)
    p.set('features', JSON.stringify(FEATURES))
    p.set('is_active', true)
    p.set(
      'raw_material',
      'Tabela de Custo/Reserva SKY 19/11/2026; SPE CNPJ 67.314.441/0001-39; 44 aptos + 1 loja; CUB out/2026 R$ 3.171,96; fonte=' +
        URL_SKY,
    )
    $app.saveNoValidate(p)
    out.passos.push(
      'LM347 gravado: ' +
        DESCRICAO.length +
        ' chars, ' +
        FEATURES.length +
        ' itens, ' +
        UNIDADES.length +
        ' unidades',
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
      'Dois por andar, 44 apartamentos - todos com vista para a Baía Norte. Na Agronômica, a 350 m da Beira-Mar Norte.',
    )
    l.set('description', DESCRICAO)
    l.set(
      'location',
      'Agronômica, Florianópolis - SC. Rua Joaquim Costa 51. 350 m da Beira-Mar Norte.',
    )
    l.set('units', UNIDADES)
    l.set(
      'payment_terms',
      'Aporte inicial em ate 8x + 57 parcelas mensais em CUB/SC + 9 reforcos semestrais em CUB/SC. CUB/SC out/2026 = R$ 3.171,96, reajuste mensal pelo CUB. Venda a custo. Participacao societaria (SPE), nao promessa de compra e venda.',
    )
    l.set('website_url', URL_SKY)
    $app.saveNoValidate(l)
    out.passos.push('lancamento atualizado com tabela')
  } catch (ex2) {
    out.ok = false
    out.erro_lancamento = String(ex2).substring(0, 240)
  }

  try {
    var c = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (c.length) {
      var dsc = String(c[0].getString('description') || '')
      out.confirmado = {
        code: c[0].getString('code'),
        preco: c[0].getString('price_formatted'),
        descricao_chars: dsc.length,
        tem_tabela: dsc.indexOf('TABELA UNIDADE POR UNIDADE') !== -1,
        tem_spe: dsc.indexOf('SPE') !== -1,
      }
    }
  } catch (_) {}

  return e.json(200, out)
})
