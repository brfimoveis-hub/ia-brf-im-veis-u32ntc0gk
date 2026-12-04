// PROVA — o dossiê do bairro chega ao contexto da Bia?
//
// GET /backend/v1/bia/bairros/prova?k=brf-analista-2026&msg=quero%20algo%20no%20coqueiros
//
// Simula a detecção que o motor faz (ai_auto_reply.js ~l.1825): pega a mensagem,
// procura o nome do bairro e devolve exatamente o texto que entraria no
// propertyContext. Serve para provar sem mandar mensagem a cliente.
routerAdd('GET', '/backend/v1/bia/bairros/prova', (e) => {
  var app = $app
  var out = { ok: true, msg: '', bairros_detectados: [], chars_injetados: 0, texto: '' }

  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var msg = String(q.get('msg') || '').toLowerCase()
    out.msg = msg
    if (!msg) {
      return e.json(400, { ok: false, erro: 'informe msg=' })
    }

    var citados = []
    try {
      var todos = app.findRecordsByFilter('geo_bairros', "dossie != ''", '', 300, 0)
      for (var i = 0; i < todos.length; i++) {
        var nome = String(todos[i].getString('nome') || '').trim()
        if (!nome || nome.length < 4) continue
        if (msg.indexOf(nome.toLowerCase()) !== -1) citados.push(todos[i])
      }
    } catch (_) {}

    if (citados.length > 1) {
      citados.sort(function (a, b) {
        var munA = String(a.getString('municipio') || '').toLowerCase()
        var munB = String(b.getString('municipio') || '').toLowerCase()
        var nomeA = String(a.getString('nome') || '').toLowerCase()
        var nomeB = String(b.getString('nome') || '').toLowerCase()
        var pA =
          (munA && msg.indexOf(munA) !== -1 ? 10 : 0) +
          (munA && msg.indexOf(munA.split(' ')[0]) !== -1 ? 2 : 0) +
          (msg.indexOf(nomeA) !== -1 ? 3 : 0)
        var pB =
          (munB && msg.indexOf(munB) !== -1 ? 10 : 0) +
          (munB && msg.indexOf(munB.split(' ')[0]) !== -1 ? 2 : 0) +
          (msg.indexOf(nomeB) !== -1 ? 3 : 0)
        if (pB !== pA) return pB - pA
        return nomeB.length - nomeA.length
      })
    }
    if (citados.length > 2) citados = citados.slice(0, 2)

    var texto = ''
    if (citados.length > 0) {
      texto =
        '\n[O QUE EXISTE NO BAIRRO — DADOS REAIS DO GOOGLE MAPS]\n' +
        '(instrução de uso vai aqui)\n'
      for (var j = 0; j < citados.length; j++) {
        out.bairros_detectados.push(
          citados[j].getString('nome') + ' / ' + citados[j].getString('municipio'),
        )
        texto +=
          '\n' +
          citados[j].getString('nome') +
          ' (' +
          citados[j].getString('municipio') +
          '): ' +
          citados[j].getString('dossie') +
          '\n'
      }
    }

    out.chars_injetados = texto.length
    out.texto = texto.substring(0, 1200)
    out.total_bairros_com_dossie = (function () {
      try {
        return app.findRecordsByFilter('geo_bairros', "dossie != ''", '', 500, 0).length
      } catch (_) {
        return -1
      }
    })()
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 200) })
  }
})
