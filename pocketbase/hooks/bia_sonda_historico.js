// SONDA: mostra o trecho do ai_auto_reply.js que monta o histórico da conversa
//
// GET /backend/v1/bia/sonda/historico?k=...&alvo=messages.push&antes=300&depois=1200
//
// POR QUE (08/12/2026): o Mauro disse "ela ainda foge da conversa, é sinal que
// não lê a conversa anterior para concatenar as respostas". `skip_file_read`
// TRUNCA o ai_auto_reply.js em ~256 KB, então não consigo ler o trecho que
// monta o histórico no MCP. Esta sonda lê o arquivo direto do pod e devolve só
// o trecho ao redor do que eu procuro — nada de dados de cliente.
routerAdd('GET', '/backend/v1/bia/sonda/historico', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var alvo = String(q.get('alvo') || 'messages.push')
    var antes = parseInt(String(q.get('antes') || '300'), 10)
    var depois = parseInt(String(q.get('depois') || '1200'), 10)
    if (isNaN(antes) || antes < 0) antes = 300
    if (isNaN(depois) || depois < 0) depois = 1200

    // lê o motor direto do disco do pod
    var txt = ''
    var caminhos = [
      '/pb_hooks/ai_auto_reply.js',
      'pb_hooks/ai_auto_reply.js',
      '/app/pb_hooks/ai_auto_reply.js',
      './pb_hooks/ai_auto_reply.js',
    ]
    for (var c = 0; c < caminhos.length && !txt; c++) {
      try {
        txt = $os.readFile(caminhos[c])
      } catch (_) {}
    }
    if (!txt) {
      return e.json(200, {
        ok: false,
        erro: 'nao consegui ler o arquivo do motor',
        tentados: caminhos,
      })
    }

    var trechos = []
    var de = txt.indexOf(alvo)
    while (de !== -1 && trechos.length < 6) {
      trechos.push(txt.substring(Math.max(0, de - antes), de + depois))
      de = txt.indexOf(alvo, de + 1)
    }

    return e.json(200, {
      ok: true,
      tamanho_arquivo: txt.length,
      ocorrencias: trechos.length,
      trechos: trechos,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
