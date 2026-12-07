import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { RefreshCw, Scale, AlertTriangle, CheckCircle2 } from 'lucide-react'

/**
 * Card "Regras vigentes" — lê o REGISTRO ÚNICO DE REGRAS (chaves em app_controls)
 * AO VIVO, pela rota do registry no backend (GET /backend/v1/regras/vigentes).
 * Mostra divergência quando o valor vivo difere do canônico decidido pelo Mauro:
 * Bia conversacional 24h/7d · campanha/régua 8h-18h seg-sáb BRT.
 */

const REGRAS_ENDPOINT = '/backend/v1/regras/vigentes'

interface RegraItem {
  key: string
  value: string
  canonico: string
  divergente: boolean
  existe: boolean
  fonte: string
}

interface RegrasSnapshot {
  bia_window_24h: RegraItem
  campaign_window: RegraItem
  regua_automations_active: RegraItem
  bia_voice_reply_active: RegraItem
  _meta: { generated_at: string }
}

const LABELS: Record<string, string> = {
  bia_window_24h: 'Bia conversacional (porta 24h)',
  campaign_window: 'Janela de campanha/régua',
  regua_automations_active: 'Régua automática',
  bia_voice_reply_active: 'Resposta por voz da Bia',
}

const ORDEM: Array<keyof Omit<RegrasSnapshot, '_meta'>> = [
  'bia_window_24h',
  'campaign_window',
  'regua_automations_active',
  'bia_voice_reply_active',
]

export function RegrasVigentesCard() {
  const [regras, setRegras] = useState<RegrasSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const res = await pb.send<RegrasSnapshot>(REGRAS_ENDPOINT, { method: 'GET' })
      setRegras(res)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const divergentes = regras
    ? ORDEM.filter((k) => regras[k]?.divergente)
    : []

  return (
    <Card className="border-sky-500/30 shadow-sm overflow-hidden bg-gradient-to-b from-sky-50/20 to-background dark:from-sky-950/10">
      <CardHeader className="bg-sky-50/50 dark:bg-sky-950/20 pb-4 border-b border-sky-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg sm:text-xl text-sky-900 dark:text-sky-200">
              <Scale className="w-5 h-5 text-sky-600 shrink-0" />
              Regras vigentes
            </CardTitle>
            <CardDescription className="mt-1 text-xs sm:text-sm text-sky-800/80 dark:text-sky-300/80">
              Lido ao vivo do registro único (app_controls) — o mesmo valor que os hooks usam neste
              instante. Se algo divergir do canônico, o badge aparece aqui.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0 border-sky-300 text-sky-800 hover:bg-sky-100 dark:text-sky-200 dark:hover:bg-sky-900/40"
            onClick={carregar}
            disabled={loading}
          >
            <RefreshCw className={'w-4 h-4 mr-1.5' + (loading ? ' animate-spin' : '')} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-4 p-3 sm:p-6 space-y-2">
        {loading && !regras ? (
          <div className="space-y-2">
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine />
          </div>
        ) : erro ? (
          <div className="flex items-start gap-2 p-2.5 rounded-md bg-destructive/10 border border-destructive/30 text-xs text-destructive">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Não foi possível ler o registro de regras agora ({erro}). Tente atualizar.
            </p>
          </div>
        ) : regras ? (
          <>
            {divergentes.length > 0 && (
              <div className="flex items-start gap-2 p-2.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 mb-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Divergência:</strong> {divergentes.length} regra(s) está(ão) com valor
                  vivo diferente do canônico decidido pelo Mauro. Corrija no banco (app_controls) —
                  os hooks leem o valor vivo.
                </p>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {ORDEM.map((k) => {
                const item = regras[k]
                if (!item) return null
                return (
                  <div
                    key={k}
                    className="flex items-start justify-between gap-3 rounded-md border bg-background p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">
                        {LABELS[k] || item.key}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 break-words">
                        {item.value}
                        {!item.existe && (
                          <span className="ml-1 italic">(chave ausente — fallback ativo)</span>
                        )}
                      </p>
                    </div>
                    {item.divergente ? (
                      <Badge
                        variant="outline"
                        className="shrink-0 border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 text-[11px] gap-1"
                      >
                        <AlertTriangle className="w-3 h-3" /> divergente
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="shrink-0 border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 text-[11px] gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> conforme
                      </Badge>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="text-[11px] text-muted-foreground pt-1">
              Canônico: Bia 24h/7d · campanha 8h-18h seg-sáb BRT. Leitura de{' '}
              {new Date(regras._meta?.generated_at || Date.now()).toLocaleString('pt-BR')}.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}

function SkeletonLine() {
  return <div className="h-10 rounded-md bg-muted animate-pulse" aria-hidden="true" />
}
