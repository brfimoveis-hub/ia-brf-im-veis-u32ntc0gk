// TESTE — a Bia sabe atender o SKY (lançamento recém-cadastrado)?
// GET /backend/v1/bia/teste-sky?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/teste-sky', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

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

  // estoque compacto (igual ao motor)
  var estoque = ''
  try {
    var props = $app.findRecordsByFilter('properties', 'is_active = true', '-price', 500, 0)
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
      var precoV = pr.getFloat('price')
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
      var precoC = precoTxt
        ? precoTxt
            .replace('A partir de ', '')
            .replace(' (consultar tabela atualizada)', '')
            .substring(0, 30)
        : precoV > 0
          ? 'R$ ' + Math.round(precoV)
          : 'sob consulta'
      linhas.push(
        code +
          '|' +
          tipo.substring(0, 14) +
          '|' +
          (bairro || cidade) +
          (dorms > 0 ? '|' + dorms : '') +
          (suites > 0 ? '/' + suites + 's' : '') +
          (vagas > 0 ? '|' + vagas + 'v' : '') +
          (area > 0 ? '|' + Math.round(area) + 'm' : '') +
          '|' +
          precoC +
          (dif ? '|' + dif.substring(0, 45) : '') +
          (url ? '|' + url : ''),
      )
    }
    estoque = '[ESTOQUE COMPLETO ATIVO — ' + props.length + ' IMOVEIS]\n' + linhas.join('\n')
  } catch (_) {}

  // detalhe do SKY, como viria em foco
  var detalheSky = ''
  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (ps.length) {
      var pp = ps[0]
      detalheSky =
        '\n[IMÓVEL EM FOCO — DETALHE COMPLETO]\n' +
        'Código: LM343\n' +
        'Título: ' +
        pp.getString('title') +
        '\n' +
        'Localização: ' +
        pp.getString('neighborhood') +
        ', ' +
        pp.getString('city') +
        '\n' +
        'Valor: ' +
        pp.getString('price_formatted') +
        '\n' +
        'Link oficial: ' +
        pp.getString('url') +
        '\n' +
        'DESCRICAO COMPLETA (fonte da verdade):\n' +
        String(pp.getString('description') || '').substring(0, 14000) +
        '\n' +
        'ITENS E DIFERENCIAIS: ' +
        String(pp.getString('features') || '') +
        '\n' +
        'REGRA: este e o imovel que o cliente esta olhando. Responda SOBRE ELE. Nunca troque por outro.\n'
    }
  } catch (_) {}

  var perguntas = [
    'Oi, vi o anuncio do SKY. Qual o valor?',
    'Quantas unidades tem e quais tipologias?',
    'Tem alguma de 3 suites disponivel? Qual o valor e o aporte?',
    'E a forma de pagamento, como funciona?',
    'Isso e financiamento bancario ou direto com a construtora?',
    'E se eu desistir depois de assinar?',
    'Quando fica pronto e quando eu recebo as chaves?',
    'Quantas vagas vem?',
    'Tem alguma unidade de 4 suites ainda livre?',
  ]

  var out = { testes: [] }
  for (var q = 0; q < perguntas.length; q++) {
    var r = { pergunta: perguntas[q], resposta: '', erro: '' }
    try {
      var res = $ai.chat({
        model: 'fast',
        messages: [
          {
            role: 'system',
            content:
              constituicao +
              '\n\n' +
              estoque +
              '\n' +
              detalheSky +
              '\n\n[DADOS DO CLIENTE]\nNome: Rodrigo\n\n[HISTORICO]\n(primeira mensagem)',
          },
          { role: 'user', content: perguntas[q] },
        ],
      })
      r.resposta =
        res && res.choices && res.choices[0] && res.choices[0].message
          ? String(res.choices[0].message.content || '')
          : JSON.stringify(res).substring(0, 200)
    } catch (ex) {
      r.erro = String(ex).substring(0, 160)
    }
    out.testes.push(r)
  }

  return e.json(200, out)
})
