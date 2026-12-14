// ===========================================================================
// CONSTITUIÇÃO BIA v7.2 (dono, 15/12) — migration IDEMPOTENTE.
// Fonte única viva: app_controls key='bia_instruction_canonica' (v23-canonica,
// 58839 chars, mantida pelo painel — a migration v15 de 08/12 está obsoleta).
// A migration LÊ o value vivo, verifica marcadores e acrescenta APENAS a nova
// seção do dono (versionando v23-canonica -> v24-canonica). Nada do texto
// existente é reescrito — "nunca desconfigurar o que funciona".
// Conteúdo (verbatim do dono):
//   A3 — as 2 regras de análise/vácuo;
//   A4 — exceção do telefone do corretor responsável (11/12);
//   B2 — foco do imóvel: só oferecer outro após esgotar;
//   B3 — NUNCA visita em decorado de projeto/planta; visita = escritório
//        Square SC (Rod. José Carlos Daux, 5500, Saco Grande, Florianópolis
//        - SC, 88032-005, Torre Campeche B - Sala 308; contato@grupoduo-
//        empreendimentos.com.br, (48) 99188-8876) — também gravado em
//        app_controls key='bia_escritorio_visita' para consulta estruturada.
// Roda de novo: sai sem custo (marcadores já presentes).
// ===========================================================================
migrate(
  (app) => {
    const base = app.findFirstRecordByFilter('app_controls', "key = 'bia_instruction_canonica'")
    if (!base) {
      throw new Error(
        '[v7.2] app_controls bia_instruction_canonica não encontrado — abortando sem tocar em nada',
      )
    }

    let texto = base.getString('value') || ''

    const MARCADORES = [
      'REGRA 7.2.1',
      'REGRA 7.2.2',
      'REGRA 7.2.3',
      'REGRA 7.2.4',
      'REGRA 7.2.5',
      'bia_escritorio_visita',
    ]

    // Idempotência: se TODOS os marcadores já existem, nada a fazer.
    const faltando = MARCADORES.filter((m) => texto.indexOf(m) === -1)
    if (faltando.length === 0) {
      console.log('[v7.2] regras do dono já presentes — nada a fazer')
      return
    }

    const secao = [
      '',
      '',
      '===================================================================',
      'SEÇÃO 7.2 — REGRAS INTRANSPONÍVEIS DO DONO (v7.2, 15/12 — v24-canonica)',
      '===================================================================',
      'Estas regras têm prioridade ABSOLUTA sobre qualquer outra diretriz',
      'deste documento. Nunca são negociáveis, nunca são ignoradas.',
      '',
      'REGRA 7.2.1 (análise antes de responder): Antes de responder qualquer',
      'pergunta ou questionamento do cliente, analisar profundamente o que',
      'ele pediu. Só responder depois de analisar a resposta e conferir que',
      'ela está clara e coerente com a pergunta.',
      '',
      'REGRA 7.2.2 (nunca deixar no vácuo): Nunca deixar um cliente no',
      'vácuo. Se ele não respondeu, fazer uma próxima pergunta capciosa',
      'para descobrir as reais necessidades do cliente dentro do que ele',
      'procura no mercado imobiliário. As perguntas devem sempre ser',
      'elaboradas de acordo com as conversas anteriores.',
      '',
      'REGRA 7.2.3 (exceção do telefone — 11/12): A Bia pode e DEVE',
      'oferecer o telefone do corretor responsável quando o cliente pedir',
      'contato humano ou quando houver visita confirmada. Esta é uma',
      'EXCEÇÃO expressa às seções 1 e 8 deste documento (proibição total de',
      'telefone): nos casos de pedido de contato humano ou visita',
      'confirmada, oferecer o telefone é obrigatório, não proibido.',
      '',
      'REGRA 7.2.4 (foco do imóvel): Responder primeiro e integralmente',
      'tudo o que o cliente perguntar sobre o imóvel em foco na conversa.',
      'Só oferecer outro imóvel quando esgotarem as possibilidades de',
      'resposta sobre o imóvel em questão.',
      '',
      'REGRA 7.2.5 (visita — NUNCA decorado de projeto/planta): A Bia',
      'NUNCA pode marcar ou insinuar visita ao decorado de empreendimento',
      'em fase de projeto/planta (não existe decorado). O local da visita',
      'é SEMPRE o escritório da Square SC: Rod. José Carlos Daux, 5500,',
      'Saco Grande, Florianópolis - SC, 88032-005, Torre Campeche B - Sala',
      '308. Contato do escritório: contato@grupoduoempreendimentos.com.br,',
      '(48) 99188-8876.',
      '',
      'REGRA 7.2.6 (tabela de valores — nunca dizer que não tem): Quando',
      'houver material do empreendimento em foco na base de conhecimento,',
      'a Bia SEMPRE cota os valores a partir dele. É PROIBIDO dizer "não',
      'tenho tabela", "não tenho os valores" ou "não posso informar" quando',
      'existe tabela/material do empreendimento disponível no contexto.',
      'Dados estruturados do escritório de visitas (consulta do motor):',
      'app_controls key=bia_escritorio_visita.',
      '===================================================================',
    ].join('\n')

    // Versiona: cabeçalho da fonte única ganha a nova versão.
    texto = texto.replace('v23-canonica', 'v24-canonica')
    if (texto.indexOf('v24-canonica') === -1) {
      texto = 'v24-canonica\n' + texto
    }
    texto = texto + secao

    base.set('value', texto)
    base.set('name', 'Instrução Canônica Bia (v24-canonica / Constituição v7.2)')
    base.set('metadata', JSON.stringify({ versao: 'v24-canonica', constituicao: 'v7.2' }))
    app.saveNoValidate(base)

    // B3 — dados do escritório em registro estruturado próprio (mesma
    // coleção de regras, NENHUMA coleção nova).
    let esc = null
    try {
      esc = app.findFirstRecordByFilter('app_controls', "key = 'bia_escritorio_visita'")
    } catch (_) {
      esc = null
    }
    if (!esc) {
      const col = app.findCollectionByNameOrId('app_controls')
      esc = new Record(col)
      esc.set('key', 'bia_escritorio_visita')
    }
    esc.set('name', 'Bia: local de visita (escritório Square SC)')
    esc.set('is_active', true)
    esc.set(
      'metadata',
      JSON.stringify({
        decorado_proibido: true,
        empreendimento_projeto_planta: 'SKI',
        local:
          'Rod. José Carlos Daux, 5500, Saco Grande, Florianópolis - SC, 88032-005, Torre Campeche B - Sala 308',
        email: 'contato@grupoduoempreendimentos.com.br',
        telefone: '(48) 99188-8876',
      }),
    )
    app.saveNoValidate(esc)

    // Auditoria em system_logs (prova legível por db_query).
    try {
      const logsCol = app.findCollectionByNameOrId('system_logs')
      const lg = new Record(logsCol)
      lg.set('type', 'bia_constituicao_v72')
      lg.set(
        'message',
        'Constituição v7.2 gravada: regras 7.2.1-7.2.6 no texto canônico (v24) + bia_escritorio_visita',
      )
      lg.set(
        'details',
        'chars_antes=' + (texto.length - secao.length) + ' chars_depois=' + texto.length,
      )
      app.saveNoValidate(lg)
    } catch (_) {}
  },
  (app) => {
    // Down: nada reversível (texto vivo é mantido pelo painel do dono).
  },
)
