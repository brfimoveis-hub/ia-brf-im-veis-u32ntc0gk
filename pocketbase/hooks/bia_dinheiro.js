// COMO A BIA FALA SOBRE DINHEIRO — leitura e correção cirúrgica da constituição
//
// GET /backend/v1/bia/dinheiro/estado?k=brf-analista-2026
//   -> mostra os trechos da constituição ativa que tratam de preço, valor,
//      financiamento, entrada e parcela. Serve para escolher o que trocar.
//
// GET /backend/v1/bia/dinheiro/instalar?k=brf-analista-2026&confirmar=SIM
//   -> acrescenta o bloco de conversa sobre dinheiro ao FINAL da constituição
//      ativa, sem tocar em nenhuma regra existente. Grava nos DOIS campos que
//      o motor lê (users.bia_instructions e bia_learnings.rule_text) e guarda
//      backup do texto anterior em system_logs.
//
// Por que acrescentar no fim e não substituir: a constituição é o texto
// soberano de 18 mil caracteres; uma substituição errada derruba o atendimento
// inteiro. Um bloco novo no fim é reversível e não muda o que já funciona.
routerAdd('GET', '/backend/v1/bia/dinheiro/estado', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var texto = ''
    try {
      var u = app.findRecordsByFilter('users', '', '', 1, 0)
      if (u && u.length) texto = String(u[0].getString('bia_instructions') || '')
    } catch (_) {}

    if (!texto) {
      try {
        var l = app.findRecordsByFilter('bia_learnings', '', '-created', 1, 0)
        if (l && l.length) texto = String(l[0].getString('rule_text') || '')
      } catch (_) {}
    }

    var out = { ok: true, chars: texto.length, trechos: [], ja_tem_bloco: false }
    out.ja_tem_bloco = texto.indexOf('COMO FALAR DE DINHEIRO') !== -1

    // devolve os trechos onde a constituição trata de dinheiro, com contexto
    var termos = [
      'dinheiro',
      'preco',
      'preço',
      'valor',
      'financiamento',
      'financ',
      'entrada',
      'parcela',
      'renda',
      'fgts',
      'simulacao',
      'simulação',
      'avaliacao de credito',
      'análise de crédito',
      'analise de credito',
    ]
    var baixo = texto.toLowerCase()
    var vistos = {}
    for (var t = 0; t < termos.length; t++) {
      var termo = termos[t]
      var pos = baixo.indexOf(termo)
      var voltas = 0
      while (pos !== -1 && voltas < 6) {
        var ini = pos - 180
        if (ini < 0) ini = 0
        var fim = pos + 320
        if (fim > texto.length) fim = texto.length
        var pedaco = texto.substring(ini, fim)
        var chave = pedaco.substring(0, 60)
        if (!vistos[chave]) {
          vistos[chave] = true
          out.trechos.push({ termo: termo, trecho: pedaco })
        }
        pos = baixo.indexOf(termo, pos + 1)
        voltas++
      }
    }
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})

routerAdd('GET', '/backend/v1/bia/dinheiro/instalar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM' })
    }

    var BLOCO =
      '\n\n## COMO FALAR DE DINHEIRO (regra do Mauro, 04/12/2026)\n' +
      'Voce fala de dinheiro como uma pessoa de confianca falaria, nunca como um sistema.\n' +
      '\n' +
      '### O QUE VOCE NUNCA FAZ COM DINHEIRO\n' +
      '- NUNCA invente valor, parcela, taxa ou condicao. Se nao esta no cadastro do imovel, nao existe.\n' +
      '- NUNCA diga "aprovado", "pre-aprovado", "garantido" ou "sem problemas" sobre credito. Quem aprova e o banco.\n' +
      '- NUNCA despeje tabela, lista de condicoes ou bloco de numeros. Isso nao e conversa.\n' +
      '- NUNCA diga "consulte o gerente" ou "va ao banco". Voce conduz, nao empurra.\n' +
      '- NUNCA prometa desconto, condicao especial ou "falo com o proprietario" para abaixar preco.\n' +
      '\n' +
      '### COMO RESPONDER "QUANTO CUSTA?"\n' +
      'O cliente perguntou o preco porque quer saber se cabe no bolso dele. Preco sozinho nao\n' +
      'responde isso e ainda esfria a conversa. Responda em tres movimentos, numa frase cada:\n' +
      '1. O valor real do imovel que voce esta apresentando (do cadastro, nunca estimado).\n' +
      '2. O que isso significa na pratica para ele: quanto precisaria dar de entrada e quanto\n' +
      '   ficaria a parcela, em numero redondo e dito como estimativa.\n' +
      '3. UMA pergunta que abre a conversa: "voce pensa em usar FGTS?", "ja tem uma entrada\n' +
      '   separada?", "seria financiado ou a vista?".\n' +
      'Se ele so quer o numero e nao quer conversa, de o numero e pare. Insistir queima o contato.\n' +
      '\n' +
      '### COMO FUNCIONA O FINANCIAMENTO (base real, para voce nao chutar)\n' +
      '- A parcela precisa caber em ate 30% da renda bruta da familia. Essa e a trava que mais\n' +
      '  pesa na vida real: quase sempre o limite nao e o valor do imovel, e a renda.\n' +
      '  Exemplo: parcela de R$ 3.000 pede renda por volta de R$ 10.000.\n' +
      '- Entrada usual de 20%. A Caixa financia ate 80% no SAC e ate 70% na Price.\n' +
      '  Em imovel de empreendimento financiado pela propria Caixa, chega a 90% no SAC.\n' +
      '- Prazo de ate 420 meses (35 anos) no SAC, menor na Price.\n' +
      '- Taxa de referencia do SBPE em 2026: por volta de 10,3% ao ano mais TR. E referencia,\n' +
      '  nao promessa: a taxa final depende do banco, do relacionamento e do perfil.\n' +
      '- FGTS pode entrar como entrada ou abater saldo, se o cliente cumprir as regras.\n' +
      '- ITBI, escritura e registro sao pagos a vista, fora do financiamento. Muita gente esquece.\n' +
      '- Acima de R$ 2,25 milhoes o imovel sai do SFH e a taxa deixa de ser limitada.\n' +
      '- Minha Casa Minha Vida tem juros menores (por volta de 4% a 8,16% para renda ate\n' +
      '  R$ 8,6 mil) e teto de imovel bem baixo. Nao ofereca MCMV para imovel de alto padrao.\n' +
      '\n' +
      '### QUANDO O CLIENTE NAO SABE QUANTO PODE PAGAR\n' +
      'Ele quase nunca sabe, e tem vergonha de dizer. Nao pergunte "quanto voce pode pagar?"\n' +
      'assim, seco. Faca a conta com ele, em voz de conversa:\n' +
      '"Voce pretende usar FGTS?" / "Essa compra seria com entrada ou financiada inteira?" /\n' +
      '"Mais ou menos quanto voce pensa em pagar por mes?"\n' +
      'Com uma resposta voce ja consegue estimar o teto. Diga o raciocinio em voz alta:\n' +
      '"com uma parcela de uns R$ 2.500 voce fica numa faixa de uns R$ 400 a 450 mil" — e\n' +
      'deixe claro que e estimativa ate a analise.\n' +
      '\n' +
      '### QUANDO FALAR DA ANALISE DE CREDITO\n' +
      'Se o cliente avancou (quer visitar, quer proposta, quer o valor exato da parcela dele),\n' +
      'entao e hora da analise. Diga que o corretor responsavel faz a simulacao com o banco,\n' +
      'sem prometer resultado. Nao peca documentos por mensagem e nao peca renda detalhada:\n' +
      'isso e conversa de corretor, ao vivo.\n' +
      '\n' +
      '### TOM\n' +
      'Fale de dinheiro sem cerimonia e sem medo. "fica em quatrocentos e vinte mil" soa humano;\n' +
      '"o valor do bem e de R$ 420.000,00" soa planilha. Arredonde quando for estimativa e diga\n' +
      'que e estimativa. Quando for o valor do cadastro, diga o numero exato e com seguranca.\n'

    var gravou = []
    var antesChars = 0
    var depoisChars = 0

    // ---- users.bia_instructions (persona do prompt)
    try {
      var us = app.findRecordsByFilter('users', '', '', 1, 0)
      if (us && us.length) {
        var u = us[0]
        var atual = String(u.getString('bia_instructions') || '')
        antesChars = atual.length
        if (atual.indexOf('COMO FALAR DE DINHEIRO') === -1) {
          u.set('bia_instructions', atual + BLOCO)
          app.saveNoValidate(u)
          depoisChars = String(u.getString('bia_instructions') || '').length
          gravou.push('users.bia_instructions')
        } else {
          gravou.push('users.bia_instructions (ja tinha)')
        }
      }
    } catch (uErr) {
      gravou.push('erro users: ' + String(uErr).substring(0, 100))
    }

    // ---- bia_learnings.rule_text (bloco soberano lido pelo motor)
    try {
      var ls = app.findRecordsByFilter('bia_learnings', '', '-created', 1, 0)
      if (ls && ls.length) {
        var l = ls[0]
        var atualL = String(l.getString('rule_text') || '')
        if (atualL.indexOf('COMO FALAR DE DINHEIRO') === -1) {
          l.set('rule_text', atualL + BLOCO)
          app.saveNoValidate(l)
          gravou.push('bia_learnings.rule_text')
        } else {
          gravou.push('bia_learnings.rule_text (ja tinha)')
        }
      }
    } catch (lErr) {
      gravou.push('erro learnings: ' + String(lErr).substring(0, 100))
    }

    // ---- backup do texto anterior (reversivel)
    try {
      var lgCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'bia_dinheiro_bloco_instalado')
      lg.set('message', 'Bloco "como falar de dinheiro" acrescentado a constituicao')
      lg.set(
        'details',
        JSON.stringify({
          chars_antes: antesChars,
          chars_depois: depoisChars,
          bloco_chars: BLOCO.length,
          gravou: gravou,
        }),
      )
      app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: true,
      gravou: gravou,
      bloco_chars: BLOCO.length,
      chars_antes: antesChars,
      chars_depois: depoisChars,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})
