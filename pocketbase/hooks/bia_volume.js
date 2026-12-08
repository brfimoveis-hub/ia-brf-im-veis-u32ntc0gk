// VOLUME POR DIA: quantas respostas a Bia realmente enviou, dia a dia
//
// GET /backend/v1/bia/volume?k=brf-analista-2026&dias=14
//
// POR QUE (08/12/2026): o Mauro disse "a Bia parou de responder". Antes de
// acusar defeito, é preciso ver o gráfico de envios reais por dia: se hoje tem
// envio normal, ela não parou — o que houve foi não haver mensagem nova.
// Lê system_logs (whatsapp_ai_send) e agrupa por dia. Só LÊ.
routerAdd('GET', '/backend/v1/bia/volume', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var dias = parseInt(String(q.get('dias') || '14'), 10)
    if (!dias || dias < 1) dias = 14
    if (dias > 60) dias = 60

    var out = { ok: true, por_dia: {}, por_tipo_dia: {}, ultimo_envio: null }

    // envios reais
    var envios = []
    try {
      envios = $app.findRecordsByFilter(
        'system_logs',
        "type = 'whatsapp_ai_send'",
        '-created',
        1000,
        0,
      )
    } catch (errE) {
      out.erro_envios = String(errE).substring(0, 200)
    }
    out.total_envios_lidos = envios.length

    for (var i = 0; i < envios.length; i++) {
      var d = String(envios[i].getString('created') || '').substring(0, 10)
      if (!d) continue
      out.por_dia[d] = (out.por_dia[d] || 0) + 1
      if (!out.ultimo_envio) {
        out.ultimo_envio = {
          quando: String(envios[i].getString('created') || ''),
          msg: String(envios[i].getString('message') || '').substring(0, 120),
          det: String(envios[i].getString('details') || '').substring(0, 120),
        }
      }
    }

    // tracos de entrada (mensagem de cliente chegou ao webhook)
    var tracos = []
    try {
      tracos = $app.findRecordsByFilter(
        'system_logs',
        "type = 'webhook_trace'",
        '-created',
        1000,
        0,
      )
    } catch (errT) {}
    out.total_tracos_lidos = tracos.length
    var porDiaTraco = {}
    for (var j = 0; j < tracos.length; j++) {
      var d2 = String(tracos[j].getString('created') || '').substring(0, 10)
      if (!d2) continue
      porDiaTraco[d2] = (porDiaTraco[d2] || 0) + 1
    }
    out.entradas_por_dia = porDiaTraco
    if (tracos.length > 0) {
      out.ultima_entrada = String(tracos[0].getString('created') || '')
    }

    out.leitura =
      'Envio mais recente: ' +
      (out.ultimo_envio ? out.ultimo_envio.quando : 'nenhum') +
      ' | Ultima mensagem de cliente recebida: ' +
      (out.ultima_entrada || 'nenhuma')

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
