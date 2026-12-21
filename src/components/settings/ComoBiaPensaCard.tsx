import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { AlertCircle, Brain, Eye, MessageSquare, RefreshCw, Send } from 'lucide-react'
import { formatDateTimeBr } from '@/lib/datetime-br'
import {
  getBiaTrilha,
  parseTrilhaPayload,
  type BiaTrilhaPayload,
  type BiaTrilhaLog,
} from '@/services/bia_trilha'

/**
 * Como a Bia pensa — card SOMENTE LEITURA em /settings/ai.
 * ----------------------------------------------------------------------------
 * Mostra as últimas mensagens processadas pela Bia com o trilho por agente
 * (AG-1 mensagem → AG-2 foco → AG-3 estoque → AG-4 dados do imóvel →
 * AG-BASE institucional → AG-7 financiamento → AG-6 promessa de retorno →
 * resposta enviada). Fonte: system_logs type=bia_trilha gravados pelo motor
 * (ai_auto_reply.js). Agente sem atuação aparece como "não atuou".
 * Leitura limitada (getList 1 página, ~10 registros, filtro por data) —
 * nunca varre a coleção inteira (lição do incidente dos 6.000 clientes).
 */

const TRILHO: { key: keyof BiaTrilhaPayload['trilha']; agente: string; papel: string }[] = [
  { key: 'ag1', agente: 'AG-1', papel: 'Mensagem recebida / classificação' },
  { key: 'ag2', agente: 'AG-2', papel: 'Contexto / imóvel em foco' },
  { key: 'ag3', agente: 'AG-3', papel: 'Imóveis trazidos do portfólio' },
  { key: 'ag4', agente: 'AG-4', papel: 'Dados do imóvel' },
  { key: 'ag_base', agente: 'AG-BASE', papel: 'Consulta institucional' },
  { key: 'ag7', agente: 'AG-7', papel: 'Financiamento / classificação do lead' },
  { key: 'ag6', agente: 'AG-6', papel: 'Promessa de retorno / aviso ao dono' },
]

export function ComoBiaPensaCard() {
  const [logs, setLogs] = useState<BiaTrilhaLog[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const res = await getBiaTrilha(10)
      setLogs(res)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar o trilho da Bia')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card className="border-sky-500/30 shadow-sm overflow-hidden bg-gradient-to-b from-sky-50/20 to-background dark:from-sky-950/10">
      <CardHeader className="bg-sky-50/50 dark:bg-sky-950/20 pb-4 border-b border-sky-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2 text-lg sm:text-xl text-sky-900 dark:text-sky-200">
                <Brain className="w-5 h-5 text-sky-600 shrink-0" />
                Como a Bia pensa
              </CardTitle>
              {!loading && !erro && logs.length > 0 && (
                <Badge
                  variant="outline"
                  className="bg-sky-100 text-sky-800 dark:bg-sky-950 border-sky-300 text-[11px]"
                >
                  últimas {logs.length} mensagens processadas
                </Badge>
              )}
            </div>
            <CardDescription className="mt-1 text-xs sm:text-sm text-sky-800/80 dark:text-sky-300/80">
              Trilho das últimas mensagens processadas pela Bia: a mensagem do cliente, a
              contribuição de cada agente (AG-1 a AG-7 e AG-BASE) e a resposta enviada. Somente
              leitura — agente que não atuou na mensagem aparece como “não atuou”.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="border-sky-300 text-sky-800 hover:bg-sky-100 dark:hover:bg-sky-950 shrink-0 w-full sm:w-auto"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4 p-3 sm:p-6">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-live="polite">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-lg border border-sky-200/60 p-4 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-full max-w-md" />
                <Skeleton className="h-4 w-64" />
              </div>
            ))}
          </div>
        ) : erro ? (
          <div className="flex flex-col items-center justify-center py-8 text-center rounded-lg border border-dashed border-destructive/40">
            <AlertCircle className="h-8 w-8 text-destructive mb-2" aria-hidden="true" />
            <p className="text-sm font-medium">Não foi possível carregar o trilho agora.</p>
            <p className="text-xs text-muted-foreground mb-3 max-w-sm break-words">{erro}</p>
            <Button size="sm" variant="outline" onClick={load}>
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Tentar de novo
            </Button>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center rounded-lg border border-dashed border-sky-300/60">
            <Eye className="h-8 w-8 text-sky-400 mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-sky-900 dark:text-sky-200">
              Nenhuma mensagem processada ainda
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Assim que a Bia responder a uma conversa no WhatsApp, o trilho de cada agente aparece
              aqui automaticamente.
            </p>
          </div>
        ) : (
          <ol className="space-y-4">
            {logs.map((log) => {
              const p = parseTrilhaPayload(log.payload)
              return (
                <li key={log.id} className="rounded-lg border border-sky-200/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {p.cliente || 'Cliente'}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDateTimeBr(log.created)}
                    </span>
                  </div>
                  <p className="text-sm rounded-md bg-muted/60 px-3 py-2 whitespace-pre-wrap break-words">
                    “{p.mensagem_cliente || '—'}”
                  </p>
                  <ul className="space-y-1.5">
                    {TRILHO.map((step) => {
                      const txt = (p.trilha?.[step.key] || '').trim()
                      return (
                        <li key={step.key} className="flex items-start gap-2 text-xs">
                          <Badge
                            variant="outline"
                            className={`shrink-0 text-[10px] px-1.5 py-0 ${
                              txt ? 'border-sky-300 text-sky-800 dark:text-sky-300' : 'opacity-50'
                            }`}
                          >
                            {step.agente}
                          </Badge>
                          <span className="min-w-0">
                            {txt ? (
                              <>
                                <span className="text-muted-foreground">{step.papel}: </span>
                                <span className="break-words">{txt}</span>
                              </>
                            ) : (
                              <span className="italic text-muted-foreground/70">não atuou</span>
                            )}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {p.resposta && (
                    <p className="text-sm flex items-start gap-2 rounded-md border border-sky-200/60 bg-sky-50/40 dark:bg-sky-950/20 px-3 py-2 whitespace-pre-wrap break-words">
                      <Send
                        className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-600"
                        aria-hidden="true"
                      />
                      <span>{p.resposta}</span>
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
