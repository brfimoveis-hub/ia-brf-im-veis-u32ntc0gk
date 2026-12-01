// SONDA 3 — esquema via collection fields (sem toJSON)
// GET /backend/v1/bia-probe3
routerAdd('GET', '/backend/v1/bia-probe3', (e) => {
  var out = { colecoes: {} }

  var alvos = [
    'properties',
    'launches',
    'financing_memos',
    'ai_knowledge_files',
    'cadences',
    'customers',
  ]

  for (var a = 0; a < alvos.length; a++) {
    var nome = alvos[a]
    var info = { nome: nome, campos: [], total: 0, amostra: {} }
    try {
      var col = $app.findCollectionByNameOrId(nome)
      var fs = col.fields
      for (var i = 0; i < fs.length; i++) {
        info.campos.push(fs[i].name + ':' + fs[i].type)
      }
    } catch (ex) {
      info.erro_campos = String(ex).substring(0, 100)
    }

    try {
      var recs = $app.findRecordsByFilter(nome, '', '-created', 3, 0)
      info.total = recs.length
      if (recs.length > 0) {
        var r = recs[0]
        for (var c = 0; c < info.campos.length; c++) {
          var campo = info.campos[c].split(':')[0]
          if (campo === 'id' || campo === 'collectionId' || campo === 'collectionName') continue
          try {
            var v = r.getString(campo)
            if (v && v !== '' && v !== '0' && v !== 'false')
              info.amostra[campo] = String(v).substring(0, 250)
          } catch (_) {}
        }
      }
    } catch (ex2) {
      info.erro_recs = String(ex2).substring(0, 100)
    }

    out.colecoes[nome] = info
  }

  return e.json(200, out)
})
