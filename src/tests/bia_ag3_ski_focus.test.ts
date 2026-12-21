// @ts-nocheck
import { describe, it, expect } from 'vitest'
// @ts-expect-error
import * as fs from 'node:fs'
// @ts-expect-error
import * as path from 'node:path'
// @ts-expect-error
import * as url from 'node:url'

const readFileSync = (fs as any).readFileSync || (fs as any).default?.readFileSync
const join = (path as any).join || (path as any).default?.join
const dirname = (path as any).dirname || (path as any).default?.dirname
const fileURLToPath = (url as any).fileURLToPath || (url as any).default?.fileURLToPath

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * v0.0.2029 — "A Bia ainda não acha a tabela do ski" (dono, 21/12).
 *
 * Replica em Node a MESMA lógica do hook ai_auto_reply.js (AG-2/AG-3):
 * __ag3Normaliza, __ag3TokensDaMensagem (alias ski≈sky), __ag3ImovelUnicoPorNome
 * (busca por NOME do empreendimento) e o resolverFoco (continuidade via
 * histórico do cliente em janela de 24h).
 *
 * Casos reais da conversa de 21/12 (cliente 3mrtjfj937xyzrx, conversations):
 *   12:19:28 — "Você não obtém a tabela de preços? Gostaria de um andar inteiro"
 *   16:06:55 — "A tabela do ski"                              → SKY LM347
 *   16:07:32 — "Do lançamento do ski da agronômica precos"    → SKY LM347
 *   22:03:55 — "Ola já tens a tabela"                          → foco via histórico
 * Portfólio real consultado via db_query nesta rodada (5 imóveis ativos).
 */

// ---- cópia fiel da lógica do hook (JSVM) para Node -------------------------
function __ag3Normaliza(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/á|à|ã|â/g, 'a')
    .replace(/é|ê/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó|ô|õ/g, 'o')
    .replace(/ú/g, 'u')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function __ag3TokensDaMensagem(msg) {
  const stop = {}
  const sw =
    'quero procuro gostaria tem temos qual quais quanto quanta custa valor preco precos tabela orcamento apartamento apartamentos casa cobertura imovel imoveis lancamento empreendimento bairro cidade florianopolis sao jose palhoca biguacu praia perto voce voces ola bom dia tarde noite obrigado favor me de do da dos das em no na com um uma the aqui mais sobre interesse condicoes entrada parcelas financiamento quero'
  const swA = sw.split(' ')
  for (let i = 0; i < swA.length; i++) if (swA[i]) stop[swA[i]] = true
  const palavras = __ag3Normaliza(msg).split(' ')
  const tokens = []
  const seen = {}
  for (let j = 0; j < palavras.length; j++) {
    const w = palavras[j]
    if ((w.length < 4 && w !== 'ski' && w !== 'sky') || stop[w] || seen[w]) continue
    if (/^\d+$/.test(w)) continue
    seen[w] = true
    tokens.push(w)
  }
  const aliasAg3 = { ski: 'sky', sky: 'ski' }
  for (let a = 0; a < tokens.length; a++) {
    const al = aliasAg3[tokens[a]]
    if (al && !seen[al]) {
      seen[al] = true
      tokens.push(al)
    }
  }
  return tokens
}

// Portfólio REAL (db_query 21/12, properties is_active=true)
const portfolio = [
  {
    code: 'LM347',
    title: 'SKY - Agronomica: 56 aptos em 33 andares, 3 e 4 suites, vista Baia Norte',
    neighborhood: 'Agronômica',
  },
  {
    code: 'AP346',
    title: 'Apartamento 2 quartos no Centro, sala e cozinha integradas - mobiliado',
    neighborhood: 'Centro',
  },
  {
    code: 'LM311',
    title: 'Residencial Villa dos Açores - Lançamento em Biguaçu/SC (Rio Caveiras) - 2 quartos com suíte',
    neighborhood: 'Rio Caveiras',
  },
  {
    code: 'AP337',
    title: 'REVENDA COLINAS DE São Pedro - ÓTIMO ANDAR/SOL e VISTA 3 DORM/suíte + 2 demi-suíte',
    neighborhood: 'Barreiros',
  },
  {
    code: 'AP320',
    title: 'Raridade em Balneário Cambori Um por Andar, 50m da Praia, 3 suítes!',
    neighborhood: 'Centro',
  },
]

function buscarPorTermo(termo) {
  // espelha __ag3BuscarPorTermo: 1) título 2) bairro 3) código
  let achados = portfolio.filter((p) => p.title.toLowerCase().includes(termo))
  if (!achados.length) achados = portfolio.filter((p) => p.neighborhood.toLowerCase().includes(termo))
  if (!achados.length) achados = portfolio.filter((p) => p.code.toLowerCase().includes(termo))
  return achados
}

function imovelUnicoPorNome(texto) {
  const tokens = __ag3TokensDaMensagem(texto)
  if (!tokens.length) return null
  let achado = null
  for (const t of tokens) {
    const recs = buscarPorTermo(t)
    if (recs.length === 1) {
      achado = recs[0]
      break
    }
    if (recs.length > 1) {
      if (recs.every((r) => r.code === recs[0].code)) {
        achado = recs[0]
        break
      }
    }
  }
  return achado ? achado.code : null
}

// ---- CASOS 1-2: AG-2 resolve por NOME --------------------------------------
describe('v0.0.2029 — AG-2 resolve imóvel por NOME (tolerância ski/sky)', () => {
  it('Caso 16:06:55 — "A tabela do ski" acha o SKY LM347 (único)', () => {
    expect(imovelUnicoPorNome('A tabela do ski')).toBe('LM347')
  })

  it('Caso 16:07:32 — "Do lançamento do ski da agronômica precos" acha o SKY LM347', () => {
    expect(imovelUnicoPorNome('Do lançamento do ski da agronômica precos')).toBe('LM347')
  })

  it('Caso 22:03:55 — "Ola já tens a tabela" NÃO nomeia imóvel (cai na continuidade)', () => {
    expect(imovelUnicoPorNome('Ola já tens a tabela')).toBe(null)
  })

  it('Caso 12:19:28 — mensagem com genéricos ("andar inteiro") NÃO rouba o foco', () => {
    expect(
      imovelUnicoPorNome('Você não obtém a tabela de preços? Gostaria de um andar inteiro'),
    ).toBe(null)
  })

  it('Grafia correta "sky" também acha o SKY', () => {
    expect(imovelUnicoPorNome('tabela do sky agronômica')).toBe('LM347')
  })

  it('Mensagem sem tokens úteis devolve null (nunca explodir)', () => {
    expect(imovelUnicoPorNome('')).toBe(null)
    expect(imovelUnicoPorNome('ok')).toBe(null)
  })
})

// ---- CASO 3: continuidade via histórico -------------------------------------
describe('v0.0.2029 — continuidade: foco sobrevive sem palavra-chave', () => {
  it('22:03:55 — "Ola já tens a tabela" pega o SKY do histórico (24h)', () => {
    // histórico real do cliente, mais recente primeiro (12 msgs, filtro 24h)
    const historico = [
      'Ola já tens a tabela', // 22:03:55 (a própria — descartada)
      'Do lançamento do ski da agronômica precos', // 16:07:32
      'A tabela do ski', // 16:06:55
      'Você não obtém a tabela de preços? Gostaria de um andar inteiro', // 12:19
    ]
    let focoHist = null
    for (const txt of historico.slice(1)) {
      const rec = imovelUnicoPorNome(txt)
      if (rec) {
        focoHist = rec
        break
      }
    }
    expect(focoHist).toBe('LM347')
  })
})

// ---- CASO 4: hook deployado contém a correção -------------------------------
describe('v0.0.2029 — hook fonte contém as correções v0.0.2026/2029', () => {
  const hookPath = join(__dirname, '..', '..', 'pocketbase', 'hooks', 'ai_auto_reply.js')
  const hook = readFileSync(hookPath, 'utf8')

  it('hook contém o ramo de busca por NOME (__ag3ImovelUnicoPorNome)', () => {
    expect(hook.includes('__ag3ImovelUnicoPorNome')).toBe(true)
  })

  it('hook contém a continuidade real em resolverFoco (janela 24h)', () => {
    expect(hook.includes('limite24h')).toBe(true)
  })

  it('hook suprime AG-BASE quando há imóvel em foco (carve-out fiscal)', () => {
    expect(hook.includes('__ehPerguntaFiscal')).toBe(true)
    expect(hook.includes('__ag3PerguntaPreco = (injecaoAg3 || imovel)')).toBe(true)
  })

  it('hook mantém o alias ski≈sky e a whitelist de 3 letras', () => {
    expect(hook.includes("w !== 'ski' && w !== 'sky'")).toBe(true)
    expect(hook.includes('aliasAg3')).toBe(true)
  })
})
