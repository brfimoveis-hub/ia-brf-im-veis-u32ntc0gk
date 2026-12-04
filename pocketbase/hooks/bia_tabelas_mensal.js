// RELATÓRIO MENSAL DE TABELAS — o que está faltando e o que envelheceu
//
// GET /backend/v1/bia/tabelas/mensal?k=brf-analista-2026[&dias=35]
//
// Responde à incumbência dada pelo Mauro em 04/12/2026: "organizar todo o mês
// todas as tabelas de todos os lançamentos e me cobrar se alguma está faltando
// ou desatualizada".
//
// O que ele mede, lançamento por lançamento:
//   1. AUSENTE   — imóvel de lançamento no estoque sem ficha em `launches`
//   2. INCOMPLETA— ficha existe, mas falta tabela de pagamento / unidades / descrição
//   3. VENCIDA   — ficha existe e está completa, mas não é revisada há mais de N dias
//   4. OK        — completa e revisada no prazo
//
// Não altera nada. É relatório de leitura.
routerAdd('GET', '/backend/v1/bia/tabelas/mensal', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var dias = parseInt(String(q.get('dias') || '35'), 10)
    if (!(dias > 0)) dias = 35
    var agora = Date.now()
    var limiteMs = dias * 24 * 3600 * 1000

    function diasDesde(dataStr) {
      if (!dataStr) return null
      var ms = new Date(String(dataStr).replace(' ', 'T')).getTime()
      if (isNaN(ms)) return null
      return Math.floor((agora - ms) / (24 * 3600 * 1000))
    }

    function norm(s) {
      return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    }

    // ---- 1. fichas de lançamento que já existem
    var launches = []
    try {
      launches = app.findRecordsByFilter('launches', '', '-created', 300, 0)
    } catch (_) {}

    var fichas = []
    for (var i = 0; i < launches.length; i++) {
      var l = launches[i]
      var nome = String(l.getString('enterprise_name') || l.getString('name') || '').trim()
      var pt = String(l.getString('payment_terms') || '')
      var desc = String(l.getString('description') || '')
      var dif = String(l.getString('differentials') || '')

      // ARMADILHA CONHECIDA: l.get('units') devolve Uint8Array e .length são
      // BYTES. O certo é getString + JSON.parse.
      var nU = 0
      try {
        var rawU = String(l.getString('units') || '')
        if (rawU) {
          var arrU = JSON.parse(rawU)
          if (Object.prototype.toString.call(arrU) === '[object Array]') nU = arrU.length
        }
      } catch (_) {}

      var faltando = []
      if (pt.length < 20) faltando.push('tabela de pagamento')
      if (nU === 0) faltando.push('tabela de unidades com preço')
      if (desc.length < 120) faltando.push('descrição do empreendimento')
      if (dif.length < 80) faltando.push('diferenciais e lazer')

      var atualizado = String(l.getString('updated') || l.getString('created') || '')
      var d = diasDesde(atualizado)

      fichas.push({
        nome: nome,
        nome_norm: norm(nome),
        status_publicacao: String(l.getString('status') || ''),
        unidades: nU,
        chars_tabela: pt.length,
        chars_descricao: desc.length,
        chars_diferenciais: dif.length,
        faltando: faltando,
        atualizado_em: atualizado.substring(0, 10),
        dias_desde_atualizacao: d,
      })
    }

    // ---- 2. imóveis de lançamento no estoque
    var lms = []
    try {
      lms = app.findRecordsByFilter(
        'properties',
        "is_active = true && code ~ 'LM'",
        'price',
        200,
        0,
      )
    } catch (_) {}

    var ausente = []
    var incompleta = []
    var vencida = []
    var ok = []

    for (var j = 0; j < lms.length; j++) {
      var p = lms[j]
      var codigo = String(p.getString('code') || '').trim()
      var titulo = String(p.getString('title') || '').trim()
      var titNorm = norm(titulo)

      // casa o imóvel com uma ficha: todas as palavras longas do nome da ficha
      // precisam aparecer no título do imóvel
      var ficha = null
      for (var k = 0; k < fichas.length; k++) {
        var fn = fichas[k].nome_norm
        if (!fn) continue
        var partes = fn.split(/[\s—-]+/)
        var contou = 0
        var achouTodas = true
        for (var w = 0; w < partes.length; w++) {
          if (partes[w].length < 4) continue
          contou++
          if (titNorm.indexOf(partes[w]) === -1) {
            achouTodas = false
            break
          }
        }
        if (contou > 0 && achouTodas) {
          ficha = fichas[k]
          break
        }
      }

      var linha = {
        codigo: codigo,
        titulo: titulo.substring(0, 80),
        bairro: String(p.getString('neighborhood') || ''),
        cidade: String(p.getString('city') || ''),
        preco: String(p.getString('price_formatted') || ''),
        link: String(p.getString('url') || ''),
      }

      if (!ficha) {
        linha.motivo = 'sem ficha de lançamento cadastrada'
        ausente.push(linha)
      } else if (ficha.faltando.length > 0) {
        linha.ficha = ficha.nome
        linha.faltando = ficha.faltando
        linha.unidades = ficha.unidades
        incompleta.push(linha)
      } else if (ficha.dias_desde_atualizacao !== null && ficha.dias_desde_atualizacao > dias) {
        linha.ficha = ficha.nome
        linha.dias = ficha.dias_desde_atualizacao
        linha.atualizado_em = ficha.atualizado_em
        vencida.push(linha)
      } else {
        linha.ficha = ficha.nome
        linha.unidades = ficha.unidades
        linha.atualizado_em = ficha.atualizado_em
        ok.push(linha)
      }
    }

    // ---- 3. tabela de financiamento (financing_memos), que a Bia lê
    var fin = { total: 0, atualizado_em: '', dias: null, vencida: true, bancos: 0 }
    try {
      var fs = app.findRecordsByFilter('financing_memos', '', '-created', 1, 0)
      if (fs && fs.length) {
        fin.total = 1
        fin.atualizado_em = String(
          fs[0].getString('reference_date') || fs[0].getString('created') || '',
        ).substring(0, 10)
        fin.dias = diasDesde(fs[0].getString('reference_date') || fs[0].getString('created') || '')
        fin.vencida = fin.dias === null || fin.dias > dias
        try {
          var bd = fs[0].getString('banks_data')
          var arrBd = JSON.parse(String(bd || ''))
          if (Object.prototype.toString.call(arrBd) === '[object Array]') fin.bancos = arrBd.length
        } catch (_) {}
      }
    } catch (_) {}

    // ---- 4. o que o Mauro precisa fazer, em ordem de gravidade
    var cobrancas = []
    if (fin.vencida) {
      cobrancas.push({
        gravidade: 'alta',
        item: 'Tabela de financiamento (taxa, entrada, prazo)',
        detalhe: fin.total
          ? 'última referência em ' + fin.atualizado_em + ' (' + fin.dias + ' dias)'
          : 'NUNCA foi cadastrada — a Bia fala de dinheiro sem tabela de banco',
      })
    }
    for (var a = 0; a < ausente.length; a++) {
      cobrancas.push({
        gravidade: 'alta',
        item: ausente[a].codigo + ' — ' + ausente[a].titulo,
        detalhe:
          'sem ficha de lançamento: sem tabela de pagamento, sem preço por unidade, sem condições',
      })
    }
    for (var b = 0; b < incompleta.length; b++) {
      cobrancas.push({
        gravidade: 'media',
        item: incompleta[b].codigo + ' — ' + incompleta[b].titulo,
        detalhe: 'ficha existe mas falta: ' + incompleta[b].faltando.join(', '),
      })
    }
    for (var c = 0; c < vencida.length; c++) {
      cobrancas.push({
        gravidade: 'media',
        item: vencida[c].codigo + ' — ' + vencida[c].titulo,
        detalhe:
          'tabela sem revisão há ' +
          vencida[c].dias +
          ' dias (última: ' +
          vencida[c].atualizado_em +
          ')',
      })
    }

    return e.json(200, {
      ok: true,
      referencia: new Date().toISOString().substring(0, 10),
      prazo_dias: dias,
      resumo: {
        imoveis_lancamento: lms.length,
        fichas_cadastradas: launches.length,
        ausente: ausente.length,
        incompleta: incompleta.length,
        vencida: vencida.length,
        ok: ok.length,
        financiamento_vencido: fin.vencida,
      },
      financiamento: fin,
      cobrancas: cobrancas,
      detalhe: { ausente: ausente, incompleta: incompleta, vencida: vencida, ok: ok },
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})
