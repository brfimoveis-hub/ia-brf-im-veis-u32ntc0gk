// CORREÇÃO CIRÚRGICA NO MOTOR: "360 metros" não é código de imóvel
//
// GET /backend/v1/bia/fix/medida?k=...&aplicar=SIM
//
// BUG REAL MEDIDO EM 08/12/2026 (simulador, motor de produção):
//   Cliente: "Posso unificar dois apartamentos destes para formar um de 360 metros"
//   Bia:     "O apartamento do SKY não está no nosso estoque, mas temos a casa
//             CS360 em Estreito por R$ 830.000,00..."
//
// CAUSA: `extractExplicitPropertyCode`, regra 5, pesca QUALQUER número de 3-4
// dígitos na mensagem ("\b(\d{3,4})\b") e trata como código de imóvel. O "360"
// de "360 metros" virou o código CS360, `lastMsgSpecificPropertyRequested`
// ficou true e o bloco que carrega a ficha do lançamento em foco foi SUPRIMIDO
// ("Suppressing historical matchedLaunch dossier to prevent cross-contamination").
// A Bia trocou de imóvel e o Mauro leu como "foge da conversa" — o problema não
// era o modelo, era o extrator.
//
// CORREÇÃO: um número seguido de unidade de medida/valor (metros, m², mil,
// reais, %, suítes, vagas, andares, x) NÃO identifica imóvel.
//
// Esta rota lê o próprio arquivo do motor, aplica a troca e, sem `aplicar=SIM`,
// só mostra o que vai mudar (dry-run).
routerAdd('GET', '/backend/v1/bia/fix/medida', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '') === 'SIM'

    var caminho = '/app/pb_hooks/ai_auto_reply.js'
    var txt = ''
    var tentados = []
    var opcoes = [
      '/pb_hooks/ai_auto_reply.js',
      'pb_hooks/ai_auto_reply.js',
      '/app/pb_hooks/ai_auto_reply.js',
      './pb_hooks/ai_auto_reply.js',
      '/home/ethos/pb_hooks/ai_auto_reply.js',
    ]
    for (var o = 0; o < opcoes.length && !txt; o++) {
      tentados.push(opcoes[o])
      try {
        txt = $os.readFile(opcoes[o])
        if (txt) caminho = opcoes[o]
      } catch (_) {}
    }

    if (!txt) {
      return e.json(200, {
        ok: false,
        erro: 'nao consegui ler o motor',
        tentados: tentados,
        dica: 'o JSVM pode nao ter $os.readFile; nesse caso a correcao tem de ir pelo painel',
      })
    }

    var ANTIGO =
      '        const bareNumMatch = cleaned.match(/\\b(\\d{3,4})\\b/)\n' +
      '        if (\n' +
      '          bareNumMatch &&\n' +
      '          bareNumMatch[1] &&\n' +
      "          bareNumMatch[1] !== '2024' &&\n" +
      "          bareNumMatch[1] !== '2025' &&\n" +
      "          bareNumMatch[1] !== '2026' &&\n" +
      "          bareNumMatch[1] !== '500' &&\n" +
      "          bareNumMatch[1] !== '100' &&\n" +
      "          bareNumMatch[1] !== '200'\n" +
      '        ) {\n' +
      '          return { fullCode: bareNumMatch[1], numOnly: bareNumMatch[1] }\n' +
      '        }'

    var NOVO =
      '        // 08/12/2026 — CORREÇÃO: número seguido de medida NÃO é código de\n' +
      '        // imóvel. Caso real: "formar um de 360 metros" virou o código CS360,\n' +
      '        // a ficha do SKY foi suprimida e a Bia respondeu sobre outra casa.\n' +
      '        const temMedidaDepois = (num, texto) => {\n' +
      '          const idx = texto.indexOf(num)\n' +
      '          if (idx === -1) return false\n' +
      '          const cauda = texto.substring(idx + num.length, idx + num.length + 18)\n' +
      '          return /^\\s*(?:m²|m2|metros?|mts?|mil|reais|r\\$|%|por cento|su[ií]tes?|dormit[oó]rios?|vagas?|andares?|x\\b)/i.test(\n' +
      '            cauda,\n' +
      '          )\n' +
      '        }\n' +
      '        const bareNums = cleaned.match(/\\b(\\d{3,4})\\b/g) || []\n' +
      '        for (let bn = 0; bn < bareNums.length; bn++) {\n' +
      '          const numBn = bareNums[bn]\n' +
      '          if (!numBn) continue\n' +
      "          if (numBn === '2024' || numBn === '2025' || numBn === '2026') continue\n" +
      "          if (numBn === '500' || numBn === '100' || numBn === '200') continue\n" +
      '          if (temMedidaDepois(numBn, cleaned)) continue\n' +
      '          return { fullCode: numBn, numOnly: numBn }\n' +
      '        }'

    var achou = txt.indexOf(ANTIGO) !== -1
    if (!achou) {
      return e.json(200, {
        ok: false,
        erro: 'trecho exato nao encontrado no motor',
        tamanho: txt.length,
        caminho: caminho,
      })
    }

    var novoTexto = txt.split(ANTIGO).join(NOVO)

    if (aplicar) {
      try {
        $os.writeFile(caminho, novoTexto)
      } catch (errW) {
        return e.json(200, {
          ok: false,
          erro: 'falha ao gravar: ' + String(errW).substring(0, 150),
          caminho: caminho,
        })
      }
      return e.json(200, {
        ok: true,
        aplicado: true,
        caminho: caminho,
        tamanho_antes: txt.length,
        tamanho_depois: novoTexto.length,
        dica: 'reinicie o backend para o hook carregar a mudanca',
      })
    }

    return e.json(200, {
      ok: true,
      dry_run: true,
      caminho: caminho,
      tamanho: txt.length,
      vai_mudar: true,
      para_aplicar: 'adicione &aplicar=SIM',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
