// SONDA — a chave Google que já existe serve para Geocoding e Places?
//
// GET /backend/v1/bia/geo/probe
//
// Testa a MESMA chave usada pelo TTS em três serviços do Google Maps e mostra
// o erro exato de cada um. Assim sabemos se falta só habilitar a API no projeto
// ou se é preciso criar chave nova.
//
// Não grava nada, não envia nada a cliente. Só consulta.
routerAdd('GET', '/backend/v1/bia/geo/probe', (e) => {
  var out = { ok: true, resultados: [] }
  var app = $app

  function testar(nome, url, chave) {
    var r = { servico: nome }
    try {
      var full = url + (url.indexOf('?') === -1 ? '?' : '&') + 'key=' + chave
      var res = $http.send({
        url: full,
        method: 'GET',
        headers: { Accept: 'application/json' },
        timeout: 20,
      })
      r.http = res ? res.statusCode : 0
      var corpo = ''
      try {
        corpo = typeof res.raw === 'string' ? res.raw : String(res.raw || '')
      } catch (_) {
        corpo = ''
      }
      r.resposta = corpo.substring(0, 400)
      try {
        var j = JSON.parse(corpo)
        r.status_google = j.status || ''
        r.erro_google = (j.error_message || (j.error && j.error.message) || '').substring(0, 200)
        r.funcionou = j.status === 'OK' || (j && j.results && j.results.length > 0) || !!j.places
      } catch (_) {
        r.funcionou = false
      }
    } catch (err) {
      r.erro_local = String(err).substring(0, 200)
      r.funcionou = false
    }
    out.resultados.push(r)
  }

  try {
    var chave = $secrets.get('GOOGLE_MAPS_API_KEY') || ''
    out.chave_maps_existe = chave.length > 0

    // se não há chave dedicada, testa a do TTS
    if (!chave) {
      chave = $secrets.get('GOOGLE_TTS_API_KEY') || ''
      out.usando_chave = 'GOOGLE_TTS_API_KEY'
    } else {
      out.usando_chave = 'GOOGLE_MAPS_API_KEY'
    }

    if (!chave) {
      out.erro = 'nenhuma chave Google encontrada nos segredos'
      return e.json(200, out)
    }
    out.tamanho_chave = chave.length

    // 1. Geocoding: converter endereço em coordenada
    testar(
      'Geocoding (endereço -> coordenada)',
      'https://maps.googleapis.com/maps/api/geocode/json?address=Rua%20Felipe%20Schmidt,%2075,%20Centro,%20Florianopolis,%20SC',
      chave,
    )

    // 2. Places Text Search: achar bairro e pontos de referência
    testar(
      'Places Text Search (bairro -> informações)',
      'https://places.googleapis.com/v1/places:searchText',
      chave,
    )

    // 3. Places (legado) Nearby: o que tem em volta
    testar(
      'Places Nearby (o que tem em volta)',
      'https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=-27.5972,-48.5495&radius=1500&type=school',
      chave,
    )

    // 4. Distance Matrix: distância real de carro
    testar(
      'Distance Matrix (distância de carro)',
      'https://maps.googleapis.com/maps/api/distancematrix/json?origins=Centro,Florianopolis&destinations=Jurere,Florianopolis',
      chave,
    )
  } catch (fatal) {
    out.erro = 'fatal: ' + String(fatal).substring(0, 200)
  }

  return e.json(200, out)
})
