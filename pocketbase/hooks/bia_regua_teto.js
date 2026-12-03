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
routerAdd('GET', '/backend/v1/bia/regua/teto', (e) => {
  var q = {}
  try {
    q = e.request.url.query()
  } catch (_) {}
  if (String(q.get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var CAP_PADRAO = 120
  var out = { ok: true, teto_efetivo: CAP_PADRAO, teto_configurado: null, aplicado: null, erro: '' }

  function lerCap(rec) {
    if (!rec) return null
    try {
      var meta = rec.get('metadata')
      if (typeof meta === 'string' && meta) meta = JSON.parse(meta)
      if (meta && meta.cap !== undefined && meta.cap !== null && meta.cap !== '') {
        var v = parseInt(String(meta.cap), 10)
        if (!isNaN(v) && v > 0) return v
      }
    } catch (_) {}
    return null
  }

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
      rec.set('name', 'Teto diário de disparos da régua')
      rec.set(
        'description',
        'Limite de envios da régua por dia, proteção da qualidade do número. Lido pelo cron_bia_persistence (metadata.cap).',
      )
      rec.set('is_active', true)
      rec.set('metadata', { cap: CAP_PADRAO })
      $app.saveNoValidate(rec)
    } catch (errNew) {
      out.erro = 'criacao: ' + String(errNew).substring(0, 200)
      return e.json(500, out)
    }
  }

  var atual = lerCap(rec)
  out.teto_configurado = atual
  out.teto_efetivo = atual === null ? CAP_PADRAO : atual

  var capParam = q.get('cap')
  if (capParam === null || capParam === '') {
    return e.json(200, out)
  }

  var cap = parseInt(String(capParam), 10)
  if (isNaN(cap) || cap < 1 || cap > 600) {
    out.erro = 'cap deve ser numero entre 1 e 600'
    return e.json(400, out)
  }

  var anterior = out.teto_efetivo
  try {
    rec.set('metadata', { cap: cap, definido_em: new Date().toISOString() })
    rec.set('is_active', true)
    $app.saveNoValidate(rec)

    var conf = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    var lido = lerCap(conf)
    out.aplicado = lido
    out.teto_configurado = lido
    out.teto_efetivo = lido === null ? CAP_PADRAO : lido
    if (lido !== cap) {
      out.erro = 'gravou mas releitura divergiu (lido=' + lido + ', pedido=' + cap + ')'
    }
  } catch (errUp) {
    out.erro = 'update: ' + String(errUp).substring(0, 200)
    return e.json(500, out)
  }

  try {
    var logsCol = $app.findCollectionByNameOrId('system_logs')
    var lg = new Record(logsCol)
    lg.set('type', 'regua_teto_alterado')
    lg.set('message', 'Teto diário da régua alterado de ' + anterior + ' para ' + out.teto_efetivo)
    lg.set(
      'details',
      JSON.stringify({ de: anterior, para: out.teto_efetivo, campo: 'metadata.cap' }),
    )
    $app.saveNoValidate(lg)
  } catch (_) {}

  return e.json(200, out)
})

// SONDA DE DEPLOY — caminho novo, responde a versao do arquivo em producao.
// Se esta rota responde, os hooks estao subindo; se da 404, a publicacao nao
// levou os hooks e o problema e outro.
routerAdd('GET', '/backend/v1/bia/regua/teto/probe', (e) => {
  return e.json(200, {
    ok: true,
    arquivo: 'bia_regua_teto.js',
    versao: 'v2-metadata-cap',
    faixa_aceita: '1 a 600',
    quando: new Date().toISOString(),
  })
})
