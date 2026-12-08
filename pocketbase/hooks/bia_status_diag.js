// DIAGNOSTICO E CONSERTO: clientes com status fora da lista do SELECT.
//
// GET /backend/v1/bia/status/diag?k=brf-analista-2026                  -> so mede
// GET /backend/v1/bia/status/diag?k=brf-analista-2026&confirmar=SIM    -> conserta
//
// POR QUE (08/12/2026): voice_reply_fatal com "GoError: status: Invalid value
// Novo" (07/12 19:35 e 19:41). customers.status e um SELECT que so aceita os
// 10 estagios numerados. Um registro gravado com status='Novo' — de antes da
// correcao de 02/12 — NAO pode mais ser salvo: qualquer hook que faca
// $app.save(customer) estoura, e o efeito e a resposta por voz morrer.
// O motor de texto escapa porque usa saveNoValidate em varios pontos, mas
// quem valida quebra. Conserto: trazer esses registros para o 1o estagio real.
routerAdd('GET', '/backend/v1/bia/status/diag', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var confirmar = String(q.get('confirmar') || '') === 'SIM'

    var VALIDOS = [
      '1. Acolhimento',
      '2. Qualificação',
      '3. Apresentação Consultiva',
      '4. Sondagem Financeira',
      '5. Nutrição de Interesse',
      '6. Convite de Visita',
      '7. Confirmação e Rota',
      '8. Feedback da Visita',
      '9. Proposta e Condições',
      '10. Pós-venda e Indicação',
    ]

    var cs = []
    try {
      cs = $app.findRecordsByFilter('customers', '', '-created', 3000, 0)
    } catch (ex) {
      return e.json(200, { ok: false, erro: 'customers: ' + String(ex).substring(0, 200) })
    }

    var porStatus = {}
    var invalidos = []
    for (var i = 0; i < (cs ? cs.length : 0); i++) {
      var st = String(cs[i].getString('status') || '(vazio)')
      porStatus[st] = (porStatus[st] || 0) + 1
      if (VALIDOS.indexOf(st) === -1) {
        invalidos.push({
          id: cs[i].id,
          nome: String(cs[i].getString('name') || ''),
          status: st,
          criado: String(cs[i].getString('created') || '').substring(0, 19),
        })
      }
    }

    var out = {
      ok: true,
      total_clientes: cs.length,
      por_status: porStatus,
      invalidos_qtd: invalidos.length,
      invalidos: invalidos.slice(0, 30),
    }

    if (!confirmar) {
      out.dry_run = true
      out.para_consertar = 'adicione &confirmar=SIM'
      return e.json(200, out)
    }

    var consertados = 0
    var erros = []
    for (var j = 0; j < invalidos.length; j++) {
      try {
        var rec = $app.findRecordById('customers', invalidos[j].id)
        rec.set('status', '1. Acolhimento')
        $app.saveNoValidate(rec)
        consertados++
      } catch (ex2) {
        erros.push(invalidos[j].id + ': ' + String(ex2).substring(0, 120))
      }
    }
    out.consertados = consertados
    out.erros = erros.slice(0, 10)

    // prova: reler e recontar
    try {
      var cs2 = $app.findRecordsByFilter('customers', '', '-created', 3000, 0)
      var restam = 0
      for (var k = 0; k < (cs2 ? cs2.length : 0); k++) {
        if (VALIDOS.indexOf(String(cs2[k].getString('status') || '')) === -1) restam++
      }
      out.prova_invalidos_restantes = restam
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 250) })
  }
})
