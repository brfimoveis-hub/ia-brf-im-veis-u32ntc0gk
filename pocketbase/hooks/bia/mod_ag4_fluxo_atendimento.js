// AG-4 — FLUXO DE ATENDIMENTO (módulo distribuído da Bia)
// Concentra o fluxo conversacional preservado da v0.0.2003: resolução do
// orquestrador de foco (mensagem atual → continuidade do histórico),
// transbordo por código inexistente, anti-dup, injeção de foco no prompt.
// Requer contexto do handler via objeto cfg (o orquestrador injeta).
var __ag2 = require('./mod_ag2_foco_imovel.js')

// Resolve o foco (mensagem atual → continuidade) e devolve o estado
// { focoMsg, focoHist } para o orquestrador decidir.
var resolverFoco = function (cfg) {
  var focoMsg = cfg.incomingCustMsgText
    ? __ag2.resolverMensagemParaImovel(cfg.incomingCustMsgText)
    : null
  var focoHist = null
  if (focoMsg && !focoMsg.rec && !focoMsg.notFound) {
    // CONTINUIDADE: mensagem atual sem citação → herda o foco do histórico
    // do PRÓPRIO CLIENTE (nunca da fala da Bia)
    try {
      var msgCust = $app.findRecordsByFilter(
        'conversations',
        "customer_id = '" + cfg.customerId + "' && sender = 'customer'",
        '-created',
        12,
        0,
      )
      for (var ci = 0; ci < (msgCust ? msgCust.length : 0); ci++) {
        var txtC = String(msgCust[ci].getString('content') || '')
        // Pula a mensagem atual (já avaliada em resolverMensagemParaImovel)
        if (txtC.trim() === String(cfg.incomingCustMsgText || '').trim()) continue
        var resC = __ag2.resolverMensagemParaImovel(txtC)
        if (resC && !resC.notFound && resC.rec) {
          focoHist = {
            rec: resC.rec,
            origem: 'continuidade',
            label:
              String(resC.rec.getString('code') || '') +
              ' — ' +
              String(resC.rec.getString('title') || ''),
            codigoPedido: resC.codigoPedido,
            notFound: false,
          }
          break
        }
      }
    } catch (_) {}
  }
  return { focoMsg: focoMsg, focoHist: focoHist }
}

// Anti-duplicação por customer_id: se a Bia respondeu há menos de 20s,
// esta execução PULA (2 mensagens juntas = 1 resposta).
var respostaParalelaPendente = function (cfg) {
  try {
    var lastAiDupCheck = $app.findRecordsByFilter(
      'conversations',
      "customer_id = '" + cfg.customerId + "' && sender = 'ai'",
      '-created',
      1,
      0,
    )
    if (lastAiDupCheck.length > 0) {
      var lastAiDupCreated = new Date(lastAiDupCheck[0].getString('created'))
      var aiAgeSec = (Date.now() - lastAiDupCreated.getTime()) / 1000
      if (aiAgeSec >= 0 && aiAgeSec < 20) {
        console.log(
          '[AI_REPLY] [ANTI_DUP] Resposta da Bia criada há ' +
            aiAgeSec.toFixed(1) +
            's para customer=' +
            cfg.customerId +
            ' — pulando resposta paralela (2 mensagens juntas = 1 resposta).',
        )
        return true
      }
    }
  } catch (_) {}
  return false
}

module.exports = {
  ag: 'AG-4',
  resolverFoco: resolverFoco,
  respostaParalelaPendente: respostaParalelaPendente,
}
