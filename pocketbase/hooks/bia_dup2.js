// SONDA — rastreia envios para o numero do Mauro hoje e o remarketing
// GET /backend/v1/bia-dup2
routerAdd('GET', '/backend/v1/bia-dup2', (e) => {
  var out = { envios_para_mauro: [], envios_remarketing: [], ebook: [], crons_ativos: [] }

  // 1) Todos os logs de envio de hoje
  try {
    var lg = $app.findRecordsByFilter('system_logs', '', '-created', 200, 0)
    for (var i = 0; i < lg.length; i++) {
      var tp = lg[i].getString('type')
      var det = String(lg[i].getString('details'))
      var msg = String(lg[i].getString('message'))
      var criado = lg[i].getString('created')

      // envios para o Mauro (9728050)
      if (det.indexOf('9728050') !== -1 || msg.indexOf('9728050') !== -1) {
        out.envios_para_mauro.push({
          criado: criado,
          tipo: tp,
          msg: msg.substring(0, 120),
          det: det.substring(0, 200),
        })
      }
      // remarketing
      if (tp.indexOf('remarketing') !== -1 || tp.indexOf('ebook') !== -1) {
        if (out.envios_remarketing.length < 15) {
          out.envios_remarketing.push({ criado: criado, tipo: tp, msg: msg.substring(0, 100) })
        }
      }
    }
  } catch (ex) {
    out.erro = String(ex).substring(0, 150)
  }

  // 2) Controles
  try {
    var c = $app.findRecordsByFilter('app_controls', '', '', 20, 0)
    for (var j = 0; j < c.length; j++) {
      out.crons_ativos.push({ key: c[j].getString('key'), ativo: c[j].getBool('is_active') })
    }
  } catch (_) {}

  // 3) Mensagens da Bia hoje (todas) — para achar duplicadas
  try {
    var hoje = new Date()
    var inicio = new Date(hoje.getTime() - 6 * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
      .substring(0, 19)
    var ms = $app.findRecordsByFilter('conversations', "sender = 'ai'", '-created', 120, 0)
    var vistos = {}
    for (var k = 0; k < ms.length; k++) {
      var cr = ms[k].getString('created')
      if (cr.substring(0, 10) !== hoje.toISOString().substring(0, 10)) continue
      var txt = String(ms[k].getString('content'))
      var assinatura = ms[k].getString('customer_id') + '|' + txt.substring(0, 40)
      if (!vistos[assinatura]) vistos[assinatura] = []
      vistos[assinatura].push(cr)
    }
    out.duplicadas = []
    for (var key in vistos) {
      if (vistos[key].length > 1) {
        out.duplicadas.push({
          chave: key.substring(0, 60),
          vezes: vistos[key].length,
          horarios: vistos[key],
        })
      }
    }
  } catch (ex2) {
    out.erro_dup = String(ex2).substring(0, 150)
  }

  return e.json(200, out)
})
