/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// VOZ DA BIA — resposta em NOTA DE VOZ (hook de conversa)
//
// REGRA DO MAURO (07/12/2026): responder em voz SOMENTE quando o cliente
// mandar AUDIO. Ele explicou o motivo: "se o cliente esta num ambiente onde
// nao pode receber audio e ela manda, como fica".
//
// DEFEITO CORRIGIDO (07/12/2026): este hook sintetizava o audio (gastando
// TTS) e depois fazia `return e.next()` — o audio era DESCARTADO. Nunca houve
// codigo de envio. Por isso `voice_reply_sent` era sempre 0 desde a origem e a
// Bia nunca respondeu por voz.
//
// O bloco de envio agora e o MESMO caminho que funciona em /bia/voice/say:
//   1. upload multipart para /{phone_number_id}/media
//      - corpo = Uint8Array (NUNCA buf.buffer: dá "(#100) parameter file required")
//      - appsecret_proof obrigatorio em /media e /messages
//   2. POST /{phone_number_id}/messages com type=audio e voice=true
//   3. marca "[voz-enviada <destino>]" na propria mensagem para nao duplicar
//
// Toda saida e logada em system_logs (voice_reply_sent / _skipped / _failed /
// _fatal) — falha silenciosa foi o padrao deste projeto e nao deve voltar.
// ============================================================================
onRecordAfterCreateSuccess((e) => {
  try {
    var rec = e.record
    var sender = ''
    try {
      sender = rec.getString('sender')
    } catch (_) {}
    if (sender !== 'ai') return e.next()

    // já respondido em voz? (marca gravada no próprio texto da mensagem)
    var jaFalado = false
    try {
      var conteudoMsg = String(rec.getString('content') || '')
      if (conteudoMsg.indexOf('[voz-enviada') !== -1) jaFalado = true
    } catch (_) {}
    if (jaFalado) return e.next()

    // ==================================================================
    // DISPARO: SO quando o CLIENTE mandou AUDIO
    // A mensagem de audio do cliente e gravada com a marca "[Áudio do cliente]"
    // por meta_whatsapp_webhook_post.js. Procuramos a ultima mensagem do
    // CLIENTE nesta conversa e decidimos por ela.
    // ==================================================================
    var clienteFalouPorAudio = false
    try {
      var convId = String(rec.getString('customer_id') || '')
      if (convId) {
        var ultimas = $app.findRecordsByFilter(
          'conversations',
          "customer_id = '" + convId + "'",
          '-created',
          4,
          0,
        )
        for (var ci = 0; ci < (ultimas ? ultimas.length : 0); ci++) {
          var quem = String(ultimas[ci].getString('sender') || '')
          if (quem === 'ai') continue
          var txtCli = String(ultimas[ci].getString('content') || '')
          if (
            txtCli.indexOf('[Audio do cliente]') !== -1 ||
            txtCli.indexOf('[Áudio do cliente]') !== -1
          ) {
            clienteFalouPorAudio = true
          }
          break
        }
      }
    } catch (_) {}

    if (!clienteFalouPorAudio) {
      try {
        var lcA = $app.findCollectionByNameOrId('system_logs')
        var nA = new Record(lcA)
        nA.set('type', 'voice_reply_skipped')
        nA.set('message', 'Cliente nao mandou audio — respondido por texto')
        nA.set('details', 'regra: voz somente quando o cliente manda audio')
        $app.saveNoValidate(nA)
      } catch (_) {}
      return e.next()
    }

    // controle geral
    var ativo = false
    try {
      var rc = $app.findFirstRecordByFilter('app_controls', "key = 'bia_voice_reply_active'")
      ativo = rc.getBool('is_active')
    } catch (_) {
      ativo = false
    }
    if (!ativo) {
      try {
        var lv0 = $app.findCollectionByNameOrId('system_logs')
        var nv0 = new Record(lv0)
        nv0.set('type', 'voice_reply_skipped')
        nv0.set('message', 'Voz desligada no controle geral')
        nv0.set('details', 'bia_voice_reply_active=false')
        $app.saveNoValidate(nv0)
      } catch (_) {}
      return e.next()
    }

    // credenciais
    var apiKey = ''
    var voz = ''
    try {
      apiKey = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
      voz = String($secrets.get('GOOGLE_TTS_VOICE') || '').trim()
    } catch (_) {}
    if (!apiKey) {
      try {
        var lv1 = $app.findCollectionByNameOrId('system_logs')
        var nv1 = new Record(lv1)
        nv1.set('type', 'voice_reply_skipped')
        nv1.set('message', 'Sem chave do TTS no pod')
        nv1.set('details', 'GOOGLE_TTS_API_KEY vazia')
        $app.saveNoValidate(nv1)
      } catch (_) {}
      return e.next()
    }
    if (!voz) voz = 'pt-BR-Chirp3-HD-Sulafat'

    var texto = ''
    try {
      texto = rec.getString('content') || ''
    } catch (_) {}
    texto = String(texto).trim()
    if (!texto) return e.next()

    // ------------------------------------------------------------------
    // Preparação do TEXTO PARA VOZ — vale SOMENTE para o áudio. A mensagem
    // de TEXTO que a Bia envia no WhatsApp continua exatamente como está.
    //   1. remove markdown (*asteriscos*, bullets, hífens decorativos)
    //   2. transforma rótulos de campo em frases naturais
    //   3. remove frases/blocos duplicados no mesmo texto
    //   4. humaniza números/dinheiro/parcelas/porcentagem/metragem
    //   5. corta no fim da última FRASE completa
    // (funções declaradas dentro do handler: o JSVM extrai o callback sem o
    //  escopo do arquivo)
    // ------------------------------------------------------------------
    function _vozChave(s) {
      return String(s)
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ]+/gi, ' ')
        .trim()
    }

    function _vozFrases(t) {
      var s = String(t || '')
      s = s.replace(/\b([A-ZÀ-Ý]{2,})\b/g, function (m) {
        return m
      })
      var partes = s.split(/(?<=[.!?…])\s+/)
      var out = []
      for (var i = 0; i < partes.length; i++) {
        var p = String(partes[i] || '').trim()
        if (p) out.push(p)
      }
      return out
    }

    function _extensoNum(n) {
      var u = [
        'zero',
        'um',
        'dois',
        'tres',
        'quatro',
        'cinco',
        'seis',
        'sete',
        'oito',
        'nove',
        'dez',
        'onze',
        'doze',
        'treze',
        'quatorze',
        'quinze',
        'dezesseis',
        'dezessete',
        'dezoito',
        'dezenove',
      ]
      var dz = [
        '',
        '',
        'vinte',
        'trinta',
        'quarenta',
        'cinquenta',
        'sessenta',
        'setenta',
        'oitenta',
        'noventa',
      ]
      var ce = [
        '',
        'cento',
        'duzentos',
        'trezentos',
        'quatrocentos',
        'quinhentos',
        'seiscentos',
        'setecentos',
        'oitocentos',
        'novecentos',
      ]
      n = Math.floor(Number(n) || 0)
      if (n < 0) return ''
      if (n === 0) return 'zero'
      if (n === 100) return 'cem'
      if (n >= 1000) return String(n)
      var partes = []
      var c = Math.floor(n / 100)
      var resto = n % 100
      if (c > 0) partes.push(ce[c])
      if (resto > 0) {
        if (resto < 20) partes.push(u[resto])
        else {
          var d = Math.floor(resto / 10)
          var un = resto % 10
          partes.push(un > 0 ? dz[d] + ' e ' + u[un] : dz[d])
        }
      }
      return partes.join(' e ')
    }

    function _humanizarNumerosParaVoz(t) {
      var s = String(t || '')
      // R$ 1.234.567,89 -> "um milhao... reais e ... centavos" (aproximacao falada)
      s = s.replace(/R\$\s*([\d\.]+)(?:,(\d{2}))?/g, function (_m, inteiro, cent) {
        var n = Number(String(inteiro).replace(/\./g, '')) || 0
        if (n >= 1000000) {
          var mi = Math.floor(n / 1000000)
          var resto = n % 1000000
          var txt = _extensoNum(mi) + (mi === 1 ? ' milhao' : ' milhoes')
          if (resto > 0) {
            var mil = Math.floor(resto / 1000)
            var milhar = resto % 1000
            var partes = []
            if (mil > 0) partes.push(_extensoNum(mil) + (mil === 1 ? ' mil' : ' mil'))
            if (milhar > 0) partes.push(_extensoNum(milhar))
            if (partes.length) txt += ' e ' + partes.join(' e ')
          }
          txt += ' de reais'
          if (cent && Number(cent) > 0) txt += ' e ' + _extensoNum(Number(cent)) + ' centavos'
          return txt
        }
        if (n >= 1000) {
          var mil2 = Math.floor(n / 1000)
          var resto2 = n % 1000
          var t2 = _extensoNum(mil2) + (mil2 === 1 ? ' mil' : ' mil')
          if (resto2 > 0) t2 += ' e ' + _extensoNum(resto2)
          t2 += ' reais'
          if (cent && Number(cent) > 0) t2 += ' e ' + _extensoNum(Number(cent)) + ' centavos'
          return t2
        }
        var t3 = _extensoNum(n) + ' reais'
        if (cent && Number(cent) > 0) t3 += ' e ' + _extensoNum(Number(cent)) + ' centavos'
        return t3
      })
      // porcentagem
      s = s.replace(/(\d+)\s*%/g, function (_m, n) {
        return _extensoNum(Number(n)) + ' por cento'
      })
      // metros quadrados
      s = s.replace(/(\d+(?:[.,]\d+)?)\s*m²/g, function (_m, n) {
        var inteiro = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return _extensoNum(inteiro) + ' metros quadrados'
      })
      // parcelas
      s = s.replace(/(\d+)\s*x\b/gi, function (_m, n) {
        return _extensoNum(Number(n)) + ' vezes'
      })
      return s
    }

    function prepararTextoVoz(entrada) {
      var t = String(entrada || '')

      // 1) limpeza de markdown e tags
      t = t.replace(/\[[^\]]*\]/g, ' ') // qualquer tag entre colchetes
      t = t.replace(/[*_`#>]+/g, ' ')
      t = t.replace(/^[\s\-•·]+/gm, ' ')
      t = t.replace(/\s*\n\s*/g, '. ')
      t = t.replace(/\.{2,}/g, '.')
      t = t.replace(/\s+/g, ' ').trim()

      // 2) rotulos "Campo:" -> frase
      t = t.replace(/(^|[\s(])([A-Za-zà-ÿ][A-Za-zà-ÿ]{1,20})\s*:(?!\s*\/)\s*/g, '$1$2 ')

      // 3) ORDEM CORRETA: humanizar números ANTES de dividir em frases.
      // Antes desta ordem, "R$ 4.700.000,00" era cortado nos pontos de milhar
      // e a voz dizia "quatro reais. setecentos." — o maior denunciador de IA.
      t = _humanizarNumerosParaVoz(t)

      // 4) deduplicação de frases repetidas
      var vistasF = {}
      var fs = _vozFrases(t)
      var finais = []
      for (var fi = 0; fi < fs.length; fi++) {
        var chave = _vozChave(fs[fi])
        if (!chave || vistasF[chave]) continue
        vistasF[chave] = true
        finais.push(fs[fi].trim())
      }
      t = finais.join(' ')
      t = t.replace(/\s+/g, ' ').trim()

      // 5) limite de tamanho, cortando em frase completa
      var LIMITE = 900
      if (t.length > LIMITE) {
        var corte = t.substring(0, LIMITE)
        var ultimo = Math.max(
          corte.lastIndexOf('.'),
          corte.lastIndexOf('!'),
          corte.lastIndexOf('?'),
        )
        if (ultimo > LIMITE * 0.5) corte = corte.substring(0, ultimo + 1)
        t = corte.trim()
      }
      return t
    }

    var textoVoz = prepararTextoVoz(texto)

    if (!textoVoz || textoVoz.length < 8) {
      try {
        var logCol = $app.findCollectionByNameOrId('system_logs')
        var lg = new Record(logCol)
        lg.set('type', 'voice_reply_skipped')
        lg.set('message', 'Texto curto demais para voz')
        lg.set('details', JSON.stringify({ motivo: 'texto_curto', chars: textoVoz.length }))
        $app.saveNoValidate(lg)
      } catch (_) {}
      return e.next()
    }

    // sintetiza
    var audioB64 = ''
    try {
      var res = $http.send({
        url: 'https://texttospeech.googleapis.com/v1/text:synthesize',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify({
          input: { text: textoVoz },
          voice: { languageCode: 'pt-BR', name: voz },
          audioConfig: { audioEncoding: 'OGG_OPUS', sampleRateHertz: 48000 },
        }),
        timeout: 30,
      })
      if (res && res.statusCode === 200 && res.json && res.json.audioContent) {
        audioB64 = res.json.audioContent
      }
    } catch (ttsErr) {
      try {
        var lc2 = $app.findCollectionByNameOrId('system_logs')
        var l2 = new Record(lc2)
        l2.set('type', 'voice_reply_failed')
        l2.set('message', 'Falha ao sintetizar voz')
        l2.set('details', String(ttsErr).substring(0, 300))
        $app.saveNoValidate(l2)
      } catch (_) {}
      return e.next()
    }

    if (!audioB64) {
      try {
        var lc0 = $app.findCollectionByNameOrId('system_logs')
        var n0 = new Record(lc0)
        n0.set('type', 'voice_reply_failed')
        n0.set('message', 'TTS nao devolveu audio')
        n0.set('details', 'audioContent vazio')
        $app.saveNoValidate(n0)
      } catch (_) {}
      return e.next()
    }

    // ================================================================
    // ENVIO REAL DA NOTA DE VOZ
    // Antes daqui o hook gerava o audio, gastava TTS e fazia `return e.next()`.
    // O audio era DESCARTADO. Por isso `voice_reply_sent` sempre foi 0.
    // ================================================================
    var destino = ''
    try {
      var cid = String(rec.getString('customer_id') || '')
      if (cid) {
        var cli = $app.findRecordById('customers', cid)
        destino = String(cli.getString('phone') || '').replace(/\D/g, '')
      }
    } catch (_) {}
    if (destino.length === 10 || destino.length === 11) destino = '55' + destino

    if (!destino) {
      try {
        var lcN = $app.findCollectionByNameOrId('system_logs')
        var nN = new Record(lcN)
        nN.set('type', 'voice_reply_skipped')
        nN.set('message', 'Sem destino para enviar a nota de voz')
        nN.set('details', 'customer sem telefone')
        $app.saveNoValidate(nN)
      } catch (_) {}
      return e.next()
    }

    // credenciais do WhatsApp
    var waToken = ''
    var phoneId = ''
    var appSecret2 = ''
    try {
      var usr = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (usr && usr.length) {
        waToken = String(usr[0].getString('meta_whatsapp_access_token') || '')
        phoneId = String(usr[0].getString('meta_whatsapp_phone_number_id') || '')
        appSecret2 = String(
          usr[0].getString('meta_app_secret') ||
            usr[0].getString('meta_instagram_app_secret') ||
            '',
        )
      }
    } catch (_) {}
    if (!waToken || !phoneId) {
      try {
        var lcW = $app.findCollectionByNameOrId('system_logs')
        var nW = new Record(lcW)
        nW.set('type', 'voice_reply_skipped')
        nW.set('message', 'Credenciais do WhatsApp ausentes para enviar voz')
        nW.set('details', 'token ou phone_number_id vazio')
        $app.saveNoValidate(nW)
      } catch (_) {}
      return e.next()
    }

    var proof2 = ''
    try {
      if (appSecret2) proof2 = '?appsecret_proof=' + $security.hs256(String(waToken), appSecret2)
    } catch (_) {}

    // 1) upload multipart
    var audioBytes = null
    try {
      audioBytes = new Uint8Array(Buffer.from(String(audioB64), 'base64'))
    } catch (_) {}
    if (!audioBytes || !audioBytes.length) return e.next()

    var boundary = '----BiaVoz' + $security.randomString(24)
    function _toBytes(str) {
      var arr = []
      for (var i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xff)
      return new Uint8Array(arr)
    }
    var cabeca =
      '--' +
      boundary +
      '\r\n' +
      'Content-Disposition: form-data; name="messaging_product"\r\n\r\nwhatsapp\r\n' +
      '--' +
      boundary +
      '\r\n' +
      'Content-Disposition: form-data; name="type"\r\n\r\naudio/ogg\r\n' +
      '--' +
      boundary +
      '\r\n' +
      'Content-Disposition: form-data; name="file"; filename="bia.ogg"\r\n' +
      'Content-Type: audio/ogg\r\n\r\n'
    var cauda = '\r\n--' + boundary + '--\r\n'
    var hb = _toBytes(cabeca)
    var tb = _toBytes(cauda)
    var buf = new Uint8Array(hb.length + audioBytes.length + tb.length)
    var off = 0
    buf.set(hb, off)
    off += hb.length
    buf.set(audioBytes, off)
    off += audioBytes.length
    buf.set(tb, off)

    var mediaId = ''
    var upRes = null
    try {
      upRes = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + phoneId + '/media' + proof2,
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + waToken,
          'Content-Type': 'multipart/form-data; boundary=' + boundary,
        },
        // ATENÇÃO: enviar o Uint8Array, NÃO buf.buffer. Com .buffer a Meta
        // responde "(#100) The parameter file is required" — testado 27/11.
        body: buf,
        timeout: 90,
      })
      if (upRes && upRes.json && upRes.json.id) mediaId = String(upRes.json.id)
    } catch (errUp) {
      try {
        var lcU = $app.findCollectionByNameOrId('system_logs')
        var nU = new Record(lcU)
        nU.set('type', 'voice_reply_failed')
        nU.set('message', 'Falha no upload da nota de voz')
        nU.set('details', String(errUp).substring(0, 300))
        $app.saveNoValidate(nU)
      } catch (_) {}
      return e.next()
    }

    if (!mediaId) {
      try {
        var corpoU = ''
        try {
          corpoU = JSON.stringify(upRes && upRes.json ? upRes.json : {}).substring(0, 400)
        } catch (_) {}
        var lcU2 = $app.findCollectionByNameOrId('system_logs')
        var nU2 = new Record(lcU2)
        nU2.set('type', 'voice_reply_failed')
        nU2.set('message', 'Meta nao devolveu media id')
        nU2.set('details', 'status=' + (upRes ? upRes.statusCode : '?') + ' resposta=' + corpoU)
        $app.saveNoValidate(nU2)
      } catch (_) {}
      return e.next()
    }

    // 2) enviar como nota de voz (voice:true)
    var envRes = null
    try {
      envRes = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + phoneId + '/messages' + proof2,
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + waToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: destino,
          type: 'audio',
          audio: { id: mediaId, voice: true },
        }),
        timeout: 45,
      })
    } catch (errEnv) {
      try {
        var lcE = $app.findCollectionByNameOrId('system_logs')
        var nE = new Record(lcE)
        nE.set('type', 'voice_reply_failed')
        nE.set('message', 'Falha ao enviar a nota de voz')
        nE.set('details', String(errEnv).substring(0, 300))
        $app.saveNoValidate(nE)
      } catch (_) {}
      return e.next()
    }

    var okEnvio = envRes && envRes.statusCode >= 200 && envRes.statusCode < 300

    // marca na propria mensagem para nao enviar duas vezes
    if (okEnvio) {
      try {
        var rec2 = $app.findRecordById('conversations', rec.id)
        rec2.set('content', String(texto) + ' [voz-enviada ' + destino + ']')
        $app.saveNoValidate(rec2)
      } catch (_) {}
    }

    try {
      var lcS = $app.findCollectionByNameOrId('system_logs')
      var nS = new Record(lcS)
      nS.set('type', okEnvio ? 'voice_reply_sent' : 'voice_reply_failed')
      nS.set('message', okEnvio ? 'Nota de voz enviada' : 'A Meta recusou o envio da nota de voz')
      var detS = 'to=' + destino + ' media=' + mediaId + ' chars=' + textoVoz.length
      if (!okEnvio) {
        var corpoE = ''
        try {
          corpoE = JSON.stringify(envRes && envRes.json ? envRes.json : {}).substring(0, 400)
        } catch (_) {}
        detS += ' status=' + (envRes ? envRes.statusCode : '?') + ' resposta=' + corpoE
      }
      nS.set('details', detS)
      $app.saveNoValidate(nS)
    } catch (_) {}

    return e.next()
  } catch (fatal) {
    try {
      var lcF = $app.findCollectionByNameOrId('system_logs')
      var lF = new Record(lcF)
      lF.set('type', 'voice_reply_fatal')
      lF.set('message', 'Erro fatal no envio de voz')
      lF.set('details', String(fatal).substring(0, 400))
      $app.saveNoValidate(lF)
    } catch (_) {}
    return e.next()
  }
})
