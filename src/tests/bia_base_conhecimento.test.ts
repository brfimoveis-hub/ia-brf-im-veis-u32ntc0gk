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
 * Validação da instalação da BASE DE CONHECIMENTO DA BIA (dono, 12/2026).
 *
 * Reexecuta em Node a MESMA lógica do AG-BASE
 * (pocketbase/hooks/bia/mod_base_institucional.js): tokenizador, pontuação,
 * janela de trecho, extração de frases proibidas e filtro — sobre o texto
 * VERBATIM da migration 1766400007 (fonte da verdade gravada no banco).
 *
 * Pares de consulta exigidos pelo dono:
 *   - "Qual o ITBI em Florianópolis?"          → seção 2 (Florianópolis) / 5
 *   - "Estrangeiro pode comprar imóvel rural?" → seção 3 (Q33)
 *   - "Quanto custa fechar o negócio?"         → Q35 (trecho de custos)
 * E as 6 frases proibidas da Seção 4 devem estar ativas no filtro pré-envio.
 */

const CAMINHO_MIGRATION = join(
  __dirname,
  '..',
  '..',
  'pocketbase',
  'migrations',
  '1766400007_bia_base_conhecimento_texto_integral.js',
)

// ---- cópia fiel da lógica do AG-BASE (JSVM) para Node ---------------------
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c')
    .replace(/á|à|ã|â/g, 'a')
    .replace(/é|ê/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó|ô|õ/g, 'o')
    .replace(/ú/g, 'u')

const STOPWORDS =
  ' para com que qual quando onde como sobre este esta isso aquela aquele voce você mais menos muito pouco pode posso poderia ter tenho sao são bem tempo fazer dar disse aqui ali nao não sim tem uma uma ele ela eles elas meu minha seu nossa nosso tudo nada algo por das dos uma esse essa quem qual quais favor obrigado oi ola olá boa tarde noite dia então entao porque pfv porfavor'

function tokensPergunta(pergunta) {
  const raw = norm(pergunta)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
  const stop = {}
  const sw = STOPWORDS.split(/\s+/)
  for (const w of sw) if (w) stop[w] = true
  const tok = []
  const seen = {}
  for (const w of raw) {
    if (w.length < 3 || stop[w] || seen[w]) continue
    seen[w] = true
    tok.push(w)
  }
  return tok
}

function pontuar(texto, tokens) {
  const t = norm(texto)
  let score = 0
  for (const tok of tokens) {
    const ocorrencias = t.split(tok).length - 1
    if (ocorrencias > 0) score += 1 + Math.min(ocorrencias - 1, 3)
  }
  return score
}

function janelaTrecho(texto, tokens, maxChars) {
  const t = String(texto || '')
  const n = norm(t)
  let pos = -1
  for (const tok of tokens) {
    if (pos !== -1) break
    pos = n.indexOf(tok)
  }
  if (pos === -1) pos = 0
  const ini = Math.max(0, pos - 250)
  const fim = Math.min(t.length, ini + (maxChars || 900))
  let trecho = t.substring(ini, fim)
  if (ini > 0) trecho = '...' + trecho
  if (fim < t.length) trecho = trecho + '...'
  return trecho.replace(/\s{2,}/g, ' ').trim()
}

function contextoInstitucional(base, pergunta) {
  const t = String(pergunta || '').trim()
  if (t.length < 3) return ''
  const tokens = tokensPergunta(t)
  if (!tokens.length) return ''
  if (!base.length) return ''
  let melhor = null
  let melhorScore = 0
  for (const doc of base) {
    const s = pontuar(doc.text, tokens)
    if (s > melhorScore) {
      melhorScore = s
      melhor = doc
    }
  }
  if (!melhor || melhorScore < 2) return ''
  return janelaTrecho(melhor.text, tokens, 1000)
}

function frasesProibidasDaBase(texto) {
  const out = []
  const pos = norm(texto).indexOf('frases proibidas')
  if (pos === -1) return out
  const linhas = texto.substring(pos, Math.min(texto.length, pos + 3000)).split('\n')
  let capturando = false
  for (const ln of linhas) {
    const l = ln.trim()
    const nl = norm(l)
    if (nl.indexOf('frases proibidas') !== -1) {
      capturando = true
      continue
    }
    if (!capturando) continue
    if (!l) continue
    if (nl.indexOf('secao') === 0 || nl.indexOf('seção') === 0) break
    if (/^\d+\.\s/.test(nl)) break
    if (l.length >= 4 && l.length <= 200) out.push(l)
  }
  return out
}

function filtrar(texto, frases) {
  let t = String(texto || '')
  for (const f of frases) {
    while (true) {
      const pos = norm(t).indexOf(norm(f))
      if (pos === -1) break
      t = (t.substring(0, pos) + t.substring(pos + f.length)).trim()
    }
  }
  return t.replace(/\s{2,}/g, ' ').replace(/,\s*([.!?]|$)/g, '$1').trim()
}

function extrairTextoDaMigration(src) {
  const marcador = "var BASE_TEXT = ["
  const start = src.indexOf(marcador)
  if (start === -1) throw new Error('migration não tem var BASE_TEXT = [')
  const arrStart = start + marcador.length
  const arrEnd = src.indexOf("].join('\\n')", arrStart)
  if (arrEnd === -1) throw new Error('BASE_TEXT não fechou com ].join')
  const corpo = src.substring(arrStart, arrEnd)
  return eval('[' + corpo + ']').join('\n')
}

// ---- fixtures --------------------------------------------------------------
const migrationSrc = readFileSync(CAMINHO_MIGRATION, 'utf8')
const BASE_TEXT = extrairTextoDaMigration(migrationSrc)
const BASE = [{ id: '9bw43z5ymhytm9c', name: 'Base de Atendimento BRF — Texto Integral', text: BASE_TEXT }]

describe('Base de Conhecimento Bia — texto integral instalado (migration 1766400007)', () => {
  it('texto contém as 5 seções', () => {
    expect(BASE_TEXT).toContain('1. Qualificação obrigatória')
    expect(BASE_TEXT).toContain('2. Regras por município')
    expect(BASE_TEXT).toContain('3. Perguntas e respostas padronizadas')
    expect(BASE_TEXT).toContain('4. Frases proibidas')
    expect(BASE_TEXT).toContain('5. Resumo completo para enviar à Bia')
  })

  it('texto é integral: dados jurídicos-chave presentes verbatim', () => {
    expect(BASE_TEXT).toContain('R$ 259.540,29')
    expect(BASE_TEXT).toContain('LC municipal 007/1997')
    expect(BASE_TEXT).toContain('LC municipal 298/2020')
    expect(BASE_TEXT).toContain('Programa Imóvel Legal (LC municipal 1.826/2026)')
    expect(BASE_TEXT).toContain('Lei 5.709/71')
    expect(BASE_TEXT).toContain('Lei 6.766/79')
    expect(BASE_TEXT).toContain('STJ, Tema 1.113')
    expect(BASE_TEXT).toContain('Decreto-Lei 9.760/46')
    // 35 Q&A numeradas
    for (const n of [1, 10, 18, 27, 33, 35]) {
      expect(BASE_TEXT).toContain('(' + n + ')')
    }
    // começa e termina como o dono mandou
    expect(BASE_TEXT.startsWith('Base de conhecimento — Bia / BRF Imóveis')).toBe(true)
    expect(BASE_TEXT.trim().endsWith('começando pelo município.')).toBe(true)
  })
})

describe('AG-BASE — pares de consulta (lógica idêntica ao módulo JSVM)', () => {
  it('par 1: ITBI Florianópolis → trecho com alíquota correta (2% + 0,5% SFH, teto)', () => {
    const trecho = contextoInstitucional(BASE, 'Qual o ITBI de um apartamento em Florianópolis?')
    expect(trecho).not.toBe('')
    expect(trecho).toContain('Florianópolis')
    expect(trecho).toContain('2%')
    expect(trecho).toContain('0,5%')
    expect(trecho).toContain('R$ 259.540,29')
  })

  it('par 2: estrangeiro em imóvel rural → trecho com a restrição (Lei 5.709/71)', () => {
    const trecho = contextoInstitucional(BASE, 'Estrangeiro pode comprar imóvel rural?')
    expect(trecho).not.toBe('')
    expect(norm(trecho)).toContain('estrangeiro')
    expect(trecho).toContain('5.709/71')
  })

  it('par 3: "quanto custa fechar" → trecho da Q35 com custos por município', () => {
    const trecho = contextoInstitucional(BASE, 'Quanto custa fechar a compra do imóvel?')
    expect(trecho).not.toBe('')
    expect(trecho).toContain('ITBI de 2%')
    expect(trecho).toContain('Florianópolis')
   })
})

describe('Filtro de frases proibidas — 6 frases da Seção 4 ativas no pré-envio', () => {
  const frases = frasesProibidasDaBase(BASE_TEXT)

  it('extrai exatamente as 6 frases da Seção 4', () => {
    expect(frases.length).toBe(6)
    expect(norm(frases[0])).toContain('valorizacao garantida')
    expect(norm(frases[1])).toContain('esta tudo regular')
    expect(norm(frases[2])).toContain('fica pronto em')
    expect(norm(frases[3])).toContain('aceita qualquer comprador estrangeiro')
    expect(norm(frases[4])).toContain('pe na areia')
    expect(norm(frases[5])).toContain('faz parte da grande florianopolis')
  })

  it('bloqueia "valorização garantida" numa resposta da Bia', () => {
    const resposta =
      'Esse lançamento tem valorização garantida e fica pronto em março. Posso te enviar fotos?'
    const limpo = filtrar(resposta, frases)
    expect(norm(limpo)).not.toContain('valorizacao garantida')
    expect(norm(limpo)).not.toContain('fica pronto em')
    expect(limpo).toContain('Posso te enviar fotos?')
  })

  it('não altera resposta que não contém frase proibida', () => {
    const resposta = 'O ITBI de Florianópolis é de 2%. Quer que eu simule?'
    expect(filtrar(resposta, frases)).toBe(resposta)
  })
})
