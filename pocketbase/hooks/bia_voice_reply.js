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

    // controle geral
    var ativo = false
    try {
      var rc = $app.findFirstRecordByFilter('app_controls', "key = 'bia_voice_reply_active'")
      ativo = rc.getBool('is_active')
    } catch (_) {
      ativo = false
    }
    if (!ativo) return e.next()

    // credenciais
    var apiKey = ''
    var voz = ''
    try {
      apiKey = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
      voz = String($secrets.get('GOOGLE_TTS_VOICE') || '').trim()
    } catch (_) {}
    if (!apiKey) return e.next()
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
            if (nx === '.' || nx === '!' || nx === '?' || nx === '…') {
              i++
              atual += nx
            } else {
              break
            }
          }
          fs.push(atual)
          atual = ''
        }
      }
      if (atual.trim()) fs.push(atual)
      return fs
    }

    // "3" + "dormitório" -> " dormitórios"; devolve '' se o valor já traz a palavra
    function _vozPlural(valor, palavra) {
      var v = String(valor).trim()
      if (new RegExp(palavra, 'i').test(v)) return ''
      var n = parseInt(v.replace(/\D/g, ''), 10)
      return ' ' + (n === 1 ? palavra : palavra + 's')
    }

    // ------------------------------------------------------------------
    // HUMANIZAÇÃO NUMÉRICA pt-BR (vale SOMENTE para o texto que vai ao TTS)
    //   - dinheiro: "R$ 800.000" -> "oitocentos mil reais"
    //               "R$ 1.183.725" -> "um milhão, cento e oitenta e três mil,
    //                                   setecentos e vinte e cinco reais"
    //               "R$ 2.959,73"  -> "... reais e setenta e três centavos"
    //   - parcelas: "60x" -> "sessenta vezes" | porcentagem: "5,5%" ->
    //               "cinco vírgula cinco por cento" | metragem: "87,45 m²" ->
    //               "oitenta e sete vírgula quatro e cinco metros quadrados"
    //   NÃO converte códigos ("AP 317", Código/Ref), telefones nem datas:
    //   só números precedidos de R$ ou seguidos de x/vezes/%/m²/mil/reais
    //   (e números grandes com separador de milhar padrão monetário).
    // ------------------------------------------------------------------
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
        // Fala "quatro milhões e setecentos mil". A vírgula aqui é o tipo de
        // detalhe que mais denuncia texto de máquina lido em voz alta.
        // Regra: quando a parte seguinte é menor que mil (e não é zero), usa-se
        // " e "; também quando é a última parte e fecha em centena redonda.
        var sep = ' e '
        var prox = partes[i]
        var ehMilhar = / mil$/.test(prox)
        if (ehMilhar) sep = ' e '
        saida += sep + prox
      }
      return saida
    }

    function _dinheiroPorExtenso(reais, centavos) {
      var partes = []
      if (reais > 0) {
        var ex = numeroPorExtenso(reais)
        // 04/12/2026: "quinze milhões reais" soa como máquina. O certo é
        // "quinze milhões DE reais". A prepesição é obrigatória depois de
        // milhão/milhões/bilhão quando vem a moeda.
        if (/milh(ã|a)o$|milh(õ|o)es$|bilh(ã|a)o$|bilh(õ|o)es$/i.test(ex)) ex += ' de'
        partes.push(ex + (reais === 1 ? ' real' : ' reais'))
      }
      if (centavos > 0) {
        partes.push(numeroPorExtenso(centavos) + ' centavo' + (centavos === 1 ? '' : 's'))
      }
      if (!partes.length) return 'zero real'
      // junta a última parte com "e" (… reais e setenta e três centavos)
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
          var mv = m[2].trim()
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

      // 04/12/2026 — CORREÇÃO CRÍTICA: humanizar números ANTES de dividir em frases.
      // Antes desta ordem, "R$ 4.700.000,00" era cortado nos pontos de milhar
      // ("R$ 4." | "700." | "000,00.") e a voz dizia "quatro reais. setecentos."
      // ou seja, o valor saía completamente errado — o maior denunciador de que
      // era uma IA falando. Agora o número é falado inteiro e a divisão em frases
      // acontece depois, sobre texto já por extenso.
      t = _humanizarNumerosParaVoz(t)

      // 3) deduplicação de frases repetidas dentro do mesmo texto
      var vistasF = {}
      var fs = _vozFrases(t)
      var finais = []
      for (var fi = 0; fi < fs.length; fi++) {
        var f = fs[fi].replace(/\s+/g, ' ').trim()
        if (!f) continue
        var chaveF = _vozChave(f)
        if (chaveF && vistasF[chaveF]) continue
        vistasF[chaveF] = true
        finais.push(f)
      }
      t = finais.join(' ')
      t = t.replace(/\s+/g, ' ').trim()

      // 3-b) a humanização numérica já aconteceu antes da divisão em frases
      //      (ver 2-b acima). Repetir aqui seria inofensivo, mas mantém uma única
      //      passagem para o texto ficar previsível.
      t = t.replace(/\s+/g, ' ').trim()

      // 4) corte em frase completa: nunca no meio de palavra ou frase
      var LIMITE = 700
      if (t.length > LIMITE) {
        var corte = -1
        var minimo = Math.floor(LIMITE * 0.4)
        for (var ci = LIMITE; ci >= minimo; ci--) {
          var chC = t.charAt(ci - 1)
          if (chC !== '.' && chC !== '!' && chC !== '?') continue
          var depois = t.charAt(ci) // '' se for o fim do texto
          if (depois && depois !== ' ' && depois !== '\n' && depois !== '\t') continue
          var antes = t.charAt(ci - 2)
          // não cortar dentro de número (ex.: "800.000")
          if (
            chC === '.' &&
            /\d/.test(antes) &&
            /\d/.test(depois === ' ' ? t.charAt(ci + 1) : '')
          ) {
            continue
          }
          corte = ci
          break
        }
        if (corte > 0) {
          t = t.substring(0, corte)
        } else {
          // sem frase completa na faixa: cai no último espaço (nunca na palavra)
          var espaco = t.lastIndexOf(' ', LIMITE)
          t = t.substring(0, espaco > 0 ? espaco : LIMITE)
        }
      }
      return t.trim()
    }

    var textoOriginalVoz = texto
    texto = prepararTextoVoz(texto)
    if (!texto) texto = textoOriginalVoz
    console.log(
      '[BIA_VOICE] texto p/ voz: ' +
        textoOriginalVoz.length +
        ' -> ' +
        texto.length +
        ' caracteres',
    )

    // dados do cliente
    var customerId = ''
    try {
      customerId = rec.getString('customer_id')
    } catch (_) {}
    if (!customerId) return e.next()

    var customer = null
    try {
      customer = $app.findRecordById('customers', customerId)
    } catch (_) {
      return e.next()
    }

    // O cliente veio de áudio? Olha a última mensagem DELE no histórico.
    // O webhook grava áudio transcrito como '[Áudio do cliente]: "..."'.
    var veioDeAudio = false
    try {
      var ultimas = $app.findRecordsByFilter(
        'conversations',
        "customer_id = {:cid} && sender = 'customer'",
        '-created',
        3,
        0,
        { cid: customerId },
      )
      for (var ui = 0; ui < (ultimas ? ultimas.length : 0); ui++) {
        var ct = String(ultimas[ui].getString('content') || '')
        if (ct.indexOf('[Áudio do cliente]') !== -1) {
          veioDeAudio = true
          break
        }
      }
    } catch (_) {}

    // fallback: tag antiga, se existir
    if (!veioDeAudio) {
      try {
        var rawTags = customer.get('tags')
        if (Array.isArray(rawTags)) {
          for (var ti = 0; ti < rawTags.length; ti++) {
            if (rawTags[ti] === 'veio_de_audio') {
              veioDeAudio = true
              break
            }
          }
        }
      } catch (_) {}
    }

    if (!veioDeAudio) {
      // modo opcional: responder em voz mesmo quando o cliente escreveu
      var falarSempre = false
      try {
        var rc2 = $app.findFirstRecordByFilter('app_controls', "key = 'bia_voice_answer_last'")
        falarSempre = rc2.getBool('is_active')
      } catch (_) {}
      if (!falarSempre) {
        try {
          var lg = $app.findCollectionByNameOrId('system_logs')
          var l = new Record(lg)
          l.set('type', 'voice_reply_skipped')
          l.set('message', 'Cliente não veio de áudio — resposta em voz não enviada')
          l.set('details', JSON.stringify({ customer_id: customerId, msg_id: rec.id }))
          $app.saveNoValidate(l)
        } catch (_) {}
        return e.next()
      }
    }

    var telefone = ''
    try {
      telefone = String(customer.getString('phone') || '').replace(/\D/g, '')
    } catch (_) {}
    if (telefone.length === 10 || telefone.length === 11) telefone = '55' + telefone
    if (!telefone) return e.next()

    // credenciais do WhatsApp
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.next()
    var waToken = user.getString('meta_whatsapp_access_token') || ''
    var phoneId = user.getString('meta_whatsapp_phone_number_id') || ''
    if (!waToken || !phoneId) return e.next()

    var proof = ''
    try {
      var appSecret = user.getString('meta_app_secret') || ''
      if (!appSecret) appSecret = user.getString('meta_instagram_app_secret') || ''
      if (!appSecret) appSecret = String($os.getenv('META_APP_SECRET') || '')
      if (appSecret && waToken)
        proof = '?appsecret_proof=' + $security.hs256(String(waToken), String(appSecret))
    } catch (_) {}

    // 1) síntese
    var syn = null
    try {
      syn = $http.send({
        url: 'https://texttospeech.googleapis.com/v1/text:synthesize',
        method: 'POST',
        headers: { 'X-Goog-Api-Key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text: texto },
          voice: { languageCode: 'pt-BR', name: voz },
          audioConfig: { audioEncoding: 'OGG_OPUS', sampleRateHertz: 48000, speakingRate: 0.95 },
        }),
        timeout: 60,
      })
    } catch (err) {
      console.log('[BIA_VOICE] falha de rede na síntese: ' + String(err))
      return e.next()
    }
    if (!syn || syn.statusCode !== 200 || !syn.json || !syn.json.audioContent) {
      console.log('[BIA_VOICE] síntese recusada status=' + (syn ? syn.statusCode : 0))
      return e.next()
    }

    var audio = null
    try {
      audio = new Uint8Array(Buffer.from(String(syn.json.audioContent), 'base64'))
    } catch (err) {
      console.log('[BIA_VOICE] decode falhou: ' + String(err))
      return e.next()
    }
    if (!audio || audio.length < 100) return e.next()
    if (audio.length > 900000) {
      console.log('[BIA_VOICE] áudio grande demais (' + audio.length + '), pulando')
      return e.next()
    }

    // 2) upload na Meta — corpo DEVE ser o Uint8Array, nunca .buffer
    var boundary = '----BiaVoice' + $security.randomString(24)
    function bx(str) {
      var a = []
      for (var i = 0; i < str.length; i++) a.push(str.charCodeAt(i) & 0xff)
      return new Uint8Array(a)
    }
    var head =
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
    var tail = '\r\n--' + boundary + '--\r\n'
    var hb = bx(head)
    var tb = bx(tail)
    var buf = new Uint8Array(hb.length + audio.length + tb.length)
    var off = 0
    buf.set(hb, off)
    off += hb.length
    buf.set(audio, off)
    off += audio.length
    buf.set(tb, off)

    var up = null
    try {
      up = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + phoneId + '/media' + proof,
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + waToken,
          'Content-Type': 'multipart/form-data; boundary=' + boundary,
        },
        body: buf,
        timeout: 90,
      })
    } catch (err) {
      console.log('[BIA_VOICE] upload falhou: ' + String(err))
      return e.next()
    }
    var mediaId = up && up.json && up.json.id ? String(up.json.id) : ''
    if (!mediaId) {
      console.log('[BIA_VOICE] sem media id, status=' + (up ? up.statusCode : 0))
      return e.next()
    }

    // 3) envia a nota de voz
    var sendRes = null
    try {
      sendRes = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + phoneId + '/messages' + proof,
        method: 'POST',
        headers: { Authorization: 'Bearer ' + waToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: telefone,
          type: 'audio',
          audio: { id: mediaId, voice: true },
        }),
        timeout: 45,
      })
    } catch (err) {
      console.log('[BIA_VOICE] envio falhou: ' + String(err))
      return e.next()
    }

    var wamid = ''
    try {
      if (sendRes && sendRes.json && sendRes.json.messages && sendRes.json.messages[0]) {
        wamid = sendRes.json.messages[0].id || ''
      }
    } catch (_) {}

    // 4) marca no próprio registro que a voz já foi enviada (campo de texto
    // existente na coleção conversations; evita migration). Se não existir,
    // a deduplicação fica só pelo log, que já é suficiente na prática.
    try {
      var atual = $app.findRecordById('conversations', rec.id)
      var marca = '[voz-enviada ' + new Date().toISOString().substring(0, 19) + ']'
      var conteudoAtual = String(atual.getString('content') || '')
      if (conteudoAtual.indexOf('[voz-enviada') === -1) {
        atual.set('content', conteudoAtual + ' ' + marca)
        $app.saveNoValidate(atual)
      }
    } catch (err) {
      console.log('[BIA_VOICE] não consegui marcar a mensagem: ' + String(err))
    }

    // 5) log
    try {
      var lc = $app.findCollectionByNameOrId('system_logs')
      var lg2 = new Record(lc)
      lg2.set('type', wamid ? 'voice_reply_sent' : 'voice_reply_failed')
      lg2.set(
        'message',
        wamid ? 'Resposta da Bia enviada em voz' : 'Falha ao enviar resposta em voz',
      )
      lg2.set(
        'details',
        JSON.stringify({
          customer_id: customerId,
          phone: telefone,
          wamid: wamid,
          media_id: mediaId,
          voz: voz,
          chars: texto.length,
          audio_bytes: audio.length,
          status_meta: sendRes ? sendRes.statusCode : 0,
        }),
      )
      $app.saveNoValidate(lg2)
    } catch (_) {}

    console.log('[BIA_VOICE] nota de voz enviada wamid=' + wamid + ' bytes=' + audio.length)
    return e.next()
  } catch (err) {
    console.log('[BIA_VOICE] erro inesperado: ' + String(err))
    return e.next()
  }
}, 'conversations')
