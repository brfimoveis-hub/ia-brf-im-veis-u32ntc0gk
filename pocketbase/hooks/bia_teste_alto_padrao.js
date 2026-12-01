// TESTE REAL — a Bia sabe atender alto padrao e o estoque geral?
// GET /backend/v1/bia/teste-alto-padrao?k=brf-analista-2026
// Pergunta ao $ai.chat com o mesmo prompt do motor (constituicao + estoque)
routerAdd('GET', '/backend/v1/bia/teste-alto-padrao', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var out = { testes: [] }

  // 1) constituicao ativa
  var constituicao = ''
  try {
    var ls = $app.findRecordsByFilter('bia_learnings', 'is_active = true', '-priority', 10, 0)
    for (var i = 0; i < ls.length; i++) {
      if (
        String(ls[i].getString('title') || '')
          .toLowerCase()
          .indexOf('constitui') !== -1
      ) {
        constituicao = String(ls[i].getString('rule_text') || '')
        break
      }
    }
  } catch (_) {}

  // 2) estoque completo, igual ao motor
  var estoque = ''
  try {
    var props = $app.findRecordsByFilter('properties', 'is_active = true', '-price', 200, 0)
    var linhas = []
    for (var p = 0; p < props.length; p++) {
      var pr = props[p]
      var code = (pr.getString('code') || '').trim()
      var tipo = pr.getString('property_type') || ''
      var bairro = pr.getString('neighborhood') || ''
      var cidade = pr.getString('city') || ''
      var dorms = pr.getInt('bedrooms')
      var suites = pr.getInt('suites')
      var vagas = pr.getInt('parking_spaces')
      var area = pr.getFloat('area_privativa')
      var precoTxt = pr.getString('price_formatted') || ''
      var url = pr.getString('url') || ''
      var feat = String(pr.getString('features') || '').replace(/[\[\]"]/g, '')
      var dif = ''
      if (feat) {
        var arr = feat.split(',')
        var u = []
        for (var f = 0; f < arr.length && u.length < 2; f++) {
          var x = arr[f].trim()
          if (!x || x.length < 4) continue
          if (/^(null|undefined|n\/a|na|sem informa)/i.test(x)) continue
          u.push(x)
        }
        dif = u.join(', ')
      }
      linhas.push(
        code +
          ' | ' +
          tipo +
          ' | ' +
          (bairro ? bairro + ', ' : '') +
          cidade +
          (dorms > 0 ? ' | ' + dorms + ' dorm' : '') +
          (suites > 0 ? ' (' + suites + ' suite' + (suites > 1 ? 's' : '') + ')' : '') +
          (vagas > 0 ? ' | ' + vagas + ' vaga' + (vagas > 1 ? 's' : '') : '') +
          (area > 0 ? ' | ' + Math.round(area) + 'm2' : '') +
          ' | ' +
          (precoTxt ? precoTxt.replace('A partir de ', '').substring(0, 40) : 'sob consulta') +
          (dif ? ' | ' + dif : '') +
          (url ? ' | ' + url : ''),
      )
    }
    estoque = '[ESTOQUE COMPLETO ATIVO — ' + props.length + ' IMOVEIS]\n' + linhas.join('\n')
  } catch (_) {}

  var perguntas = [
    {
      id: 'ALTO_PADRAO',
      msg: 'Quero um apartamento de alto padrao em Florianopolis, de frente para o mar, com pelo menos 3 suites.',
    },
    {
      id: 'GERAL_NAO_REMARKETING',
      msg: 'Boa tarde. Estou procurando um terreno para construir em Sao Jose, ate 500 mil.',
    },
    {
      id: 'ESTOQUE_EXISTE',
      msg: 'Voces tem cobertura em Jurene?',
    },
    {
      id: 'NAO_EXISTE_SER_HONESTO',
      msg: 'Voces tem apartamento em Bombinhas com 5 quartos?',
    },
  ]

  for (var q = 0; q < perguntas.length; q++) {
    var r = { id: perguntas[q].id, pergunta: perguntas[q].msg, resposta: '', erro: '' }
    try {
      var res = $ai.chat({
        model: { endpoint: 'chat', name: 'gemini-2.5-flash' },
        messages: [
          {
            role: 'system',
            content:
              constituicao +
              '\n\n' +
              estoque +
              '\n\n[DADOS DO CLIENTE]\nNome: Carlos\nPerfil: nao informado\n\n' +
              '[HISTORICO]\n(primeira mensagem)',
          },
          { role: 'user', content: perguntas[q].msg },
        ],
      })
      r.resposta =
        res && res.choices && res.choices[0] && res.choices[0].message
          ? String(res.choices[0].message.content || '')
          : JSON.stringify(res).substring(0, 300)
    } catch (exCh) {
      r.erro = String(exCh).substring(0, 200)
    }
    out.testes.push(r)
  }

  return e.json(200, out)
})
