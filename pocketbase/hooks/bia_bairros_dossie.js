// ENSINA A BIA SOBRE OS BAIRROS — grava o dossiê na base de conhecimento.
//
// GET /backend/v1/bia/bairros/instalar?doc=1   -> volume 1 (ilha de Florianópolis)
// GET /backend/v1/bia/bairros/instalar?doc=2   -> volume 2 (Grande Fpolis + litoral)
// GET /backend/v1/bia/bairros/instalar         -> só mostra o estado
//
// A Bia lê ai_knowledge_files antes de cada resposta (ai_auto_reply.js ~l.2812).
// Os documentos entram como "Geral / Institucional" para estarem SEMPRE no
// contexto, independente de qual imóvel está em foco.
//
// Escrito sem funções aninhadas: o JSVM roda por callback e exceção aqui já
// derrubou produção em 03/12/2026.
routerAdd('GET', '/backend/v1/bia/bairros/instalar', (e) => {
  var out = { ok: true, instalado: [], erro: '' }

  try {
    var q = {}
    try {
      q = e.request.url.query()
    } catch (_) {
      q = {}
    }
    var qualDoc = String(q.get('doc') || '')

    // ---- estado atual: já existe dossiê? ----
    var existentes = []
    try {
      existentes = $app.findRecordsByFilter(
        'ai_knowledge_files',
        "name ~ 'DOSSIÊ DE BAIRROS' && is_active = true",
        '-created',
        20,
        0,
      )
    } catch (_) {
      existentes = []
    }
    out.existentes = existentes.length
    var nomes = []
    for (var i = 0; i < existentes.length; i++) {
      nomes.push(existentes[i].getString('name'))
    }
    out.nomes_existentes = nomes

    if (qualDoc !== '1' && qualDoc !== '2') {
      return e.json(200, out)
    }

    // ---- descobrir o user_id (o mesmo dos documentos já existentes) ----
    var userId = ''
    try {
      var dono = $app.findRecordsByFilter('customers', '', '-created', 1, 0)
      if (dono && dono.length > 0) {
        userId = String(dono[0].get('user_id') || '')
      }
    } catch (_) {
      userId = ''
    }
    // se não achou por clientes, tenta pelos próprios documentos de conhecimento
    if (!userId) {
      try {
        var kf = $app.findRecordsByFilter('ai_knowledge_files', '', '-created', 1, 0)
        if (kf && kf.length > 0) {
          userId = String(kf[0].get('user_id') || '')
        }
      } catch (_) {
        userId = ''
      }
    }

    if (!userId) {
      out.erro = 'nao consegui descobrir o user_id dos documentos existentes'
      return e.json(200, out)
    }
    out.user_id = userId

    // ---- o texto de cada volume ----
    var TEXTO_VOLUME_1 = $secrets.get('BAIRROS_VOL_1') || ''
    var TEXTO_VOLUME_2 = $secrets.get('BAIRROS_VOL_2') || ''

    var nome = ''
    var texto = ''
    if (qualDoc === '1') {
      nome = 'DOSSIÊ DE BAIRROS — VOLUME 1 (ILHA DE FLORIANÓPOLIS)'
      texto = TEXTO_VOLUME_1
    } else {
      nome = 'DOSSIÊ DE BAIRROS — VOLUME 2 (GRANDE FLORIANÓPOLIS E LITORAL)'
      texto = TEXTO_VOLUME_2
    }

    if (!texto || texto.length < 500) {
      out.erro = 'texto do volume ' + qualDoc + ' nao esta no segredo BAIRROS_VOL_' + qualDoc
      return e.json(200, out)
    }

    // ---- gravar ou atualizar ----
    var rec = null
    try {
      var achados = $app.findRecordsByFilter(
        'ai_knowledge_files',
        'name = {:n}',
        '-created',
        1,
        0,
        { n: nome },
      )
      if (achados && achados.length > 0) {
        rec = achados[0]
      }
    } catch (_) {
      rec = null
    }

    if (rec === null) {
      var col = $app.findCollectionByNameOrId('ai_knowledge_files')
      rec = new Record(col)
      rec.set('user_id', userId)
      rec.set('name', nome)
      rec.set('enterprise', 'Geral / Institucional')
      rec.set('mime_type', 'text/plain')
      rec.set('is_active', true)
      // arquivo físico obrigatório no schema: cria um .txt com o conteúdo
      var fname = 'dossie_bairros_vol' + qualDoc + '_' + $security.randomString(8) + '.txt'
      try {
        var fsys = $app.newFilesystem()
        try {
          fsys.upload(new TextEncoder().encode(texto), 'pbc_2708644826/' + rec.id + '/' + fname)
        } finally {
          fsys.close()
        }
        rec.set('file', fname)
        rec.set('file_size', texto.length)
      } catch (fsErr) {
        out.erro = 'falha ao gravar arquivo: ' + String(fsErr).substring(0, 150)
        return e.json(200, out)
      }
    }

    rec.set('extracted_text', texto)
    rec.set(
      'summary',
      qualDoc === '1'
        ? 'Dossiê dos bairros da ilha e do continente de Florianópolis: Centro, Coqueiros, Estreito, Balneário, Agronômica, Jurerê, Capoeiras, Trindade, Canasvieiras, Ingleses, Rio Vermelho, Serraria e outros. Perfil, distâncias, faixas de mercado e regras de conversa.'
        : 'Dossiê dos municípios da Grande Florianópolis (São José, Palhoça, Biguaçu, Antônio Carlos, Santo Amaro da Imperatriz) e do Litoral Norte (Balneário Camboriú, Itapema, Bombinhas). Perfil, distâncias, faixas de mercado e regras de conversa.',
    )
    rec.set('is_active', true)

    try {
      $app.saveNoValidate(rec)
    } catch (saveErr) {
      out.erro = 'falha ao salvar: ' + String(saveErr).substring(0, 200)
      return e.json(200, out)
    }

    // ---- reler para provar ----
    var conf = null
    try {
      conf = $app.findRecordById('ai_knowledge_files', rec.id)
    } catch (_) {
      conf = null
    }
    if (conf) {
      var lido = (conf.getString('extracted_text') || '').length
      out.instalado.push({
        id: conf.id,
        nome: conf.getString('name'),
        enterprise: conf.getString('enterprise'),
        ativo: conf.getBool('is_active'),
        chars_gravados: lido,
        chars_esperados: texto.length,
        ok: lido === texto.length,
      })
    }

    // ---- auditoria ----
    try {
      var logsCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'bairros_dossie_instalado')
      lg.set(
        'message',
        'Dossiê de bairros volume ' + qualDoc + ' instalado na base de conhecimento',
      )
      lg.set('details', JSON.stringify({ volume: qualDoc, chars: texto.length, record: rec.id }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})

// DIAGNÓSTICO: o que a Bia efetivamente recebe da base
// GET /backend/v1/bia/bairros/diagnostico
routerAdd('GET', '/backend/v1/bia/bairros/diagnostico', (e) => {
  var out = { ok: true }
  try {
    var docs = $app.findRecordsByFilter(
      'ai_knowledge_files',
      'is_active = true',
      '-created',
      200,
      0,
    )
    out.total_ativos = docs.length
    var porEnterprise = {}
    var totalChars = 0
    var temBairros = 0
    for (var i = 0; i < docs.length; i++) {
      var ent = String(docs[i].getString('enterprise') || '(vazio)')
      porEnterprise[ent] = (porEnterprise[ent] || 0) + 1
      totalChars += (docs[i].getString('extracted_text') || '').length
      if (String(docs[i].getString('name')).indexOf('DOSSIÊ DE BAIRROS') !== -1) temBairros++
    }
    out.por_enterprise = porEnterprise
    out.chars_totais = totalChars
    out.docs_de_bairros = temBairros
  } catch (err) {
    out.erro = String(err).substring(0, 200)
  }
  return e.json(200, out)
})
