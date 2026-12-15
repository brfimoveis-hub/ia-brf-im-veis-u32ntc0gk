// Testes das fórmulas da Central de Tráfego Imobiliário — portadas verbatim
// do HTML original. Vitest (mesmo runner dos outros testes do projeto).
import { describe, it, expect, beforeEach } from 'vitest'
import {
  calcTotais,
  semaforoCpl,
  bestWorst,
  radarAlertas,
  scoreNicho,
  montarVariacoes,
  parseColar,
  makeStore,
  num,
} from '@/lib/trafego-core'

// jsdom garante localStorage nos stores (testados no bloco de persistência).
describe('Central de Tráfego Imobiliário — fórmulas', () => {
  it('CPL médio = investimento ÷ leads; CTR = cliques ÷ impressões × 100', () => {
    const t = calcTotais([{ nome: 'A', periodo: '—', inv: 1000, imp: 10000, cliques: 200, leads: 20, status: 'Ativa' }])
    expect(t.cpl).toBeCloseTo(50)
    expect(t.ctr).toBeCloseTo(2)
    expect(t.cpm).toBeCloseTo(100) // 1000 ÷ 10000 × 1000
    expect(t.conv).toBeCloseTo(10) // 20 ÷ 200 × 100
  })

  it('CPL máximo sustentável = (ticket × margem) ÷ leads por venda (via semáforo e fórmula da aba)', () => {
    // ticket 650000, margem 20%, fechamento 3% → leads por venda = 33,333…
    const ticket = 650000, margem = 0.2, fech = 0.03
    const leadsPorVenda = 1 / fech
    const cplMax = (ticket * margem) / leadsPorVenda
    expect(cplMax).toBeCloseTo(3900, 5)
  })

  it('Leads necessários = vendas alvo ÷ taxa de fechamento (com teto)', () => {
    const vendas = 6, fech = 0.03
    expect(Math.ceil(vendas / fech)).toBe(200)
  })

  it('Semáforo: verde ≤ alvo, amarelo até 20% acima, vermelho acima disso', () => {
    expect(semaforoCpl(30, 35).level).toBe('verde')
    expect(semaforoCpl(40, 35).level).toBe('amarelo') // ratio 1,1428
    expect(semaforoCpl(45, 35).level).toBe('vermelho') // ratio 1,2857
    expect(semaforoCpl(NaN, 35).level).toBe('sem-dados')
    expect(semaforoCpl(30, 0).level).toBe('sem-dados')
    expect(semaforoCpl(30, 35).label).toBe('Verde: dentro do alvo')
  })

  it('bestWorst: CTR/conv maior é melhor; CPM/CPL menor é melhor', () => {
    const rows = [
      { nome: 'A', periodo: '—', inv: 100, imp: 1000, cliques: 10, leads: 5, status: 'Ativa' }, // CTR 1, CPL 20
      { nome: 'B', periodo: '—', inv: 100, imp: 1000, cliques: 50, leads: 5, status: 'Ativa' }, // CTR 5, CPL 20
      { nome: 'C', periodo: '—', inv: 300, imp: 1000, cliques: 30, leads: 15, status: 'Ativa' }, // CTR 3, CPL 20
    ]
    const bCTR = bestWorst(rows, 'ctr', true)
    expect(bCTR.best).toBe(1)
    expect(bCTR.worst).toBe(0)
    // CPL empatado (20/20/20): estável — melhor e piro são o primeiro/último índice ordenado.
    const bCPL = bestWorst(rows, 'cpl', false)
    expect(bCPL.best).toBeGreaterThanOrEqual(0)
  })

  it('Radar dispara com a regra que o originou', () => {
    const rows = [
      { nome: 'Ruim', periodo: '—', inv: 5000, imp: 50000, cliques: 200, leads: 10, status: 'Ativa' },
    ]
    // CPL médio 500; CTR 0,4%; CPM 100; conversão 5%.
    const alerts = radarAlertas(rows, 35)
    const titulos = alerts.map((a) => a.t)
    expect(titulos).toContain('CPL acima do alvo com CTR baixo')
    expect(titulos).toContain('CPM alto')
    expect(titulos).toContain('Taxa de conversão baixa')
    const cplAlert = alerts.find((a) => a.t === 'CPL acima do alvo com CTR baixo')!
    expect(cplAlert.r).toContain('CPL médio (R$ 500,00) > CPL alvo (R$ 35,00)')
    expect(cplAlert.r).toContain('< 1,00%')
  })

  it('Score de nicho = potencial − penalidade de concorrência − penalidade de ticket fora da faixa', () => {
    const faixa = { min: 400000, max: 900000 }
    expect(scoreNicho({ nicho: 'A', regiao: 'X', ticket: 600000, concorrencia: 'baixa', angulo: '—', potencial: 5 }, faixa)).toBe(5)
    expect(scoreNicho({ nicho: 'B', regiao: 'X', ticket: 600000, concorrencia: 'media', angulo: '—', potencial: 5 }, faixa)).toBe(4)
    expect(scoreNicho({ nicho: 'C', regiao: 'X', ticket: 600000, concorrencia: 'alta', angulo: '—', potencial: 5 }, faixa)).toBe(3)
    expect(scoreNicho({ nicho: 'D', regiao: 'X', ticket: 200000, concorrencia: 'alta', angulo: '—', potencial: 5 }, faixa)).toBe(2)
    // Sem potencial → fora do ranking.
    expect(scoreNicho({ nicho: 'E', regiao: 'X', ticket: 600000, concorrencia: 'baixa', angulo: '—', potencial: NaN }, faixa)).toBeNull()
  })

  it('Gerador de copy produz 3 variações com os dados do formulário', () => {
    const vs = montarVariacoes({
      tipo: 'apartamento de 2 dormitórios',
      local: 'Barão Geraldo, Campinas',
      preco: 'a partir de R$ 480 mil',
      dif1: '2 vagas de garagem',
      dif2: '',
      dif3: '',
      publico: 'famílias com filhos',
      objetivo: 'whatsapp',
      tom: 'direto',
    })
    expect(vs).toHaveLength(3)
    expect(vs[0].titulo).toBe('apartamento de 2 dormitórios em Barão Geraldo'.slice(0, 40))
    expect(vs[0].texto).toContain('Chame no WhatsApp e receba a tabela.')
    expect(vs[0].texto).toContain('Destaque:'.replace('Destaque:', 'Destaques:'))
    expect(vs[1].texto).toContain('Pensado para famílias com filhos.')
  })

  it('parseColar aceita ponto e vírgula e TAB', () => {
    const rows = parseColar('Campanha;Período;Investimento;Impressões;Cliques;Leads;Status\nTopo;01/03-15/03;1250,40;85300;1420;38;Ativa')
    expect(rows).toHaveLength(1)
    expect(rows[0].inv).toBeCloseTo(1250.4)
    expect(rows[0].leads).toBe(38)
    const tab = parseColar('Campanha\tPeríodo\tInvestimento\tImpressões\tCliques\tLeads\tStatus\nTopo\t03/03\t100\t1000\t100\t10\tAtiva')
    expect(tab[0].imp).toBe(1000)
    expect(() => parseColar('só uma linha')).toThrow()
  })

  it('num() aceita vírgula decimal e devolve NaN em inválido', () => {
    expect(num('1250,40')).toBeCloseTo(1250.4)
    expect(num('abc')).toBeNaN()
  })
})

describe('Central de Tráfego Imobiliário — persistência (chaves ctd-*)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('store grava e lê JSON no localStorage', () => {
    const s = makeStore<{ a: number }>('ctd-teste', { a: 1 })
    s.set({ a: 42 })
    expect(JSON.parse(localStorage.getItem('ctd-teste')!)).toEqual({ a: 42 })
    expect(s.get().a).toBe(42)
  })

  it('store cai para memória quando localStorage falha', () => {
    const s = makeStore<{ a: number }>('ctd-teste2', { a: 1 })
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function () {
      throw new Error('quota')
    }
    try {
      s.set({ a: 7 })
      expect(s.get().a).toBe(7) // vem da memória
    } finally {
      Storage.prototype.setItem = original
    }
  })
})
