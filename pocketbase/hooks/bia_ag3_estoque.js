// ============================================================================
// AG-3 — CONSULTOR DE ESTOQUE (v0.0.2022)
// ============================================================================
// ATENÇÃO (JSVM PocketBase): registros NÃO têm .getId() — o id é a
// propriedade DIRETA record.id. Todas as leituras abaixo usam .id.
// ATENÇÃO 2 (prova v0.0.1987/v0.0.2019): a JSVM desta instância NÃO aceita
// require de módulo local em NENHUMA posição (GoError: Invalid module) —
// a lógica vive 100% INLINE no callback do motor ai_auto_reply.js
// (__ag3BuscarImoveis). Este arquivo fica no repo SÓ COMO DOCUMENTAÇÃO do
// contrato e dos filtros; nunca é requerido.
//
// BUSCA DETERMINÍSTICA no portfólio (properties) por critérios extraídos da
// mensagem do cliente (empreendimento/bairro/nome). Nada de LLM aqui: a
// consulta é SQL/filtro direto, o dado que volta é cópia do registro.
//
// CONTRATO (como implementado inline no motor):
//   __ag3BuscarImoveis({
//     mensagem: '<msg do cliente>',
//     imovelFocoId: '<property_id em foco ou "">',
//   })
//   -> { achou: bool, termo: '...', imoveis: [ {codigo, titulo, bairro, cidade,
//        preco_txt, preco, dorms, suites, vagas, area, tipo, url, id} ],
//        injecao: '<texto p/ o prompt da Bia — diretriz 2-C.1: cotar ANTES do link>' }
// ============================================================================

function _ag3Normaliza(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

var _AG3_STOP = [
  'quero',
  'procuro',
  'gostaria',
  'tem',
  'temos',
  'qual',
  'quais',
  'quanto',
  'quanta',
  'custa',
  'valor',
  'preco',
  'apartamento',
  'apartamentos',
  'casa',
  'cobertura',
  'imovel',
  'imoveis',
  'lançamento',
  'lancamento',
  'empreendimento',
  'bairro',
  'cidade',
  'florianopolis',
  'sao',
  'jose',
  'palhoca',
  'biguacu',
  'praia',
  'perto',
  'voce',
  'voces',
  'ola',
  'bom',
  'dia',
  'tarde',
  'noite',
  'obrigado',
  'por',
  'favor',
  'me',
  'de',
  'do',
  'da',
  'dos',
  'das',
  'em',
  'no',
  'na',
  'com',
  'um',
  'uma',
  'the',
  'aqui',
  'mais',
  'sobre',
  'interesse',
  'condicoes',
  'entrada',
  'parcelas',
  'financiamento',
]

function _ag3TokensDaMensagem(msg) {
  var t = _ag3Normaliza(msg)
  if (!t) return []
  var palavras = t.split(' ')
  var tokens = []
  for (var i = 0; i < palavras.length; i++) {
    var w = palavras[i]
    if (w.length < 4) continue
    if (_AG3_STOP.indexOf(w) !== -1) continue
    // filtra números soltos (tamanhos, quantidades) e códigos inválidos
    if (/^\d+$/.test(w)) continue
    tokens.push(w)
  }
  return tokens
}

// Busca por UM token (empreendimento/bairro/nome) no portfólio ativo
function _ag3BuscarPorTermo(app, termo) {
  var achados = []
  try {
    // 1) título — nome do empreendimento ("sky", "opus", "agronomica")
    //    (record.id é propriedade direta — JSVM não tem .getId())
    achados = app.findRecordsByFilter(
      'properties',
      'is_active = true && title ~ {:t}',
      '-price',
      6,
      0,
      { t: termo },
    )
    if (achados.length === 0) {
      // 2) bairro
      achados = app.findRecordsByFilter(
        'properties',
        'is_active = true && neighborhood ~ {:t}',
        '-price',
        6,
        0,
        { t: termo },
      )
    }
    if (achados.length === 0) {
      // 3) código (ex: "lm347")
      achados = app.findRecordsByFilter(
        'properties',
        'is_active = true && code ~ {:t}',
        '-price',
        6,
        0,
        { t: termo },
      )
    }
  } catch (_) {
    return []
  }
  return achados
}

function _ag3RecordToImovel(p) {
  var preco = p.getFloat('price')
  return {
    id: p.id,
    codigo: p.getString('code') || '',
    titulo: p.getString('title') || '',
    bairro: p.getString('neighborhood') || '',
    cidade: p.getString('city') || '',
    preco: preco,
    preco_txt: p.getString('price_formatted') || (preco > 0 ? 'R$ ' + preco.toFixed(2) : ''),
    dorms: p.getInt('bedrooms'),
    suites: p.getInt('suites'),
    vagas: p.getInt('parking_spaces'),
    area: p.getFloat('area_privativa'),
    tipo: p.getString('property_type') || '',
    transacao: p.getString('transaction_type') || '',
    url: p.getString('url') || '',
  }
}

// Monta o bloco a INJETAR no prompt da Bia — diretriz 2-C.1: cotar ANTES do link
function _ag3MontarInjecao(imoveis, termo) {
  if (!imoveis || imoveis.length === 0) return ''
  var linhas = [
    '=== IMOVEL(IS) ENCONTRADO(S) NO PORTFÓLIO (busca por "' + termo + '") — AG-3 ===',
    'DADOS REAIS DO BANCO. Use EXATAMENTE esses valores ao cotar — nunca invente.',
    'DIRETRIZ 2-C.1: cotar (nome, código, preço, bairro/característica) ANTES de mandar o link; link só depois da cotação.',
    '',
  ]
  for (var i = 0; i < imoveis.length; i++) {
    var im = imoveis[i]
    var l =
      i +
      1 +
      ') ' +
      im.titulo +
      '\n' +
      '   Código: ' +
      im.codigo +
      ' | ' +
      im.tipo +
      (im.transacao ? ' (' + im.transacao + ')' : '') +
      '\n' +
      '   Local: ' +
      (im.bairro || '') +
      (im.cidade ? ' — ' + im.cidade : '') +
      '\n' +
      '   Valor: ' +
      (im.preco_txt || 'sob consulta') +
      '\n' +
      '   Configuração: ' +
      (im.dorms > 0 ? im.dorms + ' dorm(s)' : '') +
      (im.suites > 0 ? ', ' + im.suites + ' suíte(s)' : '') +
      (im.vagas > 0 ? ', ' + im.vagas + ' vaga(s)' : '') +
      (im.area > 0 ? ', ' + im.area + ' m² privativos' : '') +
      '\n' +
      (im.url ? '   Link: ' + im.url + '\n' : '')
    linhas.push(l)
  }
  linhas.push(
    '=== FIM AG-3 — cite o(s) imóvel(is) acima com esses dados exatos; se faltar informação, diga que vai confirmar com o corretor (nunca invente). ===',
  )
  return linhas.join('\n')
}

// Ponto de entrada — chamado pelo motor ANTES de montar o prompt da Bia
function buscarImoveis(app, p) {
  var out = { achou: false, termo: '', imoveis: [], injecao: '' }
  try {
    var mensagem = String(p.mensagem || '')
    if (mensagem.length < 4) return out

    var tokens = _ag3TokensDaMensagem(mensagem)
    if (tokens.length === 0) return out

    // 1) se o cliente já está com um imóvel em foco, prioriza ele
    if (p.imovelFocoId) {
      try {
        var foco = app.findRecordById('properties', p.imovelFocoId)
        if (foco && foco.getBool('is_active')) {
          var im = _ag3RecordToImovel(foco)
          out.imoveis = [im]
          out.termo = im.codigo || im.titulo
          out.achou = true
          out.injecao = _ag3MontarInjecao(out.imoveis, out.termo)
          return out
        }
      } catch (_) {}
    }

    // 2) varre a mensagem por token de empreendimento/bairro/código
    for (var i = 0; i < tokens.length && out.imoveis.length < 3; i++) {
      var termo = tokens[i]
      var recs = _ag3BuscarPorTermo(app, termo)
      for (var j = 0; j < recs.length && out.imoveis.length < 3; j++) {
        var pid = recs[j].id
        var jaTem = false
        for (var k = 0; k < out.imoveis.length; k++) {
          if (out.imoveis[k].id === pid) {
            jaTem = true
            break
          }
        }
        if (!jaTem) {
          out.imoveis.push(_ag3RecordToImovel(recs[j]))
          if (!out.termo) out.termo = termo
        }
      }
    }

    if (out.imoveis.length > 0) {
      out.achou = true
      out.injecao = _ag3MontarInjecao(out.imoveis, out.termo)
    }
    return out
  } catch (fatal) {
    return {
      achou: false,
      termo: '',
      imoveis: [],
      injecao: '',
      erro: String(fatal).substring(0, 160),
    }
  }
}

// NÃO exportar: esta JSVM não aceita require de módulo local — a versão
// viva desta lógica está INLINE no callback de pocketbase/hooks/ai_auto_reply.js
// (função __ag3BuscarImoveis). Este arquivo é só referência/documentação.
// module.exports = { buscarImoveis: buscarImoveis }
