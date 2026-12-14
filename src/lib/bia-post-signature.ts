/**
 * Assinatura PADRÃO da Bia nas legendas geradas pelo Gerador de Legenda da Agenda de Posts.
 *
 * Regra do dono: toda legenda GERADA pela Bia (botão "Sugerir com a Bia" em /posts) sai
 * automaticamente assinada, com chamado ao WhatsApp dela. Legendas escritas manualmente
 * pelo usuário NUNCA são alteradas — a assinatura é aplicada apenas no retorno do
 * endpoint da Bia, no cliente, sem tocar em hooks ou no motor da Bia.
 *
 * Nota Constituição v7.1: o "zero telefone literal" vale para RESPOSTA DE CONVERSA da Bia.
 * Em POST de redes sociais a assinatura é conteúdo do post (decisão do dono), e é aplicada
 * FORA do gerador — nenhuma validação/sanitização do gerador é afetada.
 */

export const BIA_POST_SIGNATURE_LINE = 'Bia — Assistente Virtual BRF Imóveis'

export const BIA_POST_WHATSAPP_INVITE_DEFAULT =
  '📱 Fale com a Bia, nossa assistente virtual: 48 99209-8050'

export function buildBiaPostWhatsAppInviteLaunch(launchName: string): string {
  const name = launchName.trim()
  if (!name) return BIA_POST_WHATSAPP_INVITE_DEFAULT
  return `📱 Quer valores e planta do ${name}? Chama a Bia no WhatsApp — ela responde na hora, 24h: 48 99209-8050`
}

/** Linhas fixas de assinatura (sem o texto da legenda). */
export function buildBiaPostSignatureLines(launchName?: string | null): string {
  const invite = launchName
    ? buildBiaPostWhatsAppInviteLaunch(launchName)
    : BIA_POST_WHATSAPP_INVITE_DEFAULT
  return `${BIA_POST_SIGNATURE_LINE}\n${invite}`
}

/**
 * Verifica se a legenda já contém a assinatura (linha de assinatura + chamado WhatsApp),
 * para nunca duplicar em "Recriar Legenda" ou em legendas que a Bia já assinou.
 */
export function captionHasBiaSignature(caption: string): boolean {
  return caption.includes(BIA_POST_SIGNATURE_LINE) && caption.includes('48 99209-8050')
}

/**
 * Anexa a assinatura PADRÃO ao final de uma legenda GERADA pela Bia.
 * Idempotente: se já houver assinatura, devolve a legenda intacta.
 * Use SOMENTE no retorno do gerador da Bia — nunca em texto digitado pelo usuário.
 */
export function appendBiaPostSignature(caption: string, launchName?: string | null): string {
  const base = (caption || '').replace(/\s+$/, '')
  if (!base) return base
  if (captionHasBiaSignature(base)) return base
  return `${base}\n\n${buildBiaPostSignatureLines(launchName)}`
}
