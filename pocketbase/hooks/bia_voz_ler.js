// O QUE A VOZ VAI LER — mostra o texto do áudio, sem sintetizar
//
// GET /backend/v1/bia/voz/ler?k=brf-analista-2026&msg=...
//
// Serve para o Mauro conferir a pronúncia SEM gastar TTS e SEM enviar áudio a
// cliente nenhum.
//
// ⚠️ ESTA ROTA REPRODUZ O CÓDIGO DE bia_voice_reply.js. Se os dois divergirem,
// a conferência MENTE — e já aconteceu em 07/12/2026: corrigi o hook e a rota
// continuou com a versão antiga ("três reais 138 mil"). Ao mexer em um, mexer
// no outro, e provar pela rota.
routerAdd('GET', '/backend/v1/bia/voz/ler', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var msg = String(q.get('msg') || '').trim()
    if (!msg) {
      msg =
        'Temos um apartamento de alto padrão em Coqueiros, Florianópolis, com 300 m², quatro suítes e duas vagas. O valor é R$ 4.700.000,00.'
    }

    // =====================================================================
    // BLOCO IDÊNTICO AO DE bia_voice_reply.js (não alterar só aqui)
    // =====================================================================
    var U = [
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
    var UF = [
      'zero',
      'uma',
      'duas',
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
    var DZ = [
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
    var CE = [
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

    var FEMININOS =
      /^(vaga|vagas|su[ií]te|su[ií]tes|garagem|garagens|unidade|unidades|cota|cotas|parcela|parcelas|entrada|entradas|vista|vistas|sala|salas|torre|torres|piscina|piscinas)/i

    function _ate999(n, fem) {
      n = Math.floor(n)
      if (n === 0) return ''
      if (n === 100) return 'cem'
      var un = fem ? UF : U
      var p = []
      var c = Math.floor(n / 100)
      var r = n % 100
      if (c > 0) p.push(fem ? CE[c].replace(/os$/, 'as') : CE[c])
      if (r > 0) {
        if (r < 20) p.push(un[r])
        else {
          var d = Math.floor(r / 10)
          var ult = r % 10
          p.push(ult > 0 ? DZ[d] + ' e ' + un[ult] : DZ[d])
        }
      }
      return p.join(' e ')
    }

    function cardinal(n, fem) {
      n = Math.floor(Math.abs(Number(n) || 0))
      if (n === 0) return 'zero'
      var partes = []
      var milhoes = Math.floor(n / 1000000)
      var resto = n % 1000000
      var mil = Math.floor(resto / 1000)
      var ultimo = resto % 1000
      if (milhoes > 0)
        partes.push(milhoes === 1 ? 'um milhão' : _ate999(milhoes, false) + ' milhões')
      if (mil > 0) partes.push(mil === 1 ? 'mil' : _ate999(mil, false) + ' mil')
      if (ultimo > 0) partes.push(_ate999(ultimo, fem))
      if (partes.length === 1) return partes[0]
      return partes.slice(0, -1).join(' e ') + ' e ' + partes[partes.length - 1]
    }

    function parseNum(tok) {
      var t = String(tok).replace(/[\s\u00a0]/g, '')
      var cents = 0
      var m = t.match(/^([\d.]+),(\d{1,2})$/)
      if (m) {
        cents = parseInt((m[2] + '00').substring(0, 2), 10)
        t = m[1]
      }
      t = t.replace(/\./g, '')
      var inteiro = parseInt(t, 10)
      if (isNaN(inteiro)) return null
      return { inteiro: inteiro, cents: cents }
    }

    function valorFalado(tok) {
      var p = parseNum(tok)
      if (!p) return null
      if (p.inteiro < 1000) {
        var t = cardinal(p.inteiro) + ' reais'
        if (p.cents > 0) t += ' e ' + cardinal(p.cents) + ' centavos'
        return t
      }
      if (p.inteiro >= 100000) {
        return cardinal(Math.floor(p.inteiro / 1000) * 1000) + ' reais'
      }
      return cardinal(p.inteiro) + ' reais'
    }

    function resumoFalado(textoEntrada) {
      var entrada = String(textoEntrada || '').replace(/\[[^\]]*\]/g, ' ')
      var linhas = entrada.split(/\n+/)

      var HE_CABECALHO =
        /^(tipologias?|valores|pre[çc]os|localiza[çc][ãa]o|conceito|acabamento|lazer|diferenciais|caracter[íi]sticas|informa[çc][õo]es|resumo|detalhes|observa[çc][õo]es|pagamento|condi[çc][õo]es|unidades)\b/i

      var frasesProsa = []
      var itens = []
      var titulos = []

      for (var i = 0; i < linhas.length; i++) {
        var l = String(linhas[i] || '').trim()
        if (!l) continue
        var limpo = l.replace(/[*_`]/g, ' ').replace(/\s+/g, ' ').trim()
        if (!limpo) continue

        var heItem =
          /^[\u2022\u00b7\u25e6\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1\u2013\u2014-]\s+/.test(l) ||
          /^\d+[.)]\s+/.test(l) ||
          (l.match(/\|/g) || []).length >= 2 ||
          (l.match(/\u2014/g) || []).length >= 2

        if (heItem) {
          itens.push(
            limpo
              .replace(
                /^[\u2022\u00b7\u25e6\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1\u2013\u2014-]+\s+/,
                '',
              )
              .replace(/^\d+[.)]\s+/, '')
              .trim(),
          )
          continue
        }

        var semDoisPontos = limpo.replace(/\s*:$/, '')
        if (HE_CABECALHO.test(semDoisPontos) && semDoisPontos.split(/\s+/).length <= 6) {
          titulos.push(semDoisPontos)
          continue
        }
        if (limpo.split(/\s+/).length <= 5 && !/[.!?]$/.test(limpo)) {
          titulos.push(limpo)
          continue
        }

        var partes = limpo.split(/(?<=[.!?])\s+/)
        for (var q2 = 0; q2 < partes.length; q2++) {
          var f = String(partes[q2] || '').trim()
          if (f) frasesProsa.push(f)
        }
      }

      var uteis = []
      for (var k = 0; k < frasesProsa.length; k++) {
        var f2 = frasesProsa[k]
        f2 = f2.replace(/^[^.!?]*Bia da BRF[^.!?]*[.!?]\s*/i, '')
        f2 = f2.replace(/\b(Pergunta|Resposta|Observa[çc][ãa]o|Importante)\s*:\s*/gi, ' ')
        f2 = f2.trim()
        if (f2) uteis.push(f2)
      }

      var nomeAchado = ''
      for (var t0 = 0; t0 < titulos.length; t0++) {
        var cand = String(titulos[t0] || '')
          .replace(/\([^)]*\)/g, ' ')
          .trim()
        if (/^(pre[çc]os?|valores|e metragem|metragem|tipologias?|informa[çc])/i.test(cand))
          continue
        if (cand.length >= 3 && cand.length <= 42 && /[A-Za-zÀ-ÿ]/.test(cand)) {
          nomeAchado = cand.replace(/\s*[\u2013\u2014-]\s*/g, ' ').trim()
          break
        }
      }

      var pergunta = ''
      for (var q = uteis.length - 1; q >= 0; q--) {
        if (/\?\s*$/.test(uteis[q]) && uteis[q].split(/\s+/).length >= 4) {
          pergunta = uteis[q]
          break
        }
      }

      var escolhidas = []
      var total = 0
      for (var m = 0; m < uteis.length; m++) {
        var f3 = uteis[m]
        if (!f3 || f3 === pergunta) continue
        if (HE_CABECALHO.test(f3)) continue
        if ((f3.match(/R\$/g) || []).length >= 2) continue
        if (f3.split(/\s+/).length < 5) continue
        escolhidas.push(f3)
        total += f3.length
        if (total > 260 || escolhidas.length >= 2) break
      }

      // ============================================================
      // DOIS TIPOS DE RESPOSTA COM LISTA — cada um pede uma fala diferente:
      //
      // (A) TABELA DE PRECOS (item com 2+ valores): a voz NUNCA le a tabela.
      //     Ela da UM exemplo: tipologia, metragem e o valor inicial.
      //
      // (B) LISTA DE CONVERSA (seguranca, valorizacao, lazer...): aqui a voz
      //     PRECISA falar os pontos, porque eles SAO a resposta.
      // ============================================================
      var pontosFalados = ''
      var exemploTabela = ''
      var ehTabela = false
      for (var tt = 0; tt < itens.length; tt++) {
        if ((String(itens[tt] || '').match(/R\$/g) || []).length >= 2) ehTabela = true
      }

      if (ehTabela) {
        for (var ti = 0; ti < itens.length; ti++) {
          var linh = String(itens[ti] || '').trim()
          if (!linh) continue
          var mT = linh.match(/(\d+)\s*su[ií]tes?/i)
          var mA = linh.match(/(\d+(?:[.,]\d+)?)\s*m²/i)
          var mS = linh.match(/(\d+)\s*vagas?/i)
          if (!mT && !mA) continue
          var pp = []
          if (mT) pp.push(mT[1] + ' suítes')
          if (mA) pp.push('com ' + mA[1].replace(',', ' e ') + ' metros quadrados')
          if (mS) pp.push('e ' + mS[1] + ' vagas')
          var mv = linh.match(/R\$\s*([0-9][0-9\s\u00a0.,]*[0-9]|[0-9])/)
          var vt = ''
          if (mv) vt = ' O valor começa em R$ ' + mv[1] + '.'
          exemploTabela = 'Uma das opções tem ' + pp.join(' ') + '.' + vt
          break
        }
      } else if (itens.length > 0) {
        var uteisItem = []
        for (var ii = 0; ii < itens.length; ii++) {
          var itx = String(itens[ii] || '').trim()
          if (!itx) continue
          if (HE_CABECALHO.test(itx)) continue
          var rotulo = ''
          var mr = itx.match(/^([^:]{2,28}):\s*(.+)$/)
          if (mr) {
            rotulo = mr[1].trim()
            itx = mr[2].trim()
          }
          var fimFrase = itx.search(/[.;](\s|$)/)
          if (fimFrase > 20) itx = itx.substring(0, fimFrase)
          if (itx.split(/\s+/).length < 3) continue
          if (itx.length > 170) itx = itx.substring(0, 170).replace(/[\s,;]+\S*$/, '')
          uteisItem.push(rotulo ? rotulo.toLowerCase() + ': ' + itx : itx)
          if (uteisItem.length >= 3) break
        }
        if (uteisItem.length > 0) pontosFalados = uteisItem.join('. ') + '.'
      }

      // O PRECO e o que o cliente pediu: se nenhuma frase escolhida tem valor,
      // troca a ultima por uma que tenha. Audio respondendo "quanto custa" sem
      // falar preco nao serve.
      var temValor = false
      for (var vv = 0; vv < escolhidas.length; vv++) {
        if (escolhidas[vv].indexOf('R$') !== -1) temValor = true
      }
      if (!temValor && escolhidas.length > 0) {
        for (var vc = 0; vc < uteis.length; vc++) {
          var candV = uteis[vc]
          if (!candV || candV === pergunta) continue
          if (candV.indexOf('R$') === -1) continue
          if ((candV.match(/R\$/g) || []).length >= 3) continue
          escolhidas[escolhidas.length - 1] = candV
          break
        }
      }

      var base = escolhidas.join(' ').trim()

      if (!base && itens.length > 0) {
        for (var it = 0; it < itens.length; it++) {
          var item = String(itens[it] || '').trim()
          if (!item) continue
          item = item.replace(/R\$\s*[0-9][0-9\s\u00a0.,]*/g, ' ')
          item = item.replace(/\b(faixa de custo|pre[çc]o por)\b[^.;]*/gi, ' ')
          item = item.replace(/^[^:]{1,26}:\s*/, '')
          item = item
            .replace(/\s{2,}/g, ' ')
            .replace(/^[\s,;]+/, '')
            .replace(/[\s,;]+$/, '')
            .trim()
          if (item.split(/\s+/).length < 4) continue
          base = (nomeAchado ? nomeAchado + '. ' : '') + item
          break
        }
        if (base && !/[.!?]$/.test(base)) base += '.'
      }

      // TABELA tem precedencia: e o que o cliente pediu (preco, metragem).
      if (exemploTabela) {
        base = exemploTabela
      } else if (pontosFalados) {
        var abertura = escolhidas.length > 0 ? escolhidas[0] : ''
        var juntos = []
        if (abertura) juntos.push(abertura)
        juntos.push(pontosFalados)
        if (pergunta) juntos.push(pergunta)
        base = juntos.join(' ')
      }

      if (!base) base = pergunta
      if (base && pergunta && base.indexOf(pergunta) === -1) base += ' ' + pergunta

      base = base
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/\s*\.\s*\.+/g, '.')
        .replace(/,\s*,/g, ',')
        .replace(/\s{2,}/g, ' ')
        .trim()
      if (base && !/[.!?]$/.test(base)) base += '.'
      return base
    }

    function prepararTextoVoz(entrada) {
      var t = resumoFalado(entrada)

      t = t.replace(/\bR\.\s/g, 'Rua ')
      t = t.replace(/\bAv\.\s/gi, 'Avenida ')
      t = t.replace(/\bAl\.\s/gi, 'Alameda ')
      t = t.replace(/\bRod\.\s/gi, 'Rodovia ')
      t = t.replace(/\bn[º°]\.?\s*(\d)/gi, 'número $1')
      t = t.replace(/[\u2010\u2011]/g, '-')

      // PRONÚNCIA DE NOMES PRÓPRIOS (só no áudio; o texto do WhatsApp não muda).
      t = t.replace(/\bSKY\b/g, 'Skái')
      t = t.replace(/\bIlha das Cabras\b/g, 'Ilha das Cábras')
      t = t.replace(/\bVilla dos Ac(?:o|ó)res\b/gi, 'Villa dos Açores')

      t = t.replace(/\[[^\]]*\]/g, ' ')
      t = t.replace(/[*_`#]/g, ' ')
      t = t.replace(/[>]/g, ' ')
      t = t.replace(/[\u2022\u00b7\u25e6\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1]/g, ' ')
      t = t.replace(/\s*\|\s*/g, '. ')
      t = t.replace(/\([^)]*\)/g, ' ')
      t = t.replace(/\s*[\u2013\u2014]\s*(?=[A-ZÀ-Ý])/g, ', ')
      t = t.replace(/\s*[\u2013\u2014]\s*/g, '. ')
      t = t.replace(/\b([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{1,28})\s*:\s*(?=[\dR$])/g, '$1 de ')
      t = t.replace(/\s*:\s*/g, ' ')
      t = t.replace(
        /^\s*(Localiza[çc][ãa]o|Conceito|Acabamento|Lazer|Diferenciais|Valores|Pre[çc]os|Tipologias|Endere[çc]o|Observa[çc][ãa]o|Resumo|Detalhes)\b[\s.,]*/i,
        '',
      )
      t = t.replace(/\.\s+(?:a|e|o|as|os|com|em|de|fica)\s+/g, '. ')
      t = t.replace(/[≈~]/g, ' aproximadamente ')
      t = t.replace(/\s*\.\s*\.+/g, '.')
      t = t.replace(/\s+/g, ' ').trim()

      var contados = 0
      t = t.replace(/R\$\s*([0-9][0-9\s\u00a0.,]*[0-9]|[0-9])/g, function (m, tok) {
        var v = valorFalado(tok)
        if (v === null) return m
        contados++
        if (contados > 2) return 'e mais opções de valor'
        return v
      })
      t = t.replace(/R\$\s*/g, '')
      t = t.replace(/reais\s*\/\s*m²/gi, 'reais o metro quadrado')

      t = t.replace(/(\d+(?:[.,]\d+)?)\s*m²/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' metros quadrados'
      })
      t = t.replace(/m²/gi, 'metro quadrado')
      t = t.replace(/(\d+(?:[.,]\d+)?)\s*m\b(?!\w)/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' metros'
      })

      t = t.replace(/(\d+(?:[.,]\d+)?)\s*%/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' por cento'
      })

      t = t.replace(
        /\b(\d{1,2})\b(?![.,]\d)(?!\s*(?:mil|metros|vezes))/g,
        function (m, n, pos, tudo) {
          var v = parseInt(n, 10)
          if (isNaN(v) || v > 99) return m
          var seguinte = String(tudo).substring(pos + m.length, pos + m.length + 24)
          var fem = FEMININOS.test(seguinte.replace(/^\s+/, ''))
          return cardinal(v, fem)
        },
      )

      t = t.replace(/(\d+)\s*x\b/gi, function (m, n) {
        return cardinal(Number(n), false) + ' vezes'
      })

      var vistas = {}
      var finais = []
      var partes2 = t.split(/(?<=[.!?])\s+/)
      for (var k2 = 0; k2 < partes2.length; k2++) {
        var p2 = String(partes2[k2] || '').trim()
        if (!p2) continue
        var chave = p2
          .toLowerCase()
          .replace(/[^a-z0-9à-ÿ]+/gi, ' ')
          .trim()
        if (!chave || vistas[chave]) continue
        vistas[chave] = true
        finais.push(p2)
      }
      t = finais.join(' ').replace(/\s+/g, ' ').trim()
      t = t.replace(/^[\s.,;]+/, '')

      var LIMITE = 550
      if (t.length > LIMITE) {
        var corte = t.substring(0, LIMITE)
        var ultimo = Math.max(
          corte.lastIndexOf('.'),
          corte.lastIndexOf('!'),
          corte.lastIndexOf('?'),
        )
        if (ultimo > LIMITE * 0.4) corte = corte.substring(0, ultimo + 1)
        t = corte.trim()
      }

      t = t.replace(/\s*:\s*/g, '. ')

      t = t.replace(/[\u00a0]/g, ' ')
      t = t.replace(/\s+([,.;:!?])/g, '$1')
      t = t.replace(/([,.;:!?])([A-Za-zÀ-ÿ])/g, '$1 $2')
      t = t.replace(/\s*\.\s*\.+/g, '.')
      t = t.replace(/,\s*,/g, ',')
      t = t.replace(/^[\s.,;!?]+/, '')
      t = t.replace(/[\s,;]+$/, '')
      t = t.replace(/\s{2,}/g, ' ').trim()
      if (t && !/[.!?]$/.test(t)) t += '.'
      t = t.replace(/(^|[.!?]\s+)([a-zà-ÿ])/g, function (m, pre, letra) {
        return pre + letra.toUpperCase()
      })

      // rotulo de lista seguido de artigo: "Valorizacao a regiao" soa errado
      // em voz -> "Valorizacao. A regiao".
      t = t.replace(
        /\b(Valoriza[çc][ãa]o|Seguran[çc]a|Localiza[çc][ãa]o|Diferenciais)\s+(a|o|as|os|em|com)\s/g,
        function (m, rot, art) {
          return rot + '. ' + art.toUpperCase() + ' '
        },
      )

      return t
    }

    var vozFinal = prepararTextoVoz(msg)

    return e.json(200, {
      ok: true,
      original: msg,
      original_chars: msg.length,
      voz: vozFinal,
      voz_chars: vozFinal.length,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
