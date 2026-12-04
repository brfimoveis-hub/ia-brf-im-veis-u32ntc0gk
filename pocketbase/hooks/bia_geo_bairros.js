// LOCALIZAÇÃO COM GOOGLE MAPS — consulta sob demanda, com cache.
//
// GET /backend/v1/bia/geo?bairro=Centro&cidade=Florianopolis
//   -> onde fica, distância do centro, pontos de referência
//
// GET /backend/v1/bia/geo?endereco=Rua+Felipe+Schmidt,+75,+Centro,+Florianopolis
//   -> geocodifica endereço completo (rua + número + CEP), o caso mais exato
//
// GET /backend/v1/bia/geo?de=Jurerê&para=Centro
//   -> distância DE CARRO (não linha reta) e tempo estimado
//
// GET /backend/v1/bia/geo?perto=Centro,Florianopolis&tipo=escola
//   -> o que tem em volta (escola, hospital, supermercado, praia)
//
// GET /backend/v1/bia/geo?semente=1
//   -> preenche o cache dos bairros da BRF
//
// FONTE: Google Maps Platform (Geocoding, Places, Distance Matrix).
// Chave: GOOGLE_MAPS_API_KEY (separada da chave de voz — não mexer em TTS).
// Custo: as três APIs têm 10.000 consultas grátis por mês. O cache de 30 dias
// faz o uso real ficar muito abaixo disso.
//
// TODAS as funções ficam DENTRO do callback: a JSVM do PocketBase roda por
// callback. `app` é `$app`.

routerAdd('GET', '/backend/v1/bia/geo', (e) => {
  var out = { ok: true, usado_cache: false, texto: '', erro: '' }
  var app = $app
  var DIAS_VALIDADE = 30
  var CHAVE = $secrets.get('GOOGLE_MAPS_API_KEY') || ''
  var CENTRO_FPOLIS = 'Centro, Florianópolis - SC'

  function distanciaKm(lat1, lon1, lat2, lon2) {
    var R = 6371
    var rad = (x) => (x * Math.PI) / 180
    var dLat = rad(lat2 - lat1)
    var dLon = rad(lon2 - lon1)
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return 2 * R * Math.asin(Math.sqrt(a))
  }

  function normaliza(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }

  function chaveDe(prefixo, valor) {
    return prefixo + '-' + normaliza(valor)
  }

  function httpJson(url) {
    try {
      var res = $http.send({
        url: url,
        method: 'GET',
        headers: { Accept: 'application/json' },
        timeout: 20,
      })
      if (!res || res.statusCode !== 200) return null
      var corpo = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
      if (!corpo) return null
      return JSON.parse(corpo)
    } catch (_) {
      return null
    }
  }

  // Geocoding: texto livre (bairro, endereço, CEP) -> coordenada + município
  function geocodificar(endereco) {
    if (!CHAVE) return null
    var url =
      'https://maps.googleapis.com/maps/api/geocode/json?language=pt-BR&region=br&address=' +
      encodeURIComponent(endereco) +
      '&key=' +
      CHAVE
    var j = httpJson(url)
    if (!j || j.status !== 'OK' || !j.results || j.results.length === 0) return null
    var r = j.results[0]
    var comp = r.address_components || []

    var bairro = ''
    var cidade = ''
    var estado = ''
    var cep = ''
    for (var i = 0; i < comp.length; i++) {
      var t = comp[i].types || []
      for (var k = 0; k < t.length; k++) {
        if (t[k] === 'sublocality_level_1' || t[k] === 'neighborhood') bairro = comp[i].long_name
        if (t[k] === 'administrative_area_level_2') cidade = comp[i].long_name
        if (t[k] === 'administrative_area_level_1') estado = comp[i].short_name
        if (t[k] === 'postal_code') cep = comp[i].long_name
      }
    }
    return {
      lat: r.geometry.location.lat,
      lon: r.geometry.location.lng,
      formatado: r.formatted_address,
      bairro: bairro,
      cidade: cidade,
      estado: estado,
      cep: cep,
      precisao: r.geometry.location_type,
    }
  }

  // Places: o que existe perto de uma coordenada (Nearby Search NEW)
  // A API legada nao funciona mais para chaves novas. A nova exige POST + FieldMask.
  function lugaresPerto(lat, lon, tipo, raio) {
    if (!CHAVE) return []
    try {
      var url = 'https://places.googleapis.com/v1/places:searchNearby'
      var corpo = {
        maxResultCount: 10,
        languageCode: 'pt-BR',
        locationRestriction: {
          circle: { center: { latitude: lat, longitude: lon }, radius: raio || 2500 },
        },
      }
      if (tipo) corpo.includedTypes = [tipo]

      var res = $http.send({
        url: url,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': CHAVE,
          'X-Goog-FieldMask': 'places.displayName,places.location,places.rating,places.types',
        },
        body: JSON.stringify(corpo),
        timeout: 20,
      })
      if (!res || res.statusCode !== 200) return []
      var txt = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
      if (!txt) return []
      var j = JSON.parse(txt)
      var arr = j.places || []
      var saida = []
      for (var i = 0; i < arr.length; i++) {
        var p = arr[i]
        var loc = p.location || {}
        saida.push({
          nome: (p.displayName && p.displayName.text) || '',
          tipos: p.types || [],
          avaliacao: p.rating || null,
          distancia_km: Math.round(distanciaKm(lat, lon, loc.latitude, loc.longitude) * 10) / 10,
        })
      }
      saida.sort((a, b) => a.distancia_km - b.distancia_km)
      return saida
    } catch (_) {
      return []
    }
  }

  // Distance Matrix: distância real de carro
  function distanciaCarro(origem, destino) {
    if (!CHAVE) return null
    var url =
      'https://maps.googleapis.com/maps/api/distancematrix/json?language=pt-BR&mode=driving' +
      '&origins=' +
      encodeURIComponent(origem) +
      '&destinations=' +
      encodeURIComponent(destino) +
      '&key=' +
      CHAVE
    var j = httpJson(url)
    if (!j || j.status !== 'OK') return null
    if (!j.rows || !j.rows[0] || !j.rows[0].elements || !j.rows[0].elements[0]) return null
    var el = j.rows[0].elements[0]
    if (el.status !== 'OK') return null
    return {
      km: Math.round((el.distance.value / 1000) * 10) / 10,
      minutos: Math.round(el.duration.value / 60),
      km_texto: el.distance.text,
      tempo_texto: el.duration.text,
    }
  }

  // -------------------------------------------------------------------------
  // Resolve um lugar (bairro ou endereço) usando cache de 30 dias
  // -------------------------------------------------------------------------
  function resolver(entrada, cidade) {
    var texto = String(entrada || '').trim()
    if (cidade) texto += ', ' + String(cidade).trim()
    var low = texto.toLowerCase()
    if (low.indexOf('sc') === -1 && low.indexOf('santa catarina') === -1) {
      // CEP puro não precisa de estado
      var soDigitos = texto.replace(/\D/g, '')
      if (!(soDigitos.length === 8 && texto.replace(/[\d\-]/g, '').trim() === '')) {
        texto += ', SC, Brasil'
      }
    }

    var chave = chaveDe('lugar', texto)
    var agoraMs = Date.now()
    var limiteMs = DIAS_VALIDADE * 24 * 3600 * 1000

    try {
      var achado = app.findFirstRecordByFilter('geo_bairros', 'chave = {:c}', { c: chave })
      if (achado) {
        var verif = achado.getString('verificado_em') || ''
        var ms = new Date(String(verif).replace(' ', 'T')).getTime()
        if (!isNaN(ms) && agoraMs - ms < limiteMs) {
          return {
            chave: chave,
            nome: achado.getString('nome'),
            municipio: achado.getString('municipio'),
            estado: achado.getString('estado'),
            lat: achado.getFloat('lat'),
            lon: achado.getFloat('lon'),
            formatado: achado.getString('nome_completo'),
            cep: achado.getString('tipo_lugar'),
            precisao: 'cache',
            distancia_centro_fpolis_km: achado.getFloat('distancia_centro_fpolis_km'),
            do_cache: true,
          }
        }
      }
    } catch (_) {}

    var g = geocodificar(texto)
    if (!g) return null

    // distância do centro de Florianópolis (linha reta, referência só de conversa)
    var cCentro = geocodificar(CENTRO_FPOLIS)
    var dCentro = null
    if (cCentro) {
      dCentro = Math.round(distanciaKm(g.lat, g.lon, cCentro.lat, cCentro.lon) * 10) / 10
    }

    var novo = {
      chave: chave,
      nome: String(entrada).trim(),
      municipio: g.cidade || '',
      estado: g.estado || 'SC',
      lat: g.lat,
      lon: g.lon,
      formatado: g.formatado,
      cep: g.cep || '',
      precisao: g.precisao || '',
      distancia_centro_fpolis_km: dCentro,
      do_cache: false,
    }

    // grava no cache (reaproveita a coleção já criada)
    try {
      var col = app.findCollectionByNameOrId('geo_bairros')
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
      rec.set('nome', novo.nome)
      rec.set('municipio', novo.municipio)
      rec.set('estado', novo.estado)
      rec.set('lat', novo.lat)
      rec.set('lon', novo.lon)
      rec.set('nome_completo', novo.formatado)
      rec.set('tipo_lugar', novo.cep)
      if (dCentro !== null) rec.set('distancia_centro_fpolis_km', dCentro)
      rec.set('verificado_em', new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z')
      rec.set('fonte', 'Google Maps Platform')
      app.saveNoValidate(rec)
    } catch (_) {}

    return novo
  }

  function montarFrase(r) {
    if (!r) return ''
    var p = []
    if (r.municipio) {
      p.push(r.nome + ' — ' + r.municipio + '/' + (r.estado || 'SC'))
    } else {
      p.push(r.nome)
    }
    if (r.formatado && r.formatado.indexOf(r.nome) === -1) {
      p.push('no mapa: ' + r.formatado)
    }
    if (r.distancia_centro_fpolis_km) {
      p.push(
        'a cerca de ' + Math.round(r.distancia_centro_fpolis_km) + ' km do Centro de Florianópolis',
      )
    }
    return p.join(', ') + '.'
  }

  try {
    if (!CHAVE) {
      return e.json(200, { ok: false, erro: 'GOOGLE_MAPS_API_KEY nao configurada' })
    }

    var q = {}
    try {
      q = e.request.url.query()
    } catch (_) {
      q = {}
    }

    // ---------------- semente dos bairros da BRF ----------------
    if (String(q.get('semente') || '') === '1') {
      var lista = [
        ['Centro', 'Florianopolis'],
        ['Coqueiros', 'Florianopolis'],
        ['Estreito', 'Florianopolis'],
        ['Balneário', 'Florianopolis'],
        ['Agronômica', 'Florianopolis'],
        ['Jurerê', 'Florianopolis'],
        ['Jurerê Internacional', 'Florianopolis'],
        ['Capoeiras', 'Florianopolis'],
        ['Trindade', 'Florianopolis'],
        ['Canasvieiras', 'Florianopolis'],
        ['Ingleses', 'Florianopolis'],
        ['Rio Vermelho', 'Florianopolis'],
        ['Serraria', 'Florianopolis'],
        ['Saco dos Limões', 'Florianopolis'],
        ['Areias', 'Sao Jose'],
        ['Barreiros', 'Sao Jose'],
        ['Kobrasol', 'Sao Jose'],
        ['Floresta', 'Sao Jose'],
        ['Roçado', 'Sao Jose'],
        ['Pedra Branca', 'Palhoca'],
        ['Passa Vinte', 'Palhoca'],
        ['Enseada de Brito', 'Palhoca'],
        ['Rio Caveiras', 'Biguacu'],
        ['Guaporanga', 'Biguacu'],
        ['Antônio Carlos', 'SC'],
        ['Santo Amaro da Imperatriz', 'SC'],
        ['Balneário Camboriú', 'SC'],
        ['Itapema', 'SC'],
        ['Bombinhas', 'SC'],
      ]
      var okCount = 0
      var falhou = []
      for (var i = 0; i < lista.length; i++) {
        var r = resolver(lista[i][0], lista[i][1])
        if (r) okCount++
        else falhou.push(lista[i][0] + '/' + lista[i][1])
      }
      out.semente = { total: lista.length, ok: okCount, falhou: falhou }
      out.texto = 'Semente: ' + okCount + ' de ' + lista.length + ' bairros gravados.'
      return e.json(200, out)
    }

    // ---------------- pontos de referência ----------------
    var perto = String(q.get('perto') || '').trim()
    if (perto) {
      var tipo = String(q.get('tipo') || '').trim()
      var raio = parseInt(String(q.get('raio') || '2500'), 10)
      var regPerto = resolver(perto, String(q.get('cidade') || ''))
      if (!regPerto) {
        out.erro = 'nao consegui localizar ' + perto
        return e.json(200, out)
      }
      var locais = lugaresPerto(regPerto.lat, regPerto.lon, tipo, raio)
      out.local = regPerto
      out.perto = locais
      out.texto =
        locais.length === 0
          ? 'Nao encontrei ' + (tipo || 'pontos de referencia') + ' perto de ' + regPerto.nome
          : 'Perto de ' +
            regPerto.nome +
            ': ' +
            locais
              .slice(0, 5)
              .map((x) => x.nome + ' (' + x.distancia_km + ' km)')
              .join(', ')
      return e.json(200, out)
    }

    var de = String(q.get('de') || '').trim()
    var para = String(q.get('para') || '').trim()

    // ---------------- distância de carro ----------------
    if (de && para) {
      var d = distanciaCarro(de, para)
      if (!d) {
        out.erro = 'nao consegui calcular a distancia'
        return e.json(200, out)
      }
      out.distancia = d
      out.texto =
        'De ' +
        de +
        ' ate ' +
        para +
        ': ' +
        d.km_texto +
        ' de carro, ' +
        'cerca de ' +
        d.minutos +
        ' minutos (fora do horario de pico).'
      return e.json(200, out)
    }

    // ---------------- endereço completo tem prioridade ----------------
    var endereco = String(q.get('endereco') || '').trim()
    var bairro = String(q.get('bairro') || '').trim()
    var cidade = String(q.get('cidade') || '').trim()
    var entrada = endereco || bairro

    if (!entrada) {
      out.erro = 'informe bairro, endereco, de+para, perto ou semente=1'
      return e.json(200, out)
    }

    var reg = resolver(entrada, cidade)
    if (!reg) {
      out.erro = 'local nao encontrado no Google'
      out.consultado = entrada
      return e.json(200, out)
    }
    out.local = reg
    out.usado_cache = !!reg.do_cache
    out.texto = montarFrase(reg)
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})
