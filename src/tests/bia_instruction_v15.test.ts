// @ts-nocheck
import { describe, it, expect } from 'vitest'
// @ts-expect-error
import * as fs from 'node:fs'
// @ts-expect-error
import * as path from 'node:path'
// @ts-expect-error
import * as crypto from 'node:crypto'
// @ts-expect-error
import * as url from 'node:url'

const readFileSync = (fs as any).readFileSync || (fs as any).default?.readFileSync
const join = (path as any).join || (path as any).default?.join
const dirname = (path as any).dirname || (path as any).default?.dirname
const createHash = (crypto as any).createHash || (crypto as any).default?.createHash
const fileURLToPath = (url as any).fileURLToPath || (url as any).default?.fileURLToPath

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * Validação da instrução canônica da Bia v15 (dono Mauro, 08/12/2026).
 *
 * PASSO 1 da implantação: o texto gravado em app_controls.bia_instruction_canonica
 * deve ser o LITERAL do arquivo INSTRUCAO-CANONICA-BIA-7018a.md — 52.038 chars
 * unicode e sha256 e8a9279b0d8f8fe6f8fc6c337cf5e78187e5825d224a09ec5ea7d00580f6740e.
 *
 * O teste lê o arquivo anexado (fonte da verdade) e extrai o texto embutido na
 * migration (o que de fato será gravado no banco), comparando ambos contra os
 * números esperados. Qualquer divergência aborta a implantação (não grava nada).
 */

const CAMINHO_ANEXO = join(__dirname, '..', 'assets', 'instrucao-canonica-bia-7018a.md')
const CAMINHO_MIGRATION = join(
  __dirname,
  '..',
  '..',
  'pocketbase',
  'migrations',
  '1763000306_bia_instruction_canonica_v15.js',
)

const EXPECTED_CHARS = 52038
const EXPECTED_SHA = 'e8a9279b0d8f8fe6f8fc6c337cf5e78187e5825d224a09ec5ea7d00580f6740e'

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function extrairTextoDaMigration(src: string): string {
  const marcador = "const CANONICA = `"
  const start = src.indexOf(marcador)
  if (start === -1) throw new Error('migration não tem const CANONICA = `...')
  const templateStart = start + marcador.length
  // fecha no primeiro backtick não-escapado
  let end = -1
  for (let i = templateStart; i < src.length; i++) {
    if (src[i] === '\\') {
      i++
      continue
    }
    if (src[i] === '`') {
      end = i
      break
    }
  }
  if (end === -1) throw new Error('const CANONICA não fechou com backtick')
  // desfaz os escapes de template literal: \` -> `, \$ -> $, \\ -> \
  const raw = src.substring(templateStart, end)
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '\\' && i + 1 < raw.length && (raw[i + 1] === '`' || raw[i + 1] === '$' || raw[i + 1] === '\\')) {
      out += raw[i + 1]
      i++
    } else {
      out += ch
    }
  }
  return out
}

describe('instrução canônica da Bia v15 — validação do texto literal', () => {
  const anexo = readFileSync(CAMINHO_ANEXO, 'utf8')
  const migrationSrc = readFileSync(CAMINHO_MIGRATION, 'utf8')
  const naMigration = extrairTextoDaMigration(migrationSrc)

  it('anexo tem exatamente 52.038 chars unicode', () => {
    expect([...anexo].length).toBe(EXPECTED_CHARS)
  })

  it('anexo tem o sha256 esperado', () => {
    expect(sha256Hex(anexo)).toBe(EXPECTED_SHA)
  })

  it('anexo começa com o cabeçalho esperado', () => {
    expect(anexo.startsWith('INSTRUÇÃO CANÔNICA DA BIA — BRF IMÓVEIS')).toBe(true)
    expect(anexo.split('\n')[1].startsWith('Versão: v15-canonica')).toBe(true)
  })

  it('texto da migration é idêntico char a char ao anexo', () => {
    if (naMigration !== anexo) {
      // reporta a primeira divergência para facilitar correção
      const n = Math.min(naMigration.length, anexo.length)
      let i = 0
      while (i < n && naMigration[i] === anexo[i]) i++
      throw new Error(
        `divergência na posição ${i} (0-based): migration=${JSON.stringify(naMigration.substring(Math.max(0, i - 40), i + 40))} anexo=${JSON.stringify(anexo.substring(Math.max(0, i - 40), i + 40))}`,
      )
    }
    expect(naMigration).toBe(anexo)
  })

  it('texto da migration também bate os números esperados', () => {
    expect([...naMigration].length).toBe(EXPECTED_CHARS)
    expect(sha256Hex(naMigration)).toBe(EXPECTED_SHA)
  })
})
