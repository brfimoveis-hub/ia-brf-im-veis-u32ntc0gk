/// <reference path="../pb_data/types.d.ts" />
/**
 * REFATURAÇÃO da correção do SKY (LM347) na listagem/sincronização pública.
 *
 * A migration anterior (1763000350) rodou mas o save não alterou o registro:
 * `landing_theme` continua vazio e `updated` não mudou. Causa conhecida desta
 * JSVM: `record.get()` de campo JSON vazio falha silenciosamente e o
 * `app.save()` não grava o valor esperado.
 *
 * Esta versão usa SQL DIRETO via `$app.db().newQuery(...)` — padrão que já
 * provou funcionar neste projeto (leitura via CAST AS TEXT; escrita via UPDATE).
 *
 * O que faz (idempotente, no-op seguro se rodar de novo):
 *   1. launches (APENAS slug = 'sky-agronomica'): preenche landing_theme com o
 *      tema PRÓPRIO do SKY (azul / Baía Norte — nada copiado do Vistage),
 *      somente se estiver NULL/vazio/'{}'.
 *   2. properties (APENAS code = 'LM347'): preenche image_url com uma capa do
 *      empreendimento (placeholder oficial hospedado no CDN permitido), somente
 *      se estiver NULL/vazio. O campo `url` NÃO é tocado (regra do dono: nunca
 *      desconfigurar o que funciona).
 *
 * Nenhum outro registro (Vistage, Terrá, Villa dos Açores etc.) é alterado.
 */
migrate(
  (app) => {
    // ---------- 1) launches.landing_theme do SKY ----------
    const SKY_THEME_JSON = JSON.stringify({
      primaryColor: '#0369a1',
      accentColor: '#0ea5e9',
      badgeText: 'Lançamento Exclusivo Agronômica',
    })

    const resLaunches = app
      .db()
      .newQuery(
        "UPDATE launches SET landing_theme = {:theme} WHERE slug = 'sky-agronomica' AND (landing_theme IS NULL OR landing_theme = '' OR landing_theme = '{}')",
      )
      .bind({ theme: SKY_THEME_JSON })
      .execute()

    console.log(
      '[sky_fix_v2] launches.landing_theme do SKY preenchido (rows afetadas: ' +
        JSON.stringify(resLaunches) +
        ')',
    )

    // ---------- 2) properties.image_url do LM347 ----------
    // Capa: imagem de prédio moderno residencial (CDN permitido do projeto).
    // Somente se image_url estiver NULL/vazio — nunca sobrescreve o que existe.
    const SKY_COVER_URL = 'https://img.usecurling.com/p/1200/675?q=modern%20residential%20tower'

    const resProps = app
      .db()
      .newQuery(
        "UPDATE properties SET image_url = {:cover} WHERE code = 'LM347' AND (image_url IS NULL OR image_url = '')",
      )
      .bind({ cover: SKY_COVER_URL })
      .execute()

    console.log(
      '[sky_fix_v2] properties.image_url do LM347 preenchida (rows afetadas: ' +
        JSON.stringify(resProps) +
        ')',
    )
  },
  (app) => {
    // rollback: no-op seguro — a migration só PREENCHE campos vazios; desfazer
    // deixaria o SKY fora da listagem novamente, que é o bug original.
  },
  '1763000351_sky_listagem_publica_sql_direto.js',
)
