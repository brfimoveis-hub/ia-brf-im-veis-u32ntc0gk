// AG-2 — IMÓVEL EM FOCO (módulo distribuído da Bia)
// Requisito estrutural do dono: arquivos pequenos por serviço, um módulo por
// agente — nunca mais hook monolítico pesado. Este módulo concentra TUDO que
// resolve o imóvel em foco a partir da mensagem do cliente:
//   - extrairUrlImovel  (URL/portal citada → código + slug)
//   - extractExplicitPropertyCode (código citado "#LM348", "imóvel 343")
//   - nomeExatoMatch    (fallback de código vizinho ±2 — caso SKY)
//   - resolverMensagemParaImovel / resolverContinuidade / orquestrador de foco
// Transporte entre hooks na JSVM: require de módulo local (globalThis NÃO
// compartilha funções entre arquivos).
//
// Lógica preservada 1:1 da v0.0.2003 (produção estável). Nada de régua,
// anúncios nem Uazapi aqui.

// Normalização sem acento e minúscula (molde preservado do arquivo original)
var __normSemAcento = function (s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c')
    .replace(/á|à|ã|â/g, 'a')
    .replace(/é|ê/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó|ô|õ/g, 'o')
    .replace(/ú/g, 'u')
}

// Extrai { num, slug } de uma URL de imóvel citada pelo cliente
// (brfimoveis.com.br/imovel/NNN/slug, portais com /NNN/ no caminho etc.)
var extrairUrlImovel = function (texto) {
  var t = String(texto || '')
  var res = { num: '', slug: '' }
  var urls = t.match(/https?:\/\/[^\s)\>"'`]+/gi) || []
  for (var i = 0; i < urls.length; i++) {
    var u = urls[i]
    // Padrão /imovel/NNN/slug (site BRF) ou /NNN/slug (portais / ConectaImob)
    var m = u.match(/\/(?:imovel\/)?(\d{2,6})(?:\/([a-z0-9\-]+))?/i)
    if (m) {
      res.num = m[1]
      res.slug = m[2] || ''
      return res
    }
  }
  // Sem URL completa: slug textual de empreendimento ("sky-agronomica")
  var slugM = t.match(/\b([a-z0-9]+(?:-[a-z0-9]+){1,5})\b/i)
  if (slugM && slugM[1].indexOf('-') !== -1) res.slug = slugM[1].toLowerCase()
  return res
}

// Extrai { fullCode, numOnly } de um código citado no texto
// (ex.: "#LM348", "LM348", "imóvel 343"). Nulo quando nada citado.
var extractExplicitPropertyCode = function (texto) {
  var t = String(texto || '').trim()
  if (!t) return null
  // "#LM348" ou "LM348" — exigir prefixo de 2 letras + número
  var m = t.match(/\b([A-Z]{2})(\d{2,4})\b/i)
  if (m) {
    var full = (m[1] + m[2]).toUpperCase()
    return { fullCode: full, numOnly: m[2] }
  }
  // "imóvel 343" / "código 343" / "unidade 343"
  var m2 = t.match(/\b(?:im[oó]vel|c[oó]digo|unidade|apto|apartamento)\s*#?\s*(\d{2,4})\b/i)
  if (m2) {
    return { fullCode: m2[1], numOnly: m2[1] }
  }
  return null
}

// nomeExatoMatch — molde preservado das linhas ~1992-2004 do arquivo original
// (código sobreviveu repetido no lixo de merge). Confirma que o NOME do imóvel
// vizinho casa EXATAMENTE com o slug da URL citada (todos os tokens presentes).
var nomeExatoMatch = function (recProps, slugTexto) {
  try {
    if (!recProps || !slugTexto) return false
    var slugTok = __normSemAcento(String(slugTexto))
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
    if (!slugTok.length) return false
    var alvo = __normSemAcento(
      String(recProps.getString('title') || '') +
        ' ' +
        String(recProps.getString('city') || '') +
        ' ' +
        String(recProps.getString('neighborhood') || ''),
    ).replace(/[^a-z0-9 ]+/g, ' ')
    for (var st = 0; st < slugTok.length; st++) {
      if (alvo.indexOf(slugTok[st]) === -1) return false
    }
    return true
  } catch (_) {
    return false
  }
}

// buscarImovelPorCodigo — resolve código LM/AP/SO/TR/CS do estoque
var buscarImovelPorCodigo = function (codigo) {
  try {
    var c = String(codigo || '').trim()
    if (!c) return null
    var recs = $app.findRecordsByFilter('properties', "code = '" + c + "'", '-created', 1, 0)
    if (recs && recs.length > 0) return recs[0]
    return null
  } catch (_) {
    return null
  }
}

// resolverMensagemParaImovel — CÓPIA LIMPA preservada das linhas 4852-4972
// do arquivo original (era a única cópia íntegra sobrevivente do lixo de
// merge). Resolve UMA mensagem do cliente para imóvel do estoque. Retorna
// { rec, origem, label, codigoPedido, notFound } — notFound=true quando
// o cliente CITOU um código/URL e ele não corresponde a nada no estoque.
var resolverMensagemParaImovel = function (texto) {
  var t = String(texto || '').trim()
  if (!t) return null
  var urlInfo = extrairUrlImovel(t)
  var codeInfo = extractExplicitPropertyCode(t)

  // (a) URL citada → número da página + slug
  if (urlInfo.num || urlInfo.slug) {
    var recUrl = null
    if (urlInfo.num) {
      recUrl = buscarImovelPorCodigo(urlInfo.num)
      if (!recUrl) {
        // FALLBACK DOCUMENTADO (caso SKY: site /348/ = estoque LM347):
        // código vizinho ±2, SÓ quando o slug da URL casa com o nome do
        // imóvel vizinho — nunca chuta sem confimar o nome.
        var nUrl = parseInt(urlInfo.num, 10)
        if (!isNaN(nUrl) && urlInfo.slug) {
          var slugNorm = urlInfo.slug.toLowerCase().replace(/-/g, ' ')
          for (var dv = -2; dv <= 2; dv++) {
            if (dv === 0) continue
            var cand = buscarImovelPorCodigo(String(nUrl + dv))
            if (cand && nomeExatoMatch(cand, slugNorm)) {
              recUrl = cand
              break
            }
          }
        }
      }
    }
    if (!recUrl && urlInfo.slug) {
      try {
        var slugDirect = urlInfo.slug.toLowerCase().replace(/-/g, ' ')
        var porNome = $app.findRecordsByFilter(
          'properties',
          "lower(title) ~ '" + slugDirect + "' || lower(city) ~ '" + slugDirect + "'",
          '-created',
          5,
          0,
        )
        if (porNome && porNome.length === 1) recUrl = porNome[0]
      } catch (_) {}
    }
    if (recUrl) {
      return {
        rec: recUrl,
        origem: 'url',
        label:
          String(recUrl.getString('code') || '') + ' — ' + String(recUrl.getString('title') || ''),
        codigoPedido: urlInfo.num || urlInfo.slug,
        notFound: false,
      }
    }
    if (urlInfo.num || urlInfo.slug) {
      return {
        rec: null,
        origem: 'url',
        label: '',
        codigoPedido: urlInfo.num || urlInfo.slug,
        notFound: true,
      }
    }
  }

  // (b) Código citado no texto (ex.: "#LM348", "LM348", "imóvel 343")
  if (codeInfo) {
    var recCode = buscarImovelPorCodigo(codeInfo.fullCode)
    if (!recCode) recCode = buscarImovelPorCodigo(codeInfo.numOnly)
    if (recCode) {
      return {
        rec: recCode,
        origem: 'codigo',
        label:
          String(recCode.getString('code') || '') +
          ' — ' +
          String(recCode.getString('title') || ''),
        codigoPedido: codeInfo.fullCode,
        notFound: false,
      }
    }
    // ÚLTIMO recurso (exclusivo do caminho código): número vizinho ±2
    // (caso SKY: cliente digita #LM348, estoque é LM347). Exige sufixo
    // EXATO de prefixo LM — nunca chuta prefixo diferente (LM348 ≠ AP348).
    var pedacoNum = codeInfo.numOnly
    var prefixoMsg = codeInfo.fullCode.substring(0, codeInfo.fullCode.length - pedacoNum.length)
    if (prefixoMsg) {
      var nPed = parseInt(pedacoNum, 10)
      if (!isNaN(nPed)) {
        for (var dv2 = -2; dv2 <= 2; dv2++) {
          if (dv2 === 0) continue
          var cand2 = buscarImovelPorCodigo(prefixoMsg + String(nPed + dv2))
          if (cand2) {
            return {
              rec: cand2,
              origem: 'codigo',
              label:
                String(cand2.getString('code') || '') +
                ' — ' +
                String(cand2.getString('title') || ''),
              codigoPedido: codeInfo.fullCode,
              notFound: false,
            }
          }
        }
      }
    }
    // Nada resolvível — mas o cliente CITOU um código: honestidade
    return {
      rec: null,
      origem: 'codigo',
      label: '',
      codigoPedido: codeInfo.fullCode,
      notFound: true,
    }
  }
  return null
}

var ag2FocoImovel = {
  extrairUrlImovel: extrairUrlImovel,
  extractExplicitPropertyCode: extractExplicitPropertyCode,
  nomeExatoMatch: nomeExatoMatch,
  buscarImovelPorCodigo: buscarImovelPorCodigo,
  resolverMensagemParaImovel: resolverMensagemParaImovel,
}

module.exports = {
  ag: 'AG-2',
  resolverMensagemParaImovel: resolverMensagemParaImovel,
  nomeExatoMatch: nomeExatoMatch,
  extrairUrlImovel: extrairUrlImovel,
  extractExplicitPropertyCode: extractExplicitPropertyCode,
  buscarImovelPorCodigo: buscarImovelPorCodigo,
  ag2FocoImovel: ag2FocoImovel,
}
