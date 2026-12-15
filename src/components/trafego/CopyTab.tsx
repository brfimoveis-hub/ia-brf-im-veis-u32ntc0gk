// Aba 4 · Gerador de copy — portado verbatim do HTML original.
// 3 variações por template, campos separados com contadores, checklist de
// conformidade, exportar copies .txt.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  CONFORM_ITEMS,
  copyText,
  downloadText,
  montarVariacoes,
  type CopyVariacao,
} from '@/lib/trafego-core'
import { conformStore, copiesStore, copyCfgStore, notifyCtdChange } from '@/lib/trafego-store'

export default function CopyTab({
  notificar,
}: {
  notificar: (message: string, variant?: 'default' | 'destructive') => void
}) {
  const [cfg, setCfg] = useState<Record<string, string>>(() => copyCfgStore.get())
  const [errTipo, setErrTipo] = useState('')
  const [errLocal, setErrLocal] = useState('')
  const [variacoes, setVariacoes] = useState<CopyVariacao[]>(() => copiesStore.get())
  const [fTitulo, setFTitulo] = useState('')
  const [fTexto, setFTexto] = useState('')
  const [fDesc, setFDesc] = useState('')
  const [conform, setConform] = useState<Record<string, boolean>>(() => conformStore.get())

  function setField(key: string, value: string) {
    setCfg((c) => {
      const next = { ...c, [key]: value }
      copyCfgStore.set(next)
      return next
    })
  }

  function gerar() {
    const tipo = (cfg.gTipo || '').trim()
    const local = (cfg.gLocal || '').trim()
    setErrTipo(tipo ? '' : 'Informe o tipo de imóvel.')
    setErrLocal(local ? '' : 'Informe bairro ou cidade.')
    if (!tipo || !local) {
      notificar('Preencha os campos obrigatórios.', 'destructive')
      return
    }
    const d = {
      tipo,
      local,
      preco: (cfg.gPreco || '').trim(),
      dif1: (cfg.gDif1 || '').trim(),
      dif2: (cfg.gDif2 || '').trim(),
      dif3: (cfg.gDif3 || '').trim(),
      publico: (cfg.gPublico || '').trim(),
      objetivo: cfg.gObjetivo || 'whatsapp',
      tom: cfg.gTom || 'direto',
    }
    const geradas = montarVariacoes(d)
    setVariacoes(geradas)
    copiesStore.set(geradas)
    notifyCtdChange()
    fillFields(geradas[0])
    notificar('3 variações geradas.')
  }

  function fillFields(v: CopyVariacao) {
    setFTitulo(v.titulo)
    setFTexto(v.texto)
    setFDesc(v.descricao)
  }

  async function copiarVariacao(v: CopyVariacao) {
    const txt = `${v.titulo}\n\n${v.texto}\n\n${v.descricao}`
    const res = await copyText(txt)
    if (res === 'ok') notificar('Variação copiada.')
    else if (res === 'erro') notificar('Não foi possível copiar.', 'destructive')
    else notificar('Copie manualmente o texto da variação.', 'destructive')
  }

  function exportarCopies() {
    const list = variacoes.length ? variacoes : copiesStore.get()
    if (!list.length) {
      notificar('Gere as variações antes de exportar.', 'destructive')
      return
    }
    const txt = list
      .map(
        (v, i) =>
          `VARIAÇÃO ${i + 1}\nTítulo: ${v.titulo}\nTexto: ${v.texto}\nDescrição: ${v.descricao}\n`,
      )
      .join('\n')
    downloadText('copies-anuncios.txt', txt)
    notificar('Arquivo de copies baixado.')
  }

  function toggleConform(i: number, checked: boolean) {
    const next = { ...conform, [String(i)]: checked }
    setConform(next)
    conformStore.set(next)
  }

  const campos = [
    {
      key: 'gTipo',
      label: 'Tipo de imóvel',
      placeholder: 'Ex.: apartamento de 2 dormitórios',
      error: errTipo,
    },
    {
      key: 'gLocal',
      label: 'Bairro / cidade',
      placeholder: 'Ex.: Barão Geraldo, Campinas',
      error: errLocal,
    },
    {
      key: 'gPreco',
      label: 'Preço ou faixa',
      placeholder: 'Ex.: a partir de R$ 480 mil',
      error: '',
    },
    { key: 'gDif1', label: 'Diferencial 1', placeholder: 'Ex.: 2 vagas de garagem', error: '' },
    { key: 'gDif2', label: 'Diferencial 2', placeholder: 'Ex.: a 5 min do campus', error: '' },
    { key: 'gDif3', label: 'Diferencial 3', placeholder: 'Ex.: área de lazer completa', error: '' },
    { key: 'gPublico', label: 'Público-alvo', placeholder: 'Ex.: famílias com filhos', error: '' },
  ] as const

  return (
    <div>
      <div className="mb-4">
        <h2 className="ctd-h2">Gerador de copy</h2>
        <p className="ctd-note">
          Monte variações de anúncio por templates. Revise sempre preço, condições e dados antes de
          publicar.
        </p>
      </div>

      {/* Dados do anúncio */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Dados do anúncio</h3>
        <p className="ctd-note mb-3">Preencha os campos. Nenhum dado é inventado pelo gerador.</p>
        <form
          noValidate
          className="ctd-grid ctd-cols-3 gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            gerar()
          }}
        >
          {campos.map((c) => (
            <div key={c.key} className="ctd-field">
              <Label htmlFor={`g-${c.key}`} className="ctd-field-label">
                {c.label}
              </Label>
              <Input
                id={`g-${c.key}`}
                className="ctd-input"
                placeholder={c.placeholder}
                autoComplete="off"
                value={cfg[c.key] || ''}
                onChange={(e) => setField(c.key, e.target.value)}
              />
              <div className="ctd-error" role="alert">
                {c.error}
              </div>
            </div>
          ))}
          <div className="ctd-field">
            <Label htmlFor="g-objetivo" className="ctd-field-label">
              Objetivo
            </Label>
            <select
              id="g-objetivo"
              className="ctd-input"
              value={cfg.gObjetivo || 'whatsapp'}
              onChange={(e) => setField('gObjetivo', e.target.value)}
            >
              <option value="whatsapp">Lead no WhatsApp</option>
              <option value="visita">Agendar visita</option>
              <option value="cadastro">Cadastro no site</option>
            </select>
          </div>
          <div className="ctd-field">
            <Label htmlFor="g-tom" className="ctd-field-label">
              Tom
            </Label>
            <select
              id="g-tom"
              className="ctd-input"
              value={cfg.gTom || 'direto'}
              onChange={(e) => setField('gTom', e.target.value)}
            >
              <option value="direto">Direto</option>
              <option value="aspiracional">Aspiracional</option>
              <option value="urgencia">Urgência</option>
              <option value="investidor">Investidor</option>
            </select>
          </div>
          <div className="ctd-field ctd-align-end">
            <Button type="submit" variant="secondary" className="ctd-btn">
              Gerar 3 variações
            </Button>
          </div>
        </form>
      </div>

      {/* Variações geradas */}
      <div className="ctd-grid ctd-cols-3 gap-3 mb-4">
        {variacoes.length ? (
          variacoes.map((v, i) => (
            <div key={i} className="ctd-copy-variant flex flex-col gap-2">
              <span className="ctd-badge-secondary w-fit">Variação {i + 1}</span>
              <strong className="break-words">{v.titulo}</strong>
              <p className="ctd-note m-0 whitespace-pre-line">{v.texto}</p>
              <div className="ctd-note break-words">Descrição: {v.descricao}</div>
              <Button type="button" variant="outline" size="sm" onClick={() => copiarVariacao(v)}>
                Copiar
              </Button>
            </div>
          ))
        ) : (
          <p className="ctd-note">Preencha o formulário para gerar as variações.</p>
        )}
      </div>

      {/* Campos separados para edição */}
      <div className="ctd-card">
        <h3 className="ctd-h3">Campos separados para edição</h3>
        <p className="ctd-note mb-3">
          Título com limite de 40 caracteres. Use o contador para ajustar.
        </p>
        <div className="flex flex-col gap-3">
          <div className="ctd-field">
            <Label htmlFor="fTitulo" className="ctd-field-label">
              Título
            </Label>
            <Input
              id="fTitulo"
              className="ctd-input"
              maxLength={80}
              value={fTitulo}
              autoComplete="off"
              onChange={(e) => setFTitulo(e.target.value)}
            />
            <div
              className={fTitulo.length > 40 ? 'ctd-char-count ctd-char-over' : 'ctd-char-count'}
            >
              {fTitulo.length}/40
            </div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="fTexto" className="ctd-field-label">
              Texto principal
            </Label>
            <Textarea
              id="fTexto"
              rows={4}
              className="ctd-input"
              value={fTexto}
              onChange={(e) => setFTexto(e.target.value)}
            />
            <div className="ctd-char-count">{fTexto.length} caracteres</div>
          </div>
          <div className="ctd-field">
            <Label htmlFor="fDesc" className="ctd-field-label">
              Descrição
            </Label>
            <Input
              id="fDesc"
              className="ctd-input"
              value={fDesc}
              autoComplete="off"
              onChange={(e) => setFDesc(e.target.value)}
            />
            <div className="ctd-char-count">{fDesc.length} caracteres</div>
          </div>
        </div>
      </div>

      {/* Checklist de conformidade + Exportar */}
      <div className="ctd-grid ctd-cols-2 gap-4 mt-4">
        <div className="ctd-card">
          <h3 className="ctd-h3">Checklist de conformidade</h3>
          <p className="ctd-note mb-3">Confirme cada item antes de publicar.</p>
          <div role="group" aria-label="Checklist de conformidade">
            {CONFORM_ITEMS.map((txt, i) => {
              const checked = !!conform[String(i)]
              return (
                <div
                  key={i}
                  className={checked ? 'ctd-check-item ctd-check-done' : 'ctd-check-item'}
                >
                  <Checkbox
                    id={`cf-${i}`}
                    checked={checked}
                    onCheckedChange={(c) => toggleConform(i, c === true)}
                  />
                  <Label htmlFor={`cf-${i}`} className="ctd-check-label">
                    {txt}
                  </Label>
                </div>
              )
            })}
          </div>
        </div>
        <div className="ctd-card">
          <h3 className="ctd-h3">Exportar copies</h3>
          <p className="ctd-note mb-3">Baixa um arquivo de texto com todas as variações geradas.</p>
          <Button type="button" variant="outline" onClick={exportarCopies}>
            Exportar copies (.txt)
          </Button>
        </div>
      </div>
    </div>
  )
}
