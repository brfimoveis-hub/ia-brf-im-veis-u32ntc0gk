// ===========================================================================
// PROVA T6 — como a JSVM desta instância carrega módulos CommonJS (correção
// 15/12 da régua 12-A: "GoError: Invalid module" no require da ponte).
// O cron roda TODO MINUTO, executa 3 require de teste e grava O RESULTADO CRU
// em system_logs type='bia_t6_prova' (idempotente: 1 registro, depois sai).
// O arquivo é REMOVIDO depois da prova — não faz parte do produto.
// ===========================================================================
cronAdd('bia_t6_prova', '* * * * *', function () {
  try {
    var jaOk = null
    try {
      jaOk = $app.findFirstRecordByFilter('system_logs', "type = 'bia_t6_prova'")
    } catch (_) {}
    if (jaOk) return

    var resultado = { a: '', b: '', c: '' }

    // Teste A: require de arquivo pequeno SEM module.exports
    try {
      var a = require('${__hooks}/bia_t6_dummy.js'.replace('${__hooks}', __hooks))
      resultado.a = 'ok:' + typeof a
    } catch (eA) {
      resultado.a = 'erro:' + String(eA).substring(0, 120)
    }

    // Teste B: require de arquivo pequeno COM module.exports = { fn }
    try {
      var b = require(`${__hooks}/regua_12a_handler.js`)
      resultado.b = 'ok:' + typeof (b && b.__regua12AHandler)
    } catch (eB) {
      resultado.b = 'erro:' + String(eB).substring(0, 120)
    }

    // Teste C: require do arquivo grande original (o que falha na ponte)
    try {
      var c = require(`${__hooks}/cron_bia_persistence.js`)
      resultado.c = 'ok:' + typeof (c && c.__regua12AHandler)
    } catch (eC) {
      resultado.c = 'erro:' + String(eC).substring(0, 120)
    }

    var colLog = $app.findCollectionByNameOrId('system_logs')
    var lg = new Record(colLog)
    lg.set('type', 'bia_t6_prova')
    lg.set('message', 'prova')
    lg.set('details', 'A=' + resultado.a + ' | B=' + resultado.b + ' | C=' + resultado.c)
    lg.set('payload', JSON.stringify(resultado))
    $app.saveNoValidate(lg)
    console.log('[T6] prova de require gravada: ' + JSON.stringify(resultado))
  } catch (fatal) {
    console.log('[T6] ERRO: ' + String(fatal).substring(0, 300))
  }
})
