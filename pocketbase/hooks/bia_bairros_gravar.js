// RECEBE E GRAVA O DOSSIÊ DOS BAIRROS — BRF Imóveis
//
// POST /backend/v1/bia/bairros/gravar?k=brf-analista-2026
//   corpo JSON: { "bairros": [ { bairro, cidade, texto, destaques } ] }
//
// Existe porque o texto dos dossiês é longo (~420 chars por bairro) e foi
// gerado com dados reais do Google Maps. Digitar isso dentro de um hook ou de
// um segredo é frágil: um caractere trocado corrompe o documento inteiro (foi
// o que aconteceu em 04/12/2026). Aqui o texto entra por HTTP, do arquivo
// gerado, sem passar por teclado.
//
// A Bia lê o campo `dossie` no momento da resposta (ai_auto_reply.js), então
// este conteúdo NÃO sofre o corte de 14.000 caracteres do contexto RAG.
//
// Todas as funções ficam DENTRO do callback: a JSVM roda por callback.
routerAdd('POST', '/backend/v1/bia/bairros/gravar', (e) => {
  var app = $app
  var out = { ok: true, gravados: 0, falhas: [], total_no_banco: 0 }

  try {
    if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var corpo = null
    try {
      var bruto = readerToString(e.request.body)
      corpo = bruto ? JSON.parse(bruto) : null
    } catch (parseErr) {
      return e.json(400, {
        ok: false,
        erro: 'corpo invalido: ' + String(parseErr).substring(0, 120),
      })
    }
    if (!corpo || !corpo.bairros) {
      return e.json(400, { ok: false, erro: 'corpo sem lista de bairros' })
    }

    var lista = corpo.bairros
    var col = app.findCollectionByNameOrId('geo_bairros')

    function normaliza(s) {
      return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    }

    for (var i = 0; i < lista.length; i++) {
      var b = lista[i]
      var bairro = String(b.bairro || '').trim()
      var cidade = String(b.cidade || '').trim()
      var texto = String(b.texto || '').trim()
      if (!bairro || !texto) {
        out.falhas.push('item ' + i + ' sem bairro ou sem texto')
        continue
      }
      // a chave combina bairro + cidade: há "Centro" em Balneário Camboriú e em
      // Florianópolis, e "Barreiros" em São José e em Florianópolis.
      var chave = 'b-' + normaliza(bairro) + '@' + normaliza(cidade)

      try {
        var rec = null
        try {
          rec = app.findFirstRecordByFilter('geo_bairros', 'chave = {:c}', { c: chave })
        } catch (_) {
          rec = null
        }
        if (!rec) {
          rec = new Record(col)
          rec.set('chave', chave)
        }
        rec.set('nome', bairro)
        rec.set('municipio', cidade)
        rec.set('estado', 'SC')
        rec.set('dossie', texto)
        rec.set('destaques', String(b.destaques || '').substring(0, 400))
        rec.set('fonte', 'Google Maps Platform')
        rec.set('verificado_em', new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z')
        if (b.lat) rec.set('lat', b.lat)
        if (b.lon) rec.set('lon', b.lon)
        app.saveNoValidate(rec)
        out.gravados++
      } catch (err) {
        out.falhas.push(bairro + '/' + cidade + ': ' + String(err).substring(0, 120))
      }
    }

    try {
      var todos = app.findRecordsByFilter('geo_bairros', "dossie != ''", '', 500, 0)
      out.total_no_banco = todos.length
    } catch (_) {
      out.total_no_banco = out.gravados
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})
