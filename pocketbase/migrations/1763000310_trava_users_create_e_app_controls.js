/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// ORDEM DE SEGURANÇA DO DONO (08/12/2026) — travar criação de conta e escrita
// em app_controls. Só muda QUEM PODE ESCREVER; nada de estrutura, nomes,
// coleções ou leitura muda (PASSO 3 da ordem).
//
// PASSO 1 — users.createRule = NULL: ninguém cria conta pela API (nem logado).
//           Conta nova nasce só por criação manual do admin (painel/superuser).
// PASSO 2 — app_controls: update/delete apenas para o usuário do dono
//           g5jto8bhulw01bz (brfimoveis@gmail.com); createRule = NULL;
//           list/view continuam VAZIOS (público) — a Bia lê os 8 registros
//           por HTTP a cada resposta e a régua lê regua_automations_active.
//
// Provas de antes (com registro no próprio banco, ver hook bia_seg_prova):
//   POST users sem auth       -> 200 (conta criada)  [comprovado pelo dono 3x]
//   PATCH app_controls sem auth -> 200 (chave prova_patch_negado criada)
//
// DOWNSAFE: a idempotência vem de ler e regravar as MESMAS regras; o down
// devolve as regras que existiam ANTES desta migration (users.create público,
// app_controls aberto para qualquer autenticado) — como o dono pediu em
// "prova falhou = reverter".
// ============================================================================
migrate(
  (app) => {
    // ---------------------- ANTES (estado real) ----------------------
    var usersColBefore = app.findCollectionByNameOrId('users')
    var acColBefore = app.findCollectionByNameOrId('app_controls')
    console.log(
      '[SEGURANCA] ANTES users.create=[' +
        String(usersColBefore.createRule) +
        '] app_controls.update=[' +
        String(acColBefore.updateRule) +
        '] app_controls.create=[' +
        String(acColBefore.createRule) +
        ']',
    )

    // ---------------------- PASSO 1: users ----------------------
    usersColBefore.createRule = null
    app.save(usersColBefore)

    // ---------------------- PASSO 2: app_controls ----------------------
    acColBefore.updateRule = "@request.auth.id = 'g5jto8bhulw01bz'"
    acColBefore.deleteRule = "@request.auth.id = 'g5jto8bhulw01bz'"
    acColBefore.createRule = null
    // listRule e viewRule PERMANECEM VAZIOS (público) — não são tocados aqui.
    app.save(acColBefore)

    var usersColAfter = app.findCollectionByNameOrId('users')
    var acColAfter = app.findCollectionByNameOrId('app_controls')
    console.log(
      '[SEGURANCA] DEPOIS users.create=[' +
        String(usersColAfter.createRule) +
        '] app_controls.update=[' +
        String(acColAfter.updateRule) +
        '] app_controls.delete=[' +
        String(acColAfter.deleteRule) +
        '] app_controls.create=[' +
        String(acColAfter.createRule) +
        '] list=[' +
        String(acColAfter.listRule) +
        '] view=[' +
        String(acColAfter.viewRule) +
        ']',
    )
  },
  (app) => {
    // ---------------------- DOWN: volta ao estado de antes ----------------------
    var usersCol = app.findCollectionByNameOrId('users')
    usersCol.createRule = ''
    app.save(usersCol)

    var acCol = app.findCollectionByNameOrId('app_controls')
    acCol.updateRule = ''
    acCol.deleteRule = ''
    acCol.createRule = ''
    app.save(acCol)
    console.log('[SEGURANCA] DOWN aplicado: regras voltaram ao estado anterior')
  },
)
