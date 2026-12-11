// CORREÇÃO DO REGISTRO DO SLOT 1 (11/12/2026, Vini)
//
// GET /backend/v1/bia/sky/v2/reabrir?k=...&confirmar=SIM
//
// POR QUE EXISTE: às 00:45 (fora da janela) o publicador ANTIGO publicou um
// criativo e gravou o log `sky_pub_ok` com a chave `2026-11-12#1` no formato
// errado — o log diz "chave 2026-12-11#1". Como a idempotência do motor novo
// procura `chave <dia>#<slot>`, ele acharia que o slot 1 de hoje já saiu e não
// publicaria às 07:00.
//
// Esta rota grava um log de isenção com o tipo `sky_pub_slot_reaberto`, e o
// motor v2 passou a ignorar qualquer `sky_pub_ok` cuja chave também apareça ali.
// Assim as 07:00 publica o criativo 1 da agenda normalmente.
routerAdd('GET', '/backend/v1/bia/sky/v2/reabrir', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }
    var chave = String(q.get('chave') || '').trim()
    if (!chave) {
      // calcula a chave de hoje no fuso de Brasília
      var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
      var dia =
        br.getUTCFullYear() +
        '-' +
        String(br.getUTCMonth() + 1).padStart(2, '0') +
        '-' +
        String(br.getUTCDate()).padStart(2, '0')
      chave = dia + '#1'
    }

    var col = $app.findCollectionByNameOrId('system_logs')
    var r = new Record(col)
    r.set('type', 'sky_pub_slot_reaberto')
    r.set('message', 'slot reaberto para publicar de novo: ' + chave)
    $app.saveNoValidate(r)

    // conferir quantos sky_pub_ok existem com essa chave
    var quantos = 0
    try {
      var lg = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_ok' && message ~ {:c}",
        '',
        20,
        0,
        { c: 'chave ' + chave },
      )
      quantos = lg.length
    } catch (_) {}

    return e.json(200, {
      ok: true,
      chave_reaberta: chave,
      logs_antigos_com_essa_chave: quantos,
      efeito: 'o motor v2 vai ignorar esses logs e publicar no horario',
    })
  } catch (f) {
    return e.json(200, { ok: false, erro: String(f).substring(0, 250) })
  }
})
