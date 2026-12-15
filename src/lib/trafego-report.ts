// Relatório exportável da Central de Tráfego Imobiliário — texto verbatim do
// HTML original (botão "Exportar relatório").
import { fmtBRL, fmtNum, fmtPct, fmtDec, num, rowCalc, scoreNicho, SEG_LABEL } from './trafego-core'
import type { CtdConfig, CampanhaRow, NichoRow } from './trafego-core'

export function buildReportText(opts: {
  config: CtdConfig
  campanhas: CampanhaRow[]
  nichos: NichoRow[]
  faixa: { min: number; max: number }
  anotacoes: string
}): string {
  const c = opts.config
  const t = opts.campanhas.reduce(
    (acc, r) => ({
      inv: acc.inv + r.inv,
      imp: acc.imp + r.imp,
      cli: acc.cli + r.cliques,
      leads: acc.leads + r.leads,
    }),
    { inv: 0, imp: 0, cli: 0, leads: 0 },
  )
  const ctr = t.imp > 0 ? (t.cli / t.imp) * 100 : NaN
  const cpm = t.imp > 0 ? (t.inv / t.imp) * 1000 : NaN
  const cpl = t.leads > 0 ? t.inv / t.leads : NaN
  const conv = t.cli > 0 ? (t.leads / t.cli) * 100 : NaN

  const ticket = num(c.ticket)
  const margem = num(c.margem) / 100
  const fech = num(c.fechamento) / 100
  const vendas = num(c.vendasAlvo)
  const cplMax = ticket > 0 && margem > 0 && fech > 0 ? ticket * margem * fech : NaN
  const leadsNec = vendas > 0 && fech > 0 ? Math.ceil(vendas / fech) : NaN

  const linhas =
    opts.campanhas
      .map((r) => {
        const x = rowCalc(r)
        return `- ${r.nome} | ${r.periodo} | Inv. ${fmtBRL(r.inv)} | Imp. ${fmtNum(r.imp)} | Cliques ${fmtNum(
          r.cliques,
        )} | Leads ${fmtNum(r.leads)} | CTR ${isNaN(x.ctr) ? '—' : fmtPct(x.ctr)} | CPM ${
          isNaN(x.cpm) ? '—' : fmtBRL(x.cpm)
        } | CPL ${isNaN(x.cpl) ? '—' : fmtBRL(x.cpl)} | Conv. ${isNaN(x.conv) ? '—' : fmtPct(x.conv)} | ${r.status}`
      })
      .join('\n') || '(sem registros)'

  const nichos =
    opts.nichos
      .map((n) => {
        const s = scoreNicho(n, opts.faixa)
        return `- ${n.nicho} | ${n.regiao} | Potencial ${n.potencial || '—'} | Concorrência ${n.concorrencia} | Score ${
          s === null ? '—' : fmtDec(s)
        }`
      })
      .join('\n') || '(sem nichos)'

  return `CENTRAL DE TRÁFEGO IMOBILIÁRIO — RELATÓRIO
Gerado em ${new Date().toLocaleString('pt-BR')}

PROJETO
Nome: ${c.nome || '—'}
Cidade/região: ${c.cidade || '—'}
Segmento: ${SEG_LABEL[c.segmento] || '—'}
Ticket médio: ${ticket ? fmtBRL(ticket) : '—'}
Verba mensal: ${num(c.verba) ? fmtBRL(num(c.verba)) : '—'}
CPL alvo: ${num(c.cplAlvo) ? fmtBRL(num(c.cplAlvo)) : '—'}
Taxa de fechamento: ${num(c.fechamento) ? fmtPct(num(c.fechamento)) : '—'}
Vendas alvo: ${vendas || '—'}
Margem configurável: ${num(c.margem) ? fmtPct(num(c.margem)) : '—'}

INDICADORES
Investimento total: ${fmtBRL(t.inv)}
Leads totais: ${fmtNum(t.leads)}
CPL médio: ${isNaN(cpl) ? '—' : fmtBRL(cpl)}
CTR médio: ${isNaN(ctr) ? '—' : fmtPct(ctr)}
CPM médio: ${isNaN(cpm) ? '—' : fmtBRL(cpm)}
Conversão da página: ${isNaN(conv) ? '—' : fmtPct(conv)}
Leads necessários para a meta: ${isNaN(leadsNec) ? '—' : fmtNum(leadsNec)}  [fórmula: vendas alvo ÷ taxa de fechamento]
CPL máximo sustentável: ${isNaN(cplMax) ? '—' : fmtBRL(cplMax)}  [fórmula: (ticket × margem) × taxa de fechamento]

CAMPANHAS
${linhas}

NICHOS AVALIADOS
${nichos}

ANOTAÇÕES
${opts.anotacoes || '(sem anotações)'}
`
}
