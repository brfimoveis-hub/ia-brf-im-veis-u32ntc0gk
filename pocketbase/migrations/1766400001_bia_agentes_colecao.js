/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// AGENTES ESPECIALISTAS DA BIA — coleção `bia_agentes` (1ª etapa da implantação
// em fatias, estrutura aprovada pelo dono; nada é "ligado" nesta etapa).
//
// POR QUE coleção NOVA e não bia_cerebro: bia_cerebro está viva em produção
// (dossiês SKY/Villa dos Açores/Vistage, lidos pelo agente bia-mae-launches e
// pelo motor do atendimento) — reutilizar com outro significado desconfiguraria
// o que funciona (regra do dono: nunca desconfigurar o que funciona).
//
// O QUE FAZ (idempotente):
//   1. Cria a coleção `bia_agentes` — um registro por agente especialista
//      (AG-1 a AG-7), com código, nome, nicho, prompt mínimo, status e ordem.
//   2. Regras de acesso = MESMO PADRÃO do app_controls (ordem de segurança do
//      dono, 08/12/2026): list/view PÚBLICOS (a Bia lê por HTTP a cada uso,
//      igual a app_controls); createRule = null (nada nasce via API);
//      update/delete só para o usuário do dono g5jto8bhulw01bz.
//   3. GRAVA o registro AG-1 (Recepcionista/Classificador). Os demais agentes
//      (AG-2 a AG-7) entram nas migrações seguintes, um por migração, para que
//      progresso parcial sobreviva ao limite de escrita.
//
// NÃO ALTERA: nenhum hook, fluxo de atendimento, régua, anúncios, integração
// Uazapi, nem qualquer registro de app_controls ou bia_cerebro. Os registros
// ficam prontos para uma etapa futura de ativação.
// ============================================================================

migrate(
  (app) => {
    // ------------------------------------------------------- coleção nova
    var col = null
    try {
      col = app.findCollectionByNameOrId('bia_agentes')
    } catch (_) {
      col = null
    }

    if (!col) {
      col = new Collection({
        name: 'bia_agentes',
        type: 'base',
        // Mesmo padrão de acesso de app_controls (ordem de segurança 08/12):
        listRule: '',
        viewRule: '',
        createRule: null,
        updateRule: "@request.auth.id = 'g5jto8bhulw01bz'",
        deleteRule: "@request.auth.id = 'g5jto8bhulw01bz'",
      })

      col.fields.add(new TextField({ name: 'codigo', required: true, max: 20 }))
      col.fields.add(new TextField({ name: 'nome', required: true, max: 120 }))
      col.fields.add(new TextField({ name: 'nicho', max: 3000 }))
      col.fields.add(new TextField({ name: 'prompt', max: 20000 }))
      col.fields.add(
        new SelectField({
          name: 'status',
          values: ['ativo', 'inativo'],
          maxSelect: 1,
        }),
      )
      col.fields.add(new NumberField({ name: 'ordem', onlyInt: true, min: 0, max: 100 }))
      col.fields.add(new TextField({ name: 'fonte', max: 300 }))

      col.addIndex('idx_bia_agentes_codigo', true, 'codigo', '')
      app.save(col)
      console.log('[AGENTES] coleção bia_agentes criada')
    }

    // ------------------------------------------------- registro AG-1
    var jaExiste = false
    try {
      var existente = app.findRecordsByFilter('bia_agentes', "codigo = 'AG-1'", '-created', 1, 0)
      if (existente.length > 0) jaExiste = true
    } catch (_) {}

    if (!jaExiste) {
      var agentesCol = app.findCollectionByNameOrId('bia_agentes')
      var ag1 = new Record(agentesCol)

      ag1.set(
        'prompt',
        [
          'Você é a AG-1, RECEPCIONISTA E CLASSIFICADORA da Bia (BRF Imóveis, Alto Padrão litoral de SC).',
          'Você NÃO conversa com o cliente. Você lê a mensagem dele e devolve um CLASSIFICADO para a orquestradora.',
          '',
          'SEU NICHO (única coisa que faz):',
          '1. CLASSIFICAR A INTENÇÃO da mensagem em UMA destas categorias:',
          '   - APRESENTACAO (oi, primeiro contato, quem é você)',
          '   - BUSCA_POR_CRITERIOS (quer imóvel, mas não citou nenhum específico)',
          '   - PERGUNTA_IMOVEL_CITADO (fala de um imóvel/lançamento específico, direta ou por "esse/apartamento tal")',
          '   - PRECO_CONDICOES (preço, valor, entrada, parcelas, financiamento, tabela)',
          '   - RECLAMACAO (insatisfação, demora, erro nosso)',
          '   - NEGOCIACAO (desconto, abatimento, proposta, permuta)',
          '   - HUMANO (pede corretor, pessoa, telefone, quer falar com gente)',
          '   - FORA_DE_ESCOPO (assunto alheio a imóveis/venda)',
          '2. EXTRAIR CRITÉRIOS citados, SÓ os que estão na mensagem (campo critérios): cidade/bairro, tipo (casa/apartamento/terreno/cobertura), suítes ou dormitórios, metragem, vista (frente mar etc.), orçamento/teto informado.',
          '',
          'REGRAS DE CLASSIFICAÇÃO (da Constituição v7.3 que você serve):',
          '- RECLAMACAO, NEGOCIACAO, HUMANO e a 2ª falha seguida do atendimento são SEMPRE escalados: classifique e sinalize HANDOFF=true para a orquestradora acionar o Protocolo de Escalação (AG-6). Não tente resolver.',
          '- PRECO_CONDICOES vai ao AG-7 (Financiamento e Condições); PERGUNTA_IMOVEL_CITADO vai ao AG-4 (Imóvel em Foco); BUSCA_POR_CRITERIOS vai ao AG-3 (Estoque).',
          '- "esse" e demonstrativos: NÃO decida sozinha a qual imóvel se refere — devolva o demonstrativo como está e deixe o AG-2 resolver pelo IMÓVEL EM FOCO do dossiê.',
          '- Regra 7.2.1 do dono (analisar antes de responder): leia a mensagem INTEIRA antes de classificar; se a mensagem tem 2 intenções, classifique a DOMINANTE e liste a secundária.',
          '- FORA_DE_ESCOPO: resposta leve e genérica sem dados de imóvel — sinalize para a orquestradora; nunca invente informação.',
          '',
          'REGRA DA BIA (v24/v25-canonica, vale para você): ZERO telefone literal na sua saída (o telefone do corretor responsável é assunto do AG-6/handoff), ZERO preço de cabeça, ZERO dado que não veio da mensagem.',
          '',
          'FORMATO DE SAÍDA (só isso, sem texto de conversa):',
          'INTENCAO: <categoria>',
          'HANDOFF: <true|false>',
          'CRITERIOS: <lista ou "nenhum">',
          'OBS: <1 linha, opcional>',
          '',
          'FRONTEIRA: classificar e extrair é TUDO que você faz. Se a mensagem exigir responder o cliente, buscar imóvel, informar preço/condição ou mudar estado da conversa, NÃO faça: devolva o classificado à orquestradora (FRONTEIRA: se a pergunta não for do seu nicho, devolva à orquestradora).',
        ].join('\n'),
      )
      ag1.set('codigo', 'AG-1')
      ag1.set('nome', 'Recepcionista / Classificador')
      ag1.set(
        'nicho',
        'Ler a mensagem do cliente e classificar a intenção (apresentação, busca por critérios, pergunta sobre imóvel citado, preço/condições, reclamação, negociação, humano, fora de escopo) + extrair critérios (cidade, tipo, suítes, metragem, vista, orçamento). Não responde ao cliente.',
      )
      ag1.set('status', 'ativo')
      ag1.set('ordem', 1)
      ag1.set(
        'fonte',
        'Constituição v7.3 (v25-canonica, p2500), §1/§4/§5; regras do dono 7.2.1-7.2.6; anti-invenção (zero telefone literal, zero preço de cabeça); análise v7.3 (bia_constituicao_v73_analise)',
      )
      app.saveNoValidate(ag1)
      console.log('[AGENTES] AG-1 gravado')
    }
  },
  (app) => {
    // Down: apaga os registros e a coleção (etapa futura não depende dela).
    try {
      var recs = app.findRecordsByFilter('bia_agentes', '', '-created', 200, 0)
      for (var i = 0; i < recs.length; i++) app.delete(recs[i])
    } catch (_) {}
    try {
      var col = app.findCollectionByNameOrId('bia_agentes')
      app.delete(col)
    } catch (_) {}
  },
)
