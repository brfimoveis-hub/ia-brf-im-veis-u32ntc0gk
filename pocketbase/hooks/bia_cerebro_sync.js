/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// ALIMENTA O CÉREBRO DA BIA a partir do que JÁ existe no banco
// Rota: GET /backend/v1/bia/cerebro/sincronizar?k=brf-analista-2026&aplicar=SIM
//
// Junta três fontes que já estão no banco, sem inventar nada:
//   - `tabelas_lancamento`  -> tabela vigente, referência, disponibilidade
//   - `launches`            -> condições, descrição, argumentos, avisos
//   - `properties`          -> imóveis de terceiros (código, preço, bairro)
//
// Escreve uma linha por lançamento na coleção `bia_cerebro`. Idempotente:
// rodar duas vezes atualiza a mesma linha (por `slug`), não duplica.
//
// SEGURANÇA: só grava com `aplicar=SIM`. Sem isso, mostra o que faria.
// JSVM: tudo dentro do callback; sem toFixed/toLocaleString; sem require.
// ============================================================================

function _brlCerebro(v) {
  var n = Number(v)
  if (!isFinite(n) || n <= 0) return ''
  var s = String(Math.round(n))
  var out = ''
  var c = 0
  for (var i = s.length - 1; i >= 0; i--) {
    out = s.charAt(i) + out
    c = c + 1
    if (c % 3 === 0 && i > 0) out = '.' + out
  }
  return 'R$ ' + out + ',00'
}

routerAdd('GET', '/backend/v1/bia/cerebro/sincronizar', (e) => {
  var out = { ok: false, linhas: [], avisos: [] }
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '').toUpperCase() === 'SIM'

    // ---------------------------------------------------- tabelas vigentes
    var tabPorSlug = {}
    try {
      var tabs = $app.findRecordsByFilter(
        'tabelas_lancamento',
        "id != ''",
        '-atualizado_em',
        100,
        0,
      )
      for (var t = 0; t < (tabs ? tabs.length : 0); t++) {
        var tr = tabs[t]
        var slugT = String(tr.getString('slug') || '')
        if (!slugT) continue
        tabPorSlug[slugT] = {
          referencia: String(tr.getString('referencia') || ''),
          unidades: tr.get('unidades'),
          disponiveis: tr.get('disponiveis'),
          reservadas: tr.get('reservadas'),
          conteudo: String(tr.getString('conteudo') || ''),
        }
      }
    } catch (errT) {
      out.avisos.push('tabelas_lancamento: ' + String(errT).substring(0, 160))
    }

    // ------------------------------------------------------------ lançamentos
    var lancamentos = []
    try {
      lancamentos = $app.findRecordsByFilter('launches', "id != ''", '-updated', 100, 0) || []
    } catch (errL) {
      out.avisos.push('launches: ' + String(errL).substring(0, 160))
    }

    var col = null
    try {
      col = $app.findCollectionByNameOrId('bia_cerebro')
    } catch (_) {
      col = null
    }
    if (!col) {
      return e.json(200, {
        ok: false,
        erro: 'colecao bia_cerebro nao existe — a migration 1763000301 precisa ser aplicada',
        avisos: out.avisos,
      })
    }

    for (var i = 0; i < lancamentos.length; i++) {
      var L = lancamentos[i]
      var slug = String(L.getString('slug') || '')
      if (!slug) continue
      var tab = tabPorSlug[slug] || null

      var unidades = L.get('units')
      var qtdUnid = 0
      try {
        var arrU = typeof unidades === 'string' ? JSON.parse(unidades) : unidades
        if (arrU && arrU.length) qtdUnid = arrU.length
      } catch (_) {}

      var cond = String(L.getString('payment_terms') || '')
      var desc = String(L.getString('description') || '')
      var args = String(L.getString('sales_arguments') || '')
      var avisos = String(L.getString('specific_cadence') || '')

      // resumo curto e honesto: o que existe de fato
      var resumo =
        String(L.getString('enterprise_name') || L.getString('name') || '') +
        ' — ' +
        String(L.getString('location') || '')
      var head = String(L.getString('headline') || '')
      if (head) resumo = resumo + '. ' + head

      var linha = {
        slug: slug,
        empreendimento: String(L.getString('enterprise_name') || L.getString('name') || ''),
        codigo: String(L.getString('property_code') || ''),
        status: String(L.getString('status') || ''),
        resumo: resumo.substring(0, 3000),
        tabela_vigente: tab ? String(tab.referencia) : '',
        condicoes: cond.substring(0, 5000),
        unidades_texto: tab ? String(tab.conteudo).substring(0, 12000) : '',
        argumentos: (desc + '\n\n' + args).substring(0, 12000),
        avisos: avisos.substring(0, 5000),
        precos: {},
        disponibilidade: tab
          ? { unidades: tab.unidades, disponiveis: tab.disponiveis, reservadas: tab.reservadas }
          : { unidades: qtdUnid, disponiveis: null, reservadas: null },
        referencia_tabela: tab ? String(tab.referencia) : '',
        fonte: 'tabelas_lancamento + launches',
      }

      out.linhas.push({
        slug: linha.slug,
        tem_tabela: !!tab,
        tabela: linha.tabela_vigente,
        unidades: linha.disponibilidade.unidades,
        disponiveis: linha.disponibilidade.disponiveis,
      })

      if (!aplicar) continue

      // upsert por slug
      var rec = null
      try {
        var existentes = $app.findRecordsByFilter(
          'bia_cerebro',
          "slug = '" + slug.replace(/'/g, '') + "'",
          '-created',
          1,
          0,
        )
        if (existentes && existentes.length > 0) rec = existentes[0]
      } catch (_) {}

      if (!rec) rec = new Record(col)
      rec.set('slug', linha.slug)
      rec.set('empreendimento', linha.empreendimento)
      rec.set('codigo', linha.codigo)
      rec.set('status', linha.status)
      rec.set('resumo', linha.resumo)
      rec.set('tabela_vigente', linha.tabela_vigente)
      rec.set('condicoes', linha.condicoes)
      rec.set('unidades_texto', linha.unidades_texto)
      rec.set('argumentos', linha.argumentos)
      rec.set('avisos', linha.avisos)
      rec.set('precos', linha.precos)
      rec.set('disponibilidade', linha.disponibilidade)
      rec.set('referencia_tabela', linha.referencia_tabela)
      rec.set('fonte', linha.fonte)
      try {
        rec.set('atualizado_em', new Date().toISOString())
      } catch (_) {}
      try {
        $app.save(rec)
      } catch (errSave) {
        out.avisos.push('salvar ' + slug + ': ' + String(errSave).substring(0, 160))
      }
    }

    out.ok = true
    out.aplicado = aplicar
    out.total_lancamentos = lancamentos.length
    out.com_tabela = out.linhas.filter(function (x) {
      return x.tem_tabela
    }).length
    if (!aplicar) out.nota = 'Somente leitura. Use aplicar=SIM para gravar em bia_cerebro.'
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 400), avisos: out.avisos })
  }
})
