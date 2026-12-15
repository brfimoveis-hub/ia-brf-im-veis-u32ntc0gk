// ============================================================================
// Correção do WhatsApp da Bia nos lançamentos — auditoria wa.me (14/12)
//
// O lançamento SKY - Agronômica (LM347, id d4e1du27wdyfxsv) estava com
// cta_whatsapp_number vazio: qualquer landing genérica que monta o botão de
// WhatsApp a partir do record (padrão VistageLandingPublic/LaunchLanding)
// ficava SEM botão ou caía no fallback. Idempotente: só grava quando vazio.
// Número canônico da Bia: 5548992098050 (nunca o do Mauro 5548999728050).
// ============================================================================

migrate(
  (app) => {
    var rec = null
    try {
      rec = app.findRecordById('launches', 'd4e1du27wdyfxsv')
    } catch (e) {
      console.log('[MIGRATION wa-me-bia] SKY d4e1du27wdyfxsv não encontrado: ' + String(e))
      return
    }
    var changed = false
    if (rec.getString('cta_whatsapp_number') === '') {
      rec.set('cta_whatsapp_number', '5548992098050')
      changed = true
    }
    if (rec.getString('cta_default_message') === '') {
      rec.set(
        'cta_default_message',
        'Olá Bia! Vim pela página do SKY - Agronômica e quero conhecer as unidades com vista para a Baía Norte.',
      )
      changed = true
    }
    if (changed) {
      // saveNoValidate: os campos longos pré-existentes do SKY (description,
      // sales_arguments) excedem o max 5000 e a validação completa do save()
      // rejeitaria o registro inteiro. Gravamos só o que interessa.
      app.saveNoValidate(rec)
      console.log('[MIGRATION wa-me-bia] SKY (LM347): cta_whatsapp_number=5548992098050 gravado')
    }
  },
  (app) => {
    var rec = null
    try {
      rec = app.findRecordById('launches', 'd4e1du27wdyfxsv')
    } catch (e) {
      return
    }
    if (rec.getString('cta_whatsapp_number') === '5548992098050') {
      rec.set('cta_whatsapp_number', '')
      rec.set('cta_default_message', '')
      app.saveNoValidate(rec)
    }
  },
)
