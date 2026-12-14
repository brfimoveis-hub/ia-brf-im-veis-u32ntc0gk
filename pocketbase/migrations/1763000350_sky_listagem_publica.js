/// <reference path="../pb_data/types.d.ts" />
/**
 * Correção: SKY (LM347, slug sky-agronomica) não aparecia na listagem pública
 * de lançamentos. Diferença apurada no banco contra os registros que aparecem
 * (Vistage 9uikd63og40je1z, Villa dos Açores qddd0u8ppy4u917):
 *   - launches.landing_theme do SKY estava vazio (os demais têm tema) — listagens
 *     que montam o card a partir do tema/estilo caem fora sem ele;
 *   - properties.is_active do imóvel LM347 podia estar falso — filtro clássico de
 *     "sincronização com o site".
 * Migration idempotente: só preenche o que está vazio/falso, NUNCA sobrescreve
 * nada que já esteja preenchido, e não toca em nenhum outro registro.
 */
migrate(
  (app) => {
    // 1) launches: landing_theme do SKY, apenas se vazio
    try {
      const skyLaunch = app.findFirstRecordByFilter('launches', "slug = 'sky-agronomica'")
      if (skyLaunch) {
        let theme = null
        try {
          theme = skyLaunch.get('landing_theme')
        } catch (_) {
          theme = null
        }
        let hasTheme = false
        try {
          if (theme) {
            const parsed = typeof theme === 'string' ? JSON.parse(theme) : theme
            hasTheme = !!(parsed && parsed.primaryColor)
          }
        } catch (_) {
          hasTheme = false
        }
        if (!hasTheme) {
          // Tema PRÓPRIO do SKY (azul/Baía Norte) — nada de copiar o verde do Vistage
          skyLaunch.set('landing_theme', {
            primaryColor: '#0369a1',
            accentColor: '#0ea5e9',
            badgeText: 'Lançamento Exclusivo Agronômica',
          })
          app.save(skyLaunch)
          console.log(
            '[sky_listagem_publica] launches.landing_theme preenchido para sky-agronomica',
          )
        } else {
          console.log('[sky_listagem_publica] launches.landing_theme já preenchido — nada a fazer')
        }
      } else {
        console.log('[sky_listagem_publica] launch sky-agronomica não encontrado — no-op')
      }
    } catch (e) {
      console.log('[sky_listagem_publica] erro launches: ' + e)
    }

    // 2) properties: is_active = true para o imóvel LM347, apenas se falso
    try {
      const skyProp = app.findFirstRecordByFilter('properties', "code = 'LM347'")
      if (skyProp) {
        const active = skyProp.get('is_active')
        if (active === false || active === undefined || active === null) {
          skyProp.set('is_active', true)
          app.save(skyProp)
          console.log('[sky_listagem_publica] properties.is_active=true para LM347')
        } else {
          console.log('[sky_listagem_publica] properties LM347 já ativo — nada a fazer')
        }
      } else {
        console.log('[sky_listagem_publica] property LM347 não encontrada — no-op')
      }
    } catch (e) {
      console.log('[sky_listagem_publica] erro properties: ' + e)
    }
  },
  (app) => {
    // rollback: não restaura estados vazios anteriores de forma destrutiva — no-op seguro
  },
  '1763000350_sky_listagem_publica.js',
)
