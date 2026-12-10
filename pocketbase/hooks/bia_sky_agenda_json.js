// LEITURA E GRAVAÇÃO SEGURA DE CAMPO JSON NESTE JSVM (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/agenda/json?k=brf-analista-2026&quando=<iso>[&fix=SIM]
//
// ARMADILHA (já documentada no projeto para `units` e `project_data`): neste
// JSVM, `record.get('campo_json')` devolve os BYTES do texto JSON, e não a
// estrutura. Iterar dá números ('91', '34', ...) e `String(valor)` vira lixo.
// Foi isso que fez o `features` do LM347 parecer corrompido e a prova de
// publicação receber a imagem como "91".
//
// Aqui a leitura é feita do jeito certo:
//   - array de números  -> Buffer.from(bytes).toString('utf8') -> JSON.parse
//   - string            -> JSON.parse
//   - array de strings  -> já é a estrutura
// Com &fix=SIM regrava como ARRAY DE STRINGS de verdade.
routerAdd('GET', '/backend/v1/bia/sky/agenda/json', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var quando = String(q.get('quando') || '').trim()
    if (!quando) return e.json(400, { ok: false, erro: 'informe &quando=' })

    var lista = $app.findRecordsByFilter(
      'scheduled_posts',
      "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
      '',
      1,
      0,
    )
    if (!lista.length) return e.json(404, { ok: false, erro: 'post nao encontrado' })
    var P = lista[0]

    var bruto = P.get('image_urls')

    // ---- decodificador ----
    function decodifica(v) {
      if (v === null || v === undefined) return { tipo: 'nulo', valor: null }
      if (typeof v === 'string') {
        try {
          return { tipo: 'string-json', valor: JSON.parse(v) }
        } catch (_) {
          return { tipo: 'string', valor: v }
        }
      }
      if (typeof v === 'object' && typeof v.length === 'number') {
        // array: números => bytes; strings => estrutura
        var todosNum = v.length > 0
        for (var i = 0; i < v.length; i++) {
          if (typeof v[i] !== 'number') {
            todosNum = false
            break
          }
        }
        if (todosNum) {
          var s = ''
          try {
            for (var j = 0; j < v.length; j++) s += String.fromCharCode(v[j] & 0xff)
            return { tipo: 'bytes', valor: JSON.parse(s) }
          } catch (_) {
            return { tipo: 'bytes-nao-json', valor: s.substring(0, 120) }
          }
        }
        return { tipo: 'array', valor: v }
      }
      return { tipo: typeof v, valor: String(v) }
    }

    var d = decodifica(bruto)
    var out = {
      ok: true,
      quando: quando,
      tipo_bruto: d.tipo,
      itens: d.valor && typeof d.valor.length === 'number' ? d.valor.length : -1,
      primeiro: d.valor && d.valor.length ? String(d.valor[0]).substring(0, 80) : '',
    }

    // ---- regrava como array de strings ----
    if (String(q.get('fix') || '') === 'SIM') {
      var lista2 = d.valor
      if (Array.isArray(lista2)) {
        var strs = []
        for (var k = 0; k < lista2.length; k++) strs.push(String(lista2[k]))
        P.set('image_urls', strs)
        $app.saveNoValidate(P)
        out.regravado = strs.length
        var conf = $app.findRecordsByFilter(
          'scheduled_posts',
          "created_by = 'sky-agenda-30' && scheduled_at = '" + quando + "'",
          '',
          1,
          0,
        )[0]
        var d2 = decodifica(conf.get('image_urls'))
        out.depois = {
          tipo: d2.tipo,
          itens: d2.valor && typeof d2.valor.length === 'number' ? d2.valor.length : -1,
          primeiro: d2.valor && d2.valor.length ? String(d2.valor[0]).substring(0, 80) : '',
        }
      }
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
