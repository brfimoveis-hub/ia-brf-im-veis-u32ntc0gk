// ======================================================================
// BASE INSTITUCIONAL DA BIA — módulo de consulta (RAG) compartilhado
// Mora no grupo "Geral / Institucional" de ai_knowledge_files e é
// consultável SEM imóvel em foco (o RAG de imóvel em foco já existe e
// continua priorizando o property_id do dossiê — nada muda nele).
//
// Responsabilidade por parte do documento (registro em bia_agentes):
//   AG-1 → Seções 2 (8 blocos de municípios), 5 (ITBI), 6 (frases proibidas), 7 (alertas)
//   AG-4 → Seção 1 (qualificação, cinco perguntas) e Seção 4 (35 Q&A — consulta)
//   AG-7 → Seção 5 (tabela de ITBI) e custos/financiamento
//   AG-2 → Seção 3 (imóvel rural, loteamento não registrado, unid. conservação)
//   AG-5 → saúde/ingestão da base inteira; AG-3 e AG-6 não têm parte.
//
// JSVM: sem Intl; leitura de json por campo texto normal; erros nunca fatais.
// ======================================================================

var __norm = function (s) {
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

// Palavras que não ajudam a achar a seção certa
var __STOPWORDS =
  ' para com que qual quando onde como sobre este esta isso aquela aquele voce você mais menos muito pouco pode posso poderia ter tenho sao são bem tempo fazer dar disse aqui ali nao não sim tem uma uma ele ela eles elas meu minha seu nossa nosso tudo nada algo por das dos uma esse essa quem qual quais favor obrigado oi ola olá boa tarde noite dia então entao porque pfv porfavor'

// Carrega os documentos institucionais ativos (grupo Geral / Institucional)
var carregarBaseInstitucional = function () {
  var out = []
  try {
    var recs = $app.findRecordsByFilter(
      'ai_knowledge_files',
      "enterprise = 'Geral / Institucional' && is_active = true",
      '-updated',
      50,
      0,
    )
    for (var i = 0; i < recs.length; i++) {
      out.push({
        id: recs[i].id,
        name: String(recs[i].getString('name') || ''),
        text: String(recs[i].getString('extracted_text') || ''),
      })
    }
  } catch (e) {
    console.warn('[AG-BASE] falha ao carregar base institucional: ' + String(e))
  }
  return out
}

// Tokens úteis da pergunta (sem stopwords, >2 chars)
var __tokensPergunta = function (pergunta) {
  var raw = __norm(pergunta)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
  var stop = {}
  var sw = __STOPWORDS.split(/\s+/)
  for (var i = 0; i < sw.length; i++) if (sw[i]) stop[sw[i]] = true
  var tok = []
  var seen = {}
  for (var j = 0; j < raw.length; j++) {
    var w = raw[j]
    if (w.length < 3 || stop[w] || seen[w]) continue
    seen[w] = true
    tok.push(w)
  }
  return tok
}

// Pontua um documento pelos tokens da pergunta
var __pontuar = function (texto, tokens) {
  var t = __norm(texto)
  var score = 0
  for (var i = 0; i < tokens.length; i++) {
    var ocorrencias = t.split(tokens[i]).length - 1
    if (ocorrencias > 0) score += 1 + Math.min(ocorrencias - 1, 3)
  }
  return score
}

// Janela de texto ao redor do melhor token (trecho que entra no prompt)
var __janelaTrecho = function (texto, tokens, maxChars) {
  var t = String(texto || '')
  var n = __norm(t)
  var pos = -1
  for (var i = 0; i < tokens.length && pos === -1; i++) pos = n.indexOf(tokens[i])
  if (pos === -1) pos = 0
  var ini = Math.max(0, pos - 250)
  var fim = Math.min(t.length, ini + (maxChars || 900))
  var trecho = t.substring(ini, fim)
  if (ini > 0) trecho = '...' + trecho
  if (fim < t.length) trecho = trecho + '...'
  return trecho.replace(/\s{2,}/g, ' ').trim()
}

// Bloco de contexto institucional para o prompt da Bia — consultável sem
// imóvel em foco. Devolve '' quando a pergunta não casa com nada (evita
// poluir o prompt e evita a Bia citar regra sem base).
var contextoInstitucional = function (pergunta) {
  var t = String(pergunta || '').trim()
  if (t.length < 3) return ''
  var tokens = __tokensPergunta(t)
  if (!tokens.length) return ''
  var base = carregarBaseInstitucional()
  if (!base.length) return ''

  var melhor = null
  var melhorScore = 0
  for (var i = 0; i < base.length; i++) {
    var s = __pontuar(base[i].text, tokens)
    if (s > melhorScore) {
      melhorScore = s
      melhor = base[i]
    }
  }
  if (!melhor || melhorScore < 2) return ''

  var bloco =
    'BASE INSTITUCIONAL BIA (documento "' +
    melhor.name +
    '") — trecho consultado. REGRA ANTI-INVENÇÃO: use SÓ o que está no trecho; ' +
    'se a regra/alíquota/base legal da pergunta NÃO estiver no trecho, NÃO invente — diga que vai confirmar com o corretor:\n' +
    __janelaTrecho(melhor.text, tokens, 1000)
  console.log(
    '[AG-BASE] material institucional consultado: doc=' + melhor.name + ' score=' + melhorScore,
  )
  return bloco
}

// Lê as frases proibidas (Seção 6) do documento da base — só linhas reais
// presentes no texto gravado; sem conteúdo, devolve lista vazia (no-op).
var frasesProibidasDaBase = function () {
  var out = []
  var base = carregarBaseInstitucional()
  for (var b = 0; b < base.length; b++) {
    var txt = base[b].text
    var pos = __norm(txt).indexOf('frases proibidas')
    if (pos === -1) continue
    var linhas = txt.substring(pos, Math.min(txt.length, pos + 3000)).split('\n')
    var capturando = false
    for (var i = 0; i < linhas.length; i++) {
      var ln = linhas[i].trim()
      var nl = __norm(ln)
      if (nl.indexOf('frases proibidas') !== -1) {
        capturando = true
        continue
      }
      if (!capturando) continue
      if (!ln) continue
      // nova seção → fim da lista (cabeçalho "N. Título" ou "Seção ...")
      if (nl.indexOf('secao') === 0 || nl.indexOf('seção') === 0) break
      if (/^\d+\.\s/.test(nl)) break
      if (ln.length >= 4 && ln.length <= 200) out.push(ln)
    }
    break
  }
  return out
}

// Remove frases proibidas da resposta final (defesa da Seção 4)
var filtrarFrasesProibidas = function (texto) {
  var t = String(texto || '')
  var frases = frasesProibidasDaBase()
  if (!frases.length || !t) return t
  for (var i = 0; i < frases.length; i++) {
    var f = frases[i]
    while (true) {
      var pos = __norm(t).indexOf(__norm(f))
      if (pos === -1) break
      t = (t.substring(0, pos) + t.substring(pos + f.length)).trim()
    }
  }
  return t
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*([.!?]|$)/g, '$1')
    .trim()
}

module.exports = {
  ag: 'AG-BASE',
  carregarBaseInstitucional: carregarBaseInstitucional,
  contextoInstitucional: contextoInstitucional,
  frasesProibidasDaBase: frasesProibidasDaBase,
  filtrarFrasesProibidas: filtrarFrasesProibidas,
}
