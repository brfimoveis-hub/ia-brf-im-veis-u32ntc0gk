// ============================================================
// BIA PEDE AJUDA AO MAURO (v0.0.1540)
// Quando a Bia admite que não sabe a resposta (promete confirmar,
// "vou verificar", "não tenho essa informação"), ninguém ficava
// sabendo: a promessa morria ali. Este hook transforma a promessa
// em um aviso REAL ao Mauro no WhatsApp, com o contexto da conversa.
// Handler autocontido (o Skip não compartilha escopo entre handlers).
// ============================================================
onRecordAfterCreateSuccess((e) => {
  try {
    var rec = e.record
    if (!rec) return e.next()
    if (rec.getString('sender') !== 'ai') return e.next()

    var content = rec.getString('content') || ''
    if (!content) return e.next()
    var customerId = rec.getString('customer_id') || ''
    if (!customerId) return e.next()

    // A Bia prometeu confirmar / admitiu não saber?
    var pedidoPadrao =
      /(vou confirmar|preciso confirmar|deixa eu confirmar|vou verificar|vou checar|tenho que confirmar|n[aã]o tenho essa informa[cç][aã]o|n[aã]o tenho esse dado|n[aã]o tenho acesso a essa informa[cç][aã]o|n[aã]o consigo confirmar|confirmar (?:com|junto ao) (?:o )?corretor|retorno (?:com|assim que)|te retorno|posso confirmar e te retorno)/i
    if (!pedidoPadrao.test(content)) return e.next()

    // Cliente
    var customer = null
    try {
      customer = $app.findRecordById('customers', customerId)
    } catch (_) {
      return e.next()
    }

    var phoneDigits = (customer.getString('phone') || '').replace(/\D/g, '')

    // GUARDA: nunca notificar sobre o próprio Mauro
    if (
      phoneDigits === '5548999728050' ||
      phoneDigits.endsWith('48999728050') ||
      phoneDigits.endsWith('999728050')
    ) {
      console.log('[BIA_AJUDA] Ignorado: conversa é com o próprio Mauro.')
      return e.next()
    }

    // Dedup: no máximo 1 aviso por cliente a cada 4 horas
    try {
      // Dedup por comparação de data em JS (o filtro com 'created >=' em
      // string falha no PocketBase: "could not convert created >= ...").
      var limiteMs = Date.now() - 4 * 3600 * 1000
      var recentes = $app.findRecordsByFilter(
        'system_logs',
        "type = 'bia_pediu_ajuda'",
        '-created',
        20,
        0,
      )
      for (var i = 0; i < recentes.length; i++) {
        var det = String(recentes[i].getString('details') || '')
        if (det.indexOf(customerId) === -1) continue
        var quandoMs = new Date(recentes[i].getString('created')).getTime()
        if (quandoMs > limiteMs) {
          console.log('[BIA_AJUDA] Aviso recente já enviado para ' + customerId + ' — dedup.')
          return e.next()
        }
      }
    } catch (dedupErr) {
      console.warn('[BIA_AJUDA] Falha na dedup: ' + String(dedupErr))
    }

    // Credenciais do WhatsApp oficial
    var metaToken = ''
    var metaPhoneId = ''
    var appSecret = ''
    try {
      var users = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
        '',
        1,
        0,
      )
      if (users.length) {
        metaToken = users[0].getString('meta_whatsapp_access_token')
        metaPhoneId = users[0].getString('meta_whatsapp_phone_number_id')
        appSecret = (users[0].getString('meta_app_secret') || '').trim()
        if (!appSecret) appSecret = (users[0].getString('meta_instagram_app_secret') || '').trim()
      }
    } catch (_) {}
    if (!appSecret) {
      try {
        appSecret = String($os.getenv('META_APP_SECRET') || '').trim()
      } catch (_) {}
    }

    // Histórico recente para dar contexto ao Mauro
    var linhas = []
    try {
      var hist = $app.findRecordsByFilter(
        'conversations',
        'customer_id = {:cid}',
        '-created',
        8,
        0,
        { cid: customerId },
      )
      for (var h = hist.length - 1; h >= 0; h--) {
        var quem = hist[h].getString('sender') === 'ai' ? 'Bia' : 'Cliente'
        linhas.push(quem + ': ' + (hist[h].getString('content') || '').substring(0, 150))
      }
    } catch (histErr) {}

    var nome = customer.getString('name') || 'Cliente'
    var texto =
      '*🙋 A Bia precisa da sua resposta*\n\n' +
      '*Cliente:* ' +
      nome +
      ' (' +
      phoneDigits +
      ')\n\n' +
      '*A Bia prometeu confirmar isto:*\n"' +
      content.substring(0, 300) +
      '"\n\n' +
      '*Conversa recente:*\n' +
      linhas.join('\n').substring(0, 900) +
      '\n\nResponda o cliente por aqui ou me diga a informação que eu repasso.'

    var enviado = false
    if (metaToken && metaPhoneId) {
      try {
        var proof = appSecret
          ? '?appsecret_proof=' + $security.hs256(String(metaToken), appSecret)
          : ''
        var res = $http.send({
          url: 'https://graph.facebook.com/v21.0/' + metaPhoneId + '/messages' + proof,
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + metaToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: '5548999728050',
            type: 'text',
            text: { body: texto },
          }),
          timeout: 15,
        })
        enviado = !!(res && res.statusCode >= 200 && res.statusCode < 300)
        console.log('[BIA_AJUDA] Aviso ao Mauro enviado=' + enviado)
      } catch (sendErr) {
        console.warn('[BIA_AJUDA] Falha ao enviar ao Mauro: ' + String(sendErr))
      }
    }

    // Registro de auditoria (também serve de base para a dedup)
    try {
      var logsCol = $app.findCollectionByNameOrId('system_logs')
      var log = new Record(logsCol)
      log.set('user_id', customer.getString('user_id') || '')
      log.set('type', 'bia_pediu_ajuda')
      log.set(
        'message',
        enviado
          ? 'Bia sem resposta: Mauro avisado no WhatsApp para ' + nome
          : 'Bia sem resposta: falha ao avisar Mauro para ' + nome,
      )
      log.set(
        'details',
        JSON.stringify({
          customer_id: customerId,
          customer_name: nome,
          customer_phone: phoneDigits,
          sent_to_mauro: enviado,
          bia_message: content.substring(0, 300),
        }),
      )
      $app.saveNoValidate(log)
    } catch (logErr) {
      console.warn('[BIA_AJUDA] Erro ao gravar log: ' + String(logErr))
    }
  } catch (outerErr) {
    console.warn('[BIA_AJUDA] Erro seguro: ' + String(outerErr))
  }
  return e.next()
}, 'conversations')
