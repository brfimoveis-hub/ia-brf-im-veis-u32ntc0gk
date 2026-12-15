// Aba 1 · Painel — portada do HTML original. Textos, fórmulas exibidas e
// regras do semáforo verbatim (src/lib/trafego-core.ts).
import { useState } from 'react'
import type { CtdConfig } from '@/lib/trafego-core'
import { calcTotais, fmtBRL, fmtNum, fmtPct, num, semaforoCpl } from '@/lib/trafego-core'
import { campanhasStore, cfgStore, notifyCtdChange } from '@/lib/trafego-store'

export default function PainelTab() {
  const [cfg, setCfg] = useState<CtdConfig>(() => cfgStore.get())
  const campanhas = campanhasStore.get()
  const t = calcTotais(campanhas)

  // Validações do original (mensagens verbatim), retornadas por campo.
  const cfgErros: Record<string, string> = {
    ticket: cfg.ticket !== '' && num(cfg.ticket) < 0 ? 'O ticket não pode ser negativo.' : '',
    verba: cfg.verba !== '' && num(cfg.verba) < 0 ? 'A verba não pode ser negativa.' : '',
    cplAlvo: cfg.cplAlvo !== '' && num(cfg.cplAlvo) < 0 ? 'O CPL alvo não pode ser negativo.' : '',
    fechamento:
      cfg.fechamento !== '' && (num(cfg.fechamento) < 0 || num(cfg.fechamento) > 100)
        ? 'Informe um percentual entre 0 e 100.'
        : '',
    nome: cfg.nome.length > 80 ? 'Use até 80 caracteres.' : '',
  }

  function onCfgChange(patch: Partial<CtdConfig>) {
    const next = { ...cfg, ...patch }
    setCfg(next)
    cfgStore.set(next)
  }

  const ticket = num(cfg.ticket)
  const cplAlvo = num(cfg.cplAlvo)
  const fech = num(cfg.fechamento) / 100
  const vendas = num(cfg.vendasAlvo)
  const margem = num(cfg.margem) / 100
  const leadsPorVenda = fech > 0 ? 1 / fech : NaN

  // CPL máximo sustentável = (ticket × margem %) ÷ leads por venda
  const cplMax =
    ticket > 0 && margem > 0 && leadsPorVenda > 0 ? (ticket * margem) / leadsPorVenda : NaN
  // Leads necessários = vendas alvo ÷ taxa de fechamento
  const leadsNec = vendas > 0 && fech > 0 ? vendas / fech : NaN

  const sem = semaforoCpl(t.cpl, cplAlvo)

  const kpis = [
    {
      label: 'Investimento total',
      value: fmtBRL(t.inv),
      caption: 'Soma de todas as campanhas registradas.',
      formula: 'Σ investimento',
    },
    {
      label: 'Leads totais',
      value: fmtNum(t.leads),
      caption: 'Leads somados de todos os registros.',
      formula: 'Σ leads',
    },
    {
      label: 'CPL médio',
      value: isNaN(t.cpl) ? '—' : fmtBRL(t.cpl),
      caption: 'Investimento dividido pelos leads.',
      formula: 'investimento ÷ leads',
    },
    {
      label: 'CTR médio',
      value: isNaN(t.ctr) ? '—' : fmtPct(t.ctr),
      caption: 'Cliques divididos pelas impressões.',
      formula: 'cliques ÷ impressões × 100',
    },
    {
      label: 'CPM médio',
      value: isNaN(t.cpm) ? '—' : fmtBRL(t.cpm),
      caption: 'Custo por mil impressões.',
      formula: 'investimento ÷ impressões × 1000',
    },
    {
      label: 'Conversão da página',
      value: isNaN(t.conv) ? '—' : fmtPct(t.conv),
      caption: 'Leads divididos pelos cliques.',
      formula: 'leads ÷ cliques × 100',
    },
  ]

  const maxInv = Math.max(...campanhas.map((r) => r.inv), 1)

  return (
    <div>
      <div className="mb-4">
        <h2 className="ctd-h2">Painel do projeto</h2>
        <p className="ctd-note">
          Configure o projeto e acompanhe os indicadores calculados a partir das campanhas
          registradas.
        </p>
      </div>

      <div className="ctd-card mb-4">
        <h3 className="ctd-h3">Configuração do projeto</h3>
        <p className="ctd-note mb-3">
          Estes valores alimentam todos os cálculos da central. Salvos automaticamente.
        </p>
        <div className="ctd-grid ctd-cols-3 gap-3">
          <div className="ctd-field">
            <label htmlFor="ctd-nome">Nome do projeto</label>
            <input
              id="ctd-nome"
              className="ctd-input"
              placeholder="Ex.: Residencial Jardim das Acácias"
              autoComplete="off"
              value={cfg.nome}
              onChange={(e) => onCfgChange({ nome: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {cfgErros.nome || ''}
            </div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-cidade">Cidade / região</label>
            <input
              id="ctd-cidade"
              className="ctd-input"
              placeholder="Ex.: Campinas / Barão Geraldo"
              autoComplete="off"
              value={cfg.cidade}
              onChange={(e) => onCfgChange({ cidade: e.target.value })}
            />
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-segmento">Segmento</label>
            <select
              id="ctd-segmento"
              className="ctd-input"
              value={cfg.segmento}
              onChange={(e) => onCfgChange({ segmento: e.target.value })}
            >
              <option value="lancamento">Lançamento</option>
              <option value="alto">Alto padrão</option>
              <option value="usado">Imóvel usado</option>
              <option value="locacao">Locação</option>
              <option value="permuta">Permuta</option>
              <option value="rural">Rural</option>
              <option value="comercial">Comercial</option>
            </select>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-ticket">Ticket médio (R$)</label>
            <input
              id="ctd-ticket"
              className="ctd-input"
              type="number"
              min={0}
              step={1000}
              placeholder="Ex.: 650000"
              autoComplete="off"
              value={cfg.ticket}
              onChange={(e) => onCfgChange({ ticket: e.target.value })}
            />
            <div className="ctd-note">Valor médio de venda por unidade.</div>
            <div className="ctd-error" role="alert">
              {cfgErros.ticket || ''}
            </div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-verba">Verba mensal (R$)</label>
            <input
              id="ctd-verba"
              className="ctd-input"
              type="number"
              min={0}
              step={100}
              placeholder="Ex.: 6000"
              autoComplete="off"
              value={cfg.verba}
              onChange={(e) => onCfgChange({ verba: e.target.value })}
            />
            <div className="ctd-note">Investimento mensal planejado em mídia.</div>
            <div className="ctd-error" role="alert">
              {cfgErros.verba || ''}
            </div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-cpl-alvo">CPL alvo (R$)</label>
            <input
              id="ctd-cpl-alvo"
              className="ctd-input"
              type="number"
              min={0}
              step={1}
              placeholder="Ex.: 35"
              autoComplete="off"
              value={cfg.cplAlvo}
              onChange={(e) => onCfgChange({ cplAlvo: e.target.value })}
            />
            <div className="ctd-note">Custo por lead que você considera aceitável.</div>
            <div className="ctd-error" role="alert">
              {cfgErros.cplAlvo || ''}
            </div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-fechamento">Taxa de fechamento estimada (%)</label>
            <input
              id="ctd-fechamento"
              className="ctd-input"
              type="number"
              min={0}
              max={100}
              step={0.1}
              placeholder="Ex.: 3"
              autoComplete="off"
              value={cfg.fechamento}
              onChange={(e) => onCfgChange({ fechamento: e.target.value })}
            />
            <div className="ctd-note">Percentual de leads que viram venda. Você define.</div>
            <div className="ctd-error" role="alert">
              {cfgErros.fechamento || ''}
            </div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-vendas-alvo">Vendas alvo no período</label>
            <input
              id="ctd-vendas-alvo"
              className="ctd-input"
              type="number"
              min={0}
              step={1}
              placeholder="Ex.: 6"
              autoComplete="off"
              value={cfg.vendasAlvo}
              onChange={(e) => onCfgChange({ vendasAlvo: e.target.value })}
            />
            <div className="ctd-note">Meta de unidades vendidas.</div>
          </div>
          <div className="ctd-field">
            <label htmlFor="ctd-margem">Margem configurável (%)</label>
            <input
              id="ctd-margem"
              className="ctd-input"
              type="number"
              min={0}
              max={100}
              step={1}
              placeholder="Ex.: 20"
              autoComplete="off"
              value={cfg.margem}
              onChange={(e) => onCfgChange({ margem: e.target.value })}
            />
            <div className="ctd-note">
              Parcela do ticket que você aceita gastar em mídia por venda.
            </div>
          </div>
        </div>
      </div>

      <div className="ctd-grid ctd-cols-4 gap-3 mb-4">
        {kpis.map((k) => (
          <div key={k.label} className="ctd-card flex flex-col gap-1">
            <div className="ctd-hero-label">{k.label}</div>
            <div className="text-xl font-bold mt-1 overflow-wrap-anywhere">{k.value}</div>
            <div className="ctd-note">{k.caption}</div>
            <div className="ctd-formula" title={`Fórmula: ${k.formula}`}>
              Fórmula: {k.formula}
            </div>
          </div>
        ))}
      </div>

      <div className="ctd-grid ctd-cols-2 gap-4 mb-4">
        <div className="ctd-hero flex flex-col gap-1">
          <div className="ctd-hero-label">CPL máximo sustentável</div>
          <div className="ctd-hero-value">
            {isNaN(cplMax) ? 'Preencha ticket, margem e fechamento' : fmtBRL(cplMax)}
          </div>
          <div className="ctd-note">
            Caption: quanto pode custar cada lead sem comprometer a margem.
          </div>
          <div className="ctd-formula">
            Fórmula: (ticket × margem %) ÷ leads por venda, onde leads por venda = 1 ÷ taxa de
            fechamento.
          </div>
        </div>
        <div className="ctd-hero flex flex-col gap-1">
          <div className="ctd-hero-label">Leads necessários para a meta</div>
          <div className="ctd-hero-value">
            {isNaN(leadsNec)
              ? 'Preencha vendas alvo e fechamento'
              : `${fmtNum(Math.ceil(leadsNec))} leads`}
          </div>
          <div className="ctd-note">
            Caption: leads que precisam chegar para bater as vendas alvo.
          </div>
          <div className="ctd-formula">Fórmula: vendas alvo ÷ taxa de fechamento.</div>
        </div>
      </div>

      <div className="ctd-card mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="ctd-h3">Semáforo de CPL</h3>
            <p className="ctd-note m-0">Compara o CPL médio real com o CPL alvo definido.</p>
          </div>
          <span
            className={`ctd-semaforo ${
              sem.level === 'verde'
                ? 'ctd-sem-green'
                : sem.level === 'vermelho'
                  ? 'ctd-sem-red'
                  : 'ctd-sem-yellow'
            }`}
          >
            {sem.level === 'verde' && (
              <span className="ctd-sem-dot ctd-dot-green" aria-hidden="true" />
            )}
            {sem.level === 'amarelo' && (
              <span className="ctd-sem-dot ctd-dot-yellow" aria-hidden="true" />
            )}
            {sem.level === 'vermelho' && (
              <span className="ctd-sem-dot ctd-dot-red" aria-hidden="true" />
            )}
            {sem.label}
          </span>
        </div>
        <p className="mt-3">{sem.texto}</p>
        <div className="ctd-formula">{sem.formula}</div>
      </div>

      <div className="ctd-card">
        <h3 className="ctd-h3">Investimento por campanha</h3>
        <p className="ctd-note mb-3">
          Barras comparando a participação de cada campanha no investimento total.
        </p>
        {!campanhas.length ? (
          <p className="ctd-note">Nenhuma campanha registrada ainda.</p>
        ) : (
          campanhas.map((r, i) => (
            <div key={`${r.nome}-${i}`} className="mb-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                <span>{r.nome}</span>
                <span>{fmtBRL(r.inv)}</span>
              </div>
              <div className="ctd-mini-bar">
                <span style={{ width: `${((r.inv / maxInv) * 100).toFixed(1)}%` }} />
              </div>
            </div>
          ))
        )}
      </div>
      <p className="ctd-note mt-3">
        Central de Tráfego Imobiliário • Os cálculos usam apenas os dados informados pelo usuário.
      </p>
    </div>
  )
}
