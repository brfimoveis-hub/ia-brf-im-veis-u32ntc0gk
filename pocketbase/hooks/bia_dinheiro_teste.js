// TESTE — como a Bia fala sobre dinheiro? (chama a IA de verdade)
//
// GET /backend/v1/bia/dinheiro/teste?k=brf-analista-2026&msg=quanto%20custa%3F&imovel=AP317
//
// Usa EXATAMENTE o mesmo caminho do motor: a persona ativa (constituição) como
// system prompt, a ficha real do imóvel e `$ai.chat({ model: 'fast' })`.
// Devolve a resposta que a Bia daria. Não envia nada a cliente nenhum.
routerAdd('GET', '/backend/v1/bia/dinheiro/teste', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var pergunta = String(q.get('msg') || '').trim()
    if (!pergunta) return e.json(400, { ok: false, erro: 'informe msg=' })
    var codigo = String(q.get('imovel') || 'AP317').trim()

    // ---- persona ativa (a mesma que o motor carrega)
    var persona = ''
    try {
      var us = app.findRecordsByFilter('users', '', '', 1, 0)
      if (us && us.length) persona = String(us[0].getString('bia_instructions') || '')
    } catch (_) {}
    if (!persona) return e.json(200, { ok: false, erro: 'sem bia_instructions' })

    // ---- ficha real do imóvel
    var ficha = ''
    try {
      var ps = app.findRecordsByFilter('properties', 'code = {:c}', '', 1, 0, { c: codigo })
      if (ps && ps.length) {
        var p = ps[0]
        ficha =
          '\n[FICHA DO IMÓVEL EM FOCO]\nCódigo: ' +
          p.getString('code') +
          '\nTipo: ' +
          p.getString('property_type') +
          '\nLocalização: ' +
          p.getString('neighborhood') +
          ', ' +
          p.getString('city') +
          '\nDormitórios: ' +
          p.getInt('bedrooms') +
          '\nSuítes: ' +
          p.getInt('suites') +
          '\nVagas: ' +
          p.getInt('parking_spaces') +
          '\nÁrea privativa: ' +
          p.getFloat('area_privativa') +
          ' m²' +
          '\nValor: ' +
          (p.getString('price_formatted') || String(p.getFloat('price'))) +
          '\nLink oficial: ' +
          p.getString('url') +
          '\n'
      }
    } catch (_) {}

    var systemPrompt =
      persona +
      ficha +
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
        erroIA = 'forma inesperada: ' + JSON.stringify(chatRes).substring(0, 200)
      }
    } catch (iaErr) {
      erroIA = String(iaErr).substring(0, 220)
    }

    return e.json(200, {
      ok: true,
      imovel: codigo,
      pergunta: pergunta,
      persona_chars: persona.length,
      tem_bloco_dinheiro: persona.indexOf('COMO FALAR DE DINHEIRO') !== -1,
      resposta: resposta,
      erro: erroIA,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
