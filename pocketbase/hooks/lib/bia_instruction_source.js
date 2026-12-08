// ============================================================================
// FONTE ÚNICA DA INSTRUÇÃO DA BIA (decisão do dono Mauro, 08/12/2026)
//
// REGRA INVIOLÁVEL: a instrução da Bia tem UM lugar. Todos leem dele, todos
// gravam nele. Qualquer origem (painel, banco, script) altera pelo mesmo
// caminho. Instrução fora dele não vale.
//
//   O LUGAR: app_controls, key 'bia_instruction_canonica'
//     value     -> texto integral da instrução
//     metadata  -> { version, updated_by, updated_at, checksum }
//     is_active -> true
//
// IMPORTANTE (JSVM PocketBase): hooks NÃO compartilham escopo e NÃO existe
// require entre hooks. Este arquivo NÃO é importável — é a definição canônica
// dos dois caminhos. Cada hook que lê/gravar a instrução COPIA estas duas
// funções (mesmo padrão já provado em bia_rules_registry.js). Nenhum deles
// grava mais em users.bia_instructions nem em bia_learnings.rule_text.
//
// CHECKSUM: o JSVM do PocketBase não expõe sha256 de string; o checksum em
// metadata é um FNV-1a 64-bit (determinístico, estável entre leituras) usado
// para detectar mudança de texto. O valor exibido no painel/versionamento é
// este. Se um dia o PB expuser sha256, trocar só esta função.
// ============================================================================

function __biaInstructionChecksum(text) {
  var s = String(text || '')
  var h1 = 0x811c9dc5
  var h2 = 0x01000193
  var acc = 0
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i)
    h1 = h1 ^ code
    h1 = (h1 * 16777619) & 0xffffffff
    acc = (acc + code * (i + 1)) & 0x7fffffff
  }
  // assinatura combinada em hex — estável e sem Intl/crypto
  var hex = (function (n) {
    if (n < 0) n = n >>> 0
    var out = ''
    var digits = '0123456789abcdef'
    if (n === 0) return '0'
    while (n > 0) {
      out = digits[n % 16] + out
      n = Math.floor(n / 16)
    }
    return out
  })(h1 >>> 0)
  return 'fnv1a-' + hex + '-' + acc.toString(16)
}

// -------------------------------------------------------------
// LEITURA do caminho único — com fallback nesta ordem:
//   1) users.bia_instructions (primeiro user com texto)
//   2) bia_learnings ativo de maior priority
// Retorna { text, version, source: 'canonical'|'fallback' }.
// NUNCA lança: se tudo falhar, devolve texto vazio e source 'fallback'
// (o motor segue com o caminho antigo — regra de segurança do dono).
// -------------------------------------------------------------
function getCanonicalBiaInstruction(app) {
  var db = app || $app
  // 1) caminho único
  try {
    var rec = db.findFirstRecordByFilter(
      'app_controls',
      "key = 'bia_instruction_canonica' && is_active = true",
    )
    if (rec) {
      var value = rec.getString('value') || ''
      if (String(value).trim()) {
        var version = 'v11-canonica'
        try {
          var meta = rec.get('metadata')
          if (meta && typeof meta === 'object' && meta.version) version = String(meta.version)
          else {
            var txtMeta = rec.getString('metadata') || ''
            if (txtMeta) {
              try {
                var parsed = JSON.parse(txtMeta)
                if (parsed && parsed.version) version = String(parsed.version)
              } catch (_) {}
            }
          }
        } catch (_) {}
        return { text: String(value), version: version, source: 'canonical' }
      }
    }
  } catch (_) {}

  // 2) fallback: users.bia_instructions
  try {
    var users = db.findRecordsByFilter('users', "bia_instructions != ''", '-updated', 1, 0)
    if (users && users.length > 0) {
      var uTxt = users[0].getString('bia_instructions') || ''
      if (String(uTxt).trim())
        return { text: String(uTxt), version: 'fallback-users', source: 'fallback' }
    }
  } catch (_) {}

  // 3) fallback: bia_learnings ativo de maior prioridade
  try {
    var learnings = db.findRecordsByFilter(
      'bia_learnings',
      'is_active = true',
      '-priority,-created',
      1,
      0,
    )
    if (learnings && learnings.length > 0) {
      var lTxt = learnings[0].getString('rule_text') || ''
      if (String(lTxt).trim())
        return { text: String(lTxt), version: 'fallback-learnings', source: 'fallback' }
    }
  } catch (_) {}

  return { text: '', version: 'fallback-vazio', source: 'fallback' }
}

// -------------------------------------------------------------
// ESCRITA no caminho único — grava value + metadata
// { version, updated_by, updated_at, checksum } e is_active=true.
// NÃO grava em nenhum outro campo/coleção.
// -------------------------------------------------------------
function setCanonicalBiaInstruction(app, opts) {
  var db = app || $app
  var o = opts || {}
  var text = String(o.text || '')
  if (!text.trim()) throw new Error('setCanonicalBiaInstruction: texto vazio')
  var by = String(o.by || 'sistema')
  var reason = String(o.reason || '')
  var version = String(o.version || 'v11-canonica')

  var rec = null
  try {
    rec = db.findFirstRecordByFilter('app_controls', "key = 'bia_instruction_canonica'")
  } catch (_) {}
  if (!rec) {
    var col = db.findCollectionByNameOrId('app_controls')
    rec = new Record(col)
    rec.set('key', 'bia_instruction_canonica')
    rec.set('name', 'Instrução canônica da Bia')
    rec.set(
      'description',
      'FONTE ÚNICA da instrução da Bia (texto integral). Nenhum outro lugar vale.',
    )
  }
  rec.set('value', text)
  rec.set('is_active', true)
  rec.set(
    'metadata',
    JSON.stringify({
      version: version,
      updated_by: by,
      updated_at: new Date().toISOString(),
      checksum: __biaInstructionChecksum(text),
      reason: reason,
    }),
  )
  db.saveNoValidate(rec)
  return rec
}
