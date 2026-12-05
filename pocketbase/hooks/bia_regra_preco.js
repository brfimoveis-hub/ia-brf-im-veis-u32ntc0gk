// ===========================================================================
// REGRA DO PRECO — sempre a tabela vigente, com a data dela
//
// GET /backend/v1/bia/regra/preco?k=brf-analista-2026&confirmar=SIM
// GET /backend/v1/bia/regra/preco?k=brf-analista-2026            (previa)
//
// PEDIDO DO MAURO (05/12/2026): "dá o comando de buscar o preço sempre na
// tabela atualizada". Ele vai mandar as tabelas novas conforme as construtoras
// entregarem; a Bia tem de falar SEMPRE o preço da tabela mais recente que
// existir, e dizer de quando ela é.
//
// A regra entra nos DOIS campos que o motor lê (bia_instructions e
// bia_learnings.rule_text), com marcador próprio. Idempotente.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/regra/preco', (e) => {
  var MARCA = 'PRECO — SEMPRE A TABELA VIGENTE'
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var BLOCO =
      '\n\n## ' +
      MARCA +
      '\n' +
      'O preco que voce fala ao cliente vem SEMPRE da tabela mais recente do ' +
      'empreendimento, nunca de uma conversa anterior nem de um PDF velho que o ' +
      'cliente citou.\n' +
      'COMO PROCEDER, em ordem:\n' +
      '1. Se a tabela do empreendimento estiver no seu contexto (Tabela de Unidades ' +
      'ou Tabela Real de Unidades), USE ESSA. Ela e a oficial.\n' +
      '2. Se houver mais de uma tabela com datas diferentes, use a de data MAIS ' +
      'RECENTE e diga de quando ela e: "tabela de [mes/ano]".\n' +
      '3. Se NAO houver tabela no contexto, ou se o cliente pedir algo que a tabela ' +
      'nao cobre (unidade que nao esta nela, condicao nova, desconto, permuta), NAO ' +
      'invente numero e NAO use preco de outro imovel. Responda: "vou confirmar o ' +
      'valor na tabela vigente com o responsavel e ja te passo".\n' +
      '4. NUNCA diga que um preco "subiu" ou "caiu" comparando com conversa antiga: ' +
      'voce nao tem serie historica confiavel.\n' +
      '5. Sempre que falar de valor, ancore na tabela: "pela tabela de [data], a ' +
      'unidade X fica em R$ ...". Isso protege voce de ser cobrada por um numero ' +
      'que mudou.\n' +
      '6. Valor de uniao de duas unidades = soma das duas na tabela vigente. Se as ' +
      'duas nao estiverem na tabela, diga que vai confirmar.\n'

    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        nada_alterado: true,
        bloco_chars: BLOCO.length,
        previa: BLOCO.substring(0, 400),
      })
    }

    var resultado = { ok: true, bloco_chars: BLOCO.length }

    // 1) persona
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) {
        var u = us[0]
        var atual = String(u.getString('bia_instructions') || '')
        if (atual.indexOf(MARCA) !== -1) {
          resultado.bia_instructions = 'ja_existia'
        } else {
          u.set('bia_instructions', atual + BLOCO)
          $app.saveNoValidate(u)
          var confU = $app.findRecordById('users', u.id)
          resultado.bia_instructions =
            String(confU.getString('bia_instructions') || '').indexOf(MARCA) !== -1
              ? 'gravado'
              : 'FALHOU'
          resultado.bia_chars = String(confU.getString('bia_instructions') || '').length
        }
      }
    } catch (err1) {
      resultado.bia_instructions = 'erro: ' + String(err1).substring(0, 120)
    }

    // 2) constituicao
    try {
      var ls = $app.findRecordsByFilter('bia_learnings', "title ~ 'constitui'", '-priority', 1, 0)
      if (ls && ls.length) {
        var l = ls[0]
        var atualR = String(l.getString('rule_text') || '')
        if (atualR.indexOf(MARCA) !== -1) {
          resultado.rule_text = 'ja_existia'
        } else {
          l.set('rule_text', atualR + BLOCO)
          $app.saveNoValidate(l)
          var confR = $app.findRecordById('bia_learnings', l.id)
          resultado.rule_text =
            String(confR.getString('rule_text') || '').indexOf(MARCA) !== -1 ? 'gravado' : 'FALHOU'
          resultado.rule_chars = String(confR.getString('rule_text') || '').length
        }
      } else {
        resultado.rule_text = 'constituicao nao encontrada'
      }
    } catch (err2) {
      resultado.rule_text = 'erro: ' + String(err2).substring(0, 120)
    }

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'bia_regra_preco')
      lg.set('message', 'Regra do preco (tabela vigente) instalada')
      lg.set('details', JSON.stringify(resultado))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, resultado)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
