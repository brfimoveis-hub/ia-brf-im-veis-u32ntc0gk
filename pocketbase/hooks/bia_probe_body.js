// SONDA — como ler o corpo de um POST nesta JSVM.
// GET/POST /backend/v1/bia/probe/body?k=brf-analista-2026
routerAdd('POST', '/backend/v1/bia/probe/body', (e) => {
  var out = { ok: true, tentativas: {} }

  try {
    out.tentativas.tipo_request = typeof e.request
    out.tentativas.tem_body = typeof e.request.body
  } catch (err) {
    out.tentativas.erro_request = String(err).substring(0, 150)
  }

  // 1) readerToString + JSON.parse
  try {
    var raw1 = readerToString(e.request.body)
    out.tentativas.readerToString_len = String(raw1 || '').length
    out.tentativas.readerToString_head = String(raw1 || '').substring(0, 80)
  } catch (err) {
    out.tentativas.erro_readerToString = String(err).substring(0, 150)
  }

  // 2) $apis.requestInfo(e).data
  try {
    var info = $apis.requestInfo(e)
    out.tentativas.info_data_tipo = typeof info.data
    out.tentativas.info_data_chaves = info.data ? Object.keys(info.data) : null
  } catch (err) {
    out.tentativas.erro_requestInfo = String(err).substring(0, 150)
  }

  return e.json(200, out)
})
