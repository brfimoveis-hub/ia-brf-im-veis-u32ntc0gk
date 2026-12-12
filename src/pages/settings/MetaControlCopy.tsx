import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useRealtime } from '@/hooks/use-realtime'
import pb from '@/lib/pocketbase/client'
import { executeCapiVerification } from '@/services/meta_capi'
import { StatusTrafficLight } from '@/pages/SettingsConnections/StatusTrafficLight'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import {
  ExternalLink,
  Facebook,
  Instagram,
  MessageCircle,
  TrendingUp,
  Database,
  Building2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react'

// Cópia de Controle Meta — painel READ-ONLY (pedido do dono, Mauro).
// Mostra TUDO configurado e interligado na Meta, lido do banco (users +
// app_controls). Não salva nada: a edição segue na aba Meta API Configuration
// (/settings/connections) e no painel CAPI (/configuracoes/conexoes/meta-capi).

const ADS_MANAGER_URL = (businessId: string) =>
  `https://adsmanager.facebook.com/adsmanager/manage/campaigns?business_id=${encodeURIComponent(businessId)}`
const EVENTS_MANAGER_URL = (businessId: string, pixelId: string) =>
  `https://business.facebook.com/events_manager2/list/pixel/${encodeURIComponent(
    pixelId,
  )}?business_id=${encodeURIComponent(businessId)}`

/** Mascara qualquer segredo: só os últimos 4 ficam visíveis. */
const maskSecret = (value?: string | null): string => {
  const v = (value || '').trim()
  if (!v) return ''
  const tail = v.slice(-4)
  return `${'•'.repeat(Math.min(10, Math.max(4, v.length - 4)))}${tail}`
}

const Row = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
    <dt className="text-sm text-muted-foreground shrink-0">{label}</dt>
    <dd className="text-sm font-medium break-all sm:text-right">
      {value && value.trim() ? value : '—'}
    </dd>
  </div>
)

const SourceBadge = ({ source }: { source: 'users' | 'app_controls' }) => (
  <Badge
    variant="outline"
    className="text-[10px] font-normal gap-1 shrink-0"
    title={
      source === 'users'
        ? 'Valor lido do registro do usuário na coleção users'
        : 'Valor lido da coleção app_controls (chave de controle do sistema)'
    }
  >
    <Database className="h-3 w-3" aria-hidden="true" />
    origem: {source === 'users' ? 'banco (users)' : 'app_controls'}
  </Badge>
)

const ExternalLinkRow = ({ href, label }: { href: string; label: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1.5 text-sm text-primary underline underline-offset-4 hover:text-primary/80"
  >
    {label}
    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    <span className="sr-only">(abre em nova aba)</span>
  </a>
)

interface ControlRow {
  key: string
  value?: string
  is_active?: boolean
  metadata?: { business_manager_id?: string } | null
}

export function MetaControlCopy() {
  const { user, loading: authLoading } = useAuth()
  const { toast } = useToast()

  const [bmId, setBmId] = useState('')
  const [bmLoading, setBmLoading] = useState(true)
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    document.title = 'Cópia de Controle Meta | BRF IA CRM'
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setBmLoading(true)
      try {
        const rec: ControlRow = await pb
          .collection('app_controls')
          .getFirstListItem("key = 'meta_business_manager_id'", { $autoCancel: false })
        if (!cancelled) setBmId(rec?.value || rec?.metadata?.business_manager_id || '')
      } catch {
        if (!cancelled) setBmId('')
      } finally {
        if (!cancelled) setBmLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  useRealtime('users', (e) => {
    if (!user?.id || e.record.id !== user.id) return
    // realtime só refaz o re-render; os campos vêm de user (authStore)
  })

  const handleVerifyCapi = async () => {
    if (!user) return
    const datasetId = (user.meta_dataset_id || user.meta_pixel_id || '').trim()
    const token = (user.meta_capi_token || '').trim()
    const businessId = (user.meta_whatsapp_business_id || bmId || '').trim()
    if (!datasetId || !token) {
      toast({
        variant: 'destructive',
        title: 'Campos faltando',
        description:
          'Dataset ID e Token CAPI precisam estar configurados antes de verificar. Configure na aba Meta API Configuration.',
      })
      return
    }
    setVerifying(true)
    try {
      await executeCapiVerification(user.id, businessId, datasetId, token)
      toast({
        title: 'Conexão CAPI validada',
        description: 'A Conversions API respondeu com sucesso.',
      })
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Falha na verificação CAPI',
        description: error?.message || 'Falha de comunicação com Meta CAPI',
      })
    } finally {
      setVerifying(false)
    }
  }

  if (authLoading) {
    return (
      <div className="space-y-4 max-w-5xl mx-auto">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-16 w-full rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          Sessão expirada. Faça login novamente para ver a Cópia de Controle Meta.
        </CardContent>
      </Card>
    )
  }

  const pixelId = (user.meta_pixel_id || '').trim()
  const datasetId = (user.meta_dataset_id || '').trim()
  const capiStatus = (user.meta_capi_status || '').trim()
  const capiError = (user.meta_capi_error || '').trim()
  const offlineSetId = (user.meta_offline_event_set_id || '').trim()
  const pageName = (user.meta_messenger_page_name || '').trim()
  const pageId = (user.meta_messenger_page_id || '').trim()
  const tokenStatus = (user.meta_token_status || '').trim()
  const igUsername = (user.instagram_username || '').trim()
  const igBusinessId = (user.meta_instagram_business_id || '').trim()
  const hasIgToken = !!(user.meta_page_access_token || user.meta_instagram_page_token)
  const waPhoneId = (user.meta_whatsapp_phone_number_id || '').trim()
  const waBusinessId = (user.meta_whatsapp_business_id || '').trim()
  const hasWaToken = !!user.meta_whatsapp_access_token
  const waVerifyToken = user.meta_whatsapp_verify_token
  const appId = (user.meta_app_id || '').trim()
  const hasAppSecret = !!user.meta_app_secret
  const websiteUrl = (user.website_url || '').trim()

  const adsManagerUrl = bmId ? ADS_MANAGER_URL(bmId) : ''
  const eventsManagerUrl = bmId && pixelId ? EVENTS_MANAGER_URL(bmId, pixelId) : ''

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2 text-muted-foreground">
          <Link to="/configuracoes">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar para Configurações
          </Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Facebook className="h-6 w-6 text-primary" aria-hidden="true" />
          Meta — Cópia de Controle
        </h1>
        <p className="text-muted-foreground mt-1">
          Visão consolidada e somente leitura de tudo que está configurado e interligado na Meta.
        </p>
      </div>

      <div
        role="note"
        className="flex items-start gap-2 rounded-md border border-blue-500/50 bg-blue-500/10 p-3"
      >
        <ShieldCheck className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" aria-hidden="true" />
        <p className="text-sm text-blue-700">
          Esta é a cópia de controle. A fonte da verdade é o banco; alterações de credenciais seguem
          na aba{' '}
          <Link to="/settings/connections" className="underline underline-offset-4 font-medium">
            Meta API Configuration
          </Link>
          .
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Business Manager */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Business Manager</h2>
              </CardTitle>
              <SourceBadge source="app_controls" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Business Manager ID" value={bmId || (bmLoading ? 'carregando…' : '')} />
            <ul role="list" className="space-y-1.5 pt-1">
              <li>
                {adsManagerUrl ? (
                  <ExternalLinkRow href={adsManagerUrl} label="Gerenciador de Anúncios" />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Gerenciador de Anúncios (BM não configurado)
                  </span>
                )}
              </li>
              <li>
                {eventsManagerUrl ? (
                  <ExternalLinkRow href={eventsManagerUrl} label="Events Manager" />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Events Manager (BM ou pixel não configurado)
                  </span>
                )}
              </li>
            </ul>
          </CardContent>
        </Card>

        {/* 2. Pixel / Dataset CAPI */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Pixel / Dataset (CAPI)</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Pixel ID" value={pixelId} />
            <Row label="Dataset ID" value={datasetId} />
            <dl className="pt-1 space-y-1">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-sm text-muted-foreground">Status CAPI</dt>
                <dd>
                  <StatusTrafficLight status={capiStatus} error={capiError} />
                </dd>
              </div>
            </dl>
            {capiError && (
              <p className="flex items-start gap-1.5 text-sm text-amber-700 pt-1">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span className="break-all">{capiError}</span>
              </p>
            )}
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleVerifyCapi}
                disabled={verifying}
              >
                {verifying ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                Verificar agora
              </Button>
              <p className="sr-only" role="status">
                {verifying ? 'Verificação CAPI em andamento' : ''}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* 3. Conjunto de eventos offline */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Conjunto de Eventos Offline</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent>
            <Row label="Offline Event Set ID" value={offlineSetId} />
          </CardContent>
        </Card>

        {/* 4. Página conectada */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Facebook className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Página conectada</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Nome da Página" value={pageName} />
            <Row label="Page ID" value={pageId} />
            <Row label="Status do Token" value={tokenStatus} />
          </CardContent>
        </Card>

        {/* 5. Instagram */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Instagram className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Instagram Business</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Usuário" value={igUsername ? `@${igUsername}` : ''} />
            <Row label="Instagram Business ID" value={igBusinessId} />
            <dl className="pt-1 space-y-1">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-sm text-muted-foreground">Token da página</dt>
                <dd>
                  <StatusTrafficLight status={hasIgToken ? 'connected' : 'not_configured'} />
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {/* 6. WhatsApp Cloud API */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">WhatsApp Cloud API</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Phone Number ID" value={waPhoneId} />
            <Row label="WhatsApp Business ID" value={waBusinessId} />
            <Row
              label="Verify Token"
              value={waVerifyToken ? `${maskSecret(waVerifyToken)} (mascarado)` : ''}
            />
            <Row
              label="Access Token"
              value={hasWaToken ? `${maskSecret(user.meta_whatsapp_access_token)} (mascarado)` : ''}
            />
          </CardContent>
        </Card>

        {/* 7. App Meta */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Facebook className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">App Meta</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="App ID" value={appId} />
            <Row
              label="App Secret"
              value={
                hasAppSecret ? `${maskSecret(user.meta_app_secret)} (mascarado)` : 'não configurado'
              }
            />
          </CardContent>
        </Card>

        {/* 8. Site / Website */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <ExternalLink className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="font-semibold">Site oficial</h2>
              </CardTitle>
              <SourceBadge source="users" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Row label="Website URL" value={websiteUrl} />
            {websiteUrl && (
              <p className="pt-1">
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  Abrir site
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">(abre em nova aba)</span>
                </a>
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default MetaControlCopy
