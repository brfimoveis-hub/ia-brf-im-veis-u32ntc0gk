/// Cópia de Controle Meta (09/12/2026) — pedido do dono (Mauro).
///
/// Grava o Business Manager ID informado pelo dono (1054807507098125,
/// confirmado no BM dele) em app_controls, chave meta_business_manager_id.
/// O campo não existe no users; app_controls é list/view público e o painel
/// de conexões e os hooks já leem dele diretamente (padrão bia_rules_registry).
///
/// Migration idempotente: só cria o registro se ele ainda não existir
/// (único por key, idx_app_controls_key). NUNCA sobrescreve um valor já
/// gravado. Down: não remove (o painel de controle leria vazio).

migrate(
  (app) => {
    var bmId = '1054807507098125'
    var existing = null
    try {
      existing = app.findFirstRecordByFilter('app_controls', "key = 'meta_business_manager_id'")
    } catch (_) {
      existing = null // 'sql: no rows' => não existe ainda
    }

    if (existing) {
      // Idempotente: já existe => nada a fazer, nunca sobrescrever.
      return
    }

    var col = app.findCollectionByNameOrId('app_controls')
    var rec = new Record(col)
    rec.set('key', 'meta_business_manager_id')
    rec.set('name', 'Business Manager ID da conta Meta (BRF Imóveis)')
    rec.set('value', bmId)
    rec.set('is_active', true)
    rec.set('metadata', {
      business_manager_id: bmId,
      origem:
        'informado pelo dono (Mauro) e confirmado no Business Manager dele; exibido na Cópia de Controle Meta (/configuracoes/meta)',
    })
    rec.set(
      'description',
      'ID do Business Manager usado como business_id nos deep-links do Gerenciador de Anúncios e Events Manager, exibidos na Cópia de Controle Meta. Somente leitura no painel (fonte: app_controls).',
    )
    app.save(rec)
  },
  (app) => {
    // down: configuration read by the control-copy panel; não remover.
  },
)
