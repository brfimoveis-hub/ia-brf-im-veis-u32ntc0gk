// ===========================================================================
// TABELA DE UNIDADES → campo de TEXTO da ficha (contorna a leitura de bytes)
//
// GET /backend/v1/bia/ficha/tabela?k=brf-analista-2026&slug=sky-agronomica&confirmar=SIM
//
// POR QUE EXISTE:
// No pod, `launch.get('units')` NÃO devolve a lista de unidades — devolve os
// bytes do JSON, e getString() nesse campo estoura com
// "RangeError: toString() radix argument must be between 0 and 36".
// Consequência medida em 05/12: a tabela chegava VAZIA na Bia
// ("Unidade - 230,00 m² | Valor:"), ela não sabia as tipologias e oferecia
// 4 suítes quando o cliente pedia 3.
//
// O QUE FAZ: monta o resumo (por tipologia + cada cota) e grava no campo
// `sales_arguments` da ficha, que é TEXTO e o motor já injeta no prompt
// (lArguments). Assim a tabela chega sem depender da leitura de bytes.
// Idempotente: substitui o bloco anterior em vez de empilhar.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/ficha/tabela', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || 'sky-agronomica').trim()
    var confirmar = String(q.get('confirmar') || '') === 'SIM'

    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]

    // ---- ler as unidades, tentando os caminhos reais do pod ----
    var units = []
    var comoLeu = 'nenhum'
    var errosLeitura = []

    try {
      var raw = L.get('units')
      if (Array.isArray(raw) && raw.length && typeof raw[0] === 'object') {
        units = raw
        comoLeu = 'get direto (lista de objetos)'
      }
    } catch (e1) {
      errosLeitura.push('get direto: ' + String(e1).substring(0, 80))
    }

    if (!units.length) {
      try {
        var raw2 = L.get('units')
        if (raw2) {
          // bytes -> string, em blocos (apply com array grande derruba)
          var txt = ''
          if (typeof raw2 === 'string') {
            txt = raw2
          } else if (typeof raw2.length === 'number') {
            for (var bi = 0; bi < raw2.length; bi += 4096) {
              var fatia = []
              var ate = bi + 4096
              if (ate > raw2.length) ate = raw2.length
              for (var ci = bi; ci < ate; ci++) fatia.push(raw2[ci])
              txt += String.fromCharCode.apply(null, fatia)
            }
          }
          if (txt && txt.charAt(0) === '[') {
            units = JSON.parse(txt)
            comoLeu = 'bytes decodificados'
          }
        }
      } catch (e2) {
        errosLeitura.push('bytes: ' + String(e2).substring(0, 80))
      }
    }

    if (!units.length) {
      try {
        var s3 = L.getString('units')
        if (s3 && s3.charAt(0) === '[') {
          units = JSON.parse(s3)
          comoLeu = 'getString + parse'
        }
      } catch (e3) {
        errosLeitura.push('getString: ' + String(e3).substring(0, 80))
      }
    }

    if (!units.length) {
      return e.json(200, {
        ok: false,
        erro: 'nao consegui ler as unidades',
        como_leu: comoLeu,
        erros: errosLeitura,
      })
    }

    // ---- montar o resumo (mesmo formato que o motor usa) ----
    var _din = function (s) {
      var m = String(s || '').match(/([\d.]+,\d{2})/)
      if (!m) return 0
      return parseFloat(m[1].replace(/\./g, '').replace(',', '.')) || 0
    }
    var _brl = function (n) {
      var s = Number(n).toFixed(2)
      var p = s.split('.')
      var inteiro = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')
      return 'R$ ' + inteiro + ',' + p[1]
    }
    var _tip = function (u) {
      return u.tip || u.tipologia || u.typology || u.tipo || 'sem tipologia'
    }
    var _custo = function (u) {
      return u.custo || u.price || u.valor || ''
    }
    var _reserv = function (u) {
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
      var sit = _reserv(u) ? 'RESERVADA' : 'disponivel'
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

    var MARCA = '=== TABELA REAL DE UNIDADES'
    var TABELA =
      MARCA +
      ' (gerada do cadastro, ' +
      new Date().toISOString().substring(0, 10) +
      ') ===\n' +
      'USE ESTES NUMEROS. Nao invente tipologia, area, valor nem situacao.\n' +
      'RESUMO POR TIPOLOGIA (escolha por aqui o que oferecer):\n' +
      lg.join('\n') +
      '\nUNIDADES INDIVIDUAIS (para citar a cota certa; NUNCA ofereca as RESERVADAS):\n' +
      linhas.join('\n') +
      '\n'

    var antes = String(L.getString('sales_arguments') || '')
    // remove bloco anterior, se existir
    var idx = antes.indexOf(MARCA)
    if (idx !== -1) antes = antes.substring(0, idx).replace(/\s+$/, '')
    var depois = (antes ? antes + '\n\n' : '') + TABELA

    if (!confirmar) {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        como_leu: comoLeu,
        unidades: units.length,
        previa: TABELA.substring(0, 700),
      })
    }

    L.set('sales_arguments', depois)
    $app.saveNoValidate(L)

    var conf = $app.findRecordById('launches', L.id)
    var gravado = String(conf.getString('sales_arguments') || '')

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg2 = new Record(lgCol)
      lg2.set('type', 'ficha_tabela_gravada')
      lg2.set('message', 'Tabela de unidades gravada em sales_arguments')
      lg2.set(
        'details',
        JSON.stringify({
          slug: slug,
          unidades: units.length,
          como_leu: comoLeu,
          chars: gravado.length,
        }),
      )
      $app.saveNoValidate(lg2)
    } catch (_) {}

    return e.json(200, {
      ok: gravado.indexOf(MARCA) !== -1,
      como_leu: comoLeu,
      unidades: units.length,
      tipologias: ks.length,
      chars_antes: antes.length,
      chars_depois: gravado.length,
      previa: gravado.substring(gravado.indexOf(MARCA), gravado.indexOf(MARCA) + 600),
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
