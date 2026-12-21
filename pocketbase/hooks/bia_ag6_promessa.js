// ============================================================================
// AG-6 — PROTOCOLO DE ESCALAÇÃO / PROMESSA DE RETORNO (v0.0.2022)
// ============================================================================
// RECONSTRUÇÃO da promessa de retorno (estava na v0.0.1989, se perdeu na
// reescrita v0.0.2010). ATENÇÃO (prova v0.0.1987/v0.0.2019): a JSVM desta
// instância NÃO aceita require de módulo local em NENHUMA posição
// (GoError: Invalid module) — a lógica vive 100% INLINE no callback do
// motor ai_auto_reply.js (__ag6PromessaRetorno). Este arquivo fica no repo
// SÓ COMO DOCUMENTAÇÃO do contrato e das frases-gatilho; nunca é requerido.
//
// CONTRATO (como implementado inline no motor):
//   __ag6PromessaRetorno({
//     userId:      '<id do user dono>',
//     customer:    <Record|null do customers>,
//     clienteWaId: '<wa_id do cliente>',
//     resposta:    '<texto da resposta da Bia>',
//     propertyId:  '<id do imóvel em foco ou "">',
//     propertyNome:'<título do imóvel em foco ou "">',
//     messageText: '<mensagem do cliente>',
//   })
//
// REGRA: avisa o DONO (WhatsApp) quando a resposta da Bia promete
// verificar/confirmar e retornar. NUNCA pausa a Bia (o cliente segue
// sendo atendido). Dedup de 24h por cliente + trecho. Log bia_promessa_retorno.
// Controle: app_controls.promessa_retorno_dedup.is_active (false desliga).
// ============================================================================

function _ag6Log(app, userId, msg, detalhes) {
  try {
    var col = app.findCollectionByNameOrId('system_logs')
    var rec = new Record(col)
    rec.set('user_id', userId || '')
    rec.set('type', 'bia_promessa_retorno')
    rec.set('message', String(msg || '').substring(0, 500))
    if (detalhes) rec.set('details', String(detalhes).substring(0, 2000))
    app.saveNoValidate(rec)
  } catch (_) {}
}

function _ag6Normaliza(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

// Deteta promessa de retorno na resposta da Bia (frases de verificar/consultar/voltar)
function _ag6DetetaPromessa(resposta) {
  var t = _ag6Normaliza(resposta)
  if (t.length < 12) return null

  // Gatilhos principais — promete VERIFICAR/CONSULTAR e voltar ao cliente
  var padroes = [
    { re: /vou (verificar|confirmar|consultar|checar|conferir)/, peso: 3 },
    { re: /vamos (verificar|confirmar|consultar|checar|conferir)/, peso: 3 },
    { re: /ja vou (ver|conferir|consultar|validar)/, peso: 3 },
    { re: /deixa eu (ver|verificar|confirmar|consultar|conferir)/, peso: 3 },
    { re: /retorna?re? (em breve|com voce|pra voce|para voce|logo|ja)/, peso: 2 },
    { re: /(te|lhe) retorno/, peso: 2 },
    {
      re: /retorno (em breve|com a confirmacao|com o corretor|com a informacao|ja ja|logo)/,
      peso: 2,
    },
    { re: /(me da|me da um|me passa) um (minuto|momento|instante)/, peso: 2 },
    { re: /um (minuto|momento|instantinho)/, peso: 1 },
    { re: /(confirmo|verifico) (e )?(te|lhe)? ?(aviso|retorno|respondo)/, peso: 2 },
    { re: /confirmar com o corretor/, peso: 3 },
    { re: /consultar o corretor/, peso: 3 },
    { re: /conversar com o corretor/, peso: 2 },
    { re: /falar com o corretor/, peso: 2 },
    { re: /perguntar (ao|pro|para o) corretor/, peso: 3 },
    { re: /vou (te|lhe) (avisar|responder|dizer|falar) (em|dentro de|assim que|logo|ja)/, peso: 2 },
  ]

  var soma = 0
  var trecho = ''
  for (var i = 0; i < padroes.length; i++) {
    var m = t.match(padroes[i].re)
    if (m) {
      soma += padroes[i].peso
      if (!trecho) trecho = m[0]
    }
  }

  // Suficiente: soma >= 2 (uma frase forte de 3 dispara sozinha)
  if (soma < 2) return null

  // Recorte legível do trecho (para a msg do dono)
  var idx = resposta.toLowerCase().indexOf(trecho)
  if (idx >= 0) {
    var ini = Math.max(0, idx - 40)
    var fim = Math.min(resposta.length, idx + trecho.length + 60)
    return resposta.substring(ini, fim).replace(/\s+/g, ' ').trim()
  }
  return String(resposta).substring(0, 80).trim()
}

// Chave de dedup de 24h
function _ag6ChaveDedup(app, userId, clienteWaId, trecho) {
  var chave = 'promessa_retorno_' + String(clienteWaId || '').replace(/\W/g, '')
  try {
    var col = app.findCollectionByNameOrId('app_controls')
    var rec = new Record(col)
    rec.set('key', chave)
    rec.set('name', 'Promessa de retorno — dedup 24h')
    rec.set('description', 'Auto: ultima promessa avisada ao dono para este cliente (24h).')
    rec.set('value', new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z')
    rec.set('is_active', true)
    try {
      var velho = app.findFirstRecordByFilter('app_controls', 'key = {:k}', { k: chave })
      if (velho) {
        var last = new Date(String(velho.getString('value') || '').replace(' ', 'T')).getTime()
        if (!isNaN(last) && Date.now() - last < 24 * 3600 * 1000) return false // ainda na janela
        velho.set('value', rec.getString('value'))
        app.saveNoValidate(velho)
        return true
      }
    } catch (_) {}
    app.saveNoValidate(rec)
    return true
  } catch (_) {
    return false
  }
}

// Envia a msg ao dono (mesma porta do envio — respeita o formato v0.0.2019)
function _ag6EnviarWhatsApp(http, token, phoneId, secret, para, msg) {
  try {
    var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages?access_token=' + token
    if (secret) {
      var crypto = require('crypto')
      var ts = Math.floor(Date.now() / 1000)
      var hmac = crypto.createHmac('sha256', secret)
      hmac.update(ts + para + msg)
      var proof = hmac.digest('hex')
      url = url + '&appsecret_proof=' + proof
    }
    var res = http.send({
      url: url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: para,
        type: 'text',
        text: { body: msg },
      }),
      timeout: 30,
    })
    var st = res && res.statusCode ? res.statusCode : 0
    if (st !== 200) {
      var corpo = res && res.raw ? String(res.raw).substring(0, 300) : ''
      return { ok: false, status: st, motivo: corpo }
    }
    return { ok: true, status: st }
  } catch (err) {
    return { ok: false, status: 0, motivo: String(err).substring(0, 200) }
  }
}

function _ag6GravarPromessa(app, userId, customer, meta, trecho) {
  try {
    var col = app.findCollectionByNameOrId('system_logs')
    var rec = new Record(col)
    rec.set('user_id', userId || '')
    rec.set('type', 'bia_promessa_retorno')
    rec.set('message', 'Promessa: ' + trecho)
    var partes = []
    if (customer) partes.push('cliente=' + customer.getString('name'))
    if (meta && meta.property_nome) partes.push('imovel=' + meta.property_nome)
    if (meta && meta.cliente_wa_id) partes.push('wa=' + meta.cliente_wa_id)
    rec.set('details', partes.join(' | ').substring(0, 2000))
    app.saveNoValidate(rec)
  } catch (_) {}
}

// Ponto de entrada — chamado pelo motor APÓS o envio da resposta ao cliente
function avisarPromessaDeRetorno(app, p) {
  var userId = p.userId || ''
  try {
    // 1) Controle global desligado?
    var ctrl = null
    try {
      ctrl = app.findFirstRecordByFilter('app_controls', "key = 'promessa_retorno_dedup'")
    } catch (_) {}
    if (!ctrl || !ctrl.getBool('is_active')) {
      return { disparado: false, motivo: 'desligado' }
    }

    // 2) Deteta promessa na resposta
    var trecho = _ag6DetetaPromessa(p.resposta || '')
    if (!trecho) return { disparado: false, motivo: 'sem_promessa' }

    // 3) Dedup de 24h por cliente
    if (!_ag6ChaveDedup(app, userId, p.clienteWaId || '', trecho)) {
      return { disparado: false, motivo: 'dedup_24h' }
    }

    // 4) Credenciais do envio — MESMA FONTE do caminho IG (v0.0.2018)
    var user = null
    try {
      user = app.findRecordById('users', userId)
    } catch (_) {}
    if (!user) {
      // Fallback: primeiro user com porta WhatsApp viva (regra v0.0.2017)
      var users = app.findRecordsByFilter(
        'users',
        "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
        '-created',
        1,
        0,
      )
      if (users.length > 0) user = users[0]
    }
    if (!user) {
      _ag6Log(app, userId, '[AG6] sem user com porta WhatsApp viva', trecho)
      return { disparado: false, motivo: 'sem_user' }
    }
    var token = user.getString('meta_whatsapp_access_token') || ''
    var phoneId = user.getString('meta_whatsapp_phone_number_id') || ''
    var secret =
      user.getString('meta_app_secret') || user.getString('meta_instagram_app_secret') || ''
    if (!token || !phoneId) {
      _ag6Log(app, userId, '[AG6] sem token/phone_id do WhatsApp', trecho)
      return { disparado: false, motivo: 'sem_credenciais' }
    }

    // 5) Número do dono (prioridade: meta do motor → admin do user)
    var meta = p.meta || {}
    var donoWa = (meta && meta.dono_wa_id) || user.getString('meta_whatsapp_admin_number') || ''
    if (!donoWa) {
      _ag6Log(app, userId, '[AG6] sem número do dono para avisar', trecho)
      return { disparado: false, motivo: 'sem_dono_wa' }
    }

    // 6) Mensagem ao dono (máx 900 chars)
    var nomeCliente =
      (customer && customer.getString('name')) || (meta && meta.cliente_nome) || 'Cliente'
    var imovel = (meta && meta.property_nome) || (meta && meta.property_id) || ''
    var msg =
      '🔔 *Bia — promessa de retorno*\n\n' +
      'Cliente: ' +
      nomeCliente +
      '\n' +
      (imovel ? 'Imóvel: ' + imovel + '\n' : '') +
      'Prometeu: "' +
      trecho +
      '"\n\n' +
      '→ Confirme e retorne ao cliente (sem ação automática da Bia).'

    var res = _ag6EnviarWhatsApp($http, token, phoneId, secret, donoWa, msg)
    if (!res.ok) {
      _ag6Log(
        app,
        userId,
        '[AG6] aviso ao dono falhou (status=' + (res.status || '?') + ')',
        String(res.motivo || '').substring(0, 140) + ' | ' + trecho,
      )
      return { disparado: false, motivo: 'falha_envio', status: res.status }
    }

    // 7) Grava a promessa para dedup de 24h
    _ag6GravarPromessa(app, userId, customer, meta, trecho)
    _ag6Log(app, userId, '[AG6] promessa de retorno avisada ao dono (sem pausa da Bia)', trecho)
    return { disparado: true }
  } catch (fatal) {
    try {
      _ag6Log(app, userId, '[AG6] erro fatal no aviso: ' + String(fatal).substring(0, 160), '')
    } catch (_) {}
    return { disparado: false, motivo: 'fatal' }
  }
}

// NÃO exportar: esta JSVM não aceita require de módulo local — a versão
// viva desta lógica está INLINE no callback de pocketbase/hooks/ai_auto_reply.js
// (função __ag6PromessaRetorno). Este arquivo é só referência/documentação.
// module.exports = { avisarPromessaDeRetorno: avisarPromessaDeRetorno }
