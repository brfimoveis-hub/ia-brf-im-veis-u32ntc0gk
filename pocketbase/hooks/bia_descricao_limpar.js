/// <reference path="../pb_data/types.d.ts" />

// ============================================================================
// LIMPEZA DE DESCRIÇÃO CORROMPIDA — repetição anômala de caractere
// Rota: GET /backend/v1/bia/descricao/limpar?k=brf-analista-2026&aplicar=SIM
//
// POR QUE (07/12/2026)
// Medido no estoque real: 3 descrições têm um FILL de caractere repetido que
// engoliu o meio do texto.
//   CS321  "Área construída" + 'ída' repetido ~1500x  -> perdeu o texto do meio
//   CS361  "Área construída" + 'ída' repetido ~1400x
//   AP334_DUP_INACTIVE  'ÁÁÁÁ...' (registro já inativo)
// O texto BOM está no começo e no FIM (ex.: "ída: 237,83 m dormitórios: 4 ...").
// Então a correção certa é remover SÓ a sequência repetida, preservando cabeça e
// cauda — nunca reescrever a descrição.
//
// O QUE FAZ
//  1. Procura sequência de um mesmo bloco (3..12 chars) repetido 8+ vezes.
//  2. Se a sequência tem 100+ chars (é lixo de verdade, não estilização),
//     remove apenas ela.
//  3. Mostra antes/depois e o que sobrou, para conferência.
//  4. Só grava com `aplicar=SIM`.
// Registro inativo é ignorado (não aparece para a Bia).
// ============================================================================
routerAdd('GET', '/backend/v1/bia/descricao/limpar', (e) => {
  var out = { ok: false, itens: [] }
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    var aplicar = String(q.get('aplicar') || '').toUpperCase() === 'SIM'

    var props = $app.findRecordsByFilter('properties', "id != ''", '-updated', 500, 0) || []

    for (var p = 0; p < props.length; p++) {
      var rec = props[p]
      var de = String(rec.getString('description') || '')
      if (de.length < 120) continue

      // acha a maior sequência de bloco repetido
      var melhorIni = -1
      var melhorFim = -1
      for (var t = 3; t <= 12; t++) {
        var i = 0
        while (i + t * 8 <= de.length) {
          var bloco = de.substring(i, i + t)
          var reps = 1
          var j = i + t
          while (j + t <= de.length && de.substring(j, j + t) === bloco) {
            reps++
            j += t
          }
          if (reps >= 8) {
            var tam = reps * t
            if (tam > melhorFim - melhorIni) {
              melhorIni = i
              melhorFim = i + tam
            }
            i = j
          } else {
            i++
          }
        }
      }

      if (melhorIni < 0) continue
      var tamanhoLixo = melhorFim - melhorIni
      if (tamanhoLixo < 100) continue // não é lixo de verdade

      var limpo = de.substring(0, melhorIni) + de.substring(melhorFim)
      var item = {
        code: String(rec.getString('code') || ''),
        ativo: rec.getBool('is_active'),
        antes: de.length,
        lixo: tamanhoLixo,
        depois: limpo.length,
        trecho_lixo: de.substring(melhorIni, melhorIni + 40),
        inicio_limpo: limpo.substring(0, 160),
        fim_limpo: limpo.length > 200 ? limpo.substring(limpo.length - 200) : '',
        acao: 'reportado',
      }

      if (aplicar && item.ativo) {
        try {
          rec.set('description', limpo)
          $app.saveNoValidate(rec)
          item.acao = 'limpo'
        } catch (errS) {
          item.acao = 'falhou: ' + String(errS).substring(0, 100)
        }
      } else if (!item.ativo) {
        item.acao = 'inativo — ignorado'
      }
      out.itens.push(item)
    }

    out.ok = true
    out.aplicado = aplicar
    out.total_corrompidos = out.itens.length
    if (!aplicar) out.nota = 'Somente diagnóstico. Use aplicar=SIM para gravar.'
    return e.json(200, out)
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 400), itens: out.itens })
  }
})
