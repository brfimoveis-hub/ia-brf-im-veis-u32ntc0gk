// ===========================================================================
// CORRIGIR A FICHA DO LANÇAMENTO (campos de texto)
//
// GET /backend/v1/bia/ficha/corrigir?k=brf-analista-2026&slug=vistage-residence
//     &website_url=...&headline=...&status=publicado&confirmar=SIM
//
// POR QUE EXISTE (05/12/2026): a ficha do Vistage apontava para
// https://www.brfimoveis.com.br/vistage, que responde 404. A Bia manda esse
// link para o cliente quando o assunto é Vistage — um link quebrado.
// O link que existe de verdade no site é a página do imóvel /344/.
//
// Só altera os campos informados. Idempotente.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/ficha/corrigir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var slug = String(q.get('slug') || '').trim()
    if (!slug) return e.json(400, { ok: false, erro: 'informe &slug=' })

    var ls = $app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!ls || !ls.length) return e.json(200, { ok: false, erro: 'ficha nao encontrada' })
    var L = ls[0]

    var campos = ['website_url', 'headline', 'status', 'location', 'property_code']
    var antes = {}
    var depois = {}
    for (var i = 0; i < campos.length; i++) {
      var f = campos[i]
      var v = q.get(f)
      if (v === null || v === undefined || String(v) === '') continue
      try {
        antes[f] = String(L.getString(f) || '')
      } catch (_) {}
      L.set(f, String(v))
      try {
        depois[f] = String(L.getString(f) || '')
      } catch (_) {}
    }

    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        nada_alterado: true,
        antes: antes,
        ficaria: depois,
      })
    }

    $app.saveNoValidate(L)
    var conf = $app.findRecordById('launches', L.id)
    var verificado = {}
    for (var j = 0; j < campos.length; j++) {
      if (depois[campos[j]] === undefined) continue
      try {
        verificado[campos[j]] = String(conf.getString(campos[j]) || '')
      } catch (_) {}
    }

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'ficha_corrigida')
      lg.set('message', 'Ficha de lancamento corrigida')
      lg.set('details', JSON.stringify({ slug: slug, antes: antes, depois: verificado }))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, { ok: true, slug: slug, antes: antes, depois: verificado })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
