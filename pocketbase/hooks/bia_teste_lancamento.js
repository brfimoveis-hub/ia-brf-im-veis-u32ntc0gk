// ===========================================================================
// TESTE PELO CAMINHO REAL — exercita a TRILHA LANÇAMENTO do motor
//
// GET /backend/v1/bia/teste/lancamento?k=brf-analista-2026&slug=sky-agronomica&msg=...
//
// Por que existe: o /bia/dinheiro/teste monta o prompt só com a ficha do
// IMÓVEL (properties). Ele não reproduz o que a Bia recebe de verdade numa
// conversa de lançamento, onde entra o DOSSIÊ do lançamento com a tabela de
// unidades. Em 05/12 essa diferença escondeu por um tempo um defeito: a
// tabela de unidades chegava vazia e o teste "passava".
//
// Este teste monta o contexto IGUAL ao do motor (dossiê + descrição + tabela
// de unidades reconstruída do mesmo jeito) e devolve o que a Bia responderia,
// junto com o resumo da tabela que ela recebeu — para conferência.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/teste/lancamento', (e) => {
  var app = $app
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
      var us = app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) persona = String(us[0].getString('bia_instructions') || '')
    } catch (_) {}

    var ls = app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]

    var units = []
    // ARMADILHA DO POD: get('units') devolve os BYTES do JSON (lista de inteiros),
    // nao a lista de unidades. Caminho certo: getString + JSON.parse.
    try {
      var asStrU = L.getString('units')
      if (asStrU && asStrU.trim().charAt(0) === '[') units = JSON.parse(asStrU)
    } catch (_) {
      units = []
    }
    if (!Array.isArray(units) || !units.length || typeof units[0] !== 'object') {
      try {
        var rawU = L.get('units')
        if (Array.isArray(rawU) && rawU.length && typeof rawU[0] === 'object') units = rawU
        else if (Array.isArray(rawU) && rawU.length && typeof rawU[0] === 'number')
          units = JSON.parse(String.fromCharCode.apply(null, rawU))
        else units = []
      } catch (_) {
        units = []
      }
    }
    units = units || []

    // --- mesma reconstrução da tabela que o motor faz ---
    var resumo = ''
    if (Array.isArray(units) && units.length > 0) {
      var _brl = function (n) {
        return (
          'R$ ' +
          Number(n).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        )
      }
      var _din = function (s) {
        var m = String(s || '').match(/([\d.]+,\d{2})/)
        if (!m) return 0
        return parseFloat(m[1].replace(/\./g, '').replace(',', '.')) || 0
      }
      var _tip = function (u) {
        return u.tip || u.tipologia || u.typology || u.tipo || 'sem tipologia informada'
      }
      var _custo = function (u) {
        return u.custo || u.price || u.valor || ''
      }
      var _reservada = function (u) {
        if (u.available === false) return true
        return /reserv|vendid|indispon/.test(String(u.situacao || u.status || '').toLowerCase())
      }
      var grupos = {}
      var linhas = []
      for (var i = 0; i < units.length; i++) {
        var u = units[i] || {}
        var tip = _tip(u)
        var area = u.area || ''
        var custo = _custo(u)
        var cota = u.cota || u.unit || ''
        var vagas = u.vagas || u.vaga || ''
        var sit = _reservada(u) ? 'RESERVADA' : 'disponível'
        var ch = tip + '|' + area
        if (!grupos[ch]) grupos[ch] = { tip: tip, area: area, min: 0, max: 0, l: 0, r: 0 }
        var g = grupos[ch]
        var v = _din(custo)
        if (v > 0) {
          if (!g.min || v < g.min) g.min = v
          if (v > g.max) g.max = v
        }
        if (sit === 'RESERVADA') g.r += 1
        else g.l += 1
        linhas.push(
          '  cota ' +
            (cota || '?') +
            ' | ' +
            tip +
            ' | ' +
            area +
            (vagas ? ' | ' + vagas : '') +
            (custo ? ' | ' + custo : '') +
            ' | ' +
            sit,
        )
      }
      var lg = []
      var ks = Object.keys(grupos)
      for (var k = 0; k < ks.length; k++) {
        var gg = grupos[ks[k]]
        var faixa =
          gg.min && gg.max
            ? gg.min === gg.max
              ? _brl(gg.min)
              : _brl(gg.min) + ' a ' + _brl(gg.max)
            : 'valor nao informado'
        lg.push(
          '  - ' +
            gg.tip +
            ' (' +
            gg.area +
            '): ' +
            faixa +
            ' | ' +
            gg.l +
            ' livre(s), ' +
            gg.r +
            ' reservada(s)',
        )
      }
      resumo =
        'RESUMO POR TIPOLOGIA:\n' +
        lg.join('\n') +
        '\nUNIDADES (amostra):\n' +
        linhas.slice(0, 6).join('\n')
    }

    var dossie =
      '\n[ROTEAMENTO: TRILHA LANÇAMENTO ESPECÍFICO — DOSSIÊ PUBLICADO "' +
      (L.getString('name') || '') +
      '"] (MÁXIMA PRIORIDADE):\n' +
      'Você está atendendo um lead com interesse específico no lançamento: ' +
      (L.getString('enterprise_name') || '') +
      '\nDOSSIÊ OFICIAL DO LANÇAMENTO:\n' +
      'Descrição: ' +
      String(L.getString('description') || '') +
      '\n' +
      (resumo ? 'Tabela de Unidades:\n' + resumo + '\n' : '')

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
        erroIA = 'forma inesperada: ' + JSON.stringify(chatRes).substring(0, 200)
      }
    } catch (iaErr) {
      erroIA = String(iaErr).substring(0, 220)
    }

    return e.json(200, {
      ok: true,
      slug: slug,
      pergunta: pergunta,
      persona_chars: persona.length,
      unidades: units.length,
      resumo_tabela: resumo,
      resposta: resposta,
      erro: erroIA,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
