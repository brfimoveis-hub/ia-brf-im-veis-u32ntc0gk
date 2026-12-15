import { useEffect, useState } from 'react'
import { notasStore } from '@/lib/trafego-store'
import { Badge } from '@/components/ui/badge'

function StructCard({
  badge,
  titulo,
  subtitulo,
  itens,
}: {
  badge: string
  titulo: string
  subtitulo: string
  itens: [string, string][]
}) {
  return (
    <div className="ctd-struct-card">
      <Badge variant="secondary">{badge}</Badge>
      <h3 className="font-semibold mt-2">{titulo}</h3>
      <p className="ctd-note">{subtitulo}</p>
      <ul className="mt-2 space-y-1 text-sm pl-[18px] list-disc">
        {itens.map(([k, v]) => (
          <li key={k}>
            <strong>{k}</strong> {v}
          </li>
        ))}
      </ul>
    </div>
  )
}

const FUNIS: [string, string][] = [
  [
    'Pixel da Meta no site:',
    ' instale o pixel em todas as páginas do empreendimento para registrar visitas e eventos.',
  ],
  [
    'Evento de lead ou contato:',
    ' configure o evento disparado ao enviar o formulário ou clicar no WhatsApp, para que a Meta consiga otimizar a entrega.',
  ],
  [
    'Parâmetros UTM:',
    ' padronize utm_source, utm_campaign e utm_content nos links dos anúncios para cruzar os dados com o CRM.',
  ],
  [
    'Como validar:',
    ' use a ferramenta de teste de eventos do Gerenciador de Eventos e envie um lead de teste. Confirme que o evento aparece com os parâmetros corretos.',
  ],
]

export default function PlanoTab() {
  const [notas, setNotas] = useState(() => notasStore.get())
  const [status, setStatus] = useState('Salvo automaticamente.')

  useEffect(() => {
    const t = setTimeout(() => {
      notasStore.set(notas)
      setStatus(
        'Salvo automaticamente às ' +
          new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) +
          '.',
      )
    }, 400)
    return () => clearTimeout(t)
  }, [notas])

  return (
    <div className="space-y-4">
      <div className="mb-4">
        <h2 className="text-lg font-bold m-0">Plano de estrutura</h2>
        <p className="ctd-note">
          Estrutura recomendada de conta. Adapte ao orçamento e ao volume de dados de cada projeto.
        </p>
      </div>

      <div className="ctd-grid ctd-cols-2 gap-4 mb-4">
        <StructCard
          badge="Topo de funil"
          titulo="Público frio por interesse e por raio"
          subtitulo="Apresente o empreendimento a quem ainda não conhece."
          itens={[
            ['Objetivo:', 'geração de leads'],
            ['Orçamento:', 'a maior parcela da verba mensal'],
            ['Público:', 'interesse imobiliário e raio do empreendimento'],
            ['Criativo:', 'vídeo curto com o diferencial principal'],
            ['Métrica que manda:', 'CPL frente ao CPL alvo'],
          ]}
        />
        <StructCard
          badge="Expansão"
          titulo="Público semelhante a partir da base de leads"
          subtitulo="Use somente quando houver base com volume mínimo."
          itens={[
            ['Objetivo:', 'geração de leads'],
            ['Orçamento:', 'parcela menor, após validar a base'],
            ['Público:', 'semelhantes aos leads que já converteram'],
            ['Criativo:', 'o mesmo que performou no topo'],
            ['Métrica que manda:', 'taxa de conversão da página'],
          ]}
        />
        <StructCard
          badge="Fundo de funil"
          titulo="Retargeting de visitantes e engajados"
          subtitulo="Reimpacte quem demonstrou interesse e não enviou o formulário."
          itens={[
            ['Objetivo:', 'conversão no formulário ou WhatsApp'],
            ['Orçamento:', 'verba enxuta e constante'],
            [
              'Público:',
              'visitantes do site, interagiram com o perfil, viram vídeo, abriram o formulário sem enviar',
            ],
            ['Criativo:', 'prova social e lembrança do diferencial'],
            ['Métrica que manda:', 'CPL e taxa de conversão'],
          ]}
        />
        <StructCard
          badge="Intenção"
          titulo="Busca por intenção (quando houver site com SEO)"
          subtitulo="Atenda quem já pesquisa termos ligados ao imóvel."
          itens={[
            ['Objetivo:', 'captura de demanda'],
            ['Orçamento:', 'conforme a demanda observada'],
            ['Público:', 'termos de bairro e tipo de imóvel'],
            ['Criativo:', 'página de destino com a oferta'],
            ['Métrica que manda:', 'leads qualificados por clique'],
          ]}
        />
      </div>

      <div className="ctd-card mb-4">
        <h3 className="font-semibold m-0">Funis de rastreamento</h3>
        <p className="ctd-note mb-3">
          Sem rastreamento correto, nenhuma decisão de otimização é confiável.
        </p>
        <div className="space-y-3 text-sm">
          {FUNIS.map(([k, v]) => (
            <p key={k} className="m-0">
              <strong>{k}</strong>
              {v}
            </p>
          ))}
        </div>
      </div>

      <div className="ctd-card">
        <h3 className="font-semibold m-0">Anotações livres</h3>
        <p className="ctd-note mb-2">Salvas automaticamente enquanto você digita.</p>
        <label className="sr-only" htmlFor="ctd-anotacoes">
          Anotações livres
        </label>
        <textarea
          id="ctd-anotacoes"
          className="ctd-input"
          rows={6}
          value={notas}
          placeholder="Decisões, hipóteses e próximos testes..."
          onChange={(e) => setNotas(e.target.value)}
        />
        <div className="ctd-note mt-2" id="ctd-anotacoes-status" role="status">
          {status}
        </div>
      </div>
    </div>
  )
}
