// ACRESCENTAR INFORMAÇÃO À FICHA DO SKY (e a qualquer ficha por slug)
//
// GET /backend/v1/bia/ficha/acrescentar?k=brf-analista-2026&slug=sky-agronomica&confirmar=SIM
//   -> acrescenta ao description da ficha o fato confirmado pelo Mauro em
//      05/12/2026: duas unidades podem ser unificadas, formando um apartamento
//      único com DUAS VAGAS DUPLAS (quatro vagas).
//
// Por que existe: a Bia negou duas vezes essa possibilidade ao cliente, porque
// não estava em lugar nenhum da ficha. Informação que não está no cadastro não
// existe para ela. Idempotente: não duplica se já estiver gravado.
routerAdd('GET', '/backend/v1/bia/ficha/acrescentar', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, {
        ok: false,
        erro: 'passe &confirmar=SIM',
        aviso: 'nada foi alterado',
      })
    }
    var slug = String(q.get('slug') || 'sky-agronomica').trim()

    var rs = app.findRecordsByFilter('launches', 'slug = {:s}', '', 1, 0, { s: slug })
    if (!rs || !rs.length) {
      return e.json(200, { ok: false, erro: 'ficha nao encontrada para slug ' + slug })
    }
    var rec = rs[0]
    var desc = String(rec.getString('description') || '')

    var MARCA = 'UNIFICACAO DE UNIDADES'
    if (desc.indexOf(MARCA) !== -1) {
      return e.json(200, {
        ok: true,
        ja_existia: true,
        ficha: String(rec.getString('enterprise_name') || ''),
        chars: desc.length,
      })
    }

    var BLOCO =
      '\n\n=== ' +
      MARCA +
      ' — CONFIRMADO PELO PROPRIETARIO EM 05/12/2026 ===\n' +
      'DUAS UNIDADES PODEM SER UNIFICADAS EM UMA SO. Quando isso acontece, o ' +
      'apartamento resultante passa a ter DUAS VAGAS DUPLAS, ou seja, QUATRO vagas.\n' +
      'Como responder quando o cliente perguntar por mais vagas:\n' +
      '- NUNCA diga que "nao existe" ou que "nao e possivel unificar". E possivel.\n' +
      '- Explique com naturalidade: "sim, e possivel adquirir duas unidades e ' +
      'unifica-las; o resultado fica com duas vagas duplas, quatro vagas no total".\n' +
      '- Depois disso, pergunte qual seria a finalidade (morar com mais espaco, ' +
      'receber familia, ou investimento) e qual tipologia interessa, porque a ' +
      'uniao depende de quais unidades estao livres e da posicao no andar.\n' +
      '- Nao invente valor da uniao: os valores sao a soma das duas unidades na ' +
      'tabela vigente. Se o cliente quiser numero fechado, diga que o corretor ' +
      'responsavel confirma a combinacao exata das cotas.\n' +
      'Importante: cada apartamento hoje tem 1 vaga dupla (2 vagas). Duas unidades ' +
      'unificadas = 2 vagas duplas = 4 vagas.\n'

    rec.set('description', desc + BLOCO)
    app.saveNoValidate(rec)

    // confere na releitura
    var lido = ''
    try {
      var conf = app.findRecordById('launches', rec.id)
      lido = String(conf.getString('description') || '')
    } catch (_) {}

    // auditoria
    try {
      var lgCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'ficha_acrescimo')
      lg.set('message', 'Informacao de unificacao de unidades acrescentada a ficha')
      lg.set(
        'details',
        JSON.stringify({
          slug: slug,
          chars_antes: desc.length,
          chars_depois: lido.length,
          tem_marca: lido.indexOf(MARCA) !== -1,
        }),
      )
      app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, {
      ok: lido.indexOf(MARCA) !== -1,
      ficha: String(rec.getString('enterprise_name') || ''),
      chars_antes: desc.length,
      chars_depois: lido.length,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 250) })
  }
})
