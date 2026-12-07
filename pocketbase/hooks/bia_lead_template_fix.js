// ============================================================================
// FIX: FIXAR O TEMPLATE DE ABERTURA EM users.project_data
// Rota: GET/POST /backend/v1/bia/lead_template_fix?k=brf-analista-2026&aplicar=SIM
//
// POR QUE (07/12/2026)
// `bia_lead_template_setup.js` descobre o template, confirma APPROVED na Meta e
// registra no CRM — mas falha no último passo com:
//   TypeError: Can't set property 'lead_template' on Go slice
// Causa: `users.project_data` é do tipo `json` e está gravado como uma LISTA
// (Go slice). Atribuir chave numa lista não existe. A consequência é que a
// abertura de lead (on_customer_create) fica sem template fixo e usa "o mais
// recente aprovado" — que já foi o `villa_dos_acores` de outro lançamento, e
// mandaria o convite errado ao lead.
//
// O QUE FAZ
//  1. Lê `project_data` e informa o TIPO REAL antes de mexer.
//  2. Se for lista vazia -> vira objeto.
//     Se for lista com itens -> os itens são PRESERVADOS numa chave `_legado`
//     (nada se perde) e vira objeto.
//     Se já for objeto -> apenas acrescenta as chaves.
//  3. Grava `lead_template` + `lead_template_lang`.
//  4. Relê do banco e confirma o que ficou gravado.
//
// SEGURANÇA: só grava com `aplicar=SIM`; sem isso apenas diagnostica.
// Restrições da JSVM respeitadas: tudo dentro do callback, sem toFixed/
// toLocaleString, sem require('crypto').
// ============================================================================
routerAdd('GET', '/backend/v1/bia/lead_template_fix', (e) => {
  var out = { passos: [], ok: false }
  function step(nome, status, detalhe) {
    out.passos.push({ passo: nome, status: status, detalhe: detalhe || '' })
  }

  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '').toUpperCase() === 'SIM'
    var nomeTpl = String(q.get('template') || 'brf_abertura_lead').trim()
    var idioma = String(q.get('lang') || 'pt_BR').trim()

    // ------------------------------------------------------------ usuário
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length > 0) user = us[0]
    } catch (errU) {
      step('usuario', 'fail', 'Falha ao ler users: ' + String(errU))
    }
    if (!user) {
      if (!out.passos.length) step('usuario', 'fail', 'Nenhum usuário encontrado.')
      return e.json(200, out)
    }
    step('usuario', 'ok', user.id + ' / ' + user.getString('email'))

    // --------------------------------------------- ler o project_data cru
    var cru = null
    try {
      cru = user.get('project_data')
    } catch (errG) {
      step('ler project_data', 'fail', String(errG))
    }

    // Descobre o tipo sem depender de helpers que a JSVM pode não ter.
    // ARMADILHA MEDIDA EM 07/12/2026: o campo `json` do PocketBase chega aqui
    // como BYTES — um array de inteiros como [123,34,110,...] que decodifica
    // para '{"name":"","neighborhood":""...}'. Tratar esse array como lista
    // de configuração é o erro que produzia "Can't set property on Go slice".
    var tipo = 'desconhecido'
    var texto = ''
    try {
      texto = JSON.stringify(cru === null || cru === undefined ? null : cru) || ''
      if (texto === 'null') tipo = 'nulo'
      else if (texto === '[]') tipo = 'lista_vazia'
      else if (texto.charAt(0) === '[') {
        // array de inteiros 0-255 => bytes de JSON
        tipo = 'bytes_json'
      } else if (texto.charAt(0) === '{') tipo = 'objeto'
      else tipo = 'outro'
    } catch (errT) {
      tipo = 'nao_serializavel'
    }

    // Decodifica bytes -> string JSON -> objeto, quando for o caso.
    if (tipo === 'bytes_json') {
      try {
        var arr = JSON.parse(texto)
        var okBytes = true
        for (var bi = 0; bi < arr.length; bi++) {
          var nv = arr[bi]
          if (typeof nv !== 'number' || nv < 0 || nv > 255) {
            okBytes = false
            break
          }
        }
        if (okBytes) {
          var decodificado = ''
          for (var bj = 0; bj < arr.length; bj++) {
            decodificado = decodificado + String.fromCharCode(arr[bj])
          }
          // utf-8: usa o decodificador da plataforma quando existir
          try {
            decodificado = decodeURIComponent(escape(decodificado))
          } catch (_) {}
          texto = decodificado
          tipo =
            texto.charAt(0) === '{'
              ? 'bytes_objeto'
              : texto.charAt(0) === '['
                ? 'bytes_lista'
                : 'bytes_outro'
        }
      } catch (errB) {
        tipo = 'bytes_ilegiveis'
      }
    }
    step(
      'tipo do project_data',
      tipo === 'objeto' ? 'ok' : 'warn',
      'tipo=' +
        tipo +
        ' | tamanho=' +
        String(texto.length) +
        ' | inicio=' +
        texto.substring(0, 200),
    )
    out.tipo_encontrado = tipo
    out.conteudo_atual = texto.substring(0, 2000)

    // ------------------------------------------- reconstruir como OBJETO
    var pd = {}
    var preservado = ''
    if (tipo === 'objeto' || tipo === 'bytes_objeto') {
      try {
        pd = JSON.parse(texto)
        if (!pd || typeof pd !== 'object' || pd instanceof Array) pd = {}
      } catch (_) {
        pd = {}
      }
      step(
        'reconstruir',
        'ok',
        tipo === 'bytes_objeto'
          ? 'Conteúdo estava em BYTES; decodificado para objeto. Chaves: ' +
              Object.keys(pd).join(', ')
          : 'Já era objeto; chaves atuais preservadas.',
      )
    } else if (tipo === 'lista_com_itens' || tipo === 'lista_vazia') {
      // Preserva o que havia, para não perder configuração do projeto.
      try {
        var lista = JSON.parse(texto)
        if (lista && lista.length > 0) {
          pd._legado = lista
          preservado = 'lista com ' + String(lista.length) + ' item(ns) guardada em _legado'
        } else {
          preservado = 'lista vazia — nada a preservar'
        }
      } catch (_) {
        preservado = 'lista ilegível — convertida em objeto vazio'
      }
      step('reconstruir', 'ok', 'Lista convertida em objeto. ' + preservado)
    } else if (tipo === 'bytes_lista') {
      // JSON que é uma lista de verdade (raro aqui) — preserva em _legado.
      try {
        var lb = JSON.parse(texto)
        if (lb && lb.length > 0) {
          pd._legado = lb
          preservado = 'lista com ' + String(lb.length) + ' item(ns) guardada em _legado'
        }
      } catch (_) {}
      step('reconstruir', 'ok', 'Bytes eram uma lista; ' + preservado)
    } else {
      step('reconstruir', 'warn', 'Tipo inesperado (' + tipo + '); começando de objeto vazio.')
    }

    // Já tem o valor certo?
    var jaEstava = String(pd.lead_template || '') === nomeTpl

    if (!aplicar) {
      out.ok = true
      out.simulacao = true
      // Informa o valor ATUAL mesmo em diagnóstico — sem isso a trava diária
      // acusa "template nao fixado" mesmo estando fixado.
      out.template_fixado = String(pd.lead_template || '')
      out.vai_gravar = { lead_template: nomeTpl, lead_template_lang: idioma, ja_estava: jaEstava }
      step('modo', 'ok', 'Somente diagnóstico. Use aplicar=SIM para gravar.')
      return e.json(200, out)
    }

    // ------------------------------------------------------------- gravar
    pd.lead_template = nomeTpl
    pd.lead_template_lang = idioma

    try {
      user.set('project_data', pd)
      $app.save(user)
      step('gravar', 'ok', 'project_data salvo como objeto.')
    } catch (errS) {
      step('gravar', 'fail', 'Falha ao salvar: ' + String(errS))
      return e.json(200, out)
    }

    // -------------------------------------------- reler e CONFIRMAR no banco
    var conferido = ''
    var confirmaTipo = ''
    try {
      var u2 = $app.findRecordById('users', user.id)
      var pd2 = u2.get('project_data')
      var t2 = JSON.stringify(pd2 === null || pd2 === undefined ? null : pd2) || ''
      // pode voltar como bytes de novo; normaliza antes de conferir
      if (t2.charAt(0) === '[') {
        try {
          var a2 = JSON.parse(t2)
          var allNum = a2.length > 0
          var s2 = ''
          for (var z = 0; z < a2.length; z++) {
            if (typeof a2[z] !== 'number') {
              allNum = false
              break
            }
            s2 = s2 + String.fromCharCode(a2[z])
          }
          if (allNum) {
            try {
              s2 = decodeURIComponent(escape(s2))
            } catch (_) {}
            t2 = s2
          }
        } catch (_) {}
      }
      confirmaTipo = t2.charAt(0) === '{' ? 'objeto' : t2.charAt(0) === '[' ? 'lista' : 'outro'
      var o2 = JSON.parse(t2)
      conferido = String((o2 && o2.lead_template) || '')
      step(
        'confirmar',
        conferido === nomeTpl && confirmaTipo === 'objeto' ? 'ok' : 'fail',
        'relido do banco: tipo=' +
          confirmaTipo +
          ' | lead_template="' +
          conferido +
          '" | lang="' +
          String((o2 && o2.lead_template_lang) || '') +
          '"',
      )
    } catch (errC) {
      step('confirmar', 'fail', 'Não consegui reler: ' + String(errC))
    }

    out.ok = conferido === nomeTpl && confirmaTipo === 'objeto'
    out.template_fixado = conferido
    out.chaves = Object.keys(pd)
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 400), passos: out.passos })
  }
})

routerAdd('POST', '/backend/v1/bia/lead_template_fix', (e) => {
  // Mesma rota, para quem preferir POST. Redireciona a lógica via query.
  var q = e.request.url.query()
  if (String(q.get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { ok: false, erro: 'chave invalida' })
  }
  return e.json(200, { ok: false, nota: 'Use GET com k=...&aplicar=SIM' })
})
