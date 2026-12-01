// SONDA — mauro_messages e follow_ups_scheduled (via de notificacao)
// GET /backend/v1/bia/notif
routerAdd('GET', '/backend/v1/bia/notif', (e) => {
  var out = {}

  function info(nome) {
    var o = { nome: nome, campos: [], total: 0, ultimos: [] }
    try {
      var col = $app.findCollectionByNameOrId(nome)
      for (var i = 0; i < col.fields.length; i++) o.campos.push(col.fields[i].name)
    } catch (ex) {
      o.erro = String(ex).substring(0, 100)
      return o
    }
    try {
      var rs = $app.findRecordsByFilter(nome, '', '-created', 5, 0)
      o.total = rs.length
      for (var j = 0; j < rs.length; j++) {
        var linha = {}
        for (var k = 0; k < o.campos.length; k++) {
          var cn = o.campos[k]
          if (cn === 'id' || cn === 'user_id') continue
          try {
            var v = rs[j].getString(cn)
            if (v && v !== '' && v !== '0' && v !== 'false') linha[cn] = String(v).substring(0, 180)
          } catch (_) {}
        }
        o.ultimos.push(linha)
      }
    } catch (ex2) {
      o.erro2 = String(ex2).substring(0, 100)
    }
    return o
  }

  out.mauro_messages = info('mauro_messages')
  out.follow_ups_scheduled = info('follow_ups_scheduled')
  out.regua_ok_tasks = info('regua_ok_tasks')

  // logs recentes de bia_pediu_ajuda
  try {
    var lg = $app.findRecordsByFilter('system_logs', "type = 'bia_pediu_ajuda'", '-created', 5, 0)
    out.logs_ajuda = lg.length
    if (lg.length) out.ultimo_ajuda = String(lg[0].getString('created'))
  } catch (ex3) {
    out.erro_logs = String(ex3).substring(0, 100)
  }

  return e.json(200, out)
})
