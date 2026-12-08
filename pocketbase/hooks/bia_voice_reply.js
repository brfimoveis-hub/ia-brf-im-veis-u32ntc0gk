/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// VOZ DA BIA — resposta em NOTA DE VOZ (hook de conversa)
//
// REGRA DO MAURO (07/12/2026): responder em voz SOMENTE quando o cliente
// mandar AUDIO. Motivo dele: "se o cliente esta num ambiente onde nao pode
// receber audio e ela manda, como fica".
//
// DOIS DEFEITOS CORRIGIDOS EM 07/12/2026
//
// A) O AUDIO ERA DESCARTADO. O hook sintetizava (gastando TTS) e fazia
//    `return e.next()`. Nunca houve codigo de envio, por isso
//    `voice_reply_sent` era sempre 0 e a Bia nunca respondeu por voz.
//    O bloco de envio agora e o MESMO caminho de /bia/voice/say:
//      - upload multipart com Uint8Array (NUNCA buf.buffer)
//      - appsecret_proof em /media e /messages
//      - POST messages com type=audio e voice=true
//
// B) A FALA NAO SOAVA HUMANA. O Mauro ouviu "três reais 138 863,74" e a
//    tabela inteira lida em voz alta. Causas medidas:
//      1. o regex de dinheiro exigia PONTO de milhar, mas a tabela do SKY
//         chega com ESPACO ("R$ 3 138 863,74") -> casava so com o "3"
//      2. preco grande falado ao centavo (ninguem fala assim)
//      3. a voz lia a TABELA INTEIRA em vez de dar um exemplo
//      4. "(m²)", "(cota 1901)", "(aprox.)" entravam no meio da fala
//      5. concordancia errada: "dois vagas"
//      6. "SKY" soletrado ("esse-ca-i") — a regra de 05/12 se perdeu na
//         reescrita; recuperada como "Skái"
//    Substituido pelo bloco novo, testado sobre as 7 mensagens reais.
//
// REGRA: o TEXTO do WhatsApp nao muda. Isto vale SOMENTE para o audio.
// ⚠️ bia_voz_ler.js tem uma COPIA deste bloco para conferencia. Ao mexer em
//    um, mexer no outro — se divergirem, a conferencia mente.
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
    // PREPARO DO TEXTO PARA VOZ (bloco novo, testado nas 7 mensagens reais)
    //
    // Um humano numa nota de voz NAO le tabela: da um exemplo. Este bloco
    // (1) descarta lista/tabela, (2) tira rotulos que nao se falam, (3) fala
    // dinheiro por extenso com arredondamento, (4) acerta genero e
    // concordancia, (5) corta em frase completa.
    //
    // As funcoes ficam DENTRO do handler: o JSVM extrai o callback sem o
    // escopo do arquivo.
    // ------------------------------------------------------------------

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

    // substantivo feminino depois do numero decide o genero ("duas vagas")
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

    // Fala natural: "tres milhoes E cento e trinta e oito mil" — com "e", nao
    // com virgula (o Mauro mediu que a virgula soa maquina).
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

    // Le token numerico aceitando PONTO, ESPACO ou NBSP como milhar.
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
      // Preco alto ninguem fala ao centavo: arredonda para o milhar, PARA
      // BAIXO, para nunca inflar o preco na voz do corretor.
      if (p.inteiro >= 100000) {
        return cardinal(Math.floor(p.inteiro / 1000) * 1000) + ' reais'
      }
      return cardinal(p.inteiro) + ' reais'
    }

    // -----------------------------------------------------------------
    // RESUMO FALADO: um humano numa nota de voz da um exemplo, nao le tabela.
    // -----------------------------------------------------------------
    function resumoFalado(textoEntrada) {
      var entrada = String(textoEntrada || '').replace(/\[[^\]]*\]/g, ' ')
      var linhas = entrada.split(/\n+/)

      // cabecalho de bloco: titulo curto sem verbo ("Tipologias disponiveis:")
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

      // assinatura e rotulo de formulario
      var uteis = []
      for (var k = 0; k < frasesProsa.length; k++) {
        var f2 = frasesProsa[k]
        f2 = f2.replace(/^[^.!?]*Bia da BRF[^.!?]*[.!?]\s*/i, '')
        f2 = f2.replace(/\b(Pergunta|Resposta|Observa[çc][ãa]o|Importante)\s*:\s*/gi, ' ')
        f2 = f2.trim()
        if (f2) uteis.push(f2)
      }

      // nome do imovel: primeiro titulo que pareca nome proprio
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

      // pergunta final e conversa: fica para o fim
      var pergunta = ''
      for (var q = uteis.length - 1; q >= 0; q--) {
        if (/\?\s*$/.test(uteis[q]) && uteis[q].split(/\s+/).length >= 4) {
          pergunta = uteis[q]
          break
        }
      }

      // corpo falado: 1 a 2 frases de CONVERSA, sem tabela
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
      //     Caso real de 07/12: pediu preco e ela recitou a planilha inteira.
      //
      // (B) LISTA DE CONVERSA (seguranca, valorizacao, lazer...): aqui a voz
      //     PRECISA falar os pontos, porque eles SAO a resposta.
      //     Caso real de 08/12: perguntou "seguranca e valorizacao" e o audio
      //     descartava a lista — nao respondia nada.
      // ============================================================
      var ehTabela = false
      for (var tt = 0; tt < itens.length; tt++) {
        if ((String(itens[tt] || '').match(/R\$/g) || []).length >= 2) ehTabela = true
      }

      var pontosFalados = ''
      var exemploDeTabela = ''

      if (ehTabela) {
        // (A) um exemplo, com o valor inicial
        for (var ti = 0; ti < itens.length; ti++) {
          var linh = String(itens[ti] || '').trim()
          if (!linh) continue
          var mT = linh.match(/(\d+)\s*su[ií]tes?/i)
          var mA = linh.match(/(\d+(?:[.,]\d+)?)\s*m²/i)
          var mS = linh.match(/(\d+)\s*vagas?/i)
          if (!mT && !mA) continue
          var partes = []
          if (mT) partes.push(mT[1] + ' suítes')
          if (mA) partes.push('com ' + mA[1].replace(',', ' e ') + ' metros quadrados')
          if (mS) partes.push('e ' + mS[1] + ' vagas')
          var mv = linh.match(/R\$\s*([0-9][0-9\s\u00a0.,]*[0-9]|[0-9])/)
          var valorTxt = ''
          if (mv) valorTxt = ' O valor começa em R$ ' + mv[1] + '.'
          exemploDeTabela = 'Uma das opções tem ' + partes.join(' ') + '.' + valorTxt
          break
        }
        if (!exemploDeTabela) exemploDeTabela = escolhidas.join(' ').trim()
      } else if (itens.length > 0) {
        // (B) fala os pontos que respondem a pergunta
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

      var base = escolhidas.join(' ').trim()

      // TABELA tem precedencia: e o que o cliente pediu (preco, metragem).
      if (exemploDeTabela) {
        base = exemploDeTabela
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

    // -----------------------------------------------------------------
    // LIMPEZA + HUMANIZACAO
    // -----------------------------------------------------------------
    function prepararTextoVoz(entrada) {
      var t = resumoFalado(entrada)

      // --- 0. abreviacoes que o TTS soletra ou ignora
      t = t.replace(/\bR\.\s/g, 'Rua ')
      t = t.replace(/\bAv\.\s/gi, 'Avenida ')
      t = t.replace(/\bAl\.\s/gi, 'Alameda ')
      t = t.replace(/\bRod\.\s/gi, 'Rodovia ')
      t = t.replace(/\bn[º°]\.?\s*(\d)/gi, 'número $1')
      // hifen unicode (U+2011) nao e travessao: nao pode virar ponto
      t = t.replace(/[\u2010\u2011]/g, '-')

      // PRONUNCIA DE NOMES PROPRIOS (so no audio; o texto do WhatsApp nao muda).
      // "SKY" soletrado saia como "esse-ca-i" e denunciava a maquina na hora.
      // O empreendimento se fala "skai". Acento para o sintetizador nao pausar
      // dentro da palavra. (Regra de 05/12/2026, que eu havia perdido.)
      t = t.replace(/\bSKY\b/g, 'Skái')
      t = t.replace(/\bIlha das Cabras\b/g, 'Ilha das Cábras')
      t = t.replace(/\bVilla dos Ac(?:o|ó)res\b/gi, 'Villa dos Açores')

      // --- 1. fora o que o TTS le como palavra ou pausa errada
      t = t.replace(/\[[^\]]*\]/g, ' ')
      t = t.replace(/[*_`#]/g, ' ')
      t = t.replace(/[>]/g, ' ')
      t = t.replace(/[\u2022\u00b7\u25e6\u25aa\u25ab\u25cf\u25cb\u25a0\u25a1]/g, ' ')
      t = t.replace(/\s*\|\s*/g, '. ')
      t = t.replace(/\([^)]*\)/g, ' ')
      // travessao entre nomes proprios vira virgula; entre oracoes, ponto
      t = t.replace(/\s*[\u2013\u2014]\s*(?=[A-ZÀ-Ý])/g, ', ')
      t = t.replace(/\s*[\u2013\u2014]\s*/g, '. ')
      // rotulo seguido de numero vira fala natural: "Area: 180" -> "Area de 180"
      t = t.replace(/\b([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{1,28})\s*:\s*(?=[\dR$])/g, '$1 de ')
      t = t.replace(/\s*:\s*/g, ' ')
      // rotulo de secao no inicio da fala
      t = t.replace(
        /^\s*(Localiza[çc][ãa]o|Conceito|Acabamento|Lazer|Diferenciais|Valores|Pre[çc]os|Tipologias|Endere[çc]o|Observa[çc][ãa]o|Resumo|Detalhes)\b[\s.,]*/i,
        '',
      )
      // conector solto depois de ponto: ". a apenas 350 m" -> ". apenas 350 m"
      t = t.replace(/\.\s+(?:a|e|o|as|os|com|em|de|fica)\s+/g, '. ')
      t = t.replace(/[≈~]/g, ' aproximadamente ')
      t = t.replace(/\s*\.\s*\.+/g, '.')
      t = t.replace(/\s+/g, ' ').trim()

      // --- 2. numeros

      // 2a. dinheiro — aceita PONTO E ESPACO como separador de milhar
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

      // 2b. metragem
      t = t.replace(/(\d+(?:[.,]\d+)?)\s*m²/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' metros quadrados'
      })
      t = t.replace(/m²/gi, 'metro quadrado')
      t = t.replace(/(\d+(?:[.,]\d+)?)\s*m\b(?!\w)/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' metros'
      })

      // 2c. porcentagem ANTES dos numeros pequenos, senao "30%" vira "trinta%"
      t = t.replace(/(\d+(?:[.,]\d+)?)\s*%/g, function (m, n) {
        var i = Math.floor(Number(String(n).replace(',', '.')) || 0)
        return cardinal(i, false) + ' por cento'
      })

      // 2d. numeros pequenos soltos, com genero do substantivo seguinte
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

      // 2e. parcelas
      t = t.replace(/(\d+)\s*x\b/gi, function (m, n) {
        return cardinal(Number(n), false) + ' vezes'
      })

      // --- 3. frases repetidas
      var vistas = {}
      var finais = []
      var partes = t.split(/(?<=[.!?])\s+/)
      for (var k = 0; k < partes.length; k++) {
        var p = String(partes[k] || '').trim()
        if (!p) continue
        var chave = p
          .toLowerCase()
          .replace(/[^a-z0-9à-ÿ]+/gi, ' ')
          .trim()
        if (!chave || vistas[chave]) continue
        vistas[chave] = true
        finais.push(p)
      }
      t = finais.join(' ').replace(/\s+/g, ' ').trim()
      t = t.replace(/^[\s.,;]+/, '')

      // --- 4. limite: nota de voz longa e o proprio denunciador de robo.
      //      550 chars = aprox. 35 segundos falando devagar.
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

      // dois-pontos no meio da fala vira pausa
      t = t.replace(/\s*:\s*/g, '. ')

      // --- 5. passada final de naturalidade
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

      return t
    }

    var textoVoz = prepararTextoVoz(texto)
    var textoLimpo = ''
    try {
      var conteudoBruto = String(rec.getString('content') || '')
      textoLimpo = conteudoBruto
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/[*_`#>]/g, ' ')
        .replace(/\s*\|\s*/g, '. ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    } catch (_) {}
    if (!textoLimpo) textoLimpo = String(texto || '')

    if (!textoVoz || textoVoz.length < 8) {
      try {
        var logCol = $app.findCollectionByNameOrId('system_logs')
        var lg = new Record(logCol)
        lg.set('type', 'voice_reply_skipped')
        lg.set('message', 'Texto curto demais para voz')
        lg.set(
          'details',
          JSON.stringify({ motivo: 'texto_curto', chars: String(textoVoz || '').length }),
        )
        $app.saveNoValidate(lg)
      } catch (_) {}
      return e.next()
    }

    // ------------------------------------------------------------------
    // REDE DE PROTEÇÃO (pedido do dono, 08/12): se o envio da NOTA DE VOZ
    // falhar por qualquer motivo (token, upload, erro da Meta), a rotina
    // responde por TEXTO — a mensagem que a Bia já teria gerado — em vez de
    // abortar em silêncio. Mesmo padrão do envio de texto feliz
    // (ai_auto_reply.js): POST /messages com appsecret_proof.
    // ------------------------------------------------------------------
    function _enviarTextoProtecao(motivo, detalhe) {
      try {
        var lcT = $app.findCollectionByNameOrId('system_logs')
        var nT = new Record(lcT)
        nT.set('type', 'voice_reply_texto_fallback')
        nT.set('message', 'Voz falhou — cliente recebeu a resposta por TEXTO')
        nT.set(
          'details',
          'motivo=' +
            String(motivo).substring(0, 200) +
            ' | ' +
            String(detalhe || '').substring(0, 300),
        )
        $app.saveNoValidate(nT)
      } catch (_) {}

      // destino e credenciais são lidos de novo aqui (mesma fonte do bloco
      // principal), porque a proteção roda antes deles existirem no escopo.
      var destProt = typeof destino !== 'undefined' ? String(destino || '') : ''
      try {
        if (!destProt) {
          var cidP = String(rec.getString('customer_id') || '')
          if (cidP) {
            var cliP = $app.findRecordById('customers', cidP)
            destProt = String(cliP.getString('phone') || '').replace(/\D/g, '')
          }
        }
      } catch (_) {}
      if (destProt.length === 10 || destProt.length === 11) destProt = '55' + destProt
      if (!destProt) {
        try {
          var lcT2 = $app.findCollectionByNameOrId('system_logs')
          var nT2 = new Record(lcT2)
          nT2.set('type', 'voice_reply_texto_fallback')
          nT2.set('message', 'Proteção por TEXTO não pôde enviar: customer sem telefone')
          $app.saveNoValidate(nT2)
        } catch (_) {}
        return
      }

      var tokProt = ''
      var pidProt = ''
      var secProt = ''
      // reuse as credenciais já resolvidas no bloco principal quando existirem
      // (mesma fonte provada do envio de texto).
      try {
        if (typeof waToken !== 'undefined' && waToken) tokProt = String(waToken)
        if (typeof phoneId !== 'undefined' && phoneId) pidProt = String(phoneId)
        if (typeof appSecret2 !== 'undefined' && appSecret2) secProt = String(appSecret2)
      } catch (_) {}
      try {
        var uidP = ''
        try {
          uidP = String(rec.getString('user_id') || '')
        } catch (_) {}
        if (uidP) {
          try {
            var uP1 = $app.findRecordById('users', uidP)
            var tP1 = String(uP1.getString('meta_whatsapp_access_token') || '')
            var pP1 = String(uP1.getString('meta_whatsapp_phone_number_id') || '')
            // só sobrescreve se vier preenchido — nunca apagar credencial boa
            // com usuário de teste recém-criado (defeito de 08/12)
            if (tP1) tokProt = tP1
            if (pP1) pidProt = pP1
          } catch (_) {}
        }
        if (!tokProt || !pidProt) {
          try {
            var uP2 = $app.findRecordsByFilter(
              'users',
              "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
              '-created',
              1,
              0,
            )
            if (uP2 && uP2.length) {
              tokProt = String(uP2[0].getString('meta_whatsapp_access_token') || '')
              pidProt = String(uP2[0].getString('meta_whatsapp_phone_number_id') || '')
              secProt = String(
                uP2[0].getString('meta_app_secret') ||
                  uP2[0].getString('meta_instagram_app_secret') ||
                  '',
              )
            }
          } catch (_) {}
        }
        if (tokProt && pidProt && !secProt && uidP) {
          try {
            var uP3 = $app.findRecordById('users', uidP)
            secProt = String(
              uP3.getString('meta_app_secret') || uP3.getString('meta_instagram_app_secret') || '',
            )
          } catch (_) {}
        }
        if (!secProt) {
          try {
            secProt = String($os.getenv('META_APP_SECRET') || '').trim()
          } catch (_) {}
        }
      } catch (_) {}

      if (!tokProt || !pidProt) {
        try {
          var lcT3 = $app.findCollectionByNameOrId('system_logs')
          var nT3 = new Record(lcT3)
          nT3.set('type', 'voice_reply_texto_fallback')
          nT3.set('message', 'Proteção por TEXTO não pôde enviar: credenciais ausentes')
          nT3.set(
            'details',
            'token ou phone_number_id vazio (customer sem telefone e sem user_id na conversa)',
          )
          $app.saveNoValidate(nT3)
        } catch (_) {}
        return
      }

      var proofProt = ''
      try {
        if (secProt) proofProt = '?appsecret_proof=' + $security.hs256(String(tokProt), secProt)
        else {
          try {
            var lcT6 = $app.findCollectionByNameOrId('system_logs')
            var nT6 = new Record(lcT6)
            nT6.set('type', 'voice_reply_texto_fallback')
            nT6.set('message', 'Proteção por TEXTO: app_secret vazio (prova não gerada)')
            $app.saveNoValidate(nT6)
          } catch (_) {}
        }
      } catch (_) {}

      try {
        var envP = $http.send({
          url: 'https://graph.facebook.com/v21.0/' + pidProt + '/messages' + proofProt,
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + tokProt,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: destProt,
            type: 'text',
            text: { body: String(texto || '') },
          }),
          timeout: 45,
        })
        var okP = envP && envP.statusCode >= 200 && envP.statusCode < 300
        try {
          var lcT4 = $app.findCollectionByNameOrId('system_logs')
          var nT4 = new Record(lcT4)
          nT4.set('type', 'voice_reply_texto_fallback')
          nT4.set(
            'message',
            okP ? 'Proteção por TEXTO enviada com sucesso' : 'Proteção por TEXTO também falhou',
          )
          var detP = 'to=' + destProt + ' status=' + (envP ? envP.statusCode : '?')
          if (!okP) {
            var corpoP = ''
            try {
              corpoP = JSON.stringify(envP && envP.json ? envP.json : {}).substring(0, 300)
            } catch (_) {}
            detP += ' resposta=' + corpoP
          }
          nT4.set('details', detP)
          $app.saveNoValidate(nT4)
        } catch (_) {}
      } catch (envPerr) {
        try {
          var lcT5 = $app.findCollectionByNameOrId('system_logs')
          var nT5 = new Record(lcT5)
          nT5.set('type', 'voice_reply_texto_fallback')
          nT5.set('message', 'Proteção por TEXTO: exceção no envio')
          nT5.set('details', String(envPerr).substring(0, 300))
          $app.saveNoValidate(nT5)
        } catch (_) {}
      }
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
      // REDE DE PROTEÇÃO: TTS caiu — responde por TEXTO (igual ao caminho
      // feliz de ai_auto_reply.js), nunca deixa o cliente sem resposta.
      _enviarTextoProtecao('Falha ao sintetizar voz', String(ttsErr).substring(0, 200))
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
      // REDE DE PROTEÇÃO: sem áudio do TTS — responde por TEXTO.
      _enviarTextoProtecao('TTS nao devolveu audio', 'audioContent vazio')
      return e.next()
    }

    // ================================================================
    // ENVIO REAL DA NOTA DE VOZ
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
      // Sem destino válido, NÃO há para quem mandar nem a proteção — fica o log.
      return e.next()
    }

    // credenciais do WhatsApp
    // (08/12/2026 — correção do defeito "token ou phone_number_id vazio"):
    // a rotina antiga pegava o USUÁRIO MAIS NOVO (`-created`, sem filtro) e
    // tropeçava em contas de teste com credenciais vazias — no mesmo minuto em
    // que o caminho de TEXTO (ai_auto_reply.js:8176+) achava as credenciais.
    // Agora usa a MESMA FONTE do envio de texto que funciona: primeiro o
    // usuário dono da conversa (users.id), depois fallback com FILTRO de
    // credenciais preenchidas, igual a ai_auto_reply.js:8200.
    var waToken = ''
    var phoneId = ''
    var appSecret2 = ''
    var origemCred = ''
    try {
      var vozUserId = ''
      try {
        vozUserId = String(rec.getString('user_id') || '')
      } catch (_) {}
      if (vozUserId) {
        try {
          var usrDono = $app.findRecordById('users', vozUserId)
          waToken = String(usrDono.getString('meta_whatsapp_access_token') || '')
          phoneId = String(usrDono.getString('meta_whatsapp_phone_number_id') || '')
          if (waToken && phoneId) origemCred = 'user_id:' + vozUserId
        } catch (_) {}
      }
    } catch (_) {}
    if (!waToken || !phoneId) {
      try {
        var usrComMeta = $app.findRecordsByFilter(
          'users',
          "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
          '-created',
          1,
          0,
        )
        if (usrComMeta && usrComMeta.length) {
          waToken = String(usrComMeta[0].getString('meta_whatsapp_access_token') || '')
          phoneId = String(usrComMeta[0].getString('meta_whatsapp_phone_number_id') || '')
          if (waToken && phoneId) origemCred = 'fallback_com_credenciais'
        }
      } catch (_) {}
    }
    try {
      if (origemCred === 'user_id:' + String(rec.getString('user_id') || '')) {
        var usrDono2 = $app.findRecordById('users', String(rec.getString('user_id') || ''))
        appSecret2 = String(
          usrDono2.getString('meta_app_secret') ||
            usrDono2.getString('meta_instagram_app_secret') ||
            '',
        )
      } else if (origemCred === 'fallback_com_credenciais') {
        var usrFb = $app.findRecordsByFilter(
          'users',
          "meta_whatsapp_access_token != '' && meta_whatsapp_phone_number_id != ''",
          '-created',
          1,
          0,
        )
        if (usrFb && usrFb.length) {
          appSecret2 = String(
            usrFb[0].getString('meta_app_secret') ||
              usrFb[0].getString('meta_instagram_app_secret') ||
              '',
          )
        }
      }
    } catch (_) {}
    if (!appSecret2) {
      try {
        appSecret2 = String($os.getenv('META_APP_SECRET') || '').trim()
        if (appSecret2) origemCred += '+env_META_APP_SECRET'
      } catch (_) {}
    }
    if (!waToken || !phoneId) {
      try {
        var lcW = $app.findCollectionByNameOrId('system_logs')
        var nW = new Record(lcW)
        nW.set('type', 'voice_reply_skipped')
        nW.set('message', 'Credenciais do WhatsApp ausentes para enviar voz')
        nW.set(
          'details',
          'token ou phone_number_id vazio (origem tentada: ' + (origemCred || 'nenhuma') + ')',
        )
        $app.saveNoValidate(nW)
      } catch (_) {}
      // REDE DE PROTEÇÃO: sem credenciais não dá para enviar nem a nota de voz
      // nem o texto real — loga a queda para o dono e sai SEM duplicar.
      return e.next()
    }

    var proof2 = ''
    try {
      if (appSecret2) proof2 = '?appsecret_proof=' + $security.hs256(String(waToken), appSecret2)
      else {
        try {
          var lcPr = $app.findCollectionByNameOrId('system_logs')
          var nPr = new Record(lcPr)
          nPr.set('type', 'voice_reply_failed')
          nPr.set('message', 'app_secret vazio — appsecret_proof não gerado')
          nPr.set(
            'details',
            'sem users.meta_app_secret / meta_instagram_app_secret / env META_APP_SECRET; a Meta recusaria com code=100. Falha cai na rede de proteção (resposta por texto).',
          )
          $app.saveNoValidate(nPr)
        } catch (_) {}
      }
    } catch (_) {}
    // PROVA DE ORIGEM: o log de envio carrega de onde vieram token/phone_id.
    try {
      var lcO = $app.findCollectionByNameOrId('system_logs')
      var nO = new Record(lcO)
      nO.set('type', 'voice_reply_cred_source')
      nO.set('message', 'Credenciais resolvidas para a nota de voz')
      nO.set(
        'details',
        'origem=' +
          (origemCred || 'desconhecida') +
          ' phone_id=' +
          phoneId +
          ' token_chars=' +
          String(waToken).length,
      )
      $app.saveNoValidate(nO)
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
        // ATENCAO: enviar o Uint8Array, NAO buf.buffer. Com .buffer a Meta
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
      // REDE DE PROTEÇÃO: upload caiu — responde por TEXTO.
      _enviarTextoProtecao('Falha no upload da nota de voz', String(errUp).substring(0, 200))
      return e.next()
    }

    if (!mediaId) {
      var corpoU = ''
      try {
        corpoU = JSON.stringify(upRes && upRes.json ? upRes.json : {}).substring(0, 400)
      } catch (_) {}
      try {
        var lcU2 = $app.findCollectionByNameOrId('system_logs')
        var nU2 = new Record(lcU2)
        nU2.set('type', 'voice_reply_failed')
        nU2.set('message', 'Meta nao devolveu media id')
        nU2.set('details', 'status=' + (upRes ? upRes.statusCode : '?') + ' resposta=' + corpoU)
        $app.saveNoValidate(nU2)
      } catch (_) {}
      // REDE DE PROTEÇÃO: upload recusado pela Meta — responde por TEXTO.
      _enviarTextoProtecao(
        'Meta nao devolveu media id',
        'status=' + (upRes ? upRes.statusCode : '?') + ' resposta=' + corpoU,
      )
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
      // REDE DE PROTEÇÃO: chamada da Meta caiu — responde por TEXTO.
      _enviarTextoProtecao('Falha ao enviar a nota de voz', String(errEnv).substring(0, 200))
      return e.next()
    }

    var okEnvio = !!(
      envRes &&
      envRes.statusCode >= 200 &&
      envRes.statusCode < 300 &&
      envRes.json &&
      envRes.json.messages &&
      envRes.json.messages[0] &&
      envRes.json.messages[0].id
    )

    // REDE DE PROTEÇÃO (pedido do dono, 08/12): se a VOZ falhar por QUALQUER
    // motivo (token, upload, erro da Meta), o cliente recebe a resposta por
    // TEXTO — a mensagem que a Bia já teria gerado — em vez de ficar sem
    // resposta nenhuma. Mesmo padrão de chamada do envio de texto feliz
    // (ai_auto_reply.js:8468): /messages com appsecret_proof.
    if (!okEnvio) {
      var corpoE0 = ''
      try {
        corpoE0 = JSON.stringify(envRes && envRes.json ? envRes.json : {}).substring(0, 300)
      } catch (_) {}
      try {
        var lcFb = $app.findCollectionByNameOrId('system_logs')
        var nFb = new Record(lcFb)
        nFb.set('type', 'voice_reply_failed')
        nFb.set('message', 'Meta recusou a nota de voz — caindo para TEXTO')
        nFb.set('details', 'status=' + (envRes ? envRes.statusCode : '?') + ' resposta=' + corpoE0)
        $app.saveNoValidate(nFb)
      } catch (_) {}
      _enviarTextoProtecao(
        'Meta recusou a nota de voz',
        'status=' + (envRes ? envRes.statusCode : '?') + ' resposta=' + corpoE0,
      )
      return e.next()
    }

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
      var wamidS = ''
      try {
        wamidS = String(envRes.json.messages[0].id || '')
      } catch (_) {}
      var detS =
        'to=' + destino + ' media=' + mediaId + ' wamid=' + wamidS + ' chars=' + textoVoz.length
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
