import { useId } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type {
  CentralTrafegoApi,
  Diagnostico,
  CopyData,
  EstruturaCampanha,
} from '@/hooks/use-central-trafego'
import { brl } from '@/hooks/use-central-trafego'

const numFrom = (v: string) => {
  const digits = v.replace(/\D/g, '')
  return digits ? Number(digits) : 0
}

const TextField = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  textarea = false,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  textarea?: boolean
}) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    {textarea ? (
      <Textarea
        id={id}
        name={id}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    ) : (
      <Input
        id={id}
        name={id}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    )}
  </div>
)

const MoneyField = ({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: number
  onChange: (v: number) => void
}) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      name={id}
      inputMode="numeric"
      autoComplete="off"
      value={value || ''}
      onChange={(e) => onChange(numFrom(e.target.value))}
    />
    {value > 0 && <p className="text-xs text-muted-foreground">{brl(value)}</p>}
  </div>
)

/* ─────────────── Tab 2 · Diagnóstico de campanha ─────────────── */

export const DiagnosticoTab = ({ api }: { api: CentralTrafegoApi }) => {
  const uid = useId()
  const d = api.data.diagnostico
  const set = api.setDiagnostico

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Diagnóstico de campanha</h2>
        </CardTitle>
        <CardDescription>
          Registre a situação atual da campanha. Dados inseridos por você, salvos no navegador.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id={`${uid}-empreendimento`}
            label="Empreendimento / nicho avaliado"
            value={d.empreendimento}
            onChange={(v) => set({ empreendimento: v })}
            placeholder="Ex.: SKY Agronômica"
          />
          <div className="space-y-2">
            <Label htmlFor={`${uid}-canal`}>Canal</Label>
            <Select name="canal" value={d.canal} onValueChange={(v) => set({ canal: v })}>
              <SelectTrigger id={`${uid}-canal`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Meta Ads">Meta Ads</SelectItem>
                <SelectItem value="Google Ads">Google Ads</SelectItem>
                <SelectItem value="Portal de anúncios">Portal de anúncios</SelectItem>
                <SelectItem value="Outro">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <TextField
            id={`${uid}-publico`}
            label="Público-alvo"
            value={d.publico}
            onChange={(v) => set({ publico: v })}
            placeholder="Ex.: famílias, 30–50 anos, região central"
          />
          <TextField
            id={`${uid}-oferta`}
            label="Oferta veiculada"
            value={d.oferta}
            onChange={(v) => set({ oferta: v })}
            placeholder="Ex.: entrada a partir de 30% em 48x"
          />
          <MoneyField
            id={`${uid}-invest`}
            label="Investimento mensal (R$)"
            value={d.investimentoMensal}
            onChange={(v) => set({ investimentoMensal: v })}
          />
          <MoneyField
            id={`${uid}-cpms`}
            label="CPM médio (R$)"
            value={d.cpms}
            onChange={(v) => set({ cpms: v })}
          />
          <MoneyField
            id={`${uid}-cpl`}
            label="CPL médio (R$)"
            value={d.cpl}
            onChange={(v) => set({ cpl: v })}
          />
          <MoneyField
            id={`${uid}-leads`}
            label="Leads no mês"
            value={d.leadsMes}
            onChange={(v) => set({ leadsMes: v })}
          />
          <div className="space-y-2">
            <Label htmlFor={`${uid}-orcamento`}>Situação do orçamento</Label>
            <Select
              name="orcamentoSituacao"
              value={d.orcamentoSituacao}
              onValueChange={(v) =>
                set({ orcamentoSituacao: v as Diagnostico['orcamentoSituacao'] })
              }
            >
              <SelectTrigger id={`${uid}-orcamento`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="apertado">Apertado</SelectItem>
                <SelectItem value="saudavel">Saudável</SelectItem>
                <SelectItem value="folgado">Folgado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <TextField
            id={`${uid}-formato`}
            label="Formato do criativo"
            value={d.criativoFormato}
            onChange={(v) => set({ criativoFormato: v })}
            placeholder="Ex.: vídeo, imagem única, carrossel"
          />
          <TextField
            id={`${uid}-gancho`}
            label="Gancho da oferta no texto"
            value={d.ganchoOferta}
            onChange={(v) => set({ ganchoOferta: v })}
            placeholder="Ex.: lazer completo com parcela que cabe no bolso"
          />
        </div>
        <TextField
          id={`${uid}-hipotese`}
          label="Hipótese / próxima ação"
          value={d.hipotese}
          onChange={(v) => set({ hipotese: v })}
          placeholder="Ex.: trocar o criativo estático por vídeo de 30s no público 30–45"
          textarea
        />
      </CardContent>
    </Card>
  )
}

/* ─────────────── Tab 4 · Gerador de copy ─────────────── */

export const CopyTab = ({ api }: { api: CentralTrafegoApi }) => {
  const uid = useId()
  const c = api.data.copy
  const set = api.setCopy

  const linha1 = c.publico ? `Para quem busca ${c.nicho || 'imóvel'} em ${c.publico}` : null
  const linha2 = c.promessa ? `${c.promessa}.` : null
  const linha3 = c.prova ? `${c.prova}.` : null
  const linha4 = c.oferta ? `${c.oferta}.` : null
  const linha5 = c.cta || null

  const linhas = [linha1, linha2, linha3, linha4, linha5].filter(Boolean) as string[]

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Gerador de copy</h2>
          </CardTitle>
          <CardDescription>
            Preencha os campos e monte o texto do anúncio por blocos. Dados inseridos por você,
            salvos no navegador.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id={`${uid}-c-emp`}
              label="Empreendimento"
              value={c.empreendimento}
              onChange={(v) => set({ empreendimento: v })}
              placeholder="Ex.: SKY Agronômica"
            />
            <TextField
              id={`${uid}-c-nicho`}
              label="Nicho / tipo de imóvel"
              value={c.nicho}
              onChange={(v) => set({ nicho: v })}
              placeholder="Ex.: apartamento 2 dormitórios"
            />
            <TextField
              id={`${uid}-c-publico`}
              label="Público"
              value={c.publico}
              onChange={(v) => set({ publico: v })}
              placeholder="Ex.: Agronômica e região central"
            />
            <TextField
              id={`${uid}-c-cta`}
              label="Chamada para ação (CTA)"
              value={c.cta}
              onChange={(v) => set({ cta: v })}
              placeholder="Ex.: Fale agora no WhatsApp e agende sua visita"
            />
          </div>
          <TextField
            id={`${uid}-c-promessa`}
            label="Promessa"
            value={c.promessa}
            onChange={(v) => set({ promessa: v })}
            placeholder="Ex.: more perto de tudo com lazer completo"
          />
          <TextField
            id={`${uid}-c-prova`}
            label="Prova / diferencial"
            value={c.prova}
            onChange={(v) => set({ prova: v })}
            placeholder="Ex.: planta entregue e com lazer de verdade"
          />
          <TextField
            id={`${uid}-c-oferta`}
            label="Oferta"
            value={c.oferta}
            onChange={(v) => set({ oferta: v })}
            placeholder="Ex.: condições especiais de entrada direto com a incorporadora"
          />
          <TextField
            id={`${uid}-c-obs`}
            label="Observações"
            value={c.observacoes}
            onChange={(v) => set({ observacoes: v })}
            placeholder="Restrições legais, tom de voz, o que evitar…"
            textarea
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Copy montada</h2>
          </CardTitle>
          <CardDescription>
            Texto gerado a partir dos campos acima. Copie e ajuste antes de publicar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {linhas.length === 0 ? (
            <p className="rounded-md bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Preencha os campos acima para gerar a copy.
            </p>
          ) : (
            <div className="rounded-md border bg-muted/40 p-4">
              {linhas.map((l, i) => (
                <p key={i} className={i === 0 ? 'font-semibold' : 'text-sm'}>
                  {l}
                </p>
              ))}
              {c.empreendimento && <p className="mt-3 text-sm font-medium">{c.empreendimento}</p>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ─────────────── Tab 5 · Plano de estrutura ─────────────── */

export const EstruturaTab = ({ api }: { api: CentralTrafegoApi }) => {
  const uid = useId()
  const e = api.data.estrutura
  const set = api.setEstrutura

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Plano de estrutura</h2>
        </CardTitle>
        <CardDescription>
          Monte a estrutura da campanha antes de subir no gerenciador. Dados inseridos por você,
          salvos no navegador.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id={`${uid}-e-nome`}
            label="Nome da campanha"
            value={e.nomeCampanha}
            onChange={(v) => set({ nomeCampanha: v })}
            placeholder="Ex.: SKY — Leads — Agronômica — [CT]"
          />
          <TextField
            id={`${uid}-e-obj`}
            label="Objetivo da campanha"
            value={e.objetivo}
            onChange={(v) => set({ objetivo: v })}
            placeholder="Ex.: Leads (geração de contatos)"
          />
          <MoneyField
            id={`${uid}-e-od`}
            label="Orçamento diário (R$)"
            value={e.orcamentoDiario}
            onChange={(v) => set({ orcamentoDiario: v })}
          />
          <MoneyField
            id={`${uid}-e-ot`}
            label="Orçamento total (R$)"
            value={e.orcamentoTotal}
            onChange={(v) => set({ orcamentoTotal: v })}
          />
          <TextField
            id={`${uid}-e-kpis`}
            label="KPIs de acompanhamento"
            value={e.kpis}
            onChange={(v) => set({ kpis: v })}
            placeholder="Ex.: CPL até R$ 40, CTR acima de 1,5%"
          />
          <TextField
            id={`${uid}-e-criativo`}
            label="Formato do criativo"
            value={e.criativoFormato}
            onChange={(v) => set({ criativoFormato: v })}
            placeholder="Ex.: vídeo 30s + carrossel"
          />
        </div>
        <TextField
          id={`${uid}-e-publico`}
          label="Público principal"
          value={e.publicoPrincipal}
          onChange={(v) => set({ publicoPrincipal: v })}
          placeholder="Ex.: interessados em imóveis, raio de 5 km do lançamento"
        />
        <TextField
          id={`${uid}-e-pos`}
          label="Posicionamento"
          value={e.posicionamento}
          onChange={(v) => set({ posicionamento: v })}
          placeholder="Ex.: único lançamento com lazer completo na região"
        />
        <TextField
          id={`${uid}-e-gancho`}
          label="Gancho da oferta"
          value={e.ganchoOferta}
          onChange={(v) => set({ ganchoOferta: v })}
          placeholder="Ex.: entrada facilitada direto com a incorporadora"
        />
        <TextField
          id={`${uid}-e-etapas`}
          label="Etapas da campanha"
          value={e.etapas}
          onChange={(v) => set({ etapas: v })}
          placeholder={
            '1. Públicos frios (vídeo institucional)\n2. Remarketing 7 dias (oferta)\n3. Retargeting de cadastro'
          }
          textarea
        />
        <TextField
          id={`${uid}-e-obs`}
          label="Observações"
          value={e.observacoes}
          onChange={(v) => set({ observacoes: v })}
          placeholder="Exclusões, regras de otimização, cuidados…"
          textarea
        />
      </CardContent>
    </Card>
  )
}
