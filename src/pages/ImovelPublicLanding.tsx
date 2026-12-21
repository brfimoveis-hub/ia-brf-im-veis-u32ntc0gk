import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BedDouble, Bath, Car, ExternalLink, MapPin, Ruler, ShieldCheck, Waves } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MetaPixelBrowser } from '@/components/public/MetaPixelBrowser'
import pb from '@/lib/pocketbase/client'

// Landing pública por imóvel (v0.0.2027). Dados vindos da rota server-side
// /backend/v1/imovel-publico/{id} (ai_knowledge_files é só autenticado —
// a tabela chega por aqui, sem relaxar rules de coleção).
// CTA canônico: 5548992098050 (Bia). NUNCA 5548999728050 (é do Mauro).

const WHATSAPP_BIA = '5548992098050'

// Tema padrão (dark, neutro). Quando o backend casa o imóvel com um launch
// publicado (ex.: sky-agronomica, tema #0369a1), o tema vem do launch.
const TEMA_PADRAO = {
  primaryColor: '#38bdf8',
  accentColor: '#34d399',
  badgeText: 'Imóvel BRF Imóveis',
}

interface TabelaPublica {
  nome: string
  mime_type: string
  extracted_text: string
}

interface ImovelPublico {
  id: string
  code: string
  title: string
  url: string
  city: string
  neighborhood: string
  property_type: string
  transaction_type: string
  price: number
  price_formatted: string
  bedrooms: number
  suites: number
  bathrooms: number
  parking_spaces: number
  area_privativa: number
  area_total: number
  description: string
  features: string[]
  image_url: string
}

interface LaunchTema {
  slug: string
  name: string
  property_code: string
  theme: { primaryColor?: string; accentColor?: string; badgeText?: string } | null
}

interface Payload {
  ok: boolean
  imovel?: ImovelPublico
  tabelas?: TabelaPublica[]
  launch?: LaunchTema | null
}

function buildWhatsUrl(nome: string, codigo: string) {
  const base = `Olá, Bia! Vim pela página do imóvel ${codigo ? codigo + ' - ' : ''}${nome}.`
  const text = encodeURIComponent(base + ' Quero saber mais sobre valores e unidades.')
  return `https://wa.me/${WHATSAPP_BIA}?text=${text}`
}

// Tabela renderizada de extracted_text: split por linha, cabeçalho detectado
// (linha com delimitador | ou ; com >= 2 células); fallback texto monoespaçado.
function TabelaBloco({ texto }: { texto: string }) {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0)
  const delimitada = (l: string) => {
    const t = l.trim()
    if (!t || t.length > 160) return false
    const celulas = t.includes('|')
      ? t.split('|')
      : t.includes(';') && (t.match(/;/g) || []).length >= 2
        ? t.split(';')
        : null
    return !!celulas && celulas.filter((c) => c.trim()).length >= 2
  }
  const idxCabecalho = linhas.findIndex(
    (l) => delimitada(l) && delimitada(linhas[linhas.indexOf(l) + 1] || ''),
  )
  let corpo: string[][] | null = null
  let cabecalho: string[] | null = null
  if (idxCabecalho >= 0) {
    const parse = (l: string) =>
      (l.includes('|') ? l.split('|') : l.split(';')).map((c) => c.trim())
    cabecalho = parse(linhas[idxCabecalho])
    corpo = linhas
      .slice(idxCabecalho + 1)
      .filter(delimitada)
      .map(parse)
  }
  if (cabecalho && corpo && corpo.length > 0) {
    return (
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.04]">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Tabela de valores do imóvel</caption>
          <thead>
            <tr className="border-b border-white/15">
              {cabecalho.map((cel, i) => (
                <th key={i} scope="col" className="px-4 py-3 font-semibold text-white">
                  {cel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {corpo.map((linha, i) => (
              <tr key={i} className="border-b border-white/5 last:border-0">
                {linha.map((cel, j) => (
                  <td key={j} className="px-4 py-2.5 text-white/80">
                    {cel}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <pre className="overflow-x-auto whitespace-pre-wrap rounded-2xl border border-white/10 bg-white/[0.04] p-5 font-mono text-xs leading-relaxed text-white/80">
      {texto}
    </pre>
  )
}

export default function ImovelPublicLanding() {
  const { id } = useParams<{ id: string }>()
  const [dados, setDados] = useState<Payload | null>(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setErro('')
    pb.send<Payload>(`/backend/v1/imovel-publico/${encodeURIComponent(id || '')}`, {
      method: 'GET',
    })
      .then((j) => {
        if (!vivo) return
        if (!j || !j.ok || !j.imovel) {
          setErro('Imóvel não encontrado ou indisponível.')
          setDados(null)
        } else {
          setDados(j)
        }
      })
      .catch(() => {
        if (vivo) setErro('Não foi possível carregar o imóvel agora. Tente novamente.')
      })
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [id])

  const imovel = dados?.imovel
  const tabelas = dados?.tabelas || []
  const tema = dados?.launch?.theme || null
  const cor = tema?.primaryColor || TEMA_PADRAO.primaryColor
  const corAccent = tema?.accentColor || TEMA_PADRAO.accentColor
  const badgeLancamento = tema?.badgeText || TEMA_PADRAO.badgeText

  useEffect(() => {
    if (imovel) document.title = `${imovel.title} | BRF Imóveis`
  }, [imovel])

  if (carregando) {
    return (
      <div className="min-h-dvh bg-neutral-950 px-5 py-16 text-white" aria-busy="true">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <Skeleton className="h-8 w-56 bg-white/10" />
          <Skeleton className="h-40 w-full bg-white/10" />
          <Skeleton className="h-6 w-full bg-white/10" />
          <Skeleton className="h-6 w-3/4 bg-white/10" />
          <span className="sr-only" role="status">
            Carregando imóvel…
          </span>
        </div>
      </div>
    )
  }

  if (erro || !imovel) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-neutral-950 px-5 text-center text-white">
        <h1 className="text-2xl font-bold">Imóvel não encontrado</h1>
        <p className="mt-3 max-w-md text-white/60">{erro}</p>
        <Button asChild className="mt-8 bg-emerald-500 text-black hover:bg-emerald-400">
          <a
            href={buildWhatsUrl('BRF Imóveis', '')}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Falar com a Bia no WhatsApp"
          >
            Falar com a Bia no WhatsApp
          </a>
        </Button>
      </div>
    )
  }

  const local = [imovel.neighborhood, imovel.city].filter(Boolean).join(', ')
  const especificacoes = [
    {
      icon: BedDouble,
      label: 'Dormitórios',
      valor: imovel.bedrooms > 0 ? String(imovel.bedrooms) : '—',
    },
    { icon: BedDouble, label: 'Suítes', valor: imovel.suites > 0 ? String(imovel.suites) : '—' },
    {
      icon: Bath,
      label: 'Banheiros',
      valor: imovel.bathrooms > 0 ? String(imovel.bathrooms) : '—',
    },
    {
      icon: Car,
      label: 'Vagas',
      valor: imovel.parking_spaces > 0 ? String(imovel.parking_spaces) : '—',
    },
    {
      icon: Ruler,
      label: 'Área privativa',
      valor: imovel.area_privativa > 0 ? `${imovel.area_privativa} m²` : '—',
    },
    {
      icon: Ruler,
      label: 'Área total',
      valor: imovel.area_total > 0 ? `${imovel.area_total} m²` : '—',
    },
  ]

  return (
    <div className="min-h-dvh bg-neutral-950 text-white">
      <MetaPixelBrowser pixelId="1086520410503224" />

      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-neutral-900 via-neutral-950 to-neutral-950"
        />
        <div
          aria-hidden="true"
          className="absolute -top-32 left-1/2 h-[380px] w-[640px] -translate-x-1/2 rounded-full opacity-20 blur-3xl motion-safe:animate-pulse"
          style={{ backgroundColor: cor }}
        />
        <div className="relative z-10 mx-auto w-full max-w-4xl px-5 py-16 text-center sm:py-20">
          <Badge
            className="border-white/20 bg-white/10 text-white"
            style={{ borderColor: cor + '66', backgroundColor: cor + '1a', color: cor }}
          >
            {badgeLancamento}
            {imovel.code ? ` · ${imovel.code}` : ''}
          </Badge>
          <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            {imovel.title}
          </h1>
          {local ? (
            <p className="mt-4 flex items-center justify-center gap-2 text-base text-white/70">
              <MapPin className="h-5 w-5 shrink-0" style={{ color: cor }} aria-hidden="true" />
              {local}
              {imovel.transaction_type ? ` — ${imovel.transaction_type}` : ''}
            </p>
          ) : null}
          {imovel.price_formatted ? (
            <p className="mt-6 text-2xl font-bold sm:text-3xl" style={{ color: corAccent }}>
              {imovel.price_formatted}
            </p>
          ) : null}
          {imovel.image_url ? (
            <img
              src={imovel.image_url}
              alt={`Imagem do imóvel ${imovel.title}`}
              width={1200}
              height={675}
              loading="eager"
              className="mt-8 aspect-video w-full rounded-3xl border border-white/10 object-cover shadow-2xl"
            />
          ) : null}
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Button
              asChild
              size="lg"
              className="h-14 w-full bg-emerald-500 px-8 text-base font-bold text-black shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 sm:w-auto"
            >
              <a
                href={buildWhatsUrl(imovel.title, imovel.code)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Falar com a Bia no WhatsApp sobre ${imovel.title}`}
              >
                Falar com a Bia no WhatsApp
              </a>
            </Button>
            {imovel.url ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-14 w-full border-white/30 bg-transparent text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
              >
                <a href={imovel.url} target="_blank" rel="noopener noreferrer">
                  Página oficial
                  <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* ================= ESPECIFICAÇÕES ================= */}
      <section className="mx-auto w-full max-w-4xl px-5 pb-16" aria-labelledby="tit-especificacoes">
        <h2 id="tit-especificacoes" className="text-center text-2xl font-bold sm:text-3xl">
          Especificações
        </h2>
        <ul role="list" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {especificacoes.map((e) => (
            <li
              key={e.label}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center"
            >
              <e.icon className="h-6 w-6" style={{ color: cor }} aria-hidden="true" />
              <span className="text-xl font-bold text-white">{e.valor}</span>
              <span className="text-xs uppercase tracking-wide text-white/60">{e.label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ================= SOBRE / DESCRIÇÃO ================= */}
      {imovel.description ? (
        <section className="mx-auto w-full max-w-3xl px-5 pb-16" aria-labelledby="tit-sobre">
          <h2 id="tit-sobre" className="text-center text-2xl font-bold sm:text-3xl">
            Sobre o imóvel
          </h2>
          <div className="mt-6 whitespace-pre-wrap rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-white/80 sm:p-8">
            {imovel.description}
          </div>
        </section>
      ) : null}

      {/* ================= CARACTERÍSTICAS ================= */}
      {imovel.features && imovel.features.length > 0 ? (
        <section className="mx-auto w-full max-w-3xl px-5 pb-16" aria-labelledby="tit-features">
          <h2 id="tit-features" className="text-center text-2xl font-bold sm:text-3xl">
            Diferenciais
          </h2>
          <ul role="list" className="mt-8 grid gap-3 sm:grid-cols-2">
            {imovel.features.map((f, i) => (
              <li
                key={i}
                className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <Waves
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{ color: cor }}
                  aria-hidden="true"
                />
                <span className="text-sm text-white/80">{f}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ================= TABELA(S) ================= */}
      {tabelas.length > 0 ? (
        <section className="mx-auto w-full max-w-5xl px-5 pb-16" aria-labelledby="tit-tabela">
          <h2 id="tit-tabela" className="text-center text-2xl font-bold sm:text-3xl">
            Tabela de valores
          </h2>
          {tabelas.map((tab, i) => (
            <div key={i} className="mt-8">
              <p className="mb-3 text-center text-sm text-white/60">
                {tab.nome}
                {tab.mime_type === 'text/plain' ? ' · valores vigentes' : ''}
              </p>
              <TabelaBloco texto={tab.extracted_text} />
            </div>
          ))}
          <p className="mx-auto mt-6 max-w-xl text-center text-sm text-white/50">
            Valores sujeitos a alteração sem aviso prévio. Confirme disponibilidade e condições
            direto com a Bia no WhatsApp.
          </p>
        </section>
      ) : null}

      {/* ================= CTA FINAL ================= */}
      <section className="mx-auto w-full max-w-3xl px-5 pb-20">
        <div className="rounded-3xl border border-emerald-400/20 bg-gradient-to-b from-emerald-500/10 via-white/[0.03] to-transparent p-8 text-center sm:p-10">
          <h2 className="text-2xl font-bold sm:text-3xl">Gostou? Fale com a Bia</h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-white/60">
            Ela te atende na hora, com os valores e a disponibilidade atualizados deste imóvel — e
            responde 24 h por dia.
          </p>
          <Button
            asChild
            size="lg"
            className="mt-7 h-14 w-full bg-emerald-500 px-8 text-base font-bold text-black shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 sm:w-auto"
          >
            <a
              href={buildWhatsUrl(imovel.title, imovel.code)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Falar com a Bia no WhatsApp"
            >
              Falar com a Bia no WhatsApp
            </a>
          </Button>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-white/10 px-5 py-8 text-center text-xs text-white/40">
        <div className="flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>BRF Imóveis{imovel.code ? ` · ${imovel.code}` : ''}</span>
        </div>
      </footer>
    </div>
  )
}
