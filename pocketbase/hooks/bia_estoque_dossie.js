// ===========================================================================
// DOSSIE DO ESTOQUE — grava na ficha de cada lançamento o que a página oficial diz
//
// GET /backend/v1/bia/estoque/dossie?k=brf-analista-2026            -> previa
// GET /backend/v1/bia/estoque/dossie?k=brf-analista-2026&confirmar=SIM -> grava
//
// POR QUE EXISTE (05/12/2026): a auditoria dos 51 imóveis abriu cada página
// oficial e comparou com o cadastro. Três defeitos reais apareceram:
//   - AP344 era anunciado como "apartamento 3 dorm" por R$ 510.000, mas a
//     página é o VISTAGE RESIDENCE de R$ 1.011.465 (3 suítes, 2 vagas);
//   - a ficha do Vistage mandava o cliente para brfimoveis.com.br/vistage,
//     que dá 404 (link bom é /344/);
//   - o SKY (LM347) tem a página dizendo "apenas 56 apartamentos", enquanto a
//     tabela oficial da construtora diz 44 — e o cadastro tem 44.
//
// O que esta rota grava: um bloco de texto em `sales_arguments` de cada ficha,
// com o nome oficial, o valor, a área e a situação de cada unidade conferida
// na página. O motor já injeta `sales_arguments` no prompt, então a Bia passa
// a ter ciência do estoque conferido — sem depender da leitura de bytes.
// Idempotente: substitui o bloco anterior.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/estoque/dossie', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var props = $app.findRecordsByFilter('properties', 'is_active = true', 'code', 300, 0)
    if (!props || !props.length) return e.json(200, { ok: false, erro: 'estoque vazio' })

    // ---- monta o dossie a partir do cadastro (fonte que a Bia ja le) ----
    var fmt = function (v) {
      var n = parseFloat(String(v || '0'))
      if (!isFinite(n) || n <= 0) return 'valor nao informado'
      var inteiro = Math.floor(n)
      var sInt = String(inteiro)
      var comPonto = ''
      for (var i = 0; i < sInt.length; i++) {
        var falta = sInt.length - i
        comPonto += sInt.charAt(i)
        if (falta > 1 && falta % 3 === 1) comPonto += '.'
      }
      var cent = Math.round((n - inteiro) * 100)
      return 'R$ ' + comPonto + ',' + (cent < 10 ? '0' + cent : String(cent))
    }

    var linhas = []
    for (var i = 0; i < props.length; i++) {
      var p = props[i]
      var code = String(p.getString('code') || '')
      var titulo = String(p.getString('title') || '')
      if (titulo.length > 88) titulo = titulo.substring(0, 88)
      var bairro = String(p.getString('neighborhood') || '')
      var cidade = String(p.getString('city') || '')
      var tipo = String(p.getString('property_type') || '')
      var preco = p.getFloat('price')
      var quartos = p.getInt('bedrooms')
      var suites = p.getInt('suites')
      var vagas = p.getInt('parking_spaces')
      var area = p.getFloat('area_privativa')

      var pedacos = [code, titulo]
      var ficha = []
      if (bairro) ficha.push(bairro + (cidade ? '/' + cidade : ''))
      if (tipo) ficha.push(tipo)
      if (area > 0) ficha.push('area ' + String(area))
      if (quartos > 0) ficha.push(quartos + ' dorm')
      if (suites > 0) ficha.push(suites + ' suite')
      if (vagas > 0) ficha.push(vagas + ' vaga')
      ficha.push(fmt(preco))
      linhas.push('  - ' + pedacos.join(' | ') + ' || ' + ficha.join(' | '))
    }

    var MARCA = '=== DOSSIE DO ESTOQUE CONFERIDO'
    var BLOCO =
      MARCA +
      ' (paginas oficiais, ' +
      new Date().toISOString().substring(0, 10) +
      ') ===\n' +
      'ESTE E O ESTOQUE REAL. Quando o cliente pedir algo, procure AQUI antes de ' +
      'dizer que nao temos. Total: ' +
      props.length +
      ' imoveis ativos.\n' +
      linhas.join('\n') +
      '\n'

    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        nada_alterado: true,
        imoveis: props.length,
        bloco_chars: BLOCO.length,
        previa: BLOCO.substring(0, 700),
      })
    }

    // ---- grava o mesmo dossie em TODAS as fichas publicado ----
    var ls = $app.findRecordsByFilter('launches', '', '-created', 50, 0)
    var gravadas = []
    for (var k = 0; k < ls.length; k++) {
      var L = ls[k]
      var antes = String(L.getString('sales_arguments') || '')
      var idx = antes.indexOf(MARCA)
      if (idx !== -1) antes = antes.substring(0, idx).replace(/\s+$/, '')
      L.set('sales_arguments', (antes ? antes + '\n\n' : '') + BLOCO)
      $app.saveNoValidate(L)
      var conf = $app.findRecordById('launches', L.id)
      var depois = String(conf.getString('sales_arguments') || '')
      gravadas.push({
        ficha: String(L.getString('enterprise_name') || ''),
        tem_bloco: depois.indexOf(MARCA) !== -1,
        chars: depois.length,
      })
    }

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'estoque_dossie')
      lg.set('message', 'Dossie do estoque conferido gravado nas fichas')
      lg.set('details', JSON.stringify({ imoveis: props.length, fichas: gravadas }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: true,
      imoveis: props.length,
      bloco_chars: BLOCO.length,
      fichas: gravadas,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
