import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Bot, CheckCircle2, RefreshCw, Power, XCircle } from 'lucide-react'

/**
 * Agentes — Especialidades & Conexões
 * ----------------------------------------------------------------------------
 * Leitura AO VIVO da coleção bia_agentes (regra list/view pública do banco):
 * cada agente AG-1..AG-7 com nicho, especialidades de marketing atribuídas
 * (campos marketing_especialidades / marketing_atribuido_em, gravados pela
 * migration 1766400010) e o status da conexão (ativo/inativo — campo status).
 * Somente leitura: nada aqui altera dados. Sem valores mockados.
 */

const ESPECIALIDADE_LABELS: Record<string, string> = {
  lancamentos: 'Lançamentos',
  agenda_posts: 'Agenda de Posts',
  estatisticas_anuncios: 'Estatísticas de Anúncios',
  trafego_imobiliario: 'Central de Tráfego Imobiliário',
  clientes: 'Clientes (CRM)',
  email_marketing: 'E-mail Marketing',
  remarketing: 'Remarketing',
  conexoes: 'Conexões (Meta / Uazapi)',
}

interface AgenteBia {
  id: string
  codigo: string
  nome: string
  nicho: string
  status: 'ativo' | 'inativo' | string
  ordem: number
  marketing_especialidades?: string[] | string | null
  marketing_atribuido_em?: string | null
}

function parseEspecialidades(valor: AgenteBia['marketing_especialidades']): string[] {
  if (Array.isArray(valor)) return valor.filter(Boolean)
  if (typeof valor === 'string' && valor.trim() !== '') {
    try {
      const parsed = JSON.parse(valor)
      if (Array.isArray(parsed)) return parsed.filter(Boolean)
    } catch {
      // json vazio ou corrompido: sem especialidade exibida
    }
  }
  return []
}

export function AgentesEspecialidadesCard() {
  const [agentes, setAgentes] = useState<AgenteBia[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const res = await pb.collection('bia_agentes').getList<AgenteBia>(1, 50, {
        sort: 'ordem',
        fields: 'id,codigo,nome,nicho,status,ordem,marketing_especialidades,marketing_atribuido_em',
      })
      setAgentes(res.items)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar agentes do banco')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const conectados = agentes.filter((a) => a.status === 'ativo').length

  return (
    <Card className="border-violet-500/30 shadow-sm overflow-hidden bg-gradient-to-b from-violet-50/20 to-background dark:from-violet-950/10">
      <CardHeader className="bg-violet-50/50 dark:bg-violet-950/20 pb-4 border-b border-violet-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2 text-lg sm:text-xl text-violet-900 dark:text-violet-200">
                <Bot className="w-5 h-5 text-violet-600 shrink-0" />
                Agentes — Especialidades &amp; Conexões
              </CardTitle>
              {!loading && agentes.length > 0 && (
                <Badge
                  variant="outline"
                  className="bg-violet-100 text-violet-800 dark:bg-violet-950 border-violet-300 text-[11px]"
                >
                  {conectados} de {agentes.length} conexões ativas
                </Badge>
              )}
            </div>
            <CardDescription className="mt-1 text-xs sm:text-sm text-violet-800/80 dark:text-violet-300/80">
              Equipe de 7 agentes da Bia: o nicho de cada um e as especialidades de marketing
              atribuídas (lançamentos, agenda de posts, estatísticas de anúncios, central de tráfego
              imobiliário, clientes, e-mail marketing, remarketing e conexões). Status lido ao vivo
              do banco (coleção bia_agentes).
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="border-violet-300 text-violet-800 hover:bg-violet-100 dark:hover:bg-violet-950 shrink-0 w-full sm:w-auto"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-4 p-3 sm:p-6">
        {loading ? (
          <div className="space-y-2 py-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : erro ? (
          <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-xs text-destructive">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Erro ao ler bia_agentes</p>
              <p className="mt-0.5 text-muted-foreground">{erro}</p>
            </div>
          </div>
        ) : agentes.length === 0 ? (
          <div className="text-center py-6 border-2 border-dashed rounded-lg bg-muted/10">
            <Bot className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">Nenhum agente cadastrado ainda.</p>
          </div>
        ) : (
          <div className="divide-y rounded-lg border bg-card overflow-hidden">
            {agentes.map((agente) => {
              const especialidades = parseEspecialidades(agente.marketing_especialidades)
              const ativo = agente.status === 'ativo'
              return (
                <div
                  key={agente.id}
                  className="p-3.5 sm:p-4 flex flex-col gap-2.5 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300">
                          {agente.codigo}
                        </span>
                        <span className="font-semibold text-sm text-foreground">{agente.nome}</span>
                      </div>
                      {agente.nicho && (
                        <p className="text-xs text-muted-foreground leading-relaxed mt-1 line-clamp-2">
                          {agente.nicho}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={ativo ? 'default' : 'secondary'}
                      className={`shrink-0 gap-1.5 text-[11px] h-6 self-start ${
                        ativo ? 'bg-emerald-600 hover:bg-emerald-600' : 'bg-muted-foreground/30'
                      }`}
                      aria-label={`Conexão do agente ${agente.codigo}: ${ativo ? 'ativa' : 'inativa'}`}
                    >
                      <Power className="w-3 h-3" />
                      {ativo ? 'Conectado' : 'Desconectado'}
                    </Badge>
                  </div>
                  <div className="flex items-start gap-2 flex-wrap">
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground mt-1 shrink-0">
                      Especialidades:
                    </span>
                    {especialidades.length === 0 ? (
                      <span className="text-xs italic text-muted-foreground">
                        nenhuma de marketing (foco na conversa com o cliente)
                      </span>
                    ) : (
                      especialidades.map((esp) => (
                        <Badge
                          key={esp}
                          variant="outline"
                          className="text-[10px] h-5 bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800 text-violet-800 dark:text-violet-200"
                        >
                          {ESPECIALIDADE_LABELS[esp] || esp}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="flex items-start gap-2 p-2.5 rounded-md bg-muted/40 border border-border/50 text-xs text-muted-foreground">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <p className="leading-relaxed">
            Atribuição gravada no banco (coleção bia_agentes, migration 1766400010) e sobrevive a
            deploy. Conexão ativa = agente participando do atendimento; desconectado = agente
            definido, porém desligado no orquestrador.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
