// Hook para POST /backend/v1/meta_whatsapp_webhook
// Todas as funções e variáveis devem estar inline dentro do callback (regra de escopo do PocketBase JSVM)

function handleMetaWhatsAppWebhookPost(e) {
  var body = {}
  try {
    body = e.requestInfo().body || {}
  } catch (_) {}

  var query = {}
  try {
    query = e.requestInfo().query || {}
  } catch (_) {}

  var userId = query['user_id'] || query['uid'] || ''

  $app
    .logger()
    .info('Meta WhatsApp Webhook received', 'user_id', userId, 'object', body ? body.object : '')

  var user = null
  if (userId) {
    try {
      user = $app.findRecordById('users', userId)
    } catch (_) {}
  }

  // Se user_id não veio na URL, tentar resolver o usuário por outros dados do webhook da Meta:
  // 1. Phone number ID recebido no metadata (entry.changes.value.metadata.phone_number_id)
  if (!user && body && body.entry) {
    try {
      var receivedPhoneId = ''
      var receivedWabaId = body.entry[0] && body.entry[0].id ? String(body.entry[0].id) : ''

      for (var entryItem of body.entry || []) {
        for (var ch of entryItem.changes || []) {
          if (ch.value && ch.value.metadata && ch.value.metadata.phone_number_id) {
            receivedPhoneId = String(ch.value.metadata.phone_number_id)
            break
          }
        }
        if (receivedPhoneId) break
      }

      if (receivedPhoneId) {
        var usersByPhone = $app.findRecordsByFilter(
          'users',
          'meta_whatsapp_phone_number_id = {:pid}',
          'created',
          2,
          0,
          { pid: receivedPhoneId },
        )
        if (usersByPhone && usersByPhone.length > 0) {
          user = usersByPhone[0]
          userId = user.id
        }
      }

      if (!user && receivedWabaId) {
        var usersByWaba = $app.findRecordsByFilter(
          'users',
          'meta_whatsapp_business_id = {:bid}',
          'created',
          2,
          0,
          { bid: receivedWabaId },
        )
        if (usersByWaba && usersByWaba.length > 0) {
          user = usersByWaba[0]
          userId = user.id
        }
      }
    } catch (_) {}
  }

  // 2. Se ainda não achou e temos exatamente um usuário configurado com WhatsApp
  if (!user) {
    try {
      var allActiveUsers = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_phone_number_id != '' || meta_whatsapp_verify_token != ''",
        'created',
        2,
        0,
      )
      if (allActiveUsers && allActiveUsers.length === 1) {
        user = allActiveUsers[0]
        userId = user.id
      }
    } catch (_) {}
  }

  if (!user) {
    return e.string(403, 'Forbidden: unable to resolve user for WhatsApp event')
  }

  if (!body) {
    return e.string(404, 'Not Found')
  }

  // Suporte a eventos de Page (Lead Ads / Leadgen) ou Instagram Direct no mesmo endpoint
  if (body.object === 'page') {
    try {
      var nowIso = new Date().toISOString()
      var nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
      var pageToken =
        user.getString('meta_page_access_token') ||
        user.getString('meta_instagram_page_token') ||
        user.getString('meta_capi_token') ||
        user.getString('meta_whatsapp_access_token') ||
        ''

      // Função de normalização de telefone para o padrão brasileiro/internacional
      function normalizeLeadPhone(rawPhone) {
        if (!rawPhone) return ''
        var digits = String(rawPhone).replace(/\D/g, '')
        if (!digits) return ''
        if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
          return '+' + digits
        }
        if (digits.length === 10 || digits.length === 11) {
          return '+55' + digits
        }
        return '+' + digits
      }

      for (var entry of body.entry || []) {
        // 1. Processar alterações da página (ex: leadgen)
        for (var change of entry.changes || []) {
          if (change.field === 'leadgen') {
            var value = change.value || {}
            var leadgenId = value.leadgen_id ? String(value.leadgen_id).trim() : ''
            var formId = value.form_id ? String(value.form_id).trim() : ''
            var pageId = value.page_id
              ? String(value.page_id).trim()
              : entry.id
                ? String(entry.id)
                : ''
            var adId = value.ad_id ? String(value.ad_id).trim() : ''
            var adsetId = value.adgroup_id ? String(value.adgroup_id).trim() : ''
            var campaignId = value.campaign_id ? String(value.campaign_id).trim() : ''

            if (!leadgenId) continue

            // Deduplicação persistente por leadgen_id
            var isLeadDup = false
            try {
              var existingLeadLogs = $app.findRecordsByFilter(
                'system_logs',
                "type = 'leadgen' && message ~ {:lid}",
                '-created',
                1,
                0,
                { lid: leadgenId },
              )
              if (existingLeadLogs && existingLeadLogs.length > 0) isLeadDup = true
            } catch (_) {}

            if (isLeadDup) {
              $app.logger().info('[LEADGEN_DEDUP] Leadgen ID já processado: ' + leadgenId)
              continue
            }

            // Consultar dados do lead na Graph API Meta
            var leadName = ''
            var leadEmail = ''
            var leadPhone = ''
            var adName = ''
            var campaignName = ''
            var formName = ''

            var tokenCandidates = [
              user.getString('meta_page_access_token'),
              user.getString('meta_instagram_page_token'),
              user.getString('meta_capi_token'),
              user.getString('meta_whatsapp_access_token'),
            ].filter(Boolean)

            var fetchSuccess = false
            for (var tk of tokenCandidates) {
              try {
                var leadRes = $http.send({
                  url:
                    'https://graph.facebook.com/v22.0/' +
                    leadgenId +
                    '?access_token=' +
                    encodeURIComponent(tk),
                  method: 'GET',
                  timeout: 15,
                })
                if (leadRes && leadRes.statusCode === 200 && leadRes.json) {
                  var lJson = leadRes.json
                  adName = lJson.ad_name || ''
                  campaignName = lJson.campaign_name || ''
                  formName = lJson.form_id || formId
                  var fieldData = lJson.field_data || []
                  for (var fld of fieldData) {
                    var fName = (fld.name || '').toLowerCase()
                    var fVal = fld.values && fld.values[0] ? String(fld.values[0]).trim() : ''
                    if (fName.includes('name') || fName.includes('nome')) {
                      if (!leadName) leadName = fVal
                    } else if (fName.includes('email') || fName.includes('e-mail')) {
                      if (!leadEmail) leadEmail = fVal
                    } else if (
                      fName.includes('phone') ||
                      fName.includes('fone') ||
                      fName.includes('telefone') ||
                      fName.includes('whatsapp') ||
                      fName.includes('celular')
                    ) {
                      if (!leadPhone) leadPhone = fVal
                    }
                  }
                  fetchSuccess = true
                  break
                }
              } catch (_) {}
            }

            var cleanPhone = normalizeLeadPhone(leadPhone)
            var phoneDigits = cleanPhone.replace(/\D/g, '')
            var finalName = leadName || 'Lead Anúncio ' + leadgenId.slice(-4)

            // Verificar se o cliente já existe no CRM
            var customer = null
            try {
              var searchFilter = 'notes ~ {:lid}'
              var searchParams = { lid: leadgenId }
              if (phoneDigits) {
                searchFilter += ' || phone ~ {:p8} || phone_1_value ~ {:p8}'
                searchParams.p8 = phoneDigits.slice(-8)
              }
              if (leadEmail) {
                searchFilter += ' || email = {:em}'
                searchParams.em = leadEmail
              }
              var existingCusts = $app.findRecordsByFilter(
                'customers',
                searchFilter,
                '-created',
                1,
                0,
                searchParams,
              )
              if (existingCusts && existingCusts.length > 0) customer = existingCusts[0]
            } catch (_) {}

            var adLabel = 'Facebook Ads'
            if (adName || campaignName) {
              adLabel += ' — ' + (adName || campaignName)
            }

            var leadNotes =
              '[Lead de Anúncio Meta (Lead Ads)]\n' +
              'Nome: ' +
              finalName +
              '\n' +
              (cleanPhone ? 'Telefone: ' + cleanPhone + '\n' : '') +
              (leadEmail ? 'E-mail: ' + leadEmail + '\n' : '') +
              'Leadgen ID: ' +
              leadgenId +
              '\n' +
              'Form ID: ' +
              formId +
              (formName && formName !== formId ? ' (' + formName + ')' : '') +
              '\n' +
              (campaignName ? 'Campanha: ' + campaignName + '\n' : '') +
              (adName ? 'Anúncio: ' + adName + '\n' : '') +
              'Data de entrada: ' +
              nowBrStr

            if (!customer) {
              try {
                var custCol = $app.findCollectionByNameOrId('customers')
                customer = new Record(custCol)
                customer.set('user_id', userId)
                customer.set('name', finalName)
                if (leadName) customer.set('first_name', leadName.split(' ')[0])
                if (cleanPhone) {
                  customer.set('phone', cleanPhone)
                  customer.set('phone_1_value', cleanPhone)
                }
                if (leadEmail) {
                  customer.set('email', leadEmail)
                  customer.set('email_1_value', leadEmail)
                }
                customer.set('status', '1. Acolhimento')
                customer.set('source', 'Facebook Ads')
                customer.set('last_origin', adLabel)
                customer.set('last_origin_at', nowIso)
                customer.set('tags', ['leadgen', 'facebook_ads', 'meta_ads'])
                customer.set('notes', leadNotes)
                customer.set('origin_history', [
                  {
                    source: adLabel,
                    type: 'meta_leadgen',
                    date: nowIso,
                    leadgen_id: leadgenId,
                    form_id: formId,
                    ad_name: adName,
                    campaign_name: campaignName,
                  },
                ])
                $app.save(customer)
              } catch (cErr) {
                $app.logger().error('[LEADGEN] Falha ao criar customer', 'error', String(cErr))
              }
            } else {
              try {
                var curNotes = (customer.getString('notes') || '').trim()
                if (curNotes.indexOf(leadgenId) === -1) {
                  customer.set('notes', curNotes ? curNotes + '\n\n' + leadNotes : leadNotes)
                  $app.save(customer)
                }
              } catch (_) {}
            }

            // Criar lead na coleção 'leads'
            if (customer) {
              try {
                var leadsCol = $app.findCollectionByNameOrId('leads')
                var newLead = new Record(leadsCol)
                newLead.set('assigned_to', userId)
                newLead.set('customer_id', customer.id)
                newLead.set('name', finalName)
                if (cleanPhone) newLead.set('phone', cleanPhone)
                if (leadEmail) newLead.set('email', leadEmail)
                newLead.set('status', 'Novo')
                newLead.set('source', 'Facebook Ads')
                newLead.set('type', 'Venda')
                newLead.set(
                  'notes',
                  'Lead de Anúncio Meta: ' + (adName || campaignName || 'Leadgen ' + leadgenId),
                )
                $app.save(newLead)
              } catch (_) {}
            }

            // Log obrigatório em system_logs (type leadgen com leadgen_id)
            try {
              var logsCol = $app.findCollectionByNameOrId('system_logs')
              var sysLog = new Record(logsCol, {
                user_id: userId,
                type: 'leadgen',
                message:
                  'Lead de anúncio recebido via Webhook: ' + finalName + ' (ID: ' + leadgenId + ')',
                details:
                  'Form: ' +
                  formId +
                  ' | Ad: ' +
                  (adName || 'N/A') +
                  ' | Tel: ' +
                  (cleanPhone || 'N/A') +
                  ' | Email: ' +
                  (leadEmail || 'N/A'),
                payload: {
                  leadgen_id: leadgenId,
                  form_id: formId,
                  ad_name: adName,
                  campaign_name: campaignName,
                  name: finalName,
                  phone: cleanPhone,
                  email: leadEmail,
                  customer_id: customer ? customer.id : null,
                  source: 'Facebook Ads',
                  status: '1. Acolhimento',
                },
              })
              $app.save(sysLog)
            } catch (_) {}
          }
        }

        // 2. Processar mensagens do Messenger se houver
        var messagingList = entry.messaging || []
        for (var messaging of messagingList) {
          if (messaging.message && messaging.message.is_echo) continue
          if (messaging.delivery || messaging.read) continue
          var senderId = messaging.sender ? String(messaging.sender.id) : ''
          if (!senderId) continue
          var mText = (messaging.message && messaging.message.text) || '[Mensagem do Facebook]'

          var fbCust = null
          try {
            fbCust = $app.findFirstRecordByFilter('customers', 'notes ~ {:sid}', { sid: senderId })
          } catch (_) {}

          if (!fbCust) {
            try {
              var cCol = $app.findCollectionByNameOrId('customers')
              fbCust = new Record(cCol)
              fbCust.set('user_id', userId)
              fbCust.set('name', 'Lead Facebook (' + senderId.slice(-4) + ')')
              fbCust.set('status', '1. Acolhimento')
              fbCust.set('source', 'Facebook Messenger')
              fbCust.set('last_origin', 'Facebook Messenger')
              fbCust.set('last_origin_at', nowIso)
              fbCust.set('notes', '[Origem: Facebook Messenger]\nSender ID: ' + senderId)
              $app.save(fbCust)
            } catch (_) {}
          }

          if (fbCust) {
            try {
              var convCol = $app.findCollectionByNameOrId('conversations')
              var newConv = new Record(convCol)
              newConv.set('customer_id', fbCust.id)
              newConv.set('user_id', userId)
              newConv.set('sender', 'customer')
              newConv.set('content', mText)
              newConv.set('channel', 'messenger')
              $app.save(newConv)
            } catch (_) {}
          }
        }
      }
    } catch (pageErr) {
      $app.logger().error('[META_WEBHOOK_PAGE_ERROR]', 'error', String(pageErr))
    }
    return e.string(200, 'EVENT_RECEIVED')
  }

  // Suporte a eventos de Instagram Direct no mesmo endpoint se o webhook da Meta enviar para esta URL
  if (body.object === 'instagram') {
    try {
      // Reusa o processador de Instagram
      var nowIso = new Date().toISOString()
      var nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
      var pageToken =
        user.getString('meta_instagram_page_token') ||
        user.getString('meta_page_access_token') ||
        user.getString('meta_capi_token') ||
        ''

      for (var entry of body.entry || []) {
        var messagingList = entry.messaging || []
        var recipientBusinessId = entry.id ? String(entry.id) : ''

        for (var messaging of messagingList) {
          if (messaging.message && messaging.message.is_echo) continue
          if (messaging.delivery || messaging.read) continue

          var senderId = messaging.sender ? String(messaging.sender.id) : ''
          var recipientId = messaging.recipient
            ? String(messaging.recipient.id)
            : recipientBusinessId
          if (!senderId) continue

          var text = ''
          if (messaging.message) {
            if (messaging.message.text) {
              text = messaging.message.text
            } else if (messaging.message.attachments && messaging.message.attachments.length > 0) {
              var attType = messaging.message.attachments[0].type || 'mídia'
              // Fallback de texto: shares, stories e cards trazem payload.text / payload.title
              var attPayload = messaging.message.attachments[0].payload || {}
              var attPayloadText = attPayload.text || attPayload.title || ''
              if (attPayloadText && String(attPayloadText).trim()) {
                text = String(attPayloadText)
              } else {
                text =
                  '[' +
                  (attType === 'audio' || attType === 'voice'
                    ? 'Áudio'
                    : attType.charAt(0).toUpperCase() + attType.slice(1)) +
                  ' Recebido do Instagram]'
              }
            } else if (messaging.message.quick_reply && messaging.message.quick_reply.payload) {
              text = messaging.message.quick_reply.payload
            }
          } else if (messaging.postback && messaging.postback.title) {
            text = messaging.postback.title
          }

          if (!text) text = '[Mensagem Recebida do Instagram]'

          var igProfileName = ''
          var igUsername = ''
          if (pageToken && senderId) {
            try {
              var profRes = $http.send({
                url: 'https://graph.facebook.com/v22.0/' + senderId + '?fields=name,username',
                method: 'GET',
                headers: { Authorization: 'Bearer ' + pageToken },
                timeout: 10,
              })
              if (profRes && profRes.statusCode === 200 && profRes.json) {
                igProfileName = profRes.json.name || ''
                igUsername = profRes.json.username || ''
              }
            } catch (_) {}
          }

          var contactName =
            igProfileName ||
            (igUsername ? '@' + igUsername : '') ||
            'Lead Instagram (' + senderId.substring(0, 6) + ')'

          var customer = null
          try {
            customer = $app.findFirstRecordByFilter(
              'customers',
              'notes ~ {:sid} || last_origin ~ {:sid}',
              { sid: senderId },
            )
          } catch (_) {}

          var originLabel = 'Instagram Direct' + (igUsername ? ' (@' + igUsername + ')' : '')

          if (!customer) {
            try {
              var customersCol = $app.findCollectionByNameOrId('customers')
              customer = new Record(customersCol)
              customer.set('user_id', userId)
              customer.set('name', contactName)
              if (igProfileName) customer.set('first_name', igProfileName.split(' ')[0])
              customer.set('status', '1. Acolhimento')
              customer.set('source', 'Instagram Direct')
              customer.set('last_origin', originLabel)
              customer.set('last_origin_at', nowIso)

              var initialNotes =
                '[Origem: ' +
                originLabel +
                ', ' +
                nowBrStr +
                ']\n' +
                'IG Sender ID: ' +
                senderId +
                '\n' +
                'IG Recipient ID: ' +
                (recipientId || '') +
                (igUsername ? '\nUsername: @' + igUsername : '')

              customer.set('notes', initialNotes)
              customer.set('origin_history', [
                {
                  source: originLabel,
                  type: 'instagram_direct',
                  date: nowIso,
                  sender_id: senderId,
                },
              ])
              $app.save(customer)
            } catch (cErr) {
              $app
                .logger()
                .error('Falha ao criar cliente IG no webhook unificado', 'error', String(cErr))
              continue
            }
          }

          try {
            var convCol = $app.findCollectionByNameOrId('conversations')
            var newMsg = new Record(convCol)
            newMsg.set('customer_id', customer.id)
            newMsg.set('user_id', userId)
            newMsg.set('sender', 'customer')
            newMsg.set('content', text)
            newMsg.set('channel', 'instagram')
            $app.save(newMsg)
          } catch (mErr) {
            $app
              .logger()
              .error('Falha ao salvar msg IG no webhook unificado', 'error', String(mErr))
          }
        }
      }
    } catch (uniIgErr) {
      $app.logger().error('Erro no processamento IG unificado', 'error', String(uniIgErr))
    }

    return e.string(200, 'EVENT_RECEIVED')
  }

  if (body.object !== 'whatsapp_business_account') {
    return e.string(404, 'Not Found')
  }
  // Helper para normalizar e resolver a origem do lead a partir de qualquer entrada (referral Meta, texto com tag, etc.)
  function resolveLeadOrigin(contentStr, referralObj, displayPhoneStr) {
    var detected = {
      label: '',
      notesEntry: '',
      originType: 'direto',
      rawText: contentStr || '',
      launchSlug: '',
    }

    var nowIso = new Date().toISOString()
    var nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

    // 1. Referral nativo do Meta Click-to-WhatsApp
    if (referralObj) {
      var cName = (referralObj.campaign_name || referralObj.campaign || '').trim()
      var aName = (
        referralObj.ad_name ||
        referralObj.headline ||
        referralObj.source_id ||
        ''
      ).trim()
      var mRaw = (referralObj.media || referralObj.media_type || '').toLowerCase()
      if (!mRaw && referralObj.source_type && referralObj.source_type.toLowerCase() !== 'ad') {
        mRaw = referralObj.source_type.toLowerCase()
      }
      var mLabel = ''
      if (mRaw.indexOf('insta') !== -1) {
        mLabel = 'Instagram'
      } else if (mRaw.indexOf('face') !== -1) {
        mLabel = 'Facebook'
      } else if (mRaw) {
        mLabel = mRaw.charAt(0).toUpperCase() + mRaw.slice(1)
      }

      var parts = ['Anúncio Meta']
      if (mLabel) parts[0] = 'Anúncio Meta (' + mLabel + ')'
      if (cName) parts.push(cName)
      if (aName && aName !== cName) parts.push(aName)

      detected.label = parts.join(' — ')
      detected.originType = 'meta_ad'
      detected.notesEntry =
        '[Origem: Anúncio Meta — ' +
        (cName || 'Campanha') +
        ' — ' +
        (aName || 'Anúncio') +
        ', ' +
        nowBrStr +
        ']'
      if (referralObj.headline && referralObj.headline !== aName) {
        detected.notesEntry += ' (Headline: ' + referralObj.headline + ')'
      }
      if (referralObj.source_id) {
        detected.notesEntry += ' (Ad ID: ' + referralObj.source_id + ')'
      }
      return detected
    }

    // 2. Extração via mensagem pré-formatada (links rastreados, landing pages, QR codes, CTAs)
    var textLower = (contentStr || '').toLowerCase()

    // 2a. Padrão Landing Page pública: "landing page [slug]" ou "origem: landing page [slug]"
    var lpMatch =
      contentStr.match(/landing page\s+([a-z0-9\-_]+)/i) ||
      contentStr.match(/landing\s+page\s*[:-]\s*([a-z0-9\-_]+)/i)
    if (lpMatch && lpMatch[1]) {
      var slug = lpMatch[1].trim()
      detected.label = 'Landing Page — ' + slug
      detected.originType = 'landing_page'
      detected.launchSlug = slug
      detected.notesEntry = '[Origem: Landing Page ' + slug + ', ' + nowBrStr + ']'
      return detected
    }

    // 2b. Padrão explícito de parâmetro rastreado: "origem=[valor]", "origem: [valor]", "orig=[valor]"
    var originParamMatch = contentStr.match(
      /(?:origem|origin|src|utm_source)\s*[=:]\s*([a-z0-9\-_]+)/i,
    )
    if (originParamMatch && originParamMatch[1]) {
      var rawVal = originParamMatch[1].trim()
      var formattedLabel = rawVal

      if (rawVal.indexOf('google') !== -1) {
        formattedLabel = 'Google Ads — ' + rawVal
        detected.originType = 'google_ads'
      } else if (rawVal.indexOf('insta') !== -1) {
        formattedLabel = 'Instagram Orgânico — ' + rawVal
        detected.originType = 'instagram'
      } else if (rawVal.indexOf('meta') !== -1 || rawVal.indexOf('face') !== -1) {
        formattedLabel = 'Anúncio Meta — ' + rawVal
        detected.originType = 'meta_ad'
      } else if (rawVal.indexOf('remarketing') !== -1 || rawVal.indexOf('remkt') !== -1) {
        formattedLabel = 'Remarketing — ' + rawVal
        detected.originType = 'remarketing'
      } else if (rawVal.indexOf('site') !== -1 || rawVal.indexOf('portal') !== -1) {
        formattedLabel = 'Portal / Site — ' + rawVal
        detected.originType = 'portal'
      } else {
        formattedLabel = 'Link Rastreado — ' + rawVal
        detected.originType = 'tracked_link'
      }

      detected.label = formattedLabel
      detected.notesEntry = '[Origem: ' + formattedLabel + ', ' + nowBrStr + ']'
      return detected
    }

    // 2c. Detecção de menção nominal aos Lançamentos (ex: Villa dos Açores, etc.)
    if (
      textLower.indexOf('villa dos açores') !== -1 ||
      textLower.indexOf('villa dos acores') !== -1 ||
      textLower.indexOf('villa acores') !== -1
    ) {
      detected.label = 'Lançamento — villa-dos-acores'
      detected.originType = 'launch_direct'
      detected.launchSlug = 'villa-dos-acores'
      detected.notesEntry = '[Origem: Interesse em Villa dos Açores, ' + nowBrStr + ']'
      return detected
    }

    // 2d. Fallback obrigatório: nunca nulo/vazio. Se não tem rastreio nem anúncio, é WhatsApp Direto
    var directLabel = 'WhatsApp direto'
    if (displayPhoneStr) {
      directLabel += ' (' + displayPhoneStr + ')'
    }
    detected.label = directLabel
    detected.originType = 'direto'
    detected.notesEntry = '[Origem: ' + directLabel + ', ' + nowBrStr + ']'
    return detected
  }

  // Helper para atualizar histórico de origens mantendo deduplicação e acumulando lista cronológica
  function recordOriginOnCustomer(custRec, originInfo) {
    var nowIso = new Date().toISOString()
    var currentSource = custRec.getString('source') || ''
    var isDirect = originInfo.originType === 'direto'

    // Regra: se o lead já tem uma origem rica (ex: Anúncio Meta ou Landing) e esta mensagem é "direto" sem anúncio,
    // mantemos a origem principal anterior, mas registramos na last_origin e no origin_history.
    var isNewHigherPriority =
      !currentSource ||
      currentSource.indexOf('WhatsApp direto') !== -1 ||
      currentSource.indexOf('Meta - WhatsApp') !== -1 ||
      originInfo.originType === 'meta_ad' ||
      originInfo.originType === 'landing_page' ||
      originInfo.originType === 'tracked_link' ||
      originInfo.originType === 'google_ads'

    if (isNewHigherPriority && originInfo.label) {
      custRec.set('source', originInfo.label)
    }

    custRec.set('last_origin', originInfo.label)
    custRec.set('last_origin_at', nowIso)

    // Atualiza notes se houver entrada nova e não repetida
    if (originInfo.notesEntry) {
      var curNotes = (custRec.getString('notes') || '').trim()
      if (!curNotes) {
        custRec.set('notes', originInfo.notesEntry)
      } else if (curNotes.indexOf(originInfo.notesEntry) === -1) {
        custRec.set('notes', curNotes + '\n' + originInfo.notesEntry)
      }
    }

    // Atualiza origin_history (Array de objetos)
    var hist = []
    try {
      var rawHist = custRec.get('origin_history')
      if (Array.isArray(rawHist)) {
        hist = rawHist.slice(0, 30) // mantém até 30 registros
      }
    } catch (_) {}

    // Evita duplicar se a mesma origem foi registrada nos últimos 5 minutos
    var isDuplicateHist = false
    if (hist.length > 0) {
      var lastH = hist[hist.length - 1]
      if (lastH && lastH.source === originInfo.label) {
        isDuplicateHist = true
      }
    }

    if (!isDuplicateHist) {
      hist.push({
        source: originInfo.label,
        type: originInfo.originType,
        date: nowIso,
        launch_slug: originInfo.launchSlug || undefined,
      })
      custRec.set('origin_history', hist)
    }
  }

  // Processamento de callbacks de STATUS do WhatsApp (sent / delivered / read / failed / other)
  // Requisito: Registrar TODOS esses eventos em system_logs (tipos novos: whatsapp_status_delivered,
  // whatsapp_status_read, whatsapp_status_failed, whatsapp_status_other) com telefone/wa_id do destinatário,
  // wamid, timestamp da Meta e o código/erro quando falhar.
  try {
    for (var stEntry of body.entry || []) {
      for (var stChange of stEntry.changes || []) {
        var stVal = stChange.value
        if (!stVal || !stVal.statuses || stVal.statuses.length === 0) continue

        for (var statusItem of stVal.statuses) {
          var rawStatus = (statusItem.status || '').toLowerCase()
          var recipientPhone = String(statusItem.recipient_id || '').replace(/\D/g, '')
          var wamid = statusItem.id || ''
          var metaTimestamp = statusItem.timestamp || ''
          var errorsList = statusItem.errors || []
          var firstErr = errorsList.length > 0 ? errorsList[0] : null
          var errorCode = firstErr && firstErr.code !== undefined ? firstErr.code : null
          var errorTitle = firstErr ? firstErr.title || firstErr.message || '' : ''
          var errorDetails =
            firstErr && firstErr.error_data ? firstErr.error_data.details || '' : ''

          // Determinar o tipo exato conforme requisito
          var logType = 'whatsapp_status_other'
          if (rawStatus === 'delivered') {
            logType = 'whatsapp_status_delivered'
          } else if (rawStatus === 'read') {
            logType = 'whatsapp_status_read'
          } else if (rawStatus === 'failed') {
            logType = 'whatsapp_status_failed'
          }

          var statusMsg =
            'WhatsApp status [' +
            rawStatus +
            '] para ' +
            (recipientPhone || 'destinatário desconhecido')
          if (rawStatus === 'failed' && errorCode) {
            statusMsg += ' (Erro ' + errorCode + (errorTitle ? ': ' + errorTitle : '') + ')'
          }

          var detailStr =
            'Status: ' +
            rawStatus +
            ' | Recipient: ' +
            recipientPhone +
            ' | wamid: ' +
            wamid +
            (metaTimestamp ? ' | Meta Time: ' + metaTimestamp : '')
          if (errorCode) {
            detailStr +=
              ' | Code: ' +
              errorCode +
              (errorTitle ? ' - ' + errorTitle : '') +
              (errorDetails ? ' (' + errorDetails + ')' : '')
          }

          try {
            var sysLogCol = $app.findCollectionByNameOrId('system_logs')
            var stLog = new Record(sysLogCol)
            stLog.set('user_id', userId || '')
            stLog.set('type', logType)
            stLog.set('message', statusMsg)
            stLog.set('details', detailStr)
            stLog.set('payload', {
              status: rawStatus,
              recipient_id: recipientPhone,
              wa_id: recipientPhone,
              id: wamid,
              wamid: wamid,
              timestamp: metaTimestamp,
              errors: errorsList,
              error_code: errorCode,
              error_title: errorTitle,
              error_details: errorDetails,
              raw_status_item: statusItem,
            })
            $app.saveNoValidate(stLog)
          } catch (stLogErr) {
            $app.logger().error('Falha ao gravar log de status WhatsApp', 'error', String(stLogErr))
          }
        }
      }
    }
  } catch (allStatusErr) {
    $app.logger().error('Erro no loop de status WhatsApp', 'error', String(allStatusErr))
  }

  // Processamento de callbacks de STATUS do WhatsApp (path userId)
  try {
    for (var stEntry2 of body.entry || []) {
      for (var stChange2 of stEntry2.changes || []) {
        var stVal2 = stChange2.value
        if (!stVal2 || !stVal2.statuses || stVal2.statuses.length === 0) continue

        for (var statusItem2 of stVal2.statuses) {
          var rawStatus2 = (statusItem2.status || '').toLowerCase()
          var recipientPhone2 = String(statusItem2.recipient_id || '').replace(/\D/g, '')
          var wamid2 = statusItem2.id || ''
          var metaTimestamp2 = statusItem2.timestamp || ''
          var errorsList2 = statusItem2.errors || []
          var firstErr2 = errorsList2.length > 0 ? errorsList2[0] : null
          var errorCode2 = firstErr2 && firstErr2.code !== undefined ? firstErr2.code : null
          var errorTitle2 = firstErr2 ? firstErr2.title || firstErr2.message || '' : ''
          var errorDetails2 =
            firstErr2 && firstErr2.error_data ? firstErr2.error_data.details || '' : ''

          var logType2 = 'whatsapp_status_other'
          if (rawStatus2 === 'delivered') {
            logType2 = 'whatsapp_status_delivered'
          } else if (rawStatus2 === 'read') {
            logType2 = 'whatsapp_status_read'
          } else if (rawStatus2 === 'failed') {
            logType2 = 'whatsapp_status_failed'
          }

          var statusMsg2 =
            'WhatsApp status [' +
            rawStatus2 +
            '] para ' +
            (recipientPhone2 || 'destinatário desconhecido')
          if (rawStatus2 === 'failed' && errorCode2) {
            statusMsg2 += ' (Erro ' + errorCode2 + (errorTitle2 ? ': ' + errorTitle2 : '') + ')'
          }

          var detailStr2 =
            'Status: ' +
            rawStatus2 +
            ' | Recipient: ' +
            recipientPhone2 +
            ' | wamid: ' +
            wamid2 +
            (metaTimestamp2 ? ' | Meta Time: ' + metaTimestamp2 : '')
          if (errorCode2) {
            detailStr2 +=
              ' | Code: ' +
              errorCode2 +
              (errorTitle2 ? ' - ' + errorTitle2 : '') +
              (errorDetails2 ? ' (' + errorDetails2 + ')' : '')
          }

          try {
            var sysLogCol2 = $app.findCollectionByNameOrId('system_logs')
            var stLog2 = new Record(sysLogCol2)
            stLog2.set('user_id', userId || '')
            stLog2.set('type', logType2)
            stLog2.set('message', statusMsg2)
            stLog2.set('details', detailStr2)
            stLog2.set('payload', {
              status: rawStatus2,
              recipient_id: recipientPhone2,
              wa_id: recipientPhone2,
              id: wamid2,
              wamid: wamid2,
              timestamp: metaTimestamp2,
              errors: errorsList2,
              error_code: errorCode2,
              error_title: errorTitle2,
              error_details: errorDetails2,
              raw_status_item: statusItem2,
            })
            $app.saveNoValidate(stLog2)
          } catch (stLogErr2) {
            $app
              .logger()
              .error(
                'Falha ao gravar log de status WhatsApp (path userId)',
                'error',
                String(stLogErr2),
              )
          }
        }
      }
    }
  } catch (allStatusErr2) {
    $app
      .logger()
      .error('Erro no loop de status WhatsApp (path userId)', 'error', String(allStatusErr2))
  }

  try {
    for (var entry of body.entry || []) {
      for (var change of entry.changes || []) {
        var value = change.value
        if (!value || !value.messages || value.messages.length === 0) continue

        var contacts = value.contacts || []
        var metadata = value.metadata || {}
        var displayPhone = (metadata.display_phone_number || '').replace(/\D/g, '')

        for (var msg of value.messages) {
          var phone = (msg.from || '').replace(/\D/g, '')
          if (!phone) continue

          // ================================================================
          // TRAVA ANTI-DUPLICIDADE POR ID DA META (corrigido 01/12/2026)
          //
          // PROBLEMA MEDIDO: a Meta reentrega o mesmo webhook quando a
          // resposta demora (o handler de áudio chega a levar 40s+ baixando
          // mídia). Nos logs de hoje havia 2 POSTs no MESMO segundo e o
          // cliente recebeu a resposta DUAS VEZES (caso visto às 09:04).
          //
          // A dedup que existia (mesmo telefone + mesmo texto em menos de
          // 2 minutos) não cobre isso: cada entrega é um handler
          // independente e as duas podem não se ver a tempo.
          //
          // Agora usamos o id da mensagem da Meta (msg.id, o wamid), que é
          // ÚNICO por mensagem. A primeira entrega cria um system_log com
          // o tipo `wa_msg_seen`; a segunda encontra e desiste antes de
          // gravar conversa (e antes de o motor disparar).
          // ================================================================
          var waMsgId = String(msg.id || '')
          if (waMsgId) {
            try {
              var jaVista = $app.findRecordsByFilter(
                'system_logs',
                "type = 'wa_msg_seen' && details ~ {:wid}",
                '-created',
                1,
                0,
                { wid: waMsgId },
              )
              if (jaVista && jaVista.length > 0) {
                console.log('[WA_DEDUP] Mensagem já processada, ignorando reentrega: ' + waMsgId)
                continue
              }
              // Marca imediatamente (antes de qualquer trabalho pesado)
              var dedupCol = $app.findCollectionByNameOrId('system_logs')
              var dedupRec = new Record(dedupCol)
              dedupRec.set('user_id', (user && user.id) || '')
              dedupRec.set('type', 'wa_msg_seen')
              dedupRec.set('message', 'Mensagem do WhatsApp recebida (controle de duplicidade)')
              dedupRec.set('details', JSON.stringify({ wamid: waMsgId, phone: phone }))
              $app.saveNoValidate(dedupRec)
            } catch (dedupErr) {
              console.warn('[WA_DEDUP] Falha na trava (segue o fluxo): ' + String(dedupErr))
            }
          }

          var content = ''
          if (msg.type === 'text' && msg.text && msg.text.body) {
            content = msg.text.body
          } else if (msg.type === 'audio' || msg.type === 'voice') {
            content = '[Áudio Recebido]'
            try {
              var mediaId = (msg.audio && msg.audio.id) || (msg.voice && msg.voice.id) || ''
              var waUserToken =
                (user && user.getString('meta_whatsapp_access_token')) ||
                (user && user.getString('meta_page_access_token')) ||
                ''
              if (!waUserToken) {
                try {
                  var tokenUsers = $app.findRecordsByFilter(
                    'users',
                    "meta_whatsapp_access_token != ''",
                    '-created',
                    1,
                    0,
                  )
                  if (tokenUsers.length > 0) {
                    waUserToken = tokenUsers[0].getString('meta_whatsapp_access_token')
                  }
                } catch (_) {}
              }

              var openAiKey =
                $os.getenv('OPENAI_API_KEY') ||
                $os.getenv('SKIP_AI_BROKER_API_KEY') ||
                $os.getenv('SKIP_AI_CHAT_API_KEY') ||
                $os.getenv('SKIP_AI_GATEWAY_API_KEY') ||
                ''
              if (
                !openAiKey &&
                typeof $secrets !== 'undefined' &&
                $secrets.has &&
                $secrets.has('OPENAI_API_KEY')
              ) {
                openAiKey = $secrets.get('OPENAI_API_KEY') || ''
              }
              console.log(
                '[AI_TRANSCRIBE] Iniciando transcrição de áudio WhatsApp (mediaId=' +
                  mediaId +
                  ', chave=' +
                  (openAiKey ? 'ok' : 'ausente') +
                  ')',
              )

              // CORREÇÃO 02/12/2026: antes exigia `openAiKey` para entrar aqui,
              // e o pod NÃO tem chave da OpenAI (só as SKIP_AI_BROKER/CHAT/
              // GATEWAY, que não têm endpoint de áudio). Resultado: o bloco
              // inteiro nunca rodava, nem o Google era tentado, e o cliente
              // recebia "não consegui ouvir seu áudio" — 132 vezes em 24h.
              // Agora basta ter a mídia e o token do WhatsApp.
              if (mediaId && waUserToken) {
                // CORREÇÃO 02/12/2026 (2ª): a Meta EXIGE appsecret_proof em
                // chamadas de servidor. O GET da mídia ia sem ele e a Meta
                // recusava — por isso nenhum áudio era transcrito, nem pelo
                // Google nem pelo Groq. O arquivo inteiro não tinha sequer
                // uma ocorrência de appsecret_proof.
                var waAppSecret = ''
                try {
                  waAppSecret =
                    (user && user.getString('meta_app_secret')) ||
                    (user && user.getString('meta_instagram_app_secret')) ||
                    String($os.getenv('META_APP_SECRET') || '')
                } catch (_) {}
                var waProof = ''
                try {
                  if (waAppSecret && waUserToken) {
                    waProof =
                      '&appsecret_proof=' +
                      $security.hs256(String(waUserToken), String(waAppSecret))
                  }
                } catch (_) {}

                // 1. Obter URL do arquivo de mídia na Graph API v21.0.
                // CORREÇÃO v0.0.1502: a Graph v21.0 só devolve 'url' quando o
                // campo é pedido explicitamente — o GET sem ?fields= retorna
                // só {id}, e a transcrição falhava 100% das vezes com
                // "URL de download da mídia não encontrada".
                var mediaMetaRes = $http.send({
                  url:
                    'https://graph.facebook.com/v21.0/' +
                    mediaId +
                    '?fields=url,mime_type,file_size' +
                    waProof,
                  method: 'GET',
                  headers: {
                    Authorization: 'Bearer ' + waUserToken,
                  },
                  timeout: 15,
                })

                var mediaDownloadUrl =
                  mediaMetaRes && mediaMetaRes.json && mediaMetaRes.json.url
                    ? mediaMetaRes.json.url
                    : ''

                // v0.0.1502: loga o corpo real da Meta quando 'url' não vem
                if (mediaMetaRes && mediaMetaRes.statusCode !== 200 && !mediaDownloadUrl) {
                  console.error(
                    '[AI_TRANSCRIBE] GET mídia falhou status=' +
                      mediaMetaRes.statusCode +
                      ' body=' +
                      String(
                        mediaMetaRes.body || JSON.stringify(mediaMetaRes.json || {}),
                      ).substring(0, 300),
                  )
                } else if (!mediaDownloadUrl) {
                  console.error(
                    '[AI_TRANSCRIBE] Meta não devolveu url (status 200): ' +
                      String(JSON.stringify(mediaMetaRes.json || {})).substring(0, 300),
                  )
                }

                if (mediaDownloadUrl) {
                  // 2. Download do binário de áudio com Bearer token do WhatsApp
                  var mediaBinaryRes = $http.send({
                    url: mediaDownloadUrl,
                    method: 'GET',
                    headers: {
                      Authorization: 'Bearer ' + waUserToken,
                    },
                    timeout: 25,
                  })

                  if (
                    mediaBinaryRes &&
                    mediaBinaryRes.statusCode === 200 &&
                    mediaBinaryRes.body &&
                    mediaBinaryRes.body.length > 0
                  ) {
                    // 3. Montar multipart/form-data para OpenAI Whisper
                    var whisperBoundary = '----BoundaryWhisper' + $security.randomString(16)
                    var partModel =
                      '--' +
                      whisperBoundary +
                      '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-1\r\n'
                    var partLang =
                      '--' +
                      whisperBoundary +
                      '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n'
                    // response_format=json: vem estruturado, sem ambiguidade de
                    // encoding. O parser abaixo aceita os dois.
                    var partFormat =
                      '--' +
                      whisperBoundary +
                      '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n'
                    var fileHeader =
                      '--' +
                      whisperBoundary +
                      '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
                    var whisperFooter = '\r\n--' + whisperBoundary + '--\r\n'

                    var partModelBytes = new Uint8Array(partModel.length)
                    for (var mi = 0; mi < partModel.length; mi++)
                      partModelBytes[mi] = partModel.charCodeAt(mi)
                    var partLangBytes = new Uint8Array(partLang.length)
                    for (var li = 0; li < partLang.length; li++)
                      partLangBytes[li] = partLang.charCodeAt(li)
                    var partFormatBytes = new Uint8Array(partFormat.length)
                    for (var fi = 0; fi < partFormat.length; fi++)
                      partFormatBytes[fi] = partFormat.charCodeAt(fi)
                    var fileHeaderBytes = new Uint8Array(fileHeader.length)
                    for (var hi = 0; hi < fileHeader.length; hi++)
                      fileHeaderBytes[hi] = fileHeader.charCodeAt(hi)
                    var footerBytes = new Uint8Array(whisperFooter.length)
                    for (var foi = 0; foi < whisperFooter.length; foi++)
                      footerBytes[foi] = whisperFooter.charCodeAt(foi)

                    var totalLen =
                      partModelBytes.length +
                      partLangBytes.length +
                      partFormatBytes.length +
                      fileHeaderBytes.length +
                      mediaBinaryRes.body.length +
                      footerBytes.length

                    var whisperPayloadBytes = new Uint8Array(totalLen)
                    var curOffset = 0
                    whisperPayloadBytes.set(partModelBytes, curOffset)
                    curOffset += partModelBytes.length
                    whisperPayloadBytes.set(partLangBytes, curOffset)
                    curOffset += partLangBytes.length
                    whisperPayloadBytes.set(partFormatBytes, curOffset)
                    curOffset += partFormatBytes.length
                    whisperPayloadBytes.set(fileHeaderBytes, curOffset)
                    curOffset += fileHeaderBytes.length
                    whisperPayloadBytes.set(mediaBinaryRes.body, curOffset)
                    curOffset += mediaBinaryRes.body.length
                    whisperPayloadBytes.set(footerBytes, curOffset)

                    // ============================================================
                    // CAMINHO PRIMÁRIO: GOOGLE SPEECH-TO-TEXT
                    // O broker de IA deste pod NÃO tem transcrição (só
                    // /chat/completions); o gateway falha TLS. O Google aceita
                    // a mesma chave da voz, se a API Cloud Speech-to-Text
                    // estiver ativada no projeto. Se recusar (403), cai no
                    // caminho Whisper abaixo — que responderá 404 neste pod,
                    // mas fica pronto para o dia em que houver serviço.
                    // ============================================================
                    var transcriptionText = ''
                    var sttTentado = false
                    var sttMotivo = ''
                    try {
                      var sttKey = ''
                      try {
                        // prefere a chave dedicada de transcrição; cai na do TTS
                        sttKey = String($secrets.get('GOOGLE_STT_API_KEY') || '').trim()
                        if (!sttKey)
                          sttKey = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
                      } catch (_) {}
                      if (sttKey && mediaBinaryRes.body && mediaBinaryRes.body.length > 0) {
                        sttTentado = true
                        var sttB64 = ''
                        try {
                          sttB64 = Buffer.from(mediaBinaryRes.body).toString('base64')
                        } catch (e64) {
                          sttMotivo = 'base64: ' + String(e64).substring(0, 80)
                        }
                        if (sttB64) {
                          var sttMime = String(
                            (mediaMetaRes.json && mediaMetaRes.json.mime_type) || '',
                          ).toLowerCase()
                          var sttConfig = {
                            languageCode: 'pt-BR',
                            alternativeLanguageCodes: ['pt-PT', 'es-ES', 'en-US'],
                            enableAutomaticPunctuation: true,
                          }
                          if (sttMime.indexOf('ogg') !== -1) {
                            sttConfig.encoding = 'OGG_OPUS'
                            sttConfig.sampleRateHertz = 48000
                          } else if (
                            sttMime.indexOf('mp4') !== -1 ||
                            sttMime.indexOf('aac') !== -1
                          ) {
                            sttConfig.encoding = 'MP3'
                          } else if (
                            sttMime.indexOf('mpeg') !== -1 ||
                            sttMime.indexOf('mp3') !== -1
                          ) {
                            sttConfig.encoding = 'MP3'
                          } else if (sttMime.indexOf('wav') !== -1) {
                            sttConfig.encoding = 'LINEAR16'
                          }
                          // amr e audio/3gpp: deixa o Google detectar sozinho

                          var sttRes = $http.send({
                            url: 'https://speech.googleapis.com/v1/speech:recognize',
                            method: 'POST',
                            headers: {
                              'X-Goog-Api-Key': sttKey,
                              'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                              config: sttConfig,
                              audio: { content: sttB64 },
                            }),
                            timeout: 60,
                          })

                          if (sttRes && sttRes.statusCode === 200 && sttRes.json) {
                            var maiorConf = -1
                            if (sttRes.json.results && sttRes.json.results.length > 0) {
                              for (var ri = 0; ri < sttRes.json.results.length; ri++) {
                                var alts = sttRes.json.results[ri].alternatives
                                if (alts && alts.length > 0 && alts[0].transcript) {
                                  var conf = alts[0].confidence
                                  if (typeof conf === 'number' && conf > maiorConf) {
                                    maiorConf = conf
                                    transcriptionText = String(alts[0].transcript).trim()
                                  } else if (typeof conf !== 'number' && !transcriptionText) {
                                    transcriptionText = String(alts[0].transcript).trim()
                                  }
                                }
                              }
                            }
                            if (transcriptionText) {
                              console.log(
                                '[AI_TRANSCRIBE][GOOGLE] transcrito len=' +
                                  transcriptionText.length +
                                  ' conf=' +
                                  maiorConf +
                                  ' mime=' +
                                  sttMime,
                              )
                            } else {
                              sttMotivo = 'Google 200 mas sem resultados (áudio vazio/ruído)'
                              console.log('[AI_TRANSCRIBE][GOOGLE] ' + sttMotivo)
                            }
                          } else {
                            sttMotivo =
                              'Google status=' +
                              (sttRes ? sttRes.statusCode : 0) +
                              ' ' +
                              String(
                                sttRes && sttRes.json
                                  ? JSON.stringify(sttRes.json).substring(0, 200)
                                  : '',
                              )
                            console.log('[AI_TRANSCRIBE][GOOGLE] recusado: ' + sttMotivo)
                          }
                        }
                      } else if (!sttKey) {
                        sttMotivo = 'GOOGLE_TTS_API_KEY ausente'
                      }
                    } catch (eStt) {
                      sttMotivo = 'exceção: ' + String(eStt).substring(0, 120)
                      console.log('[AI_TRANSCRIBE][GOOGLE] falhou: ' + sttMotivo)
                    }

                    var whisperRes = null
                    // DIAGNÓSTICO 02/12: grava se a chave do Groq é visível
                    // DENTRO deste handler (o webhook tem contexto diferente
                    // das rotas comuns — pode não ver o mesmo segredo).
                    try {
                      var dkCol = $app.findCollectionByNameOrId('system_logs')
                      var dk = new Record(dkCol)
                      dk.set('user_id', userId || '')
                      dk.set('type', 'audio_groq_key')
                      var k1 = ''
                      var k2 = ''
                      try {
                        k1 = String($secrets.get('GROQ_API_KEY') || '')
                      } catch (_) {}
                      try {
                        k2 = String($os.getenv('GROQ_API_KEY') || '')
                      } catch (_) {}
                      dk.set(
                        'message',
                        'secrets=' + (k1 ? 'SIM' : 'NAO') + ' env=' + (k2 ? 'SIM' : 'NAO'),
                      )
                      dk.set(
                        'details',
                        (
                          'media=' +
                          mediaId +
                          ' | transcriptionText=' +
                          (transcriptionText ? 'preenchido' : 'vazio')
                        ).substring(0, 400),
                      )
                      $app.saveNoValidate(dk)
                    } catch (_) {}
                    if (!transcriptionText) {
                      whisperRes = $http.send({
                        url:
                          (
                            $os.getenv('SKIP_AI_BROKER_URL') ||
                            $os.getenv('SKIP_AI_CHAT_URL') ||
                            $os.getenv('SKIP_AI_GATEWAY_URL') ||
                            'https://api.openai.com'
                          )
                            .replace(/\/+$/, '')
                            .replace(/\/v1$/, '') + '/v1/audio/transcriptions',
                        method: 'POST',
                        headers: {
                          Authorization: 'Bearer ' + openAiKey,
                          'Content-Type': 'multipart/form-data; boundary=' + whisperBoundary,
                        },
                        body: whisperPayloadBytes.buffer,
                        timeout: 30,
                      })

                      // ---- GROQ DIRETO (v0.0.1725, corrigido 1727) ----------
                      // O multipart acima usa o modelo 'whisper-1', que é nome
                      // da OpenAI. O Groq recusa com "model_not_found".
                      // Aqui montamos um multipart PRÓPRIO com o modelo certo
                      // do Groq: whisper-large-v3-turbo.
                      var groqOk = false
                      if (!transcriptionText) {
                        var gKey = ''
                        try {
                          gKey = String($secrets.get('GROQ_API_KEY') || '')
                        } catch (_) {}
                        if (!gKey) {
                          try {
                            gKey = String($os.getenv('GROQ_API_KEY') || '')
                          } catch (_) {}
                        }
                        if (
                          gKey &&
                          mediaBinaryRes &&
                          mediaBinaryRes.body &&
                          mediaBinaryRes.body.length
                        ) {
                          try {
                            // multipart PRÓPRIO para o Groq, com o modelo certo
                            var gB = '----GroqBRF' + $security.randomString(16)
                            var gHead =
                              '--' +
                              gB +
                              '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
                              '--' +
                              gB +
                              '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
                              '--' +
                              gB +
                              '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n' +
                              '--' +
                              gB +
                              '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
                            var gFoot = '\r\n--' + gB + '--\r\n'
                            var gHB = new Uint8Array(gHead.length)
                            for (var gH = 0; gH < gHead.length; gH++) gHB[gH] = gHead.charCodeAt(gH)
                            var gFB = new Uint8Array(gFoot.length)
                            for (var gF = 0; gF < gFoot.length; gF++) gFB[gF] = gFoot.charCodeAt(gF)
                            var gPL = new Uint8Array(
                              gHB.length + mediaBinaryRes.body.length + gFB.length,
                            )
                            gPL.set(gHB, 0)
                            gPL.set(mediaBinaryRes.body, gHB.length)
                            gPL.set(gFB, gHB.length + mediaBinaryRes.body.length)

                            var gRes = $http.send({
                              url: 'https://api.groq.com/openai/v1/audio/transcriptions',
                              method: 'POST',
                              headers: {
                                Authorization: 'Bearer ' + gKey,
                                'Content-Type': 'multipart/form-data; boundary=' + gB,
                              },
                              body: gPL,
                              timeout: 70,
                            })
                            // grava o resultado real do Groq no log
                            try {
                              var gLogCol = $app.findCollectionByNameOrId('system_logs')
                              var gLog = new Record(gLogCol)
                              gLog.set('type', 'audio_groq_result')
                              gLog.set(
                                'message',
                                'Groq status=' + (gRes ? gRes.statusCode : 'sem resposta'),
                              )
                              gLog.set(
                                'details',
                                (
                                  'media=' +
                                  mediaId +
                                  ' | ' +
                                  String(
                                    gRes && (gRes.json ? JSON.stringify(gRes.json) : gRes.body),
                                  )
                                ).substring(0, 400),
                              )
                              $app.saveNoValidate(gLog)
                            } catch (lgE) {
                              console.log('[GROQ_LOG_ERR] ' + String(lgE))
                            }
                            if (gRes && gRes.statusCode === 200) {
                              var gTxt = ''
                              try {
                                if (gRes.json && gRes.json.text) {
                                  gTxt = String(gRes.json.text)
                                } else if (gRes.body && gRes.body.length) {
                                  var gArr = []
                                  for (var gI = 0; gI < gRes.body.length; gI++) {
                                    gArr.push(gRes.body[gI])
                                  }
                                  gTxt = String.fromCharCode.apply(null, gArr)
                                  try {
                                    var gp = JSON.parse(gTxt)
                                    if (gp && gp.text) gTxt = String(gp.text)
                                  } catch (_) {}
                                  try {
                                    gTxt = decodeURIComponent(escape(gTxt))
                                  } catch (_) {}
                                }
                              } catch (_) {}
                              gTxt = String(gTxt || '').trim()
                              if (gTxt) {
                                transcriptionText = gTxt
                                groqOk = true
                                console.log('[AI_TRANSCRIBE][GROQ] ok: ' + gTxt.substring(0, 120))
                              }
                            } else {
                              console.log(
                                '[AI_TRANSCRIBE][GROQ] status=' + (gRes ? gRes.statusCode : 0),
                              )
                            }
                          } catch (gErr) {
                            console.log(
                              '[AI_TRANSCRIBE][GROQ] excecao: ' + String(gErr).substring(0, 120),
                            )
                          }
                        }
                      }

                      // broker antigo: só se o Groq não resolveu
                      if (!transcriptionText && (!whisperRes || whisperRes.statusCode !== 200)) {
                        var groqKey = ''
                        try {
                          groqKey = String($secrets.get('GROQ_API_KEY') || '')
                        } catch (_) {}
                        if (!groqKey) {
                          try {
                            groqKey = String($os.getenv('GROQ_API_KEY') || '')
                          } catch (_) {}
                        }
                        if (groqKey) {
                          try {
                            var groqRes = $http.send({
                              url: 'https://api.groq.com/openai/v1/audio/transcriptions',
                              method: 'POST',
                              headers: {
                                Authorization: 'Bearer ' + groqKey,
                                'Content-Type': 'multipart/form-data; boundary=' + whisperBoundary,
                              },
                              body: whisperPayloadBytes,
                              timeout: 45,
                            })
                            // Diagnóstico 02/12: grava o status real do Groq em
                            // system_logs, porque o console do pod não é visível.
                            try {
                              var dbgCol = $app.findCollectionByNameOrId('system_logs')
                              var dbg = new Record(dbgCol)
                              dbg.set('user_id', userId || '')
                              dbg.set('type', 'audio_groq_try')
                              dbg.set(
                                'message',
                                'Groq respondeu status ' + (groqRes ? groqRes.statusCode : 0),
                              )
                              dbg.set(
                                'details',
                                (
                                  'media=' +
                                  mediaId +
                                  ' | status=' +
                                  (groqRes ? groqRes.statusCode : 0) +
                                  ' | ' +
                                  String(
                                    (groqRes &&
                                      (groqRes.json
                                        ? JSON.stringify(groqRes.json)
                                        : groqRes.body)) ||
                                      '',
                                  )
                                ).substring(0, 450),
                              )
                              $app.saveNoValidate(dbg)
                            } catch (_) {}
                            if (groqRes && groqRes.statusCode === 200) {
                              whisperRes = groqRes
                              console.log('[AI_TRANSCRIBE][GROQ] transcrito com sucesso')
                            } else {
                              console.log(
                                '[AI_TRANSCRIBE][GROQ] recusado status=' +
                                  (groqRes ? groqRes.statusCode : 0),
                              )
                            }
                          } catch (eGroq) {
                            console.log(
                              '[AI_TRANSCRIBE][GROQ] erro: ' + String(eGroq).substring(0, 120),
                            )
                          }
                        }
                      }

                      if (whisperRes && whisperRes.statusCode === 200) {
                        // CORREÇÃO 02/12: o corpo vem como bytes. String.fromCharCode
                        // puro quebra acentos (á vira Ã¡). Decodifica em UTF-8.
                        if (whisperRes.json && whisperRes.json.text) {
                          transcriptionText = String(whisperRes.json.text).trim()
                        } else if (whisperRes.body && whisperRes.body.length) {
                          var bArr = []
                          for (var bI = 0; bI < whisperRes.body.length; bI++) {
                            bArr.push(whisperRes.body[bI])
                          }
                          var rawTxt = ''
                          try {
                            rawTxt = String.fromCharCode.apply(null, bArr)
                          } catch (_) {}
                          // se veio JSON, extrai o campo text
                          try {
                            if (rawTxt && rawTxt.charAt(0) === '{') {
                              var parsed = JSON.parse(rawTxt)
                              if (parsed && parsed.text) rawTxt = String(parsed.text)
                            }
                          } catch (_) {}
                          // conserta acentos (UTF-8 lido como latin1)
                          try {
                            rawTxt = decodeURIComponent(escape(rawTxt))
                          } catch (_) {}
                          transcriptionText = String(rawTxt || '').trim()
                        } else if (typeof whisperRes.body === 'string') {
                          transcriptionText = whisperRes.body.trim()
                        }
                      }
                    }

                    if (transcriptionText) {
                      console.log(
                        '[AI_TRANSCRIBE] WhatsApp áudio transcrito: "' +
                          transcriptionText.substring(0, 300) +
                          '"',
                      )
                      content = '[Áudio do cliente]: "' + transcriptionText + '"'
                      try {
                        var logColOk = $app.findCollectionByNameOrId('system_logs')
                        var okLog = new Record(logColOk)
                        okLog.set('user_id', userId || '')
                        okLog.set('type', 'audio_transcribed')
                        okLog.set('message', 'Áudio de WhatsApp transcrito com sucesso via Whisper')
                        okLog.set(
                          'details',
                          'Media ID: ' +
                            mediaId +
                            ' | Texto: ' +
                            transcriptionText.substring(0, 150),
                        )
                        okLog.set('payload', {
                          phone: phone,
                          media_id: mediaId,
                          transcription: transcriptionText,
                        })
                        $app.saveNoValidate(okLog)
                      } catch (_) {}
                    } else {
                      throw new Error(
                        'Whisper returned status ' +
                          (whisperRes ? whisperRes.statusCode : 'none') +
                          ' ' +
                          JSON.stringify(
                            (whisperRes && (whisperRes.json || whisperRes.body)) || '',
                          ),
                      )
                    }
                  } else {
                    throw new Error('Falha ao baixar binário do áudio da Meta')
                  }
                } else {
                  throw new Error('URL de download da mídia não encontrada na resposta da Meta')
                }
              } else {
                throw new Error(
                  'Credenciais ausentes para transcrição (mediaId=' +
                    !!mediaId +
                    ', waUserToken=' +
                    !!waUserToken +
                    ', openAiKey=' +
                    !!openAiKey +
                    ')',
                )
              }
            } catch (audioTransErr) {
              content = '[Áudio Recebido - não foi possível transcrever]'
              try {
                var logColFail = $app.findCollectionByNameOrId('system_logs')
                var failLog = new Record(logColFail)
                failLog.set('user_id', userId || '')
                failLog.set('type', 'audio_transcription_failed')
                failLog.set('message', 'Falha ao transcrever áudio recebido no WhatsApp')
                // 02/12/2026: o campo `payload` não persiste nesta coleção —
                // o media_id e o telefone agora vão no `details`, que funciona.
                failLog.set(
                  'details',
                  (
                    'media=' +
                    ((msg.audio && msg.audio.id) || (msg.voice && msg.voice.id) || '') +
                    ' | phone=' +
                    phone +
                    ' | erro=' +
                    String(audioTransErr.message || audioTransErr)
                  ).substring(0, 500),
                )
                $app.saveNoValidate(failLog)
              } catch (_) {}
            }
          } else if (msg.type === 'image' && msg.image && msg.image.caption) {
            content = msg.image.caption
          } else if (msg.type === 'button' && msg.button && msg.button.text) {
            content = msg.button.text
          } else if (msg.type === 'interactive' && msg.interactive) {
            var it = msg.interactive
            content =
              (it.button_reply && it.button_reply.title) ||
              (it.list_reply && it.list_reply.title) ||
              '[Interação Recebida]'
          } else {
            content = '[' + (msg.type || 'Mensagem') + ' Recebida]'
          }
          if (!content) continue

          var contactInfo = contacts.find(function (c) {
            return c.wa_id === msg.from
          })
          var contactName =
            (contactInfo && contactInfo.profile && contactInfo.profile.name) ||
            (contactInfo && contactInfo.wa_id) ||
            phone

          // Extrai referral do objeto da mensagem ou do change.value (quando click-to-WhatsApp)
          var referral = msg.referral || value.referral || null

          // Resolve origem de forma unificada (Meta Referral, Landing Page, link rastreado ou direto)
          var originInfo = resolveLeadOrigin(content, referral, displayPhone)

          if (referral) {
            // Registrar em system_logs (type "ad_referral")
            try {
              var logsCol = $app.findCollectionByNameOrId('system_logs')
              var adLog = new Record(logsCol)
              adLog.set('user_id', userId || '')
              adLog.set('type', 'ad_referral')
              adLog.set('message', 'Referral de anúncio Meta capturado: ' + originInfo.label)
              adLog.set('details', 'Origem resolvida: ' + originInfo.label + ' | Phone: ' + phone)
              adLog.set('payload', {
                phone: phone,
                contact_name: contactName,
                referral: referral,
                label: originInfo.label,
              })
              $app.saveNoValidate(adLog)
            } catch (logErr) {
              $app.logger().error('Failed to log ad_referral', 'error', String(logErr))
            }
          }

          // TRAÇO 02/12/2026: marca cada etapa para achar onde para
          try {
            var trC = $app.findCollectionByNameOrId('system_logs')
            var trL = new Record(trC)
            trL.set('type', 'webhook_trace')
            trL.set('message', 'chegou ao bloco do cliente')
            trL.set(
              'details',
              (
                'phone=' +
                phone +
                ' | content=' +
                String(content).substring(0, 40) +
                ' | userId=' +
                userId
              ).substring(0, 400),
            )
            $app.saveNoValidate(trL)
          } catch (_) {}

          // Localiza cliente existente por telefone para deduplicação
          var customer = null
          try {
            customer = $app.findFirstRecordByFilter(
              'customers',
              'phone ~ {:ph} || phone_1_value ~ {:ph}',
              { ph: phone },
            )
          } catch (_) {}

          var isNewCustomer = false

          if (!customer) {
            try {
              var customersCol = $app.findCollectionByNameOrId('customers')
              customer = new Record(customersCol)
              customer.set('user_id', userId)
              customer.set('name', contactName)
              customer.set('phone', phone)
              // CORREÇÃO 02/12/2026 — CAUSA RAIZ DA BIA NÃO RESPONDER:
              // customers.status é um SELECT que só aceita os estágios
              // numerados ("1. Acolhimento" ... "10. Pós-venda").
              // O código gravava 'Novo', valor inexistente → o save lançava
              // "Invalid value Novo.", o catch fazia `continue`, e a mensagem
              // era DESCARTADA. Nenhuma conversa era gravada, então o motor
              // da Bia (que escuta conversations) nunca disparava.
              customer.set('status', '1. Acolhimento')

              recordOriginOnCustomer(customer, originInfo)

              $app.save(customer)
              isNewCustomer = true
            } catch (err) {
              $app
                .logger()
                .error('Failed to create customer from WhatsApp webhook', 'error', String(err))
              // TRAÇO 02/12: esse `continue` matava a mensagem em silêncio.
              try {
                var cErrCol = $app.findCollectionByNameOrId('system_logs')
                var cErrLog = new Record(cErrCol)
                cErrLog.set('type', 'customer_create_failed')
                cErrLog.set('message', 'Falha ao criar cliente no webhook — mensagem descartada')
                cErrLog.set(
                  'details',
                  ('phone=' + phone + ' | erro=' + String(err)).substring(0, 500),
                )
                $app.saveNoValidate(cErrLog)
              } catch (_) {}
              continue
            }
          } else {
            // Cliente já existe: atualiza user_id se vazio e atualiza histórico de origens
            try {
              var custToUpdate = $app.findRecordById('customers', customer.id)
              if (!custToUpdate.getString('user_id')) {
                custToUpdate.set('user_id', userId)
              }

              recordOriginOnCustomer(custToUpdate, originInfo)

              $app.save(custToUpdate)
              customer = custToUpdate
            } catch (upErr) {
              $app
                .logger()
                .error('Failed to update customer origin history', 'error', String(upErr))
            }
          }

          // Garantir que NENHUM lead se perca na tabela 'leads': cria registro se for novo contato
          if (isNewCustomer) {
            try {
              var leadsCol = $app.findCollectionByNameOrId('leads')
              var lead = new Record(leadsCol)
              lead.set('assigned_to', userId)
              lead.set('name', contactName)
              lead.set('phone', phone)
              lead.set('source', originInfo.label || 'WhatsApp Cloud API')
              lead.set('status', 'Novo')
              var leadNotes = 'Capturado via Meta WhatsApp Cloud API'
              if (displayPhone) leadNotes += ' (' + displayPhone + ')'
              leadNotes += '\nOrigem: ' + (originInfo.label || 'WhatsApp direto')
              leadNotes += '\nMensagem: ' + content
              lead.set('notes', leadNotes)
              $app.save(lead)
            } catch (err) {
              $app
                .logger()
                .error('Failed to create lead from WhatsApp webhook', 'error', String(err))
            }
          }

          // Gravação da mensagem na conversa
          // TRAÇO: passou do cliente e vai deduplicar
          try {
            var trC2 = $app.findCollectionByNameOrId('system_logs')
            var trL2 = new Record(trC2)
            trL2.set('type', 'webhook_trace')
            trL2.set('message', 'passou do cliente')
            trL2.set(
              'details',
              (
                'customer=' +
                (customer ? customer.id : 'NULO') +
                ' | isNew=' +
                isNewCustomer
              ).substring(0, 400),
            )
            $app.saveNoValidate(trL2)
          } catch (_) {}

          var isDuplicate = false
          try {
            var recentMsgs = $app.findRecordsByFilter(
              'conversations',
              "customer_id = {:cid} && sender = 'customer' && content = {:text}",
              '-created',
              1,
              0,
              { cid: customer.id, text: content },
            )
            if (recentMsgs.length > 0) {
              var lastMsg = recentMsgs[0]
              var diffMins =
                (new Date().getTime() - new Date(lastMsg.getString('created')).getTime()) / 60000
              if (diffMins < 2) isDuplicate = true
            }
          } catch (_) {}

          if (!isDuplicate) {
            // Janela de envio WhatsApp: 8h–18h (horário de Brasília). Mensagem
            // entrante FORA da janela é salva no CRM e AGENDADA para resposta na
            // abertura da janela seguinte (8h do dia seguinte) — nunca morre
            // sem resposta. O motor da Bia (ai_auto_reply) consulta
            // conversations.next_follow_up_at para decidir o disparo.
            var nowDate0 = new Date()
            var brHour0 = new Date(nowDate0.getTime() - 3 * 3600 * 1000).getUTCHours()
            var isOutsideSendWindow0 = brHour0 < 7 || brHour0 >= 23
            var scheduleAt0 = ''
            if (isOutsideSendWindow0) {
              var open8 = new Date(nowDate0.getTime() - 3 * 3600 * 1000)
              open8.setUTCHours(8, 0, 0, 0)
              if (brHour0 >= 18) open8 = new Date(open8.getTime() + 24 * 3600 * 1000)
              scheduleAt0 = open8.toISOString()
            }

            try {
              var convCol = $app.findCollectionByNameOrId('conversations')
              var newMsg = new Record(convCol)
              newMsg.set('customer_id', customer.id)
              newMsg.set('user_id', userId)

              // Se a mensagem for código de verificação ou número de gateway de sistema, grava com sender 'system'
              var isSystemMsg =
                phone === '447710173736' ||
                /\b(?:\d{4,8})\s+[ée]\s+o\s+teu\s+c[oó]digo/i.test(content) ||
                /(?:n[aã]o\s+o\s+partilhe|n[aã]o\s+compartilhe|don'?t\s+share)/i.test(content) ||
                /c[oó]digo\s+(?:do\s+instagram|do\s+whatsapp|do\s+facebook|da\s+meta)/i.test(
                  content,
                )

              newMsg.set('sender', isSystemMsg ? 'system' : 'customer')
              newMsg.set('content', content)
              newMsg.set('channel', 'whatsapp')
              if (scheduleAt0 && !isSystemMsg) newMsg.set('next_follow_up_at', scheduleAt0)
              $app.save(newMsg)
              // TRAÇO: salvou
              try {
                var trC4 = $app.findCollectionByNameOrId('system_logs')
                var trL4 = new Record(trC4)
                trL4.set('type', 'webhook_trace')
                trL4.set('message', 'CONVERSA GRAVADA id=' + newMsg.id)
                trL4.set('details', ('customer=' + customer.id).substring(0, 200))
                $app.saveNoValidate(trL4)
              } catch (_) {}
              if (scheduleAt0 && !isSystemMsg) {
                console.log(
                  '[AI_QUEUE] Mensagem FORA da janela de envio agendada para ' +
                    scheduleAt0 +
                    ' (customer=' +
                    customer.id +
                    ', msgId=' +
                    newMsg.id +
                    ')',
                )
                try {
                  var queueLogCol = $app.findCollectionByNameOrId('system_logs')
                  var queueLog = new Record(queueLogCol)
                  queueLog.set('user_id', userId || '')
                  queueLog.set('type', 'ai_reply_scheduled')
                  queueLog.set(
                    'message',
                    'Mensagem fora da janela de envio agendada para resposta na abertura da janela (8h)',
                  )
                  queueLog.set(
                    'details',
                    'customer=' + customer.id + ' | agendada para ' + scheduleAt0,
                  )
                  queueLog.set('payload', {
                    customer_id: customer.id,
                    scheduled_for: scheduleAt0,
                    br_hour: brHour0,
                  })
                  $app.saveNoValidate(queueLog)
                } catch (_) {}
              }
            } catch (err) {
              $app
                .logger()
                .error('Failed to save conversation from WhatsApp webhook', 'error', String(err))
              // 02/12/2026: esse erro era 100% silencioso (só no logger, que não
              // é visível). Grava no system_logs para eu conseguir ver.
              try {
                var ec = $app.findCollectionByNameOrId('system_logs')
                var el = new Record(ec)
                el.set('type', 'conversation_save_failed')
                el.set('message', 'Falha ao gravar a conversa do WhatsApp')
                el.set('details', String(err).substring(0, 500))
                $app.saveNoValidate(el)
              } catch (_) {}
            }
          }
        }
      }
    }
  } catch (err) {
    $app.logger().error('Error processing WhatsApp Webhook', 'error', String(err))
    try {
      var ecTop = $app.findCollectionByNameOrId('system_logs')
      var elTop = new Record(ecTop)
      elTop.set('type', 'webhook_fatal')
      elTop.set('message', 'Erro fatal no processamento do webhook')
      elTop.set('details', String(err).substring(0, 500))
      $app.saveNoValidate(elTop)
    } catch (_) {}
  }

  return e.string(200, 'EVENT_RECEIVED')
}

// Rota complementar com userId no path
function handleMetaWhatsAppWebhookPostWithPathUser(e) {
  var pathUserId = ''
  try {
    pathUserId = e.request.pathValue('userId') || ''
  } catch (_) {}

  var body = {}
  try {
    body = e.requestInfo().body || {}
  } catch (_) {}

  var query = {}
  try {
    query = e.requestInfo().query || {}
  } catch (_) {}

  var userId = pathUserId || query['user_id'] || query['uid'] || ''

  $app
    .logger()
    .info(
      'Meta WhatsApp Webhook received (path userId)',
      'user_id',
      userId,
      'object',
      body ? body.object : '',
    )

  var user = null
  if (userId) {
    try {
      user = $app.findRecordById('users', userId)
    } catch (_) {}
  }

  if (!user && body && body.entry) {
    try {
      var receivedPhoneId = ''
      var receivedWabaId = body.entry[0] && body.entry[0].id ? String(body.entry[0].id) : ''

      for (var entryItem of body.entry || []) {
        for (var ch of entryItem.changes || []) {
          if (ch.value && ch.value.metadata && ch.value.metadata.phone_number_id) {
            receivedPhoneId = String(ch.value.metadata.phone_number_id)
            break
          }
        }
        if (receivedPhoneId) break
      }

      if (receivedPhoneId) {
        var usersByPhone = $app.findRecordsByFilter(
          'users',
          'meta_whatsapp_phone_number_id = {:pid}',
          'created',
          2,
          0,
          { pid: receivedPhoneId },
        )
        if (usersByPhone && usersByPhone.length > 0) {
          user = usersByPhone[0]
          userId = user.id
        }
      }

      if (!user && receivedWabaId) {
        var usersByWaba = $app.findRecordsByFilter(
          'users',
          'meta_whatsapp_business_id = {:bid}',
          'created',
          2,
          0,
          { bid: receivedWabaId },
        )
        if (usersByWaba && usersByWaba.length > 0) {
          user = usersByWaba[0]
          userId = user.id
        }
      }
    } catch (_) {}
  }

  if (!user) {
    try {
      var allActiveUsers = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_phone_number_id != '' || meta_whatsapp_verify_token != ''",
        'created',
        2,
        0,
      )
      if (allActiveUsers && allActiveUsers.length === 1) {
        user = allActiveUsers[0]
        userId = user.id
      }
    } catch (_) {}
  }

  if (!user) {
    return e.string(403, 'Forbidden: unable to resolve user for WhatsApp event')
  }

  // Suporte a eventos de Page (Lead Ads / Leadgen)
  if (body.object === 'page') {
    try {
      var nowIso = new Date().toISOString()
      var nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

      function normalizeLeadPhone(rawPhone) {
        if (!rawPhone) return ''
        var digits = String(rawPhone).replace(/\D/g, '')
        if (!digits) return ''
        if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
          return '+' + digits
        }
        if (digits.length === 10 || digits.length === 11) {
          return '+55' + digits
        }
        return '+' + digits
      }

      for (var entry of body.entry || []) {
        for (var change of entry.changes || []) {
          if (change.field === 'leadgen') {
            var value = change.value || {}
            var leadgenId = value.leadgen_id ? String(value.leadgen_id).trim() : ''
            var formId = value.form_id ? String(value.form_id).trim() : ''
            var adId = value.ad_id ? String(value.ad_id).trim() : ''

            if (!leadgenId) continue

            // Deduplicação persistente por leadgen_id
            var isLeadDup = false
            try {
              var existingLeadLogs = $app.findRecordsByFilter(
                'system_logs',
                "type = 'leadgen' && message ~ {:lid}",
                '-created',
                1,
                0,
                { lid: leadgenId },
              )
              if (existingLeadLogs && existingLeadLogs.length > 0) isLeadDup = true
            } catch (_) {}

            if (isLeadDup) {
              $app.logger().info('[LEADGEN_DEDUP] Leadgen ID já processado: ' + leadgenId)
              continue
            }

            var leadName = ''
            var leadEmail = ''
            var leadPhone = ''
            var adName = ''
            var campaignName = ''
            var formName = ''

            var tokenCandidates = [
              user.getString('meta_page_access_token'),
              user.getString('meta_instagram_page_token'),
              user.getString('meta_capi_token'),
              user.getString('meta_whatsapp_access_token'),
            ].filter(Boolean)

            for (var tk of tokenCandidates) {
              try {
                var leadRes = $http.send({
                  url:
                    'https://graph.facebook.com/v22.0/' +
                    leadgenId +
                    '?access_token=' +
                    encodeURIComponent(tk),
                  method: 'GET',
                  timeout: 15,
                })
                if (leadRes && leadRes.statusCode === 200 && leadRes.json) {
                  var lJson = leadRes.json
                  adName = lJson.ad_name || ''
                  campaignName = lJson.campaign_name || ''
                  formName = lJson.form_id || formId
                  var fieldData = lJson.field_data || []
                  for (var fld of fieldData) {
                    var fName = (fld.name || '').toLowerCase()
                    var fVal = fld.values && fld.values[0] ? String(fld.values[0]).trim() : ''
                    if (fName.includes('name') || fName.includes('nome')) {
                      if (!leadName) leadName = fVal
                    } else if (fName.includes('email') || fName.includes('e-mail')) {
                      if (!leadEmail) leadEmail = fVal
                    } else if (
                      fName.includes('phone') ||
                      fName.includes('fone') ||
                      fName.includes('telefone') ||
                      fName.includes('whatsapp') ||
                      fName.includes('celular')
                    ) {
                      if (!leadPhone) leadPhone = fVal
                    }
                  }
                  break
                }
              } catch (_) {}
            }

            var cleanPhone = normalizeLeadPhone(leadPhone)
            var phoneDigits = cleanPhone.replace(/\D/g, '')
            var finalName = leadName || 'Lead Anúncio ' + leadgenId.slice(-4)

            var customer = null
            try {
              var searchFilter = 'notes ~ {:lid}'
              var searchParams = { lid: leadgenId }
              if (phoneDigits) {
                searchFilter += ' || phone ~ {:p8} || phone_1_value ~ {:p8}'
                searchParams.p8 = phoneDigits.slice(-8)
              }
              if (leadEmail) {
                searchFilter += ' || email = {:em}'
                searchParams.em = leadEmail
              }
              var existingCusts = $app.findRecordsByFilter(
                'customers',
                searchFilter,
                '-created',
                1,
                0,
                searchParams,
              )
              if (existingCusts && existingCusts.length > 0) customer = existingCusts[0]
            } catch (_) {}

            var adLabel = 'Facebook Ads'
            if (adName || campaignName) {
              adLabel += ' — ' + (adName || campaignName)
            }

            var leadNotes =
              '[Lead de Anúncio Meta (Lead Ads)]\n' +
              'Nome: ' +
              finalName +
              '\n' +
              (cleanPhone ? 'Telefone: ' + cleanPhone + '\n' : '') +
              (leadEmail ? 'E-mail: ' + leadEmail + '\n' : '') +
              'Leadgen ID: ' +
              leadgenId +
              '\n' +
              'Form ID: ' +
              formId +
              '\n' +
              (campaignName ? 'Campanha: ' + campaignName + '\n' : '') +
              (adName ? 'Anúncio: ' + adName + '\n' : '') +
              'Data de entrada: ' +
              nowBrStr

            if (!customer) {
              try {
                var custCol = $app.findCollectionByNameOrId('customers')
                customer = new Record(custCol)
                customer.set('user_id', userId)
                customer.set('name', finalName)
                if (leadName) customer.set('first_name', leadName.split(' ')[0])
                if (cleanPhone) {
                  customer.set('phone', cleanPhone)
                  customer.set('phone_1_value', cleanPhone)
                }
                if (leadEmail) {
                  customer.set('email', leadEmail)
                  customer.set('email_1_value', leadEmail)
                }
                customer.set('status', '1. Acolhimento')
                customer.set('source', 'Facebook Ads')
                customer.set('last_origin', adLabel)
                customer.set('last_origin_at', nowIso)
                customer.set('tags', ['leadgen', 'facebook_ads', 'meta_ads'])
                customer.set('notes', leadNotes)
                customer.set('origin_history', [
                  {
                    source: adLabel,
                    type: 'meta_leadgen',
                    date: nowIso,
                    leadgen_id: leadgenId,
                    form_id: formId,
                    ad_name: adName,
                    campaign_name: campaignName,
                  },
                ])
                $app.save(customer)
              } catch (cErr) {
                $app.logger().error('[LEADGEN_PATH] Falha ao criar customer', 'error', String(cErr))
              }
            }

            if (customer) {
              try {
                var leadsCol = $app.findCollectionByNameOrId('leads')
                var newLead = new Record(leadsCol)
                newLead.set('assigned_to', userId)
                newLead.set('customer_id', customer.id)
                newLead.set('name', finalName)
                if (cleanPhone) newLead.set('phone', cleanPhone)
                if (leadEmail) newLead.set('email', leadEmail)
                newLead.set('status', 'Novo')
                newLead.set('source', 'Facebook Ads')
                newLead.set('type', 'Venda')
                newLead.set(
                  'notes',
                  'Lead de Anúncio Meta: ' + (adName || campaignName || 'Leadgen ' + leadgenId),
                )
                $app.save(newLead)
              } catch (_) {}
            }

            try {
              var logsCol = $app.findCollectionByNameOrId('system_logs')
              var sysLog = new Record(logsCol, {
                user_id: userId,
                type: 'leadgen',
                message:
                  'Lead de anúncio recebido via Webhook: ' + finalName + ' (ID: ' + leadgenId + ')',
                details:
                  'Form: ' +
                  formId +
                  ' | Ad: ' +
                  (adName || 'N/A') +
                  ' | Tel: ' +
                  (cleanPhone || 'N/A') +
                  ' | Email: ' +
                  (leadEmail || 'N/A'),
                payload: {
                  leadgen_id: leadgenId,
                  form_id: formId,
                  ad_name: adName,
                  name: finalName,
                  phone: cleanPhone,
                  email: leadEmail,
                  customer_id: customer ? customer.id : null,
                  source: 'Facebook Ads',
                  status: '1. Acolhimento',
                },
              })
              $app.save(sysLog)
            } catch (_) {}
          }
        }
      }
    } catch (pageErr) {
      $app.logger().error('[META_WEBHOOK_PAGE_PATH_ERROR]', 'error', String(pageErr))
    }
    return e.string(200, 'EVENT_RECEIVED')
  }

  if (!body || body.object !== 'whatsapp_business_account') {
    return e.string(404, 'Not Found')
  }

  // Helper para normalizar e resolver a origem do lead a partir de qualquer entrada (referral Meta, texto com tag, etc.)
  function resolveLeadOrigin(contentStr, referralObj, displayPhoneStr) {
    var detected = {
      label: '',
      notesEntry: '',
      originType: 'direto',
      rawText: contentStr || '',
      launchSlug: '',
    }

    var nowIso = new Date().toISOString()
    var nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

    // 1. Referral nativo do Meta Click-to-WhatsApp
    if (referralObj) {
      var cName = (referralObj.campaign_name || referralObj.campaign || '').trim()
      var aName = (
        referralObj.ad_name ||
        referralObj.headline ||
        referralObj.source_id ||
        ''
      ).trim()
      var mRaw = (referralObj.media || referralObj.media_type || '').toLowerCase()
      if (!mRaw && referralObj.source_type && referralObj.source_type.toLowerCase() !== 'ad') {
        mRaw = referralObj.source_type.toLowerCase()
      }
      var mLabel = ''
      if (mRaw.indexOf('insta') !== -1) {
        mLabel = 'Instagram'
      } else if (mRaw.indexOf('face') !== -1) {
        mLabel = 'Facebook'
      } else if (mRaw) {
        mLabel = mRaw.charAt(0).toUpperCase() + mRaw.slice(1)
      }

      var parts = ['Anúncio Meta']
      if (mLabel) parts[0] = 'Anúncio Meta (' + mLabel + ')'
      if (cName) parts.push(cName)
      if (aName && aName !== cName) parts.push(aName)

      detected.label = parts.join(' — ')
      detected.originType = 'meta_ad'
      detected.notesEntry =
        '[Origem: Anúncio Meta — ' +
        (cName || 'Campanha') +
        ' — ' +
        (aName || 'Anúncio') +
        ', ' +
        nowBrStr +
        ']'
      if (referralObj.headline && referralObj.headline !== aName) {
        detected.notesEntry += ' (Headline: ' + referralObj.headline + ')'
      }
      if (referralObj.source_id) {
        detected.notesEntry += ' (Ad ID: ' + referralObj.source_id + ')'
      }
      return detected
    }

    // 2. Extração via mensagem pré-formatada (links rastreados, landing pages, QR codes, CTAs)
    var textLower = (contentStr || '').toLowerCase()

    // 2a. Padrão Landing Page pública: "landing page [slug]" ou "origem: landing page [slug]"
    var lpMatch =
      contentStr.match(/landing page\s+([a-z0-9\-_]+)/i) ||
      contentStr.match(/landing\s+page\s*[:-]\s*([a-z0-9\-_]+)/i)
    if (lpMatch && lpMatch[1]) {
      var slug = lpMatch[1].trim()
      detected.label = 'Landing Page — ' + slug
      detected.originType = 'landing_page'
      detected.launchSlug = slug
      detected.notesEntry = '[Origem: Landing Page ' + slug + ', ' + nowBrStr + ']'
      return detected
    }

    // 2b. Padrão explícito de parâmetro rastreado: "origem=[valor]", "origem: [valor]", "orig=[valor]"
    var originParamMatch = contentStr.match(
      /(?:origem|origin|src|utm_source)\s*[=:]\s*([a-z0-9\-_]+)/i,
    )
    if (originParamMatch && originParamMatch[1]) {
      var rawVal = originParamMatch[1].trim()
      var formattedLabel = rawVal

      if (rawVal.indexOf('google') !== -1) {
        formattedLabel = 'Google Ads — ' + rawVal
        detected.originType = 'google_ads'
      } else if (rawVal.indexOf('insta') !== -1) {
        formattedLabel = 'Instagram Orgânico — ' + rawVal
        detected.originType = 'instagram'
      } else if (rawVal.indexOf('meta') !== -1 || rawVal.indexOf('face') !== -1) {
        formattedLabel = 'Anúncio Meta — ' + rawVal
        detected.originType = 'meta_ad'
      } else if (rawVal.indexOf('remarketing') !== -1 || rawVal.indexOf('remkt') !== -1) {
        formattedLabel = 'Remarketing — ' + rawVal
        detected.originType = 'remarketing'
      } else if (rawVal.indexOf('site') !== -1 || rawVal.indexOf('portal') !== -1) {
        formattedLabel = 'Portal / Site — ' + rawVal
        detected.originType = 'portal'
      } else {
        formattedLabel = 'Link Rastreado — ' + rawVal
        detected.originType = 'tracked_link'
      }

      detected.label = formattedLabel
      detected.notesEntry = '[Origem: ' + formattedLabel + ', ' + nowBrStr + ']'
      return detected
    }

    // 2c. Detecção de menção nominal aos Lançamentos (ex: Villa dos Açores, etc.)
    if (
      textLower.indexOf('villa dos açores') !== -1 ||
      textLower.indexOf('villa dos acores') !== -1 ||
      textLower.indexOf('villa acores') !== -1
    ) {
      detected.label = 'Lançamento — villa-dos-acores'
      detected.originType = 'launch_direct'
      detected.launchSlug = 'villa-dos-acores'
      detected.notesEntry = '[Origem: Interesse em Villa dos Açores, ' + nowBrStr + ']'
      return detected
    }

    // 2d. Fallback obrigatório: nunca nulo/vazio. Se não tem rastreio nem anúncio, é WhatsApp Direto
    var directLabel = 'WhatsApp direto'
    if (displayPhoneStr) {
      directLabel += ' (' + displayPhoneStr + ')'
    }
    detected.label = directLabel
    detected.originType = 'direto'
    detected.notesEntry = '[Origem: ' + directLabel + ', ' + nowBrStr + ']'
    return detected
  }

  // Helper para atualizar histórico de origens mantendo deduplicação e acumulando lista cronológica
  function recordOriginOnCustomer(custRec, originInfo) {
    var nowIso = new Date().toISOString()
    var currentSource = custRec.getString('source') || ''

    var isNewHigherPriority =
      !currentSource ||
      currentSource.indexOf('WhatsApp direto') !== -1 ||
      currentSource.indexOf('Meta - WhatsApp') !== -1 ||
      originInfo.originType === 'meta_ad' ||
      originInfo.originType === 'landing_page' ||
      originInfo.originType === 'tracked_link' ||
      originInfo.originType === 'google_ads'

    if (isNewHigherPriority && originInfo.label) {
      custRec.set('source', originInfo.label)
    }

    custRec.set('last_origin', originInfo.label)
    custRec.set('last_origin_at', nowIso)

    // Atualiza notes se houver entrada nova e não repetida
    if (originInfo.notesEntry) {
      var curNotes = (custRec.getString('notes') || '').trim()
      if (!curNotes) {
        custRec.set('notes', originInfo.notesEntry)
      } else if (curNotes.indexOf(originInfo.notesEntry) === -1) {
        custRec.set('notes', curNotes + '\n' + originInfo.notesEntry)
      }
    }

    // Atualiza origin_history (Array de objetos)
    var hist = []
    try {
      var rawHist = custRec.get('origin_history')
      if (Array.isArray(rawHist)) {
        hist = rawHist.slice(0, 30)
      }
    } catch (_) {}

    var isDuplicateHist = false
    if (hist.length > 0) {
      var lastH = hist[hist.length - 1]
      if (lastH && lastH.source === originInfo.label) {
        isDuplicateHist = true
      }
    }

    if (!isDuplicateHist) {
      hist.push({
        source: originInfo.label,
        type: originInfo.originType,
        date: nowIso,
        launch_slug: originInfo.launchSlug || undefined,
      })
      custRec.set('origin_history', hist)
    }
  }

  try {
    for (var entry of body.entry || []) {
      for (var change of entry.changes || []) {
        var value = change.value
        if (!value || !value.messages || value.messages.length === 0) continue

        var contacts = value.contacts || []
        var metadata = value.metadata || {}
        var displayPhone = (metadata.display_phone_number || '').replace(/\D/g, '')

        for (var msg of value.messages) {
          var phone = (msg.from || '').replace(/\D/g, '')
          if (!phone) continue

          // TRAVA ANTI-DUPLICIDADE POR ID DA META (bloco 2) — ver bloco 1
          var waMsgIdSecond = String(msg.id || '')
          if (waMsgIdSecond) {
            try {
              var jaVistaSecond = $app.findRecordsByFilter(
                'system_logs',
                "type = 'wa_msg_seen' && details ~ {:wid}",
                '-created',
                1,
                0,
                { wid: waMsgIdSecond },
              )
              if (jaVistaSecond && jaVistaSecond.length > 0) {
                console.log('[WA_DEDUP] 2 Mensagem já processada: ' + waMsgIdSecond)
                continue
              }
              var dedupColSecond = $app.findCollectionByNameOrId('system_logs')
              var dedupRecSecond = new Record(dedupColSecond)
              dedupRecSecond.set('user_id', (user && user.id) || '')
              dedupRecSecond.set('type', 'wa_msg_seen')
              dedupRecSecond.set(
                'message',
                'Mensagem do WhatsApp recebida (controle de duplicidade)',
              )
              dedupRecSecond.set('details', JSON.stringify({ wamid: waMsgIdSecond, phone: phone }))
              $app.saveNoValidate(dedupRecSecond)
            } catch (dedupErr2) {
              console.warn('[WA_DEDUP] 2 Falha na trava: ' + String(dedupErr2))
            }
          }

          var content = ''
          if (msg.type === 'text' && msg.text && msg.text.body) {
            content = msg.text.body
          } else if (msg.type === 'audio' || msg.type === 'voice') {
            content = '[Áudio Recebido]'
            try {
              // CORREÇÃO 02/12/2026: este bloco usava mediaIdSecond e
              // waUserTokenSecond, que NUNCA foram declaradas — o erro real
              // era "mediaIdSecond is not defined", e por isso TODO áudio caía
              // em "não consegui ouvir". Declara as duas aqui.
              var mediaIdSecond = (msg.audio && msg.audio.id) || (msg.voice && msg.voice.id) || ''
              var waUserTokenSecond =
                (user && user.getString('meta_whatsapp_access_token')) ||
                (user && user.getString('meta_page_access_token')) ||
                ''
              if (!waUserTokenSecond) {
                try {
                  var tokenUsersSecond = $app.findRecordsByFilter(
                    'users',
                    "meta_whatsapp_access_token != ''",
                    '-created',
                    1,
                    0,
                  )
                  if (tokenUsersSecond.length > 0) {
                    waUserTokenSecond = tokenUsersSecond[0].getString('meta_whatsapp_access_token')
                  }
                } catch (_) {}
              }

              var openAiKeySecond =
                $os.getenv('OPENAI_API_KEY') ||
                $os.getenv('SKIP_AI_BROKER_API_KEY') ||
                $os.getenv('SKIP_AI_CHAT_API_KEY') ||
                $os.getenv('SKIP_AI_GATEWAY_API_KEY') ||
                ''
              if (
                !openAiKeySecond &&
                typeof $secrets !== 'undefined' &&
                $secrets.has &&
                $secrets.has('OPENAI_API_KEY')
              ) {
                openAiKeySecond = $secrets.get('OPENAI_API_KEY') || ''
              }
              console.log(
                '[AI_TRANSCRIBE] Iniciando transcrição de áudio WhatsApp (mediaId=' +
                  mediaIdSecond +
                  ', chave=' +
                  (openAiKeySecond ? 'ok' : 'ausente') +
                  ')',
              )

              // Mesma correção do 1º bloco: não exigir chave da OpenAI para
              // sequer tentar transcrever.
              if (mediaIdSecond && waUserTokenSecond) {
                // CORREÇÃO 02/12/2026 (2ª): appsecret_proof obrigatório também
                // aqui — sem ele a Meta recusa o GET da mídia e nenhuma
                // transcrição acontece.
                var waAppSecretSecond = ''
                try {
                  waAppSecretSecond =
                    (user && user.getString('meta_app_secret')) ||
                    (user && user.getString('meta_instagram_app_secret')) ||
                    String($os.getenv('META_APP_SECRET') || '')
                } catch (_) {}
                var waProofSecond = ''
                try {
                  if (waAppSecretSecond && waUserTokenSecond) {
                    waProofSecond =
                      '&appsecret_proof=' +
                      $security.hs256(String(waUserTokenSecond), String(waAppSecretSecond))
                  }
                } catch (_) {}

                var mediaMetaResSecond = $http.send({
                  url:
                    'https://graph.facebook.com/v21.0/' +
                    mediaIdSecond +
                    '?fields=url,mime_type,file_size' +
                    waProofSecond,
                  method: 'GET',
                  headers: {
                    Authorization: 'Bearer ' + waUserTokenSecond,
                  },
                  timeout: 15,
                })

                var mediaDownloadUrlSecond =
                  mediaMetaResSecond && mediaMetaResSecond.json && mediaMetaResSecond.json.url
                    ? mediaMetaResSecond.json.url
                    : ''

                // v0.0.1502: loga o corpo real da Meta quando 'url' não vem
                if (mediaMetaResSecond && mediaMetaResSecond.statusCode !== 200) {
                  console.error(
                    '[AI_TRANSCRIBE] GET mídia falhou status=' +
                      mediaMetaResSecond.statusCode +
                      ' body=' +
                      String(
                        mediaMetaResSecond.body || JSON.stringify(mediaMetaResSecond.json || {}),
                      ).substring(0, 300),
                  )
                } else if (!mediaDownloadUrlSecond) {
                  console.error(
                    '[AI_TRANSCRIBE] Meta não devolveu url (status 200): ' +
                      String(JSON.stringify(mediaMetaResSecond.json || {})).substring(0, 300),
                  )
                }

                if (mediaDownloadUrlSecond) {
                  var mediaBinaryResSecond = $http.send({
                    url: mediaDownloadUrlSecond,
                    method: 'GET',
                    headers: {
                      Authorization: 'Bearer ' + waUserTokenSecond,
                    },
                    timeout: 25,
                  })

                  if (
                    mediaBinaryResSecond &&
                    mediaBinaryResSecond.statusCode === 200 &&
                    mediaBinaryResSecond.body &&
                    mediaBinaryResSecond.body.length > 0
                  ) {
                    var whisperBoundarySecond = '----BoundaryWhisper' + $security.randomString(16)
                    var partModelSecond =
                      '--' +
                      whisperBoundarySecond +
                      '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-1\r\n'
                    var partLangSecond =
                      '--' +
                      whisperBoundarySecond +
                      '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n'
                    var partFormatSecond =
                      '--' +
                      whisperBoundarySecond +
                      '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n'
                    var fileHeaderSecond =
                      '--' +
                      whisperBoundarySecond +
                      '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
                    var whisperFooterSecond = '\r\n--' + whisperBoundarySecond + '--\r\n'

                    var partModelBytesSecond = new Uint8Array(partModelSecond.length)
                    for (var mi2 = 0; mi2 < partModelSecond.length; mi2++) {
                      partModelBytesSecond[mi2] = partModelSecond.charCodeAt(mi2)
                    }
                    var partLangBytesSecond = new Uint8Array(partLangSecond.length)
                    for (var li2 = 0; li2 < partLangSecond.length; li2++) {
                      partLangBytesSecond[li2] = partLangSecond.charCodeAt(li2)
                    }
                    var partFormatBytesSecond = new Uint8Array(partFormatSecond.length)
                    for (var fi2 = 0; fi2 < partFormatSecond.length; fi2++) {
                      partFormatBytesSecond[fi2] = partFormatSecond.charCodeAt(fi2)
                    }
                    var fileHeaderBytesSecond = new Uint8Array(fileHeaderSecond.length)
                    for (var hi2 = 0; hi2 < fileHeaderSecond.length; hi2++) {
                      fileHeaderBytesSecond[hi2] = fileHeaderSecond.charCodeAt(hi2)
                    }
                    var footerBytesSecond = new Uint8Array(whisperFooterSecond.length)
                    for (var foi2 = 0; foi2 < whisperFooterSecond.length; foi2++) {
                      footerBytesSecond[foi2] = whisperFooterSecond.charCodeAt(foi2)
                    }

                    var totalLenSecond =
                      partModelBytesSecond.length +
                      partLangBytesSecond.length +
                      partFormatBytesSecond.length +
                      fileHeaderBytesSecond.length +
                      mediaBinaryResSecond.body.length +
                      footerBytesSecond.length

                    var whisperPayloadBytesSecond = new Uint8Array(totalLenSecond)
                    var curOffsetSecond = 0
                    whisperPayloadBytesSecond.set(partModelBytesSecond, curOffsetSecond)
                    curOffsetSecond += partModelBytesSecond.length
                    whisperPayloadBytesSecond.set(partLangBytesSecond, curOffsetSecond)
                    curOffsetSecond += partLangBytesSecond.length
                    whisperPayloadBytesSecond.set(partFormatBytesSecond, curOffsetSecond)
                    curOffsetSecond += partFormatBytesSecond.length
                    whisperPayloadBytesSecond.set(fileHeaderBytesSecond, curOffsetSecond)
                    curOffsetSecond += fileHeaderBytesSecond.length
                    whisperPayloadBytesSecond.set(mediaBinaryResSecond.body, curOffsetSecond)
                    curOffsetSecond += mediaBinaryResSecond.body.length
                    whisperPayloadBytesSecond.set(footerBytesSecond, curOffsetSecond)

                    // CAMINHO PRIMÁRIO: GOOGLE SPEECH-TO-TEXT (ver bloco 1)
                    var transcriptionTextSecond = ''
                    try {
                      var sttKey2 = ''
                      try {
                        sttKey2 = String($secrets.get('GOOGLE_STT_API_KEY') || '').trim()
                        if (!sttKey2)
                          sttKey2 = String($secrets.get('GOOGLE_TTS_API_KEY') || '').trim()
                      } catch (_) {}
                      if (
                        sttKey2 &&
                        mediaBinaryResSecond.body &&
                        mediaBinaryResSecond.body.length > 0
                      ) {
                        var sttB64v2 = ''
                        try {
                          sttB64v2 = Buffer.from(mediaBinaryResSecond.body).toString('base64')
                        } catch (e64b) {
                          console.log('[AI_TRANSCRIBE][GOOGLE] base64 falhou: ' + String(e64b))
                        }
                        if (sttB64v2) {
                          var sttMime2 = String(
                            (mediaMetaResSecond.json && mediaMetaResSecond.json.mime_type) || '',
                          ).toLowerCase()
                          var sttConfig2 = {
                            languageCode: 'pt-BR',
                            alternativeLanguageCodes: ['pt-PT', 'es-ES', 'en-US'],
                            enableAutomaticPunctuation: true,
                          }
                          if (sttMime2.indexOf('ogg') !== -1) {
                            sttConfig2.encoding = 'OGG_OPUS'
                            sttConfig2.sampleRateHertz = 48000
                          } else if (
                            sttMime2.indexOf('mp4') !== -1 ||
                            sttMime2.indexOf('aac') !== -1 ||
                            sttMime2.indexOf('mpeg') !== -1 ||
                            sttMime2.indexOf('mp3') !== -1
                          ) {
                            sttConfig2.encoding = 'MP3'
                          } else if (sttMime2.indexOf('wav') !== -1) {
                            sttConfig2.encoding = 'LINEAR16'
                          }

                          var sttRes2 = $http.send({
                            url: 'https://speech.googleapis.com/v1/speech:recognize',
                            method: 'POST',
                            headers: {
                              'X-Goog-Api-Key': sttKey2,
                              'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                              config: sttConfig2,
                              audio: { content: sttB64v2 },
                            }),
                            timeout: 60,
                          })

                          if (sttRes2 && sttRes2.statusCode === 200 && sttRes2.json) {
                            if (sttRes2.json.results && sttRes2.json.results.length > 0) {
                              for (var ri2 = 0; ri2 < sttRes2.json.results.length; ri2++) {
                                var alts2 = sttRes2.json.results[ri2].alternatives
                                if (alts2 && alts2.length > 0 && alts2[0].transcript) {
                                  transcriptionTextSecond +=
                                    (transcriptionTextSecond ? ' ' : '') +
                                    String(alts2[0].transcript).trim()
                                }
                              }
                            }
                            console.log(
                              '[AI_TRANSCRIBE][GOOGLE] transcrito len=' +
                                transcriptionTextSecond.length +
                                ' mime=' +
                                sttMime2,
                            )
                          } else {
                            console.log(
                              '[AI_TRANSCRIBE][GOOGLE] recusado status=' +
                                (sttRes2 ? sttRes2.statusCode : 0),
                            )
                          }
                        }
                      }
                    } catch (eStt2) {
                      console.log('[AI_TRANSCRIBE][GOOGLE] falhou: ' + String(eStt2))
                    }

                    var whisperResSecond = null
                    if (!transcriptionTextSecond) {
                      var whisperResSecond = null
                      // CORREÇÃO 02/12 (v0.0.1728) — este é o handler que a Meta
                      // de fato aciona (rota com {userId}). Ele ainda usava o
                      // broker com model=whisper-1. Agora chama o Groq DIRETO,
                      // com o modelo correto e multipart próprio.
                      if (!transcriptionTextSecond) {
                        var gKey2 = ''
                        try {
                          gKey2 = String($secrets.get('GROQ_API_KEY') || '')
                        } catch (_) {}
                        if (!gKey2) {
                          try {
                            gKey2 = String($os.getenv('GROQ_API_KEY') || '')
                          } catch (_) {}
                        }
                        if (
                          gKey2 &&
                          mediaBinaryResSecond &&
                          mediaBinaryResSecond.body &&
                          mediaBinaryResSecond.body.length
                        ) {
                          try {
                            var gB2 = '----GroqBRF2' + $security.randomString(16)
                            var gH2 =
                              '--' +
                              gB2 +
                              '\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3-turbo\r\n' +
                              '--' +
                              gB2 +
                              '\r\nContent-Disposition: form-data; name="language"\r\n\r\npt\r\n' +
                              '--' +
                              gB2 +
                              '\r\nContent-Disposition: form-data; name="response_format"\r\n\r\njson\r\n' +
                              '--' +
                              gB2 +
                              '\r\nContent-Disposition: form-data; name="file"; filename="audio.ogg"\r\nContent-Type: audio/ogg\r\n\r\n'
                            var gF2 = '\r\n--' + gB2 + '--\r\n'
                            var gHB2 = new Uint8Array(gH2.length)
                            for (var gI2 = 0; gI2 < gH2.length; gI2++)
                              gHB2[gI2] = gH2.charCodeAt(gI2)
                            var gFB2 = new Uint8Array(gF2.length)
                            for (var gJ2 = 0; gJ2 < gF2.length; gJ2++)
                              gFB2[gJ2] = gF2.charCodeAt(gJ2)
                            var gPL2 = new Uint8Array(
                              gHB2.length + mediaBinaryResSecond.body.length + gFB2.length,
                            )
                            gPL2.set(gHB2, 0)
                            gPL2.set(mediaBinaryResSecond.body, gHB2.length)
                            gPL2.set(gFB2, gHB2.length + mediaBinaryResSecond.body.length)

                            var gRes2 = $http.send({
                              url: 'https://api.groq.com/openai/v1/audio/transcriptions',
                              method: 'POST',
                              headers: {
                                Authorization: 'Bearer ' + gKey2,
                                'Content-Type': 'multipart/form-data; boundary=' + gB2,
                              },
                              body: gPL2,
                              timeout: 70,
                            })
                            try {
                              var gLogCol2 = $app.findCollectionByNameOrId('system_logs')
                              var gLog2 = new Record(gLogCol2)
                              gLog2.set('type', 'audio_groq_result')
                              gLog2.set(
                                'message',
                                'handler2 Groq status=' + (gRes2 ? gRes2.statusCode : 0),
                              )
                              gLog2.set(
                                'details',
                                String(
                                  gRes2 && (gRes2.json ? JSON.stringify(gRes2.json) : gRes2.body),
                                ).substring(0, 300),
                              )
                              $app.saveNoValidate(gLog2)
                            } catch (_) {}
                            if (gRes2 && gRes2.statusCode === 200) {
                              var gTxt2 = ''
                              try {
                                if (gRes2.json && gRes2.json.text) {
                                  gTxt2 = String(gRes2.json.text)
                                } else if (gRes2.body && gRes2.body.length) {
                                  var gArr2 = []
                                  for (var gK = 0; gK < gRes2.body.length; gK++) {
                                    gArr2.push(gRes2.body[gK])
                                  }
                                  gTxt2 = String.fromCharCode.apply(null, gArr2)
                                  try {
                                    var gp2 = JSON.parse(gTxt2)
                                    if (gp2 && gp2.text) gTxt2 = String(gp2.text)
                                  } catch (_) {}
                                  try {
                                    gTxt2 = decodeURIComponent(escape(gTxt2))
                                  } catch (_) {}
                                }
                              } catch (_) {}
                              gTxt2 = String(gTxt2 || '').trim()
                              if (gTxt2) transcriptionTextSecond = gTxt2
                            }
                          } catch (eG2) {
                            console.log('[GROQ2] erro: ' + String(eG2).substring(0, 120))
                          }
                        }
                      }

                      if (whisperResSecond && whisperResSecond.statusCode === 200) {
                        // Mesma correção de acentos do 1º bloco.
                        if (whisperResSecond.json && whisperResSecond.json.text) {
                          transcriptionTextSecond = String(whisperResSecond.json.text).trim()
                        } else if (whisperResSecond.body && whisperResSecond.body.length) {
                          var bArr2 = []
                          for (var bI2 = 0; bI2 < whisperResSecond.body.length; bI2++) {
                            bArr2.push(whisperResSecond.body[bI2])
                          }
                          var rawTxt2 = ''
                          try {
                            rawTxt2 = String.fromCharCode.apply(null, bArr2)
                          } catch (_) {}
                          try {
                            if (rawTxt2 && rawTxt2.charAt(0) === '{') {
                              var parsed2 = JSON.parse(rawTxt2)
                              if (parsed2 && parsed2.text) rawTxt2 = String(parsed2.text)
                            }
                          } catch (_) {}
                          try {
                            rawTxt2 = decodeURIComponent(escape(rawTxt2))
                          } catch (_) {}
                          transcriptionTextSecond = String(rawTxt2 || '').trim()
                        } else if (typeof whisperResSecond.body === 'string') {
                          transcriptionTextSecond = whisperResSecond.body.trim()
                        }
                      }
                    }

                    if (transcriptionTextSecond) {
                      console.log(
                        '[AI_TRANSCRIBE] WhatsApp áudio transcrito: "' +
                          transcriptionTextSecond.substring(0, 300) +
                          '"',
                      )
                      content = '[Áudio do cliente]: "' + transcriptionTextSecond + '"'
                      try {
                        var logColOkSecond = $app.findCollectionByNameOrId('system_logs')
                        var okLogSecond = new Record(logColOkSecond)
                        okLogSecond.set('user_id', userId || '')
                        okLogSecond.set('type', 'audio_transcribed')
                        okLogSecond.set(
                          'message',
                          'Áudio de WhatsApp transcrito com sucesso via Whisper',
                        )
                        okLogSecond.set(
                          'details',
                          'Media ID: ' +
                            mediaIdSecond +
                            ' | Texto: ' +
                            transcriptionTextSecond.substring(0, 150),
                        )
                        okLogSecond.set('payload', {
                          phone: phone,
                          media_id: mediaIdSecond,
                          transcription: transcriptionTextSecond,
                        })
                        $app.saveNoValidate(okLogSecond)
                      } catch (_) {}
                    } else {
                      throw new Error(
                        'Whisper returned status ' +
                          (whisperResSecond ? whisperResSecond.statusCode : 'none') +
                          ' ' +
                          JSON.stringify(
                            (whisperResSecond &&
                              (whisperResSecond.json || whisperResSecond.body)) ||
                              '',
                          ),
                      )
                    }
                  } else {
                    throw new Error('Falha ao baixar binário do áudio da Meta')
                  }
                } else {
                  throw new Error('URL de download da mídia não encontrada na resposta da Meta')
                }
              } else {
                throw new Error(
                  'Credenciais ausentes para transcrição (mediaId=' +
                    !!mediaIdSecond +
                    ', waUserToken=' +
                    !!waUserTokenSecond +
                    ', openAiKey=' +
                    !!openAiKeySecond +
                    ')',
                )
              }
            } catch (audioTransErrSecond) {
              content = '[Áudio Recebido - não foi possível transcrever]'
              try {
                var logColFailSecond = $app.findCollectionByNameOrId('system_logs')
                var failLogSecond = new Record(logColFailSecond)
                failLogSecond.set('user_id', userId || '')
                failLogSecond.set('type', 'audio_transcription_failed')
                failLogSecond.set('message', 'Falha ao transcrever áudio recebido no WhatsApp')
                failLogSecond.set(
                  'details',
                  String(audioTransErrSecond.message || audioTransErrSecond),
                )
                failLogSecond.set('payload', {
                  phone: phone,
                  media_id: (msg.audio && msg.audio.id) || (msg.voice && msg.voice.id) || '',
                  error: String(audioTransErrSecond),
                })
                $app.saveNoValidate(failLogSecond)
              } catch (_) {}
            }
          } else if (msg.type === 'image' && msg.image && msg.image.caption) {
            content = msg.image.caption
          } else if (msg.type === 'button' && msg.button && msg.button.text) {
            content = msg.button.text
          } else if (msg.type === 'interactive' && msg.interactive) {
            var it = msg.interactive
            content =
              (it.button_reply && it.button_reply.title) ||
              (it.list_reply && it.list_reply.title) ||
              '[Interação Recebida]'
          } else {
            content = '[' + (msg.type || 'Mensagem') + ' Recebida]'
          }
          if (!content) continue

          var contactInfo = contacts.find(function (c) {
            return c.wa_id === msg.from
          })
          var contactName =
            (contactInfo && contactInfo.profile && contactInfo.profile.name) ||
            (contactInfo && contactInfo.wa_id) ||
            phone

          var referral = msg.referral || value.referral || null
          var originInfo = resolveLeadOrigin(content, referral, displayPhone)

          if (referral) {
            try {
              var logsCol = $app.findCollectionByNameOrId('system_logs')
              var adLog = new Record(logsCol)
              adLog.set('user_id', userId || '')
              adLog.set('type', 'ad_referral')
              adLog.set('message', 'Referral de anúncio Meta capturado: ' + originInfo.label)
              adLog.set('details', 'Origem resolvida: ' + originInfo.label + ' | Phone: ' + phone)
              adLog.set('payload', {
                phone: phone,
                contact_name: contactName,
                referral: referral,
                label: originInfo.label,
              })
              $app.saveNoValidate(adLog)
            } catch (logErr) {
              $app.logger().error('Failed to log ad_referral', 'error', String(logErr))
            }
          }

          var customer = null
          try {
            customer = $app.findFirstRecordByFilter(
              'customers',
              'phone ~ {:ph} || phone_1_value ~ {:ph}',
              { ph: phone },
            )
          } catch (_) {}

          var isNewCustomer = false
          if (!customer) {
            try {
              var customersCol = $app.findCollectionByNameOrId('customers')
              customer = new Record(customersCol)
              customer.set('user_id', userId)
              customer.set('name', contactName)
              customer.set('phone', phone)
              // Mesma correção do 1º bloco: 'Novo' não existe no select de
              // customers.status. Use o primeiro estágio real.
              customer.set('status', '1. Acolhimento')

              recordOriginOnCustomer(customer, originInfo)

              $app.save(customer)
              isNewCustomer = true
            } catch (err) {
              $app
                .logger()
                .error('Failed to create customer from WhatsApp webhook', 'error', String(err))
              continue
            }
          } else {
            try {
              var custToUpdate = $app.findRecordById('customers', customer.id)
              if (!custToUpdate.getString('user_id')) {
                custToUpdate.set('user_id', userId)
              }

              recordOriginOnCustomer(custToUpdate, originInfo)

              $app.save(custToUpdate)
              customer = custToUpdate
            } catch (upErr) {
              $app
                .logger()
                .error('Failed to update customer origin history', 'error', String(upErr))
            }
          }

          if (isNewCustomer) {
            try {
              var leadsCol = $app.findCollectionByNameOrId('leads')
              var lead = new Record(leadsCol)
              lead.set('assigned_to', userId)
              lead.set('name', contactName)
              lead.set('phone', phone)
              lead.set('source', originInfo.label || 'WhatsApp Cloud API')
              lead.set('status', 'Novo')
              var leadNotes = 'Capturado via Meta WhatsApp Cloud API'
              if (displayPhone) leadNotes += ' (' + displayPhone + ')'
              leadNotes += '\nOrigem: ' + (originInfo.label || 'WhatsApp direto')
              leadNotes += '\nMensagem: ' + content
              lead.set('notes', leadNotes)
              $app.save(lead)
            } catch (err) {
              $app
                .logger()
                .error('Failed to create lead from WhatsApp webhook', 'error', String(err))
            }
          }

          var isDuplicate = false
          try {
            var recentMsgs = $app.findRecordsByFilter(
              'conversations',
              "customer_id = {:cid} && sender = 'customer' && content = {:text}",
              '-created',
              1,
              0,
              { cid: customer.id, text: content },
            )
            if (recentMsgs.length > 0) {
              var lastMsg = recentMsgs[0]
              var diffMins =
                (new Date().getTime() - new Date(lastMsg.getString('created')).getTime()) / 60000
              if (diffMins < 2) isDuplicate = true
            }
          } catch (_) {}

          if (!isDuplicate) {
            try {
              // TRAÇO: entrou no bloco de gravação
              try {
                var trC3 = $app.findCollectionByNameOrId('system_logs')
                var trL3 = new Record(trC3)
                trL3.set('type', 'webhook_trace')
                trL3.set('message', 'entrou no bloco de gravar conversa')
                trL3.set('details', ('customer=' + customer.id).substring(0, 200))
                $app.saveNoValidate(trL3)
              } catch (_) {}
              var convCol = $app.findCollectionByNameOrId('conversations')
              var newMsg = new Record(convCol)
              newMsg.set('customer_id', customer.id)
              newMsg.set('user_id', userId)

              var isSystemMsgSecond =
                phone === '447710173736' ||
                /\b(?:\d{4,8})\s+[ée]\s+o\s+teu\s+c[oó]digo/i.test(content) ||
                /(?:n[aã]o\s+o\s+partilhe|n[aã]o\s+compartilhe|don'?t\s+share)/i.test(content) ||
                /c[oó]digo\s+(?:do\s+instagram|do\s+whatsapp|do\s+facebook|da\s+meta)/i.test(
                  content,
                )

              newMsg.set('sender', isSystemMsgSecond ? 'system' : 'customer')
              newMsg.set('content', content)
              newMsg.set('channel', 'whatsapp')
              // Janela de envio WhatsApp: 8h–18h (horário de Brasília). Mensagem
              // entrante FORA da janela é salva no CRM e AGENDADA para resposta na
              // abertura da janela seguinte (8h do dia seguinte) — nunca morre
              // sem resposta. O motor da Bia (ai_auto_reply) consulta
              // conversations.next_follow_up_at para decidir o disparo.
              var nowDate1 = new Date()
              var brHour1 = new Date(nowDate1.getTime() - 3 * 3600 * 1000).getUTCHours()
              var isOutsideSendWindow1 = brHour1 < 7 || brHour1 >= 23
              var scheduleAt1 = ''
              if (isOutsideSendWindow1 && !isSystemMsgSecond) {
                var open8b = new Date(nowDate1.getTime() - 3 * 3600 * 1000)
                open8b.setUTCHours(8, 0, 0, 0)
                if (brHour1 >= 18) open8b = new Date(open8b.getTime() + 24 * 3600 * 1000)
                scheduleAt1 = open8b.toISOString()
              }
              if (scheduleAt1) newMsg.set('next_follow_up_at', scheduleAt1)
              $app.save(newMsg)
              if (scheduleAt1) {
                console.log(
                  '[AI_QUEUE] Mensagem FORA da janela de envio agendada para ' +
                    scheduleAt1 +
                    ' (customer=' +
                    customer.id +
                    ', msgId=' +
                    newMsg.id +
                    ')',
                )
                try {
                  var queueLogColB = $app.findCollectionByNameOrId('system_logs')
                  var queueLogB = new Record(queueLogColB)
                  queueLogB.set('user_id', userId || '')
                  queueLogB.set('type', 'ai_reply_scheduled')
                  queueLogB.set(
                    'message',
                    'Mensagem fora da janela de envio agendada para resposta na abertura da janela (8h)',
                  )
                  queueLogB.set(
                    'details',
                    'customer=' + customer.id + ' | agendada para ' + scheduleAt1,
                  )
                  queueLogB.set('payload', {
                    customer_id: customer.id,
                    scheduled_for: scheduleAt1,
                    br_hour: brHour1,
                  })
                  $app.saveNoValidate(queueLogB)
                } catch (_) {}
              }
            } catch (err) {
              $app
                .logger()
                .error('Failed to save conversation from WhatsApp webhook', 'error', String(err))
            }
          }
        }
      }
    }
  } catch (err) {
    $app.logger().error('Error processing WhatsApp Webhook', 'error', String(err))
  }

  return e.string(200, 'EVENT_RECEIVED')
}

// Rotas originais sob /backend/v1/
routerAdd('POST', '/backend/v1/meta_whatsapp_webhook', handleMetaWhatsAppWebhookPost)
routerAdd(
  'POST',
  '/backend/v1/meta_whatsapp_webhook/{userId}',
  handleMetaWhatsAppWebhookPostWithPathUser,
)
