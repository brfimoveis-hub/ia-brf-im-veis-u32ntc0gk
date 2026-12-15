import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Building2, Layers, MessageSquare, Target, Users } from 'lucide-react'
import { type CentralTrafegoApi, brl } from '@/hooks/use-central-trafego'
import type { Nicho } from '@/hooks/use-central-trafego'

const CONCORRENCIA_LABEL: Record<Nicho['concorrencia'], string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
}

interface Props {
  api: CentralTrafegoApi
  onIrPara: (tab: string) => void
}

const PainelTab = ({ api, onIrPara }: Props) => {
  const { data } = api
  const d = data.diagnostico

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="h-4 w-4" aria-hidden="true" /> Nichos cadastrados
            </div>
            <p className="mt-2 text-2xl font-bold">{data.nichos.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Target className="h-4 w-4" aria-hidden="true" /> Ticket médio dos nichos
            </div>
            <p className="mt-2 text-2xl font-bold">
              {data.nichos.length
                ? brl(data.nichos.reduce((acc, n) => acc + n.ticket, 0) / data.nichos.length)
                : '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Layers className="h-4 w-4" aria-hidden="true" /> Investimento informado
            </div>
            <p className="mt-2 text-2xl font-bold">{brl(d.investimentoMensal)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" aria-hidden="true" /> Leads informados / mês
            </div>
            <p className="mt-2 text-2xl font-bold">{d.leadsMes || '—'}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Visão geral</h2>
          </CardTitle>
          <CardDescription>
            Dados inseridos por você, salvos no navegador. Preencha cada bloco pelo menu abaixo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Diagnóstico de campanha
              </p>
              <p className="mt-1 text-sm">
                {d.empreendimento || <span className="text-muted-foreground">não preenchido</span>}
              </p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Mapa de nicho
              </p>
              <p className="mt-1 text-sm">
                {data.nichos.length > 0 ? (
                  <>
                    {data.nichos.length} nicho(s) · faixa {brl(data.faixaMin)} –{' '}
                    {brl(data.faixaMax)}
                  </>
                ) : (
                  <span className="text-muted-foreground">nenhum nicho cadastrado</span>
                )}
              </p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Gerador de copy
              </p>
              <p className="mt-1 text-sm">
                {data.copy.empreendimento ? (
                  data.copy.empreendimento
                ) : (
                  <span className="text-muted-foreground">não preenchido</span>
                )}
              </p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Plano de estrutura
              </p>
              <p className="mt-1 text-sm">
                {data.estrutura.nomeCampanha ? (
                  data.estrutura.nomeCampanha
                ) : (
                  <span className="text-muted-foreground">não preenchido</span>
                )}
              </p>
            </div>
          </div>
          {data.nichos.length > 0 && (
            <div className="rounded-md border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Nichos e concorrência
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {data.nichos.map((n) => (
                  <Badge key={n.id} variant="secondary" className="gap-1">
                    {n.nicho || 'Nicho'}
                    {n.bairro ? ` · ${n.bairro}` : ''} · {CONCORRENCIA_LABEL[n.concorrencia]}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2>Acesso rápido aos blocos</h2>
          </CardTitle>
          <CardDescription>Comece por onde a operação está parada.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => onIrPara('diagnostico')}>
            Diagnóstico de campanha
          </Button>
          <Button type="button" variant="outline" onClick={() => onIrPara('nicho')}>
            Mapa de nicho e concorrência
          </Button>
          <Button type="button" variant="outline" onClick={() => onIrPara('copy')}>
            Gerador de copy
          </Button>
          <Button type="button" variant="outline" onClick={() => onIrPara('estrutura')}>
            Plano de estrutura
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default PainelTab
