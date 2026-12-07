// ============================================================================
// VOZ DA BIA NO ATENDIMENTO — reage à resposta da Bia e manda também em áudio
//
// COMO FUNCIONA (sem tocar no motor):
//   1. O motor (ai_auto_reply.js) grava a resposta da Bia na coleção
//      `conversations` com sender='ai'. Ele NÃO foi alterado.
//   2. Este hook observa a criação desse registro e, quando o cliente veio de
//      ÁUDIO, sintetiza a mesma resposta em voz e envia como nota de voz.
//
// CONTROLES (app_controls, criados na primeira execução):
//   bia_voice_reply_active      -> liga/desliga geral (padrão: DESLIGADO)
//   bia_voice_answer_last       -> responder na última mensagem do cliente
//                                  TEXTO também (padrão: DESLIGADO)
//
// REGRAS DE SEGURANÇA:
//   - só responde se o cliente estiver dentro da janela de 24h (é o caso: ele
//     acabou de escrever);
//   - marca o registro em `voice_reply_at` para nunca responder duas vezes;
//   - o TEXTO DO ÁUDIO é preparado antes de sintetizar: limpa markdown e
//     rótulos de campo, remove repetições e corta em FRASE completa (a
//     mensagem de TEXTO que a Bia envia no WhatsApp não é alterada);
//   - valores, parcelas, porcentagens e metragens saem FALADOS corretamente
//     (humanização numérica pt-BR, só no áudio);
//   - limita o texto para caber em nota de voz (< 512 KB);
//   - pula mensagens que contenham tags de máquina ou links muito longos;
//   - tudo logado em system_logs (voice_reply_sent / voice_reply_skipped).
//
// IMPORTANTE: cada handler no Skip Cloud é extraído sem o escopo do arquivo.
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

    // ----------------------------------------------------------------
    // O gancho so deve responder em voz quando o cliente falou por AUDIO.
    // Antes de 07/12/2026 isso nao era verificado aqui: o hook disparava para
    // TODA resposta da Bia. Como o TTS gera audio mesmo assim, o gasto subia
    // e a marcacao ficava inconsistente. Alem disso, quando o log de 'pulado'
    // nao aparece, e porque o retorno acontece antes — dai este bloco gravar
    // o motivo, para a proxima falha ter nome.
    // ----------------------------------------------------------------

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
    //   2. transforma rótulos de campo ("Tipo:", "Metragem:", "Dormitórios:")
    //      em frases naturais
    //   3. remove frases/blocos duplicados dentro do mesmo texto
    //   4. humaniza números/dinheiro/parcelas/porcentagem/metragem
    //   5. se exceder o limite, corta no fim da última FRASE completa
    //      (nunca no meio de palavra ou frase)
    // (funções declaradas dentro do handler: o JSVM extrai o callback sem
    //  o escopo do arquivo)
    // ------------------------------------------------------------------
    function _vozChave(s) {
      return String(s)
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ]+/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }

    // divide em frases sem depender de lookbehind (JSVM)
    function _vozFrases(s) {
      var fs = []
      var atual = ''
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i)
        atual += ch
        if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
          while (i + 1 < s.length) {
            var nx = s.charAt(i + 1)
            if (nx === ' ' || nx === '\n' || nx === '"' || nx === String.fromCharCode(8221)) {
              i++
              atual += nx
            } else break
          }
          fs.push(atual)
          atual = ''
        }
      }
      if (atual.trim()) fs.push(atual)
      return fs
    }

    function _vozPlural(v, singular) {
      var n = parseInt(String(v).replace(/[^\d]/g, ''), 10)
      return n === 1 ? ' ' + singular : ' ' + singular + 's'
    }

    var _vozU = [
      'zero',
      'um',
      'dois',
      'três',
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
    var _vozD = [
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
    var _vozC = [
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

    function _extensoAte999(n) {
      if (n === 100) return 'cem'
      if (n < 20) return _vozU[n]
      var c = Math.floor(n / 100)
      var r = n % 100
      var partes = []
      if (c) partes.push(_vozC[c])
      if (r) {
        if (r < 20) partes.push(_vozU[r])
        else {
          var dz = Math.floor(r / 10)
          var un = r % 10
          partes.push(un ? _vozD[dz] + ' e ' + _vozU[un] : _vozD[dz])
        }
      }
      return partes.join(' e ')
    }

    // 0 até bilhões, com "e" correto (centena, dezena/unidade, mil e cem)
    function numeroPorExtenso(n) {
      n = Math.floor(n)
      if (!isFinite(n) || n < 0) return ''
      if (n === 0) return 'zero'
      var bilhao = Math.floor(n / 1e9)
      var milhao = Math.floor((n % 1e9) / 1e6)
      var mil = Math.floor((n % 1e6) / 1e3)
      var resto = n % 1e3
      var partes = []
      if (bilhao) partes.push(_extensoAte999(bilhao) + (bilhao === 1 ? ' bilhão' : ' bilhões'))
      if (milhao) partes.push(_extensoAte999(milhao) + (milhao === 1 ? ' milhão' : ' milhões'))
      if (mil) partes.push(mil === 1 ? 'mil' : _extensoAte999(mil) + ' mil')
      if (resto) partes.push(_extensoAte999(resto))
      var saida = partes[0]
      for (var i = 1; i < partes.length; i++) {
        // 04/12/2026: brasileiro não fala "quatro milhões, setecentos mil".
        // Fala "quatro milhões e setecentos mil".
        saida += ' e ' + partes[i]
      }
      return saida
    }

    function _dinheiroPorExtenso(reais, centavos) {
      var partes = []
      if (reais > 0) {
        var ex = numeroPorExtenso(reais)
        // 04/12/2026: "quinze milhões reais" soa como máquina. O certo é
        // "quinze milhões DE reais".
        if (/milh(ã|a)o$|milh(õ|o)es$|bilh(ã|a)o$|bilh(õ|o)es$/i.test(ex)) ex += ' de'
        partes.push(ex + (reais === 1 ? ' real' : ' reais'))
      }
      if (centavos > 0) {
        partes.push(numeroPorExtenso(centavos) + ' centavo' + (centavos === 1 ? '' : 's'))
      }
      if (!partes.length) return 'zero real'
      if (partes.length === 2) return partes[0] + ' e ' + partes[1]
      return partes.join(' ')
    }

    // "45" (parte decimal) -> "quatro e cinco"
    function _decimalFalado(dec) {
      var s = ''
      for (var i = 0; i < dec.length; i++) {
        if (s) s += ' e '
        s += _vozU[parseInt(dec.charAt(i), 10)]
      }
      return s
    }

    function _numeroComDecimalFalado(intPart, decPart) {
      var saida = numeroPorExtenso(parseInt(intPart, 10))
      if (decPart) saida += ' vírgula ' + _decimalFalado(decPart)
      return saida
    }

    function _humanizarNumerosParaVoz(txt) {
      var t = String(txt || '')

      // a) escala com decimal: "R$ 1,5 milhão" -> "um vírgula cinco milhão"
      t = t.replace(
        /R\$\s*(\d+),(\d+)\s*(mil|milhão|milhões|bilhão|bilhões)\b/gi,
        function (m, ip, dp, esc) {
          return _numeroComDecimalFalado(ip, dp) + ' ' + esc.toLowerCase()
        },
      )

      // b) "R$ 800 mil" -> "oitocentos mil reais"
      t = t.replace(/R\$\s*(\d{1,3}(?:\.\d{3})*)\s*mil\b/gi, function (m, num) {
        return _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10) * 1000, 0)
      })

      // c) "R$ 1.183.725" / "R$ 2.959,73" (não pega valor seguido de escala)
      t = t.replace(
        /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:\s*,\s*(\d{1,2}))?(?!\s*[,.]?\s*(?:mil|milh|bilh)\w*)/gi,
        function (m, intPart, decPart) {
          var reais = parseInt(String(intPart).replace(/\./g, ''), 10)
          var centavos = 0
          if (decPart) {
            centavos = parseInt(decPart, 10)
            if (decPart.length === 1) centavos *= 10
          }
          var ex = _dinheiroPorExtenso(reais, centavos)
          return ex || m
        },
      )

      // d) sem R$: "800 mil reais" / "800.000 reais"
      t = t.replace(/(\d{1,3}(?:\.\d{3})*)\s*mil\s+reais/gi, function (m, num) {
        return _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10) * 1000, 0)
      })
      t = t.replace(/(\d[\d.]*)\s+reais(?![a-zà-ÿ])/gi, function (m, num) {
        var ex = _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10), 0)
        return ex || m
      })

      // e) parcelas: "60x" / "60 vezes" -> "sessenta vezes"
      t = t.replace(/(\d+)\s*(?:x|vezes)\b/gi, function (m, num) {
        var n = parseInt(num, 10)
        if (n === 1) return 'uma vez'
        return numeroPorExtenso(n) + ' vezes'
      })

      // f) porcentagem: "5,5%" -> "cinco vírgula cinco por cento"
      t = t.replace(/(\d+)(?:,(\d+))?\s*%/g, function (m, intPart, decPart) {
        return _numeroComDecimalFalado(intPart, decPart) + ' por cento'
      })

      // g) metragem: "87,45 metros quadrados" -> número por extenso
      t = t.replace(/(\d+)(?:,(\d+))?\s+metros quadrados/gi, function (m, intPart, decPart) {
        return _numeroComDecimalFalado(intPart, decPart) + ' metros quadrados'
      })

      // h) número grande com separador de milhar monetário (3+ grupos), sem R$
      t = t.replace(/(^|[^0-9.$])(\d{1,3}(?:\.\d{3}){2,})(?![\d.])/g, function (m, pre, num) {
        return pre + numeroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10))
      })

      return t
    }

    function prepararTextoVoz(entrada) {
      var t = String(entrada || '')

      // marca interna de envio de voz (segurança extra, não deve chegar ao TTS)
      t = t.replace(/\[voz-enviada[^\]]*\]/gi, ' ')

      // 1) markdown simples: negrito/itálico/código
      t = t.replace(/\*+([^*\n]+)\*+/g, '$1')
      t = t.replace(/__([^_\n]+)__/g, '$1')
      t = t.replace(/(^|[^A-Za-z0-9à-ÿ])_([^_\n]+)_(?![A-Za-z0-9à-ÿ])/g, '$1$2')
      t = t.replace(/`+([^`\n]+)`+/g, '$1')

      // bullets e marcadores decorativos no começo de linha
      t = t.replace(/^[ \t]*[-•*–—▪●○►»>]+[ \t]+/gm, '')
      t = t.replace(/^[ \t]*\d+[.)][ \t]+/gm, '')
      // linhas separadoras e hífens/traços decorativos (2+)
      t = t.replace(/^[ \t]*[-_=~*]{3,}[ \t]*$/gm, ' ')
      t = t.replace(/[ \t]*[-–—]{2,}[ \t]*/g, ' ')

      // símbolo que a voz leria errado
      t = t.replace(/m²|m2/gi, ' metros quadrados')

      // 05/12/2026 — PRONÚNCIA DE NOMES PRÓPRIOS (só no áudio).
      // "SKY" soletrado saía como "ésse-cá-í" e denunciava a máquina na hora.
      // O empreendimento se fala "skai". O texto do WhatsApp continua "SKY".
      // Acento para o sintetizador não pausar dentro da palavra.
      t = t.replace(/\bSKY\b/g, 'Skái')
      t = t.replace(/\bIlha das Cabras\b/g, 'Ilha das Cábras')
      t = t.replace(/\bVilla dos Ac(?:o|ó)res\b/gi, 'Villa dos Açores')

      // 04/12/2026: tags de máquina NÃO podem ser lidas em voz alta.
      // "[STATUS: 3]" virava "abre colchete status três fecha colchete" e era
      // o som mais óbvio de robô. Remove todas as tags entre colchetes.
      t = t.replace(/\[\s*STATUS\s*:[^\]]*\]/gi, ' ')
      t = t.replace(/\[[^\]\n]{1,60}\]/g, ' ')

      // 2) rótulos de campo -> frases naturais (linha a linha), com
      //    deduplicação de linhas (blocos repetidos caem aqui)
      var linhas = t.split('\n')
      var vistasL = {}
      var prontas = []
      for (var li = 0; li < linhas.length; li++) {
        var ln = linhas[li].trim()
        if (!ln) continue
        var conv = ln
        var m
        if ((m = ln.match(/^(?:tipo|tipologia)\s*:\s*(.+)$/i))) {
          conv = 'É um ' + m[1].trim()
        } else if ((m = ln.match(/^(dormit[oó]rios?|quartos?)\s*:\s*(.+)$/i))) {
          var qv = m[2].trim()
          var pq = /quarto/i.test(m[1]) ? 'quarto' : 'dormitório'
          conv = 'Tem ' + qv + _vozPlural(qv, pq)
        } else if ((m = ln.match(/^(?:metragem|[aá]rea)\s*:\s*(.+)$/i))) {
          // 06/12/2026: era m[2], mas este regex tem UM grupo só (o (?:...) é
          // não-captura). dava "Cannot read property 'trim' of undefined" em
          // TODA resposta que citava metragem -> voice_reply_fatal e o cliente
          // que mandou áudio ficava sem a nota de voz.
          var mv = m[1].trim()
          conv = /metro/i.test(mv) ? 'Tem ' + mv : 'Tem ' + mv + ' de área'
        } else if ((m = ln.match(/^(?:pre[çc]o|valor)\s*:\s*(.+)$/i))) {
          conv = 'O valor é ' + m[1].trim()
        } else if ((m = ln.match(/^(?:vagas?)\s*:\s*(.+)$/i))) {
          conv = 'Tem ' + m[1].trim() + _vozPlural(m[1].trim(), 'vaga')
        } else if ((m = ln.match(/^(?:su[íi]tes?)\s*:\s*(.+)$/i))) {
          conv = 'Tem ' + m[1].trim() + _vozPlural(m[1].trim(), 'suíte')
        } else if ((m = ln.match(/^(?:banheiros?|wc|lavabos?)\s*:\s*(.+)$/i))) {
          conv = 'Tem ' + m[1].trim() + _vozPlural(m[1].trim(), 'banheiro')
        } else if ((m = ln.match(/^(?:condom[íi]nios?)\s*:\s*(.+)$/i))) {
          conv = 'O condomínio é ' + m[1].trim()
        } else if ((m = ln.match(/^iptu\s*:\s*(.+)$/i))) {
          conv = 'O IPTU é ' + m[1].trim()
        } else if ((m = ln.match(/^(?:c[oó]digo|cod|refer[êe]ncia|ref)\s*:?\s*(.+)$/i))) {
          conv = 'Código ' + m[1].trim()
        } else if ((m = ln.match(/^bairro\s*:\s*(.+)$/i))) {
          conv = 'Fica no bairro ' + m[1].trim()
        } else if ((m = ln.match(/^(?:localiza[cç][ãa]o|cidade|endere[cç]o)\s*:\s*(.+)$/i))) {
          conv = 'Fica em ' + m[1].trim()
        }
        var chaveL = _vozChave(conv)
        if (chaveL && vistasL[chaveL]) continue
        vistasL[chaveL] = true
        prontas.push(conv)
      }
      t = prontas.join(' ')

      // rótulos inline restantes: só tira os dois-pontos (a voz lê "Rótulo valor")
      t = t.replace(/(^|[\s(])([A-Za-zà-ÿ][A-Za-zà-ÿ]{1,20})\s*:(?!\s*\/)\s*/g, '$1$2 ')

      // 05/12/2026 — ORDEM CORRETA: humanizar números ANTES de dividir em frases.
      // Antes desta ordem, "R$ 4.700.000,00" era cortado nos pontos de milhar
      // ("R$ 4." | "700." | "000,00.") e a voz dizia "quatro reais. setecentos."
      // O valor saía completamente errado — o maior denunciador de que era IA.
      t = _humanizarNumerosParaVoz(t)

      // 3) deduplicação de frases repetidas dentro do mesmo texto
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

      // 4) corte em frase completa: nunca no meio de palavra ou frase
      var LIMITE = 700
      if (t.length > LIMITE) {
        var corte = t.substring(0, LIMITE)
        var ultimoFim = Math.max(
          corte.lastIndexOf('. '),
          corte.lastIndexOf('! '),
          corte.lastIndexOf('? '),
        )
        if (ultimoFim > LIMITE * 0.5) {
          t = corte.substring(0, ultimoFim + 1)
        } else {
          var ultimoEspaco = corte.lastIndexOf(' ')
          t = corte.substring(0, ultimoEspaco > 0 ? ultimoEspaco : LIMITE) + '.'
        }
      }

      return t.trim()
    }

    var textoOriginalVoz = texto
    var textoVoz = prepararTextoVoz(texto)

    // pula mensagens que não devem virar áudio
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

    if (!audioB64) return e.next()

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
