// RELÓGIO E FUSO — mostra como o backend calcula a hora de Brasília.
// GET /backend/v1/bia/relogio
// Read-only. Serve para provar se a janela 8h-18h está sendo calculada certo.
routerAdd('GET', '/backend/v1/bia/relogio', (e) => {
  var out = { ok: true }
  var agora = new Date()
  out.servidor = {
    iso_utc: agora.toISOString(),
    epoch_ms: agora.getTime(),
    offset_minutos: agora.getTimezoneOffset(),
    tostring_local: String(agora),
    gethours_local: agora.getHours(),
    getutc_hours: agora.getUTCHours(),
  }

  // Cálculo que o cron usa (UTC explícito — correto)
  var brCorreto = new Date(agora.getTime() - 3 * 3600000)
  out.brasilia_calculo_correto = {
    iso: brCorreto.toISOString(),
    hora_via_getutc: brCorreto.getUTCHours(),
    dentro_da_janela_8_18: brCorreto.getUTCHours() >= 8 && brCorreto.getUTCHours() < 18,
  }

  // Cálculo ERRADO (subtrai 3h e usa getHours local — usado em convite_vistage_landing.js)
  var brErrado = new Date(agora.getTime() - 3 * 3600000)
  out.brasilia_calculo_errado = {
    iso: brErrado.toISOString(),
    hora_via_gethours: brErrado.getHours(),
    dentro_da_janela_8_18: brErrado.getHours() >= 8 && brErrado.getHours() < 18,
    erro_de_horas: brErrado.getHours() - brCorreto.getUTCHours(),
  }

  return e.json(200, out)
})
