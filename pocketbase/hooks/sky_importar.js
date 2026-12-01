// ============================================================================
// SKY — IMPORTAÇÃO DA LISTA para sky_destinatario
//
// POST /backend/v1/sky/importar?k=...&confirmar=SIM
//   Body: { "destinatarios": [ {"nome":"Larissa","tel":"4891734378","ddd":"48"}, ... ] }
//
// Recebe os dados no corpo (não lê arquivo do pod, que é instável).
// Idempotente: telefone já existente não duplica.
// NÃO envia nada — só popula a fila como 'queued'.
// ============================================================================

routerAdd('POST', '/backend/v1/sky/importar', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { erro: 'Passe &confirmar=SIM' })
  }

  var out = { ok: true, inseridos: 0, duplicados: 0, invalidos: 0, erros: [] }

  var colDest = null
  try {
    colDest = $app.findCollectionByNameOrId('sky_destinatario')
  } catch (exC) {
    return e.json(500, { erro: 'sky_destinatario nao existe: ' + String(exC).substring(0, 120) })
  }

  // lê o corpo
  var corpo = {}
  try {
    corpo = e.requestInfo().body || {}
  } catch (_) {
    try {
      corpo = JSON.parse(String(e.request.body || '{}'))
    } catch (_) {}
  }

  var lista = corpo.destinatarios || []
  if (!lista.length) {
    out.ok = false
    out.erro = 'body.destinatarios vazio'
    return e.json(200, out)
  }
  out.recebidos = lista.length

  for (var i = 0; i < lista.length; i++) {
    var it = lista[i] || {}
    var tel = String(it.tel || '').replace(/[^0-9]/g, '')
    if (tel.length === 13 && tel.substring(0, 2) === '55') tel = tel.substring(2)
    if (tel.length === 12 && tel.substring(0, 2) === '55') tel = tel.substring(2)

    // valida celular
    var celOk = (tel.length === 11 || tel.length === 10) && tel.charAt(2) === '9'
    if (!celOk) {
      out.invalidos++
      continue
    }

    // já existe?
    var existe = false
    try {
      var ex = $app.findRecordsByFilter('sky_destinatario', "phone = '" + tel + "'", '', 1, 0)
      existe = ex.length > 0
    } catch (_) {}
    if (existe) {
      out.duplicados++
      continue
    }

    try {
      var rec = new Record(colDest)
      rec.set('campanha', 'SKY - Agronomica')
      rec.set('nome_saudacao', String(it.nome || '').substring(0, 60))
      rec.set('nome_completo', String(it.nome || '').substring(0, 150))
      rec.set('phone', tel)
      rec.set('ddd', String(it.ddd || tel.substring(0, 2)))
      rec.set('status', 'queued')
      $app.saveNoValidate(rec)
      out.inseridos++
    } catch (exS) {
      if (out.erros.length < 8) out.erros.push(tel + ': ' + String(exS).substring(0, 90))
    }
  }

  // atualiza o total da campanha
  try {
    var cs = $app.findRecordsByFilter('sky_campanha', '', '-created', 1, 0)
    if (cs.length) {
      var tot = $app.findRecordsByFilter('sky_destinatario', '', '', 20000, 0).length
      cs[0].set('total', tot)
      $app.saveNoValidate(cs[0])
      out.total_na_fila = tot
    }
  } catch (_) {}

  return e.json(200, out)
})
