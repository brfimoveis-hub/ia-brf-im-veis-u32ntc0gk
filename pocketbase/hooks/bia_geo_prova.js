// PROVA — a Bia consulta o Google Maps na hora, quando a conversa pede?
//
// GET /backend/v1/bia/geo/prova?k=brf-analista-2026&msg=quero%20morar%20na%20serraria
//
// Executa o MESMO caminho do motor (ai_auto_reply.js): detecta o bairro citado,
// checa o cache de 30 dias e, se não houver, consulta o Google AGORA e grava.
// Devolve o texto que entraria no contexto e o tempo gasto. Não envia nada a
// cliente nenhum.
routerAdd('GET', '/backend/v1/bia/geo/prova', (e) => {
  var app = $app
  var out = {
    ok: true,
    msg: '',
    bairro: '',
    cidade: '',
    veio_do_cache: false,
    consultou_google: false,
    ms: 0,
    texto: '',
    erro: '',
  }
  var t0 = Date.now()

  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var msg = String(q.get('msg') || '').toLowerCase()
    out.msg = msg
    if (!msg) return e.json(400, { ok: false, erro: 'informe msg=' })

    var chaveG = ''
    try {
      chaveG = String($secrets.get('GOOGLE_MAPS_API_KEY') || '')
    } catch (_) {}
    if (!chaveG) return e.json(200, { ok: false, erro: 'GOOGLE_MAPS_API_KEY ausente' })

    // ---- 1) acha o bairro citado no estoque (mesma lógica do motor)
    var bairroCitado = ''
    var cidadeCitada = ''
    try {
      var props = app.findRecordsByFilter('properties', 'is_active = true', '', 200, 0)
      for (var i = 0; i < props.length; i++) {
        var nbh = String(props[i].getString('neighborhood') || '').trim()
        if (!nbh || nbh.length < 4) continue
        if (msg.indexOf(nbh.toLowerCase()) !== -1) {
          bairroCitado = nbh
          cidadeCitada = String(props[i].getString('city') || '').trim()
          if (bairroCitado.length > 6) break
        }
      }
    } catch (_) {}

    // bairro que não é do estoque: aceita parâmetro explícito
    if (!bairroCitado) {
      var forcado = String(q.get('bairro') || '').trim()
      if (forcado) {
        bairroCitado = forcado
        cidadeCitada = String(q.get('cidade') || 'Florianópolis').trim()
      }
    }
    if (!bairroCitado) {
      out.erro = 'nao achei bairro na mensagem (use &bairro= para forcar)'
      out.ms = Date.now() - t0
      return e.json(200, out)
    }
    out.bairro = bairroCitado
    out.cidade = cidadeCitada

    var chaveGeo =
      'b-' +
      bairroCitado.toLowerCase().replace(/[^a-z0-9]+/g, '-') +
      '@' +
      cidadeCitada.toLowerCase().replace(/[^a-z0-9]+/g, '-')

    // ---- 2) cache de 30 dias
    var dossie = ''
    try {
      var cacheRec = app.findFirstRecordByFilter('geo_bairros', 'chave = {:c}', { c: chaveGeo })
      if (cacheRec) {
        var vEm = String(cacheRec.getString('verificado_em') || '')
        var msV = new Date(vEm.replace(' ', 'T')).getTime()
        var dc = String(cacheRec.getString('dossie') || '')
        if (dc && !isNaN(msV) && Date.now() - msV < 30 * 24 * 3600 * 1000) {
          dossie = dc
          out.veio_do_cache = true
        }
      }
    } catch (_) {}

    // ---- 3) sem cache: consulta o Google AGORA
    if (!dossie) {
      var endereco = bairroCitado + ', ' + (cidadeCitada || 'Florianópolis') + ', SC, Brasil'
      var geoOk = null
      try {
        var rg = $http.send({
          url:
            'https://maps.googleapis.com/maps/api/geocode/json?language=pt-BR&region=br&address=' +
            encodeURIComponent(endereco) +
            '&key=' +
            chaveG,
          method: 'GET',
          headers: { Accept: 'application/json' },
          timeout: 15,
        })
        if (rg && rg.statusCode === 200 && rg.json && rg.json.status === 'OK') {
          geoOk = rg.json.results[0].geometry.location
        }
      } catch (gerr) {
        out.erro = 'geocode: ' + String(gerr).substring(0, 120)
      }

      if (geoOk) {
        out.consultou_google = true
        var partes = []
        var cats = [
          ['Praia', 'beach', 4000],
          ['Escolas', 'school', 3000],
          ['Mercados', 'supermarket', 3000],
          ['Saúde', 'hospital', 3000],
          ['Lazer', 'park', 3000],
          ['Onde comer', 'restaurant', 2500],
        ]
        for (var c = 0; c < cats.length; c++) {
          try {
            var rp = $http.send({
              url: 'https://places.googleapis.com/v1/places:searchNearby',
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': chaveG,
                'X-Goog-FieldMask': 'places.displayName,places.location',
              },
              body: JSON.stringify({
                maxResultCount: 3,
                languageCode: 'pt-BR',
                locationRestriction: {
                  circle: {
                    center: { latitude: geoOk.lat, longitude: geoOk.lng },
                    radius: cats[c][2],
                  },
                },
                includedTypes: [cats[c][1]],
              }),
              timeout: 15,
            })
            if (rp && rp.statusCode === 200 && rp.json && rp.json.places) {
              var nomes = []
              for (var j = 0; j < rp.json.places.length && nomes.length < 3; j++) {
                var nm = (rp.json.places[j].displayName || {}).text || ''
                if (nm) nomes.push(nm)
              }
              if (nomes.length) partes.push(cats[c][0] + ': ' + nomes.join(', '))
            }
          } catch (_) {}
        }

        if (partes.length) {
          dossie =
            'Em ' +
            bairroCitado +
            ' (' +
            (cidadeCitada || 'Florianópolis') +
            '): ' +
            partes.join('. ') +
            '.'

          try {
            var colGeo = app.findCollectionByNameOrId('geo_bairros')
            var rec = null
            try {
              rec = app.findFirstRecordByFilter('geo_bairros', 'chave = {:c}', { c: chaveGeo })
            } catch (_) {}
            if (!rec) {
              rec = new Record(colGeo)
              rec.set('chave', chaveGeo)
            }
            rec.set('nome', bairroCitado)
            rec.set('municipio', cidadeCitada || 'Florianópolis')
            rec.set('lat', geoOk.lat)
            rec.set('lon', geoOk.lng)
            rec.set('dossie', dossie)
            rec.set('fonte', 'Google Maps (consulta sob demanda)')
            rec.set(
              'verificado_em',
              new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z',
            )
            app.saveNoValidate(rec)
          } catch (saveErr) {
            out.erro = 'cache: ' + String(saveErr).substring(0, 120)
          }
        }
      }
    }

    out.texto = dossie
    out.ms = Date.now() - t0
    return e.json(200, out)
  } catch (fatal) {
    out.ok = false
    out.erro = 'fatal: ' + String(fatal).substring(0, 220)
    out.ms = Date.now() - t0
    return e.json(200, out)
  }
})
