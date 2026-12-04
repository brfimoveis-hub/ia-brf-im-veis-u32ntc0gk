// RELATÓRIO DE TABELAS — o que está faltando e o que envelheceu
//
// GET /backend/v1/bia/tabelas/mensal?k=brf-analista-2026[&dias=35]
//
// Incumbência dada pelo Mauro em 04/12/2026: organizar todo mês as tabelas de
// todos os lançamentos e cobrar quando alguma estiver faltando ou desatualizada.
//
// Classifica cada imóvel de lançamento em:
//   AUSENTE    — sem ficha em `launches`
//   INCOMPLETA — ficha existe, mas falta tabela de pagamento / unidades / descrição
//   VENCIDA    — completa, mas sem revisão há mais de N dias
//   OK         — completa e no prazo
//
// O vínculo ficha↔imóvel é GRAVADO em launches.property_code (04/12/2026):
// casar por nome dava falso negativo no SKY (44 unidades e aparecia como
// "sem ficha", porque "florianópolis" não estava no título do LM347) e falso
// positivo no Vistage (cruzava com LM265, LM289 e LM296, que não são ele).
// O nome fica só como último recurso, para ficha sem código.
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

    // ---- 1. fichas de lançamento existentes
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
      var codigoFicha = ''
      try {
        codigoFicha = String(l.getString('property_code') || '').trim()
      } catch (_) {
        codigoFicha = ''
      }

      fichas.push({
        nome: nome,
        nome_norm: norm(nome),
        codigo: codigoFicha,
        status_publicacao: String(l.getString('status') || ''),
        unidades: nU,
        chars_tabela: pt.length,
        chars_descricao: desc.length,
        chars_diferenciais: dif.length,
        faltando: faltando,
        atualizado_em: atualizado.substring(0, 10),
        dias_desde_atualizacao: diasDesde(atualizado),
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

      // vínculo gravado tem prioridade absoluta
      var ficha = null
      for (var k = 0; k < fichas.length; k++) {
        if (fichas[k].codigo && fichas[k].codigo === codigo) {
          ficha = fichas[k]
          break
        }
      }
      // último recurso: ficha SEM código, comparando por nome
      if (!ficha) {
        for (var k2 = 0; k2 < fichas.length; k2++) {
          if (fichas[k2].codigo) continue
          var fn = fichas[k2].nome_norm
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
            ficha = fichas[k2]
            break
          }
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

    // ---- 3. tabela de financiamento (robô diário das 04:30)
    var fin = { total: 0, atualizado_em: '', dias: null, vencida: true, bancos: 0 }
    try {
      var fs = app.findRecordsByFilter('financing_memos', '', '-created', 1, 0)
      if (fs && fs.length) {
        fin.total = 1
        var refFin = String(fs[0].getString('reference_date') || fs[0].getString('created') || '')
        fin.atualizado_em = refFin.substring(0, 10)
        fin.dias = diasDesde(refFin)
        fin.vencida = fin.dias === null || fin.dias > dias
        // banks_data é gravado com JSON.stringify: getString + JSON.parse
        try {
          var arrBd = JSON.parse(String(fs[0].getString('banks_data') || ''))
          if (Object.prototype.toString.call(arrBd) === '[object Array]') fin.bancos = arrBd.length
        } catch (_) {}
      }
    } catch (_) {}

    // ---- 4. cobranças em ordem de gravidade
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
