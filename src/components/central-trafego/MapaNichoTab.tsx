import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Trash2, Plus, Award, Info } from 'lucide-react'
import { useId } from 'react'
import {
  type Nicho,
  type CentralTrafegoApi,
  brl,
  calcularScore,
  penalidadeConcorrencia,
  penalidadeTicket,
} from '@/hooks/use-central-trafego'

const CONCORRENCIA_LABEL: Record<Nicho['concorrencia'], string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
}

interface Props {
  api: CentralTrafegoApi
  formNicho: Omit<Nicho, 'id'> & { potencial: string }
  setFormNicho: (patch: Partial<Omit<Nicho, 'id'> & { potencial: string }>) => void
  onSalvarNicho: () => void
}

const MapaNichoTab = ({ api, formNicho, setFormNicho, onSalvarNicho }: Props) => {
  const uid = useId()
  const { data, setFaixa, nichosComScore, ranking } = api

  const ticketFora = (t: number) => t < data.faixaMin || t > data.faixaMax

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Faixa de ticket ideal</h2>
          </CardTitle>
          <CardDescription>
            Defina a faixa que considera ideal.
            <br />
            Tickets fora desta faixa recebem penalidade.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${uid}-faixa-min`}>Faixa de ticket — mínimo (R$)</Label>
            <Input
              id={`${uid}-faixa-min`}
              name="faixaMin"
              inputMode="numeric"
              autoComplete="off"
              value={data.faixaMin || ''}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '')
                setFaixa(digits ? Number(digits) : 0, data.faixaMax)
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${uid}-faixa-max`}>Faixa de ticket — máximo (R$)</Label>
            <Input
              id={`${uid}-faixa-max`}
              name="faixaMax"
              inputMode="numeric"
              autoComplete="off"
              value={data.faixaMax || ''}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '')
                setFaixa(data.faixaMin, digits ? Number(digits) : 0)
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Nichos e regiões levantados</h2>
          </CardTitle>
          <CardDescription>
            Avalie nichos e regiões com seus próprios dados levantados. Nenhuma linha vem
            pré-preenchida como pesquisa real.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-dashed p-4 space-y-3">
            <p className="text-sm font-medium">Adicionar nicho</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor={`${uid}-nicho`}>Nicho / segmento</Label>
                <Input
                  id={`${uid}-nicho`}
                  name="nicho"
                  autoComplete="off"
                  placeholder="Ex.: apartamento compacto"
                  value={formNicho.nicho}
                  onChange={(e) => setFormNicho({ nicho: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${uid}-bairro`}>Bairro / região</Label>
                <Input
                  id={`${uid}-bairro`}
                  name="bairro"
                  autoComplete="off"
                  placeholder="Ex.: Agronômica"
                  value={formNicho.bairro}
                  onChange={(e) => setFormNicho({ bairro: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${uid}-ticket`}>Ticket estimado (R$)</Label>
                <Input
                  id={`${uid}-ticket`}
                  name="ticket"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={formNicho.ticket || ''}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '')
                    setFormNicho({ ticket: digits ? Number(digits) : 0 })
                  }}
                />
                {formNicho.ticket > 0 && (
                  <p className="text-xs text-muted-foreground">{brl(formNicho.ticket)}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${uid}-conc`}>Concorrência</Label>
                <Select
                  name="concorrencia"
                  value={formNicho.concorrencia}
                  onValueChange={(v) => setFormNicho({ concorrencia: v as Nicho['concorrencia'] })}
                >
                  <SelectTrigger id={`${uid}-conc`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="baixa">Baixa</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${uid}-angulo`}>Ângulo de oferta observado</Label>
                <Input
                  id={`${uid}-angulo`}
                  name="angulo"
                  autoComplete="off"
                  placeholder="Ex.: entrada facilitada"
                  value={formNicho.angulo}
                  onChange={(e) => setFormNicho({ angulo: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${uid}-potencial`}>Potencial (1–5)</Label>
                <Input
                  id={`${uid}-potencial`}
                  name="potencial"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="1 a 5"
                  value={formNicho.potencial}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 1)
                    setFormNicho({ potencial: digits })
                  }}
                />
              </div>
              <div className="flex items-end">
                <Button type="button" className="w-full gap-2" onClick={onSalvarNicho}>
                  <Plus className="h-4 w-4" /> Adicionar nicho
                </Button>
              </div>
            </div>
          </div>

          {nichosComScore.length === 0 ? (
            <p className="rounded-md bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhum nicho cadastrado. Clique em &quot;Adicionar nicho&quot;.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Nicho / segmento</TableHead>
                    <TableHead scope="col">Bairro / região</TableHead>
                    <TableHead scope="col">Ticket estimado (R$)</TableHead>
                    <TableHead scope="col">Concorrência</TableHead>
                    <TableHead scope="col">Ângulo de oferta observado</TableHead>
                    <TableHead scope="col">Potencial (1–5)</TableHead>
                    <TableHead scope="col">Score</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {nichosComScore.map((n) => (
                    <TableRow key={n.id}>
                      <TableCell className="font-medium">{n.nicho || '—'}</TableCell>
                      <TableCell>{n.bairro || '—'}</TableCell>
                      <TableCell>
                        <span
                          className={ticketFora(n.ticket) ? 'font-semibold text-amber-700' : ''}
                        >
                          {brl(n.ticket)}
                        </span>
                      </TableCell>
                      <TableCell>{CONCORRENCIA_LABEL[n.concorrencia]}</TableCell>
                      <TableCell className="max-w-[220px] whitespace-normal">
                        {n.angulo || '—'}
                      </TableCell>
                      <TableCell>{n.potencial}</TableCell>
                      <TableCell>
                        <span className="font-mono font-semibold">{n.score.toFixed(1)}</span>
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({n.potencial} − {penalidadeConcorrencia(n.concorrencia).toFixed(1)} −{' '}
                          {penalidadeTicket(n.ticket, data.faixaMin, data.faixaMax).toFixed(1)})
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover nicho ${n.nicho || n.bairro || ''}`}
                          onClick={() => api.removeNicho(n.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Fórmula do score</h2>
          </CardTitle>
          <CardDescription>
            Score = potencial − penalidade de concorrência − penalidade de ticket fora da faixa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul role="list" className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Potencial vai de 1 a 5 (você atribui ao cadastrar ou editar).</li>
            <li>
              Concorrência baixa, média ou alta gera penalidade crescente (0, 0,5 e 1 ponto
              respectivamente).
            </li>
            <li>
              Ticket fora da faixa definida acima gera penalidade de 1 ponto (dentro da faixa,
              penalidade 0).
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2>Ranking por score</h2>
          </CardTitle>
          <CardDescription>
            Ordenado do maior para o menor score. Linhas sem dados não entram no ranking.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ranking.length === 0 ? (
            <p className="rounded-md bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Preencha o potencial dos nichos para gerar o ranking.
            </p>
          ) : (
            <ol role="list" className="space-y-2">
              {ranking.map((n, i) => (
                <li
                  key={n.id}
                  className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {i + 1}º
                    </span>
                    <span>
                      <span className="font-medium">{n.nicho || 'Nicho sem nome'}</span>
                      {n.bairro && <span className="text-muted-foreground"> · {n.bairro}</span>}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="hidden text-muted-foreground sm:inline">{brl(n.ticket)}</span>
                    <span className="font-mono font-semibold">{n.score.toFixed(1)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {ranking.length !== nichosComScore.length && ranking.length > 0 && (
            <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
              {nichosComScore.length - ranking.length} linha(s) sem potencial preenchido ficaram
              fora do ranking.
            </p>
          )}
          {ranking.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Faixa considerada: {brl(data.faixaMin)} a {brl(data.faixaMax)}.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default MapaNichoTab
