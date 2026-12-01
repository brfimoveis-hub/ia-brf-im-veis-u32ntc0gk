// ============================================================
// BIA APRENDIZ — o loop que faz a Bia melhorar com os atendimentos
// ============================================================
// COMO A BIA APRENDE (verdade tecnica, sem enfeite):
// O motor ai_auto_reply.js monta o prompt com DOIS blocos:
//   1) biaLearningsText  <- bia_learnings rule_text da constituicao (soberano)
//   2) liveLessonsText   <- bia_learnings ativos que NAO sao constituicao,
//                           truncados em ~1450 caracteres
// Ou seja: o unico lugar onde uma licao aprendida vira comportamento REAL
// e bia_learnings com is_active=true. bia_maestro_insights NAO e lido pelo
// motor — serve so como historico. Este hook grava nos DOIS, e o que importa
// esta no primeiro.
//
// REGRA DE HONESTIDADE: sem conversa real medida, nao grava licao nenhuma.
// Uma licao inventada ocupa o orcamento de 1450 caracteres e ensina errado.
//
// GET /backend/v1/bia/aprendiz?k=CHAVE            -> analisa e mostra
// GET /backend/v1/bia/aprendiz?k=CHAVE&executar=1 -> analisa e grava
// ============================================================

routerAdd('GET', '/backend/v1/bia/aprendiz', (e) => {
  if (String(e.request.url.query().get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { erro: 'chave invalida' })
  }
  var executar = String(e.request.url.query().get('executar') || '') === '1'
  var limite = parseInt(e.request.url.query().get('limite') || '400', 10)
  if (isNaN(limite) || limite < 20) limite = 400
  if (limite > 800) limite = 800

  var out = {
    quando: new Date().toISOString(),
    modo: executar ? 'executar' : 'somente_leitura',
    conversas_lidas: 0,
    conversas_com_dialogo: 0,
    padroes: {},
    licao_gerada: '',
    licao_gravada: false,
    motivo_sem_licao: '',
  }

  // ---------- 1) ler conversas reais ----------
  var msgs = []
  try {
    msgs = $app.findRecordsByFilter('conversations', '', '-created', limite, 0)
  } catch (ex) {
    return e.json(500, { erro: String(ex).substring(0, 150) })
  }
  out.conversas_lidas = msgs.length

  var porCliente = {},
    ordem = []
  for (var i = 0; i < msgs.length; i++) {
    var cid = msgs[i].getString('customer_id')
    if (!cid) continue
    if (!porCliente[cid]) {
      porCliente[cid] = []
      ordem.push(cid)
    }
    porCliente[cid].push(msgs[i])
  }

  var RE = {
    link: /brfimoveis\.com\.br|https?:\/\//i,
    investiu:
      /\b(morar|investir|financiar|financiamento|entrada|analise\s+de\s+cr[eé]dito|j[aá]\s+fez|quanto\s+pretende|quantas?\s+pessoas|dormit[oó]rio|quantos?\s+quartos|casa\s+ou|apartamento\s+ou|qual\s+bairro|que\s+bairro|regi[aã]o|prazo|n[aã]o\s+pode\s+faltar|varanda|churrasqueira|vaga)\b.*\?/i,
    pedeTabela:
      /\b(tabela|valores?\s+por\s+unidade|parcelas?|fluxo\s+de\s+pagamento|condi[cç][oõ]es\s+de\s+pagamento)\b/i,
    preco: /R\$\s*[\d.]{3,}/i,
    condicao: /(entrada|parcela|refor[cç]o|financiad|sinal|ato)\b/i,
    pedeHumano:
      /\b(falar\s+com\s+(?:um\s+)?(?:humano|corretor|pessoa|atendente)|quero\s+um\s+humano)\b/i,
  }

  // ---------- 2) medir os padroes de falha ----------
  var F = {
    com_dialogo: 0,
    link_antes_de_investigar: 0,
    pediu_tabela: 0,
    tabela_respondida_com_link: 0,
    repetiu_resposta: 0,
    nao_investigou: 0,
    pediu_humano_sem_transbordo: 0,
    exemplos_link: [],
  }

  function palavras(t) {
    return String(t || '')
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) {
        return w.length > 3
      })
  }
  function jac(a, b) {
    var sa = {},
      sb = {},
      x,
      y
    for (x = 0; x < a.length; x++) sa[a[x]] = 1
    for (y = 0; y < b.length; y++) sb[b[y]] = 1
    var inter = 0,
      uni = 0,
      k
    for (k in sa) {
      uni++
      if (sb[k]) inter++
    }
    for (k in sb) {
      if (!sa[k]) uni++
    }
    return uni === 0 ? 0 : inter / uni
  }

  for (var c = 0; c < ordem.length; c++) {
    var cid2 = ordem[c]
    var lista = porCliente[cid2].slice().sort(function (a, b) {
      return String(a.getString('created')).localeCompare(String(b.getString('created')))
    })
    var der = [],
      dela = []
    for (var m = 0; m < lista.length; m++) {
      var s = lista[m].getString('sender')
      if (s === 'customer' || s === 'user' || s === 'lead') der.push(lista[m])
      else if (s === 'ai') dela.push(lista[m])
    }
    if (dela.length === 0 || der.length === 0) continue
    F.com_dialogo++

    // link antes de investigar
    var idxInv = -1,
      idxLink = -1
    for (var q = 0; q < dela.length; q++) {
      var cq = String(dela[q].getString('content') || '')
      if (idxInv === -1 && RE.investiu.test(cq)) idxInv = q
      if (idxLink === -1 && RE.link.test(cq)) idxLink = q
    }
    if (idxInv === -1) F.nao_investigou++
    if (idxLink !== -1 && (idxInv === -1 || idxLink < idxInv)) {
      F.link_antes_de_investigar++
      if (F.exemplos_link.length < 3) {
        F.exemplos_link.push(String(dela[idxLink].getString('content') || '').substring(0, 160))
      }
    }

    // tabela respondida com link
    var pediu = false
    for (var t = 0; t < der.length; t++) {
      if (RE.pedeTabela.test(String(der[t].getString('content') || ''))) {
        pediu = true
        break
      }
    }
    if (pediu) {
      F.pediu_tabela++
      var deuConteudo = false
      for (var t2 = 0; t2 < dela.length; t2++) {
        var ct = String(dela[t2].getString('content') || '')
        if (RE.preco.test(ct) && RE.condicao.test(ct)) {
          deuConteudo = true
          break
        }
      }
      if (!deuConteudo) F.tabela_respondida_com_link++
    }

    // repeticao
    for (var r = 1; r < dela.length; r++) {
      var a1 = palavras(dela[r - 1].getString('content'))
      var a2 = palavras(dela[r].getString('content'))
      if (a1.length > 5 && a2.length > 5 && jac(a1, a2) > 0.62) {
        F.repetiu_resposta++
        break
      }
    }

    // pediu humano sem transbordo
    var pediuH = false
    for (var h = 0; h < der.length; h++) {
      if (RE.pedeHumano.test(String(der[h].getString('content') || ''))) {
        pediuH = true
        break
      }
    }
    if (pediuH) {
      var transbordou = false
      for (var h2 = 0; h2 < dela.length; h2++) {
        if (
          /corretor\s+respons[áa]vel|vou\s+encaminhar/i.test(
            String(dela[h2].getString('content') || ''),
          )
        ) {
          transbordou = true
          break
        }
      }
      if (!transbordou) F.pediu_humano_sem_transbordo++
    }
  }

  out.conversas_com_dialogo = F.com_dialogo
  out.padroes = {
    conversas_com_dialogo: F.com_dialogo,
    link_antes_de_investigar: F.link_antes_de_investigar,
    nao_investigou: F.nao_investigou,
    pediu_tabela: F.pediu_tabela,
    tabela_respondida_com_link: F.tabela_respondida_com_link,
    repetiu_resposta: F.repetiu_resposta,
    pediu_humano_sem_transbordo: F.pediu_humano_sem_transbordo,
    exemplos: F.exemplos_link,
  }

  // ---------- 3) montar a licao (so com evidencia real) ----------
  if (F.com_dialogo < 5) {
    out.motivo_sem_licao =
      'Menos de 5 conversas com dialogo real (' +
      F.com_dialogo +
      '). ' +
      'Licao aprendida a partir de amostra pequena ensina errado. Nada gravado.'
    return e.json(200, out)
  }

  var frases = []
  if (F.link_antes_de_investigar > 0) {
    frases.push(
      'Em ' +
        F.link_antes_de_investigar +
        ' de ' +
        F.com_dialogo +
        ' conversas voce mandou link ANTES de investigar o cliente. Errado: investigue primeiro (objetivo, tipo, dormitorios, regiao).',
    )
  }
  if (F.tabela_respondida_com_link > 0) {
    frases.push(
      'Em ' +
        F.tabela_respondida_com_link +
        ' conversas o cliente pediu TABELA e recebeu so link/valor. ' +
        'Errado: entregue entrada, parcelas e financiamento; se nao tiver, diga que vai confirmar — nunca repita o link.',
    )
  }
  if (F.repetiu_resposta > 0) {
    frases.push(
      'Em ' +
        F.repetiu_resposta +
        ' conversas voce repetiu praticamente a mesma resposta. ' +
        'Cada mensagem precisa de informacao nova ou pergunta nova.',
    )
  }
  if (F.pediu_humano_sem_transbordo > 0) {
    frases.push(
      'Em ' +
        F.pediu_humano_sem_transbordo +
        ' conversas o cliente pediu uma pessoa e voce nao encaminhou. ' +
        'Use "Vou encaminhar para o corretor responsavel" e a tag [HANDOVER: Mauro].',
    )
  }

  if (frases.length === 0) {
    out.motivo_sem_licao =
      'Nenhum padrao de falha medido nas ' +
      F.com_dialogo +
      ' conversas com dialogo. Sem licao a gravar (e isso e bom).'
    return e.json(200, out)
  }

  // limita a ~600 chars (o motor corta o bloco vivo em 1450)
  var licao =
    'LICOES MEDIDAS NO ATENDIMENTO REAL (' +
    new Date().toISOString().substring(0, 10) +
    '):\n' +
    frases.join('\n')
  if (licao.length > 900) licao = licao.substring(0, 897) + '...'
  out.licao_gerada = licao

  if (!executar) {
    out.motivo_sem_licao = 'Modo leitura. Acrescente &executar=1 para gravar.'
    return e.json(200, out)
  }

  // ---------- 4) gravar como SLOT UNICO em bia_learnings ----------
  try {
    var userRec = $app.findFirstRecordByFilter('users', "email != ''")
    var userId = userRec ? userRec.id : ''

    // desativa a licao anterior deste loop (slot unico — nao infla o orcamento)
    var antigas = $app.findRecordsByFilter(
      'bia_learnings',
      "origin = 'bia_aprendiz' && is_active = true",
      '-created',
      20,
      0,
    )
    for (var a = 0; a < antigas.length; a++) {
      antigas[a].set('is_active', false)
      antigas[a].set('status', 'substituido')
      antigas[a].set('conflict_flag', 'Substituida pela medicao mais recente do Bia Aprendiz')
      $app.saveNoValidate(antigas[a])
    }

    var col = $app.findCollectionByNameOrId('bia_learnings')
    var novo = new Record(col)
    novo.set('user_id', userId)
    novo.set('title', 'Licoes medidas do atendimento (Bia Aprendiz)')
    novo.set('rule_text', licao)
    novo.set('category', 'comportamento')
    novo.set('learning_type', 'ERRO')
    novo.set('origin', 'bia_aprendiz')
    novo.set('status', 'aprovado')
    novo.set('author', 'Bia Aprendiz (medicao automatica)')
    novo.set('priority', 120)
    novo.set('is_active', true)
    novo.set('last_reviewed_at', new Date().toISOString())
    novo.set('reviewed_by', 'Sistema (medido)')
    $app.saveNoValidate(novo)
    out.licao_gravada = true
    out.licao_id = novo.id

    // historico em bia_maestro_insights (nao e lido pelo motor, mas fica o registro)
    try {
      var colI = $app.findCollectionByNameOrId('bia_maestro_insights')
      var ins = new Record(colI)
      ins.set('ciclo', new Date().toISOString().substring(0, 10))
      ins.set('status', 'ok')
      ins.set(
        'resumo',
        'Bia Aprendiz mediu ' + F.com_dialogo + ' conversas com dialogo e gravou licao.',
      )
      ins.set('learnings', JSON.stringify(frases))
      ins.set('metrics', JSON.stringify(out.padroes))
      $app.saveNoValidate(ins)
    } catch (_) {}
  } catch (gravErr) {
    out.erro_gravar = String(gravErr).substring(0, 180)
  }

  return e.json(200, out)
})
