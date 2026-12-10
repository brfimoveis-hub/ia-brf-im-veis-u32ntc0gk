// ===========================================================================
// SKY (LM347) — RESTAURA O CAMPO `features` (corrompido em 10/12)
//
// GET /backend/v1/bia/sky/restaura_features?k=brf-analista-2026&confirmar=SIM
//
// O QUE ACONTECEU: a rota bia_sky_features33 reconstruiu o array a partir de
// P.get('features') e gravou; o campo virou 1377 números soltos ('91','34',...)
// — a leitura do campo binário foi interpretada como lista de números. Os 50
// itens originais estavam preservados no texto abaixo e são recolocados aqui.
//
// A lista é escrita como ARRAY DE STRINGS de verdade. Confere relendo.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/restaura_features', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var LISTA = [
      'Vista para a Baía Norte em todas as unidades',
      'Apenas 2 apartamentos por andar',
      '56 apartamentos em 33 andares',
      '28 unidades de 3 suítes',
      '16 unidades de 4 suítes',
      '1 loja de 148 m² no térreo',
      'Plantas de 180 a 278,50 m²',
      '3 ou 4 suítes',
      '01 vaga dupla por apartamento',
      'Coberturas de 278,50 m² com 02 vagas duplas',
      'Lazer no topo da torre acima de 100 m',
      'Piscina aquecida',
      'Fitness',
      'Sauna',
      'Massagem',
      'Salão de festas',
      'Gourmet',
      'Jogos',
      'Espaço kids',
      'Piscina com deck no 3º pavimento',
      'Porcelanato Portobello 1,20x1,20 m',
      'Piso vinílico nas áreas íntimas',
      'Piso aquecido no banheiro',
      'Forro de gesso em 100% do apartamento',
      'Portas até o teto',
      'Rodapé negativo',
      'Esquadrias Schüco',
      'Vidros Sunlight 6+8 mm',
      'Fachada ventilada',
      'Guarda-corpo slim em vidro',
      'Paredes duplas com manta acústica',
      'Atenuante acústico entre lajes',
      'Infraestrutura para automação',
      'Aspiração central',
      'Infraestrutura para adega climatizada',
      'Desumidificação',
      'Esgoto Tigre Redux',
      'Tubulação PERT',
      'Elevadores Atlas',
      'Carregador para carro elétrico',
      'A 350 m da Beira-Mar Norte',
      'Beiramar Shopping a ~3 min',
      'Colégio Catarinense a ~4 min',
      'Centro (Praça XV) a ~6 min',
      'Realização Planner',
      'Venda a custo - participação societária SPE',
      'Aporte inicial em até 8x',
      '57 parcelas mensais em CUB/SC',
      '9 reforços semestrais em CUB/SC',
      'CUB/SC out/2026: R$ 3.171,96',
    ]

    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (!ps || !ps.length) return e.json(404, { ok: false, erro: 'LM347 nao encontrado' })
    var P = ps[0]

    var antes = P.get('features')
    var antesLen = antes && typeof antes.length === 'number' ? antes.length : -1

    P.set('features', LISTA)
    $app.saveNoValidate(P)

    // prova: relê do banco
    var conf = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)[0]
    var lido = conf.get('features')
    var okLista = Array.isArray(lido)
    var primeiro = okLista && lido.length ? String(lido[0]) : ''
    var terceiro = okLista && lido.length > 2 ? String(lido[2]) : ''
    var bruto = JSON.stringify(lido)

    var out = {
      ok: false,
      antes_itens: antesLen,
      depois_itens: okLista ? lido.length : -1,
      prova: {
        e_lista: okLista,
        primeiro: primeiro,
        terceiro: terceiro,
        tem_33_andares: bruto.indexOf('33 andares') !== -1,
        tem_vista_baia: bruto.indexOf('Vista para a Baía Norte') !== -1,
      },
    }
    out.ok =
      okLista &&
      lido.length === LISTA.length &&
      out.prova.tem_33_andares === true &&
      out.prova.tem_vista_baia === true

    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(col)
      lg.set('type', 'ficha_corrigida')
      lg.set('message', 'SKY/LM347: campo features restaurado com ' + LISTA.length + ' itens')
      lg.set('payload', JSON.stringify(out.prova))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
