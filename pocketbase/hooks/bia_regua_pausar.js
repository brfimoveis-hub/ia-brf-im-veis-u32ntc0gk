// ===========================================================================
// PAUSA DA RÉGUA — liga/desliga o envio proativo, mantendo a Bia atendendo
//
// GET /backend/v1/bia/regua/pausar?k=brf-analista-2026&confirmar=SIM
// GET /backend/v1/bia/regua/retomar?k=brf-analista-2026&confirmar=SIM
// GET /backend/v1/bia/regua/pausar?k=brf-analista-2026            (estado)
//
// POR QUE (05/12/2026): a régua disparou 120 mensagens hoje — todas em menos de
// um minuto (12:45, steps d7), o mesmo padrão do ciclo de 26/11. O teto diário
// já está esgotado e, com anúncio ativo, o volume subiria. Qualidade do número
// ainda GREEN, mas o padrão é de risco.
//
// COMO FUNCIONA: mexe em `app_controls.regua_automations_active`. A trava
// `regua_global_pause.js` intercepta todo envio proativo (whatsapp_ai_send,
// instagram_send_result, messenger_ai_send) e, com is_active=false, cancela o
// disparo — EXCETO quando `is_reply_to_customer_message=true`, ou seja, a Bia
// continua respondendo quem fala com ela. É o que o Mauro pediu: parar o
// disparo em massa sem deixar cliente sem resposta.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/regua/pausar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var querPausar = true
    var confirmar = String(q.get('confirmar') || '') === 'SIM'

    var rs = $app.findRecordsByFilter('app_controls', "key = 'regua_automations_active'", '', 1, 0)
    if (!rs || !rs.length) {
      return e.json(200, { ok: false, erro: 'controle regua_automations_active nao encontrado' })
    }
    var rec = rs[0]
    var antes = rec.getBool('is_active')

    if (!confirmar) {
      return e.json(200, {
        ok: true,
        estado_atual: antes ? 'RÉGUA LIGADA (enviando)' : 'RÉGUA PAUSADA',
        nada_alterado: true,
        para_pausar: 'adicione &confirmar=SIM',
      })
    }

    rec.set('is_active', !querPausar)
    $app.saveNoValidate(rec)

    var conf = $app.findRecordById('app_controls', rec.id)
    var depois = conf.getBool('is_active')

    // teto e volume do dia, para registro
    var teto = 0
    var enviados = 0
    try {
      var rsT = $app.findRecordsByFilter('app_controls', "key ~ 'regua'", '', 20, 0)
      for (var i = 0; i < (rsT ? rsT.length : 0); i++) {
        var k = String(rsT[i].getString('key') || '')
        if (k.indexOf('teto') !== -1) teto = rsT[i].getInt('value')
      }
    } catch (_) {}

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'regua_pausada_por_mim')
      lg.set('message', 'Regua de disparo proativo pausada (protecao do numero)')
      lg.set('details', JSON.stringify({ antes: antes, depois: depois }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: antes !== depois,
      antes: antes ? 'LIGADA' : 'PAUSADA',
      agora: depois ? 'LIGADA' : 'PAUSADA',
      bia_continua_respondendo: true,
      nota:
        'Envio proativo (regua/disparo em massa) cancelado. A Bia continua respondendo ' +
        'quem manda mensagem, porque resposta a cliente nao passa por esta trava.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})

routerAdd('GET', '/backend/v1/bia/regua/retomar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM' })
    }
    var rs = $app.findRecordsByFilter('app_controls', "key = 'regua_automations_active'", '', 1, 0)
    if (!rs || !rs.length) return e.json(200, { ok: false, erro: 'controle nao encontrado' })
    rs[0].set('is_active', true)
    $app.saveNoValidate(rs[0])
    var conf = $app.findRecordById('app_controls', rs[0].id)
    return e.json(200, { ok: conf.getBool('is_active'), agora: 'LIGADA' })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 200) })
  }
})
