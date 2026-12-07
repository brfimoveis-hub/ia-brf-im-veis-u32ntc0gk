/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// VALIDAÇÃO DAS PERMISSÕES DO INSTAGRAM — o que a Meta REALMENTE liberou
// Rota: GET /backend/v1/bia/instagram/permissoes?k=brf-analista-2026
//
// POR QUE (07/12/2026)
// A leitura do perfil funciona, mas `content_publishing_limit` responde
//   (#10) Requires instagram_content_publish permission
// Ou seja: publicar por API está bloqueado por PERMISSÃO, não por token.
// Esta rota descobre exatamente o que está liberado (via /debug_token, que lista
// os escopos) e confirma o app_id dono do token — para não editar o app errado.
//
// NÃO PUBLICA NADA. Só lê.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/instagram/permissoes', (e) => {
  var out = { ok: false, escopos: [], capacidades: {} }
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length > 0) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(
      user.getString('meta_instagram_user_token') ||
        user.getString('meta_instagram_page_token') ||
        user.getString('meta_page_access_token') ||
        '',
    ).trim()
    var igBizId = String(user.getString('meta_instagram_business_id') || '').trim()
    var appSecret = ''
    try {
      appSecret =
        String(user.getString('meta_instagram_app_secret') || '').trim() ||
        String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}

    // ids de app gravados no CRM (para comparar com o app que o Mauro abriu)
    out.app_ids_no_crm = {}
    try {
      out.app_ids_no_crm.meta_app_id = String(user.getString('meta_app_id') || '')
      out.app_ids_no_crm.meta_instagram_app_id = String(
        user.getString('meta_instagram_app_id') || '',
      )
    } catch (_) {}

    if (!token) return e.json(200, { ok: false, erro: 'sem token' })

    function proof() {
      if (!appSecret) return ''
      try {
        return '&appsecret_proof=' + $security.hs256(String(token), appSecret)
      } catch (_) {
        return ''
      }
    }

    // ------------------------------------------------- debug_token: escopos
    try {
      var dRes = $http.send({
        url:
          'https://graph.facebook.com/v22.0/debug_token?input_token=' +
          encodeURIComponent(token) +
          proof(),
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        timeout: 20,
      })
      if (dRes && dRes.statusCode === 200 && dRes.json && dRes.json.data) {
        var dd = dRes.json.data
        out.token = {
          tipo: dd.type || '',
          app_id: String(dd.app_id || ''),
          app_name: dd.application || '',
          valido: !!dd.is_valid,
          expira_em: dd.expires_at ? new Date(dd.expires_at * 1000).toISOString() : 'nunca',
        }
        out.escopos = dd.scopes || []
      } else {
        out.erro_debug = 'HTTP ' + (dRes ? dRes.statusCode : '?')
      }
    } catch (errD) {
      out.erro_debug = String(errD).substring(0, 160)
    }

    // ------------------------------------------- capacidade 1: ler o perfil
    try {
      var r1 = $http.send({
        url:
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(igBizId) +
          '?fields=username&access_token=' +
          encodeURIComponent(token) +
          proof(),
        method: 'GET',
        timeout: 20,
      })
      out.capacidades.ler_perfil =
        r1 && r1.statusCode === 200 ? 'OK' : 'falhou ' + (r1 ? r1.statusCode : '?')
    } catch (err1) {
      out.capacidades.ler_perfil = 'erro: ' + String(err1).substring(0, 100)
    }

    // ------------------------- capacidade 2: consultar cota de publicação
    try {
      var r2 = $http.send({
        url:
          'https://graph.facebook.com/v22.0/' +
          encodeURIComponent(igBizId) +
          '/content_publishing_limit?access_token=' +
          encodeURIComponent(token) +
          proof(),
        method: 'GET',
        timeout: 20,
      })
      if (r2 && r2.statusCode === 200) {
        out.capacidades.consultar_cota = 'OK'
        try {
          out.cota = r2.json
        } catch (_) {}
      } else {
        var c2 = 0
        var m2 = ''
        try {
          c2 = r2.json.error.code
          m2 = r2.json.error.message
        } catch (_) {}
        out.capacidades.consultar_cota = 'falhou (code ' + c2 + '): ' + String(m2).substring(0, 150)
      }
    } catch (err2) {
      out.capacidades.consultar_cota = 'erro: ' + String(err2).substring(0, 100)
    }

    // ------------- capacidade 3: criar container (passo que antecede publicar)
    // Não publica: o container expira sozinho em 24h e nunca é publicado.
    var imagemTeste = String(q.get('imagem') || '').trim()
    if (imagemTeste) {
      try {
        var r3 = $http.send({
          url:
            'https://graph.facebook.com/v22.0/' +
            encodeURIComponent(igBizId) +
            '/media?access_token=' +
            encodeURIComponent(token) +
            proof(),
          method: 'POST',
          timeout: 30,
          body: JSON.stringify({
            image_url: imagemTeste,
            caption: 'teste de permissao (nao publicado)',
          }),
        })
        if (r3 && r3.statusCode >= 200 && r3.statusCode < 300) {
          out.capacidades.criar_container = 'OK — container criado (nao publicado, expira em 24h)'
          try {
            out.container_teste = r3.json.id
          } catch (_) {}
        } else {
          var c3 = 0
          var m3 = ''
          try {
            c3 = r3.json.error.code
            m3 = r3.json.error.message
          } catch (_) {}
          out.capacidades.criar_container =
            'falhou (code ' + c3 + '): ' + String(m3).substring(0, 160)
        }
      } catch (err3) {
        out.capacidades.criar_container = 'erro: ' + String(err3).substring(0, 120)
      }
    } else {
      out.capacidades.criar_container = 'nao testado (passe &imagem=<url publica>)'
    }

    // ------------------------------------------------------------- veredito
    var temPublish = false
    for (var i = 0; i < out.escopos.length; i++) {
      if (out.escopos[i] === 'instagram_content_publish') temPublish = true
    }
    out.tem_escopo_content_publish = temPublish
    out.pode_publicar_por_api = temPublish && out.capacidades.consultar_cota === 'OK'
    out.ok = true
    if (out.pode_publicar_por_api) {
      out.veredito = 'Publicacao automatica LIBERADA'
    } else if (temPublish) {
      out.veredito = 'Escopo presente mas a Meta ainda recusa a cota — conferir conta profissional'
    } else {
      out.veredito =
        'FALTA o escopo instagram_content_publish no app ' +
        String((out.token && out.token.app_id) || '?') +
        ' — liberar nele'
    }
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
