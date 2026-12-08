/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const EXPECTED_CHARS = 52038
    const EXPECTED_SHA = 'e8a9279b0d8f8fe6f8fc6c337cf5e78187e5825d224a09ec5ea7d00580f6740e'

    const rec = app.findFirstRecordByFilter('app_controls', "key = 'bia_instruction_canonica'")
    if (!rec) {
      throw new Error('[v15-metadata-fix] app_controls bia_instruction_canonica não encontrado')
    }

    const val = String(rec.get('value') || '')
    if (val.length !== EXPECTED_CHARS) {
      throw new Error(
        '[v15-metadata-fix] value tem tamanho inesperado: ' +
          val.length +
          ' (esperado ' +
          EXPECTED_CHARS +
          ')',
      )
    }

    rec.set('name', 'Instrução canônica da Bia')
    rec.set('is_active', true)
    rec.set(
      'metadata',
      JSON.stringify({
        version: 'v15-canonica',
        updated_by: 'bia-mae',
        updated_at: new Date().toISOString(),
        checksum: EXPECTED_SHA,
        reason: 'Implantação v15 (arquivo INSTRUCAO-CANONICA-BIA-7018a.md, literal)',
      }),
    )
    app.saveNoValidate(rec)
    console.log(
      '[v15-metadata-fix] metadata atualizado com checksum sha256 oficial e version v15-canonica',
    )
  },
  (app) => {},
)
