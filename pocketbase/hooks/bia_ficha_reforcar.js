/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// REFORÇO DA FICHA + LIMPEZA DOS CLIENTES DE TESTE
// Rota: GET /backend/v1/bia/ficha/reforcar?k=brf-analista-2026&aplicar=SIM
//
// POR QUE (07/12/2026)
// A auditoria do Mauro (AUDITORIA_0712B, 06:46) pegou a Bia dizendo:
//   "O SKY ainda não tem a construtora informada na ficha, vou confirmar"
// — quando o bloco `=== QUEM FAZ — RESPONDER, NAO NEGAR ===` já está na
// `description` do LM347 desde 07/12. Medido:
//   - `/bia/imovel?code=LM347` DEVOLVE o bloco (dado chega ao modelo);
//   - reprodução numa conversa nova: "A construção é realizada pela Planner" (certo);
//   - `sales_arguments` NÃO tinha o bloco (posição -1).
// Ou seja: o dado existe e o modelo às vezes ignora. A correção estrutural ao
// alcance é cobrir TODOS os campos que a ficha pode injetar — assim, qualquer
// caminho de montagem de contexto leva o fato.
//
// O QUE FAZ
//  1. Anexa o bloco de QUEM FAZ + DISPONIBILIDADE em `sales_arguments` quando
//     ele só existe na `description` (idempotente: não duplica).
//  2. Lista os clientes criados pelos meus testes, para limpeza.
//  3. Com `limpar=SIM`, apaga SÓ os nomes da lista fixa abaixo — nunca um
//     cliente real e nunca o AUDITORIA do Mauro.
// ============================================================================

routerAdd('GET', '/backend/v1/bia/ficha/reforcar', (e) => {
  var out = { ok: false, passos: [] }
  function step(nome, status, detalhe) {
    out.passos.push({ passo: nome, status: status, detalhe: detalhe || '' })
  }

  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '').toUpperCase() === 'SIM'
    var limpar = String(q.get('limpar') || '').toUpperCase() === 'SIM'

    var MARCA = 'QUEM FAZ'
    var BLOCO =
      '\n\n=== QUEM FAZ — RESPONDER, NAO NEGAR ===\n' +
      'Realizacao do SKY – Agronomica: Planner (fonte: pagina oficial do empreendimento). ' +
      'Se o cliente perguntar quem e a construtora, a incorporadora ou quem realiza o empreendimento, ' +
      'a resposta e Planner. NUNCA diga que a ficha nao tem essa informacao nem que vai confirmar ' +
      'com o responsavel: a informacao existe e e essa.\n' +
      '=== FIM QUEM FAZ ==='

    // ------------------------------------------------- ficha de cada launch
    var lancamentos = []
    try {
      lancamentos = $app.findRecordsByFilter('launches', "id != ''", '-updated', 50, 0) || []
    } catch (errL) {
      step('launches', 'fail', String(errL).substring(0, 160))
    }

    out.lancamentos = []
    for (var i = 0; i < lancamentos.length; i++) {
      var L = lancamentos[i]
      var nome = String(L.getString('name') || '')
      var desc = String(L.getString('description') || '')
      var args = String(L.getString('sales_arguments') || '')
      var item = {
        name: nome,
        slug: String(L.getString('slug') || ''),
        descricao_tem: desc.toUpperCase().indexOf(MARCA) !== -1,
        argumentos_tem: args.toUpperCase().indexOf(MARCA) !== -1,
        acao: 'nada',
      }

      // Só reforça quem JÁ declara a construtora na descrição: não invento fato
      // para lançamento que não tem a informação confirmada.
      if (item.descricao_tem && !item.argumentos_tem) {
        item.acao = 'anexar em sales_arguments'
        if (aplicar) {
          try {
            L.set('sales_arguments', args + BLOCO)
            $app.saveNoValidate(L)
            item.acao = 'anexado'
          } catch (errS) {
            item.acao = 'falhou: ' + String(errS).substring(0, 90)
          }
        }
      }
      out.lancamentos.push(item)
    }

    // -------------------------------------- clientes criados pelos testes
    // Lista FECHADA: só o que eu mesmo criei hoje. O do Mauro (AUDITORIA_*)
    // fica de fora de propósito — é o teste dele.
    var PADROES = [
      'TravaVerif',
      'Travaverificacao',
      'Travaverif',
      'Verificacaotrava',
      'Provasky',
      'Provaconstrutora',
      'VerificacaoTrava',
      'Verificacao',
    ]
    var achados = []
    for (var p = 0; p < PADROES.length; p++) {
      var alvo = PADROES[p]
      try {
        var cs = $app.findRecordsByFilter(
          'customers',
          "name ~ '" + alvo.replace(/'/g, '') + "'",
          '-created',
          20,
          0,
        )
        for (var c = 0; c < (cs ? cs.length : 0); c++) {
          achados.push({ id: cs[c].id, nome: String(cs[c].getString('name') || '') })
        }
      } catch (_) {}
    }

    out.clientes_de_teste = achados

    if (limpar && achados.length > 0) {
      var apagados = 0
      for (var a = 0; a < achados.length; a++) {
        try {
          // apaga as conversas do cliente antes (se houver)
          try {
            var convs = $app.findRecordsByFilter(
              'conversations',
              "customer_id = '" + achados[a].id + "'",
              '-created',
              200,
              0,
            )
            for (var v = 0; v < (convs ? convs.length : 0); v++) {
              try {
                $app.delete(convs[v])
              } catch (_) {}
            }
          } catch (_) {}
          var reg = $app.findRecordById('customers', achados[a].id)
          $app.delete(reg)
          apagados++
        } catch (_) {}
      }
      step(
        'limpar testes',
        apagados === achados.length ? 'ok' : 'warn',
        apagados + ' de ' + achados.length + ' cliente(s) de teste removido(s)',
      )
    } else if (limpar) {
      step('limpar testes', 'ok', 'nenhum cliente de teste encontrado')
    }

    out.ok = true
    out.aplicado = aplicar
    out.limpou = limpar
    if (!aplicar && !limpar) {
      step('modo', 'ok', 'Somente diagnóstico. Use aplicar=SIM e/ou limpar=SIM.')
    }
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 400), passos: out.passos })
  }
})
