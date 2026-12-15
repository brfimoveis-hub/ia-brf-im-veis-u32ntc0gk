// Stores de localStorage da Central de Tráfego Imobiliário — chaves "ctd-*",
// mesma persistência por navegador do HTML original. Nada vai para o banco.
import {
  makeStore,
  CFG_DEFAULT,
  type CtdConfig,
  type CampanhaRow,
  type NichoRow,
  type CopyVariacao,
} from './trafego-core'

export const cfgStore = makeStore<CtdConfig>('ctd-config', CFG_DEFAULT)
export const campanhasStore = makeStore<CampanhaRow[]>('ctd-campanhas', [])
export const checklistStore = makeStore<Record<string, boolean>>('ctd-checklist', {})
export const nichosStore = makeStore<NichoRow[]>('ctd-nichos', [])
export const faixaStore = makeStore<{ min: number; max: number }>('ctd-faixa', {
  min: 400000,
  max: 900000,
})
export const copiesStore = makeStore<CopyVariacao[]>('ctd-copies', [])
export const notasStore = makeStore<string>('ctd-notas', '')
export const abaStore = makeStore<string>('ctd-aba', 'painel')
export const conformStore = makeStore<Record<string, boolean>>('ctd-conform', {})
export const copyCfgStore = makeStore<Record<string, string>>('ctd-cfg', {})

// Evento para a página re-renderizar quando qualquer store muda.
export function notifyCtdChange() {
  window.dispatchEvent(new Event('ctd-dados-mudaram'))
}

export function clearAllCtdData() {
  const keys = [
    'ctd-config',
    'ctd-campanhas',
    'ctd-checklist',
    'ctd-nichos',
    'ctd-faixa',
    'ctd-copies',
    'ctd-notas',
    'ctd-conform',
    'ctd-aba',
    'ctd-cfg',
  ]
  keys.forEach((k) => {
    try {
      localStorage.removeItem(k)
    } catch {
      /* storage indisponível */
    }
  })
}
