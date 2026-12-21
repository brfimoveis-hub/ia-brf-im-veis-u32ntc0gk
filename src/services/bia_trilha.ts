import pb from '@/lib/pocketbase/client'

/**
 * Fonte do painel "Como a Bia pensa": registros system_logs type='bia_trilha',
 * gravados pelo motor (ai_auto_reply.js) ao fim de cada mensagem processada.
 * Leitura leve: getList página 1 com perPage pequeno e filtro de data recente —
 * NUNCA varredura total (lição do incidente dos 6.000 clientes).
 */

export interface BiaTrilhaPayload {
  customer_id?: string
  conversation_id?: string
  canal?: string
  cliente?: string
  mensagem_cliente?: string
  resposta?: string
  etapa?: string
  trilha?: {
    ag1?: string
    ag2?: string
    ag3?: string
    ag4?: string
    ag_base?: string
    ag7?: string
    ag6?: string
  }
}

export interface BiaTrilhaLog {
  id: string
  type: string
  message: string
  payload: BiaTrilhaPayload | string | null
  created: string
}

/** janela de leitura (dias) — mantém a query enxuta e indexada */
const JANELA_DIAS = 14

export function parseTrilhaPayload(raw: BiaTrilhaLog['payload']): BiaTrilhaPayload {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as BiaTrilhaPayload
  try {
    return JSON.parse(String(raw)) as BiaTrilhaPayload
  } catch {
    return {}
  }
}

export async function getBiaTrilha(perPage = 10): Promise<BiaTrilhaLog[]> {
  const desde = new Date(Date.now() - JANELA_DIAS * 24 * 60 * 60 * 1000)
  const res = await pb.collection('system_logs').getList<BiaTrilhaLog>(1, perPage, {
    sort: '-created',
    filter: `type = 'bia_trilha' && created >= '${desde.toISOString().replace('T', ' ').substring(0, 19)}'`,
  })
  return res.items || []
}
