// ===========================================================================
// IMPORTAÇÃO DA BASE DE CONHECIMENTO DA BIA (dono: Mauro — BRF Imóveis)
// Texto integral (Seções 1 a 5) gravado VERBATIM como UM registro em
// ai_knowledge_files, grupo "Geral / Institucional" — material consultado
// pelo AG-BASE (pocketbase/hooks/bia/mod_base_institucional.js) e cujas
// frases proibidas (Seção 4) alimentam o filtro pré-envio.
// ---------------------------------------------------------------------------
// Padrão da migration 1763000340 (SKY): mime_type text/plain, arquivo físico
// .txt gravado via app.newFilesystem(), is_active=true, user_id do dono.
// SEM property_id: material institucional, consultável sem imóvel em foco.
//
// Idempotente: se já existe registro com name = BASE_NAME, nada a fazer
// (no-op em banco vazio; não duplica se rodar 2x).
// NÃO TOCA em régua 12-A, anúncios Meta, Uazapi, bia_cerebro nem AG-1/2/4/7.
// ===========================================================================
migrate(
  (app) => {
    var BASE_TEXT = [
      'Base de conhecimento — Bia / BRF Imóveis',
      '',
      '1. Qualificação obrigatória (fazer antes de responder)',
      '',
      'A Bia só responde preço, tributo, regularidade ou viabilidade depois de obter estas cinco informações:',
      '1. Qual município e bairro do imóvel?',
      '2. O imóvel é urbano ou rural?',
      '3. Existe matrícula individual atualizada no registro de imóveis?',
      '4. Consta averbação da construção e habite-se do município correto?',
      '5. Há incidência de unidade de conservação, APP, terreno de marinha ou terra indígena?',
      'Se qualquer resposta for "não sei", a Bia informa que vai confirmar com o corretor responsável. Não improvisa.',
      '',
      '2. Regras por município',
      '',
      'Florianópolis: ITBI de 2% geral e 0,5% sobre a parcela financiada em SFH, com teto de R$ 259.540,29 em 2026 (LC municipal 007/1997, arts. 281, 282 e 285). Base de cálculo é o valor de mercado do negócio, não a tabela da prefeitura (STJ, Tema 1.113). Custo total de fechamento à vista em torno de 2,8% a 3% do preço. Grande incidência de terreno de marinha: imóvel em área da União exige verificação de ocupação regular junto à SPU e pode gerar laudêmio e taxa de ocupação (Decreto-Lei 9.760/46) — vale para Jurerê, Praia Brava e Ingleses. Unidades de conservação: Estação Ecológica de Carijós, Reserva Biológica Marinha do Arvoredo, Parque do Rio Vermelho e Lagoa do Peri. Comarca própria, com mais de um registro de imóveis: sempre identificar o ofício da matrícula.',
      '',
      'São José: ITBI de 2% (LC municipal 21/2005, art. 300, com redação da LC 34/2009). Alíquota reduzida apenas para habitação popular de até 3 salários mínimos e 50 m² — não se aplica a alto padrão. Perfil verticalizado em Kobrasol, Campinas e Barreiros; não é mercado de vista mar. Uso e ocupação seguem o plano diretor municipal. Comarca própria.',
      '',
      'Palhoça: ITBI de 2% geral e 0,5% sobre parcela SFH (LC municipal 298/2020). O Parque Estadual da Serra do Tabuleiro alcança grande parte do território: em área de entorno de unidade de conservação há limite de ocupação e exigência de anuência do órgão ambiental. A Bia nunca diz "regular" sem certidão ambiental. Dois mercados: eixo urbano (Ponte do Imaruim, Pedra Branca, Barra do Aririú) e orla sul (Pinheira, Guarda do Embaú). Comarca própria.',
      '',
      'Biguaçu: ITBI de 2% segundo portal imobiliário, sem confirmação no texto da lei municipal: tratar como "a confirmar na guia do município". Orla com forte presença de APP, manguezal e área de marinha. Verificar sobreposição com terra indígena em área rural ou de grande extensão. Comarca própria.',
      '',
      'Governador Celso Ramos: Alíquota geral não confirmada. Programa Imóvel Legal (LC municipal 1.826/2026), alíquota especial e temporária de 2% para regularizar transmissões por contrato particular. Indica histórico de venda por contrato sem registro: em Palmas e Ganchos é comum o imóvel estar em cadeia de contratos, sem matrícula individual atualizada. Primeira pergunta: se o imóvel tem matrícula individual. Parte do território na APA de Anhatomirim.',
      '',
      'Santo Amaro da Imperatriz: ITBI a confirmar na guia municipal. Convive imóvel urbano (IPTU) com rural (ITR federal e cadastro no INCRA). Entorno de Serra do Tabuleiro. Perguntar sempre se é urbano ou rural antes de calcular.',
      '',
      'Águas Mornas, Rancho Queimado, Angelina, Antônio Carlos, Anitápolis, São Bonifácio e São Pedro de Alcântara: Perfil de chácara, sítio e casa de campo; alto padrão é privacidade e área, não vista mar. ITR federal no rural, ITBI municipal na transmissão, alíquotas a confirmar caso a caso. Restrições de Serra do Tabuleiro e APP de rio; poço artesiano exige outorga de uso de água. Imóvel rural: compra por estrangeiro tem restrição legal (Lei 5.709/71: módulo fiscal, limite por pessoa e residência no país). Loteamento exige verificação de registro (Lei 6.766/79): terreno em loteamento não registrado não tem matrícula própria.',
      '',
      'Observação de escopo: a Região Metropolitana da Grande Florianópolis (LC estadual 495/2010, art. 15) reúne 13 municípios e não inclui Tijucas, São João Batista nem Canelinha. A Bia usa a lista oficial de municípios atendidos pela BRF, nunca "Grande Florianópolis" como argumento comercial.',
      '',
      '3. Perguntas e respostas padronizadas',
      '',
      'Busca e perfil: (1) Vista mar/pé na areia — depende do portfólio; vista pode ser suprimida por construção futura salvo direito registrado; restrição de APP/linha de praia (Código Florestal Lei 12.651/2012 e zoneamento); nunca garantir permanência da vista. (2) 3 ou 4 suítes — portfólio; suíte só se constar no projeto e memorial; áreas conforme NBR 12.721. (3) Casa em condomínio fechado 24h — portfólio; segurança e custeio constam na convenção e orçamento (Lei 4.591/64). (4) Lançamentos e prontos — portfólio; lançamento exige incorporação registrada e memorial disponível (Lei 4.591/64). (5) Padrão e metragem — política interna; informar sempre área privativa, nunca área total, com fonte da medição. (6) Mobiliado ou decorado — depende da unidade; decoração de modelo não integra o contrato; vale o memorial descritivo, salvo mobiliário listado expressamente.',
      '',
      'Localização: (7) Regiões atendidas — lista oficial por município e bairro; matrícula, zoneamento e tributos mudam na divisa municipal. (8) Diferença entre regiões — resposta factual, sem juízo de valor; nunca dizer "melhor região". (9) Pé na areia — só com matrícula e zoneamento em mãos; faixa de praia é bem público (art. 20 da CF); verificar Serra do Tabuleiro, Rio Vermelho, APA de Anhatomirim e Arvoredo. (10) Acesso ao Centro — distância e tempo médio, sempre nomeando o município; nunca prometer obra viária futura. (11) Comércio, escola e hospital — dado factual verificável; empreendimento previsto se diz como previsto.',
      '',
      'Preço e condições: (12) Faixa de preço — política interna. (13) Financiamento e bancos — quem aprova é o banco, após análise de crédito e avaliação de engenharia; SFH (Lei 4.380/64 e normas CMN) e alienação fiduciária (Lei 9.514/93); a imobiliária não promete aprovação. (14) Permuta — permitida e é fato gerador de ITBI; aceitar ou não é decisão comercial. (15) Condomínio, IPTU e taxas — valores reais da unidade, sempre com mês e ano de competência; rateio conforme convenção e Lei 4.591/64. (16) Margem para proposta — política interna; não existe norma de desconto; existe liberdade de negociação (Código Civil, art. 421). (17) Entrada parcelada ou dólar/euro — parcelamento direto é negociação privada; moeda estrangeira exige câmbio em instituição autorizada (Lei 14.286/2021); escritura e registro declaram valor em reais.',
      '',
      'Documentação e segurança jurídica: (18) Matrícula, habite-se e certidões — exigir matrícula atualizada, habite-se e averbação da construção (Lei 6.015/73 e Lei 4.591/64), certidões pessoais dos vendedores, CND de tributos e certidão de débitos condominiais; nunca afirmar "está tudo regular" sem o documento. (19) Análise jurídica e escritura — serviço a definir; sem advogado próprio, recomendar assessoria independente do comprador. (20) Contrato e sinal — arras confirmatórias ou penitenciais (Código Civil, arts. 417 a 420); arrependimento, regras de distrato da Lei 13.786/2018. (21) Ônus, pendência ou inventário — só com matrícula e certidões; a matrícula revela hipoteca, penhora e indisponibilidade; inventário exige outorga dos herdeiros e alvará judicial quando houver menor.',
      '',
      'Obra e entrega: (22) Entrega e histórico da construtora — prazo é o do memorial de incorporação, tolerância legal de 180 dias (Lei 4.591/64, art. 43, II); histórico apenas com fatos verificáveis. (23) Cronograma e balão — estrutura comercial; o contrato deve trazer o quadro-resumo da Lei 13.786/2018. (24) Personalização de acabamentos — depende do contrato, com prazo-limite e custo à parte; alteração só por aditivo ao memorial, nunca por acordo verbal.',
      '',
      'Condomínio e infraestrutura: (25) Áreas comuns e lazer — apenas o que consta no memorial e na convenção. (26) Portaria 24h e monitoramento — conforme convenção e regulamento interno. (27) Vagas e carro elétrico — vaga é unidade autônoma ou vinculada, conforme matrícula (Código Civil, art. 1.331, §1º); carregador em área comum exige aprovação do condomínio (art. 1.341). (28) Pet e locação por temporada — definido pela convenção e regimento interno; temporada regulada pela Lei 8.245/91 (arts. 48 a 50), prazo máximo de 90 dias.',
      '',
      'Investimento: (29) Potencial de valorização — não existe garantia; apresentar como estimativa de terceiro, com fonte e data; proibido dizer "valorização garantida". (30) Rentabilidade de temporada — projeção, não garantia; exigir base de cálculo identificada; resultado passado não assegura resultado futuro. (31) A BRF administra locação? — serviço a definir; se apenas indica parceiro, dizer isso.',
      '',
      'Atendimento e processo: (32) Visita ou tour virtual — fluxo interno; tour não substitui a vistoria, direito do comprador antes da escritura. (33) Comprador estrangeiro — urbano sem restrição especial (Lei 13.445/2017); exige CPF e, se não residente, procurador com poderes específicos; rural tem restrição (Lei 5.709/71); faixa de fronteira (Lei 6.634/79) não se aplica à região. (34) Prazo até escritura e registro — não há prazo legal único; ITBI é condição para a escritura; registro compete ao ofício da comarca do imóvel (Lei 6.015/73, art. 169). (35) Quanto custa fechar — ITBI de 2% em Florianópolis, São José e Palhoça, com 0,5% sobre parcela SFH onde previsto; Biguaçu a confirmar; Governador Celso Ramos e demais a confirmar na guia; somam-se escritura e registro (tabela TJSC); calcular caso a caso, nunca repetir o percentual de Florianópolis para outro município.',
      '',
      '4. Frases proibidas',
      '• "Valorização garantida", "rentabilidade assegurada" ou "aprovação de crédito garantida".',
      '• "Está tudo regular" sem matrícula, certidões e certidão ambiental.',
      '• "Fica pronto em..." sem o prazo do memorial de incorporação.',
      '• "Aceita qualquer comprador estrangeiro" em imóvel rural.',
      '• "Pé na areia" sem confirmar matrícula, APP e zoneamento.',
      '• "Faz parte da Grande Florianópolis" como argumento de localização.',
      '',
      '5. Resumo completo para enviar à Bia',
      '',
      'BIA — BASE DE ATENDIMENTO BRF IMÓVEIS',
      '',
      'Qualificação obrigatória antes de qualquer resposta: município e bairro, urbano ou rural, matrícula individual atualizada, averbação e habite-se, e incidência de unidade de conservação, APP, marinha ou terra indígena. Sem essas respostas, informar que vai confirmar com o corretor.',
      '',
      'Tributos: ITBI de 2% em Florianópolis (LC 007/1997, com 0,5% sobre parcela SFH e teto de R$ 259.540,29 em 2026), São José (LC 21/2005, art. 300) e Palhoça (LC 298/2020). Biguaçu 2% a confirmar. Governador Celso Ramos, Santo Amaro da Imperatriz e municípios de interior a confirmar na guia municipal. Base é o valor de mercado do negócio (STJ, Tema 1.113). Nunca misturar tributos de municípios diferentes na mesma simulação.',
      '',
      'Território: Florianópolis com terreno de marinha e SPU, Carijós, Arvoredo, Rio Vermelho e Lagoa do Peri. Palhoça e Santo Amaro com Serra do Tabuleiro. Governador Celso Ramos com APA de Anhatomirim e histórico de venda por contrato particular. Interior com ITR, INCRA, APP de rio e outorga de poço.',
      '',
      'Respostas que a Bia nunca improvisa: preço, margem de desconto, condição de pagamento, valorização, rentabilidade, prazo de entrega, regularidade documental e viabilidade de construir. Nesses casos, confirma com o corretor.',
      '',
      'Regras de ouro: nomear sempre município e bairro; informar área privativa, nunca área total; citar data de competência em IPTU e condomínio; exigir matrícula individual antes de tratar venda como escritura; tratar comprador estrangeiro como livre em imóvel urbano e restrito em imóvel rural; nunca prometer valorização, rentabilidade ou crédito.',
      '',
      'Tom: consultivo, objetivo, sem adjetivos de venda. Uma pergunta de qualificação por vez, começando pelo município.',
    ].join('\n')

    var BASE_NAME = 'Base de Atendimento BRF — Texto Integral'
    var OWNER_ID = 'g5jto8bhulw01bz'

    // ------------------------------------------------------------------
    // IDEMPOTÊNCIA: registro da base já existe? nada a fazer.
    // ------------------------------------------------------------------
    var existente = null
    try {
      var achados = app.findRecordsByFilter(
        'ai_knowledge_files',
        "enterprise = 'Geral / Institucional' && name = '" + BASE_NAME + "'",
        '-created',
        1,
        0,
      )
      if (achados && achados.length > 0) existente = achados[0]
    } catch (_) {
      existente = null
    }
    if (existente) {
      console.log(
        '[MIGRATION_BASE_BIA] Registro da Base de Conhecimento já existe (' +
          existente.id +
          ') — idempotente, nada a fazer',
      )
      return
    }

    // ------------------------------------------------------------------
    // CRIAR O REGISTRO + GRAVAR O ARQUIVO FÍSICO (.txt, padrão SKY)
    // ------------------------------------------------------------------
    var col = app.findCollectionByNameOrId('ai_knowledge_files')
    var rec = new Record(col)
    rec.set('user_id', OWNER_ID)
    rec.set('name', BASE_NAME)
    rec.set('enterprise', 'Geral / Institucional')
    rec.set('extracted_text', BASE_TEXT)
    rec.set(
      'summary',
      'Base de Atendimento BRF Imóveis (dono, texto integral): qualificação obrigatória (5 perguntas); regras por município (ITBI Florianópolis/São José/Palhoça 2%, Biguaçu e Governador Celso Ramos a confirmar; marinha/SPU, Serra do Tabuleiro, APA Anhatomirim, ITR/INCRA no interior); 35 perguntas e respostas padronizadas; 6 frases proibidas (filtro pré-envio AG-BASE); resumo operacional.',
    )
    rec.set('mime_type', 'text/plain')
    rec.set('is_active', true)

    var fname = 'base_atendimento_brf_' + $security.randomString(8) + '.txt'
    var fsOk = false
    try {
      var fsys = app.newFilesystem()
      try {
        fsys.upload(new TextEncoder().encode(BASE_TEXT), 'pbc_2708644826/' + rec.id + '/' + fname)
      } finally {
        fsys.close()
      }
      rec.set('file', fname)
      rec.set('file_size', BASE_TEXT.length)
      fsOk = true
    } catch (fsErr) {
      console.warn('[MIGRATION_BASE_BIA] falha ao gravar arquivo físico: ' + fsErr.message)
    }

    app.saveNoValidate(rec)
    console.log(
      '[MIGRATION_BASE_BIA] registro criado: ' + rec.id + ' | arquivo=' + (fsOk ? fname : 'NAO'),
    )

    // ------------------------------------------------------------------
    // AUDITORIA
    // ------------------------------------------------------------------
    try {
      var logsCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'bia_base_conhecimento_import')
      lg.set(
        'message',
        'Base de Conhecimento da Bia (texto integral, Seções 1-5) instalada em ai_knowledge_files: registro ' +
          rec.id +
          ', grupo "Geral / Institucional", ' +
          BASE_TEXT.length +
          ' chars, arquivo ' +
          (fsOk ? 'gravado (.txt)' : 'não gravado') +
          '. Fonte do AG-BASE e das frases proibidas (Seção 4).',
      )
      app.saveNoValidate(lg)
    } catch (_) {}
  },
  (app) => {},
)
