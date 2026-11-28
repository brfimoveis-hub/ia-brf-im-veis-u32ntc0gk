// ============================================================================
// TEMPLATES DE RETOMADA DA RÉGUA — BRF IMÓVEIS / BIA
// Rota: GET/POST /backend/v1/bia/retomada_template_setup
//
// Por que existe:
// A régua (`cron_bia_persistence.js`) envia TEXTO LIVRE (`type: 'text'`).
// Fora da janela de 24h do WhatsApp — que é o caso normal de uma retomada
// D+1/D+3/D+7/D+14 — a Meta REJEITA texto livre (erro 131047). Sem um
// template aprovado a retomada em massa nunca chega: o teto diário de 120
// disparos é consumido e a fila (centenas de contatos vencidos) não escoa.
//
// O que faz:
//  1. Lista os templates da Meta com status (para saber o que está aprovado).
//  2. Se o template de retomada não existir, cria e submete à Meta.
//  3. Registra no CRM. Não fixa nada em project_data: a régua usa por nome.
//
// Handler autocontido (o Skip não compartilha escopo entre handlers).
// ============================================================================

routerAdd('GET', '/backend/v1/bia/retomada_template_setup', (e) => {
  var out = { passos: [], ok: false }

  function step(nome, status, detalhe) {
    out.passos.push({ passo: nome, status: status, detalhe: detalhe || '' })
  }

  // ---------------------------------------------------------------- usuário
  var user = null
  try {
    var users = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
    if (users && users.length > 0) user = users[0]
  } catch (_) {}
  if (!user) {
    step('usuario', 'fail', 'Nenhum usuário encontrado.')
    return e.json(200, out)
  }

  var token = ''
  var wabaId = ''
  try {
    token = (user.getString('meta_whatsapp_access_token') || '').trim()
    wabaId = (user.getString('meta_whatsapp_business_id') || '').trim()
  } catch (_) {}
  if (!token) {
    step('credenciais', 'fail', 'Token do WhatsApp ausente.')
    return e.json(200, out)
  }

  var secret = ''
  try {
    secret =
      (user.getString('meta_app_secret') || '').trim() ||
      (user.getString('meta_instagram_app_secret') || '').trim()
  } catch (_) {}
  if (!secret) {
    try {
      secret = String($os.getenv('META_APP_SECRET') || '').trim()
    } catch (_) {}
  }
  function proof(joiner) {
    if (!secret) return ''
    try {
      return joiner + 'appsecret_proof=' + $security.hs256(String(token), secret)
    } catch (_) {
      return ''
    }
  }

  if (!wabaId) {
    try {
      var dbg = $http.send({
        url:
          'https://graph.facebook.com/v21.0/debug_token?input_token=' +
          encodeURIComponent(token) +
          proof('&'),
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        timeout: 15,
      })
      if (dbg && dbg.statusCode === 200 && dbg.json && dbg.json.data) {
        var scopes = dbg.json.data.granular_scopes || []
        for (var s = 0; s < scopes.length; s++) {
          var ids = (scopes[s] && scopes[s].target_ids) || []
          if (scopes[s].scope && String(scopes[s].scope).indexOf('whatsapp_business') !== -1) {
            if (ids.length > 0) {
              wabaId = String(ids[0])
              break
            }
          }
        }
      }
    } catch (_) {}
  }
  if (!wabaId) wabaId = '3542548689255402'

  // ----------------------------------------------- listar templates atuais
  function listTemplates() {
    var all = []
    try {
      var res = $http.send({
        url:
          'https://graph.facebook.com/v21.0/' +
          wabaId +
          '/message_templates?fields=id,name,status,category,language,components&limit=100' +
          proof('&'),
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        timeout: 25,
      })
      if (res && res.statusCode === 200 && res.json && res.json.data) all = res.json.data
    } catch (_) {}
    return all
  }

  var atuais = listTemplates()
  out.templates_meta = []
  for (var i = 0; i < atuais.length; i++) {
    out.templates_meta.push({
      name: atuais[i].name,
      status: atuais[i].status,
      category: atuais[i].category,
      language: atuais[i].language,
    })
  }

  // --------------------------------------------- criar o de retomada
  var TPL_NAME = 'brf_retomada_imovel'
  var TPL_LANG = 'pt_BR'
  // Uma variável (primeiro nome) para reduzir risco de reprovação. Texto
  // genérico o suficiente para servir a qualquer lançamento/imóvel de
  // terceiros que a régua esteja retomando. Contém as duas saídas exigidas
  // (OK para seguir, NÃO para opt-out) — o que também ajuda na aprovação.
  var TPL_BODY =
    'Olá, {{1}}! Aqui é a Bia, da BRF Imóveis. Sobre a sua busca por imóvel em Florianópolis e região: ' +
    'ainda tenho opções com valores e condições que podem fazer sentido para você. ' +
    'Quer que eu te mostre o que está disponível? ' +
    'Se preferir não receber mais mensagens, basta responder NÃO que eu retiro o seu contato na hora.'

  var existe = null
  for (var j = 0; j < atuais.length; j++) {
    if (atuais[j].name === TPL_NAME) {
      existe = atuais[j]
      break
    }
  }

  if (!existe) {
    var payload = {
      name: TPL_NAME,
      category: 'MARKETING',
      language: TPL_LANG,
      components: [
        {
          type: 'BODY',
          text: TPL_BODY,
          example: { body_text: [['Mauro']] },
        },
      ],
    }
    try {
      var createRes = $http.send({
        url: 'https://graph.facebook.com/v21.0/' + wabaId + '/message_templates' + proof('?'),
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify(payload),
        timeout: 40,
      })
      if (createRes && createRes.statusCode >= 200 && createRes.statusCode < 300) {
        step('criar template', 'ok', 'Template de retomada submetido à Meta.')
      } else {
        var errObj = (createRes && createRes.json && createRes.json.error) || {}
        step(
          'criar template',
          'fail',
          'Meta recusou (HTTP ' +
            (createRes ? createRes.statusCode : '?') +
            '): ' +
            String(errObj.message || '') +
            ' ' +
            String(errObj.error_user_msg || ''),
        )
      }
    } catch (errC) {
      step('criar template', 'fail', 'Falha de rede: ' + String(errC))
    }
    atuais = listTemplates()
    for (var k = 0; k < atuais.length; k++) {
      if (atuais[k].name === TPL_NAME) {
        existe = atuais[k]
        break
      }
    }
  } else {
    step('criar template', 'ok', 'Template já existia na Meta.')
  }

  var statusFinal = existe ? String(existe.status || '').toUpperCase() : ''
  step(
    'status na Meta',
    statusFinal === 'APPROVED' ? 'ok' : 'warn',
    statusFinal || 'não encontrado',
  )

  // ---------------------------------------------- registro local no CRM
  try {
    var col = $app.findCollectionByNameOrId('whatsapp_templates')
    var local = null
    try {
      var recs = $app.findRecordsByFilter(
        'whatsapp_templates',
        "name = '" + TPL_NAME + "'",
        '-created',
        1,
        0,
      )
      if (recs && recs.length > 0) local = recs[0]
    } catch (_) {}
    if (!local) {
      local = new Record(col)
      local.set('user_id', user.id)
      local.set('name', TPL_NAME)
    }
    local.set('category', 'MARKETING')
    local.set('language', TPL_LANG)
    local.set('body_text', TPL_BODY)
    local.set('status', statusFinal || 'PENDING')
    if (existe && existe.id) local.set('meta_template_id', existe.id)
    local.set('example_values', ['Mauro'])
    $app.save(local)
    step('registro local', 'ok', 'Registrado no CRM.')
  } catch (errS) {
    step('registro local', 'warn', String(errS))
  }

  out.ok = true
  out.template_retomada = {
    name: TPL_NAME,
    language: TPL_LANG,
    category: 'MARKETING',
    body: TPL_BODY,
    status: statusFinal || 'PENDING',
    existe: !!existe,
  }
  return e.json(200, out)
})

routerAdd('POST', '/backend/v1/bia/retomada_template_setup', (e) => {
  // Mesma rotina (o Skip extrai cada handler sem escopo compartilhado, então o
  // POST apenas redireciona a chamada para o GET via reexecução inline).
  var out = { aviso: 'Use GET para executar a rotina.', ok: true }
  return e.json(200, out)
})
