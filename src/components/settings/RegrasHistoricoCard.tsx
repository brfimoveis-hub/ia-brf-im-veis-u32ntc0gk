import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertTriangle, History, RefreshCw } from 'lucide-react'
import { formatDateTimeBr } from '@/lib/datetime-br'
import { LABELS as LABELS_VIGENTES } from '@/components/settings/RegrasVigentesCard'

/**
 * Card "Histórico de alterações de regras" — lê app_controls_history
 * (coleção com listRule autenticada; escrita só pelo backend, hook
 * pocketbase/hooks/app_controls_history.js). Mostra as últimas 30 mudanças,
 * mais recentes primeiro: regra, valor antigo → novo, data/hora pt-BR e origem.
 */

const LABELS: Record<string, string> = {
  ...LABELS_VIGENTES,
  regua_daily_cap: 'Teto diário da régua',
  ebook_continuous_mode: 'Modo contínuo de e-book',
  convite_vistage: 'Convite Vistage',
}

const SOURCE_META: Record<string, { label: string; className: string }> = {
  painel: {
    label: 'Painel',
    className:
      'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
  manual: {
    label: 'Banco (manual)',
    className: 'border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  },
  hook: {
    label: 'Hook',
    className: 'border-sky-400 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
  },
  migration: {
    label: 'Migration',
    className:
      'border-violet-400 bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200',
  },
  criação: {
    label: 'Criação da regra',
    className: 'border-muted-foreground/30 bg-muted text-muted-foreground',
  },
}

interface DiffCampo {
  campo: string
  antigo?: unknown
  novo?: unknown
}

interface HistItem {
  id: string
  rule_key: string
  old_value: string
  new_value: string
  source: string
  changed_by: string
  created: string
}

function parseDiffs(raw: string | undefined): DiffCampo[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function formatValor(campo: string, v: unknown): string {
  if (campo === 'is_active') {
    if (v === null || v === undefined) return '—'
    return v === true || v === 'true' ? 'Ativa' : 'Inativa'
  }
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>
    if (typeof obj.start_hour === 'number' && typeof obj.end_hour === 'number') {
      return `${obj.start_hour}h–${obj.end_hour}h`
    }
    if (typeof obj.janela === 'string') return obj.janela
    const txt = JSON.stringify(obj)
    return txt.length > 60 ? txt.slice(0, 57) + '…' : txt
  }
  const txt = String(v)
  return txt.length > 60 ? txt.slice(0, 57) + '…' : txt
}

const CAMPO_LABEL: Record<string, string> = {
  is_active: 'ativo',
  metadata: 'configuração',
  description: 'descrição',
}

export function RegrasHistoricoCard() {
  const [itens, setItens] = useState<HistItem[] | null>(null)
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setErro(null)
    try {
      const res = await pb
        .collection('app_controls_history')
        .getList<HistItem>(1, 30, { sort: '-created' })
      setItens(res.items)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  // Nomes dos autores (quando changed_by é id de usuário autenticado).
  useEffect(() => {
    let alive = true
    pb.collection('users')
      .getFullList({ fields: 'id,name' })
      .then((users) => {
        if (!alive) return
        const map: Record<string, string> = {}
        for (const u of users) {
          if (u.name) map[u.id] = u.name
        }
        setNomes(map)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <Card className="border-slate-500/30 shadow-sm overflow-hidden bg-gradient-to-b from-slate-50/20 to-background dark:from-slate-950/10">
      <CardHeader className="bg-slate-50/50 dark:bg-slate-950/20 pb-4 border-b border-slate-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg sm:text-xl text-slate-900 dark:text-slate-200">
              <History className="w-5 h-5 text-slate-600 shrink-0" />
              Histórico de alterações de regras
            </CardTitle>
            <CardDescription className="mt-1 text-xs sm:text-sm text-slate-800/80 dark:text-slate-300/80">
              Toda mudança no registro único (app_controls) fica registrada — venha do painel, do
              banco ou de uma migration. Mudanças sem diferença real de valor não geram registro.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0 border-slate-300 text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900/40"
            onClick={carregar}
            disabled={loading}
          >
            <RefreshCw className={'w-4 h-4 mr-1.5' + (loading ? ' animate-spin' : '')} />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-4 p-3 sm:p-6">
        {loading && !itens ? (
          <div className="space-y-2">
            <div className="h-10 rounded-md bg-muted animate-pulse" aria-hidden="true" />
            <div className="h-10 rounded-md bg-muted animate-pulse" aria-hidden="true" />
            <div className="h-10 rounded-md bg-muted animate-pulse" aria-hidden="true" />
          </div>
        ) : erro ? (
          <div
            className="flex items-start gap-2 p-2.5 rounded-md bg-destructive/10 border border-destructive/30 text-xs text-destructive"
            role="status"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Não foi possível ler o histórico agora ({erro}). Tente atualizar.
            </p>
          </div>
        ) : !itens || itens.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Nenhuma alteração registrada ainda — o histórico começa a ser gravado a partir da
            próxima mudança de regra.
          </p>
        ) : (
          <ol className="divide-y rounded-lg border bg-card overflow-hidden">
            {itens.map((item) => {
              const antigos = parseDiffs(item.old_value)
              const novos = parseDiffs(item.new_value)
              const linhas = antigos.map((a, i) => ({
                campo: a.campo,
                antigo: formatValor(a.campo, a.antigo),
                novo: formatValor(a.campo, novos[i]?.novo),
              }))
              if (linhas.length === 0) {
                linhas.push({ campo: 'is_active', antigo: '—', novo: '—' })
              }
              const sourceMeta = SOURCE_META[item.source] || SOURCE_META.manual
              return (
                <li
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground">
                      {LABELS[item.rule_key] || item.rule_key}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 break-words">
                      {linhas.map((l, i) => (
                        <span key={i} className="mr-3 inline-block">
                          <span className="text-muted-foreground/70">
                            {CAMPO_LABEL[l.campo] || l.campo}:{' '}
                          </span>
                          <span className="line-through decoration-destructive/60">{l.antigo}</span>
                          {' → '}
                          <span className="font-medium text-foreground">{l.novo}</span>
                        </span>
                      ))}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 sm:flex-col sm:items-end sm:gap-1">
                    <Badge
                      variant="outline"
                      className={'text-[11px] gap-1 ' + sourceMeta.className}
                    >
                      {sourceMeta.label}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatDateTimeBr(item.created)}
                    </span>
                    {item.changed_by ? (
                      <span className="text-[11px] text-muted-foreground/70 whitespace-nowrap">
                        por {nomes[item.changed_by] || item.changed_by.slice(0, 8)}
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
