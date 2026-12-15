// Aba 2 · Diagnóstico de campanha — portado verbatim do HTML original.
// Tabela com best/worst destacados, radar de decisão com a regra que
// disparou, checklist semanal e colar dados do Gerenciador.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  bestWorst,
  CHECK_ITEMS,
  fmtBRL,
  fmtNum,
  fmtPct,
  num,
  parseColar,
  radarAlertas,
  rowCalc,
} from '@/lib/trafego-core'
import { campanhasStore, cfgStore, checklistStore, notifyCtdChange } from '@/lib/trafego-store'

export default function DiagnosticoTab({
  notificar,
}: {
  notificar: (message: string, variant?: 'default' | 'destructive') => void
}) {
  const campanhas = campanhasStore.get()
  const cfg = cfgStore.get()
  const [, force] = useState(0)
  const rerender = () => force((v) => v + 1)

  // form de campanha
  const [form, setForm] = useState({
    nome: '',
    periodo: '',
    inv: '',
    imp: '',
    cliques: '',
    leads: '',
    status: 'Ativa',
  })
  const [errs, setErrs] = useState<Record<string, string>>({})

  // checklist
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => checklistStore.get())

  // colar dados
  const [colarTexto, setColarTexto] = useState('')
  const [previa, setPrevia] = useState<ReturnType<typeof parseColar> | null>(null)
  const [colarErro, setColarErro] = useState('')

  function addCampanha() {
    const e: Record<string, string> = {}
    if (!form.nome.trim()) e.nome = 'Informe o nome da campanha.'
    const inv = num(form.inv)
    const imp = num(form.imp)
    const cli = num(form.cliques)
    const lead = num(form.leads)
    if (isNaN(inv) || inv < 0) e.inv = 'Investimento inválido (use valor ≥ 0).'
    if (isNaN(imp) || imp < 0) e.imp = 'Impressões inválidas.'
    if (isNaN(cli) || cli < 0) e.cliques = 'Cliques inválidos.'
    else if (!isNaN(imp) && cli > imp) e.cliques = 'Cliques não podem superar impressões.'
    if (isNaN(lead) || lead < 0) e.leads = 'Leads inválidos.'
    else if (!isNaN(cli) && lead > cli) e.leads = 'Leads não podem superar cliques.'
    setErrs(e)
    if (Object.keys(e).length) {
      notificar('Corrija os campos destacados.', 'destructive')
      return
    }
    const list = campanhasStore.get()
    list.push({
      nome: form.nome.trim(),
      periodo: form.periodo.trim() || '—',
      inv,
      imp,
      cliques: cli,
      leads: lead,
      status: form.status,
    })
    campanhasStore.set(list)
    notifyCtdChange()
    setForm({ nome: '', periodo: '', inv: '', imp: '', cliques: '', leads: '', status: 'Ativa' })
    rerender()
    notificar('Registro adicionado.')
  }

  function removerCampanha(idx: number) {
    const list = campanhasStore.get()
    const removed = list[idx]
    list.splice(idx, 1)
    campanhasStore.set(list)
    notifyCtdChange()
    rerender()
    notificar(`Registro "${removed?.nome ?? ''}" removido.`)
  }

  function limparCampanhas() {
    campanhasStore.set([])
    notifyCtdChange()
    rerender()
    notificar('Registros de campanha limpos.')
  }

  function gerarPrevia() {
    try {
      const rows = parseColar(colarTexto)
      setPrevia(rows)
      setColarErro('')
      notificar(`Prévia gerada: ${rows.length} linha(s).`)
    } catch (err) {
      setPrevia(null)
      setColarErro(err instanceof Error ? err.message : 'Formato não reconhecido.')
      notificar('Formato não reconhecido.', 'destructive')
    }
  }

  function importar() {
    if (!previa?.length) return
    campanhasStore.set(campanhasStore.get().concat(previa))
    const n = previa.length
    setPrevia(null)
    setColarTexto('')
    notifyCtdChange()
    rerender()
    notificar(`${n} registro(s) importado(s).`)
  }

  function toggleCheck(i: number, checked: boolean) {
    const next = { ...checklist, [String(i)]: checked }
    setChecklist(next)
    checklistStore.set(next)
  }

  const rows = campanhasStore.get()
  const bCTR = bestWorst(rows, 'ctr', true)
  const bCPM = bestWorst(rows, 'cpm', false)
  const bCPL = bestWorst(rows, 'cpl', false)
  const bConv = bestWorst(rows, 'conv', true)
  const cellCls = (i: number, best: number, worst: number) =>
    i === best ? 'ctd-best-cell' : i === worst ? 'ctd-worst-cell' : ''

  const cplAlvo = num(cfg.cplAlvo)
  const alertas = radarAlertas(rows, cplAlvo)

  const done = CHECK_ITEMS.filter((_, i) => checklist[String(i)]).length
  const pct = Math.round((done / CHECK_ITEMS.length) * 100)

  return (
    <div>
      <div className="mb-4">
        <h2 className="ctd-h2">Diagnóstico de campanha</h2>
        <p className="ctd-note">
          Registre os conjuntos, compare métricas e receba recomendações baseadas em regras
          explícitas.
        </p>
      </div>

      {/* Adicionar registro */}
      <div className="ctd-card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="ctd-h3">Adicionar registro</h3>
            <p className="ctd-note m-0">Preencha os dados exportados do Gerenciador de Anúncios.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              document
                .getElementById('colarTexto')
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
          >
            Colar dados do Gerenciador
          </Button>
        </div>
        <form
          noValidate
          className="ctd-grid ctd-cols-4 gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            addCampanha()
          }}
        >
          <div className="ctd-field">
            <Label htmlFor="cNome" className="ctd-field-label">
              Campanha / conjunto
            </Label>
            <Input
              id="cNome"
              className="ctd-input"
              placeholder="Ex.: Topo – interesse – 5km"
              autoComplete="off"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {errs.nome || ''}
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="cPeriodo" className="ctd-field-label">
              Período
            </Label>
            <Input
              id="cPeriodo"
              className="ctd-input"
              placeholder="Ex.: 01/03 a 15/03"
              autoComplete="off"
              value={form.periodo}
              onChange={(e) => setForm({ ...form, periodo: e.target.value })}
            />
          </div>
          <div className="ctd-field">
            <Label htmlFor="cInv" className="ctd-field-label">
              Investimento (R$)
            </Label>
            <Input
              id="cInv"
              className="ctd-input"
              type="number"
              min={0}
              step={0.01}
              autoComplete="off"
              value={form.inv}
              onChange={(e) => setForm({ ...form, inv: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {errs.inv || ''}
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="cImp" className="ctd-field-label">
              Impressões
            </Label>
            <Input
              id="cImp"
              className="ctd-input"
              type="number"
              min={0}
              step={1}
              autoComplete="off"
              value={form.imp}
              onChange={(e) => setForm({ ...form, imp: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {errs.imp || ''}
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="cCliques" className="ctd-field-label">
              Cliques
            </Label>
            <Input
              id="cCliques"
              className="ctd-input"
              type="number"
              min={0}
              step={1}
              autoComplete="off"
              value={form.cliques}
              onChange={(e) => setForm({ ...form, cliques: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {errs.cliques || ''}
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="cLeads" className="ctd-field-label">
              Leads
            </Label>
            <Input
              id="cLeads"
              className="ctd-input"
              type="number"
              min={0}
              step={1}
              autoComplete="off"
              value={form.leads}
              onChange={(e) => setForm({ ...form, leads: e.target.value })}
            />
            <div className="ctd-error" role="alert">
              {errs.leads || ''}
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="cStatus" className="ctd-field-label">
              Status
            </Label>
            <select
              id="cStatus"
              className="ctd-input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option>Ativa</option>
              <option>Pausada</option>
              <option>Em teste</option>
              <option>Encerrada</option>
            </select>
          </div>
          <div className="ctd-field ctd-align-end">
            <Button type="submit" variant="secondary" className="ctd-btn">
              Adicionar registro
            </Button>
          </div>
        </form>
      </div>

      {/* Tabela de registros */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Registros de campanha</h3>
        <p className="ctd-note mb-3">
          Destaque verde: melhor valor da métrica. Destaque vermelho: pior valor. CTR e conversão:
          maior é melhor; CPM e CPL: menor é melhor.
        </p>
        <div className="ctd-table-wrap">
          <table className="ctd-table w-full">
            <thead>
              <tr>
                <th>Campanha</th>
                <th>Período</th>
                <th className="num">Invest.</th>
                <th className="num">Impressões</th>
                <th className="num">Cliques</th>
                <th className="num">Leads</th>
                <th className="num">CTR</th>
                <th className="num">CPM</th>
                <th className="num">CPL</th>
                <th className="num">Conversão</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {!rows.length ? (
                <tr>
                  <td colSpan={12} className="ctd-note">
                    Nenhum registro. Adicione uma campanha ou cole dados do Gerenciador.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const c = rowCalc(r)
                  return (
                    <tr key={`${r.nome}-${i}`}>
                      <td>
                        <strong>{r.nome}</strong>
                      </td>
                      <td>{r.periodo}</td>
                      <td className="num">{fmtBRL(r.inv)}</td>
                      <td className="num">{fmtNum(r.imp)}</td>
                      <td className="num">{fmtNum(r.cliques)}</td>
                      <td className="num">{fmtNum(r.leads)}</td>
                      <td className={`num ${cellCls(i, bCTR.best, bCTR.worst)}`}>
                        {isNaN(c.ctr) ? '—' : fmtPct(c.ctr)}
                      </td>
                      <td className={`num ${cellCls(i, bCPM.best, bCPM.worst)}`}>
                        {isNaN(c.cpm) ? '—' : fmtBRL(c.cpm)}
                      </td>
                      <td className={`num ${cellCls(i, bCPL.best, bCPL.worst)}`}>
                        {isNaN(c.cpl) ? '—' : fmtBRL(c.cpl)}
                      </td>
                      <td className={`num ${cellCls(i, bConv.best, bConv.worst)}`}>
                        {isNaN(c.conv) ? '—' : fmtPct(c.conv)}
                      </td>
                      <td>
                        <span className="ctd-badge-secondary">{r.status}</span>
                      </td>
                      <td>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover ${r.nome}`}
                          onClick={() => removerCampanha(i)}
                        >
                          Remover
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="ctd-note">
            {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={limparCampanhas}>
            Limpar registros
          </Button>
        </div>
      </div>

      {/* Radar + Checklist */}
      <div className="ctd-grid ctd-cols-2 gap-4">
        <div className="ctd-card">
          <h3 className="ctd-h3">Radar de decisão</h3>
          <p className="ctd-note mb-3">
            Recomendações automáticas. Cada alerta mostra a regra que o disparou.
          </p>
          {!rows.length ? (
            <p className="ctd-note">Registre campanhas para o radar analisar os dados.</p>
          ) : alertas.length ? (
            alertas.map((a, i) => (
              <div key={i} className="ctd-radar-item">
                <strong>{a.t}</strong>
                <div className="ctd-note mt-1">{a.a}</div>
                <div className="ctd-radar-rule">{a.r}</div>
              </div>
            ))
          ) : (
            <p className="ctd-note">
              Nenhuma regra disparada com os dados atuais. Continue monitorando.
            </p>
          )}
        </div>
        <div className="ctd-card">
          <h3 className="ctd-h3">Checklist de otimização semanal</h3>
          <p className="ctd-note mb-3">
            Marque o que já foi feito nesta semana. O progresso é salvo.
          </p>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="ctd-note">
              {done}/{CHECK_ITEMS.length} concluídos
            </span>
            <span className="ctd-badge-secondary">{pct}%</span>
          </div>
          <div className="ctd-mini-bar mb-3" role="img" aria-label={`Progresso: ${pct}%`}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <div role="group" aria-label="Checklist de otimização semanal">
            {CHECK_ITEMS.map((txt, i) => {
              const checked = !!checklist[String(i)]
              return (
                <div
                  key={i}
                  className={checked ? 'ctd-check-item ctd-check-done' : 'ctd-check-item'}
                >
                  <Checkbox
                    id={`ck-${i}`}
                    checked={checked}
                    onCheckedChange={(c) => toggleCheck(i, c === true)}
                  />
                  <Label htmlFor={`ck-${i}`} className="ctd-check-label">
                    {txt}
                  </Label>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Colar dados do Gerenciador */}
      <div className="ctd-card mt-4">
        <h3 className="ctd-h3">Colar dados do Gerenciador</h3>
        <p className="ctd-note mb-2">
          Cole linhas separadas por TAB ou ponto e vírgula. Colunas esperadas, nesta ordem:
          Campanha; Período; Investimento; Impressões; Cliques; Leads; Status.
        </p>
        <Textarea
          id="colarTexto"
          rows={5}
          className="ctd-input"
          value={colarTexto}
          onChange={(e) => setColarTexto(e.target.value)}
          placeholder={
            'Campanha;Período;Investimento;Impressões;Cliques;Leads;Status\nTopo interesse;01/03-15/03;1250,40;85300;1420;38;Ativa'
          }
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" className="ctd-btn" onClick={gerarPrevia}>
            Gerar prévia
          </Button>
          <Button type="button" variant="outline" disabled={!previa?.length} onClick={importar}>
            Importar
          </Button>
        </div>
        <div className="ctd-error mt-2" role="alert">
          {colarErro}
        </div>
        {previa?.length ? (
          <div className="ctd-table-wrap mt-2">
            <table className="ctd-table w-full">
              <thead>
                <tr>
                  <th>Campanha</th>
                  <th>Período</th>
                  <th className="num">Invest.</th>
                  <th className="num">Impressões</th>
                  <th className="num">Cliques</th>
                  <th className="num">Leads</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {previa.map((r, i) => (
                  <tr key={i}>
                    <td>{r.nome}</td>
                    <td>{r.periodo}</td>
                    <td className="num">{fmtBRL(r.inv)}</td>
                    <td className="num">{fmtNum(r.imp)}</td>
                    <td className="num">{fmtNum(r.cliques)}</td>
                    <td className="num">{fmtNum(r.leads)}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  )
}
