// Lógica da Central de Tráfego Imobiliário — portada verbatim do HTML anexado
// ("Central de Tráfego Imobiliário-28b2a.html"). Fórmulas, textos e regras
// são a fonte da verdade: não altere mensagens, rótulos nem limites.
// JSVM/PocketBase não roda este código; é a camada do navegador.
// Persistência: SOMENTE localStorage, chaves "ctd-*", como no original.

// ---------- utilidades (iguais ao original) ----------
export const fmtBRL = (v: number) =>
  (isFinite(v) ? v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const fmtNum = (v: number) =>
  (isFinite(v) ? v : 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
export const fmtPct = (v: number) =>
  (isFinite(v) ? v : 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + '%'
export const fmtDec = (v: number) =>
  (isFinite(v) ? v : 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

// num(): aceita vírgula decimal, como no original; NaN quando inválido.
export const num = (v: string | number | null | undefined): number => {
  const n = parseFloat(String(v ?? '').replace(',', '.'))
  return isNaN(n) ? NaN : n
}

// ---------- tipos ----------
export interface CtdConfig {
  nome: string
  cidade: string
  segmento: string
  ticket: string
  verba: string
  cplAlvo: string
  fechamento: string
  vendasAlvo: string
  margem: string
}

export interface CampanhaRow {
  nome: string
  periodo: string
  inv: number
  imp: number
  cliques: number
  leads: number
  status: string
}

export interface NichoRow {
  nicho: string
  regiao: string
  ticket: number
  concorrencia: string // 'baixa' | 'media' | 'alta'
  angulo: string
  potencial: number
}

export interface CopyVariacao {
  titulo: string
  texto: string
  descricao: string
}

// ---------- estado inicial (chaves "ctd-*" do original) ----------
export const CFG_DEFAULT: CtdConfig = {
  nome: '',
  cidade: '',
  segmento: 'lancamento',
  ticket: '',
  verba: '',
  cplAlvo: '',
  fechamento: '',
  vendasAlvo: '',
  margem: '20',
}

export const CTD_KEYS = [
  'ctd-config',
  'ctd-campanhas',
  'ctd-checklist',
  'ctd-nichos',
  'ctd-faixa',
  'ctd-copies',
  'ctd-notas',
  'ctd-conform',
  'ctd-aba',
] as const

// store(): JSON em localStorage que nunca lança (janela privada ou quota cheia
// caem para memória) — mesmo contrato do window.skipStore do original.
export function makeStore<T>(key: string, fallback: T) {
  let memory: T | undefined = undefined
  let unsaved = false
  const initial = () =>
    fallback === undefined ? undefined : (JSON.parse(JSON.stringify(fallback)) as T)
  const get = (): T => {
    if (!unsaved) {
      try {
        const raw = localStorage.getItem(key)
        if (raw != null) return JSON.parse(raw) as T
      } catch {
        /* storage indisponível: usa memória */
      }
    }
    return memory !== undefined ? memory : (initial() as T)
  }
  const set = (value: T): T => {
    memory = value
    try {
      localStorage.setItem(key, JSON.stringify(value))
      unsaved = false
    } catch {
      unsaved = true
    }
    return value
  }
  return { get, set, update: (fn: (v: T) => T) => set(fn(get())) }
}

export const SEG_LABEL: Record<string, string> = {
  lancamento: 'Lançamento',
  alto: 'Alto padrão',
  usado: 'Imóvel usado',
  locacao: 'Locação',
  permuta: 'Permuta',
  rural: 'Rural',
  comercial: 'Comercial',
}

export const CHECK_ITEMS = [
  'Revisar criativos com frequência alta',
  'Excluir públicos sobrepostos',
  'Testar 3 novos ganchos',
  'Checar qualidade de lead no WhatsApp',
  'Validar evento de conversão',
  'Revisar orçamento por conjunto',
]

export const CONFORM_ITEMS = [
  'Não há promessa de rentabilidade garantida',
  'Não há o termo "melhor da região" ou equivalente',
  'Não há uso indevido de marca de concorrente',
  'Preço e condições foram conferidos',
  'A imagem é própria ou licenciada',
  'Endereço e CRECI incluídos quando aplicável',
]

// ---------- PAINEL: totais e indicadores (fórmulas verbatim) ----------
export function calcTotais(rows: CampanhaRow[]) {
  const inv = rows.reduce((s, r) => s + r.inv, 0)
  const imp = rows.reduce((s, r) => s + r.imp, 0)
  const cli = rows.reduce((s, r) => s + r.cliques, 0)
  const leads = rows.reduce((s, r) => s + r.leads, 0)
  return {
    inv,
    imp,
    cli,
    leads,
    ctr: imp > 0 ? (cli / imp) * 100 : NaN, // cliques ÷ impressões × 100
    cpm: imp > 0 ? (inv / imp) * 1000 : NaN, // investimento ÷ impressões × 1000
    cpl: leads > 0 ? inv / leads : NaN, // investimento ÷ leads
    conv: cli > 0 ? (leads / cli) * 100 : NaN, // leads ÷ cliques × 100
  }
}

export type SemaforoState = {
  level: 'sem-dados' | 'verde' | 'amarelo' | 'vermelho'
  label: string
  texto: string
  formula: string
}

// Semáforo de CPL: verde se CPL médio ≤ alvo; amarelo se até 20% acima;
// vermelho se mais de 20% acima (regras do original).
export function semaforoCpl(cplMedio: number, cplAlvo: number): SemaforoState {
  const SEMAFORO_REGRA =
    'Regra: verde se CPL médio ≤ alvo; amarelo se até 20% acima; vermelho se mais de 20% acima.'
  if (isNaN(cplMedio) || isNaN(cplAlvo) || cplAlvo <= 0) {
    return {
      level: 'sem-dados',
      label: 'Sem dados suficientes',
      texto: 'Registre campanhas com leads e informe o CPL alvo para ver o semáforo.',
      formula: SEMAFORO_REGRA,
    }
  }
  const ratio = cplMedio / cplAlvo
  if (ratio <= 1) {
    return {
      level: 'verde',
      label: 'Verde: dentro do alvo',
      texto:
        'Seu CPL médio está dentro do alvo. Mantenha a verba e siga testando novos ganchos para preservar o desempenho.',
      formula: `CPL médio ${fmtBRL(cplMedio)} ÷ CPL alvo ${fmtBRL(cplAlvo)} = ${fmtDec(ratio)}`,
    }
  }
  if (ratio <= 1.2) {
    return {
      level: 'amarelo',
      label: 'Amarelo: atenção',
      texto:
        'CPL até 20% acima do alvo. Revise criativos com frequência alta e teste novos públicos antes de aumentar verba.',
      formula: `CPL médio ${fmtBRL(cplMedio)} ÷ CPL alvo ${fmtBRL(cplAlvo)} = ${fmtDec(ratio)}`,
    }
  }
  return {
    level: 'vermelho',
    label: 'Vermelho: acima do alvo',
    texto:
      'CPL mais de 20% acima do alvo. Pause conjuntos com CPL mais alto, revise a página de captura e a oferta.',
    formula: `CPL médio ${fmtBRL(cplMedio)} ÷ CPL alvo ${fmtBRL(cplAlvo)} = ${fmtDec(ratio)}`,
  }
}

// ---------- DIAGNÓSTICO: métricas por linha e best/worst ----------
export function rowCalc(r: CampanhaRow) {
  return {
    ctr: r.imp > 0 ? (r.cliques / r.imp) * 100 : NaN,
    cpm: r.imp > 0 ? (r.inv / r.imp) * 1000 : NaN,
    cpl: r.leads > 0 ? r.inv / r.leads : NaN,
    conv: r.cliques > 0 ? (r.leads / r.cliques) * 100 : NaN,
  }
}

// bestWorst: melhor e pior índice da métrica; "maior é melhor" para CTR e
// conversão, "menor é melhor" para CPM e CPL. Sem pelo menos 2 valores
// válidos, não destaca (igual ao original).
export function bestWorst(
  rows: CampanhaRow[],
  key: 'ctr' | 'cpm' | 'cpl' | 'conv',
  higherBetter: boolean,
): { best: number; worst: number } {
  const vals = rows.map((r, i) => ({ i, v: rowCalc(r)[key] })).filter((x) => isFinite(x.v))
  if (vals.length < 2) return { best: -1, worst: -1 }
  vals.sort((a, b) => a.v - b.v)
  const lo = vals[0].i
  const hi = vals[vals.length - 1].i
  return higherBetter ? { best: hi, worst: lo } : { best: lo, worst: hi }
}

export interface RadarAlert {
  t: string
  a: string
  r: string
}

// Radar de decisão: regras explícitas, com a regra que disparou no texto.
export function radarAlertas(rows: CampanhaRow[], cplAlvo: number): RadarAlert[] {
  if (!rows.length) return []
  const t = calcTotais(rows)
  const cplMedio = t.cpl
  const ctrMedio = t.ctr
  const cpmMedio = t.cpm
  const convMedia = t.conv
  const alerts: RadarAlert[] = []
  if (
    isFinite(cplMedio) &&
    isFinite(cplAlvo) &&
    cplAlvo > 0 &&
    cplMedio > cplAlvo &&
    isFinite(ctrMedio) &&
    ctrMedio < 1
  ) {
    alerts.push({
      t: 'CPL acima do alvo com CTR baixo',
      a: 'Problema de criativo ou público. Teste novos ganchos visuais e revise a segmentação.',
      r: `Regra: CPL médio (${fmtBRL(cplMedio)}) > CPL alvo (${fmtBRL(cplAlvo)}) E CTR médio (${fmtPct(ctrMedio)}) < 1,00%`,
    })
  }
  if (
    isFinite(cplMedio) &&
    isFinite(cplAlvo) &&
    cplAlvo > 0 &&
    cplMedio > cplAlvo &&
    isFinite(ctrMedio) &&
    ctrMedio >= 1
  ) {
    alerts.push({
      t: 'CPL alto com CTR bom',
      a: 'Problema provável na página ou no formulário de captura. Revise campos, velocidade e promessa da página.',
      r: `Regra: CPL médio (${fmtBRL(cplMedio)}) > CPL alvo (${fmtBRL(cplAlvo)}) E CTR médio (${fmtPct(ctrMedio)}) ≥ 1,00%`,
    })
  }
  if (isFinite(cpmMedio) && cpmMedio > 30) {
    alerts.push({
      t: 'CPM alto',
      a: 'Público possivelmente saturado ou concorrência alta no leilão. Amplie o público ou ajuste o horário de veiculação.',
      r: `Regra: CPM médio (${fmtBRL(cpmMedio)}) > R$ 30,00 (limite definido nesta central)`,
    })
  }
  if (isFinite(convMedia) && convMedia < 10) {
    alerts.push({
      t: 'Taxa de conversão baixa',
      a: 'Ajuste o formulário, a oferta ou a clareza do próximo passo para o lead.',
      r: `Regra: conversão da página (${fmtPct(convMedia)}) < 10,00%`,
    })
  }
  return alerts
}

// ---------- NICHO: score e faixa (regras verbatim) ----------
export function scoreNicho(n: NichoRow, faixa: { min: number; max: number }): number | null {
  if (!n.potencial || isNaN(n.potencial)) return null
  const penConc = ({ baixa: 0, media: 1, alta: 2 } as Record<string, number>)[n.concorrencia] ?? 0
  const penTicket = n.ticket && (n.ticket < faixa.min || n.ticket > faixa.max) ? 1 : 0
  return n.potencial - penConc - penTicket
}

// ---------- COPY: gerador (montarVariacoes verbatim) ----------
export function montarVariacoes(d: {
  tipo: string
  local: string
  preco: string
  dif1: string
  dif2: string
  dif3: string
  publico: string
  objetivo: string
  tom: string
}): CopyVariacao[] {
  const local = `${d.local}`
  const difs = [d.dif1, d.dif2, d.dif3].filter(Boolean)
  const difTxt = difs.length ? difs.join(', ') : 'localização e acabamento'
  const preco = d.preco ? ` ${d.preco}.` : ''
  const cta = {
    whatsapp: 'Chame no WhatsApp e receba a tabela.',
    visita: 'Agende sua visita hoje.',
    cadastro: 'Cadastre-se no site e receba as condições.',
  }[d.objetivo]
  const aberturas = {
    direto: [
      `${d.tipo} em ${local}.`,
      `${d.tipo} em ${local} com ${difTxt}.`,
      `Conheça ${d.tipo} em ${local}.`,
    ],
    aspiracional: [
      `Imagine morar em ${local}.`,
      `Um ${d.tipo} pensado para o seu dia a dia em ${local}.`,
      `Viver bem em ${local} começa aqui.`,
    ],
    urgencia: [
      `Últimas unidades de ${d.tipo} em ${local}!`,
      `Condições de lançamento por tempo limitado em ${local}.`,
      `Não perca ${d.tipo} em ${local}.`,
    ],
    investidor: [
      `${d.tipo} em ${local} para investir com segurança.`,
      `Oportunidade de compra em ${local}.`,
      `Avalie ${d.tipo} em ${local} com dados e condições claras.`,
    ],
  }[d.tom]
  const publicos = d.publico ? ` Pensado para ${d.publico}.` : ''
  return [0, 1, 2].map((i) => {
    const gancho = aberturas[i]
    const corpo = `${gancho}${publicos} Destaques: ${difTxt}.${preco}`
    return {
      titulo: `${d.tipo} em ${local}`.slice(0, 40),
      texto: `${corpo} ${cta}`,
      descricao: `${d.tipo} · ${local}`.slice(0, 80),
    }
  })
}

// ---------- IMPORTAÇÃO: parse do texto colado (parseColar verbatim) ----------
export function parseColar(text: string): CampanhaRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) throw new Error('Cole pelo menos o cabeçalho e uma linha de dados.')
  const sep = lines[0].includes('\t') ? '\t' : ';'
  const header = lines[0].split(sep).map((h) => h.trim().toLowerCase())
  const expected = [
    'campanha',
    'período',
    'investimento',
    'impressões',
    'cliques',
    'leads',
    'status',
  ]
  const idx = expected.map((e) => header.findIndex((h) => h.startsWith(e.slice(0, 5))))
  if (idx.some((i) => i < 0))
    throw new Error(
      'Formato não reconhecido. O cabeçalho deve conter: Campanha; Período; Investimento; Impressões; Cliques; Leads; Status.',
    )
  const out: CampanhaRow[] = []
  for (let li = 1; li < lines.length; li++) {
    const cols = lines[li].split(sep).map((c) => c.trim())
    const inv = num(cols[idx[2]])
    const imp = num(cols[idx[3]])
    const cli = num(cols[idx[4]])
    const lead = num(cols[idx[5]])
    if ([inv, imp, cli, lead].some(isNaN))
      throw new Error(`Linha ${li + 1}: valores numéricos inválidos.`)
    out.push({
      nome: cols[idx[0]] || `Linha ${li}`,
      periodo: cols[idx[1]] || '—',
      inv,
      imp,
      cliques: cli,
      leads: lead,
      status: cols[idx[6]] || 'Ativa',
    })
  }
  return out
}

// ---------- exportação (.txt com BOM, como no original) ----------
export function downloadText(name: string, content: string) {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function copyText(txt: string): Promise<'ok' | 'erro' | 'manual'> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(txt).then(
      () => 'ok' as const,
      () => 'erro' as const,
    )
  }
  return Promise.resolve('manual' as const)
}
