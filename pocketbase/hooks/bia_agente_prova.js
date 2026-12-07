// ===========================================================================
// PROVA: a Bia pode conversar com um AGENTE HOSPEDADO da plataforma
//
// GET /backend/v1/bia/agente/prova?k=brf-analista-2026&slug=bia-mae-launches
//
// POR QUE (06/12/2026): hoje a Bia atendente NÃO é um agente — é uma chamada
// `$ai.chat({model:'fast'})` dentro de um hook de 254 KB, com 27 mil caracteres
// de persona + 23 mil de constituição empilhados por append a cada mudança.
// A plataforma DELA (Skip Cloud) tem agentes hospedados com system prompt
// versionado, ferramentas sobre coleções e memória com RAG. O guia da
// plataforma diz textualmente: "nunca monte um runtime paralelo com $ai.chat".
// O motor atual faz exatamente o que o guia desaconselha.
//
// O agente exige um user_id que exista na autenticação. Esta rota resolve o
// primeiro usuário do projeto e usa o id dele. Não altera o atendimento.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/agente/prova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'bia-mae-launches').trim()
    var pergunta = String(q.get('pergunta') || 'Quem e voce e o que sabe fazer?').trim()

    // qual user_id usar
    var userEscolhido = String(q.get('user') || '').trim()
    var idsTestados = []
    if (!userEscolhido) {
      try {
        var us = $app.findRecordsByFilter('users', "email != ''", '-created', 5, 0)
        for (var i = 0; i < (us ? us.length : 0); i++) {
          idsTestados.push(us[i].id)
        }
        if (idsTestados.length) userEscolhido = idsTestados[0]
      } catch (_) {}
    }

    if (!userEscolhido) {
      return e.json(200, {
        ok: false,
        erro: 'nenhum usuario encontrado para usar como user_id do agente',
        ids_testados: idsTestados,
      })
    }

    var resposta = ''
    var erro = ''
    var conversaId = ''
    var tentativas = []

    var candidatos = [userEscolhido]
    for (var k = 0; k < idsTestados.length; k++) {
      if (idsTestados[k] !== userEscolhido) candidatos.push(idsTestados[k])
    }

    for (var c = 0; c < candidatos.length && !resposta; c++) {
      try {
        var r = $ai.agent(slug).chat({
          user_id: candidatos[c],
          message: pergunta,
        })
        if (r && r.content) {
          resposta = String(r.content)
          conversaId = r.conversation_id ? String(r.conversation_id) : ''
          userEscolhido = candidatos[c]
          tentativas.push({ user: candidatos[c], resultado: 'ok' })
        } else {
          tentativas.push({ user: candidatos[c], resultado: 'sem content' })
        }
      } catch (iaErr) {
        erro = String(iaErr).substring(0, 300)
        tentativas.push({ user: candidatos[c], resultado: erro })
      }
    }

    return e.json(200, {
      ok: !!resposta,
      agente: slug,
      pergunta: pergunta,
      user_usado: userEscolhido,
      tentativas: tentativas,
      conversa_id: conversaId,
      resposta: resposta.substring(0, 1500),
      erro: resposta ? '' : erro,
      conclusao: resposta
        ? 'A Bia PODE usar agente hospedado neste projeto — a ponte funciona.'
        : 'A ponte com o agente ainda nao funcionou; ver tentativas.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
