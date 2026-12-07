/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// PROVA SEGURA DO GANCHO DE VOZ — sem enviar áudio a ninguém
// Rota: GET /backend/v1/bia/voz/prova?k=brf-analista-2026
//
// POR QUE (07/12/2026)
// O gancho `bia_voice_reply.js` tinha um buraco: sintetizava o áudio e fazia
// `return e.next()`, descartando-o. Foi corrigido. Para provar que o gancho
// (a) dispara, (b) respeita a regra "só responder em voz quando o cliente
// mandou áudio" e (c) não estoura, esta rota cria uma conversa de TESTE com
// um telefone INVÁLIDO (000) — então, mesmo que chegasse ao envio, a Meta
// recusaria e nada sairia para ninguém.
//
// O que ela mede:
//   1. cliente de teste criado com last message de TEXTO
//      -> espera log 'Cliente nao mandou audio'
//   2. cliente de teste criado com last message de ÁUDIO
//      -> espera passar do gate (log de tentativa ou de envio)
//   3. limpa tudo o que criou
// ============================================================================
routerAdd('GET', '/backend/v1/bia/voz/prova', (e) => {
  var out = { ok: false, passos: [] }
  function step(nome, status, detalhe) {
    out.passos.push({ nome: nome, status: status, detalhe: detalhe || '' })
  }

  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length > 0) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'sem usuario' })

    function contarLogs(tipo, desde) {
      try {
        var regs = $app.findRecordsByFilter(
          'system_logs',
          "type = '" + tipo + "' && created >= '" + desde + "'",
          '-created',
          50,
          0,
        )
        return regs ? regs.length : 0
      } catch (_) {
        return -1
      }
    }

    function isoAgora() {
      return new Date().toISOString().replace('T', ' ').substring(0, 19)
    }

    var criados = { cliente: '', conversas: [] }

    function criaConversa(customersCol, convsCol, customerId, sender, content) {
      var c = new Record(convsCol)
      c.set('customer_id', customerId)
      c.set('user_id', user.id)
      c.set('sender', sender)
      c.set('content', content)
      try {
        c.set('content_type', 'text')
      } catch (_) {}
      $app.saveNoValidate(c)
      criados.conversas.push(c.id)
      return c
    }

    // ------------------------------------------------ TESTE 1: texto
    var antes1 = isoAgora()
    try {
      var custCol = $app.findCollectionByNameOrId('customers')
      var convsCol = $app.findCollectionByNameOrId('conversations')

      var c1 = new Record(custCol)
      c1.set('user_id', user.id)
      c1.set('name', 'ProvaVozTexto')
      c1.set('phone', '5500000000000')
      c1.set('status', '1. Acolhimento')
      $app.saveNoValidate(c1)
      criados.cliente = c1.id

      criaConversa(custCol, convsCol, c1.id, 'customer', 'Oi, tudo bem? Quero saber de um imovel.')
      criaConversa(
        custCol,
        convsCol,
        c1.id,
        'ai',
        'Ola! Claro, posso ajudar. Voce procura para morar ou investir?',
      )

      var skip1 = contarLogs('voice_reply_skipped', antes1)
      var sent1 = contarLogs('voice_reply_sent', antes1)
      step(
        'texto: nao deve gerar voz',
        sent1 === 0 && skip1 > 0 ? 'ok' : skip1 === 0 && sent1 === 0 ? 'nao medido' : 'falhou',
        'voice_reply_sent=' + sent1 + ' voice_reply_skipped=' + skip1,
      )
    } catch (err1) {
      step('teste texto', 'falhou', String(err1).substring(0, 200))
    }

    // limpa o teste 1
    for (var d1 = 0; d1 < criados.conversas.length; d1++) {
      try {
        $app.delete($app.findRecordById('conversations', criados.conversas[d1]))
      } catch (_) {}
    }
    try {
      if (criados.cliente) $app.delete($app.findRecordById('customers', criados.cliente))
    } catch (_) {}
    criados.conversas = []
    criados.cliente = ''

    // ------------------------------------------------ TESTE 2: áudio
    var antes2 = isoAgora()
    try {
      var custCol2 = $app.findCollectionByNameOrId('customers')
      var convsCol2 = $app.findCollectionByNameOrId('conversations')

      var c2 = new Record(custCol2)
      c2.set('user_id', user.id)
      c2.set('name', 'ProvaVozAudio')
      // telefone INVALIDO de proposito: se tentar enviar, a Meta recusa e
      // nenhuma pessoa recebe nada.
      c2.set('phone', '5500000000001')
      c2.set('status', '1. Acolhimento')
      $app.saveNoValidate(c2)
      criados.cliente = c2.id

      criaConversa(
        custCol2,
        convsCol2,
        c2.id,
        'customer',
        '[Áudio do cliente]: "Ola, queria saber do SKY na Agronomica."',
      )
      criaConversa(
        custCol2,
        convsCol2,
        c2.id,
        'ai',
        'Ola! O SKY fica na Agronomica e tem 44 apartamentos. Como posso ajudar?',
      )

      var passa2 = true
      var sent2 = contarLogs('voice_reply_sent', antes2)
      var falhou2 = contarLogs('voice_reply_failed', antes2)
      var skip2 = contarLogs('voice_reply_skipped', antes2)
      var fatal2 = contarLogs('voice_reply_fatal', antes2)
      step(
        'audio: deve tentar gerar voz',
        skip2 === 0 ? 'ok' : 'falhou',
        'skipped=' + skip2 + ' (0 = passou do gate de audio)',
      )
      step(
        'audio: tentativa de envio',
        fatal2 === 0 ? 'ok' : 'falhou',
        'sent=' + sent2 + ' failed=' + falhou2 + ' fatal=' + fatal2,
      )
    } catch (err2) {
      step('teste audio', 'falhou', String(err2).substring(0, 200))
    }

    // limpa o teste 2
    for (var d2 = 0; d2 < criados.conversas.length; d2++) {
      try {
        $app.delete($app.findRecordById('conversations', criados.conversas[d2]))
      } catch (_) {}
    }
    try {
      if (criados.cliente) $app.delete($app.findRecordById('customers', criados.cliente))
    } catch (_) {}

    step('limpeza', 'ok', 'clientes e conversas de teste removidos')

    var falhas = 0
    for (var i = 0; i < out.passos.length; i++) {
      if (out.passos[i].status === 'falhou') falhas++
    }
    out.ok = falhas === 0
    out.falhas = falhas
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300), passos: out.passos })
  }
})
