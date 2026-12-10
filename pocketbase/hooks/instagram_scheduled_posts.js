// 2. ENDPOINT: Publicar Agora sob demanda
routerAdd(
  'POST',
  '/backend/v1/posts/{id}/publish_now',
  (e) => {
    function buildFullCaption(caption, linkCta) {
      var full = (caption || '').trim()
      var cta = (linkCta || '').trim()
      if (cta) {
        full = full ? full + '\n\n' + '🔗 Saiba mais: ' + cta : '🔗 Saiba mais: ' + cta
      }
      return full
    }

    function resolvePostImageUrl(postRecord) {
      var images = postRecord.get('images')
      if (Array.isArray(images) && images.length > 0 && images[0]) {
        var filename = images[0]
        var pbBaseUrl =
          $os.getenv('PUBLIC_URL') ||
          $os.getenv('POCKETBASE_URL') ||
          'https://ia-uazapi-6d79e.shrd00.internal.goskip.dev'
        return (
          pbBaseUrl +
          '/api/files/scheduled_posts/' +
          postRecord.id +
          '/' +
          encodeURIComponent(filename)
        )
      }
      var imageUrls = postRecord.get('image_urls')
      // CORREÇÃO 10/12: campo JSON volta como BYTES neste JSVM — decodifica.
      var arr2 = imageUrls
      if (arr2 && typeof arr2 === 'object' && typeof arr2.length === 'number' && arr2.length > 0) {
        var todosNum2 = true
        for (var ri = 0; ri < arr2.length; ri++) {
          if (typeof arr2[ri] !== 'number') {
            todosNum2 = false
            break
          }
        }
        if (todosNum2) {
          try {
            var sR = ''
            for (var rj = 0; rj < arr2.length; rj++) sR += String.fromCharCode(arr2[rj] & 0xff)
            var parsedR = JSON.parse(sR)
            if (Array.isArray(parsedR) && parsedR.length > 0 && parsedR[0]) {
              return String(parsedR[0]).trim()
            }
          } catch (_) {}
        }
      }
      if (Array.isArray(imageUrls) && imageUrls.length > 0 && imageUrls[0]) {
        var u1 = imageUrls[0]
        if (typeof u1 === 'string' && u1.indexOf('http') === 0) return u1.trim()
      }
      if (typeof imageUrls === 'string' && imageUrls.indexOf('http') === 0) return imageUrls.trim()
      return ''
    }

    function getChannels(postRecord) {
      var ch = postRecord.get('channels')
      if (Array.isArray(ch) && ch.length > 0) {
        var out = []
        for (var i = 0; i < ch.length; i++) {
          var v = String(ch[i] || '')
            .trim()
            .toLowerCase()
          if (v === 'fb' || v === 'facebook') v = 'facebook'
          if (v === 'ig' || v === 'instagram') v = 'instagram'
          if (v === 'facebook' || v === 'instagram') out.push(v)
        }
        if (out.length > 0) return out
      }
      return ['instagram']
    }

    function translateMetaError(fbErr, fallback) {
      if (!fbErr) return fallback || 'Erro desconhecido na Meta.'
      var msg = fbErr.message || fallback || 'Erro na Meta.'
      if (fbErr.error_user_msg) msg = fbErr.error_user_msg
      if (fbErr.code === 190) {
        msg =
          'Token da Meta expirado — renove em Configurações (Conexões). ' + (fbErr.message || '')
      }
      if (fbErr.code === 10 || fbErr.code === 200 || fbErr.code === 2500) {
        msg =
          'Permissão ausente no token: publicar exige pages_manage_posts (Facebook) e ' +
          'instagram_content_publish (Instagram). A Bernadete precisa regenerar o token em ' +
          'Configurações > Conexões com essas permissões extras. Detalhe: ' +
          (fbErr.message || '')
      }
      return msg
    }

    function publishToFacebook(pageId, pageToken, caption, imageUrl) {
      if (!pageId) return { success: false, error: 'ID da Página do Facebook não configurado.' }
      if (!pageToken) return { success: false, error: 'meta_page_access_token ausente.' }
      try {
        var res
        if (imageUrl) {
          res = $http.send({
            url:
              'https://graph.facebook.com/v22.0/' +
              encodeURIComponent(pageId) +
              '/photos?url=' +
              encodeURIComponent(imageUrl) +
              '&caption=' +
              encodeURIComponent(caption) +
              '&access_token=' +
              encodeURIComponent(pageToken),
            method: 'POST',
            timeout: 60,
          })
        } else {
          res = $http.send({
            url:
              'https://graph.facebook.com/v22.0/' +
              encodeURIComponent(pageId) +
              '/feed?message=' +
              encodeURIComponent(caption) +
              '&access_token=' +
              encodeURIComponent(pageToken),
            method: 'POST',
            timeout: 30,
          })
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          var errMsg = 'Erro na Meta ao publicar no Facebook (HTTP ' + res.statusCode + ')'
          var expired = false
          try {
            if (res.json && res.json.error) {
              errMsg = translateMetaError(res.json.error, errMsg)
              expired = res.json.error.code === 190
            }
          } catch (_) {}
          return { success: false, error: errMsg, expiredToken: expired }
        }
        var postId = (res.json && (res.json.post_id || res.json.id)) || ''
        return {
          success: true,
          postId: postId,
          permalink: postId ? 'https://www.facebook.com/' + postId : '',
        }
      } catch (netErr) {
        return {
          success: false,
          error: 'Falha de comunicação com a Graph API (Facebook): ' + String(netErr),
        }
      }
    }

    function publishToInstagram(igBizId, token, caption, imageUrl) {
      if (!igBizId)
        return { success: false, error: 'ID da Conta Comercial do Instagram não configurado.' }
      if (!token) return { success: false, error: 'Token de acesso da Página / Instagram ausente.' }
      if (!imageUrl) return { success: false, error: 'Nenhuma imagem encontrada no post.' }
      try {
        var createRes = $http.send({
          url:
            'https://graph.facebook.com/v22.0/' +
            encodeURIComponent(igBizId) +
            '/media?image_url=' +
            encodeURIComponent(imageUrl) +
            '&caption=' +
            encodeURIComponent(caption) +
            '&access_token=' +
            encodeURIComponent(token),
          method: 'POST',
          timeout: 60,
        })
        if (createRes.statusCode < 200 || createRes.statusCode >= 300) {
          var errMsg =
            'Erro na Meta ao criar container de mídia (HTTP ' + createRes.statusCode + ')'
          var expired = false
          try {
            if (createRes.json && createRes.json.error) {
              errMsg = translateMetaError(createRes.json.error, errMsg)
              expired = createRes.json.error.code === 190
            }
          } catch (_) {}
          return { success: false, error: errMsg, expiredToken: expired }
        }
        var creationId = createRes.json && createRes.json.id
        if (!creationId) return { success: false, error: 'Meta não retornou ID de container.' }

        var t0 = Date.now()
        while (Date.now() - t0 < 1500) {}

        var pubRes = $http.send({
          url:
            'https://graph.facebook.com/v22.0/' +
            encodeURIComponent(igBizId) +
            '/media_publish?creation_id=' +
            encodeURIComponent(creationId) +
            '&access_token=' +
            encodeURIComponent(token),
          method: 'POST',
          timeout: 30,
        })
        if (pubRes.statusCode < 200 || pubRes.statusCode >= 300) {
          var pubErrMsg = 'Erro na Meta ao publicar (HTTP ' + pubRes.statusCode + ')'
          var pubExpired = false
          try {
            if (pubRes.json && pubRes.json.error) {
              pubErrMsg = translateMetaError(pubRes.json.error, pubErrMsg)
              pubExpired = pubRes.json.error.code === 190
            }
          } catch (_) {}
          return { success: false, error: pubErrMsg, expiredToken: pubExpired }
        }
        var publishedMediaId = (pubRes.json && pubRes.json.id) || creationId
        var permalink = ''
        try {
          var permRes = $http.send({
            url:
              'https://graph.facebook.com/v22.0/' +
              encodeURIComponent(publishedMediaId) +
              '?fields=permalink&access_token=' +
              encodeURIComponent(token),
            method: 'GET',
            timeout: 10,
          })
          if (permRes.statusCode === 200 && permRes.json && permRes.json.permalink) {
            permalink = permRes.json.permalink
          }
        } catch (_) {}
        return { success: true, postId: publishedMediaId, permalink: permalink }
      } catch (netErr) {
        return {
          success: false,
          error: 'Falha de comunicação com a Graph API (Instagram): ' + String(netErr),
        }
      }
    }

    function logSystem(level, type, message, postId) {
      try {
        var col = $app.findCollectionByNameOrId('system_logs')
        var rec = new Record(col)
        rec.set('level', level)
        rec.set('type', type)
        rec.set('message', message)
        if (postId) rec.set('reference_id', postId)
        $app.save(rec)
      } catch (logErr) {
        $app.logger().warn('Falha ao gravar system_logs (' + type + '): ' + String(logErr))
      }
    }

    var authRecord = e.requestInfo().auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado.' })
    }

    var postId = e.request.pathValue('id')
    if (!postId) {
      return e.json(400, { error: 'ID do post obrigatório.' })
    }

    var post = null
    try {
      post = $app.findRecordById('scheduled_posts', postId)
    } catch (_) {
      return e.json(404, { error: 'Post não encontrado.' })
    }

    if (post.getString('status') === 'cancelado') {
      return e.json(400, { error: 'Este post foi cancelado e não pode ser publicado.' })
    }

    var user = null
    try {
      user = $app.findRecordById('users', authRecord.id)
    } catch (_) {
      user = authRecord
    }

    var pageId = (
      user.getString('meta_page_id') ||
      user.getString('meta_facebook_page_id') ||
      ''
    ).trim()
    if (!pageId) pageId = '1401557100168686'

    var pageToken = (
      user.getString('meta_instagram_page_token') ||
      user.getString('meta_page_access_token') ||
      ''
    ).trim()
    var oauthUserToken = (user.getString('meta_instagram_user_token') || '').trim()
    var tokenStatus = (user.getString('meta_token_status') || '').trim()
    var igBizId = (user.getString('meta_instagram_business_id') || '').trim()
    var igToken = pageToken || oauthUserToken

    if (tokenStatus === 'expired') {
      return e.json(200, {
        success: false,
        status: 'falhou',
        message: 'Token da Meta expirado — renove em Configurações (Conexões).',
        degraded_mode: true,
      })
    }

    var channels = getChannels(post)
    var caption = buildFullCaption(post.getString('caption'), post.getString('link_cta'))
    var imageUrl = resolvePostImageUrl(post)
    var anySuccess = false
    var errors = []
    var tokenExpired = false

    for (var ci = 0; ci < channels.length; ci++) {
      var channel = channels[ci]
      if (channel === 'facebook' && post.getString('fb_post_id')) continue
      if (channel === 'instagram' && post.getString('ig_post_id')) continue

      var r
      if (channel === 'facebook') {
        r = publishToFacebook(pageId, pageToken, caption, imageUrl)
        if (r.success) {
          post.set('fb_post_id', r.postId || '')
          post.set('fb_permalink', r.permalink || '')
        }
      } else {
        r = publishToInstagram(igBizId, igToken, caption, imageUrl)
        if (r.success) {
          post.set('ig_post_id', r.postId || '')
          post.set('ig_permalink', r.permalink || '')
        }
      }

      if (r.success) {
        anySuccess = true
        logSystem(
          'info',
          'scheduled_post_published',
          'Post ' + post.id + ' publicado no ' + channel + ' (manual) — id ' + (r.postId || '?'),
          post.id,
        )
      } else {
        errors.push(channel + ': ' + (r.error || 'erro desconhecido'))
        if (r.expiredToken) tokenExpired = true
        logSystem(
          'error',
          'scheduled_post_failed',
          'Falha (manual) post ' + post.id + ' no ' + channel + ' — ' + (r.error || ''),
          post.id,
        )
      }
    }

    var allDone = true
    for (var c2 = 0; c2 < channels.length; c2++) {
      if (channels[c2] === 'facebook' && !post.getString('fb_post_id')) allDone = false
      if (channels[c2] === 'instagram' && !post.getString('ig_post_id')) allDone = false
    }

    var nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19)

    if (anySuccess && allDone) {
      post.set('status', 'publicado')
      post.set('published_at', nowStr)
      post.set('error_message', '')
      $app.save(post)
      return e.json(200, {
        success: true,
        message: 'Post publicado com sucesso!',
        post: { id: post.id, status: 'publicado', published_at: nowStr },
      })
    }

    if (anySuccess) {
      post.set('error_message', errors.join(' | ') || '')
      $app.save(post)
      return e.json(200, {
        success: true,
        message: 'Publicado em parte dos canais. Restante: ' + errors.join(' | '),
        post: { id: post.id, status: post.getString('status'), published_at: nowStr },
      })
    }

    post.set('status', 'falhou')
    post.set('error_message', errors.join(' | ') || 'Erro desconhecido ao publicar.')
    $app.save(post)
    return e.json(200, {
      success: false,
      status: 'falhou',
      message: errors.join(' | ') || 'Erro desconhecido ao publicar.',
      degraded_mode: true,
    })
  },
  $apis.requireAuth(),
)

//__FIM2__
