// ============================================================================
// PROVA DE SEGURANÇA (ordem do dono, 08/12/2026) — status HTTP CRU das travas
// aplicadas pela migration 1763000310:
//
//   PASSO 1 (users): createRule = NULL
//   PASSO 2 (app_controls): update/delete só g5jto8bhulw01bz; create NULL;
//                           list/view PÚBLICOS (Bia lê por HTTP).
//
// O que a rota faz (tudo é PROVA; único escrever é PATCH no-op com o MESMO
// valor já gravado — nenhum dado muda):
//   P1  POST users sem auth                     -> esperado 400/403 (antes: 200)
//   P2  POST users com token de conta comum     -> esperado 400/403 (antes: 200)
//   P3  PATCH app_controls sem auth             -> esperado 403/404 (antes: 200)
//   P4  PATCH app_controls token conta comum    -> esperado 403/404 (antes: 200)
//   P5  PATCH app_controls token do DONO        -> esperado 200 (no-op)
//   P6  GET público dos 8 registros             -> esperado 200 (sempre)
//
// Conta comum usada: teste2_1796743320@exemplo-teste.com (id 8qytkzlfz5lg2iv),
// criada às 15:22 pelo PRÓPRIO DONO durante o teste da brecha — não é conta
// nova; o token é gerado em memória dentro do backend (newAuthToken) e nunca
// sai daqui nem é gravado em log.
// ============================================================================
routerAdd('GET', '/backend/v1/seguranca/prova', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var base = $app.settings().meta.appURL
    function statusDe(res) {
      if (!res) return null
      if (res.statusCode) return res.statusCode
      if (res.status) return res.status
      try {
        if (res.json && res.json.status) return res.json.status
        if (res.json && res.json.code) return res.json.code
      } catch (_) {}
      return null
    }
    function corpoDe(res) {
      if (!res) return null
      try {
        if (res.raw) return String(res.raw).substring(0, 220)
        if (res.body) return String(res.body).substring(0, 220)
      } catch (_) {}
      return null
    }

    var resultado = { ok: true, quando: new Date().toISOString(), provas: {} }

    // ---------- token de conta comum (em memória, não gravado) ----------
    var tokenComum = ''
    try {
      var comum = $app.findRecordById('users', '8qytkzlfz5lg2iv')
      tokenComum = comum.newAuthToken()
    } catch (errT) {
      resultado.provas.erro_token_comum = String(errT).substring(0, 200)
    }

    // ---------- token do DONO (em memória, não gravado) ----------
    var tokenDono = ''
    try {
      var dono = $app.findRecordById('users', 'g5jto8bhulw01bz')
      tokenDono = dono.newAuthToken()
    } catch (errD) {
      resultado.provas.erro_token_dono = String(errD).substring(0, 200)
    }

    // ---------- P1: POST users sem auth ----------
    try {
      var r1 = $http.send({
        url: base + '/api/collections/users/records',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'prova-trava-' + Date.now() + '@exemplo-teste.com',
          password: 'ProvaSegura123!',
          passwordConfirm: 'ProvaSegura123!',
        }),
      })
      resultado.provas.P1_post_users_sem_auth = {
        status: statusDe(r1),
        corpo: corpoDe(r1),
      }
    } catch (err1) {
      resultado.provas.P1_erro = String(err1).substring(0, 200)
    }

    // ---------- P2: POST users com token de conta comum ----------
    if (tokenComum) {
      try {
        var r2 = $http.send({
          url: base + '/api/collections/users/records',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: tokenComum,
          },
          body: JSON.stringify({
            email: 'prova-trava2-' + Date.now() + '@exemplo-teste.com',
            password: 'ProvaSegura123!',
            passwordConfirm: 'ProvaSegura123!',
          }),
        })
        resultado.provas.P2_post_users_token_comum = {
          status: statusDe(r2),
          corpo: corpoDe(r2),
        }
      } catch (err2) {
        resultado.provas.P2_erro = String(err2).substring(0, 200)
      }
    }

    // ---------- alvo das provas de PATCH ----------
    var alvo = null
    try {
      alvo = $app.findFirstRecordByFilter('app_controls', "key = 'regua_daily_cap'")
    } catch (_) {}
    if (!alvo) {
      try {
        alvo = $app.findFirstRecordByFilter('app_controls', "key = 'regua_automations_active'")
      } catch (_) {}
    }
    var descOriginal = alvo ? String(alvo.getString('description') || '') : ''

    // ---------- P3: PATCH sem auth ----------
    if (alvo) {
      try {
        var r3 = $http.send({
          url: base + '/api/collections/app_controls/records/' + alvo.id,
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: 'PROVA — não deve aplicar' }),
        })
        resultado.provas.P3_patch_sem_auth = {
          status: statusDe(r3),
          corpo: corpoDe(r3),
        }
      } catch (err3) {
        resultado.provas.P3_erro = String(err3).substring(0, 200)
      }
    }

    // ---------- P4: PATCH com token de conta comum ----------
    if (alvo && tokenComum) {
      try {
        var r4 = $http.send({
          url: base + '/api/collections/app_controls/records/' + alvo.id,
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: tokenComum,
          },
          body: JSON.stringify({ description: 'PROVA — não deve aplicar' }),
        })
        resultado.provas.P4_patch_token_comum = {
          status: statusDe(r4),
          corpo: corpoDe(r4),
        }
      } catch (err4) {
        resultado.provas.P4_erro = String(err4).substring(0, 200)
      }
    }

    // ---------- P5: PATCH com token do DONO (no-op: mesmo valor) ----------
    if (alvo && tokenDono) {
      try {
        var r5 = $http.send({
          url: base + '/api/collections/app_controls/records/' + alvo.id,
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: tokenDono,
          },
          body: JSON.stringify({ description: descOriginal }),
        })
        resultado.provas.P5_patch_token_dono = {
          status: statusDe(r5),
          corpo: corpoDe(r5) ? String(corpoDe(r5)).substring(0, 80) : null,
        }
      } catch (err5) {
        resultado.provas.P5_erro = String(err5).substring(0, 200)
      }
    }

    // ---------- P6: GET público dos 8 registros ----------
    try {
      var r6 = $http.send({
        url:
          base +
          "/api/collections/app_controls/records?perPage=50&filter=(key='bia_instruction_canonica'%20%7C%7C%20key='regua_automations_active'%20%7C%7C%20key='campaign_window'%20%7C%7C%20key='bia_window_24h'%20%7C%7C%20key='bia_voice_reply_active'%20%7C%7C%20key='convite_vistage'%20%7C%7C%20key='ebook_continuous_mode'%20%7C%7C%20key='regua_daily_cap')",
        method: 'GET',
      })
      var chaves = []
      try {
        if (r6.json && r6.json.items) {
          for (var i = 0; i < r6.json.items.length; i++) {
            chaves.push({
              key: r6.json.items[i].key,
              is_active: r6.json.items[i].is_active,
              value_len: String(r6.json.items[i].value || '').length,
            })
          }
        }
      } catch (_) {}
      resultado.provas.P6_get_publico = {
        status: statusDe(r6),
        total_lidas: chaves.length,
        chaves: chaves,
      }
    } catch (err6) {
      resultado.provas.P6_erro = String(err6).substring(0, 200)
    }

    // ---------- integridade: o alvo saiu da prova sem mudança? ----------
    if (alvo) {
      try {
        var depois = $app.findRecordById('app_controls', alvo.id)
        resultado.integridade_alvo = {
          key: depois.getString('key'),
          is_active: depois.getBool('is_active'),
          description_intacta: String(depois.getString('description') || '') === descOriginal,
        }
      } catch (_) {}
    }

    // ---------- regras vivas ----------
    try {
      var u = $app.findCollectionByNameOrId('users')
      var a = $app.findCollectionByNameOrId('app_controls')
      resultado.regras = {
        users_create: String(u.createRule),
        ac_update: String(a.updateRule),
        ac_delete: String(a.deleteRule),
        ac_create: String(a.createRule),
        ac_list: String(a.listRule),
        ac_view: String(a.viewRule),
      }
    } catch (errR) {
      resultado.erro_regras = String(errR).substring(0, 200)
    }

    return e.json(200, resultado)
  } catch (fatal) {
    return e.json(500, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
