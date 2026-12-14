import { describe, it, expect } from 'vitest'
import {
  BIA_POST_SIGNATURE_LINE,
  BIA_POST_WHATSAPP_INVITE_DEFAULT,
  appendBiaPostSignature,
  captionHasBiaSignature,
  buildBiaPostWhatsAppInviteLaunch,
} from '../lib/bia-post-signature'

describe('Assinatura PADRÃO da Bia nas legendas de posts gerados', () => {
  it('anexa assinatura + chamado WhatsApp padrão no final da legenda gerada', () => {
    const out = appendBiaPostSignature('Apartamento novo no Centro de Florianópolis! 🏙️')
    expect(out).toContain('Apartamento novo no Centro de Florianópolis! 🏙️')
    expect(out.trimEnd().endsWith(BIA_POST_WHATSAPP_INVITE_DEFAULT)).toBe(true)
    expect(out).toContain(BIA_POST_SIGNATURE_LINE)
    expect(out).toContain('48 99209-8050')
  })

  it('em post de lançamento, o chamado cita o empreendimento em foco', () => {
    const out = appendBiaPostSignature('Legenda do lançamento SKY.', 'SKY')
    expect(out).toContain('Quer valores e planta do SKY?')
    expect(out).toContain('Chama a Bia no WhatsApp')
    expect(out).toContain('48 99209-8050')
    expect(buildBiaPostWhatsAppInviteLaunch('Terrá')).toContain('do Terrá')
  })

  it('é idempotente: não duplica a assinatura se ela já existe', () => {
    const once = appendBiaPostSignature('Legenda base.', 'SKY')
    const twice = appendBiaPostSignature(once, 'SKY')
    expect(twice).toBe(once)
  })

  it('legenda que a Bia já devolveu assinada não recebe blocos duplicados', () => {
    const alreadySigned =
      'Legenda.\n\nBia — Assistente Virtual BRF Imóveis\n📱 Fale com a Bia, nossa assistente virtual: 48 99209-8050'
    expect(captionHasBiaSignature(alreadySigned)).toBe(true)
    expect(appendBiaPostSignature(alreadySigned)).toBe(alreadySigned)
  })

  it('não mexe em texto vazio nem adiciona assinatura sem corpo de legenda', () => {
    expect(appendBiaPostSignature('')).toBe('')
    expect(appendBiaPostSignature('   ')).toBe('')
  })

  it('nome de lançamento em branco cai no chamado padrão', () => {
    expect(buildBiaPostWhatsAppInviteLaunch('   ')).toBe(BIA_POST_WHATSAPP_INVITE_DEFAULT)
  })
})
