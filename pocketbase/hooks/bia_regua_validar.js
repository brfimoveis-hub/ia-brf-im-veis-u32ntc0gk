// VALIDAÇÃO — as consultas da régua realmente funcionam com os dados reais?
// GET /backend/v1/bia/regua/validar
// Read-only. Roda as MESMAS consultas do cron_bia_persistence.js e compara com
// a contagem bruta, para provar se o filtro novo (tags !~ 'opt_out') está
// incluindo ou excluindo quem não deveria.
//
// MOTIVO (03/12/2026): tags é campo JSON. Em SQL, `NULL LIKE '%x%'` é NULL e
// `NOT NULL` também é NULL — o registro some do resultado. Se muitos clientes
// têm tags vazias, o filtro novo pode estar zerando a fila em silêncio.
routerAdd('GET', '/backend/v1/bia/regua/validar', (e) => {
  var out = { ok: true, agora: new Date().toISOString() }
  var agoraIso = new Date().toISOString()

  // ---- total bruto, sem filtro nenhum ----
  try {
    var bruto = $app.findRecordsByFilter('customers', '', '-created', 5000, 0)
    out.total_bruto = bruto.length
    var comTags = 0
    var semTags = 0
    var tagVazia = 0
    for (var i = 0; i < bruto.length; i++) {
      var t = bruto[i].get('tags')
      if (t === null || t === undefined || t === '') {
        semTags++
        continue
      }
      if (Array.isArray(t) && t.length === 0) {
        tagVazia++
        continue
      }
      comTags++
    }
    out.tags = {
      com_tags_preenchidas: comTags,
      com_tags_nulas_ou_vazias: semTags + tagVazia,
      detalhe: { nulas: semTags, array_vazio: tagVazia },
    }
  } catch (err0) {
    out.erro_bruto = String(err0).substring(0, 200)
  }

  // ---- (A) a query de AGENDADOS exatamente como está no código ----
  try {
    var qA =
      "next_follow_up_at != '' && next_follow_up_at <= '" +
      agoraIso +
      "' && tags !~ 'opt_out' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && (persistence_status = 'ativo' || persistence_status = 'aguardando_momento' || persistence_status = '') && is_blocked = false"
    var rA = $app.findRecordsByFilter('customers', qA, '-next_follow_up_at', 2000, 0)
    out.query_agendados = rA.length
  } catch (errA) {
    out.erro_query_agendados = String(errA).substring(0, 200)
  }

  // ---- (B) a MESMA query SEM o filtro de tag (para comparar) ----
  try {
    var qB =
      "next_follow_up_at != '' && next_follow_up_at <= '" +
      agoraIso +
      "' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && (persistence_status = 'ativo' || persistence_status = 'aguardando_momento' || persistence_status = '') && is_blocked = false"
    var rB = $app.findRecordsByFilter('customers', qB, '-next_follow_up_at', 2000, 0)
    out.query_agendados_sem_filtro_tag = rB.length
    out.diferenca_por_causa_da_tag = out.query_agendados_sem_filtro_tag - out.query_agendados
  } catch (errB) {
    out.erro_query_sem_tag = String(errB).substring(0, 200)
  }

  // ---- (C) query de IDLE (quem nunca recebeu) ----
  try {
    var qC =
      "tags !~ 'opt_out' && tags !~ 'telefone_invalido' && tags !~ 'erro_numero_whatsapp' && tags !~ 'lead_campanha' && tags !~ 'landing_vistage' && tags !~ 'campanha_vistage' && source != 'landing_vistage' && source != 'campanha_vistage' && (persistence_status = 'ativo' || persistence_status = '' || persistence_status = null) && is_blocked = false && (next_follow_up_at = '' || next_follow_up_at = null) && (follow_up_step = '' || follow_up_step = null)"
    var rC = $app.findRecordsByFilter('customers', qC, '-updated', 2000, 0)
    out.query_idle = rC.length
  } catch (errC) {
    out.erro_query_idle = String(errC).substring(0, 200)
  }

  // ---- (D) prova com um registro imaginário: tags nulas entram ou não? ----
  try {
    var nulas = $app.findRecordsByFilter('customers', "tags !~ 'opt_out'", '-created', 3000, 0)
    out.teste_tag_nula_passa = nulas.length
    var soNulas = 0
    for (var k = 0; k < nulas.length; k++) {
      var tt = nulas[k].get('tags')
      if (tt === null || tt === undefined || tt === '') soNulas++
    }
    out.dos_que_passaram_tinham_tags_nulas = soNulas
  } catch (errD) {
    out.erro_teste_nula = String(errD).substring(0, 200)
  }

  return e.json(200, out)
})
