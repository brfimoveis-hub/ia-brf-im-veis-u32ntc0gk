/// <reference path="../pb_data/types.d.ts" />

/**
 * Prova de runtime da extração HTML do ai_knowledge_extract.js — mesma lógica
 * que roda nos callbacks de create/update, copiada inline aqui (JSVM: sem
 * top-level compartilhado, sem require de módulo local). Valores inventados,
 * estrutura fiel dos landings HTML (head/style/script gigantes antes do body).
 * GET /backend/v1/ai-knowledge/html-extract-prova
 */
routerAdd('GET', '/backend/v1/ai-knowledge/html-extract-prova', (c) => {
  try {
    // Amostra fiel: shell Skip (CSS/JS milhares de linhas) + body com conteúdo.
    const htmlAmostra = [
      '<!DOCTYPE html>',
      '<html lang="pt-BR" data-theme="dark">',
      '<head>',
      '<title>EMPREENDIMENTO X · Bairro Y — Agende uma apresentação</title>',
      '<style>',
      ':root { color-scheme: light dark; --accent: #2563eb; --bg: #f8f9fb; }',
      '.hero { position: relative; min-height: 100vh; display: flex; align-items: flex-end; }',
      '.facts-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 40px 24px; }',
      '.site-header { position: fixed; top: 0; padding: 22px 0; transition: background 0.35s ease; }',
      '/* shell css comentário */ @media (prefers-color-scheme: dark) { :root { --text: #eef1f6; } }',
      '</style>',
      '<script>',
      '(function () { "use strict";',
      '  var fmt = { num: function (v) { return new Intl.NumberFormat("pt-BR").format(v); } };',
      '  window.skipChart = { bar: function (el, cfg) { return cfg; } };',
      '  document.addEventListener("click", function (e) { return e; });',
      '})();',
      '</scr' + 'ipt>',
      '</head>',
      '<body>',
      '<header><nav><a href="#inicio">EMPREENDIMENTO X</a></nav></header>',
      '<main>',
      '<section class="hero" id="inicio">',
      '<span class="eyebrow-pill">Agronômica · Cidade Z · SC</span>',
      '<p class="muted">Na Agronômica, entre o Centro e a Trindade.</p>',
      '<h1>EMPREENDIMENTO X</h1>',
      '<p class="subtitle">Endereços assim existem uma única vez.</p>',
      '<p class="support">48 apartamentos. Dois por andar. Todos com vista para o mar.</p>',
      '</section>',
      '<section class="facts">',
      '<div class="fact-num">48</div>',
      '<div class="fact-label">apartamentos</div>',
      '<div class="fact-cap">Unidades em uma única torre</div>',
      '<div class="fact-num">3 ou 4</div>',
      '<div class="fact-label">suítes</div>',
      '<div class="fact-cap">Conforme a tipologia</div>',
      '</section>',
      '<section id="localizacao">',
      '<h2>Na Avenida Central, entre o Centro e a praia.</h2>',
      '<div class="tl-time">350 m</div>',
      '<div class="tl-name">Orla da cidade</div>',
      '</section>',
      '<footer>',
      '<div>WhatsApp do atendimento: (00) 00000-0000</div>',
      '<p class="legal">Material informativo, sem valor de proposta.</p>',
      '</footer>',
      '</main>',
      '<!-- comentário que também some -->',
      '</body>',
      '</html>',
    ].join('\n')

    // ===== kbUtf8Decode (idêntica ao hook de create/update) =====
    function kbUtf8Decode(bytes) {
      let out = ''
      let i = 0
      while (i < bytes.length) {
        const b = bytes[i]
        if (b < 0x80) {
          out += String.fromCharCode(b)
          i += 1
        } else if (b >> 5 === 0x6) {
          out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
          i += 2
        } else if (b >> 4 === 0xe) {
          out += String.fromCharCode(
            ((b & 0xf) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
          )
          i += 3
        } else {
          out += String.fromCharCode(
            ((b & 0x7) << 18) |
              ((bytes[i + 1] & 0x3f) << 12) |
              ((bytes[i + 2] & 0x3f) << 6) |
              (bytes[i + 3] & 0x3f),
          )
          i += 4
        }
      }
      return out
    }

    // ===== kbHtmlToText (idêntica ao hook de create/update) =====
    function kbHtmlToText(raw) {
      let html = String(raw || '')
      html = html.replace(/<head[\s\S]*?<\/head\s*>/gi, ' ')
      html = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1\s*>/gi, ' ')
      html = html.replace(/<!--[\s\S]*?-->/g, ' ')
      html = html.replace(
        /<\/(p|div|section|article|header|footer|main|nav|h[1-6]|li|tr|table|ul|ol|blockquote|figcaption|button|label|select|option|form)\s*>/gi,
        '\n',
      )
      html = html.replace(/<br\s*\/?>/gi, '\n')
      html = html.replace(/<[^>]+>/g, ' ')
      html = html
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
      html = html
        .split('\n')
        .map(function (l) {
          return l.replace(/\s+/g, ' ').trim()
        })
        .filter(Boolean)
        .join('\n')
      return html.trim()
    }

    // Caminho EXATO do hook: corpo da resposta HTTP chega como array de bytes
    // (fileRes.body). TextEncoder dá esse array a partir da string da amostra.
    const bytesAmostra = new TextEncoder().encode(htmlAmostra)
    const decodificado = kbUtf8Decode(bytesAmostra)

    const texto = kbHtmlToText(decodificado)
    const linhas = texto.split('\n')
    const temCss = /color-scheme|--accent|hero\s*\{|@media|skipChart|addEventListener/.test(texto)
    const termos = {}
    const esperados = ['apartamentos', 'suítes', 'Agronômica']
    for (let t = 0; t < esperados.length; t++) {
      termos[esperados[t]] = texto.indexOf(esperados[t]) !== -1
    }

    // UTF-8 ok = acento sobreviveu ao decode byte a byte do HTML completo
    const utf8Ok = decodificado.indexOf('Agronômica') !== -1

    return c.json(200, {
      success: true,
      utf8_decode_ok: utf8Ok,
      texto_len: texto.length,
      total_linhas: linhas.length,
      contem_css_js_shell: temCss,
      termos_encontrados: termos,
      primeiras_linhas: linhas.slice(0, 20),
      amostra_final: linhas.slice(-6),
    })
  } catch (err) {
    return c.json(500, { error: 'Prova falhou: ' + String(err) })
  }
})
