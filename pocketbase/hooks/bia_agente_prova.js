// ===========================================================================
// PROVA: a Bia pode conversar com um AGENTE HOSPEDADO da plataforma
//
// GET /backend/v1/bia/agente/prova?k=brf-analista-2026&pergunta=...
//
// POR QUE (06/12/2026): hoje a Bia atendente NÃO é um agente — é uma chamada
// `$ai.chat({model:'fast'})` dentro de um hook de 254 KB, com 27 mil caracteres
// de persona e 23 mil de constituição empilhados por append a cada mudança.
// A plataforma DELA (Skip Cloud) tem agentes hospedados com:
//   - system prompt único e versionado (migration), não texto acumulado
//   - ferramentas que leem/gravam coleções do banco (preço, estoque, ficha)
//   - memória com RAG para documentos grandes (memoriais, tabelas, PDFs)
// O guia da plataforma é explícito: "nunca monte um runtime paralelo com
// $ai.chat". Ou seja: o motor atual faz justamente o que o guia desaconselha.
//
// Esta rota só PROVA que a ponte funciona: chama o agente hospedado por slug e
// devolve a resposta. Não muda nada no atendimento.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/agente/prova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'bia-mae-launches').trim()
    var pergunta = String(q.get('pergunta') || 'Quem é você e o que sabe fazer?').trim()

    var resposta = ''
    var erro = ''
    var conversaId = ''
    try {
      var r = $ai.agent(slug).chat({
        user_id: String(q.get('user') || 'diagnostico-brf'),
        message: pergunta,
      })
      if (r && r.content) resposta = String(r.content)
      if (r && r.conversation_id) conversaId = String(r.conversation_id)
    } catch (iaErr) {
      erro = String(iaErr).substring(0, 400)
    }

    return e.json(200, {
      ok: !!resposta,
      agente: slug,
      pergunta: pergunta,
      conversa_id: conversaId,
      resposta: resposta.substring(0, 1200),
      erro: erro,
      conclusao: resposta
        ? 'A Bia pode usar agente hospedado. A arquitetura de agente é possível neste projeto.'
        : 'A chamada ao agente falhou — ver o campo erro.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
