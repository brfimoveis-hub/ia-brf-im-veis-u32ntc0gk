// Fuso oficial de exibição de data/hora: America/Sao_Paulo (horário de Brasília).
// PocketBase grava UTC; o fuso do dispositivo do usuário (navegador) pode variar e
// exibir horário errado. TODA formatação de data/hora nos painéis usa este helper,
// que fixa o timezone explicitamente — o horário exibido nunca depende do dispositivo.
export const TZ_BR = 'America/Sao_Paulo'

// Converte um Date para as partes de data/hora no fuso de Brasília.
// Uso interno; prefira os formatadores prontos abaixo.
export function brParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_BR,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') === '24' ? '00' : get('hour'),
    minute: get('minute'),
    second: get('second'),
    weekday: get('weekday'),
  }
}

const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

const WEEKDAYS_PT = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
]

const WEEKDAYS_PT_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

// Partes de um Date indexadas pelo dia da semana em Brasília (0=dom).
function weekdayIndex(weekdayShort: string) {
  const key = weekdayShort.toLowerCase().slice(0, 3)
  const idx = WEEKDAYS_PT_SHORT.indexOf(key)
  return idx >= 0 ? idx : new Date().getDay()
}

function normalizeDate(input: Date | string): Date | null {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input
  if (typeof input !== 'string' || !input) return null
  // PocketBase pode gravar "2026-12-14 18:44:00.000Z" (com espaço em vez de T).
  let s = input.trim()
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) {
    s = s.replace(' ', 'T')
    if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += 'Z'
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Data curta "dd/mm/aaaa" em Brasília. */
export function formatDateBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.day}/${p.month}/${p.year}`
}

/** Hora "HH:mm" em Brasília. */
export function formatTimeBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.hour}:${p.minute}`
}

/** Hora com segundos "HH:mm:ss" em Brasília. */
export function formatTimeSecBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.hour}:${p.minute}:${p.second}`
}

/** Data e hora "dd/mm/aaaa às HH:mm" em Brasília (equivale a toLocaleString('pt-BR')). */
export function formatDateTimeBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`
}

/** Data e hora compactas "dd/mm HH:mm" em Brasília. */
export function formatDateTimeShortBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`
}

/** Dia da semana curto por extenso ("seg.", "ter.") em Brasília. */
export function formatWeekdayShortBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  const full = WEEKDAYS_PT[weekdayIndex(p.weekday)]
  return `${full.slice(0, 3)}.`
}

/** "Est. seg. 14/12 às 15:44" — estimativa usada no cabeçalho de trilha de cadência. */
export function formatEstimatedBr(input: Date | string): string {
  return `Est. ${formatWeekdayShortBr(input)} ${formatDateBr(input).slice(0, 5)} às ${formatTimeBr(input)}`
}

/** Nome do mês/ano por extenso ("dezembro de 2026") em Brasília. */
export function formatMonthYearBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${MONTHS_PT[Number(p.month) - 1]} de ${p.year}`
}

/** Nome do dia da semana completo ("segunda-feira") em Brasília. */
export function formatWeekdayLongBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return WEEKDAYS_PT[weekdayIndex(p.weekday)]
}

/** Número de índice do dia no mês em Brasília (1-31). */
export function brDayOfMonth(input: Date | string): number {
  const d = normalizeDate(input)
  if (!d) return 1
  return Number(brParts(d).day)
}

/** "seg", "ter"... — abreviatura do dia da semana em Brasília (usada em grids de agenda). */
export function formatWeekdayAbbrBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return WEEKDAYS_PT_SHORT[weekdayIndex(p.weekday)]
}

/** Chave "aaaa-mm-dd" do dia em Brasília (para agrupar/Comparar dias com fuso fixo). */
export function brDateKey(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const p = brParts(d)
  return `${p.year}-${p.month}-${p.day}`
}

/** Diferença em minutos entre agora e a data (relativa — não depende de fuso de exibição). */
export function minutesAgo(input: Date | string): number {
  const d = normalizeDate(input)
  if (!d) return 0
  return Math.floor((Date.now() - d.getTime()) / 60000)
}

/** Tempo relativo estilo WhatsApp ("Agora", "12min", "15:44", "HOJE", "Ontem", "Sex", "14/12") em Brasília. */
export function formatRelativeBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const mins = minutesAgo(d)
  if (mins < 1) return 'Agora'
  if (mins < 60) return `${mins}min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return formatTimeBr(d)
  const now = new Date()
  if (brDateKey(d) === brDateKey(now)) return 'HOJE'
  if (brDateKey(d) === brDateKey(new Date(now.getTime() - 86400000))) return 'Ontem'
  if (hours < 24 * 7) return formatWeekdayAbbrBr(d)
  return formatDateBr(d).slice(0, 5)
}

/** Tempo decorrido estilo date-fns ("há 5 minutos", "há 2 horas", "há 3 dias") em Brasília. */
export function formatDistanceToNowBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const secs = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000))
  if (secs < 60) return 'agora mesmo'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `há ${mins} minuto${mins === 1 ? '' : 's'}`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `há ${hours} hora${hours === 1 ? '' : 's'}`
  const days = Math.floor(hours / 24)
  if (days < 30) return `há ${days} dia${days === 1 ? '' : 's'}`
  const months = Math.floor(days / 30)
  if (months < 12) return `há ${months} ${months === 1 ? 'mês' : 'meses'}`
  const years = Math.floor(days / 365)
  return `há ${years} ano${years === 1 ? '' : 's'}`
}

/** Divisor de dia estilo chat: "HOJE" / "ONTEM" / dia da semana / data longa, em Brasília. */
export function formatDayDividerBr(input: Date | string): string {
  const d = normalizeDate(input)
  if (!d) return ''
  const now = new Date()
  const p = brParts(d)
  const pNow = brParts(now)
  const pYesterday = brParts(new Date(now.getTime() - 86400000))
  if (p.day === pNow.day && p.month === pNow.month && p.year === pNow.year) return 'HOJE'
  if (p.day === pYesterday.day && p.month === pYesterday.month && p.year === pYesterday.year)
    return 'ONTEM'
  const daysDiff = Math.round((now.getTime() - d.getTime()) / 86400000)
  if (daysDiff < 7) return formatWeekdayLongBr(d).toUpperCase()
  return `${p.day} de ${MONTHS_PT[Number(p.month) - 1]}${p.year !== pNow.year ? ` de ${p.year}` : ''}`
}
