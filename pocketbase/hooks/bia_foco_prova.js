// ===========================================================================
// PROVA DO FOCO NO EMPREENDIMENTO — mostra o que o motor escolhe, turno a turno
//
// GET /backend/v1/bia/foco/prova?k=brf-analista-2026&falas=...&falas=...
//
// Reproduz EXATAMENTE a regra de hoje do ai_auto_reply.js:
//   - a mensagem atual do cliente tem prioridade;
//   - o histórico (só o que o CLIENTE disse) completa quando ela não aponta nada.
// Para cada fala, mostra qual lançamento entra em foco e por quê.
//
// Serve para conferir sem gastar IA e sem tocar em cliente real.
// ===========================================================================
routerAdd('GET', '/backend/v1/bia/foco/prova', (e) => {
  const app = $app
  try {
    const q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    // falas = o que o cliente disse, na ordem
    let falas = q.getAll ? q.getAll('falas') : []
    if (!falas || !falas.length) {
      // roteiro padrão: reproduz a conversa real do SKY de 05/12
      falas = [
        'Tenho interesse no SKY na Agronômica.',
        'Se eu quiser mais de uma vaga dupla, teria possibilidade?',
        'Eu poderia adquirir e unificar duas unidades para ter mais duas vagas?',
        'Qual seria o valor dessas unidades, então?',
        'Uai, nós estávamos falando do Sky.',
      ]
    }

    const launches = app.findRecordsByFilter('launches', "status = 'publicado'", '-created', 50, 0)

    const decide = (historicoArr, mensagemAtual) => {
      const textoAgora = String(mensagemAtual || '').toLowerCase()
      const textoAntes = historicoArr.join(' ').toLowerCase()

      for (let i = 0; i < launches.length; i++) {
        const lItem = launches[i]
        const termos = [
          lItem.getString('name') || '',
          lItem.getString('slug') || '',
          lItem.getString('enterprise_name') || '',
        ]
        let kws = lItem.get('keywords')
        if (typeof kws === 'string') {
          try {
            kws = JSON.parse(kws)
          } catch (_) {
            kws = [kws]
          }
        }
        if (Array.isArray(kws)) {
          for (let x = 0; x < kws.length; x++) termos.push(String(kws[x]))
        }

        const acerta = (onde) =>
          termos.some((term) => {
            const t = String(term || '')
              .trim()
              .toLowerCase()
            return t.length > 2 && onde.includes(t)
          })

        const agora = acerta(textoAgora)
        const antes = acerta(textoAntes)
        if (agora || antes) {
          return {
            lancamento: lItem.getString('enterprise_name') || lItem.getString('name'),
            como: agora ? 'citado nesta mensagem' : 'mantido pelo historico da conversa',
          }
        }
      }
      return { lancamento: null, como: 'nenhum — atendimento generico' }
    }

    const historico = []
    const linhas = []
    for (let t = 0; t < falas.length; t++) {
      const fala = String(falas[t])
      const r = decide(historico, fala)
      linhas.push({
        turno: t + 1,
        cliente: fala,
        foco: r.lancamento,
        motivo: r.como,
      })
      historico.push(fala)
    }

    // e o comportamento ANTIGO, para comparação (só origem, sem conversa)
    const antigo = falas.map((f, i) => {
      const soOrigem = ''
      const textoAgora = String(f).toLowerCase()
      for (let k = 0; k < launches.length; k++) {
        const lItem = launches[k]
        const nomes = [
          lItem.getString('name') || '',
          lItem.getString('slug') || '',
          lItem.getString('enterprise_name') || '',
        ]
        const acerta = nomes.some((term) => {
          const t = String(term || '')
            .trim()
            .toLowerCase()
          return t.length > 2 && (soOrigem + textoAgora).includes(t)
        })
        if (acerta) return { turno: i + 1, foco: lItem.getString('enterprise_name') }
      }
      return { turno: i + 1, foco: null }
    })

    return e.json(200, {
      ok: true,
      regra_atual: linhas,
      comportamento_antigo: antigo,
      explicacao:
        'A regra atual mantem o empreendimento pelo historico; a antiga so olhava a origem do cadastro, entao a partir da 2a fala ela perdia o SKY.',
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
