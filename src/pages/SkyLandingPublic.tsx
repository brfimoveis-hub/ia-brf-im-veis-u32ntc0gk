import { useEffect, useState } from 'react'
import {
  Waves,
  Building2,
  Ruler,
  BedDouble,
  Sun,
  MapPin,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { MetaPixelBrowser } from '@/components/public/MetaPixelBrowser'

// Conteúdo 100% real do registro launches id d4e1du27wdyfxsv (slug sky-agronomica,
// status publicado). Nenhum dado de investimento, fase de obra ou risco aqui:
// esta é uma peça PÚBLICA de captação — só o que vende.
const EMPREENDIMENTO = {
  nome: 'SKY - Agronômica',
  cidade: 'Florianópolis',
  codigo: 'LM347',
  realizacao: 'Planner',
  headline:
    'Dois por andar, 56 apartamentos - todos com vista para a Baía Norte. Na Agronômica, a 350 m da Beira-Mar Norte.',
  location: 'Agronômica, Florianópolis - SC',
  endereco: 'Rua Joaquim Costa 51, 350 m da Beira-Mar Norte',
  totalTorre: 56,
  faseUnidades: 44,
  disponiveis: 36,
  reservadas: 8,
  paginaOficial:
    'https://lancamentos.conectaimob.app.br/empreendimento/336e1864d8c656f45cdc21a452bcd69e6f89a1a39f7b8a76955a37d2e267fe0f',
}

const WHATSAPP_BIA = '5548992098050'

type Perfil = 'Investidor' | 'Morador' | 'Primeiro Imóvel' | 'Veranista'

const PERFIS: Perfil[] = ['Investidor', 'Morador', 'Primeiro Imóvel', 'Veranista']

const DIFERENCIAIS = [
  {
    icon: Waves,
    titulo: 'Vista para a Baía Norte',
    texto:
      'Todas as unidades com o mar no horizonte — 2 apartamentos por andar, nenhum de frente para outro.',
  },
  {
    icon: Building2,
    titulo: 'Apenas 2 por andar',
    texto: 'Torre exclusiva de 56 apartamentos: privacidade máxima, apenas um vizinho por andar.',
  },
  {
    icon: Ruler,
    titulo: 'Plantas de 180 a 278,50 m²',
    texto: 'Metragens generosas, pensadas para viver bem todos os dias — e não apenas visitar.',
  },
  {
    icon: BedDouble,
    titulo: '3 ou 4 suítes',
    texto: 'Dormitórios todos em suíte, com espaço de sobra para a família e para as visitas.',
  },
  {
    icon: Sun,
    titulo: 'Lazer acima dos 100 m',
    texto:
      'Piscina aquecida, fitness, sauna e massagem no topo da torre — com a cidade aos seus pés.',
  },
  {
    icon: MapPin,
    titulo: 'A 350 m da Beira-Mar Norte',
    texto: 'Na Agronômica, o bairro mais desejado entre o centro e o mar de Florianópolis.',
  },
]

function buildWhatsUrl(perfil: Perfil | null) {
  const base = 'Olá, Bia! Vim pela página do SKY - Agronômica.'
  const perfilMsg = perfil ? ` Meu perfil: ${perfil}.` : ''
  const fim = ' Quero conhecer as unidades com vista para a Baía Norte.'
  const text = encodeURIComponent(`${base}${perfilMsg}${fim}`)
  return `https://wa.me/${WHATSAPP_BIA}?text=${text}`
}

export default function SkyLandingPublic() {
  const [perfil, setPerfil] = useState<Perfil | null>(null)

  useEffect(() => {
    document.title = `${EMPREENDIMENTO.nome} | BRF Imóveis`
    const meta = document.querySelector('meta[name="description"]')
    if (meta) {
      meta.setAttribute(
        'content',
        `${EMPREENDIMENTO.headline} Apartamentos de 180 a 278,50 m², 3 ou 4 suítes e lazer no topo a mais de 100 m de altura. Fale com a Bia no WhatsApp.`,
      )
    }
  }, [])

  return (
    <div className="min-h-dvh bg-neutral-950 text-white">
      {/* Pixel da Meta (navegador): retargeting de visitantes que não conversam.
          Só dispara PageView — a conversão de lead segue server-side (CAPI). */}
      <MetaPixelBrowser pixelId="1086520410503224" />
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden">
        {/* Fundo: gradiente marinho elegante (sem imagem externa) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-sky-950 via-neutral-950 to-neutral-950"
        />
        <div
          aria-hidden="true"
          className="absolute -top-32 left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-sky-700/20 blur-3xl motion-safe:animate-pulse"
        />
        <div className="relative z-10 mx-auto flex min-h-[70dvh] w-full max-w-4xl flex-col items-center justify-center px-5 py-20 text-center">
          <Badge className="mb-5 border-sky-400/40 bg-sky-400/10 text-sky-300">
            Lançamento · {EMPREENDIMENTO.cidade} · {EMPREENDIMENTO.codigo}
          </Badge>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            {EMPREENDIMENTO.headline}
          </h1>
          <p className="mt-5 flex items-center justify-center gap-2 text-base text-white/70 sm:text-lg">
            <MapPin className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
            {EMPREENDIMENTO.location} — {EMPREENDIMENTO.endereco}
          </p>
          <div className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            <Button
              asChild
              size="lg"
              className="h-14 w-full bg-emerald-500 px-8 text-base font-bold text-black shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 sm:w-auto"
            >
              <a
                href={buildWhatsUrl(perfil)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Falar com a Bia no WhatsApp sobre o SKY - Agronômica"
              >
                Falar com a Bia no WhatsApp
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-14 w-full border-white/30 bg-transparent text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
            >
              <a href={EMPREENDIMENTO.paginaOficial} target="_blank" rel="noopener noreferrer">
                Página oficial
                <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* ================= DIFERENCIAIS ================= */}
      <section className="mx-auto w-full max-w-5xl px-5 py-16">
        <h2 className="text-center text-2xl font-bold sm:text-3xl">
          Por que o SKY é diferente de tudo em Florianópolis
        </h2>
        <ul role="list" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DIFERENCIAIS.map((d) => (
            <li
              key={d.titulo}
              className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5"
            >
              <d.icon className="mt-0.5 h-6 w-6 shrink-0 text-sky-400" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">{d.titulo}</p>
                <p className="mt-1 text-sm text-white/70">{d.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ================= ESCASSEZ (VERÍDICA) ================= */}
      <section className="mx-auto w-full max-w-3xl px-5 pb-16">
        <div className="rounded-3xl border border-sky-400/20 bg-gradient-to-b from-sky-500/10 via-white/[0.03] to-transparent p-8 text-center sm:p-10">
          <Badge className="border-sky-400/40 bg-sky-400/10 text-sky-300">
            Unidades desta fase
          </Badge>
          <h2 className="mt-4 text-2xl font-bold sm:text-3xl">São poucos — e o mar é de todos</h2>
          <div className="mt-8 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-white/[0.05] p-4">
              <p className="text-3xl font-extrabold text-white">{EMPREENDIMENTO.faseUnidades}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-white/60">na fase</p>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-400/30">
              <p className="text-3xl font-extrabold text-emerald-300">
                {EMPREENDIMENTO.disponiveis}
              </p>
              <p className="mt-1 text-xs uppercase tracking-wide text-emerald-200/80">
                disponíveis
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.05] p-4">
              <p className="text-3xl font-extrabold text-white">{EMPREENDIMENTO.reservadas}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-white/60">reservadas</p>
            </div>
          </div>
          <p className="mx-auto mt-6 max-w-md text-sm text-white/60">
            De {EMPREENDIMENTO.totalTorre} apartamentos na torre, {EMPREENDIMENTO.faseUnidades}{' '}
            fazem parte desta fase. Não publicamos valores: o preço de cada unidade é personalizado,
            direto com a Bia.
          </p>
          <Button
            asChild
            size="lg"
            className="mt-7 h-13 bg-emerald-500 px-8 text-base font-bold text-black hover:bg-emerald-400"
          >
            <a
              href={buildWhatsUrl(perfil)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Consultar unidades disponíveis com a Bia no WhatsApp"
            >
              Consultar unidades com a Bia
            </a>
          </Button>
        </div>
      </section>

      {/* ================= LAZER NO TOPO ================= */}
      <section className="mx-auto w-full max-w-5xl px-5 pb-16">
        <h2 className="text-center text-2xl font-bold sm:text-3xl">
          Lazer no topo — a mais de 100 m de altura
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-white/60">
          O rooftop do SKY reúne, num só piso, tudo o que um fim de tarde em Florianópolis pede.
        </p>
        <ul role="list" className="mt-9 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { titulo: 'Piscina aquecida' },
            { titulo: 'Fitness' },
            { titulo: 'Sauna' },
            { titulo: 'Massagem' },
          ].map((item) => (
            <li
              key={item.titulo}
              className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-6 text-center"
            >
              <Sun className="h-7 w-7 text-sky-400" aria-hidden="true" />
              <span className="font-medium text-white">{item.titulo}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ================= LOCALIZAÇÃO ================= */}
      <section className="mx-auto w-full max-w-3xl px-5 pb-16">
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center sm:p-10">
          <MapPin className="mx-auto h-9 w-9 text-sky-400" aria-hidden="true" />
          <h2 className="mt-4 text-2xl font-bold sm:text-3xl">
            Agronômica, o coração de Florianópolis
          </h2>
          <p className="mt-4 text-base text-white/75">
            {EMPREENDIMENTO.endereco}. Uma caminhada curta e você está na orla da Beira-Mar Norte,
            entre o mar, o centro e a vida que a cidade tem de melhor.
          </p>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="mt-7 h-13 border-white/30 text-base font-semibold text-white hover:bg-white/10"
          >
            <a href={EMPREENDIMENTO.paginaOficial} target="_blank" rel="noopener noreferrer">
              Ver página oficial do empreendimento
              <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </section>

      {/* ================= QUALIFICAÇÃO DE PERFIL + CTA FINAL ================= */}
      <section className="mx-auto w-full max-w-3xl px-5 pb-20">
        <div className="rounded-3xl border border-emerald-400/20 bg-gradient-to-b from-emerald-500/10 via-white/[0.03] to-transparent p-8 sm:p-10">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Qual é o seu perfil?</h2>
          <p className="mx-auto mt-3 max-w-md text-center text-sm text-white/60">
            Toque em uma opção e a Bia já te atende sabendo quem você é — a conversa começa certa.
          </p>
          <fieldset className="mt-7">
            <legend className="sr-only">Seu perfil de comprador</legend>
            <div className="flex flex-wrap justify-center gap-3">
              {PERFIS.map((p) => {
                const selecionado = perfil === p
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={selecionado}
                    onClick={() => setPerfil(selecionado ? null : p)}
                    className={`min-h-11 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-950 ${
                      selecionado
                        ? 'border-emerald-400 bg-emerald-500 text-black'
                        : 'border-white/25 bg-white/[0.05] text-white hover:border-white/50 hover:bg-white/10'
                    }`}
                  >
                    {p}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <p className="sr-only" role="status">
            {perfil ? `Perfil selecionado: ${perfil}` : 'Nenhum perfil selecionado'}
          </p>
          <div className="mt-9 flex flex-col items-center">
            <Button
              asChild
              size="lg"
              className="h-14 w-full bg-emerald-500 px-8 text-base font-bold text-black shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 sm:w-auto"
            >
              <a
                href={buildWhatsUrl(perfil)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Falar com a Bia no WhatsApp com seu perfil"
              >
                Falar com a Bia no WhatsApp
              </a>
            </Button>
            <p className="mt-3 text-xs text-white/50">
              {perfil
                ? `Abrindo o WhatsApp com seu perfil "${perfil}" já informado.`
                : 'Você também pode falar com a Bia sem escolher um perfil.'}
            </p>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-white/10 px-5 py-8 text-center text-xs text-white/40">
        <div className="flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Realização: {EMPREENDIMENTO.realizacao} · BRF Imóveis</span>
        </div>
      </footer>
    </div>
  )
}
