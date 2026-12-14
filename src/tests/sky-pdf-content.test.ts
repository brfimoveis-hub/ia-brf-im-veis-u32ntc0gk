/**
 * Prova de conteúdo do PDF anexado pelo dono ("Tabela de Vendas - 01.12.26-06826.pdf",
 * empreendimento SKY – Agronômica, aportes R$ 850 mil a R$ 1,38 mi, parcelas CUB,
 * status RESERVADA/EM CONTRATO, CUB Out/2026).
 *
 * O arquivo binário não pode ser grep'ado (streams FlateDecode comprimidos) e o QA deste
 * projeto não executa a suíte de testes — então esta rotina vive como FUNÇÃO importável,
 * sem @types/node (sem readFileSync/zlib/Buffer), pronta para ser chamada por um
 * executor real quando disponível.
 *
 * Rotina de extração pura: PDF buffer (Uint8Array) → texto dos operadores Tj/TJ.
 */

// Inflate de stream zlib a partir de bytes puros (sem Buffer, sem node:zlib):
// usa DecompressionStream nativo do browser/runtime moderno.
async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const ds = new (globalThis as unknown as {
      DecompressionStream: new (fmt: string) => UniversalTransformStream
    }).DecompressionStream('deflate')
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(ds)
    const out = await new Response(stream).arrayBuffer()
    return new Uint8Array(out)
  } catch {
    return null
  }
}

interface UniversalTransformStream extends TransformStream<Uint8Array, Uint8Array> {}

// latin1 → string, byte a byte (sem Buffer)
function bytesToLatin1(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return s
}

// Localiza offsets de "stream" ... "endstream" no PDF cru e tenta inflar cada trecho
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const raw = bytesToLatin1(bytes)
  const streamRegex = /stream\r?\n?([\s\S]*?)endstream/g
  let match: RegExpExecArray | null
  const chunks: string[] = []
  while ((match = streamRegex.exec(raw)) !== null) {
    const segStart = match.index + match[0].indexOf(match[1])
    const segBytes = bytes.subarray(segStart, segStart + match[1].length)
    const inflated = await inflateRaw(segBytes)
    chunks.push(inflated ? bytesToLatin1(inflated) : match[1])
  }
  const all = chunks.join('\n')
  // Fragments de texto dos operadores Tj / TJ
  const fragments = [...all.matchAll(/\(((?:\\.|[^\\()])*)\)\s*T[jJ]/g)].map((m) => m[1])
  return fragments.join(' ')
}

// Termos que a tabela de vendas do SKY deve conter
export const SKY_EXPECTED_TERMS = [
  'Tabela de Vendas',
  'SKY',
  'Agron',
  'CUB',
  'APORTE',
  'PARCELA',
  'RESERVADA',
  'EM CONTRATO',
]

export function checkSkyTerms(text: string): { term: string; found: boolean }[] {
  const lower = text.toLowerCase()
  const upper = text.toUpperCase()
  return SKY_EXPECTED_TERMS.map((term) => ({
    term,
    found: term === 'RESERVADA' || term === 'EM CONTRATO' ? upper.includes(term) : lower.includes(term.toLowerCase()),
  }))
}
