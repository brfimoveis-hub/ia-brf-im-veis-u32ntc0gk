// Aba 3 · Mapa de nicho e concorrência — portado verbatim do HTML original.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { fmtBRL, fmtDec, num, scoreNicho } from '@/lib/trafego-core'
import { faixaStore, nichosStore, notifyCtdChange } from '@/lib/trafego-store'

export default function NichoTab({
  notificar,
}: {
  notificar: (message: string, variant?: 'default' | 'destructive') => void
}) {
  const [, force] = useState(0)
  const rerender = () => force((v) => v + 1)

  const faixa = faixaStore.get()
  const [dlgOpen, setDlgOpen] = useState(false)
  const [nForm, setNForm] = useState({
    nicho: '',
    regiao: '',
    ticket: '',
    concorrencia: 'media',
    angulo: '',
    pot: '',
  })
  const [errNicho, setErrNicho] = useState('')

  function abrirDialog() {
    setNForm({ nicho: '', regiao: '', ticket: '', concorrencia: 'media', angulo: '', pot: '' })
    setErrNicho('')
    setDlgOpen(true)
  }

  function salvarNicho() {
    const nicho = nForm.nicho.trim()
    const pot = num(nForm.pot)
    if (!nicho) {
      setErrNicho('Informe o nicho.')
      return
    }
    if (isNaN(pot) || pot < 1 || pot > 5) {
      setErrNicho('Potencial deve ser de 1 a 5.')
      return
    }
    const ticket = num(nForm.ticket)
    const list = nichosStore.get()
    list.push({
      nicho,
      regiao: nForm.regiao.trim() || '—',
      ticket: isNaN(ticket) ? 0 : ticket,
      concorrencia: nForm.concorrencia,
      angulo: nForm.angulo.trim() || '—',
      potencial: pot,
    })
    nichosStore.set(list)
    notifyCtdChange()
    setDlgOpen(false)
    rerender()
    notificar('Nicho salvo.')
  }

  function removerNicho(idx: number) {
    const list = nichosStore.get()
    const removed = list[idx]
    list.splice(idx, 1)
    nichosStore.set(list)
    notifyCtdChange()
    rerender()
    notificar(`Nicho "${removed?.nicho ?? ''}" removido.`)
  }

  function setFaixa(patch: Partial<{ min: number; max: number }>) {
    faixaStore.set({ ...faixaStore.get(), ...patch })
    rerender()
  }

  const list = nichosStore.get()
  const ranking = list
    .map((n) => ({ n, s: scoreNicho(n, faixaStore.get()) }))
    .filter((x) => x.s !== null)
    .sort((a, b) => (b.s ?? 0) - (a.s ?? 0))

  const badgeConc = (c: string) =>
    c === 'alta'
      ? 'ctd-badge-destructive'
      : c === 'media'
        ? 'ctd-badge-secondary'
        : 'ctd-badge-outline'

  return (
    <div>
      <div className="mb-4">
        <h2 className="ctd-h2">Mapa de nicho e concorrência</h2>
        <p className="ctd-note">
          Avalie nichos e regiões com seus próprios dados levantados. Nenhuma linha vem
          pré-preenchida como pesquisa real.
        </p>
      </div>

      {/* Nichos avaliados */}
      <div className="ctd-card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="ctd-h3">Nichos avaliados</h3>
            <p className="ctd-note m-0">
              Score = potencial − penalidade de concorrência − penalidade de ticket fora da faixa.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="ctd-btn"
            onClick={abrirDialog}
          >
            Adicionar nicho
          </Button>
        </div>
        <div className="ctd-grid ctd-cols-2 gap-3 mb-3">
          <div className="ctd-field">
            <Label htmlFor="faixaMin" className="ctd-field-label">
              Faixa de ticket — mínimo (R$)
            </Label>
            <Input
              id="faixaMin"
              className="ctd-input"
              type="number"
              step={10000}
              autoComplete="off"
              value={String(faixa.min)}
              onChange={(e) => setFaixa({ min: num(e.target.value) || 0 })}
            />
            <div className="ctd-note">Defina a faixa que considera ideal.</div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="faixaMax" className="ctd-field-label">
              Faixa de ticket — máximo (R$)
            </Label>
            <Input
              id="faixaMax"
              className="ctd-input"
              type="number"
              step={10000}
              autoComplete="off"
              value={String(faixa.max)}
              onChange={(e) => setFaixa({ max: num(e.target.value) || 0 })}
            />
            <div className="ctd-note">Tickets fora desta faixa recebem penalidade.</div>
          </div>
        </div>
        <div className="ctd-table-wrap">
          <table className="ctd-table w-full">
            <thead>
              <tr>
                <th>Nicho / segmento</th>
                <th>Bairro / região</th>
                <th className="num">Ticket estimado (R$)</th>
                <th>Concorrência</th>
                <th>Ângulo de oferta observado</th>
                <th className="num">Potencial (1–5)</th>
                <th className="num">Score</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {!list.length ? (
                <tr>
                  <td colSpan={8} className="ctd-note">
                    Nenhum nicho cadastrado. Clique em "Adicionar nicho".
                  </td>
                </tr>
              ) : (
                list.map((n, i) => {
                  const s = scoreNicho(n, faixa)
                  return (
                    <tr key={`${n.nicho}-${i}`}>
                      <td>{n.nicho}</td>
                      <td>{n.regiao}</td>
                      <td className="num">{n.ticket ? fmtBRL(n.ticket) : '—'}</td>
                      <td>
                        <span className={badgeConc(n.concorrencia)}>{n.concorrencia}</span>
                      </td>
                      <td>{n.angulo}</td>
                      <td className="num">{n.potencial || '—'}</td>
                      <td className="num">
                        <strong>{s === null ? '—' : fmtDec(s)}</strong>
                      </td>
                      <td>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover ${n.nicho}`}
                          onClick={() => removerNicho(i)}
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
      </div>

      {/* Ranking */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Ranking por score</h3>
        <p className="ctd-note mb-3">
          Ordenado do maior para o menor score. Linhas sem dados não entram no ranking.
        </p>
        <ol className="flex flex-col gap-2">
          {ranking.length ? (
            ranking.map((x, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 rounded p-2"
                style={{ background: 'rgba(255,255,255,0.03)' }}
              >
                <span>
                  <strong>
                    {i + 1}. {x.n.nicho}
                  </strong>{' '}
                  <span className="ctd-note">· {x.n.regiao}</span>
                </span>
                <span className="ctd-badge-secondary">Score {fmtDec(x.s ?? 0)}</span>
              </li>
            ))
          ) : (
            <li className="ctd-note">Preencha o potencial dos nichos para gerar o ranking.</li>
          )}
        </ol>
      </div>

      {/* Passo a passo — texto verbatim do original */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Como levantar esses dados</h3>
        <p className="ctd-note mb-3">Passo a passo na Biblioteca de Anúncios da Meta.</p>
        <ol className="flex list-decimal flex-col gap-2 pl-[18px] text-sm">
          <li>Acesse a Biblioteca de Anúncios da Meta e selecione o país de interesse.</li>
          <li>Filtre pela categoria de anúncio "Imóveis" para ver apenas anúncios do setor.</li>
          <li>
            Pesquise pelo nome do bairro ou região e observe os anunciantes que aparecem com mais
            frequência.
          </li>
          <li>
            Abra cada anúncio e anote a data de início: anúncios veiculados há mais tempo tendem a
            indicar campanhas que seguem rendendo.
          </li>
          <li>
            Observe o formato do criativo (vídeo, imagem única, carrossel) e registre o gancho da
            oferta usado no texto.
          </li>
          <li>
            Para estimar concorrência, conte quantos anunciantes distintos aparecem para o mesmo
            bairro e tipo de imóvel e classifique como baixa, média ou alta.
          </li>
        </ol>
      </div>

      {/* Táticas — texto verbatim do original */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Táticas de conquista lícita</h3>
        <p className="ctd-note mb-3">
          Estratégias de públicos e posicionamento. Sem citar marca de concorrente.
        </p>
        <div className="ctd-grid ctd-cols-2 gap-3">
          <div className="ctd-tactic-card">
            <strong>Público semelhante a partir da base própria</strong>
            <p className="ctd-note">Use seus leads como semente para encontrar perfis parecidos.</p>
            <div className="when">
              Quando usar: você já tem base de leads com volume suficiente.
            </div>
            <div className="care">
              Cuidado: bases pequenas geram semelhantes com pouca precisão.
            </div>
          </div>
          <div className="ctd-tactic-card">
            <strong>Retargeting de visitantes do site</strong>
            <p className="ctd-note">Impacte quem já visitou a página do empreendimento.</p>
            <div className="when">Quando usar: o pixel está instalado e registrando visitas.</div>
            <div className="care">
              Cuidado: exclua quem já converteu para não desperdiçar verba.
            </div>
          </div>
          <div className="ctd-tactic-card">
            <strong>Geomarketing por raio do empreendimento</strong>
            <p className="ctd-note">Concentre o anúncio em um raio ao redor do imóvel.</p>
            <div className="when">Quando usar: o diferencial é a localização e a proximidade.</div>
            <div className="care">Cuidado: raios muito pequenos limitam o alcance.</div>
          </div>
          <div className="ctd-tactic-card">
            <strong>Anúncio por intenção de bairro e tipo de imóvel</strong>
            <p className="ctd-note">
              Fale diretamente com quem busca um tipo de imóvel em um bairro.
            </p>
            <div className="when">
              Quando usar: a oferta é específica para um perfil de comprador.
            </div>
            <div className="care">Cuidado: mensagens genéricas perdem a relevância.</div>
          </div>
        </div>
      </div>

      {/* Dialog adicionar/editar nicho */}
      <Dialog open={dlgOpen} onOpenChange={setDlgOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Adicionar nicho</DialogTitle>
            <DialogDescription>
              Preencha os dados levantados. Deixe em branco o que ainda não souber.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <div className="ctd-field">
              <Label htmlFor="nNicho" className="ctd-field-label">
                Nicho / segmento
              </Label>
              <Input
                id="nNicho"
                className="ctd-input"
                placeholder="Ex.: Lançamento de apartamentos 2 dorms"
                autoComplete="off"
                value={nForm.nicho}
                onChange={(e) => setNForm({ ...nForm, nicho: e.target.value })}
              />
            </div>
            <div className="ctd-field">
              <Label htmlFor="nRegiao" className="ctd-field-label">
                Bairro / região
              </Label>
              <Input
                id="nRegiao"
                className="ctd-input"
                placeholder="Ex.: Cambuí"
                autoComplete="off"
                value={nForm.regiao}
                onChange={(e) => setNForm({ ...nForm, regiao: e.target.value })}
              />
            </div>
            <div className="ctd-field">
              <Label htmlFor="nTicket" className="ctd-field-label">
                Ticket estimado (R$)
              </Label>
              <Input
                id="nTicket"
                className="ctd-input"
                type="number"
                min={0}
                autoComplete="off"
                value={nForm.ticket}
                onChange={(e) => setNForm({ ...nForm, ticket: e.target.value })}
              />
            </div>
            <div className="ctd-field">
              <Label htmlFor="nConc" className="ctd-field-label">
                Concorrência percebida
              </Label>
              <select
                id="nConc"
                className="ctd-input"
                value={nForm.concorrencia}
                onChange={(e) => setNForm({ ...nForm, concorrencia: e.target.value })}
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div className="ctd-field">
              <Label htmlFor="nAngulo" className="ctd-field-label">
                Ângulo de oferta observado
              </Label>
              <Input
                id="nAngulo"
                className="ctd-input"
                placeholder="Ex.: entrada parcelada"
                autoComplete="off"
                value={nForm.angulo}
                onChange={(e) => setNForm({ ...nForm, angulo: e.target.value })}
              />
            </div>
            <div className="ctd-field">
              <Label htmlFor="nPot" className="ctd-field-label">
                Potencial (1 a 5)
              </Label>
              <Input
                id="nPot"
                className="ctd-input"
                type="number"
                min={1}
                max={5}
                autoComplete="off"
                value={nForm.pot}
                onChange={(e) => setNForm({ ...nForm, pot: e.target.value })}
              />
            </div>
            <div className="ctd-error" role="alert">
              {errNicho}
            </div>
          </div>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setDlgOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" className="ctd-btn" onClick={salvarNicho}>
              Salvar nicho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
