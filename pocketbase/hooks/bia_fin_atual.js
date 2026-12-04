// CONTEÚDO DA TABELA DE FINANCIAMENTO — o que a Bia realmente lê
//
// GET /backend/v1/bia/fin/atual?k=brf-analista-2026
//
// ARMADILHA MEDIDA (04/12/2026): banks_data é gravado com JSON.stringify e o
// `get()` devolve um ARRAY DE BYTES (Uint8Array), não string. Por isso `.length`
// dava 2994 "bancos" e o conteúdo saía como [91,123,34,...]. O certo é
// getString() + JSON.parse.
routerAdd('GET', '/backend/v1/bia/fin/atual', (e) => {
  var app = $app
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var rs = app.findRecordsByFilter('financing_memos', '', '-created', 1, 0)
    if (!rs || rs.length === 0) {
      return e.json(200, {
        ok: true,
        existe: false,
        nota: 'nenhum memo de financiamento cadastrado',
      })
    }
    var r = rs[0]

    // getString() devolve o texto como foi gravado
    var bruto = String(r.getString('banks_data') || '')
    var bancos = []
    var erroParse = ''
    try {
      if (bruto) {
        var arr = JSON.parse(bruto)
        if (Object.prototype.toString.call(arr) === '[object Array]') bancos = arr
      }
    } catch (err) {
      erroParse = String(err).substring(0, 160)
    }

    var simplificado = []
    for (var i = 0; i < bancos.length; i++) {
      var b = bancos[i] || {}
      simplificado.push({
        banco: String(b.bank_name || b.bank_code || ''),
        entrada_min_pct: b.min_down_payment_pct != null ? b.min_down_payment_pct : null,
        financia_max_pct: b.max_financing_pct != null ? b.max_financing_pct : null,
        taxa: String(
          b.rate_details ||
            (b.rate_effective_annual_pct != null ? b.rate_effective_annual_pct + '% a.a.' : ''),
        ),
        comprometimento_max_pct:
          b.max_income_commitment_pct != null ? b.max_income_commitment_pct : null,
        prazo_meses: b.max_term_months != null ? b.max_term_months : null,
        aceita_fgts: b.fgts_accepted === true,
        regras: String(b.special_rules || '').substring(0, 160),
      })
    }

    return e.json(200, {
      ok: true,
      existe: true,
      referencia: String(r.getString('reference_date') || ''),
      criado: String(r.getString('created') || '').substring(0, 19),
      fonte: String(r.getString('source') || '').substring(0, 200),
      parcial: r.getBool('is_partial'),
      chars_banks_data: bruto.length,
      total_bancos: bancos.length,
      erro_parse: erroParse,
      bancos: simplificado,
      summary_chars: String(r.getString('summary_text') || '').length,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: 'fatal: ' + String(fatal).substring(0, 220) })
  }
})
