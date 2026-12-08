// ===========================================================================
// @deprecated 08/12/2026 — FONTE ÚNICA DA INSTRUÇÃO DA BIA (decisão do dono)
// ===========================================================================
// O bloco "CONDUÇÃO — O FIO DA CONVERSA" já está integrado ao texto canônico
// (app_controls.bia_instruction_canonica). Este instalador está DESATIVADO e
// não grava mais em users.bia_instructions nem bia_learnings.rule_text —
// guarda de gravação da fonte única (retorna 410 sem alterar registro).
// (A rota /estado anterior foi mantida aqui embaixo, apenas de leitura.)
// ===========================================================================

routerAdd('GET', '/backend/v1/bia/conducao/estado', (e) => {
  var MARCA = 'CONDUCAO — O FIO DA CONVERSA'
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var canon = ''
    try {
      var ac = $app.findFirstRecordByFilter(
        'app_controls',
        "key = 'bia_instruction_canonica' && is_active = true",
      )
      if (ac) canon = String(ac.get('value') || '')
    } catch (_) {}
    return e.json(200, {
      ok: true,
      fonte_unica: 'app_controls.bia_instruction_canonica',
      canonico_chars: canon.length,
      tem_bloco_conducao: canon.indexOf(MARCA) !== -1,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
