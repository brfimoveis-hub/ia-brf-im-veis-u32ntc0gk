// AG-7 — FINANCIAMENTO (módulo distribuído da Bia)
// Regras de pagamento/financiamento extraídas do fluxo de extração de dados
// do lead (v0.0.2003): classificação de finalidade, perfil, forma de
// pagamento e tipologia. Consumido pelo orquestrador (ai_auto_reply.js).
var classifyFinanciamento = function (lower) {
  // Pagamento (à vista, financiamento, carta de crédito, FGTS)
  if (
    /\b(a\s+vista|[aà]\s*vista|recursos\s+pr[oó]prios|dinheiro)\b/i.test(lower) ||
    lower.includes('pagar a vista') ||
    lower.includes('pagar à vista') ||
    lower.includes('vou pagar a vista') ||
    lower.includes('vou pagar à vista')
  ) {
    return 'À vista (recursos próprios)'
  }
  if (
    /\b(financiad[ao]|financiamento|financiar|carta\s+de\s+cr[eé]dito|fgts|banco|caixa|itau|bradesco|santander)\b/i.test(
      lower,
    )
  ) {
    var pag = 'Financiamento bancário'
    if (lower.includes('fgts')) pag += ' (com uso de FGTS)'
    return pag
  }
  return ''
}

var classifyFinalidade = function (lower) {
  if (
    lower.includes('investir') ||
    lower.includes('investimento') ||
    lower.includes('para investimento') ||
    lower.includes('pra investimento') ||
    lower.includes('rentabilidade') ||
    lower.includes('revenda') ||
    lower.includes('locacao por temporada') ||
    lower.includes('locação por temporada') ||
    lower.includes('airbnb')
  ) {
    return { purpose: 'Compra para Investimento', profile: 'Investidor' }
  }
  if (
    lower.includes('morar') ||
    lower.includes('moradia') ||
    lower.includes('minha família') ||
    lower.includes('minha familia') ||
    lower.includes('para morar') ||
    lower.includes('pra morar')
  ) {
    return { purpose: 'Compra para Moradia', profile: 'Morador' }
  }
  if (lower.includes('compra') || lower.includes('comprar') || lower.includes('adquirir')) {
    return { purpose: 'Compra', profile: '' }
  }
  if (lower.includes('venda') || lower.includes('vender') || lower.includes('anunciar')) {
    return { purpose: 'Venda de imóvel próprio', profile: '' }
  }
  if (lower.includes('permuta') || lower.includes('troca')) {
    return { purpose: 'Permuta / Troca', profile: '' }
  }
  if (lower.includes('aluguel') || lower.includes('locação') || lower.includes('locacao')) {
    return { purpose: 'Locação / Aluguel', profile: '' }
  }
  return { purpose: '', profile: '' }
}

var classifyTipologia = function (text, lower) {
  var typologyParts = []
  if (lower.includes('casa')) typologyParts.push('Casa')
  if (lower.includes('apartamento') || lower.includes('apto')) typologyParts.push('Apartamento')
  if (lower.includes('sobrado')) typologyParts.push('Sobrado')
  if (lower.includes('cobertura')) typologyParts.push('Cobertura')
  if (lower.includes('studio') || lower.includes('kitnet')) typologyParts.push('Studio')

  var suiteMatch =
    text.match(/(\d+)\s*su[ií]tes?/i) ||
    (/tr[eê]s\s+su[ií]tes?/i.test(lower) ? [null, '3'] : null) ||
    (/duas\s+su[ií]tes?/i.test(lower) ? [null, '2'] : null)
  if (suiteMatch) {
    typologyParts.push(suiteMatch[1] + ' suíte(s)')
  }

  var dormMatch =
    text.match(/(\d+)\s*(?:dormit[oó]rios?|quartos?|dorms?)/i) ||
    (/tr[eê]s\s+(?:dorm|quarto)/i.test(lower) ? [null, '3'] : null) ||
    (/dois\s+(?:dorm|quarto)/i.test(lower) ? [null, '2'] : null)
  if (dormMatch && !suiteMatch) {
    typologyParts.push(dormMatch[1] + ' dormitório(s)')
  }
  return typologyParts.join(', ')
}

module.exports = {
  ag: 'AG-7',
  classifyFinanciamento: classifyFinanciamento,
  classifyFinalidade: classifyFinalidade,
  classifyTipologia: classifyTipologia,
}
