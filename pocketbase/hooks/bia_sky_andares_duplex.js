// ===========================================================================
// SKY (LM347) — A CONTA DOS ANDARES EXPLICADA (duplex ocupa dois andares)
//
// GET /backend/v1/bia/sky/andares_duplex?k=brf-analista-2026&confirmar=SIM
//
// FONTE: o dono (10/12/2026) + página do site ("56 apartamentos em 33 andares").
// POR QUE A CONTA "ANDARES x 2" NÃO FECHA: algumas unidades ocupam DOIS andares
// (duplex). 33 andares x 2 = 66 posições, mas são 56 apartamentos porque:
//   - a Penthouse de 278,50 m² ocupa dois pavimentos (inferior + superior);
//   - o Andar Unificado de 360 m² é um andar inteiro por apartamento.
// Ou seja: 56 é o número de APARTAMENTOS; 33 é o número de ANDARES. Um não se
// calcula a partir do outro. Quem perguntar "como cabem 56 em 33 andares?"
// recebe essa explicação — nunca uma conta inventada.
//
// Reescreve o bloco de números da description (launch e imóvel LM347).
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/sky/andares_duplex', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var BLOCO =
      '=== QUANTOS APARTAMENTOS — RESPONDER 56 ===\n' +
      'O predio tem 56 apartamentos em 33 andares + 1 loja no terreo.\n' +
      'SE PERGUNTAREM QUANTOS APARTAMENTOS: a resposta e 56.\n' +
      'SE PERGUNTAREM QUANTOS ANDARES: a resposta e 33.\n' +
      'Nunca diga 44 como total do predio, e nunca diga que a pagina do site esta errada: ela esta certa.\n' +
      '- NAO FACA A CONTA "andares x 2" e nao invente relacao entre andares e unidades. ' +
      'Ela nao fecha (33 x 2 = 66) porque algumas unidades ocupam DOIS andares (duplex): ' +
      'a Penthouse de 278,50 m2 ocupa dois pavimentos (um inferior e um superior), e o ' +
      'Andar Unificado de 360 m2 e um andar inteiro por apartamento. Se o cliente perguntar ' +
      '"como cabem 56 apartamentos em 33 andares?", a resposta e essa: as duplex ocupam dois andares cada.\n' +
      '- O que tem 44 e a TABELA DE VENDAS desta fase: ela lista 22 andares (do 10o ao 31o), ' +
      '2 unidades por andar = 44 unidades, sendo 36 disponiveis e 8 reservadas. ' +
      'Esses 22 andares NAO sao o predio inteiro: sao a fase que a tabela cobre.\n' +
      '- 28 unidades de 3 suites: 180,00 m2 (as duas do 17o andar tem 200,05 m2)\n' +
      '- 16 unidades de 4 suites: 230,00 m2 ate o 16o andar; 278,50 m2 nos dois ultimos\n' +
      '- Vagas: 01 vaga dupla por apartamento; as duas coberturas de 278,50 m2 tem 02 duplas\n' +
      '- Custo total disponivel: 3 suites de R$ 3.138.863,74 a R$ 3.502.618,66 / 4 suites de R$ 3.538.975,42 a R$ 5.531.891,37\n' +
      '- Loja de 148 m2 por R$ 740.000 (RESERVADA)\n'

    var out = { ok: true, passos: [] }

    function troca(rec, campo) {
      var d = String(rec.getString(campo) || '')
      if (!d) return false
      var ini = d.indexOf('=== QUANTOS APARTAMENTOS')
      if (ini === -1) ini = d.indexOf('=== NUMEROS REAIS')
      var fim = d.indexOf('=== COMO SE PAGA ===')
      if (ini === -1 || fim === -1 || fim <= ini) return false
      var novo = d.slice(0, ini) + BLOCO + '\n' + d.slice(fim)
      if (novo === d) return false
      rec.set(campo, novo)
      return true
    }

    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (ls && ls.length) {
      var L = ls[0]
      if (troca(L, 'description')) {
        $app.saveNoValidate(L)
        out.passos.push('launch.description: bloco com a explicacao do duplex')
      } else {
        out.passos.push('launch.description: nada a trocar')
      }
    }

    var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
    if (ps && ps.length) {
      var P = ps[0]
      if (troca(P, 'description')) {
        $app.saveNoValidate(P)
        out.passos.push('LM347 description: bloco com a explicacao do duplex')
      } else {
        out.passos.push('LM347 description: nada a trocar')
      }
    }

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
