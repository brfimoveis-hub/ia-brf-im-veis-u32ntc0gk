// PAINEL VIVO DA CAMPANHA SKY (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/painel?k=brf-analista-2026
//
// Responde HTML (não JSON) para o Mauro abrir no celular e ver a campanha
// andando. Lê os mesmos system_logs que o publicador grava — nada é inventado.
// Recarrega sozinho a cada 60 s.
//
// Cada linha = um dos 30 criativos: quantas vezes já saiu e o último link.
routerAdd('GET', '/backend/v1/bia/sky/painel', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }

    var okRecs = []
    var falhaRecs = []
    try {
      okRecs = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_ok'", '-created', 500, 0)
    } catch (_) {}
    try {
      var mais = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_ok'",
        '-created',
        400,
        500,
      )
      for (var mi = 0; mi < (mais ? mais.length : 0); mi++) okRecs.push(mais[mi])
    } catch (_) {}
    try {
      falhaRecs = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_falha'",
        '-created',
        20,
        0,
      )
    } catch (_) {}

    function br(iso) {
      var s = String(iso || '')
      if (!s) return '—'
      try {
        var d = new Date(s.replace(' ', 'T') + (s.indexOf('Z') === -1 ? 'Z' : ''))
        var b = new Date(d.getTime() - 3 * 3600 * 1000)
        var dd = String(b.getUTCDate()).padStart(2, '0')
        var mm = String(b.getUTCMonth() + 1).padStart(2, '0')
        var hh = String(b.getUTCHours()).padStart(2, '0')
        var mi2 = String(b.getUTCMinutes()).padStart(2, '0')
        return dd + '/' + mm + ' ' + hh + ':' + mi2
      } catch (_) {
        return s.substring(0, 16)
      }
    }

    var porPost = {}
    var ultimoN = 0
    var ultimoLink = ''
    var ultimoQuando = ''
    for (var i = 0; i < okRecs.length; i++) {
      var det = {}
      try {
        det = JSON.parse(String(okRecs[i].getString('details') || '{}'))
      } catch (_) {}
      var n = parseInt(String(det.n || 0), 10)
      if (!n) continue
      if (!porPost[n]) porPost[n] = { vezes: 0, link: '', quando: '' }
      porPost[n].vezes++
      if (!porPost[n].link && det.permalink) {
        porPost[n].link = String(det.permalink)
        porPost[n].quando = String(okRecs[i].getString('created') || '')
      }
      if (i === 0) {
        ultimoN = n
        ultimoLink = String(det.permalink || '')
        ultimoQuando = String(okRecs[i].getString('created') || '')
      }
    }

    // relógio de Brasília
    var agora = new Date()
    var bAgora = new Date(agora.getTime() - 3 * 3600 * 1000)
    var hhA = bAgora.getUTCHours()
    var miA = bAgora.getUTCMinutes()
    var horaLocal = String(hhA).padStart(2, '0') + ':' + String(miA).padStart(2, '0')

    // próximo slot da janela 07:00-21:30
    var proxSlot = '—'
    var minAgora = hhA * 60 + miA
    if (minAgora < 420) proxSlot = '07:00'
    else if (minAgora <= 1290)
      proxSlot = String(hhA).padStart(2, '0') + ':' + (miA < 30 ? '30' : '00 (próxima hora)')
    if (minAgora >= 420 && minAgora <= 1290) {
      var alvo = minAgora % 30 === 0 ? minAgora : Math.ceil(minAgora / 30) * 30
      var hA = Math.floor(alvo / 60)
      var mA = alvo % 60
      proxSlot = String(hA).padStart(2, '0') + ':' + String(mA).padStart(2, '0')
    }

    var totalAlvo = 900
    var ok = okRecs.length
    var pct = totalAlvo ? (100 * ok) / totalAlvo : 0

    var linhas = ''
    for (var nn = 1; nn <= 30; nn++) {
      var st = porPost[nn] || { vezes: 0, link: '', quando: '' }
      var cor = st.vezes === 0 ? '#64748b' : st.vezes >= 15 ? '#16a34a' : '#d97706'
      var rot = st.vezes + '/30'
      linhas +=
        '<tr><td class="n">' +
        (nn < 10 ? '0' + nn : nn) +
        '</td>' +
        '<td><span class="b" style="background:' +
        cor +
        '">' +
        rot +
        '</span></td>' +
        '<td class="w">' +
        (st.quando ? br(st.quando) : '—') +
        '</td>' +
        '<td>' +
        (st.link ? '<a href="' + st.link + '" target="_blank">ver</a>' : '—') +
        '</td></tr>'
    }

    var falhasHtml = ''
    for (var f = 0; f < falhaRecs.length; f++) {
      var df = {}
      try {
        df = JSON.parse(String(falhaRecs[f].getString('details') || '{}'))
      } catch (_) {}
      falhasHtml +=
        '<li><b>post ' +
        (df.n || '?') +
        '</b> ' +
        br(falhaRecs[f].getString('created')) +
        ' — ' +
        String(df.erro || falhaRecs[f].getString('message') || '').substring(0, 160) +
        '</li>'
    }
    if (!falhasHtml) falhasHtml = '<li class="v">Nenhuma falha registrada.</li>'

    var html =
      '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta http-equiv="refresh" content="60">' +
      '<title>SKY · campanha</title><style>' +
      '*{box-sizing:border-box}body{margin:0;background:#0b0f14;color:#e8eaf0;font-family:-apple-system,Segoe UI,Roboto,sans-serif}' +
      '.w{max-width:760px;margin:0 auto;padding:20px 14px 50px}' +
      'h1{font-size:18px;margin:0 0 3px}.s{color:#94a3b8;font-size:12px;margin-bottom:16px}' +
      '.k{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-bottom:14px}' +
      '.c{background:#141b24;border:1px solid #1f2a37;border-radius:11px;padding:11px}' +
      '.c .l{font-size:10px;letter-spacing:.07em;color:#8b98a9;text-transform:uppercase}' +
      '.c .v{font-size:22px;font-weight:700;margin-top:4px}.c .v small{font-size:11px;color:#8b98a9}' +
      '.bar{height:9px;background:#1f2a37;border-radius:99px;overflow:hidden;margin-bottom:16px}' +
      '.bar>i{display:block;height:100%;background:linear-gradient(90deg,#c9a227,#e8c766);width:' +
      pct.toFixed(1) +
      '%}' +
      'table{width:100%;border-collapse:collapse;font-size:13px}' +
      'th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#8b98a9;padding:7px 8px;border-bottom:1px solid #1f2a37}' +
      'td{padding:7px 8px;border-bottom:1px solid #161e27}td.n{font-weight:700;color:#c9a227;width:36px}' +
      'td.w{color:#8b98a9;font-size:11px;white-space:nowrap}.b{display:inline-block;padding:2px 8px;border-radius:99px;color:#fff;font-size:11px;font-weight:700}' +
      'h2{font-size:13px;margin:22px 0 8px}ul{margin:0;padding-left:16px;font-size:12px;color:#c3ccd8;line-height:1.6}' +
      '.v{color:#64748b;list-style:none;margin-left:-16px}a{color:#7dd3fc;text-decoration:none}' +
      '</style></head><body><div class="w">' +
      '<h1>SKY · Agronômica — campanha no @brfimoveis</h1>' +
      '<div class="s">30 posts por dia, de 30 em 30 min, 07:00–21:30 · 30 dias · agora ' +
      horaLocal +
      ' · atualiza a cada 60 s</div>' +
      '<div class="k"><div class="c"><div class="l">Publicados</div><div class="v">' +
      ok +
      ' <small>/ ' +
      totalAlvo +
      '</small></div></div>' +
      '<div class="c"><div class="l">Progresso</div><div class="v">' +
      pct.toFixed(1) +
      '<small>%</small></div></div>' +
      '<div class="c"><div class="l">Falhas</div><div class="v">' +
      falhaRecs.length +
      '</div></div></div>' +
      '<div class="bar"><i></i></div>' +
      '<div class="s">Último: post ' +
      (ultimoN || '—') +
      (ultimoQuando ? ' em ' + br(ultimoQuando) : '') +
      (ultimoLink ? ' — <a href="' + ultimoLink + '" target="_blank">abrir</a>' : '') +
      ' · próximo horário: ' +
      proxSlot +
      '</div>' +
      '<table><thead><tr><th>#</th><th>Rodadas</th><th>Último envio</th><th>Link</th></tr></thead><tbody>' +
      linhas +
      '</tbody></table>' +
      '<h2>Falhas recentes</h2><ul>' +
      falhasHtml +
      '</ul>' +
      '</div></body></html>'

    return e.html(200, html)
  } catch (fatal) {
    return e.html(500, '<pre>erro: ' + String(fatal).substring(0, 300) + '</pre>')
  }
})
