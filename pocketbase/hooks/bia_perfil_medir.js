/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// MEMÓRIA DO CLIENTE — mede e grava o perfil, sem o motor
// Rota: GET /backend/v1/bia/perfil?k=brf-analista-2026&id=<customer>&aplicar=SIM
//
// POR QUE (07/12/2026)
// Prova no simulador: cliente diz "2 quartos no Centro até 450 mil" e a Bia
// apresenta o AP346. Na mensagem seguinte ("e aceita financiamento?") ela
// REPETE a ficha inteira do mesmo AP346 em vez de só responder a pergunta.
// Causa provável: o perfil do cliente não é gravado/lido, então ela trata cada
// turno como se ainda não soubesse nada.
// Esta rota lê o perfil real do banco, sem depender do motor, para separar
// "não gravou" de "gravou e o motor não usa".
// ============================================================================
routerAdd('GET', '/backend/v1/bia/perfil', (e) => {
  var out = { ok: false }
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var cid = String(q.get('id') || '').trim()
    if (!cid) return e.json(200, { ok: false, erro: 'informe &id=' })

    var c = null
    try {
      c = $app.findRecordById('customers', cid)
    } catch (errC) {
      return e.json(200, {
        ok: false,
        erro: 'cliente nao encontrado: ' + String(errC).substring(0, 120),
      })
    }

    var out2 = {
      ok: true,
      id: c.id,
      name: String(c.getString('name') || ''),
      status: String(c.getString('status') || ''),
      campos_perfil: [],
      perfil: null,
      perfil_tipo: '',
    }

    // quais campos ligados a perfil existem neste schema
    var candidatos = [
      'lead_profile_json',
      'lead_profile',
      'profile',
      'perfil_json',
      'ai_profile',
      'notes',
      'observacoes',
    ]
    for (var i = 0; i < candidatos.length; i++) {
      var v = null
      try {
        v = c.get(candidatos[i])
      } catch (_) {
        continue
      }
      if (v === null || v === undefined || v === '') continue
      out2.campos_perfil.push(candidatos[i])
      if (
        candidatos[i] === 'lead_profile_json' ||
        candidatos[i] === 'lead_profile' ||
        candidatos[i] === 'profile'
      ) {
        var txt = ''
        try {
          txt = JSON.stringify(v)
        } catch (_) {}
        out2.perfil = txt.substring(0, 2000)
        out2.perfil_tipo =
          txt.charAt(0) === '[' ? 'bytes_ou_lista' : txt.charAt(0) === '{' ? 'objeto' : 'outro'
      }
    }

    // procura a chave em qualquer campo do registro, sem supor o nome
    var temChave = false
    for (var cand in candidatos) {
    }
    try {
      var bruto = JSON.stringify(c)
      if (bruto.indexOf('bedrooms') !== -1 || bruto.indexOf('price_range') !== -1) {
        temChave = true
      }
    } catch (_) {}
    out2.registro_tem_dados_de_perfil = temChave

    return e.json(200, out2)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
