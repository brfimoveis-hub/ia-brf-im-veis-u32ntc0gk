/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// SONDA DE CAPACIDADE DA JSVM — quais funcoes EXISTEM no pod
// Rota: GET /backend/v1/bia/jsvm?k=brf-analista-2026
//
// POR QUE (07/12/2026)
// O padrao que mais derrubou este projeto foi usar funcao que nao existe na
// JSVM do Skip (toLocaleString, toFixed, require('crypto')). O erro estoura em
// runtime e, quando cai num `catch (_) {}`, a falha fica invisivel por semanas.
// Em vez de supor, esta rota MEDE cada funcao e devolve o veredito.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/jsvm', (e) => {
  var q = e.request.url.query()
  if (String(q.get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { ok: false, erro: 'chave invalida' })
  }

  var testes = []
  function t(nome, fn) {
    var r = { nome: nome, existe: false, resultado: '', erro: '' }
    try {
      r.resultado = String(fn())
      r.existe = true
    } catch (err) {
      r.erro = String(err).substring(0, 140)
    }
    testes.push(r)
  }

  // as que ja quebraram o motor
  t('Number.toLocaleString', function () {
    return (1234567.89).toLocaleString('pt-BR')
  })
  t('Number.toFixed', function () {
    return (1234.567).toFixed(2)
  })
  t('Date.toLocaleString', function () {
    return new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  })
  t('Date.toISOString', function () {
    return new Date().toISOString()
  })
  t("require('crypto')", function () {
    var c = require('crypto')
    return typeof c
  })
  t('Buffer.from', function () {
    return Buffer.from('teste').toString('utf8')
  })
  t('Object.keys', function () {
    return Object.keys({ a: 1, b: 2 }).join(',')
  })
  t('JSON.stringify', function () {
    return JSON.stringify({ a: 1 })
  })
  t('Array.filter', function () {
    return [1, 2, 3].filter(function (x) {
      return x > 1
    }).length
  })
  t('Array.map', function () {
    return [1, 2]
      .map(function (x) {
        return x * 2
      })
      .join(',')
  })
  t('String.padStart', function () {
    return '7'.padStart(3, '0')
  })
  t('String.repeat', function () {
    return 'a'.repeat(3)
  })
  t('String.normalize', function () {
    return 'ação'.normalize('NFD')
  })
  t('Math.round', function () {
    return Math.round(1.6)
  })
  t('isFinite', function () {
    return isFinite(1)
  })
  t('decodeURIComponent', function () {
    return decodeURIComponent('R%24%2030')
  })
  t('escape', function () {
    return escape('ã')
  })
  t('RegExp com grupo nomeado', function () {
    var m = 'abc'.match(/(?<x>b)/)
    return m ? m.groups.x : 'sem match'
  })
  t('String.matchAll', function () {
    var n = 0
    if (typeof 'aa'.matchAll !== 'function') throw new Error('sem matchAll')
    return 'ok'
  })
  t('Array.from', function () {
    return Array.from([1, 2]).length
  })
  t('new Intl.NumberFormat', function () {
    return new Intl.NumberFormat('pt-BR').format(1234)
  })
  t('$security.hs256', function () {
    return typeof $security.hs256
  })
  t('$os.getenv', function () {
    return typeof $os.getenv
  })

  var quebradas = []
  var funcionam = []
  for (var i = 0; i < testes.length; i++) {
    if (testes[i].existe) funcionam.push(testes[i].nome)
    else quebradas.push({ nome: testes[i].nome, erro: testes[i].erro })
  }

  return e.json(200, {
    ok: quebradas.length === 0,
    total: testes.length,
    funcionam: funcionam,
    NAO_existem: quebradas,
    detalhe: testes,
  })
})
