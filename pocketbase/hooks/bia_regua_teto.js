// TETO DIÁRIO DA RÉGUA — leitura e ajuste do limite de disparos por dia.
// A régua (cron_bia_persistence.js) lê app_controls key='regua_daily_cap' e usa
// getInt('is_active') como valor numérico do teto. Não existia rota para ajustar.
//
// GET /backend/v1/bia/regua/teto?k=...            -> só mostra o teto efetivo
// GET /backend/v1/bia/regua/teto?k=...&cap=25     -> aplica novo teto
//
// Faixa aceita: 0 a 600. 0 = régua não envia nada (fica pausada só pelo teto).
routerAdd('GET', '/backend/v1/bia/regua/teto', (e) => {
  var q = {}
  try {
    q = e.request.url.query()
  } catch (_) {}
  if (String(q.get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }

  var CAP_PADRAO = 120
  var out = { ok: true, teto_efetivo: CAP_PADRAO, teto_bruto: null, aplicado: null, erro: '' }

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
        'Limite de envios da régua por dia, proteção da qualidade do número. Lido pelo cron_bia_persistence.',
      )
      rec.set('is_active', false)
      $app.saveNoValidate(rec)
    } catch (errNew) {
      out.erro = 'criacao: ' + String(errNew).substring(0, 160)
      return e.json(500, out)
    }
  }

  // valor efetivo hoje
  try {
    var atual = 0
    try {
      atual = rec.getInt('is_active')
    } catch (_) {
      atual = 0
    }
    out.teto_bruto = atual
    out.teto_efetivo = atual > 0 ? atual : CAP_PADRAO
  } catch (_) {}

  var capParam = q.get('cap')
  if (capParam === null || capParam === '') {
    return e.json(200, out)
  }

  var cap = parseInt(String(capParam), 10)
  if (isNaN(cap) || cap < 0 || cap > 600) {
    out.erro = 'cap deve ser numero entre 0 e 600'
    return e.json(400, out)
  }

  var anterior = out.teto_efetivo
  try {
    // is_active é campo bool na coleção; o cron lê como inteiro.
    // Gravação direta em SQL evita a normalização para 0/1.
    $app
      .db()
      .newQuery('UPDATE app_controls SET is_active = {:v}, updated = {:u} WHERE key = {:k}')
      .bind({ v: cap, u: new Date().toISOString().replace('T', ' '), k: 'regua_daily_cap' })
      .execute()

    var conf = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    var lido = 0
    try {
      lido = conf.getInt('is_active')
    } catch (_) {
      lido = 0
    }
    out.aplicado = lido
    out.teto_bruto = lido
    out.teto_efetivo = lido > 0 ? lido : CAP_PADRAO
    if (lido !== cap) {
      out.erro = 'gravou mas releitura divergiu (lido=' + lido + ', pedido=' + cap + ')'
    }
  } catch (errUp) {
    out.erro = 'update: ' + String(errUp).substring(0, 200)
    return e.json(500, out)
  }

  // auditoria
  try {
    var logsCol = $app.findCollectionByNameOrId('system_logs')
    var lg = new Record(logsCol)
    lg.set('type', 'regua_teto_alterado')
    lg.set('message', 'Teto diário da régua alterado de ' + anterior + ' para ' + out.teto_efetivo)
    lg.set(
      'details',
      JSON.stringify({ de: anterior, para: out.teto_efetivo, key: 'regua_daily_cap' }),
    )
    $app.saveNoValidate(lg)
  } catch (_) {}

  return e.json(200, out)
})
