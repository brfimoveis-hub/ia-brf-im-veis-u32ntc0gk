import { useEffect } from 'react'

// Pixel de navegador da Meta (client-side) para landing públicas.
// Diferente de src/components/MetaPixel.tsx (que é gating por usuário logado e
// vive só no Layout interno), este componente NÃO depende de autenticação:
// serve para visitantes anônimos de landing (ex.: /sky) dispararem PageView
// para público de retargeting. Não substitui a CAPI server-side — coexistem.
interface FbqFn {
  (...args: unknown[]): void
  callMethod?: (...args: unknown[]) => void
  queue?: unknown[]
  loaded?: boolean
  version?: string
}

// Guarda pixels já inicializados nesta sessão (evita double-init no StrictMode
// e double PageView se o componente remontar).
const initedPixels = new Set<string>()

export function MetaPixelBrowser({ pixelId }: { pixelId: string }) {
  useEffect(() => {
    if (!pixelId) return
    if (initedPixels.has(pixelId)) return
    initedPixels.add(pixelId)

    try {
      if (!window.fbq) {
        // Snippet padrão da Meta (versão 2.0): enfileira chamadas até o
        // fbevents.js carregar. Script async = não bloqueia a renderização.
        const n: FbqFn = function (...args: unknown[]) {
          if (n.callMethod) {
            n.callMethod(...args)
          } else {
            n.queue!.push(args)
          }
        }
        n.queue = []
        n.loaded = true
        n.version = '2.0'
        const w = window as unknown as { fbq?: FbqFn; _fbq?: FbqFn }
        w.fbq = n
        w._fbq = n

        const script = document.createElement('script')
        script.async = true
        script.src = 'https://connect.facebook.net/en_US/fbevents.js'
        script.onerror = () => {
          console.warn('[MetaPixelBrowser] fbevents.js não carregou (falha de rede/adblock).')
        }
        document.head.appendChild(script)
      }

      const w = window as unknown as { fbq?: FbqFn; _fbq?: FbqFn }
      w.fbq?.('init', pixelId)
      w.fbq?.('track', 'PageView')
    } catch (err) {
      console.warn('[MetaPixelBrowser] init seguro falhou:', err)
    }
  }, [pixelId])

  return null
}
