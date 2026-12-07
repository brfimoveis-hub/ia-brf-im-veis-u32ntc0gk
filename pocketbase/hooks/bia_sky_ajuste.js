// ===========================================================================
// SKY (LM347) — DOIS AJUSTES DE CADASTRO, IDEMPOTENTES
//
// POST /backend/v1/bia/sky/ajuste?k=brf-analista-2026&confirmar=SIM
//
// 1) `launches.differentials` do SKY dizia "56 apartamentos" enquanto a tabela
//    oficial de 19/11/2026 (44 em 22 andares) e a propria description dizem 44.
//    Ficha que se contradiz é a origem da gafe.
// 2) Teste de 07/12/2026: ao ser perguntada "quem é a construtora do SKY?",
//    a Bia respondeu "ainda não tem a construtora informada na ficha, vou
//    confirmar com o responsável" — mas a ficha diz "Administração e
//    atendimento: Planner" e a página oficial do empreendimento
//    (ConectaImob) traz "Realização: Planner". Ela negou informação que tem.
//    Este bloco entra no TOPO da descrição (dentro do corte que a Bia lê).
//
// Só toca nesses dois pontos; não reescreve o resto da ficha.
// ===========================================================================
routerAdd('POST', '/backend/v1/bia/sky/ajuste', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { ok: false, erro: 'chave invalida' })
  }
  if (String(e.request.url.query().get('confirmar') || '') !== 'SIM') {
    return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
  }

  var out = { ok: true, passos: [], diff: {}, verificado: {} }

  var BLOCO =
    '=== QUEM FAZ — RESPONDER, NAO NEGAR ===\n' +
    'Realizacao do SKY – Agronomica: Planner (fonte: pagina oficial do empreendimento). ' +
    'Se o cliente perguntar quem e a construtora, a incorporadora ou quem realiza o ' +
    'empreendimento, a resposta e Planner. NUNCA diga que a ficha nao tem essa ' +
    'informacao nem que vai confirmar com o responsavel: a informacao existe e e essa.\n\n'

  try {
    var ls = $app.findRecordsByFilter('launches', "slug = 'sky-agronomica'", '', 1, 0)
    if (!ls || !ls.length) return e.json(404, { ok: false, erro: 'lancamento sky nao encontrado' })
    var L = ls[0]

    // --- 1) diferenciais: 56 -> 44 ---
    var dif = String(L.getString('differentials') || '')
    out.diff.antes = dif.length
    var difNovo = dif.split('56 apartamentos').join('44 apartamentos')
    if (difNovo !== dif) {
      L.set('differentials', difNovo)
      out.passos.push('differentials: 56 -> 44 apartamentos')
    } else {
      out.passos.push('differentials: nada a trocar (ja era 44 ou texto diferente)')
    }
    out.diff.depois = difNovo.length

    // --- 2) bloco "quem faz" no topo da descricao (launch e imovel iguais) ---
    var MARCA = '=== QUEM FAZ — RESPONDER, NAO NEGAR ==='
    var dLaunch = String(L.getString('description') || '')
    if (dLaunch.indexOf(MARCA) === -1) {
      L.set('description', BLOCO + dLaunch)
      out.passos.push('description do lancamento: bloco QUEM FAZ no topo')
    } else {
      out.passos.push('description do lancamento: bloco ja existia')
    }

    $app.saveNoValidate(L)

    // imovel do catalogo mantem a MESMA ficha
    try {
      var ps = $app.findRecordsByFilter('properties', "code = 'LM347'", '', 1, 0)
      if (ps && ps.length) {
        var P = ps[0]
        var dP = String(P.getString('description') || '')
        if (dP.indexOf(MARCA) === -1) {
          P.set('description', BLOCO + dP)
          $app.saveNoValidate(P)
          out.passos.push('description do imovel LM347: bloco QUEM FAZ no topo')
        } else {
          out.passos.push('description do imovel LM347: bloco ja existia')
        }
      }
    } catch (exP) {
      out.aviso_imovel = String(exP).substring(0, 160)
    }

    // confere relendo
    var conf = $app.findRecordById('launches', L.id)
    var difLido = String(conf.getString('differentials') || '')
    var descLido = String(conf.getString('description') || '')
    out.verificado = {
      diff_chars: difLido.length,
      diff_tem_56: difLido.indexOf('56 apartamentos') !== -1,
      diff_trecho: difLido.substring(0, 150),
      desc_chars: descLido.length,
      desc_tem_bloco: descLido.indexOf(MARCA) !== -1,
      desc_inicio: descLido.substring(0, 120),
    }
    out.ok = out.verificado.diff_tem_56 === false && out.verificado.desc_tem_bloco === true

    try {
      var lgCol = $app.findCollectionByNameOrId('system_logs')
      var lg = new Record(lgCol)
      lg.set('type', 'ficha_corrigida')
      lg.set('message', 'SKY: diferenciais 56->44 e bloco QUEM FAZ (Planner) na ficha')
      lg.set('details', JSON.stringify(out.verificado))
      $app.saveNoValidate(lg)
    } catch (_) {}

    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
