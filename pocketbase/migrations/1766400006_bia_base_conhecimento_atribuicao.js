/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// BASE DE CONHECIMENTO DA BIA — atribuição por agente (pedido do dono:
// "incluir o material distribuído entre os agentes de acordo com a atribuição")
//
// Distribuição do material (Base_Conhecimento_Bia_BRF_Imoveis, 8 seções):
//   AG-1 (Recepcionista/Classificador + regras) → Seção 2 (8 blocos de
//        municípios + base legal), Seção 5 (ITBI — tabela), Seção 6 (frases
//        proibidas) e Seção 7 (alertas de risco jurídico)
//   AG-2 (Guardião do Imóvel em Foco)          → Seção 3 (imóvel rural,
//        loteamento não registrado, unidade de conservação)
//   AG-4 (Fluxo de Atendimento)                → Seção 1 (qualificação
//        obrigatória — as cinco perguntas) e Seção 8 (resumo operacional)
//   AG-7 (Financiamento)                       → Seção 5 (tabela de ITBI —
//        custos de aquisição) e trechos de financiamento da Seção 4
//   As 35 perguntas e respostas (Seção 4) entram como BASE DE CONSULTA RAG
//   no grupo "Geral / Institucional" de ai_knowledge_files — nunca coladas
//   verbatim em prompt (idem Seções 2/3/5/6/7).
//   AG-3, AG-5 e AG-6 não recebem parte do material (AG-5 cuida da saúde da
//   base como um todo, sem bloco próprio).
//
// O conteúdo NÃO é colado aqui (documento jurídico): entra pelo segredo
// BIA_BASE_KNOWLEDGE e é gravado pelo hook bia_base_ingestao.js
// (GET /backend/v1/bia/base/instalar). Este migration só registra a
// RESPONSABILIDADE de cada agente no campo `fonte` da bia_agentes.
//
// NÃO ALTERA: régua anti-spam, campanhas/anúncios Meta, Uazapi, bia_cerebro,
// prompts vivos dos agentes (só o campo `fonte`, metadado de atribuição).
// Idempotente: atualiza apenas se o texto ainda não menciona a Base.
// ============================================================================
migrate(
  (app) => {
    var partes = {
      'AG-1':
        'Base de Conhecimento Bia (distribuição 12/2026): Seção 2 — regras dos 8 blocos de municípios com base legal; Seção 5 — tabela de ITBI (validação de resposta); Seção 6 — frases proibidas (sanitização); Seção 7 — alertas de risco jurídico. Consulta via AG-BASE (mod_base_institucional.js), grupo Geral/Institucional de ai_knowledge_files.',
      'AG-2':
        'Base de Conhecimento Bia (distribuição 12/2026): Seção 3 — imóvel rural, loteamento não registrado e unidade de conservação (regras de imóvel foco). Consulta via AG-BASE (mod_base_institucional.js), grupo Geral/Institucional de ai_knowledge_files.',
      'AG-4':
        'Base de Conhecimento Bia (distribuição 12/2026): Seção 1 — qualificação obrigatória (as cinco perguntas) e Seção 4 — as 35 perguntas e respostas (base de consulta RAG, nunca verbatim no prompt). Consulta via AG-BASE (mod_base_institucional.js), grupo Geral/Institucional de ai_knowledge_files.',
      'AG-7':
        'Base de Conhecimento Bia (distribuição 12/2026): Seção 5 — tabela de ITBI por município (custos de aquisição fora do financiamento) e trechos de financiamento da Seção 4. Consulta via AG-BASE (mod_base_institucional.js), grupo Geral/Institucional de ai_knowledge_files.',
    }
    var cods = ['AG-1', 'AG-2', 'AG-4', 'AG-7']
    for (var i = 0; i < cods.length; i++) {
      try {
        var recs = app.findRecordsByFilter(
          'bia_agentes',
          "codigo = '" + cods[i] + "'",
          '-created',
          1,
          0,
        )
        if (!recs || recs.length === 0) continue
        var ag = recs[0]
        var fonte = String(ag.getString('fonte') || '')
        if (fonte.indexOf('Base de Conhecimento Bia (distribuição') !== -1) continue // já aplicado
        ag.set('fonte', fonte + (fonte ? '; ' : '') + partes[cods[i]])
        app.saveNoValidate(ag)
        console.log('[AGENTES] atribuição da Base registrada em ' + cods[i])
      } catch (err) {
        console.warn('[AGENTES] falha ao anotar ' + cods[i] + ': ' + String(err))
      }
    }
  },
  (app) => {
    // down: remove apenas a frase de atribuição adicionada (mantém o resto)
    var cods = ['AG-1', 'AG-2', 'AG-4', 'AG-7']
    for (var i = 0; i < cods.length; i++) {
      try {
        var recs = app.findRecordsByFilter(
          'bia_agentes',
          "codigo = '" + cods[i] + "'",
          '-created',
          1,
          0,
        )
        if (!recs || recs.length === 0) continue
        var ag = recs[0]
        var fonte = String(ag.getString('fonte') || '')
        var idx = fonte.indexOf('; Base de Conhecimento Bia (distribuição')
        if (idx === -1) idx = fonte.indexOf('Base de Conhecimento Bia (distribuição')
        if (idx > 0) {
          ag.set('fonte', fonte.substring(0, idx))
          app.saveNoValidate(ag)
        }
      } catch (_) {}
    }
  },
)
