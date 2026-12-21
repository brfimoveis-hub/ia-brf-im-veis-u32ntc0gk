// ======================================================================
// INGESTÃO DA BASE DE CONHECIMENTO DA BIA — Base_Conhecimento_Bia_BRF_Imoveis
//
// GET /backend/v1/bia/base/instalar   → grava/atualiza o documento na base
// GET /backend/v1/bia/base/diagnostico → prova o que está gravado
//
// O conteúdo vem do SEGREDO BIA_BASE_KNOWLEDGE (texto integral das seções
// 1–8 do PDF). Por que segredo e não literal no código: o documento é
// jurídico (ITBI, base legal, alertas) — não vai versionado em repositório.
// Quando o dono colar o conteúdo no painel de segredos (Skip Cloud), a
// instalação grava o texto INTEGRO, sem inventar nada.
//
// Grupo: "Geral / Institucional" → consultável SEM imóvel em foco (AG-BASE).
// ======================================================================
routerAdd('GET', '/backend/v1/bia/base/instalar', (e) => {
  var out = { ok: true, instalado: [], erro: '' }

  try {
    var texto = String($secrets.get('BIA_BASE_KNOWLEDGE') || '')
    if (!texto || texto.length < 500) {
      out.erro =
        'segredo BIA_BASE_KNOWLEDGE vazio/curto — cole o conteúdo integral das seções 1–8 do PDF no painel de segredos e rode de novo'
      return e.json(200, out)
    }

    // user_id do dono: igual ao dos documentos institucionais existentes
    var userId = ''
    try {
      var kf = $app.findRecordsByFilter('ai_knowledge_files', '', '-created', 1, 0)
      if (kf && kf.length > 0) userId = String(kf[0].get('user_id') || '')
    } catch (_) {
      userId = ''
    }
    if (!userId) {
      out.erro = 'nenhum documento de conhecimento existente para herdar user_id'
      return e.json(200, out)
    }
    out.user_id = userId

    var nome = 'BASE DE CONHECIMENTO DA BIA — BRF IMÓVEIS'
    var rec = null
    try {
      var achados = $app.findRecordsByFilter(
        'ai_knowledge_files',
        'name = {:n}',
        '-created',
        1,
        0,
        {
          n: nome,
        },
      )
      if (achados && achados.length > 0) rec = achados[0]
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
      rec.set('property_id', '')
      rec.set('is_active', true)
      var fname = 'base_conhecimento_bia_' + $security.randomString(8) + '.txt'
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
        out.erro = 'falha ao gravar arquivo físico: ' + String(fsErr).substring(0, 150)
        return e.json(200, out)
      }
    }

    rec.set('extracted_text', texto)
    rec.set(
      'summary',
      'Base de Conhecimento da Bia (8 seções): qualificação obrigatória (5 perguntas), regras dos 8 blocos de municípios com base legal, imóvel rural/loteamento não registrado/unidade de conservação, 35 perguntas e respostas, tabela de ITBI por município com status de confirmação, frases proibidas, alertas de risco jurídico e resumo operacional. Consulta RAG institucional (AG-BASE) sem imóvel em foco.',
    )
    rec.set('is_active', true)

    try {
      $app.saveNoValidate(rec)
    } catch (saveErr) {
      out.erro = 'falha ao salvar: ' + String(saveErr).substring(0, 200)
      return e.json(200, out)
    }

    // reler para provar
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

    try {
      var logsCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'bia_base_conhecimento_instalada')
      lg.set('message', 'Base de Conhecimento da Bia instalada na base institucional')
      lg.set('details', JSON.stringify({ chars: texto.length, record: rec.id }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})

// PROVA: o que está gravado (sem vazar o texto jurídico inteiro na resposta)
routerAdd('GET', '/backend/v1/bia/base/diagnostico', (e) => {
  var out = { ok: true }
  try {
    var docs = $app.findRecordsByFilter(
      'ai_knowledge_files',
      "enterprise = 'Geral / Institucional' && is_active = true",
      '-updated',
      20,
      0,
    )
    out.total_institucional = docs.length
    var lista = []
    for (var i = 0; i < docs.length; i++) {
      lista.push({
        id: docs[i].id,
        nome: docs[i].getString('name'),
        chars: (docs[i].getString('extracted_text') || '').length,
        tem_secao_2: (docs[i].getString('extracted_text') || '').indexOf('8 blocos') !== -1,
        tem_itbi: (docs[i].getString('extracted_text') || '').indexOf('ITBI') !== -1,
        tem_frases_proibidas:
          (docs[i].getString('extracted_text') || '').indexOf('frases proibidas') !== -1,
      })
    }
    out.docs = lista
  } catch (err) {
    out.erro = String(err).substring(0, 200)
  }
  return e.json(200, out)
})
