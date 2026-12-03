// TETO DIÁRIO DA RÉGUA — leitura e ajuste do limite de disparos por dia.
//
// A régua (cron_bia_persistence.js) lê app_controls key='regua_daily_cap'.
// IMPORTANTE (03/12/2026): o campo is_active da coleção é BOOL. Gravar 25 nele
// virava 0/false e o teto era sempre ignorado (só existia o padrão 120).
// Por isso o valor numérico vive em metadata.cap, campo JSON que aceita número.
// is_active fica true sempre que houver teto configurado.
//
// GET /backend/v1/bia/regua/teto?k=...            -> só mostra o teto efetivo
// GET /backend/v1/bia/regua/teto?k=...&cap=25     -> aplica novo teto
//
// Faixa aceita: 1 a 600. Para parar a régua use /backend/v1/regua/toggle.
// Escrito sem funções aninhadas de propósito: o JSVM roda por callback e
// qualquer exceção aqui derrubava a requisição com Bad Gateway.

routerAdd('GET', '/backend/v1/bia/regua/teto', (e) => {
  var out = { ok: true, teto_efetivo: 120, teto_configurado: null, aplicado: null, erro: '' }

  try {
    var chave = ''
    var capParam = null
    try {
      chave = String(e.request.url.query().get('k') || '')
      capParam = e.request.url.query().get('cap')
    } catch (_) {
      chave = ''
    }
    if (chave !== 'brf-analista-2026') {
      return e.json(403, { erro: 'chave invalida' })
    }

    // ---- leitura do registro de controle ----
    var rec = null
    try {
      rec = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    } catch (_) {
      rec = null
    }

    if (rec === null) {
      try {
        var col = $app.findCollectionByNameOrId('app_controls')
        rec = new Record(col)
        rec.set('key', 'regua_daily_cap')
        rec.set('name', 'Teto diario de disparos da regua')
        rec.set(
          'description',
          'Limite de envios da regua por dia. Lido pelo cron_bia_persistence em metadata.cap.',
        )
        rec.set('is_active', true)
        rec.set('metadata', { cap: 120 })
        $app.saveNoValidate(rec)
      } catch (errNew) {
        out.erro = 'criacao: ' + String(errNew).substring(0, 200)
        return e.json(200, out)
      }
    }

    // ---- valor configurado hoje ----
    var capAtual = null
    try {
      var meta = rec.get('metadata')
      if (typeof meta === 'string' && meta) {
        meta = JSON.parse(meta)
      }
      if (meta && meta.cap !== undefined && meta.cap !== null && meta.cap !== '') {
        var vAtual = parseInt(String(meta.cap), 10)
        if (!isNaN(vAtual) && vAtual > 0) {
          capAtual = vAtual
        }
      }
    } catch (_) {
      capAtual = null
    }

    out.teto_configurado = capAtual
    out.teto_efetivo = capAtual === null ? 120 : capAtual

    if (capParam === null || capParam === '' || capParam === undefined) {
      return e.json(200, out)
    }

    // ---- aplicação ----
    var cap = parseInt(String(capParam), 10)
    if (isNaN(cap) || cap < 1 || cap > 600) {
      out.erro = 'cap deve ser numero entre 1 e 600'
      return e.json(200, out)
    }

    var anterior = out.teto_efetivo
    try {
      rec.set('metadata', { cap: cap, definido_em: new Date().toISOString() })
      rec.set('is_active', true)
      $app.saveNoValidate(rec)
    } catch (errUp) {
      out.erro = 'update: ' + String(errUp).substring(0, 200)
      return e.json(200, out)
    }

    // ---- releitura independente ----
    var lido = null
    try {
      var conf = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
      var meta2 = conf.get('metadata')
      if (typeof meta2 === 'string' && meta2) {
        meta2 = JSON.parse(meta2)
      }
      if (meta2 && meta2.cap !== undefined && meta2.cap !== null && meta2.cap !== '') {
        var v2 = parseInt(String(meta2.cap), 10)
        if (!isNaN(v2) && v2 > 0) {
          lido = v2
        }
      }
    } catch (_) {
      lido = null
    }

    out.aplicado = lido
    out.teto_configurado = lido
    out.teto_efetivo = lido === null ? 120 : lido
    if (lido !== cap) {
      out.erro = 'gravou mas releitura divergiu (lido=' + lido + ', pedido=' + cap + ')'
    }

    // ---- auditoria ----
    try {
      var logsCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'regua_teto_alterado')
      lg.set(
        'message',
        'Teto diario da regua alterado de ' + anterior + ' para ' + out.teto_efetivo,
      )
      lg.set(
        'details',
        JSON.stringify({ de: anterior, para: out.teto_efetivo, campo: 'metadata.cap' }),
      )
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})

// SONDA DE DEPLOY — caminho novo, responde a versao do arquivo em producao.
routerAdd('GET', '/backend/v1/bia/regua/teto/probe', (e) => {
  return e.json(200, {
    ok: true,
    arquivo: 'bia_regua_teto.js',
    versao: 'v3-sem-funcao-aninhada',
    faixa_aceita: '1 a 600',
    quando: new Date().toISOString(),
  })
})
