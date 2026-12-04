// LOCALIZAÇÃO DE BAIRROS — consulta sob demanda, com cache.
//
// GET /backend/v1/bia/geo?bairro=Centro&cidade=Florianopolis
//   -> devolve a linha pronta para a Bia falar. Consulta o mapa só se necessário.
//
// GET /backend/v1/bia/geo?de=Jurerê&para=Centro
//   -> devolve a distância entre dois bairros.
//
// GET /backend/v1/bia/geo?semente=1
//   -> preenche o cache com os bairros da BRF de uma vez.
//
// FONTE: OpenStreetMap / Nominatim — aberto, sem chave, sem custo.
//
// POR QUE ISSO E NÃO UM PROMPT GIGANTE: o prompt de conhecimento tem corte de
// 14.000 chars e a base já tem 234.000. Qualquer dossiê novo seria descartado.
// Aqui a informação entra SÓ quando o cliente pergunta do bairro.
//
// TODAS as funções ficam DENTRO do callback: a JSVM do PocketBase roda por
// callback e função declarada fora não existe em runtime. E `app` é `$app`.

routerAdd('GET', '/backend/v1/bia/geo', (e) => {
  var out = { ok: true, usado_cache: false, texto: '', erro: '' }
  var app = $app
  var CENTRO = { lat: -27.5969, lon: -48.5495 }
  var DIAS_VALIDADE = 30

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

  function chaveDe(bairro, cidade) {
    var b = normaliza(bairro)
    var c = normaliza(cidade)
    return c ? b + '@' + c : b
  }

  function consultaMapa(consulta) {
    try {
      var url =
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=' +
        encodeURIComponent(consulta)
      var res = $http.send({
        url: url,
        method: 'GET',
        headers: {
          'User-Agent': 'BRF-Imoveis-Bia/1.0 (brfimoveis@gmail.com)',
          Accept: 'application/json',
        },
        timeout: 20,
      })
      if (!res || res.statusCode !== 200) return null
      var corpo = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
      if (!corpo) return null
      var lista = JSON.parse(corpo)
      if (!lista || lista.length === 0) return null
      var item = lista[0]
      var addr = item.address || {}
      return {
        lat: parseFloat(item.lat),
        lon: parseFloat(item.lon),
        nome: item.name || addr.suburb || addr.neighbourhood || String(consulta).split(',')[0],
        municipio: addr.city || addr.town || addr.municipality || addr.village || '',
        estado: addr.state || '',
        tipo: item.addresstype || item.type || '',
        nomeCompleto: item.display_name || '',
      }
    } catch (_) {
      return null
    }
  }

  function praiaMaisProxima(lat, lon) {
    try {
      var url =
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
        encodeURIComponent('praia') +
        '&viewbox=' +
        (lon - 0.08) +
        ',' +
        (lat + 0.08) +
        ',' +
        (lon + 0.08) +
        ',' +
        (lat - 0.08) +
        '&bounded=1'
      var res = $http.send({
        url: url,
        method: 'GET',
        headers: {
          'User-Agent': 'BRF-Imoveis-Bia/1.0 (brfimoveis@gmail.com)',
          Accept: 'application/json',
        },
        timeout: 20,
      })
      if (!res || res.statusCode !== 200) return null
      var corpo = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
      if (!corpo) return null
      var lista = JSON.parse(corpo)
      if (!lista || lista.length === 0) return null
      var it = lista[0]
      return {
        km: distanciaKm(lat, lon, parseFloat(it.lat), parseFloat(it.lon)),
        nome: it.display_name ? String(it.display_name).split(',')[0] : 'praia',
      }
    } catch (_) {
      return null
    }
  }

  function obter(bairro, cidade, comPraia) {
    var chave = chaveDe(bairro, cidade)
    var agoraMs = Date.now()
    var limiteMs = DIAS_VALIDADE * 24 * 3600 * 1000

    // 1. cache válido?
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
            tipo_lugar: achado.getString('tipo_lugar'),
            distancia_centro_fpolis_km: achado.getFloat('distancia_centro_fpolis_km'),
            distancia_praia_km: achado.getFloat('distancia_praia_km'),
            praia_referencia: achado.getString('praia_referencia'),
            do_cache: true,
          }
        }
      }
    } catch (_) {}

    // 2. consulta o mapa
    var consulta = String(bairro)
    if (cidade) consulta += ', ' + cidade
    var low = consulta.toLowerCase()
    if (low.indexOf('sc') === -1 && low.indexOf('santa catarina') === -1) {
      consulta += ', SC, Brasil'
    }

    var m = consultaMapa(consulta)
    if (!m) return null

    var dCentro = distanciaKm(m.lat, m.lon, CENTRO.lat, CENTRO.lon)
    var praia = comPraia ? praiaMaisProxima(m.lat, m.lon) : null

    var novo = {
      chave: chave,
      nome: m.nome,
      municipio: m.municipio || cidade || '',
      estado: m.estado || 'Santa Catarina',
      lat: m.lat,
      lon: m.lon,
      tipo_lugar: m.tipo,
      distancia_centro_fpolis_km: Math.round(dCentro * 10) / 10,
      distancia_praia_km: praia ? Math.round(praia.km * 10) / 10 : null,
      praia_referencia: praia ? praia.nome : '',
      nome_completo: m.nomeCompleto,
      do_cache: false,
    }

    // 3. grava no cache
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
      rec.set('tipo_lugar', novo.tipo_lugar)
      rec.set('nome_completo', novo.nome_completo)
      rec.set('distancia_centro_fpolis_km', novo.distancia_centro_fpolis_km)
      if (novo.distancia_praia_km !== null) {
        rec.set('distancia_praia_km', novo.distancia_praia_km)
        rec.set('praia_referencia', novo.praia_referencia)
      }
      rec.set('verificado_em', new Date().toISOString().replace('T', ' ').substring(0, 19) + 'Z')
      rec.set('fonte', 'OpenStreetMap/Nominatim')
      app.saveNoValidate(rec)
    } catch (_) {}

    return novo
  }

  function montarFrase(r) {
    var p = []
    p.push(r.nome + ' — ' + (r.municipio || 'Grande Florianópolis') + '/' + (r.estado || 'SC'))
    if (r.distancia_centro_fpolis_km) {
      p.push(
        'a cerca de ' + Math.round(r.distancia_centro_fpolis_km) + ' km do Centro de Florianópolis',
      )
    }
    if (r.distancia_praia_km !== null && r.distancia_praia_km !== undefined) {
      p.push(
        'e aproximadamente ' +
          Math.round(r.distancia_praia_km * 10) / 10 +
          ' km de ' +
          (r.praia_referencia || 'uma praia'),
      )
    }
    return p.join(', ') + '.'
  }

  try {
    var q = {}
    try {
      q = e.request.url.query()
    } catch (_) {
      q = {}
    }

    // ---------------- semente ----------------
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
        ['Bombas', 'Bombinhas'],
      ]
      var okCount = 0
      var falhou = []
      for (var i = 0; i < lista.length; i++) {
        var par = lista[i]
        var r = obter(par[0], par[1], true)
        if (r) {
          okCount++
        } else {
          falhou.push(par[0] + '/' + par[1])
        }
      }
      out.semente = { total: lista.length, ok: okCount, falhou: falhou }
      out.texto = 'Semente concluída: ' + okCount + ' de ' + lista.length + ' bairros em cache.'
      return e.json(200, out)
    }

    var de = String(q.get('de') || '').trim()
    var para = String(q.get('para') || '').trim()

    // ---------------- distância entre dois ----------------
    if (de && para) {
      var p1 = obter(de, '', false)
      var p2 = obter(para, '', false)
      if (!p1 || !p2) {
        out.erro = 'nao consegui localizar ' + (!p1 ? de : para)
        return e.json(200, out)
      }
      var km = distanciaKm(p1.lat, p1.lon, p2.lat, p2.lon)
      out.distancia_km = Math.round(km * 10) / 10
      out.texto =
        'De ' +
        p1.nome +
        ' até ' +
        p2.nome +
        ': cerca de ' +
        out.distancia_km +
        ' km em linha reta.'
      return e.json(200, out)
    }

    // ---------------- um bairro ----------------
    var bairro = String(q.get('bairro') || '').trim()
    var cidade = String(q.get('cidade') || '').trim()
    if (!bairro) {
      out.erro = 'informe bairro (ou de + para), ou semente=1'
      return e.json(200, out)
    }

    var reg = obter(bairro, cidade, true)
    if (!reg) {
      out.erro = 'bairro nao localizado no mapa'
      out.bairro_pedido = bairro
      return e.json(200, out)
    }
    out.bairro = reg
    out.usado_cache = !!reg.do_cache
    out.texto = montarFrase(reg)
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})
