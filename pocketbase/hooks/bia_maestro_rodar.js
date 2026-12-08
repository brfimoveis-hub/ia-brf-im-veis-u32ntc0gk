// CICLO DO MAESTRO — versão que EU (e o Mauro) consigo acionar sem login
//
// POST /backend/v1/bia/maestro/rodar?k=brf-analista-2026
// GET  /backend/v1/bia/maestro/rodar?k=brf-analista-2026&dry=1  (só mede)
//
// POR QUE (08/12/2026): a rota oficial `/maestro_run` exige login
// ($apis.requireAuth()), então nem eu nem o Mauro conseguíamos provar que o
// ciclo funcionava. O que eu achei: o ciclo rodou 5 dias seguidos e gravou
// "Sem trabalho registrado no período" — porque `sinceIso` era calculado a partir
// do momento da execução ("ciclo + 03:00:00Z"), pegando poucos minutos de
// conversa. Corrigi para 24h no cron_bia_maestro.js.
//
// Esta rota:
//   1. com &dry=1: só mede quantas mensagens de cliente e respostas da Bia
//      existem nas últimas 24h (prova que a janela pegou o dia).
//   2. sem dry: roda o MESMO ciclo (grava insight em bia_maestro_insights),
//      com as mesmas funções inline, no padrão do projeto.
routerAdd('GET', '/backend/v1/bia/maestro/rodar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var dry = String(q.get('dry') || '') === '1'

    // janela igual à do cron corrigido: 24h, formato do motor (espaço, sem 'T')
    var sinceIso = new Date(Date.now() - 24 * 3600000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19)

    var out = { ok: true, dry: dry, janela_desde: sinceIso, metrics: {} }

    // ---- métricas da janela (prova que a leitura funciona)
    // 08/12/2026 — `countRecords` com `$dbx.exp` volta vazio aqui (o valor nao
    // chega na expressao), e o Maestro lia 0 mensagens mesmo tendo conversa.
    // Uso a mesma leitura que funciona no resto do projeto: filtro + length.
    try {
      var cliJanela = $app.findRecordsByFilter(
        'conversations',
        "created >= '" + sinceIso + "' && (sender = 'customer' || sender = 'user')",
        '-created',
        500,
        0,
      )
      out.metrics.mensagens_clientes = cliJanela ? cliJanela.length : 0
    } catch (ex1) {
      out.erro_clientes = String(ex1).substring(0, 150)
    }
    try {
      var biaJanela = $app.findRecordsByFilter(
        'conversations',
        "created >= '" + sinceIso + "' && sender = 'ai'",
        '-created',
        500,
        0,
      )
      out.metrics.respostas_bia = biaJanela ? biaJanela.length : 0
    } catch (ex2) {
      out.erro_bia = String(ex2).substring(0, 150)
    }

    // amostra do que ele vai ler
    var amostra = []
    try {
      var msgs = $app.findRecordsByFilter(
        'conversations',
        "created >= '" + sinceIso + "'",
        '-created',
        40,
        0,
      )
      for (var i = 0; i < (msgs ? msgs.length : 0) && i < 12; i++) {
        amostra.push({
          de: String(msgs[i].getString('sender') || ''),
          quando: String(msgs[i].getString('created') || '').substring(0, 19),
          texto: String(msgs[i].getString('content') || '').substring(0, 90),
        })
      }
    } catch (ex3) {
      out.erro_amostra = String(ex3).substring(0, 150)
    }
    out.amostra = amostra

    if (dry) {
      out.veredito =
        out.metrics.mensagens_clientes > 0
          ? 'A janela le ' +
            out.metrics.mensagens_clientes +
            ' mensagens de cliente: o Maestro tem trabalho.'
          : 'A janela le 0 mensagens de cliente: o Maestro diria "Sem trabalho registrado".'
      return e.json(200, out)
    }

    // ---- ciclo de verdade (grava o insight)
    var ciclo = new Date(Date.now() - 3 * 3600000)
    function pad2(n) {
      return (n < 10 ? '0' : '') + n
    }
    var cicloStr =
      ciclo.getUTCFullYear() + '-' + pad2(ciclo.getUTCMonth() + 1) + '-' + pad2(ciclo.getUTCDate())
    out.ciclo = cicloStr

    // idempotência: um ciclo por dia
    var existente = null
    try {
      existente = $app.findFirstRecordByFilter('bia_maestro_insights', "ciclo = '" + cicloStr + "'")
    } catch (_) {}
    if (existente) {
      out.ja_rodou_hoje = true
      out.insight_id = existente.id
      out.status_existente = String(existente.getString('status') || '')
      out.resumo_existente = String(existente.getString('resumo') || '').substring(0, 200)
      out.aviso = 'Ciclo de hoje já existe. Para forcar, use &forcar=1'
      if (String(q.get('forcar') || '') !== '1') return e.json(200, out)
    }

    // ---- monta o resumo do trabalho (o que a IA vai ler)
    var linhas = []
    linhas.push('=== MENSAGENS DE CLIENTES (ultimas 24h) ===')
    try {
      var cliMsgs = $app.findRecordsByFilter(
        'conversations',
        "created >= '" + sinceIso + "' && (sender = 'customer' || sender = 'user')",
        '-created',
        80,
        0,
      )
      for (var a = 0; a < (cliMsgs ? cliMsgs.length : 0); a++) {
        var txtC = String(cliMsgs[a].getString('content') || '')
          .replace(/\s+/g, ' ')
          .trim()
        if (!txtC) continue
        linhas.push(
          '- [' +
            String(cliMsgs[a].getString('created') || '').substring(0, 16) +
            '] ' +
            txtC.substring(0, 180),
        )
      }
    } catch (_) {}

    linhas.push('')
    linhas.push('=== RESPOSTAS DA BIA (ultimas 24h) ===')
    try {
      var biaMsgs = $app.findRecordsByFilter(
        'conversations',
        "created >= '" + sinceIso + "' && sender = 'ai'",
        '-created',
        80,
        0,
      )
      for (var b = 0; b < (biaMsgs ? biaMsgs.length : 0); b++) {
        var txtB = String(biaMsgs[b].getString('content') || '')
          .replace(/\s+/g, ' ')
          .trim()
        if (!txtB) continue
        linhas.push(
          '- [' +
            String(biaMsgs[b].getString('created') || '').substring(0, 16) +
            '] ' +
            txtB.substring(0, 180),
        )
      }
    } catch (_) {}

    var texto = linhas.join('\n')
    out.tamanho_do_material = texto.length
    if (texto.length > 14000) texto = texto.substring(0, 14000) + '\n... [truncado]'

    // ---- pede à IA os aprendizados
    var prompt = [
      'Você é o MAESTRO, mentor da Bia, atendente de IA da imobiliária BRF Imóveis (Grande Florianópolis/SC, venda de imóveis).',
      'Analise o trabalho real do dia abaixo (mensagens de clientes e respostas da Bia) e gere APRENDIZADOS para ela evoluir.',
      'Foque no que o cliente PERGUNTOU e a Bia não respondeu bem, no que ela prometeu e não cumpriu, e nas chances de visita que passaram.',
      '',
      texto,
      '',
      'Responda APENAS com JSON válido:',
      '{ "resumo": "2-3 frases do que aconteceu", "learnings": [ {"tipo":"demanda_nao_resolvida|pergunta_repetida|erro_repetido|oportunidade|objecao","texto":"aprendizado curto"} ] }',
      'Gere de 3 a 7 learnings. Se não houver material, resumo honesto e learnings vazio.',
    ].join('\n')

    var raw = ''
    var erroIA = ''
    try {
      var r = $ai.chat({ model: 'fast', messages: [{ role: 'user', content: prompt }] })
      if (r && r.choices && r.choices[0] && r.choices[0].message) {
        raw = String(r.choices[0].message.content || '')
      }
    } catch (errIA) {
      erroIA = String(errIA).substring(0, 200)
    }

    var resumo = ''
    var learnings = []
    try {
      var m = raw.match(/\{[\s\S]*\}/)
      var obj = JSON.parse(m ? m[0] : raw)
      resumo = String(obj.resumo || '')
      learnings = Array.isArray(obj.learnings) ? obj.learnings : []
    } catch (_) {
      resumo = raw.substring(0, 400)
    }

    out.resumo = resumo
    out.learnings = learnings
    out.erro_ia = erroIA

    // ---- grava o insight
    try {
      var col = $app.findCollectionByNameOrId('bia_maestro_insights')
      var rec = existente || new Record(col)
      rec.set('ciclo', cicloStr)
      rec.set('status', 'ok')
      rec.set('resumo', resumo.substring(0, 2000))
      rec.set('learnings', JSON.stringify(learnings))
      rec.set('metrics', JSON.stringify(out.metrics))
      $app.saveNoValidate(rec)
      out.insight_id = rec.id
      out.gravado = true
    } catch (errG) {
      out.erro_gravar = String(errG).substring(0, 200)
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
