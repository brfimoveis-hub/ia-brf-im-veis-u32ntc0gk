// ===========================================================================
// TESTE PELO CAMINHO REAL — monta o mesmo contexto do motor na trilha lançamento
//
// GET /backend/v1/bia/teste/lancamento?k=brf-analista-2026&slug=sky-agronomica&msg=...
//
// Por que existe: o /bia/dinheiro/teste monta o prompt só com a ficha do IMÓVEL
// (properties) e por isso dava falso positivo — a conversa de lançamento usa o
// DOSSIÊ da ficha (launches), com descrição e argumentos.
//
// A tabela de unidades vive em `sales_arguments` (campo de TEXTO), porque no pod
// `get('units')` devolve bytes e estoura a leitura. O motor já injeta
// sales_arguments como "Argumentos Comerciais"; este teste faz o mesmo.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/teste/lancamento', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var pergunta = String(q.get('msg') || '').trim()
    if (!pergunta) return e.json(400, { ok: false, erro: 'informe msg=' })
    var slug = String(q.get('slug') || 'sky-agronomica').trim()

    var persona = ''
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) persona = String(us[0].getString('bia_instructions') || '')
    } catch (_) {}

    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]

    var descricao = String(L.getString('description') || '')
    var argumentos = String(L.getString('sales_arguments') || '')
    var temTabela = argumentos.indexOf('=== TABELA REAL DE UNIDADES') !== -1

    var dossie =
      '\n[ROTEAMENTO: TRILHA LANÇAMENTO ESPECÍFICO — DOSSIÊ PUBLICADO "' +
      (L.getString('name') || '') +
      '"] (MÁXIMA PRIORIDADE):\n' +
      'Você está atendendo um lead com interesse específico no lançamento: ' +
      (L.getString('enterprise_name') || '') +
      ' (' +
      (L.getString('location') || '') +
      ').\n' +
      'DOSSIÊ OFICIAL DO LANÇAMENTO:\n' +
      'Headline: ' +
      (L.getString('headline') || '') +
      '\n' +
      'Descrição: ' +
      descricao +
      '\n' +
      (argumentos ? 'Argumentos Comerciais: ' + argumentos + '\n' : '') +
      'DIRETRIZ DE FOCO NO LANÇAMENTO:\n' +
      '- Conduza o atendimento com base no dossiê acima.\n' +
      '- Use os números da tabela. Não invente tipologia, área, valor nem situação.\n'

    var systemPrompt =
      persona +
      dossie +
      '\n[INSTRUÇÃO DESTE TESTE] Responda a mensagem do cliente exatamente como você responderia no WhatsApp. Devolva só a mensagem, sem explicação.'

    var resposta = ''
    var erroIA = ''
    try {
      var chatRes = $ai.chat({
        model: 'fast',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: pergunta },
        ],
      })
      if (chatRes && chatRes.choices && chatRes.choices[0] && chatRes.choices[0].message) {
        resposta = String(chatRes.choices[0].message.content || '').trim()
      } else {
        erroIA = 'forma inesperada'
      }
    } catch (iaErr) {
      erroIA = String(iaErr).substring(0, 220)
    }

    return e.json(200, {
      ok: true,
      slug: slug,
      pergunta: pergunta,
      persona_chars: persona.length,
      tem_tabela_na_ficha: temTabela,
      chars_argumentos: argumentos.length,
      resposta: resposta,
      erro: erroIA,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
