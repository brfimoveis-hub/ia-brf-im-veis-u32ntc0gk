// SONDA 6 — limite da instrucao, templates, capacidade de notificar terceiro
// GET /backend/v1/bia-limites
routerAdd('GET', '/backend/v1/bia-limites', (e) => {
  var out = {}

  // 1) limite do campo ai_instructions
  try {
    var col = $app.findCollectionByNameOrId('users')
    var fs = col.fields
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i]
      if (f.name === 'ai_instructions' || f.name === 'ai_instructions_extra') {
        out['campo_' + f.name] = { tipo: f.type, max: f.max, id: f.id }
      }
    }
  } catch (ex) {
    out.erro_users = String(ex).substring(0, 120)
  }

  // 2) templates aprovados
  try {
    var ts = $app.findRecordsByFilter('whatsapp_templates', '', '-created', 50, 0)
    var lista = []
    for (var j = 0; j < ts.length; j++) {
      lista.push({
        nome: ts[j].getString('name') || ts[j].getString('template_name'),
        status: ts[j].getString('status'),
        categoria: ts[j].getString('category'),
        idioma: ts[j].getString('language') || ts[j].getString('lang'),
      })
    }
    out.templates = lista
  } catch (ex2) {
    out.erro_tpl = String(ex2).substring(0, 120)
  }

  // 3) dados do usuario: numero oficial, token presente
  try {
    var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (us.length) {
      var u = us[0]
      out.whatsapp = {
        phone_id: u.getString('meta_whatsapp_phone_number_id') ? 'presente' : 'vazio',
        token: u.getString('meta_whatsapp_access_token') ? 'presente' : 'vazio',
        app_secret: u.getString('meta_app_secret') ? 'presente' : 'vazio',
        tem_instrucao_extra: String(u.getString('ai_instructions_extra') || '').length,
      }
      var pd = String(u.get('project_data') || '')
      out.project_data_keys = pd.length
      try {
        var obj = JSON.parse(pd || '{}')
        out.project_data_keys = Object.keys(obj)
      } catch (_) {}
    }
  } catch (ex3) {
    out.erro_user = String(ex3).substring(0, 120)
  }

  return e.json(200, out)
})
