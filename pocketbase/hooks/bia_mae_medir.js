// MEDIÇÃO: quanto custa (tempo) a Bia Mãe revisar UMA resposta
//
// GET /backend/v1/bia/mae/medir?k=brf-analista-2026&texto=...
//
// POR QUE (08/12/2026): o Mauro pediu "a Bia Mãe analisa e corrige toda resposta
// e a Bia só envia depois do pente fino". Antes de ligar isso no caminho real, é
// preciso saber o preço em SEGUNDOS: a revisão entra entre o cliente e a resposta.
// Se somar 8 segundos por mensagem, a Bia fica lenta e o cliente sente.
//
// Esta rota APENAS mede. Não altera nada, não envia nada ao cliente:
//   1. chama o agente `bia-mae-launches` pelo mesmo caminho do hook oficial
//   2. devolve o tempo em ms, o veredito e o texto revisado
// Serve para decidir com número, não com opinião.
routerAdd('GET', '/backend/v1/bia/mae/medir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var texto = String(q.get('texto') || '').trim()
    if (!texto) {
      texto =
        'Sim, é possível adquirir duas unidades do SKY e uni-las. Somando as áreas, duas de 180 m² dão 360 m². Quer que eu detalhe as condições?'
    }

    var pergunta = String(q.get('pergunta') || 'posso unificar dois apartamentos?')

    var instrucao =
      'Você é a Bia Mãe, revisora interna da BRF Imóveis. Analise a resposta que a Bia atendente ' +
      'vai mandar para o cliente e decida se ela PODE SER ENVIADA.\n\n' +
      'REPROVE se a resposta: inventar dado que não existe no cadastro; prometer prazo ou preço ' +
      'sem base; mandar link cedo demais; ignorar o que o cliente acabou de perguntar; repetir ' +
      'pergunta que o cliente já respondeu; trocar de imóvel; falar de forma robótica ou longa demais.\n\n' +
      'Responda SOMENTE com JSON: {"veredito":"APROVADO" ou "REPROVADO","motivo":"uma linha",' +
      '"texto_corrigido":"a resposta pronta para envio (use a original se aprovada)"}\n\n' +
      'CLIENTE PERGUNTOU: ' +
      pergunta +
      '\n\nRESPOSTA DA BIA:\n' +
      texto

    var out = { ok: true, texto_original: texto, veredito: '', motivo: '', texto_corrigido: '' }
    var ms = 0

    // caminho 1: o agente (mesma chamada do bia_mae_agent_router)
    var iniciou = Date.now()
    try {
      var r = $ai.agent('bia-mae-launches').chat({
        messages: [{ role: 'user', content: instrucao }],
      })
      ms = Date.now() - iniciou
      out.via = 'agente bia-mae-launches'
      out.resposta_bruta = String((r && r.content) || '').substring(0, 600)
    } catch (errAg) {
      ms = Date.now() - iniciou
      out.erro_agente = String(errAg).substring(0, 200)

      // caminho 2: chat direto (fallback que o próprio router oficial usa)
      var t2 = Date.now()
      try {
        var c = $ai.chat({ model: 'fast', messages: [{ role: 'user', content: instrucao }] })
        out.ms_chat = Date.now() - t2
        out.via = 'fallback $ai.chat'
        if (c && c.choices && c.choices[0] && c.choices[0].message) {
          out.resposta_bruta = String(c.choices[0].message.content || '').substring(0, 600)
        }
      } catch (errChat) {
        out.erro_chat = String(errChat).substring(0, 200)
      }
    }

    out.ms_agente = ms

    // tenta ler o JSON da resposta
    try {
      var m = String(out.resposta_bruta || '').match(/\{[\s\S]*\}/)
      if (m) {
        var obj = JSON.parse(m[0])
        out.veredito = String(obj.veredito || '')
        out.motivo = String(obj.motivo || '')
        out.texto_corrigido = String(obj.texto_corrigido || '')
      }
    } catch (_) {}

    out.leitura =
      ms > 0
        ? 'A revisao leva ' + (ms / 1000).toFixed(1) + 's por mensagem. A Bia responde ~20/dia.'
        : 'Nao consegui medir.'

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
