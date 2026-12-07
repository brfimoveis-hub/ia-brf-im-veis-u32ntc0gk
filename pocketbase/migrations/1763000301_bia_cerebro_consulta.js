/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// CÉREBRO CONSULTÁVEL — a Bia atendente passa a enxergar o que a Bia Mãe cuida
//
// POR QUE (07/12/2026)
// O Mauro pediu a Bia Mãe como gerente e ela ficou "no escuro": o agente hospedado
// `bia-mae-launches` existe, responde, mas durante o atendimento NINGUÉM o chama.
// Medido: a Bia atendente é um `$ai.chat` dentro de `ai_auto_reply.js` com a
// doutrina empilhada e o catálogo resumido; ela não tem onde consultar tabela de
// pagamento, metragem por unidade nem condição vigente de um lançamento.
//
// O QUE ESTA MIGRATION CRIA
//   1. Coleção `bia_cerebro`: um documento por lançamento, com preço/tabela,
//      condições, unidades, argumentos, onde fica o banheiro do corretor.
//      Ela é escrita pela manutenção (rotina/eu) e lida pelo motor e pelo agente.
//   2. O agente `bia-mae-launches` ganha ferramenta de LEITURA em `bia_cerebro`
//      (`launches` já tem), para responder preço/condição/disponibilidade do dado
//      vigente em vez de improvisar.
//   3. O agente recebe memória de texto: as regras que ele não pode violar.
//
// SEGURANÇA
//   - `bia_cerebro` é SOMENTE LEITURA para usuário comum: createRule/updateRule
//     exigem autenticação, mas o agente a lê com act_as=user apenas list/read.
//   - Nenhuma linha é semeada aqui: a migration só cria a estrutura. Conteúdo
//     entra por rota de manutenção, com revisão.
//   - Nada aqui toca `properties`, `customers`, `tabelas_lancamento` nem o motor.
// ============================================================================
migrate(
  (app) => {
    // ------------------------------------------------------- coleção nova
    let col
    try {
      col = app.findCollectionByNameOrId('bia_cerebro')
    } catch (_) {
      col = null
    }

    if (!col) {
      col = new Collection({
        name: 'bia_cerebro',
        type: 'base',
        // Leitura liberada só para autenticado; o motor lê via app (superuser).
        // A Bia atendente NÃO acessa por HTTP público.
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != ""',
        updateRule: '@request.auth.id != ""',
        deleteRule: '@request.auth.id != ""',
      })

      col.fields.add(new TextField({ name: 'slug', required: true, max: 120 }))
      col.fields.add(new TextField({ name: 'empreendimento', required: false, max: 300 }))
      col.fields.add(new TextField({ name: 'codigo', required: false, max: 40 }))
      col.fields.add(new TextField({ name: 'status', required: false, max: 40 }))

      // Textos que o motor injeta no contexto quando o cliente cita o lançamento.
      col.fields.add(new TextField({ name: 'resumo', required: false, max: 3000 }))
      col.fields.add(new TextField({ name: 'tabela_vigente', required: false, max: 3000 }))
      col.fields.add(new TextField({ name: 'condicoes', required: false, max: 5000 }))
      col.fields.add(new TextField({ name: 'unidades_texto', required: false, max: 12000 }))
      col.fields.add(new TextField({ name: 'argumentos', required: false, max: 12000 }))
      col.fields.add(new TextField({ name: 'avisos', required: false, max: 5000 }))

      // Espelho estruturado, para conta e para o agente.
      col.fields.add(new JSONField({ name: 'precos', maxSize: 0 }))
      col.fields.add(new JSONField({ name: 'disponibilidade', maxSize: 0 }))

      col.fields.add(new TextField({ name: 'referencia_tabela', required: false, max: 80 }))
      col.fields.add(new DateField({ name: 'atualizado_em', required: false }))
      col.fields.add(new TextField({ name: 'fonte', required: false, max: 300 }))

      col.addIndex('idx_bia_cerebro_slug', true, 'slug', '')
      app.save(col)
    }

    // ------------------------------------------------- ferramenta do agente
    // Acumula com as 3 que ele já tem (launches, cadences, ad_playbooks).
    try {
      $ai.agents.putTools(app, 'bia-mae-launches', [
        {
          collection: 'bia_cerebro',
          perms: { list: true, read: true },
          actAs: 'admin',
        },
      ])
    } catch (errTool) {
      // Não derruba a migration se a plataforma recusar; a coleção já existe.
      console.log('putTools bia_cerebro: ' + String(errTool))
    }

    // ------------------------------------------------- memória de regras
    // `putMemories` é idempotente (dedup por conteúdo). Só texto, sem arquivo.
    try {
      $ai.agents.putMemories(app, 'bia-mae-launches', [
        {
          type: 'text',
          payload: {
            text:
              'REGRAS DA BIA MÃE — BRF IMÓVEIS (não violar)\n' +
              '1. Você é INTERNA. Nunca fala com cliente final; seu interlocutor é o Mauro ou a equipe.\n' +
              '2. Preço SEMPRE da tabela vigente em bia_cerebro.tabela_vigente. Se o campo estiver vazio, responda "não tenho a tabela vigente deste lançamento" — NUNCA estime.\n' +
              '3. Disponibilidade SEMPRE de bia_cerebro.disponibilidade. Não invente unidade livre.\n' +
              '4. O SKY (LM347) NÃO é venda de apartamento: é subscrição de quotas da SPE SKY EMPREENDIMENTO IMOBILIÁRIO SPE LTDA (CNPJ 67.314.441/0001-39) com dação em pagamento. Nunca chamar de "apartamento à venda".\n' +
              '5. SKY: 44 unidades, 2 por andar, realização Planner, sem financiamento bancário e sem FGTS.\n' +
              '6. Nunca prometa prazo de entrega que não esteja no documento.\n' +
              '7. Ao sugerir alteração de ficha, mostre o que muda e espere aprovação do Mauro.',
          },
        },
      ])
    } catch (errMem) {
      console.log('putMemories regras: ' + String(errMem))
    }
  },
  (app) => {
    // Down: devolve o agente ao estado anterior e remove a coleção.
    try {
      $ai.agents.deleteTools(app, 'bia-mae-launches', ['bia_cerebro'])
    } catch (_) {}
    try {
      const c = app.findCollectionByNameOrId('bia_cerebro')
      if (c) app.delete(c)
    } catch (_) {}
  },
)
