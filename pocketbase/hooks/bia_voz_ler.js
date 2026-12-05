// O QUE A VOZ VAI LER — mostra o texto do áudio, sem sintetizar
//
// GET /backend/v1/bia/voz/ler?k=brf-analista-2026&msg=...
//   -> devolve o texto original (o que vai no WhatsApp) e o texto que a voz lê.
//
// Serve para o Mauro conferir a pronúncia de valores SEM gastar TTS e SEM
// enviar áudio a cliente nenhum. Reproduz a preparação do bia_voice_reply.js.
routerAdd('GET', '/backend/v1/bia/voz/ler', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var msg = String(q.get('msg') || '').trim()
    if (!msg) {
      // exemplo padrão: a resposta real de hoje sobre o AP317
      msg =
        'Temos um apartamento de alto padrão em Coqueiros, Florianópolis, com 300 m², quatro suítes e duas vagas. O valor é R$ 4.700.000,00. Considerando entrada de 20% (cerca de R$ 940 mil) e financiamento do restante, a parcela ficaria em torno de R$ 30 mil (valor estimado). Você pretende usar FGTS ou já tem uma entrada definida? [STATUS: 3]'
    }

    function _vozChave(s) {
      return String(s)
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ]+/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }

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
      for (var i = 1; i < partes.length; i++) saida += ' e ' + partes[i]
      return saida
    }

    function _dinheiroPorExtenso(reais, centavos) {
      var partes = []
      if (reais > 0) {
        var ex = numeroPorExtenso(reais)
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
      t = t.replace(
        /R\$\s*(\d+),(\d+)\s*(mil|milhão|milhões|bilhão|bilhões)\b/gi,
        function (m, ip, dp, esc) {
          return _numeroComDecimalFalado(ip, dp) + ' ' + esc.toLowerCase()
        },
      )
      t = t.replace(/R\$\s*(\d{1,3}(?:\.\d{3})*)\s*mil\b/gi, function (m, num) {
        return _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10) * 1000, 0)
      })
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
      t = t.replace(/(\d{1,3}(?:\.\d{3})*)\s*mil\s+reais/gi, function (m, num) {
        return _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10) * 1000, 0)
      })
      t = t.replace(/(\d[\d.]*)\s+reais(?![a-zà-ÿ])/gi, function (m, num) {
        var ex = _dinheiroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10), 0)
        return ex || m
      })
      t = t.replace(/(\d+)\s*(?:x|vezes)\b/gi, function (m, num) {
        var n = parseInt(num, 10)
        if (n === 1) return 'uma vez'
        return numeroPorExtenso(n) + ' vezes'
      })
      t = t.replace(/(\d+)(?:,(\d+))?\s*%/g, function (m, intPart, decPart) {
        return _numeroComDecimalFalado(intPart, decPart) + ' por cento'
      })
      t = t.replace(/(\d+)(?:,(\d+))?\s+metros quadrados/gi, function (m, intPart, decPart) {
        return _numeroComDecimalFalado(intPart, decPart) + ' metros quadrados'
      })
      t = t.replace(/(^|[^0-9.$])(\d{1,3}(?:\.\d{3}){2,})(?![\d.])/g, function (m, pre, num) {
        return pre + numeroPorExtenso(parseInt(String(num).replace(/\./g, ''), 10))
      })
      return t
    }

    function prepararTextoVoz(entrada) {
      var t = String(entrada || '')
      t = t.replace(/\[voz-enviada[^\]]*\]/gi, ' ')
      t = t.replace(/\*+([^*\n]+)\*+/g, '$1')
      t = t.replace(/__([^_\n]+)__/g, '$1')
      t = t.replace(/`+([^`\n]+)`+/g, '$1')
      t = t.replace(/^[ \t]*[-•*–—▪●○►»>]+[ \t]+/gm, '')
      t = t.replace(/[ \t]*[-–—]{2,}[ \t]*/g, ' ')
      t = t.replace(/m²|m2/gi, ' metros quadrados')

      // PRODUÇÃO: mesma substituição do hook real, para esta conferência não mentir
      t = t.replace(/\bSKY\b/g, 'Skái')
      t = t.replace(/\bIlha das Cabras\b/g, 'Ilha das Cábras')
      t = t.replace(/\bVilla dos Ac(?:o|ó)res\b/gi, 'Villa dos Açores')

      t = t.replace(/\[\s*STATUS\s*:[^\]]*\]/gi, ' ')
      t = t.replace(/\[[^\]\n]{1,60}\]/g, ' ')
      var linhas = t.split('\n')
      var prontas = []
      for (var li = 0; li < linhas.length; li++) {
        var ln = linhas[li].trim()
        if (!ln) continue
        var conv = ln
        var m
        if ((m = ln.match(/^(?:tipo|tipologia)\s*:\s*(.+)$/i))) conv = 'É um ' + m[1].trim()
        else if ((m = ln.match(/^(dormit[oó]rios?|quartos?)\s*:\s*(.+)$/i))) {
          var qv = m[2].trim()
          var pq = /quarto/i.test(m[1]) ? 'quarto' : 'dormitório'
          conv = 'Tem ' + qv + _vozPlural(qv, pq)
        } else if ((m = ln.match(/^(?:pre[çc]o|valor)\s*:\s*(.+)$/i)))
          conv = 'O valor é ' + m[1].trim()
        else if ((m = ln.match(/^(?:vagas?)\s*:\s*(.+)$/i))) {
          conv = 'Tem ' + m[1].trim() + _vozPlural(m[1].trim(), 'vaga')
        }
        prontas.push(conv)
      }
      t = prontas.join(' ')

      // avaliação de código (EVAL): não usar — substituído por replace simples
      t = t.replace(/(^|[\s(])([A-Za-zà-ÿ][A-Za-zà-ÿ]{1,20})\s*:(?!\s*\/)\s*/g, '$1$2 ')

      // CORREÇÃO 04/12/2026: humanizar ANTES de dividir em frases
      t = _humanizarNumerosParaVoz(t)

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
      return t
    }

    return e.json(200, {
      ok: true,
      original: msg,
      original_chars: msg.length,
      voz: prepararTextoVoz(msg),
      voz_chars: prepararTextoVoz(msg).length,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
