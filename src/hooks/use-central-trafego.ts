import { useCallback, useEffect, useMemo, useState } from 'react'

export const STORAGE_KEY = 'ct_trafego_v1'

export interface Nicho {
  id: string
  nicho: string
  bairro: string
  ticket: number
  concorrencia: 'baixa' | 'media' | 'alta'
  angulo: string
  potencial: number // 1-5
}

export interface Diagnostico {
  empreendimento: string
  canal: string
  publico: string
  oferta: string
  investimentoMensal: number
  cpms: number
  cpl: number
  leadsMes: number
  orcamentoSituacao: 'apertado' | 'saudavel' | 'folgado'
  criativoFormato: string
  ganchoOferta: string
  hipotese: string
}

export interface CopyData {
  empreendimento: string
  nicho: string
  publico: string
  promessa: string
  prova: string
  oferta: string
  cta: string
  observacoes: string
}

export interface EstruturaCampanha {
  objetivo: string
  nomeCampanha: string
  kpis: string
  orcamentoDiario: number
  orcamentoTotal: number
  publicoPrincipal: string
  posicionamento: string
  criativoFormato: string
  ganchoOferta: string
  etapas: string
  observacoes: string
}

export interface TrafegoData {
  diagnostico: Diagnostico
  faixaMin: number
  faixaMax: number
  nichos: Nicho[]
  copy: CopyData
  estrutura: EstruturaCampanha
}

const vazio = <T,>(v: unknown, base: T): T => {
  if (!v || typeof v !== 'object') return base
  return { ...(base as object), ...(v as object) } as T
}

export const dadosIniciais = (): TrafegoData => ({
  diagnostico: {
    empreendimento: '',
    canal: 'Meta Ads',
    publico: '',
    oferta: '',
    investimentoMensal: 0,
    cpms: 0,
    cpl: 0,
    leadsMes: 0,
    orcamentoSituacao: 'saudavel',
    criativoFormato: '',
    ganchoOferta: '',
    hipotese: '',
  },
  faixaMin: 400000,
  faixaMax: 900000,
  nichos: [],
  copy: {
    empreendimento: '',
    nicho: '',
    publico: '',
    promessa: '',
    prova: '',
    oferta: '',
    cta: '',
    observacoes: '',
  },
  estrutura: {
    objetivo: 'Leads (geração de contatos)',
    nomeCampanha: '',
    kpis: '',
    orcamentoDiario: 0,
    orcamentoTotal: 0,
    publicoPrincipal: '',
    posicionamento: '',
    criativoFormato: '',
    ganchoOferta: '',
    etapas: '',
    observacoes: '',
  },
})

export const carregarDados = (): TrafegoData => {
  if (typeof window === 'undefined') return dadosIniciais()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return dadosIniciais()
    const parsed = JSON.parse(raw) as Partial<TrafegoData>
    const base = dadosIniciais()
    return {
      diagnostico: vazio(parsed.diagnostico, base.diagnostico),
      faixaMin: typeof parsed.faixaMin === 'number' ? parsed.faixaMin : 400000,
      faixaMax: typeof parsed.faixaMax === 'number' ? parsed.faixaMax : 900000,
      nichos: Array.isArray(parsed.nichos)
        ? parsed.nichos.filter(
            (n): n is Nicho =>
              !!n && typeof n.id === 'string' && typeof n.nicho === 'string',
          )
        : [],
      copy: vazio(parsed.copy, base.copy),
      estrutura: vazio(parsed.estrutura, base.estrutura),
    }
  } catch {
    return dadosIniciais()
  }
}

/** Penalidade de concorrência (crescente): baixa 0, média 0,5, alta 1 */
export const penalidadeConcorrencia = (c: Nicho['concorrencia']): number =>
  c === 'alta' ? 1 : c === 'media' ? 0.5 : 0

/** Ticket fora da faixa gera penalidade de 1 */
export const penalidadeTicket = (ticket: number, min: number, max: number): number =>
  ticket >= min && ticket <= max ? 0 : 1

export const calcularScore = (n: Nicho, min: number, max: number): number =>
  Math.max(0, n.potencial - penalidadeConcorrencia(n.concorrencia) - penalidadeTicket(n.ticket, min, max))

/** R$ formatado por aritmética manual — padrão _brl do projeto (nunca toLocaleString numérico) */
export const brl = (v: number): string => {
  const n = Number.isFinite(v) ? Math.round(v * 100) / 100 : 0
  const neg = n < 0
  const abs = Math.abs(n)
  const int = Math.floor(abs)
  const cent = Math.round((abs - int) * 100)
  const intStr = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const centStr = String(cent).padStart(2, '0')
  return `${neg ? '-' : ''}R$ ${intStr},${centStr}`
}

export const useCentralTrafego = () => {
  const [data, setData] = useState<TrafegoData>(() => carregarDados())

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // quota cheia ou storage indisponível: segue sem persistir
    }
  }, [data])

  const limparTudo = useCallback(() => {
    setData(dadosIniciais())
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // storage indisponível
    }
  }, [])

  const setDiagnostico = useCallback(
    (patch: Partial<Diagnostico>) =>
      setData((d) => ({ ...d, diagnostico: { ...d.diagnostico, ...patch } })),
    [],
  )
  const setCopy = useCallback(
    (patch: Partial<CopyData>) => setData((d) => ({ ...d, copy: { ...d.copy, ...patch } })),
    [],
  )
  const setEstrutura = useCallback(
    (patch: Partial<EstruturaCampanha>) =>
      setData((d) => ({ ...d, estrutura: { ...d.estrutura, ...patch } })),
    [],
  )
  const setFaixa = useCallback(
    (min: number, max: number) => setData((d) => ({ ...d, faixaMin: min, faixaMax: max })),
    [],
  )

  const addNicho = useCallback((n: Omit<Nicho, 'id'>) => {
    const novo: Nicho = { ...n, id: `ct_${Date.now()}_${Math.floor(Math.random() * 1e6)}` }
    setData((d) => ({ ...d, nichos: [...d.nichos, novo] }))
  }, [])

  const updateNicho = useCallback((id: string, patch: Partial<Nicho>) => {
    setData((d) => ({ ...d, nichos: d.nichos.map((n) => (n.id === id ? { ...n, ...patch } : n)) }))
  }, [])

  const removeNicho = useCallback((id: string) => {
    setData((d) => ({ ...d, nichos: d.nichos.filter((n) => n.id !== id) }))
  }, [])

  const ranking = useMemo(
    () =>
      [...data.nichos]
        .map((n) => ({ ...n, score: calcularScore(n, data.faixaMin, data.faixaMax) }))
        .sort((a, b) => b.score - a.score),
    [data.nichos, data.faixaMin, data.faixaMax],
  )

  const nichosComScore = useMemo(
    () => data.nichos.map((n) => ({ ...n, score: calcularScore(n, data.faixaMin, data.faixaMax) })),
    [data.nichos, data.faixaMin, data.faixaMax],
  )

  return {
    data,
    limparTudo,
    setDiagnostico,
    setCopy,
    setEstrutura,
    setFaixa,
    addNicho,
    updateNicho,
    removeNicho,
    ranking,
    nichosComScore,
  }
}

export type CentralTrafegoApi = ReturnType<typeof useCentralTrafego>
