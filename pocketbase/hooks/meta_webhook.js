function handleMetaGenericWebhookGet(e) {
  const query = e.requestInfo().query
  const mode = query['hub.mode']
  const token = query['hub.verify_token']
  const challenge = query['hub.challenge']

  if (mode === 'subscribe' && token) {
    try {
      const users = $app.findRecordsByFilter(
        'users',
        "meta_whatsapp_verify_token != ''",
        'created',
        100,
        0,
      )
      for (const u of users) {
        if (u.getString('meta_whatsapp_verify_token') === token) {
          return e.string(200, challenge || '')
        }
      }
    } catch (_) {}
    return e.string(403, 'Forbidden: verify token mismatch')
  }
  return e.badRequestError('Invalid verify token')
}

routerAdd('GET', '/backend/v1/meta-webhook', handleMetaGenericWebhookGet)

function handleMetaGenericWebhookPost(e) {
  const body = e.requestInfo().body
  $app.logger().info('Meta Webhook Received', 'body', body)

  let globalUserId = ''
  try {
    const fbUsers = $app.findRecordsByFilter('users', "meta_pixel_id != ''", 'created', 1, 0)
    if (fbUsers.length > 0) {
      globalUserId = fbUsers[0].id
    } else {
      const anyUser = $app.findRecordsByFilter('users', '', 'created', 1, 0)
      if (anyUser.length > 0) globalUserId = anyUser[0].id
    }
  } catch (_) {}

  function saveLog(uid, type, message, details, payload) {
    try {
      const logsCol = $app.findCollectionByNameOrId('system_logs')
      const logRecord = new Record(logsCol)
      logRecord.set('user_id', uid || globalUserId)
      logRecord.set('type', type)
      logRecord.set('message', message)
      if (details) {
        logRecord.set('details', typeof details === 'string' ? details : JSON.stringify(details))
      }
      if (payload) logRecord.set('payload', payload)
      $app.saveNoValidate(logRecord)
    } catch (err) {
      $app.logger().error('Failed to save webhook log', 'error', String(err))
    }
  }

  saveLog(
    globalUserId,
    'diagnostic_log',
    'Raw Meta Webhook Payload Received',
    'Payload bruto recebido do Meta Webhook.',
    body,
  )

  try {
    let targetUser = null
    try {
      if (globalUserId) targetUser = $app.findRecordById('users', globalUserId)
    } catch (_) {}

    function normalizeLeadPhone(rawPhone) {
      if (!rawPhone) return ''
      const digits = String(rawPhone).replace(/\D/g, '')
      if (!digits) return ''
      if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
        return '+' + digits
      }
      if (digits.length === 10 || digits.length === 11) {
        return '+55' + digits
      }
      return '+' + digits
    }

    if (body.object === 'page' && body.entry) {
      const nowIso = new Date().toISOString()
      const nowBrStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

      for (const entry of body.entry) {
        for (const change of entry.changes || []) {
          if (change.field === 'leadgen') {
            const value = change.value
            if (!value) continue

            const leadId = value.leadgen_id ? String(value.leadgen_id).trim() : ''
            const formId = value.form_id ? String(value.form_id).trim() : ''
            if (!leadId) continue

            // Deduplicação persistente por leadgen_id
            let isLeadDup = false
            try {
              const existingLogs = $app.findRecordsByFilter(
                'system_logs',
                "type = 'leadgen' && message ~ {:lid}",
                '-created',
                1,
                0,
                { lid: leadId },
              )
              if (existingLogs && existingLogs.length > 0) isLeadDup = true
            } catch (_) {}

            if (isLeadDup) {
              $app.logger().info('[LEADGEN_DEDUP] Leadgen ID já processado: ' + leadId)
              continue
            }

            let leadName = ''
            let leadEmail = ''
            let leadPhone = ''
            let adName = ''
            let campaignName = ''
            let formName = ''

            // Coleta tokens candidatos para tentar Graph API
            const tokenCandidates = []
            if (targetUser) {
              const pTok = targetUser.getString('meta_page_access_token')
              const iTok = targetUser.getString('meta_instagram_page_token')
              const cTok = targetUser.getString('meta_capi_token')
              const wTok = targetUser.getString('meta_whatsapp_access_token')
              if (pTok) tokenCandidates.push(pTok)
              if (iTok && !tokenCandidates.includes(iTok)) tokenCandidates.push(iTok)
              if (cTok && !tokenCandidates.includes(cTok)) tokenCandidates.push(cTok)
              if (wTok && !tokenCandidates.includes(wTok)) tokenCandidates.push(wTok)
            }

            for (const tk of tokenCandidates) {
              try {
                const leadRes = $http.send({
                  url:
                    'https://graph.facebook.com/v22.0/' +
                    leadId +
                    '?access_token=' +
                    encodeURIComponent(tk),
                  method: 'GET',
                  timeout: 15,
                })
                if (leadRes.statusCode === 200 && leadRes.json) {
                  const lJson = leadRes.json
                  adName = lJson.ad_name || ''
                  campaignName = lJson.campaign_name || ''
                  formName = lJson.form_id || formId
                  const fieldData = lJson.field_data || []
                  for (const field of fieldData) {
                    const fName = (field.name || '').toLowerCase()
                    const fVal =
                      field.values && field.values[0] ? String(field.values[0]).trim() : ''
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

            const cleanPhone = normalizeLeadPhone(leadPhone)
            const phoneDigits = cleanPhone.replace(/\D/g, '')
            const finalName = leadName || 'Lead Anúncio ' + leadId.slice(-4)

            // Verificar se o cliente já existe
            let customer = null
            try {
              let sFilter = 'notes ~ {:lid}'
              const sParams = { lid: leadId }
              if (phoneDigits) {
                sFilter += ' || phone ~ {:p8} || phone_1_value ~ {:p8}'
                sParams.p8 = phoneDigits.slice(-8)
              }
              if (leadEmail) {
                sFilter += ' || email = {:em}'
                sParams.em = leadEmail
              }
              const existingCusts = $app.findRecordsByFilter(
                'customers',
                sFilter,
                '-created',
                1,
                0,
                sParams,
              )
              if (existingCusts && existingCusts.length > 0) customer = existingCusts[0]
            } catch (_) {}

            const adLabel =
              'Facebook Ads' + (adName || campaignName ? ' — ' + (adName || campaignName) : '')
            const leadNotes =
              '[Lead de Anúncio Meta (Lead Ads)]\n' +
              'Nome: ' +
              finalName +
              '\n' +
              (cleanPhone ? 'Telefone: ' + cleanPhone + '\n' : '') +
              (leadEmail ? 'E-mail: ' + leadEmail + '\n' : '') +
              'Leadgen ID: ' +
              leadId +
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
                const customersCol = $app.findCollectionByNameOrId('customers')
                customer = new Record(customersCol)
                customer.set('user_id', globalUserId)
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
                    leadgen_id: leadId,
                    form_id: formId,
                    ad_name: adName,
                    campaign_name: campaignName,
                  },
                ])
                $app.save(customer)
              } catch (err) {
                saveLog(
                  globalUserId,
                  'meta_error',
                  'Falha ao criar cliente via Lead Form Meta',
                  String(err),
                  { error: String(err), raw_body: body, leadId: leadId },
                )
              }
            } else {
              try {
                const curNotes = (customer.getString('notes') || '').trim()
                if (curNotes.indexOf(leadId) === -1) {
                  customer.set('notes', curNotes ? curNotes + '\n\n' + leadNotes : leadNotes)
                  $app.save(customer)
                }
              } catch (_) {}
            }

            if (customer) {
              try {
                const leadsCol = $app.findCollectionByNameOrId('leads')
                const newLead = new Record(leadsCol)
                newLead.set('assigned_to', globalUserId)
                newLead.set('customer_id', customer.id)
                newLead.set('name', finalName)
                if (cleanPhone) newLead.set('phone', cleanPhone)
                if (leadEmail) newLead.set('email', leadEmail)
                newLead.set('status', 'Novo')
                newLead.set('source', 'Facebook Ads')
                newLead.set('type', 'Venda')
                newLead.set(
                  'notes',
                  'Lead de Anúncio Meta: ' + (adName || campaignName || 'Leadgen ' + leadId),
                )
                $app.save(newLead)
              } catch (_) {}
            }

            // Log obrigatório com type leadgen
            try {
              const logsCol = $app.findCollectionByNameOrId('system_logs')
              const sysLog = new Record(logsCol, {
                user_id: globalUserId,
                type: 'leadgen',
                message:
                  'Lead de anúncio recebido via Webhook: ' + finalName + ' (ID: ' + leadId + ')',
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
                  leadgen_id: leadId,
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
          } else if (change.field === 'feed' || change.field === 'comments') {
            const value = change.value
            if (!value) continue
            const isComment = value.item === 'comment' || change.field === 'comments'
            if (!isComment) continue

            const commentText = value.message || value.text || ''
            const commenterName =
              (value.from && (value.from.name || value.from.username)) || 'Lead-Comentario'
            const commenterId = (value.from && value.from.id) || ''
            if (!commentText) continue

            try {
              const customersCol = $app.findCollectionByNameOrId('customers')
              const customer = new Record(customersCol)
              customer.set('user_id', globalUserId)
              customer.set('name', commenterName)
              // CORRECAO 08/12/2026: 'Novo' nao existe no SELECT de customers.status.
              // Gravar 'Novo' faz o save falhar e a mensagem ser descartada.
              customer.set('status', '1. Acolhimento')
              customer.set('source', 'Meta')
              customer.set(
                'notes',
                'Comentario: "' +
                  commentText +
                  '"\nCommenter ID: ' +
                  commenterId +
                  '\nOrigin: Meta Comment',
              )
              $app.save(customer)
              saveLog(
                globalUserId,
                'diagnostic_log',
                'Novo lead capturado via comentario: ' + commenterName,
                'Comentario: ' + commentText,
                { customer_id: customer.id, commenter_id: commenterId },
              )
            } catch (err) {
              saveLog(
                globalUserId,
                'meta_error',
                'Falha ao criar lead de comentario',
                String(err),
                { error: String(err) },
              )
            }
          }
        }

        for (const messaging of entry.messaging || []) {
          const senderId = messaging.sender ? messaging.sender.id : ''
          if (!senderId) continue

          if (messaging.postback) {
            const postbackText =
              messaging.postback.title || messaging.postback.payload || 'Postback'
            const contactName = 'Lead-Meta-' + senderId
            try {
              const customersCol = $app.findCollectionByNameOrId('customers')
              const customer = new Record(customersCol)
              customer.set('user_id', globalUserId)
              customer.set('name', contactName)
              customer.set('status', '1. Acolhimento')
              customer.set('source', 'Meta')
              customer.set(
                'notes',
                'Postback: "' +
                  postbackText +
                  '"\nSender ID: ' +
                  senderId +
                  '\nOrigin: Meta Postback',
              )
              $app.save(customer)
              saveLog(
                globalUserId,
                'diagnostic_log',
                'Novo lead capturado via postback: ' + contactName,
                'Postback: ' + postbackText,
                { customer_id: customer.id, sender_id: senderId },
              )
            } catch (err) {
              saveLog(globalUserId, 'meta_error', 'Falha ao criar lead de postback', String(err), {
                error: String(err),
              })
            }
            continue
          }

          const text = messaging.message
            ? messaging.message.text || 'Nova interacao'
            : 'Nova interacao'
          const contactName = 'Lead-Meta-' + senderId
          let customer = null
          try {
            customer = $app.findFirstRecordByFilter(
              'customers',
              "notes ~ '" + senderId + "' && source = 'Meta'",
            )
          } catch (_) {}

          if (!customer && globalUserId) {
            try {
              const customersCol = $app.findCollectionByNameOrId('customers')
              customer = new Record(customersCol)
              customer.set('user_id', globalUserId)
              customer.set('name', contactName)
              customer.set('status', '1. Acolhimento')
              customer.set('source', 'Meta')
              customer.set('notes', 'FB Sender ID: ' + senderId + '\nOrigin: Meta Facebook')
              $app.save(customer)
              saveLog(
                globalUserId,
                'diagnostic_log',
                'Novo lead capturado via Webhook: ' + contactName,
                'Lead originado do Facebook Messenger.',
                { customer_id: customer.id, source: 'Facebook', senderId: senderId },
              )
            } catch (err) {
              saveLog(
                globalUserId,
                'meta_error',
                'Falha ao criar lead do Facebook ID ' + senderId,
                String(err),
                { error: String(err) },
              )
            }
          }

          if (customer) {
            try {
              const conversation = new Record($app.findCollectionByNameOrId('conversations'))
              conversation.set('customer_id', customer.id)
              conversation.set('user_id', globalUserId)
              conversation.set('content', text)
              conversation.set('sender', 'customer')
              conversation.set('channel', 'messenger')
              $app.save(conversation)
            } catch (err) {
              saveLog(
                globalUserId,
                'meta_error',
                'Erro ao salvar conversa do Facebook',
                String(err),
                { error: String(err) },
              )
            }
          }
        }

        for (const standbyMsg of entry.standby || []) {
          const senderId = standbyMsg.sender ? standbyMsg.sender.id : ''
          if (!senderId) continue
          const text = (standbyMsg.message && standbyMsg.message.text) || 'Mensagem no standby'
          const contactName = 'Lead-Meta-' + senderId
          let customer = null
          try {
            customer = $app.findFirstRecordByFilter(
              'customers',
              "notes ~ '" + senderId + "' && source = 'Meta'",
            )
          } catch (_) {}

          if (!customer) {
            try {
              const customersCol = $app.findCollectionByNameOrId('customers')
              customer = new Record(customersCol)
              customer.set('user_id', globalUserId)
              customer.set('name', contactName)
              customer.set('status', '1. Acolhimento')
              customer.set('source', 'Meta')
              customer.set(
                'notes',
                'Standby: "' + text + '"\nSender ID: ' + senderId + '\nOrigin: Meta Standby',
              )
              $app.save(customer)
            } catch (err) {
              saveLog(globalUserId, 'meta_error', 'Falha ao criar lead de standby', String(err), {
                error: String(err),
              })
            }
          }

          if (customer) {
            try {
              const conversation = new Record($app.findCollectionByNameOrId('conversations'))
              conversation.set('customer_id', customer.id)
              conversation.set('user_id', globalUserId)
              conversation.set('content', text)
              conversation.set('sender', 'customer')
              conversation.set('channel', 'messenger')
              $app.save(conversation)
            } catch (err) {
              saveLog(globalUserId, 'meta_error', 'Erro ao salvar conversa standby', String(err), {
                error: String(err),
              })
            }
          }
        }
      }
    } else if (body.object === 'instagram' && body.entry) {
      // Neutralizado para evitar duplicação de processamento com instagram_webhook_post.js
      // O endpoint oficial do Instagram Direct é /backend/v1/instagram/webhook (com dedup de MID e motor da Bia)
      $app
        .logger()
        .info('[META_WEBHOOK_IG_DELEGATED] Evento de Instagram delegado ao instagram_webhook_post')
      console.log(
        '[META_WEBHOOK_IG_DELEGATED] Evento de Instagram recebido em /backend/v1/meta-webhook ignorado para evitar resposta duplicada.',
      )
    } else if (body.object === 'whatsapp_business_account' && body.entry) {
      for (const entry of body.entry) {
        for (const change of entry.changes || []) {
          const value = change.value
          if (value && value.messages && value.messages.length > 0) {
            for (const msg of value.messages) {
              const phone = (msg.from || '').replace(/\D/g, '')
              if (!phone) continue

              const referral = msg.referral || value.referral || null

              // Extrai conteúdo da mensagem suportando QUALQUER tipo
              // (text, image, audio, interactive, button, location, contact, sticker, etc.)
              let text = ''
              if (msg.type === 'text' && msg.text && msg.text.body) {
                text = msg.text.body
              } else if (msg.type === 'image') {
                if (msg.image && msg.image.caption) {
                  text = msg.image.caption
                } else if (referral && (referral.headline || referral.body)) {
                  text = referral.headline || referral.body
                } else {
                  text = '[Imagem/anúncio recebido]'
                }
              } else if (msg.type === 'interactive' && msg.interactive) {
                const it = msg.interactive
                text =
                  (it.button_reply && it.button_reply.title) ||
                  (it.list_reply && it.list_reply.title) ||
                  (it.header && it.header.text) ||
                  '[Interação recebida]'
              } else if (msg.type === 'button' && msg.button && msg.button.text) {
                text = msg.button.text
              } else if (msg.type === 'audio' || msg.type === 'voice') {
                text = '[Áudio recebido]'
              } else if (msg.type === 'video') {
                text = (msg.video && msg.video.caption) || '[Vídeo recebido]'
              } else if (msg.type === 'document') {
                text =
                  (msg.document && (msg.document.caption || msg.document.filename)) ||
                  '[Documento recebido]'
              } else if (referral && (referral.headline || referral.body)) {
                text = referral.headline || referral.body
              } else {
                text = '[' + (msg.type || 'Mensagem') + ' recebida]'
              }

              let receiverPhone = ''
              if (value.metadata && value.metadata.display_phone_number) {
                receiverPhone = value.metadata.display_phone_number.replace(/\D/g, '')
              }

              let targetUserId = globalUserId
              try {
                const allUsers = $app.findRecordsByFilter(
                  'users',
                  "meta_pixel_id != ''",
                  '',
                  100,
                  0,
                )
                if (receiverPhone) {
                  for (const u of allUsers) {
                    const wpid = u.getString('meta_whatsapp_phone_number_id') || ''
                    if (wpid && receiverPhone.includes(wpid)) {
                      targetUserId = u.id
                      break
                    }
                  }
                }
              } catch (_) {}

              let contactName = 'Lead-Meta-' + phone
              if (value.contacts && value.contacts.length > 0) {
                const contact =
                  value.contacts.find(function (c) {
                    return c.wa_id === msg.from || (c.wa_id && c.wa_id.replace(/\D/g, '') === phone)
                  }) || value.contacts[0]
                if (contact && contact.profile && contact.profile.name) {
                  contactName = contact.profile.name
                }
              }

              let referralLabel = ''
              let referralNotesEntry = ''

              if (referral) {
                const campaignName = (referral.campaign_name || referral.campaign || '').trim()
                const adName = (
                  referral.ad_name ||
                  referral.headline ||
                  referral.source_id ||
                  ''
                ).trim()
                let mediaRaw = (referral.media || referral.media_type || '').toLowerCase()
                if (
                  !mediaRaw &&
                  referral.source_type &&
                  referral.source_type.toLowerCase() !== 'ad'
                ) {
                  mediaRaw = referral.source_type.toLowerCase()
                }
                let mediaLabel = ''
                if (mediaRaw.indexOf('insta') !== -1) {
                  mediaLabel = 'Instagram'
                } else if (mediaRaw.indexOf('face') !== -1) {
                  mediaLabel = 'Facebook'
                } else if (mediaRaw) {
                  mediaLabel = mediaRaw.charAt(0).toUpperCase() + mediaRaw.slice(1)
                }

                const labelParts = ['Anúncio Meta']
                if (mediaLabel) {
                  labelParts[0] = 'Anúncio Meta (' + mediaLabel + ')'
                }
                if (campaignName) labelParts.push(campaignName)
                if (adName && adName !== campaignName) labelParts.push(adName)
                referralLabel = labelParts.join(' — ')

                const nowStr = new Date().toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                })
                const notesCampaign = campaignName || 'Campanha Meta'
                const notesAd = adName || referral.source_id || 'Anúncio'
                referralNotesEntry =
                  '[Origem: Anúncio Meta — ' + notesCampaign + ' — ' + notesAd + ', ' + nowStr + ']'
                if (referral.headline && referral.headline !== adName) {
                  referralNotesEntry += ' (Headline: ' + referral.headline + ')'
                }
                if (referral.source_id) {
                  referralNotesEntry += ' (Ad ID: ' + referral.source_id + ')'
                }

                // Registrar em system_logs (type "ad_referral")
                try {
                  const logsCol = $app.findCollectionByNameOrId('system_logs')
                  const adLog = new Record(logsCol)
                  adLog.set('user_id', targetUserId || '')
                  adLog.set('type', 'ad_referral')
                  adLog.set('message', 'Referral de anúncio Meta capturado: ' + referralLabel)
                  adLog.set(
                    'details',
                    'Campanha: ' +
                      (campaignName || 'N/A') +
                      ' | Anúncio: ' +
                      (adName || 'N/A') +
                      ' | Phone: ' +
                      phone,
                  )
                  adLog.set('payload', {
                    phone: phone,
                    contact_name: contactName,
                    referral: referral,
                    label: referralLabel,
                  })
                  $app.saveNoValidate(adLog)
                } catch (logErr) {
                  $app.logger().error('Failed to log ad_referral', 'error', String(logErr))
                }
              }

              let customer = null
              try {
                const phoneNorm = phone.replace(/\D/g, '')
                customer = $app.findFirstRecordByFilter(
                  'customers',
                  "phone ~ '" + phoneNorm + "' || phone_1_value ~ '" + phoneNorm + "'",
                )
              } catch (_) {}

              if (!customer && targetUserId) {
                try {
                  const customersCol = $app.findCollectionByNameOrId('customers')
                  customer = new Record(customersCol)
                  customer.set('user_id', targetUserId)
                  customer.set('name', contactName)
                  customer.set('phone', phone.replace(/\D/g, ''))

                  let initialStatus = 'Novo'
                  try {
                    const activeCadences = $app.findRecordsByFilter(
                      'cadences',
                      "user_id = '" + targetUserId + "' && is_active = true",
                      'order',
                      1,
                      0,
                    )
                    if (activeCadences.length > 0) {
                      initialStatus = activeCadences[0].getString('title') || 'Novo'
                    }
                  } catch (_) {}
                  customer.set('status', initialStatus)

                  let source = referralLabel || 'Meta'
                  customer.set('source', source)
                  if (referralNotesEntry) customer.set('notes', referralNotesEntry)
                  $app.save(customer)

                  saveLog(
                    targetUserId,
                    'diagnostic',
                    'Novo lead capturado via Webhook: ' + contactName,
                    'Lead originado do telefone ' + phone + '. Origem: ' + source,
                    {
                      customer_id: customer.id,
                      phone: phone,
                      source: source,
                      referral: referral,
                    },
                  )
                } catch (err) {
                  saveLog(
                    targetUserId,
                    'meta_error',
                    'Falha ao criar lead do telefone ' + phone,
                    String(err),
                    { error: String(err), raw_body: body, phone: phone },
                  )
                }
              } else if (customer) {
                try {
                  let updatedCust = false
                  if (referralLabel) {
                    customer.set('source', referralLabel)
                    updatedCust = true
                  }
                  if (referralNotesEntry) {
                    const currentNotes = (customer.getString('notes') || '').trim()
                    if (!currentNotes) {
                      customer.set('notes', referralNotesEntry)
                      updatedCust = true
                    } else if (currentNotes.indexOf(referralNotesEntry) === -1) {
                      customer.set('notes', currentNotes + '\n' + referralNotesEntry)
                      updatedCust = true
                    }
                  }
                  if (updatedCust) {
                    $app.save(customer)
                  }
                } catch (uErr) {
                  $app
                    .logger()
                    .error('Failed to update existing customer referral', 'error', String(uErr))
                }
              }

              if (customer) {
                let isDuplicate = false
                try {
                  const recentMsgs = $app.findRecordsByFilter(
                    'conversations',
                    "customer_id = '" +
                      customer.id +
                      "' && sender = 'customer' && content = {:text}",
                    '-created',
                    1,
                    0,
                    { text: text },
                  )
                  if (recentMsgs.length > 0) {
                    const lastMsg = recentMsgs[0]
                    const diffMins =
                      (new Date().getTime() - new Date(lastMsg.getString('created')).getTime()) /
                      60000
                    if (diffMins < 5) isDuplicate = true
                  }
                } catch (_) {}

                if (!isDuplicate) {
                  const userId = customer.getString('user_id')
                  const conversation = new Record($app.findCollectionByNameOrId('conversations'))
                  conversation.set('customer_id', customer.id)
                  conversation.set('user_id', userId)
                  conversation.set('content', text)

                  const isSystemVerification =
                    phone.replace(/\D/g, '') === '447710173736' ||
                    /\b(?:\d{4,8})\s+[ée]\s+o\s+teu\s+c[oó]digo/i.test(text) ||
                    /(?:n[aã]o\s+o\s+partilhe|n[aã]o\s+compartilhe|don'?t\s+share)/i.test(text) ||
                    /c[oó]digo\s+(?:do\s+instagram|do\s+whatsapp|do\s+facebook|da\s+meta)/i.test(
                      text,
                    )

                  conversation.set('sender', isSystemVerification ? 'system' : 'customer')
                  conversation.set('channel', 'whatsapp')
                  $app.save(conversation)

                  saveLog(
                    userId,
                    'WEBHOOK',
                    'Mensagem recebida via Webhook do WhatsApp',
                    'Nova mensagem de cliente processada com sucesso.',
                    { customer_id: customer.id, phone: phone },
                  )
                }
              } else {
                saveLog(
                  targetUserId,
                  'meta_error',
                  'Lead ignorado: cliente nao pôde ser criado.',
                  'Telefone: ' + phone,
                )
              }
            }
          }
        }
      }
    }
  } catch (err) {
    $app.logger().error('Error processing Meta Webhook', 'err', err)
    saveLog(globalUserId, 'meta_error', 'Falha Critica no Webhook (Catch Global)', String(err), {
      error: String(err),
      raw_body: body,
    })
  }

  return e.json(200, { status: 'ok', message: 'Event received successfully' })
}

routerAdd('POST', '/backend/v1/meta-webhook', handleMetaGenericWebhookPost)
