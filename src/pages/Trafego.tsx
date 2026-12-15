// Central de Tráfego Imobiliário — rota /trafego.
// Portagem fiel do HTML anexado ("Central de Tráfego Imobiliário-28b2a.html"):
// 5 abas, persistência só no navegador (chaves "ctd-*"), nenhum dado externo.
import { useCallback, useEffect, useState } from 'react'
import '@/components/trafego/trafego.css'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import PainelTab from '@/components/trafego/PainelTab'
import DiagnosticoTab from '@/components/trafego/DiagnosticoTab'
import NichoTab from '@/components/trafego/NichoTab'
import CopyTab from '@/components/trafego/CopyTab'
import PlanoTab from '@/components/trafego/PlanoTab'
import { downloadText } from '@/lib/trafego-core'
import {
  abaStore,
  campanhasStore,
  cfgStore,
  clearAllCtdData,
  faixaStore,
  nichosStore,
  notasStore,
} from '@/lib/trafego-store'
import { buildReportText } from '@/lib/trafego-report'

const TABS = [
  { id: 'painel', label: '1 · Painel' },
  { id: 'diagnostico', label: '2 · Diagnóstico de campanha' },
  { id: 'nicho', label: '3 · Mapa de nicho e concorrência' },
  { id: 'copy', label: '4 · Gerador de copy' },
  { id: 'plano', label: '5 · Plano de estrutura' },
] as const

type TabId = (typeof TABS)[number]['id']

export default function TrafegoPage() {
  const { toast } = useToast()
  const [aba, setAba] = useState<TabId>(() => (abaStore.get() as TabId) || 'painel')
  const [dlgLimpar, setDlgLimpar] = useState(false)

  const notificar = useCallback(
    (message: string, variant: 'default' | 'destructive' = 'default') => {
      toast({ description: message, variant })
    },
    [toast],
  )

  const exportarRelatorio = useCallback(() => {
    const txt = buildReportText({
      config: cfgStore.get(),
      campanhas: campanhasStore.get(),
      nichos: nichosStore.get(),
      faixa: faixaStore.get(),
      anotacoes: notasStore.get(),
    })
    downloadText('relatorio-trafego-imobiliario.txt', txt)
    notificar('Relatório exportado.')
  }, [notificar])

  const limparTudo = useCallback(() => {
    clearAllCtdData()
    setDlgLimpar(false)
    notificar('Todos os dados foram apagados.')
    // Recarrega para refletir o estado vazio em todas as abas, como no original.
    setTimeout(() => window.location.reload(), 600)
  }, [notificar])

  function selecionarAba(id: TabId) {
    setAba(id)
    abaStore.set(id)
  }

  // PainelTab edita a config direto na store; este evento re-renderiza a página.
  useEffect(() => {
    const handler = () => setAba((a) => a)
    window.addEventListener('ctd-dados-mudaram', handler)
    return () => window.removeEventListener('ctd-dados-mudaram', handler)
  }, [])

  return (
    <div className="ctd-root space-y-4 p-4 md:p-6">
      {/* Cabeçalho da central */}
      <div
        className="flex flex-wrap items-start justify-between gap-3 border-b pb-4"
        style={{ borderColor: 'var(--ctd-border)' }}
      >
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-bold"
            style={{ background: 'var(--ctd-accent)', color: 'var(--ctd-accent-contrast)' }}
            aria-hidden="true"
          >
            CT
          </div>
          <div>
            <span className="ctd-eyebrow">Tráfego pago • Meta Ads</span>
            <h1 className="mt-1 text-xl font-bold m-0">Central de Tráfego Imobiliário</h1>
            <p className="ctd-note m-0">
              Painel de decisão para gestores de tráfego de imóveis. Dados inseridos por você,
              salvos no navegador.
            </p>
          </div>
        </div>
        <div className="ctd-no-print flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportarRelatorio}>
            Exportar relatório
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            Imprimir / PDF
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDlgLimpar(true)}>
            Limpar tudo
          </Button>
        </div>
      </div>

      {/* Abas */}
      <nav className="ctd-no-print ctd-tabs" role="tablist" aria-label="Seções da central">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            className="ctd-tab-btn"
            aria-selected={aba === t.id}
            aria-controls={`ctd-panel-${t.id}`}
            id={`ctd-tab-${t.id}`}
            tabIndex={aba === t.id ? 0 : -1}
            onClick={() => selecionarAba(t.id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
              e.preventDefault()
              const idx = TABS.findIndex((x) => x.id === aba)
              const next =
                TABS[(idx + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length]
              selecionarAba(next.id)
              document.getElementById(`ctd-tab-${next.id}`)?.focus()
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Painéis */}
      {TABS.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`ctd-panel-${t.id}`}
          aria-labelledby={`ctd-tab-${t.id}`}
          hidden={aba !== t.id}
          tabIndex={0}
        >
          {aba === t.id && (
            <>
              {t.id === 'painel' && <PainelTab />}
              {t.id === 'diagnostico' && <DiagnosticoTab notificar={notificar} />}
              {t.id === 'nicho' && <NichoTab notificar={notificar} />}
              {t.id === 'copy' && <CopyTab notificar={notificar} />}
              {t.id === 'plano' && <PlanoTab />}
            </>
          )}
        </div>
      ))}

      <p className="ctd-note pt-2 text-center">
        Central de Tráfego Imobiliário • Dados e cálculos ficam apenas no seu navegador.
      </p>

      <Dialog open={dlgLimpar} onOpenChange={setDlgLimpar}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Limpar tudo?</DialogTitle>
            <DialogDescription>
              Todos os dados desta central serão apagados do navegador. Esta ação não pode ser
              desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDlgLimpar(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={limparTudo}>
              Sim, limpar tudo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
