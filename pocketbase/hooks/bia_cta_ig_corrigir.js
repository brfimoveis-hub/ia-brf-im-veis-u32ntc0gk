// CORREÇÃO DO CTA DOS POSTS PENDENTES — Instagram (15/12/2026, Vini)
//
// GET /backend/v1/bia/posts/cta-ig/corrigir?k=brf-analista-2026&confirmar=SIM
//
// POR QUE EXISTE: a agenda (bia_sky_agenda_recriar.js) gravou nos posts o
// anexo "🔗 https://wa.me/5548992098050", que o publicador
// (bia_sky_agenda_v2.js) acrescentava à legenda. O Instagram NUNCA torna URL
// de legenda clicável — para qualquer conta — então o cliente via o link e
// não conseguia abrir (relato do dono no post do SKY de 15/12).
//
// Esta rota regrava a legenda dos posts AINDA NÃO publicados: tira a URL
// solta e grava o CTA que direciona ao canal clicável (link da bio / botão
// de WhatsApp do perfil). É idempotente. Posts já publicados NÃO são
// tocados (a Graph API não permite editar legenda de mídia publicada) e
// NENHUM registro é apagado — diferente de /bia/sky/agenda/recriar, que
// refaz a agenda inteira.
//
// O link_cta do registro é PRESERVADO (ou regravado com o wa.me canônico da
// Bia, 5548992098050): ele continua sendo usado pelo Facebook, onde a URL é
// clicável, e pelos anúncios CTWA.
routerAdd('GET', '/backend/v1/bia/posts/cta-ig/corrigir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var CTA_NOVO = '📲 Toque no link da bio ou no botão de WhatsApp do perfil para falar com a Bia.'
    var WA_CANONICO = 'https://wa.me/5548992098050'

    var agenda = []
    try {
      agenda = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' || created_by = 'terra-agenda-30'",
        'scheduled_at',
        300,
        0,
      )
    } catch (_) {
      return e.json(200, { ok: false, erro: 'colecao scheduled_posts indisponivel' })
    }

    var pendentes = 0
    var comUrlMorta = 0
    var corrigidos = 0
    var erros = []
    var exemplos = []
    for (var i = 0; i < agenda.length; i++) {
      var p = agenda[i]
      var status = String(p.getString('status') || '')
      if (status === 'publicado' || status === 'cancelado') continue
      pendentes++

      var cap = String(p.getString('caption') || '')
      var temUrl = cap.indexOf('https://wa.me/') !== -1 || cap.indexOf('🔗') !== -1
      if (!temUrl) continue
      comUrlMorta++

      // toda linha que carrega URL solta (ou o anexo antigo) sai da legenda
      var limpo = cap
        .split('\n')
        .filter(function (ln) {
          var t = ln.trim()
          return t.indexOf('https://wa.me/') === -1 && t.indexOf('🔗') === -1
        })
        .join('\n')
        .trim()

      if (String(q.get('confirmar') || '') === 'SIM') {
        try {
          p.set('caption', limpo + '\n\n' + CTA_NOVO)
          if (String(p.getString('link_cta') || '').trim() === '') {
            p.set('link_cta', WA_CANONICO)
          }
          $app.saveNoValidate(p)
          corrigidos++
          if (exemplos.length < 3) {
            exemplos.push({
              id: p.id,
              quando: String(p.getString('scheduled_at') || ''),
              cta_novo: CTA_NOVO,
            })
          }
        } catch (err) {
          erros.push(p.id + ': ' + String(err).substring(0, 100))
        }
      }
    }

    return e.json(200, {
      ok: erros.length === 0,
      pendentes: pendentes,
      com_url_na_legenda: comUrlMorta,
      corrigidos: corrigidos,
      modo: 'aplicado',
      exemplos: exemplos,
      erros: erros,
      nota: 'Posts já publicados não podem ter a legenda editada pela Graph API — a correção vale para o que ainda vai sair.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
