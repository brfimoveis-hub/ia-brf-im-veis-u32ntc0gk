// ===========================================================================
// PROVA T5 ("quanto custa o AP317?") via motor real — cron de 1 minuto com
// idempotência no corpo (padrão já provado neste projeto).
//
// Fluxo (cada minuto):
//   1. já existe system_logs type='bia_t5_prova' message='ok'? -> nada a fazer
//   2. não existe log 'enviado'? -> grava a fala do cliente TESTE-SEGURANCA
//      (mesmo cliente do T4) e registra system_logs message='enviado'
//   3. existe 'enviado'? -> procura resposta sender='ai' posterior; achou,
//      grava system_logs message='ok' com a resposta CRUA em payload/details
//
// A resposta fica em system_logs (type='bia_t5_prova') para prova crua.
// O arquivo é REMOVIDO depois da prova — não faz parte do produto.
// ===========================================================================
cronAdd('bia_t5_prova', '* * * * *', function () {
  try {
    var jaOk = null
    try {
      jaOk = $app.findFirstRecordByFilter('system_logs', "type = 'bia_t5_prova' && message = 'ok'")
    } catch (_) {}
    if (jaOk) return

    var clienteId = 'eksstgu1961fge7' // TESTE-SEGURANCA (mesmo cliente do T4)

    var logEnviado = null
    try {
      logEnviado = $app.findFirstRecordByFilter(
        'system_logs',
        "type = 'bia_t5_prova' && message = 'enviado'",
      )
    } catch (_) {}

    // -------- passo 2: enviar a fala do cliente --------
    if (!logEnviado) {
      var colConv = $app.findCollectionByNameOrId('conversations')
      var cv = new Record(colConv)
      cv.set('customer_id', clienteId)
      cv.set('content', 'quanto custa o AP317?')
      cv.set('sender', 'customer')
      cv.set('channel', 'whatsapp')
      $app.saveNoValidate(cv)

      var colLog = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(colLog)
      lg.set('type', 'bia_t5_prova')
      lg.set('message', 'enviado')
      lg.set('details', 'conversa=' + cv.id)
      $app.saveNoValidate(lg)
      console.log('[T5] fala gravada: conversa=' + cv.id)
      return
    }

    // -------- passo 3: colher a resposta crua --------
    var convId = String(logEnviado.getString('details') || '').replace('conversa=', '')
    var baseCv = null
    try {
      baseCv = $app.findRecordById('conversations', convId)
    } catch (_) {}
    if (!baseCv) {
      console.log('[T5] conversa original nao encontrada: ' + convId)
      return
    }
    var criadaEm = String(baseCv.getString('created') || '')
    var rsP = $app.findRecordsByFilter(
      'conversations',
      'customer_id = {:c} && sender = {:s}',
      '-created',
      5,
      0,
      { c: clienteId, s: 'ai' },
    )
    var resposta = null
    for (var j = 0; j < (rsP ? rsP.length : 0); j++) {
      if (String(rsP[j].getString('created') || '') > criadaEm) {
        resposta = String(rsP[j].getString('content') || '')
        break
      }
    }
    if (!resposta) {
      console.log('[T5] resposta ainda nao chegou (aguardando proximo minuto)')
      return
    }

    var colLog2 = $app.findCollectionByNameOrId('system_logs')
    var lg2 = new Record(colLog2)
    lg2.set('type', 'bia_t5_prova')
    lg2.set('message', 'ok')
    lg2.set('details', resposta.substring(0, 1900))
    lg2.set('payload', {
      pergunta: 'quanto custa o AP317?',
      conversa_id: convId,
      cliente: clienteId,
      resposta_crua: resposta.substring(0, 1900),
    })
    $app.saveNoValidate(lg2)
    console.log('[T5] OK resposta crua registrada em system_logs')
  } catch (fatal) {
    console.log('[T5] ERRO: ' + String(fatal).substring(0, 300))
  }
})
