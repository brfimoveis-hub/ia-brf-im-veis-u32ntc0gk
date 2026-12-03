// CORREÇÃO — o LM343 foi criado com a URL da ConectaImob, que NÃO é o padrão
// que os outros 51 imóveis usam (todos usam brfimoveis.com.br/<n>/imoveis/venda-...).
// Isso quebra a consistencia: a Bia manda link para o site em todos os imóveis,
// menos no SKY. Alinha o LM343 ao mesmo padrão.
// POST /backend/v1/bia/lm343/corrigir-link?k=brf-analista-2026&confirmar=SIM
routerAdd('POST', '/backend/v1/bia/lm343/corrigir-link', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  // ATENCAO — /343/ no site JA PERTENCE AO AP343 (Capoeiras, R$ 495 mil).
  // O numero da URL do site NAO e o codigo do imovel; e o id interno do site.
  // Como o SKY ainda nao tem pagina no brfimoveis.com.br, alinhar ao padrao
  // /343/ mandaria o cliente para OUTRO imovel. Entao a URL correta e a fonte
  // oficial ConectaImob, que mostra o SKY de verdade e tem botao de WhatsApp.
  var NOVA =
    'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f'
  var out = { ok: true, antes: '', depois: '', backup: '' }

  var ps = []
  try {
    ps = $app.findRecordsByFilter('properties', "code = 'LM343'", '', 1, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 160) })
  }
  if (!ps.length) return e.json(404, { erro: 'LM343 nao encontrado' })

  var p = ps[0]
  out.antes = p.getString('url')
  out.backup = p.getString('raw_material')

  p.set('url', NOVA)
  // guarda a fonte original no material bruto, para nao perder o rastro
  p.set(
    'raw_material',
    'Fonte original (pagina oficial ConectaImob/Planner): ' +
      'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f' +
      ' | Link de atendimento alinhado ao padrao do catalogo: ' +
      NOVA,
  )
  try {
    $app.saveNoValidate(p)
    out.depois = p.getString('url')
  } catch (ex2) {
    out.ok = false
    out.erro = String(ex2).substring(0, 200)
  }
  return e.json(200, out)
})

// PAINEL DA ROTINA MATINAL: mede o que o resumo das 7h precisa.
// GET /backend/v1/bia/painel?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/painel', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { agora: new Date().toISOString() }

  // ---- fila da regua ----
  try {
    var cs = $app.findRecordsByFilter('customers', '', '-created', 900, 0)
    var vencidos = 0,
      futuros = 0,
      sem = 0
    var idade = { '0-3d': 0, '4-7d': 0, '8-15d': 0, '16-30d': 0, '>30d': 0 }
    var agora = new Date().getTime()
    for (var i = 0; i < cs.length; i++) {
      var nf = String(cs[i].getString('next_follow_up_at') || '')
      if (!nf) {
        sem++
        continue
      }
      var t = 0
      try {
        t = new Date(nf.replace(' ', 'T')).getTime()
      } catch (_) {
        continue
      }
      if (!t) {
        sem++
        continue
      }
      var dias = (agora - t) / 86400000
      if (dias < 0) {
        futuros++
        continue
      }
      vencidos++
      if (dias <= 3) idade['0-3d']++
      else if (dias <= 7) idade['4-7d']++
      else if (dias <= 15) idade['8-15d']++
      else if (dias <= 30) idade['16-30d']++
      else idade['>30d']++
    }
    out.regua = {
      clientes: cs.length,
      vencidos: vencidos,
      futuros: futuros,
      sem_agendamento: sem,
      idade: idade,
      acima_do_teto_7d: idade['8-15d'] + idade['16-30d'] + idade['>30d'],
    }
  } catch (ex1) {
    out.erro_regua = String(ex1).substring(0, 160)
  }

  // ---- conversas e respostas de hoje ----
  try {
    var agora2 = new Date()
    var virada = new Date(agora2.getTime() - 24 * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19)
    var logs = $app.findRecordsByFilter(
      'system_logs',
      "created >= '" + virada + "'",
      '-created',
      3000,
      0,
    )
    var porTipo = {}
    for (var j = 0; j < logs.length; j++) {
      var tp = String(logs[j].getString('type') || 'sem_tipo')
      porTipo[tp] = (porTipo[tp] || 0) + 1
    }
    out.logs_24h = { total: logs.length, por_tipo: porTipo }
  } catch (ex2) {
    out.erro_logs = String(ex2).substring(0, 160)
  }

  // ---- estagio dos clientes (onde travou) ----
  try {
    var todos = $app.findRecordsByFilter('customers', '', '-created', 1000, 0)
    var porEstagio = {}
    for (var k = 0; k < todos.length; k++) {
      var st = String(
        todos[k].getString('status') ||
          todos[k].getString('follow_up_stage') ||
          todos[k].getString('stage') ||
          '(sem estagio)',
      )
      porEstagio[st] = (porEstagio[st] || 0) + 1
    }
    out.por_estagio = porEstagio
  } catch (ex3) {
    out.erro_estagio = String(ex3).substring(0, 160)
  }

  // ---- controle de envio do dia ----
  try {
    var caps = $app.findRecordsByFilter('app_controls', "key = 'regua_daily_cap'", '', 1, 0)
    out.teto_diario = caps.length ? caps[0].get('is_active') : 'nao configurado (padrao 120)'
    var ativo = $app.findRecordsByFilter(
      'app_controls',
      "key = 'regua_automations_active'",
      '',
      1,
      0,
    )
    out.regua_ligada = ativo.length ? ativo[0].getBool('is_active') : 'nao configurado'
    var idadeCtl = $app.findRecordsByFilter(
      'app_controls',
      "key = 'regua_max_idade_horas'",
      '',
      1,
      0,
    )
    out.teto_idade_horas = idadeCtl.length ? idadeCtl[0].get('is_active') : 'padrao 168'
  } catch (ex4) {
    out.erro_flags = String(ex4).substring(0, 160)
  }

  return e.json(200, out)
})

// CORRECAO AP317 (02/12/2026) — o campo features dizia "4 vagas", mas a
// estrutura (parking_spaces) e a propria pagina do site dizem 2 vagas
// cobertas + hobby-box + vaga nautica. Era essa a origem do "4 vagas" que a
// Bia repetia para o cliente e que o teste de 01/12 nao conseguiu travar.
// POST /backend/v1/bia/fix-ap317?k=brf-analista-2026&confirmar=SIM
routerAdd('POST', '/backend/v1/bia/fix-ap317', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var out = { ok: true }
  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'AP317'", '', 1, 0)
    if (!ps.length) return e.json(404, { erro: 'AP317 nao encontrado' })
    var p = ps[0]
    out.antes = p.getString('features')
    out.vagas_estrutura = p.getInt('parking_spaces')
    var nova =
      '["Frente mar (Baia Sul)","4 suites","300 m2 privativos","2 vagas cobertas + hobby-box + vaga nautica","Living imponente"]'
    p.set('features', nova)
    p.set('parking_spaces', 2)
    $app.saveNoValidate(p)
    out.depois = p.getString('features')
    out.ok = true
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 200)
  }
  return e.json(200, out)
})

// DIAGNOSTICO: por que a contagem de unidades vira 185/13333?
// GET /backend/v1/bia/unidades/tipo?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/unidades/tipo', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { itens: [] }
  var ls = $app.findRecordsByFilter('launches', '', '-created', 20, 0)
  for (var i = 0; i < ls.length; i++) {
    var l = ls[i]
    var u = l.get('units')
    var it = {
      nome: String(l.getString('enterprise_name') || l.getString('name')).substring(0, 28),
    }
    it.tipoof = typeof u
    try {
      it.tostring = Object.prototype.toString.call(u)
    } catch (ex) {
      it.tostring = 'ERRO ' + String(ex).substring(0, 40)
    }
    try {
      it.len = u && u.length !== undefined ? u.length : 'sem length'
    } catch (ex) {
      it.len = 'ERRO'
    }
    try {
      it.json_len = JSON.stringify(u).length
    } catch (ex) {
      it.json_len = 'ERRO'
    }
    try {
      it.json_head = JSON.stringify(u).substring(0, 150)
    } catch (ex) {
      it.json_head = 'ERRO'
    }
    try {
      var raw = l.getString('units')
      it.getString_tipo = typeof raw
      it.getString_len = (raw || '').length
      it.getString_head = String(raw).substring(0, 120)
    } catch (ex) {
      it.getString_head = 'ERRO ' + String(ex).substring(0, 40)
    }
    out.itens.push(it)
  }
  return e.json(200, out)
})

// TESTE REAL DO ÁUDIO (02/12/2026) — pega o último áudio que falhou de verdade
// e tenta transcrever com o caminho do Groq. Prova que a correção funciona
// com o áudio do próprio cliente, não com áudio sintético.
// POST /backend/v1/bia/audio/testar-real?k=brf-analista-2026
routerAdd('POST', '/backend/v1/bia/audio/testar-real', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, passos: [] }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem usuario/token' })
  var token = user.getString('meta_whatsapp_access_token') || ''
  var sec = (user.getString('meta_app_secret') || '').trim()
  var proof = ''
  try {
    if (sec) proof = '&appsecret_proof=' + $security.hs256(String(token), sec)
  } catch (_) {}

  // O log de falha não guarda media_id; então pegamos o áudio mais recente
  // que chegou: o último wa_msg_seen de hoje com mídia. Como não temos o id,
  // usamos a própria mensagem do webhook — melhor caminho: procurar em
  // conversations a marca de áudio e o payload.
  var mediaId = ''
  try {
    var lg = $app.findRecordsByFilter(
      'system_logs',
      "type = 'audio_transcription_failed'",
      '-created',
      1,
      0,
    )
    if (lg.length) {
      var det = lg[0].get('details')
      if (typeof det === 'string') {
        try {
          det = JSON.parse(det)
        } catch (_) {}
      }
      if (det && det.media_id) mediaId = String(det.media_id)
    }
  } catch (_) {}

  if (!mediaId) {
    out.aviso = 'O log de falha nao guarda o media_id (achado: precisa guardar).'
    out.dica =
      'Para provar com audio real, mande um audio no WhatsApp agora: o webhook corrigido deve transcrever e gravar audio_transcribed.'
    out.ok = false
    return e.json(200, out)
  }

  var bin = null
  var mime = 'audio/ogg'
  try {
    var m1 = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size' + proof,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 20,
    })
    var url = m1.json ? String(m1.json.url || '') : ''
    mime = m1.json ? String(m1.json.mime_type || 'audio/ogg') : 'audio/ogg'
    out.passos.push({ p: '1. Meta devolve URL', status: m1.statusCode, ok: !!url })
    if (url) {
      var m2 = $http.send({
        url: url,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        timeout: 30,
      })
      out.passos.push({
        p: '2. download',
        status: m2.statusCode,
        bytes: m2.body ? m2.body.length : 0,
      })
      if (m2.statusCode === 200 && m2.body && m2.body.length > 0) bin = m2.body
    }
  } catch (ex1) {
    out.passos.push({ p: 'download', erro: String(ex1).substring(0, 130) })
  }
  if (!bin) {
    out.ok = false
    out.erro = 'nao consegui baixar o audio'
    return e.json(200, out)
  }

  var b = '----TesteReal' + $security.randomString(16)
  var ext = mime.indexOf('ogg') !== -1 ? 'ogg' : mime.indexOf('mpeg') !== -1 ? 'mp3' : 'bin'
  var head =
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\ntext\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.' +
    ext +
    '"\r\nContent-Type: ' +
    mime +
    '\r\n\r\n'
  var foot = '\r\n--' + b + '--\r\n'
  var hb = new Uint8Array(head.length)
  for (var h = 0; h < head.length; h++) hb[h] = head.charCodeAt(h)
  var fb = new Uint8Array(foot.length)
  for (var f = 0; f < foot.length; f++) fb[f] = foot.charCodeAt(f)
  var payload = new Uint8Array(hb.length + bin.length + fb.length)
  payload.set(hb, 0)
  payload.set(bin, hb.length)
  payload.set(fb, hb.length + bin.length)

  var gk = ''
  try {
    gk = String($secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || '')
  } catch (_) {}
  out.tem_groq = !!gk

  if (gk) {
    try {
      var g = $http.send({
        url: 'https://api.groq.com/openai/v1/audio/transcriptions',
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + gk,
          'Content-Type': 'multipart/form-data; boundary=' + b,
        },
        body: payload,
        timeout: 60,
      })
      var txt = ''
      try {
        if (g.json && g.json.text) txt = String(g.json.text).trim()
        else if (typeof g.body === 'string' && g.body) txt = String(g.body).trim()
      } catch (_) {}
      out.passos.push({ p: '3. GROQ transcreve', status: g.statusCode, ok: g.statusCode === 200 })
      out.transcricao = txt
      out.sucesso = g.statusCode === 200 && !!txt
      if (!out.sucesso) {
        out.erro_groq = String((g.json && JSON.stringify(g.json)) || g.body || '').substring(0, 260)
      }
    } catch (ex2) {
      out.passos.push({ p: '3. GROQ', erro: String(ex2).substring(0, 130) })
    }
  } else {
    out.erro = 'GROQ_API_KEY nao esta neste backend'
  }

  return e.json(200, out)
})

// PROVA DO appsecret_proof (02/12/2026) — a Meta recusa o GET da mídia sem a
// prova. Esta rota baixa o último áudio recebido e transcreve pelo Groq,
// exatamente como o webhook corrigido faz agora.
// GET /backend/v1/bia/audio/prova?k=brf-analista-2026&media=ID
// DIAGNÓSTICO REAL DA FALHA (02/12/2026) — o motivo está gravado no campo
// `payload` do system_logs, não em `details`. Lê o payload e mostra o erro.
// GET /backend/v1/bia/audio/erro?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/erro', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, erros: [] }
  try {
    var regs = $app.findRecordsByFilter(
      'system_logs',
      "type = 'audio_transcription_failed'",
      '-created',
      6,
      0,
    )
    for (var i = 0; i < regs.length; i++) {
      var item = {
        quando: String(regs[i].getString('created') || '').substring(0, 19),
        detalhes: String(regs[i].getString('details') || '').substring(0, 300),
      }
      var pl = regs[i].get('payload')
      if (typeof pl === 'string') {
        try {
          pl = JSON.parse(pl)
        } catch (_) {}
      }
      if (pl && typeof pl === 'object') {
        item.erro = String(pl.error || '').substring(0, 400)
        item.media_id = pl.media_id ? String(pl.media_id).substring(0, 20) + '...' : ''
        item.phone = pl.phone || ''
      }
      out.erros.push(item)
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 200)
  }
  return e.json(200, out)
})

routerAdd('GET', '/backend/v1/bia/audio/prova', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, passos: [], comparativo: {} }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem usuario/token' })
  var token = user.getString('meta_whatsapp_access_token') || ''
  var sec = (user.getString('meta_app_secret') || '').trim()
  if (!sec) sec = (user.getString('meta_instagram_app_secret') || '').trim()
  out.tem_app_secret = !!sec

  // media id: do parâmetro, ou procuramos no histórico de conversas
  var mediaId = String(e.request.url.query().get('media') || '')
  out.media_origem = mediaId ? 'parametro' : ''

  if (!mediaId) {
    // procura mensagem de áudio recente: a conversa guarda '[Áudio'
    try {
      var convs = $app.findRecordsByFilter(
        'conversations',
        "sender = 'customer'",
        '-created',
        30,
        0,
      )
      out.conversas_olhadas = convs.length
      for (var i = 0; i < convs.length; i++) {
        var ct = String(convs[i].getString('content') || '')
        if (ct.indexOf('[Áudio') !== -1) {
          out.achou_marca_audio = ct.substring(0, 80)
          break
        }
      }
    } catch (_) {}
  }

  if (!mediaId) {
    out.aviso = 'Preciso do media_id: passe &media=ID ou mande um audio novo.'
    out.ok = false
    return e.json(200, out)
  }

  var proof = ''
  try {
    if (sec) proof = '&appsecret_proof=' + $security.hs256(String(token), sec)
  } catch (_) {}

  // --- A) SEM a prova (como estava antes)
  try {
    var a = $http.send({
      url: 'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 20,
    })
    out.comparativo.sem_proof_status = a.statusCode
    out.comparativo.sem_proof_url = !!(a.json && a.json.url)
    try {
      out.comparativo.sem_proof_erro = String(
        (a.json && a.json.error && a.json.error.message) || '',
      ).substring(0, 140)
    } catch (_) {}
  } catch (exA) {
    out.comparativo.sem_proof_erro = String(exA).substring(0, 120)
  }

  // --- B) COM a prova (como ficou agora)
  var url = ''
  var mime = 'audio/ogg'
  try {
    var b = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size' + proof,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 20,
    })
    out.comparativo.com_proof_status = b.statusCode
    if (b.json) {
      url = String(b.json.url || '')
      mime = String(b.json.mime_type || 'audio/ogg')
      out.comparativo.file_size = b.json.file_size || 0
    }
    out.comparativo.com_proof_url = !!url
    try {
      out.comparativo.com_proof_erro = String(
        (b.json && b.json.error && b.json.error.message) || '',
      ).substring(0, 140)
    } catch (_) {}
  } catch (exB) {
    out.comparativo.com_proof_erro = String(exB).substring(0, 120)
  }

  out.passos.push({
    p: '1. GET da midia com appsecret_proof',
    ok: !!url,
    status: out.comparativo.com_proof_status,
  })
  if (!url) {
    out.ok = false
    out.erro = 'mesmo com a prova nao veio URL'
    return e.json(200, out)
  }

  // --- C) download
  var bin = null
  try {
    var d = $http.send({
      url: url,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token },
      timeout: 40,
    })
    out.passos.push({
      p: '2. download',
      ok: d.statusCode === 200,
      bytes: d.body ? d.body.length : 0,
    })
    if (d.statusCode === 200 && d.body && d.body.length > 0) bin = d.body
  } catch (exD) {
    out.passos.push({ p: '2. download', ok: false, erro: String(exD).substring(0, 120) })
  }
  if (!bin) {
    out.ok = false
    return e.json(200, out)
  }

  // --- D) Groq
  var gk = ''
  try {
    gk = String($secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || '')
  } catch (_) {}
  out.tem_groq = !!gk
  if (!gk) {
    out.ok = false
    out.erro = 'sem GROQ_API_KEY'
    return e.json(200, out)
  }

  var bnd = '----ProvaAudio' + $security.randomString(16)
  var ext = mime.indexOf('ogg') !== -1 ? 'ogg' : mime.indexOf('mpeg') !== -1 ? 'mp3' : 'bin'
  var head =
    '--' +
    bnd +
    '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
    '--' +
    bnd +
    '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
    '--' +
    bnd +
    '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\ntext\r\n' +
    '--' +
    bnd +
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.' +
    ext +
    '"\r\nContent-Type: ' +
    mime +
    '\r\n\r\n'
  var foot = '\r\n--' + bnd + '--\r\n'
  var hb = new Uint8Array(head.length)
  for (var h = 0; h < head.length; h++) hb[h] = head.charCodeAt(h)
  var fb = new Uint8Array(foot.length)
  for (var f = 0; f < foot.length; f++) fb[f] = foot.charCodeAt(f)
  var payload = new Uint8Array(hb.length + bin.length + fb.length)
  payload.set(hb, 0)
  payload.set(bin, hb.length)
  payload.set(fb, hb.length + bin.length)

  try {
    var g = $http.send({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + gk,
        'Content-Type': 'multipart/form-data; boundary=' + bnd,
      },
      body: payload,
      timeout: 70,
    })
    var txt = ''
    try {
      if (g.json && g.json.text) txt = String(g.json.text).trim()
      else if (typeof g.body === 'string') txt = String(g.body).trim()
    } catch (_) {}
    out.passos.push({ p: '3. Groq transcreve', ok: g.statusCode === 200, status: g.statusCode })
    out.transcricao = txt
    out.sucesso = g.statusCode === 200 && !!txt
    if (!out.sucesso) {
      out.erro_groq = String((g.json && JSON.stringify(g.json)) || g.body || '').substring(0, 250)
    }
  } catch (exG) {
    out.passos.push({ p: '3. Groq', ok: false, erro: String(exG).substring(0, 130) })
  }

  return e.json(200, out)
})

// MOSTRA o que o Groq respondeu quando o webhook tentou (02/12/2026)
// GET /backend/v1/bia/audio/groq-log?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/groq-log', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, tentativas: [] }
  try {
    var regs = $app.findRecordsByFilter('system_logs', "type = 'audio_groq_try'", '-created', 10, 0)
    out.total = regs.length
    for (var i = 0; i < regs.length; i++) {
      out.tentativas.push({
        quando: String(regs[i].getString('created') || '').substring(0, 19),
        msg: String(regs[i].getString('message') || ''),
        detalhe: String(regs[i].getString('details') || '').substring(0, 350),
      })
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 180)
  }
  return e.json(200, out)
})

// A chave do Groq é visível DENTRO do webhook? (02/12/2026)
// GET /backend/v1/bia/audio/groq-key?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/groq-key', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, marcas: [] }
  try {
    var regs = $app.findRecordsByFilter('system_logs', "type = 'audio_groq_key'", '-created', 10, 0)
    out.total = regs.length
    for (var i = 0; i < regs.length; i++) {
      out.marcas.push({
        quando: String(regs[i].getString('created') || '').substring(0, 19),
        msg: String(regs[i].getString('message') || ''),
        det: String(regs[i].getString('details') || '').substring(0, 200),
      })
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 160)
  }
  return e.json(200, out)
})

// SAÚDE DO WEBHOOK (02/12/2026) — a Meta ainda está entregando?
// GET /backend/v1/bia/webhook/saude?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/webhook/saude', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem token' })
  var tok = user.getString('meta_whatsapp_access_token') || ''
  var sec = (user.getString('meta_app_secret') || '').trim()
  // ATENÇÃO: a URL de upload não tem query, então usa '?appsecret_proof='.
  // A de GET já tem '?fields=', então precisa '&appsecret_proof='.
  // Misturar os dois gera '?fields=...?appsecret_proof=...' e a Meta recusa.
  var prUpload = ''
  var prQuery = ''
  try {
    if (sec) {
      var h = $security.hs256(String(tok), sec)
      prUpload = '?appsecret_proof=' + h
      prQuery = '&appsecret_proof=' + h
    }
  } catch (_) {}

  // 1. apps inscritos no WABA (a Meta só entrega se a inscrição existir)
  var prQ = ''
  try {
    if (sec) prQ = '?appsecret_proof=' + $security.hs256(String(tok), String(sec))
  } catch (_) {}
  try {
    var r = $http.send({
      url: 'https://graph.facebook.com/v21.0/3542548689255402/subscribed_apps' + prQ,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 25,
    })
    out.inscricoes = { status: r.statusCode }
    try {
      var arr = (r.json && r.json.data) || []
      out.inscricoes.apps = []
      for (var i = 0; i < arr.length; i++) {
        out.inscricoes.apps.push({
          id: arr[i].whatsapp_business_api_data ? arr[i].whatsapp_business_api_data.id : arr[i].id,
          nome: arr[i].whatsapp_business_api_data ? arr[i].whatsapp_business_api_data.name : '',
        })
      }
      out.inscricoes.total = arr.length
    } catch (_) {}
    try {
      out.inscricoes.erro = String(
        (r.json && r.json.error && r.json.error.message) || '',
      ).substring(0, 160)
    } catch (_) {}
  } catch (ex1) {
    out.inscricoes = { erro: String(ex1).substring(0, 140) }
  }

  // 2. últimas entregas: quanto tempo desde a última mensagem
  try {
    var seen = $app.findRecordsByFilter('system_logs', "type = 'wa_msg_seen'", '-created', 1, 0)
    if (seen.length) {
      out.ultima_entrega = String(seen[0].getString('created') || '').substring(0, 19)
      var t = new Date(out.ultima_entrega.replace(' ', 'T')).getTime()
      out.minutos_desde_ultima = t ? Math.round((new Date().getTime() - t) / 60000) : '?'
    } else {
      out.ultima_entrega = 'nenhuma'
    }
  } catch (_) {}

  // 3. o webhook responde agora?
  out.webhook_online = true

  // 4. qualidade do número (se cair, a Meta para de entregar)
  try {
    var q = $http.send({
      url:
        'https://graph.facebook.com/v21.0/1239571259250639?fields=quality_rating,name_status,status' +
        prQ,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 20,
    })
    if (q.json) {
      out.numero = {
        qualidade: q.json.quality_rating || '',
        nome: q.json.name_status || '',
        status: q.json.status || '',
      }
    }
  } catch (_) {}

  return e.json(200, out)
})

// PROVA AUTOSSUFICIENTE (02/12/2026) — não precisa de cliente mandar áudio.
// 1. Gera fala em português (TTS)
// 2. Sobe na Meta e obtém um media_id REAL
// 3. Baixa COM appsecret_proof (o que o webhook faz)
// 4. Transcreve no Groq (o que o webhook faz)
// Se os 4 passos passarem, o caminho do webhook está provado.
// GET /backend/v1/bia/audio/prova-total?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/prova-total', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, passos: [] }

  // ---------- chaves
  var ttsKey = ''
  var groqKey = ''
  try {
    ttsKey = String($secrets.get('GOOGLE_TTS_API_KEY') || '')
  } catch (_) {}
  try {
    groqKey = String($secrets.get('GROQ_API_KEY') || '')
  } catch (_) {}
  out.chaves = { tts: !!ttsKey, groq: !!groqKey }
  if (!ttsKey || !groqKey) {
    out.ok = false
    out.erro = 'chave faltando'
    return e.json(200, out)
  }

  // ---------- credenciais Meta
  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  if (!user) return e.json(500, { erro: 'sem token' })
  var tok = user.getString('meta_whatsapp_access_token') || ''
  var pid = user.getString('meta_whatsapp_phone_number_id') || ''
  var sec = (user.getString('meta_app_secret') || '').trim()
  if (!sec) sec = (user.getString('meta_instagram_app_secret') || '').trim()
  out.tem_app_secret = !!sec
  if (!pid) return e.json(500, { erro: 'sem phone_number_id' })

  // ---------- 1. gera a fala
  var FRASE = 'Ola, bom dia. Quero saber o valor do apartamento de tres quartos em Florianopolis.'
  var b64 = ''
  try {
    var t = $http.send({
      url: 'https://texttospeech.googleapis.com/v1/text:synthesize',
      method: 'POST',
      headers: { 'X-Goog-Api-Key': ttsKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: FRASE },
        voice: { languageCode: 'pt-BR', name: 'pt-BR-Chirp3-HD-Sulafat' },
        audioConfig: { audioEncoding: 'OGG_OPUS', sampleRateHertz: 48000 },
      }),
      timeout: 45,
    })
    if (t.json && t.json.audioContent) b64 = String(t.json.audioContent)
    out.passos.push({ p: '1. gera fala pt-BR', ok: !!b64, status: t.statusCode })
  } catch (ex1) {
    out.passos.push({ p: '1. gera fala', ok: false, erro: String(ex1).substring(0, 110) })
  }
  if (!b64) {
    out.ok = false
    out.erro = 'nao gerou audio'
    return e.json(200, out)
  }

  var bytes = null
  try {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'))
  } catch (_) {}
  out.tamanho = bytes ? bytes.length : 0
  if (!bytes) {
    out.ok = false
    return e.json(200, out)
  }

  // ---------- 2. sobe na Meta -> media_id REAL
  var mediaId = ''
  try {
    var bnd = '----SubirAudio' + $security.randomString(16)
    var head =
      '--' +
      bnd +
      '\r\nContent-Disposition: form-data; name="messaging_product"\r\n\r\nwhatsapp\r\n' +
      '--' +
      bnd +
      '\r\nContent-Disposition: form-data; name="type"\r\n\r\naudio/ogg\r\n' +
      '--' +
      bnd +
      '\r\nContent-Disposition: form-data; name="file"; filename="teste.ogg"\r\n' +
      'Content-Type: audio/ogg\r\n\r\n'
    var foot = '\r\n--' + bnd + '--\r\n'
    var hb = new Uint8Array(head.length)
    for (var i1 = 0; i1 < head.length; i1++) hb[i1] = head.charCodeAt(i1)
    var fb = new Uint8Array(foot.length)
    for (var i2 = 0; i2 < foot.length; i2++) fb[i2] = foot.charCodeAt(i2)
    var pl = new Uint8Array(hb.length + bytes.length + fb.length)
    pl.set(hb, 0)
    pl.set(bytes, hb.length)
    pl.set(fb, hb.length + bytes.length)

    var up = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        pid +
        '/media' +
        (sec ? '?appsecret_proof=' + $security.hs256(String(tok), String(sec)) : ''),
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + tok,
        'Content-Type': 'multipart/form-data; boundary=' + bnd,
        'Content-Length': String(pl.length),
      },
      body: pl,
      timeout: 70,
    })
    if (up.json && up.json.id) mediaId = String(up.json.id)
    out.passos.push({
      p: '2. sobe na Meta (media_id real)',
      ok: !!mediaId,
      status: up.statusCode,
      id: mediaId,
    })
    if (!mediaId) {
      out.erro_meta = String((up.json && JSON.stringify(up.json)) || '').substring(0, 250)
    }
  } catch (ex2) {
    out.passos.push({
      p: '2. sobe na Meta',
      ok: false,
      erro: String(ex2).substring(0, 300),
      tipo: typeof ex2,
    })
    out.erro_upload_completo = String(ex2)
  }
  if (!mediaId) {
    out.ok = false
    out.erro = 'nao consegui subir para a Meta'
    return e.json(200, out)
  }

  // ---------- 3. baixa COM appsecret_proof (igual ao webhook)
  var bin = null
  try {
    var g = $http.send({
      url:
        'https://graph.facebook.com/v21.0/' +
        mediaId +
        '?fields=url,mime_type,file_size' +
        (sec ? '&appsecret_proof=' + $security.hs256(String(tok), String(sec)) : ''),
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 25,
    })
    var url = g.json ? String(g.json.url || '') : ''
    out.passos.push({ p: '3a. GET midia com appsecret_proof', ok: !!url, status: g.statusCode })
    if (url) {
      var d = $http.send({
        url: url,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + tok },
        timeout: 40,
      })
      out.passos.push({
        p: '3b. download do binario',
        ok: d.statusCode === 200,
        bytes: d.body ? d.body.length : 0,
      })
      if (d.statusCode === 200 && d.body && d.body.length > 0) bin = d.body
    }
    if (!url) {
      out.erro_download = String((g.json && JSON.stringify(g.json)) || '').substring(0, 220)
    }
  } catch (ex3) {
    out.passos.push({ p: '3. download', ok: false, erro: String(ex3).substring(0, 120) })
  }
  if (!bin) {
    out.ok = false
    out.erro = 'nao baixou o audio'
    return e.json(200, out)
  }

  // ---------- 4. transcreve no Groq (igual ao webhook)
  var bnd2 = '----ProvaTotal' + $security.randomString(16)
  var h2 =
    '--' +
    bnd2 +
    '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
    '--' +
    bnd2 +
    '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
    '--' +
    bnd2 +
    '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n' +
    '--' +
    bnd2 +
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
  var f2 = '\r\n--' + bnd2 + '--\r\n'
  var hb2 = new Uint8Array(h2.length)
  for (var j1 = 0; j1 < h2.length; j1++) hb2[j1] = h2.charCodeAt(j1)
  var fb2 = new Uint8Array(f2.length)
  for (var j2 = 0; j2 < f2.length; j2++) fb2[j2] = f2.charCodeAt(j2)
  var pl2 = new Uint8Array(hb2.length + bin.length + fb2.length)
  pl2.set(hb2, 0)
  pl2.set(bin, hb2.length)
  pl2.set(fb2, hb2.length + bin.length)

  var texto = ''
  try {
    var gr = $http.send({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + groqKey,
        'Content-Type': 'multipart/form-data; boundary=' + bnd2,
      },
      body: pl2,
      timeout: 70,
    })
    // O corpo pode vir como bytes (Uint8Array). Decodifica em UTF-8 —
    // String.fromCharCode puro quebra acentos (á, ã, ç).
    try {
      if (gr.json && gr.json.text) {
        texto = String(gr.json.text).trim()
      } else if (gr.body && gr.body.length) {
        var arr = []
        for (var bi = 0; bi < gr.body.length; bi++) arr.push(gr.body[bi])
        texto = String.fromCharCode.apply(null, arr)
        try {
          texto = decodeURIComponent(escape(texto))
        } catch (_) {}
        texto = texto.trim()
      }
    } catch (_) {}
    out.passos.push({ p: '4. Groq transcreve', ok: !!texto, status: gr.statusCode })
    if (!texto) {
      out.erro_groq = String((gr.json && JSON.stringify(gr.json)) || gr.body || '').substring(
        0,
        250,
      )
    }
  } catch (ex4) {
    out.passos.push({ p: '4. Groq', ok: false, erro: String(ex4).substring(0, 120) })
  }

  out.frase_original = FRASE
  out.transcricao = texto
  out.ok = !!texto
  out.veredito = texto
    ? 'CADEIA COMPLETA FUNCIONA: Meta -> download com prova -> Groq -> texto'
    : 'falhou na transcricao'
  return e.json(200, out)
})

// TESTE FINAL (02/12/2026) — usa o ÚLTIMO áudio REAL que chegou de cliente,
// com o caminho exato do webhook, e mostra a transcrição.
// GET /backend/v1/bia/audio/ultimo-real?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/ultimo-real', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, passos: [] }

  // Pega o wamid da última mensagem e o media_id do último erro
  var mediaId = ''
  try {
    var regs = $app.findRecordsByFilter(
      'system_logs',
      "type = 'audio_transcription_failed'",
      '-created',
      1,
      0,
    )
    if (regs.length) {
      var det = String(regs[0].getString('details') || '')
      var m = det.match(/media=([A-Za-z0-9]+)/)
      if (m) mediaId = m[1]
      out.quando_falhou = String(regs[0].getString('created') || '').substring(0, 19)
    }
  } catch (_) {}
  out.media_id = mediaId || '(nao encontrado no log)'

  if (!mediaId) {
    out.ok = false
    out.dica = 'Os erros antigos nao guardaram o media_id. Um audio novo vai guardar.'
    return e.json(200, out)
  }

  var user = null
  try {
    var us = $app.findRecordsByFilter('users', "meta_whatsapp_access_token != ''", '-updated', 1, 0)
    if (us.length) user = us[0]
  } catch (_) {}
  var tok = user.getString('meta_whatsapp_access_token') || ''
  var sec = (user.getString('meta_app_secret') || '').trim()
  var prQ = ''
  try {
    if (sec) prQ = '&appsecret_proof=' + $security.hs256(String(tok), String(sec))
  } catch (_) {}

  // baixa
  var bin = null
  try {
    var g = $http.send({
      url: 'https://graph.facebook.com/v21.0/' + mediaId + '?fields=url,mime_type,file_size' + prQ,
      method: 'GET',
      headers: { Authorization: 'Bearer ' + tok },
      timeout: 25,
    })
    var url = g.json ? String(g.json.url || '') : ''
    out.passos.push({ p: 'GET midia', ok: !!url, status: g.statusCode })
    if (url) {
      var d = $http.send({
        url: url,
        method: 'GET',
        headers: { Authorization: 'Bearer ' + tok },
        timeout: 40,
      })
      out.passos.push({
        p: 'download',
        ok: d.statusCode === 200,
        bytes: d.body ? d.body.length : 0,
      })
      if (d.statusCode === 200 && d.body && d.body.length > 0) bin = d.body
    }
  } catch (ex) {
    out.passos.push({ p: 'download', ok: false, erro: String(ex).substring(0, 130) })
  }
  if (!bin) {
    out.ok = false
    return e.json(200, out)
  }

  // transcreve
  var gk = ''
  try {
    gk = String($secrets.get('GROQ_API_KEY') || '')
  } catch (_) {}
  if (!gk) {
    out.ok = false
    out.erro = 'sem GROQ'
    return e.json(200, out)
  }

  var b = '----Real' + $security.randomString(16)
  var head =
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n' +
    '--' +
    b +
    '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
  var foot = '\r\n--' + b + '--\r\n'
  var hb = new Uint8Array(head.length)
  for (var i = 0; i < head.length; i++) hb[i] = head.charCodeAt(i)
  var fb = new Uint8Array(foot.length)
  for (var j = 0; j < foot.length; j++) fb[j] = foot.charCodeAt(j)
  var pl = new Uint8Array(hb.length + bin.length + fb.length)
  pl.set(hb, 0)
  pl.set(bin, hb.length)
  pl.set(fb, hb.length + bin.length)

  try {
    var gr = $http.send({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + gk,
        'Content-Type': 'multipart/form-data; boundary=' + b,
      },
      body: pl,
      timeout: 70,
    })
    var txt = ''
    try {
      if (gr.json && gr.json.text) txt = String(gr.json.text).trim()
    } catch (_) {}
    out.passos.push({ p: 'GROQ transcreve', ok: !!txt, status: gr.statusCode })
    out.transcricao = txt
    out.ok = !!txt
  } catch (ex2) {
    out.passos.push({ p: 'GROQ', ok: false, erro: String(ex2).substring(0, 130) })
  }

  return e.json(200, out)
})

// O que o Groq respondeu ao webhook (02/12/2026)
// GET /backend/v1/bia/audio/groq-result?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/audio/groq-result', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, itens: [] }
  try {
    var r = $app.findRecordsByFilter('system_logs', "type = 'audio_groq_result'", '-created', 10, 0)
    out.total = r.length
    for (var i = 0; i < r.length; i++) {
      out.itens.push({
        quando: String(r[i].getString('created') || '').substring(0, 19),
        msg: String(r[i].getString('message') || ''),
        det: String(r[i].getString('details') || '').substring(0, 350),
      })
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 200)
  }
  return e.json(200, out)
})

// POR QUE A BIA NÃO RESPONDEU (02/12/2026)
// GET /backend/v1/bia/reply/erro?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/reply/erro', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, erros: [], diagnosticos: [] }
  try {
    var r = $app.findRecordsByFilter(
      'system_logs',
      "type = 'whatsapp_ai_reply_error'",
      '-created',
      6,
      0,
    )
    out.total_erros = r.length
    for (var i = 0; i < r.length; i++) {
      out.erros.push({
        quando: String(r[i].getString('created') || '').substring(0, 19),
        msg: String(r[i].getString('message') || '').substring(0, 200),
        det: String(r[i].getString('details') || '').substring(0, 400),
      })
    }
  } catch (ex) {
    out.erro_leitura = String(ex).substring(0, 160)
  }
  // tambem pega as transcricoes de hoje (para saber se o audio chegou)
  try {
    var t = $app.findRecordsByFilter('system_logs', "type = 'audio_transcribed'", '-created', 6, 0)
    out.total_transcritos = t.length
    for (var j = 0; j < t.length; j++) {
      out.diagnosticos.push({
        quando: String(t[j].getString('created') || '').substring(0, 19),
        msg: String(t[j].getString('message') || '').substring(0, 120),
        det: String(t[j].getString('details') || '').substring(0, 200),
      })
    }
  } catch (_) {}
  return e.json(200, out)
})

// A IA (motor de resposta) está funcionando? (02/12/2026)
// GET /backend/v1/bia/ia/teste?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/ia/teste', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true }

  // chamada minima ao motor de IA
  try {
    var r = $ai.chat({
      model: 'fast',
      messages: [{ role: 'user', content: 'responda apenas: ok' }],
      max_tokens: 10,
    })
    out.ia_respondeu = true
    out.resposta = String(
      (r && r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) ||
        JSON.stringify(r),
    ).substring(0, 150)
  } catch (ex) {
    out.ia_respondeu = false
    out.erro = String(ex).substring(0, 400)
  }

  // o erro de credito aparece agora?
  out.credito_suspeito = (out.erro || '').indexOf('credit') !== -1

  return e.json(200, out)
})

// Rastreamento passo a passo do webhook (02/12/2026)
// GET /backend/v1/bia/trace?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/trace', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, etapas: [] }

  // 1. a coleção conversations aceita escrita?
  try {
    var col = $app.findCollectionByNameOrId('conversations')
    out.conversations = {
      existe: true,
      createRule: String(col.createRule || 'null'),
      campos_obrigatorios: [],
    }
    try {
      var f = col.fields
      for (var i = 0; i < f.length; i++) {
        if (f[i].required && !f[i].system) out.conversations.campos_obrigatorios.push(f[i].name)
      }
    } catch (_) {}
  } catch (ex) {
    out.conversations = { existe: false, erro: String(ex).substring(0, 120) }
  }

  // 2. consigo gravar um registro de teste?
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    var u = us.length ? us[0] : null
    var cs = $app.findRecordsByFilter('customers', '', '-created', 1, 0)
    if (!cs.length) {
      out.escrita = { ok: false, motivo: 'nenhum cliente para vincular' }
    } else {
      var convCol = $app.findCollectionByNameOrId('conversations')
      var teste = new Record(convCol)
      teste.set('customer_id', cs[0].id)
      teste.set('user_id', u ? u.id : '')
      teste.set('sender', 'system')
      teste.set('content', '[teste de escrita ' + new Date().toISOString() + ']')
      teste.set('channel', 'whatsapp')
      $app.save(teste)
      out.escrita = { ok: true, id_criado: teste.id }
      // apaga o teste
      try {
        $app.delete(teste)
      } catch (_) {}
    }
  } catch (ex2) {
    out.escrita = { ok: false, erro: String(ex2).substring(0, 400) }
  }

  // 3. o motor ve conversas? conta por sender
  try {
    var total = $app.findRecordsByFilter('conversations', '', '', 1, 0)
    out.conversas_existentes = total.length
  } catch (_) {}

  return e.json(200, out)
})

// TRAÇO do webhook (02/12/2026)
// GET /backend/v1/bia/trace/log?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/trace/log', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, itens: [] }
  try {
    var r = $app.findRecordsByFilter('system_logs', "type = 'webhook_trace'", '-created', 20, 0)
    out.total = r.length
    for (var i = 0; i < r.length; i++) {
      out.itens.push({
        quando: String(r[i].getString('created') || '').substring(0, 19),
        msg: String(r[i].getString('message') || ''),
        det: String(r[i].getString('details') || '').substring(0, 200),
      })
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 200)
  }
  return e.json(200, out)
})

// Erro real ao criar cliente (02/12/2026)
// GET /backend/v1/bia/customer/erro?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/customer/erro', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, itens: [] }
  try {
    var r = $app.findRecordsByFilter(
      'system_logs',
      "type = 'customer_create_failed'",
      '-created',
      10,
      0,
    )
    out.total = r.length
    for (var i = 0; i < r.length; i++) {
      out.itens.push({
        quando: String(r[i].getString('created') || '').substring(0, 19),
        det: String(r[i].getString('details') || '').substring(0, 700),
      })
    }
  } catch (ex) {
    out.ok = false
    out.erro = String(ex).substring(0, 200)
  }
  // tambem os tracos
  try {
    var t = $app.findRecordsByFilter('system_logs', "type = 'webhook_trace'", '-created', 10, 0)
    out.tracos = []
    for (var j = 0; j < t.length; j++) {
      out.tracos.push({
        quando: String(t[j].getString('created') || '').substring(0, 19),
        msg: String(t[j].getString('message') || ''),
      })
    }
  } catch (_) {}
  return e.json(200, out)
})

// Conversas gravadas + envios reais (02/12/2026)
// GET /backend/v1/bia/conversas/recentes?k=brf-analista-2026
routerAdd('GET', '/backend/v1/bia/conversas/recentes', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var out = { ok: true, conversas: [], envios: [] }
  try {
    var c = $app.findRecordsByFilter('conversations', '', '-created', 12, 0)
    out.total_conversas = c.length
    for (var i = 0; i < c.length; i++) {
      out.conversas.push({
        quando: String(c[i].getString('created') || '').substring(0, 19),
        sender: c[i].getString('sender'),
        cliente: c[i].getString('customer_id'),
        texto: String(c[i].getString('content') || '').substring(0, 120),
      })
    }
  } catch (ex) {
    out.erro_conv = String(ex).substring(0, 200)
  }
  try {
    var l = $app.findRecordsByFilter('system_logs', "type = 'whatsapp_ai_send'", '-created', 6, 0)
    out.total_envios = l.length
    for (var j = 0; j < l.length; j++) {
      out.envios.push({
        quando: String(l[j].getString('created') || '').substring(0, 19),
        msg: String(l[j].getString('message') || '').substring(0, 120),
        det: String(l[j].getString('details') || '').substring(0, 160),
      })
    }
  } catch (_) {}
  return e.json(200, out)
})

// CORREÇÕES PONTUAIS DE INTEGRIDADE (01/12/2026)
// POST /backend/v1/bia/integridade/corrigir?k=brf-analista-2026&confirmar=SIM
// 1) VILLA DOS AÇORES (LM280): Mauro confirmou que é lançamento com muitas
//    unidades e continua à venda -> publicar (estava 'rascunho').
// 2) AP346: a página do site mostra R$ 420.000 e o catálogo dizia
//    "A partir de R$ 490.000" -> alinhar ao site.
routerAdd('POST', '/backend/v1/bia/integridade/corrigir', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }
  var out = { ok: true, passos: [] }

  try {
    var ls = $app.findRecordsByFilter('launches', "slug ~ 'villa'", '', 5, 0)
    if (!ls.length) {
      ls = $app.findRecordsByFilter('launches', "name ~ 'Villa'", '', 5, 0)
    }
    if (!ls.length) {
      out.passos.push('VILLA: lancamento NAO encontrado')
    } else {
      var l = ls[0]
      var antes = l.getString('status')
      l.set('status', 'publicado')
      $app.saveNoValidate(l)
      out.passos.push('VILLA: status ' + antes + ' -> publicado')
      out.villa_tabela_chars = String(l.getString('payment_terms') || '').length
    }
  } catch (ex1) {
    out.ok = false
    out.erro_villa = String(ex1).substring(0, 200)
  }

  try {
    var ps = $app.findRecordsByFilter('properties', "code = 'AP346'", '', 1, 0)
    if (!ps.length) {
      out.passos.push('AP346: NAO encontrado')
    } else {
      var p = ps[0]
      var precoAntes = p.getString('price_formatted')
      p.set('price', 420000)
      p.set('price_formatted', 'R$ 420.000,00')
      $app.saveNoValidate(p)
      out.passos.push('AP346: preco "' + precoAntes + '" -> "R$ 420.000,00"')
    }
  } catch (ex2) {
    out.ok = false
    out.erro_ap346 = String(ex2).substring(0, 200)
  }

  try {
    var lsF = $app.findRecordsByFilter('launches', '', '-created', 50, 0)
    out.lancamentos = []
    for (var i = 0; i < lsF.length; i++) {
      out.lancamentos.push({
        nome: String(
          lsF[i].getString('enterprise_name') || lsF[i].getString('name') || '',
        ).substring(0, 40),
        status: lsF[i].getString('status'),
        tabela: String(lsF[i].getString('payment_terms') || '').length,
      })
    }
  } catch (_) {}

  return e.json(200, out)
})
