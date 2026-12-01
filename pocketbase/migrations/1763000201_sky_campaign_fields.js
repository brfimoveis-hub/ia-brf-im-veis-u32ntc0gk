/// <reference path="../pb_data/types.d.ts" />
// ============================================================================
// SKY CAMPAIGN — campos que faltaram na migração 1763000200
// Migração 1763000201
//
// O que aconteceu: a 1763000200 criou as coleções `wa_optout` e
// `wa_send_ledger` com sucesso, mas os campos adicionados em coleções
// EXISTENTES (remarketing_campaigns, remarketing_recipients) não foram
// gravados. Possível causa: validação das regras de acesso, ou o `app.save`
// da coleção alterada falhou silenciosamente no meio e reaplicou o schema
// anterior.
//
// Esta migração refaz APENAS os campos, com uma coleção por vez e uma
// verificação depois de cada save. Se algum falhar, o retorno diz qual.
//
// Idempotente: cada campo só é adicionado se ainda não existir.
// ============================================================================

migrate(
  (app) => {
    const relatorio = []

    // -------------------------------------------------- remarketing_campaigns
    try {
      const c = app.findCollectionByNameOrId('remarketing_campaigns')

      let temKind = false
      try {
        c.fields.getByName('kind')
        temKind = true
      } catch (_) {}

      if (!temKind) {
        c.fields.add(
          new TextField({
            name: 'kind',
            required: false,
            max: 30,
          }),
        )
      }

      let temCap = false
      try {
        c.fields.getByName('daily_cap')
        temCap = true
      } catch (_) {}
      if (!temCap) {
        c.fields.add(
          new NumberField({
            name: 'daily_cap',
            required: false,
            min: 1,
            max: 250,
            onlyInt: true,
          }),
        )
      }

      let temHoje = false
      try {
        c.fields.getByName('sent_today')
        temHoje = true
      } catch (_) {}
      if (!temHoje) {
        c.fields.add(
          new NumberField({
            name: 'sent_today',
            required: false,
            min: 0,
            onlyInt: true,
          }),
        )
      }

      let temDia = false
      try {
        c.fields.getByName('last_send_day')
        temDia = true
      } catch (_) {}
      if (!temDia) {
        c.fields.add(
          new TextField({
            name: 'last_send_day',
            required: false,
            max: 10,
          }),
        )
      }

      app.save(c)

      // confere
      const c2 = app.findCollectionByNameOrId('remarketing_campaigns')
      const nomes = ['kind', 'daily_cap', 'sent_today', 'last_send_day']
      for (let i = 0; i < nomes.length; i++) {
        let ok = true
        try {
          c2.fields.getByName(nomes[i])
        } catch (_) {
          ok = false
        }
        relatorio.push('campaigns.' + nomes[i] + '=' + (ok ? 'ok' : 'FALHOU'))
      }
    } catch (ex1) {
      relatorio.push('campaigns: ERRO ' + String(ex1).substring(0, 120))
    }

    // ------------------------------------------------ remarketing_recipients
    try {
      const r = app.findCollectionByNameOrId('remarketing_recipients')

      let temNome = false
      try {
        r.fields.getByName('primeiro_nome')
        temNome = true
      } catch (_) {}
      if (!temNome) {
        r.fields.add(
          new TextField({
            name: 'primeiro_nome',
            required: false,
            max: 80,
          }),
        )
      }

      let temMotivo = false
      try {
        r.fields.getByName('motivo_falha')
        temMotivo = true
      } catch (_) {}
      if (!temMotivo) {
        r.fields.add(
          new TextField({
            name: 'motivo_falha',
            required: false,
            max: 200,
          }),
        )
      }

      let temResp = false
      try {
        r.fields.getByName('respondeu_em')
        temResp = true
      } catch (_) {}
      if (!temResp) {
        r.fields.add(
          new DateField({
            name: 'respondeu_em',
            required: false,
          }),
        )
      }

      app.save(r)

      const r2 = app.findCollectionByNameOrId('remarketing_recipients')
      const nomes2 = ['primeiro_nome', 'motivo_falha', 'respondeu_em']
      for (let j = 0; j < nomes2.length; j++) {
        let ok2 = true
        try {
          r2.fields.getByName(nomes2[j])
        } catch (_) {
          ok2 = false
        }
        relatorio.push('recipients.' + nomes2[j] + '=' + (ok2 ? 'ok' : 'FALHOU'))
      }
    } catch (ex2) {
      relatorio.push('recipients: ERRO ' + String(ex2).substring(0, 120))
    }

    console.log('[1763000201] ' + relatorio.join(' | '))
  },
  (app) => {
    try {
      const c = app.findCollectionByNameOrId('remarketing_campaigns')
      const n1 = ['kind', 'daily_cap', 'sent_today', 'last_send_day']
      for (let i = 0; i < n1.length; i++) {
        try {
          c.fields.removeByName(n1[i])
        } catch (_) {}
      }
      app.save(c)
    } catch (_) {}
    try {
      const r = app.findCollectionByNameOrId('remarketing_recipients')
      const n2 = ['primeiro_nome', 'motivo_falha', 'respondeu_em']
      for (let j = 0; j < n2.length; j++) {
        try {
          r.fields.removeByName(n2[j])
        } catch (_) {}
      }
      app.save(r)
    } catch (_) {}
  },
)
