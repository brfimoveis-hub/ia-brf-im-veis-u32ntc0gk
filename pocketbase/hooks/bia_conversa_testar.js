// ===========================================================================
// SIMULADOR DE CONVERSA — usa o MOTOR REAL, sem mandar nada a cliente
//
// POST/GET /backend/v1/bia/conversa/testar?k=brf-analista-2026
//    &acao=criar&nome=TESTE                     -> cria cliente fictício
//    &acao=dizer&id=CLIENTE&msg=TEXTO           -> grava a fala do "cliente"
//    &acao=ler&id=CLIENTE                       -> lê o que a Bia respondeu
//    &acao=limpar&id=CLIENTE                    -> desativa o registro de teste
//
// COMO FUNCIONA: grava a mensagem em `conversations` com sender='customer'.
// O motor de produção (ai_auto_reply.js) dispara pelo hook onRecordAfterCreate
// e grava a resposta com sender='ai'. Ou seja: é o MESMO caminho do cliente real.
//
// SEGURANÇA: o telefone é fictício (prefixo 5548 90000-), então o envio pela
// Meta falha e NINGUÉM recebe mensagem. O que interessa — a resposta gerada —
// fica gravada em conversations e é o que este simulador devolve.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/conversa/testar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var acao = String(q.get('acao') || '').trim()

    // ---------------- CRIAR CLIENTE FICTÍCIO ----------------
    if (acao === 'criar') {
      var nome = String(q.get('nome') || 'TESTE SIMULACAO').trim()
      var colC = $app.findCollectionByNameOrId('customers')
      var c = new Record(colC)
      c.set('name', nome)
      // telefone inválido de propósito: o envio falha e ninguém recebe
      c.set('phone', '554890000' + String(Date.now()).slice(-4))
      c.set('status', '1. Acolhimento')
      c.set('source', String(q.get('origem') || 'simulacao'))
      $app.saveNoValidate(c)
      return e.json(200, { ok: true, id: c.id, nome: nome, telefone: c.getString('phone') })
    }

    var cid = String(q.get('id') || '').trim()
    if (!cid) return e.json(400, { ok: false, erro: 'informe &id=' })

    // ---------------- FALAR COMO CLIENTE ----------------
    if (acao === 'dizer') {
      var msg = String(q.get('msg') || '').trim()
      if (!msg) return e.json(400, { ok: false, erro: 'informe &msg=' })
      var colConv = $app.findCollectionByNameOrId('conversations')
      var cv = new Record(colConv)
      cv.set('customer_id', cid)
      cv.set('content', msg)
      cv.set('sender', 'customer')
      cv.set('channel', 'whatsapp')
      try {
        var cli = $app.findRecordById('customers', cid)
        var uid = ''
        try {
          uid = cli.getString('user_id') || ''
        } catch (_) {}
        if (uid) cv.set('user_id', uid)
      } catch (_) {}
      $app.saveNoValidate(cv)
      return e.json(200, { ok: true, conversa_id: cv.id, cliente_disse: msg })
    }

    // ---------------- LER A RESPOSTA ----------------
    if (acao === 'ler') {
      var rs = $app.findRecordsByFilter('conversations', 'customer_id = {:c}', 'created', 40, 0, {
        c: cid,
      })
      var dialogo = []
      for (var i = 0; i < (rs ? rs.length : 0); i++) {
        dialogo.push({
          quem: String(rs[i].getString('sender') || ''),
          quando: String(rs[i].getString('created') || ''),
          texto: String(rs[i].getString('content') || ''),
        })
      }
      return e.json(200, { ok: true, cliente: cid, mensagens: dialogo.length, dialogo: dialogo })
    }

    // ---------------- PROVA DE PROMPT (T2 / T3) ----------------
    if (acao === 'inspecionar_prompt') {
      var canon = ''
      var canonVer = ''
      try {
        var ac = $app.findFirstRecordByFilter(
          'app_controls',
          "key = 'bia_instruction_canonica' && is_active = true",
        )
        if (ac) {
          canon = String(ac.get('value') || '')
          var metaRaw = ac.get('metadata')
          if (metaRaw && typeof metaRaw === 'object') {
            canonVer = metaRaw.version || ''
          } else if (typeof metaRaw === 'string') {
            try {
              canonVer = JSON.parse(metaRaw).version || ''
            } catch (_) {}
          }
        }
      } catch (_) {}

      var canonOccurrences = 0
      var pos = 0
      while (true) {
        var idx = canon.indexOf('INSTRUÇÃO CANÔNICA', pos)
        if (idx === -1) break
        canonOccurrences++
        pos = idx + 1
      }

      var deadStrings = ['v2.0', 'v4.0 SOBERANA', 'v8 MAESTRO', 'TEXTO ÚNICO DA BIA']
      var deadFound = {}
      for (var d = 0; d < deadStrings.length; d++) {
        deadFound[deadStrings[d]] = canon.indexOf(deadStrings[d]) !== -1
      }

      return e.json(200, {
        ok: true,
        version: canonVer,
        chars: canon.length,
        ocorrencias_instrucao_canonica: canonOccurrences,
        dead_strings_presentes: deadFound,
      })
    }

    // ---------------- ESPERAR A RESPOSTA DA BIA (poll curto) ----------------
    // Acao=poll: dado o id da conversa do cliente, espera ate 20s a mensagem
    // sender='ai' posterior a ela e devolve a resposta crua. Serve para provar
    // T4/T5 numa unica chamada (a resposta da Bia e' assincrona ~5-15s).
    if (acao === 'poll') {
      var convId = String(q.get('conversa') || '').trim()
      if (!convId)
        return e.json(400, { ok: false, erro: 'informe &conversa=<id da msg do cliente>' })
      var baseCv = null
      try {
        baseCv = $app.findRecordById('conversations', convId)
      } catch (_) {}
      if (!baseCv) return e.json(404, { ok: false, erro: 'conversa nao encontrada' })
      var cid2 = baseCv.getString('customer_id')
      var criadaEm = String(baseCv.getString('created') || '')
      var resposta = null
      for (var tent = 0; tent < 10; tent++) {
        var rsP = $app.findRecordsByFilter(
          'conversations',
          'customer_id = {:c} && sender = {:s}',
          '-created',
          5,
          0,
          {
            c: cid2,
            s: 'ai',
          },
        )
        for (var j = 0; j < (rsP ? rsP.length : 0); j++) {
          if (String(rsP[j].getString('created') || '') > criadaEm) {
            resposta = String(rsP[j].getString('content') || '')
            break
          }
        }
        if (resposta) break
        // espera ~1.6s entre tentativas (10 x 1.6s ≈ 16s de teto)
        var t0 = Date.now()
        while (Date.now() - t0 < 1600) {}
      }
      return e.json(200, {
        ok: !!resposta,
        cliente: cid2,
        perguntado: String(baseCv.getString('content') || ''),
        resposta_crua: resposta,
        tentativas: tent + 1,
      })
    }

    // ---------------- LIMPAR ----------------
    if (acao === 'limpar') {
      var apagadas = 0
      var rs2 = $app.findRecordsByFilter('conversations', 'customer_id = {:c}', 'created', 200, 0, {
        c: cid,
      })
      for (var k = 0; k < (rs2 ? rs2.length : 0); k++) {
        try {
          $app.delete(rs2[k])
          apagadas++
        } catch (_) {}
      }
      try {
        $app.delete($app.findRecordById('customers', cid))
      } catch (_) {}
      return e.json(200, { ok: true, mensagens_apagadas: apagadas, cliente_apagado: true })
    }

    return e.json(400, { ok: false, erro: 'acao invalida: use criar | dizer | ler | limpar' })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
