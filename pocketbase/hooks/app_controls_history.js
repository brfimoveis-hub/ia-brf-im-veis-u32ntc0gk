// ============================================================================
// HISTÓRICO DE ALTERAÇÕES DE REGRAS (app_controls_history)
//
// POR QUÊ (08/12/2026): o registro único de regras (app_controls) existe desde a
// v0.0.1846, mas o Mauro não tinha como saber QUANDO e POR QUE uma regra mudou
// ("regras mudavam sozinhas"). Este hook registra TODA mudança em app_controls:
//
//   rule_key   -> chave da regra (ex. bia_window_24h)
//   old_value  -> valor anterior (is_active/metadata/description)
//   new_value  -> valor novo
//   source     -> painel | criação | migration | manual
//   changed_by -> id do usuário autenticado, quando identificável
//
// MECANISMO: onRecordUpdateSuccess + onRecordCreateSuccess em app_controls —
// pega QUALQUER origem (painel, rota, PB dashboard, migration, hook). Ignora
// mudanças sem diff real (mesmo valor) para não poluir o histórico.
//
// IMPORTANTE (JSVM): TUDO INLINE dentro de cada callback — o JSVM executa
// callbacks num pool separado, top-level não é visível lá (erro de escopo
// comprovado no deploy; mesmo padrão de bia_rules_registry.js). Este arquivo
// NÃO altera bia_rules_registry.js nem nenhum hook do motor — é observador.
// ============================================================================

onRecordUpdateSuccess((e) => {
  if (e.record.collection().name !== 'app_controls') return e.next()

  try {
    var newRec = e.record
    var oldRec = newRec.original()
    var key = newRec.getString('key')
    var changedBy = null
    var source = 'manual'
    try {
      var info = e.requestInfo()
      var auth = info && info.auth
      if (auth && auth.id) {
        changedBy = String(auth.id)
        source = 'painel'
      }
    } catch (_) {}

    // ---------------------- extrai valores ----------------------
    function __val(rec, field) {
      if (!rec) return null
      var v = rec.get(field)
      if (v === null || v === undefined || v === '') return null
      if (field === 'metadata' || field === 'description') {
        if (field === 'metadata' && typeof v === 'object') {
          var keys = Object.keys(v).sort()
          var out = {}
          for (var i = 0; i < keys.length; i++) out[keys[i]] = v[keys[i]]
          return JSON.stringify(out)
        }
        return String(v)
      }
      return !!v
    }

    var pairs = [
      { field: 'is_active', old: __val(oldRec, 'is_active'), neu: __val(newRec, 'is_active') },
      { field: 'metadata', old: __val(oldRec, 'metadata'), neu: __val(newRec, 'metadata') },
      { field: 'description', old: __val(oldRec, 'description'), neu: __val(newRec, 'description') },
    ]
    var diffs = []
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i]
      if (p.old !== p.neu) diffs.push(p)
    }
    if (diffs.length === 0) return e.next() // sem diff real — não grava

    // ---------------------- grava histórico ----------------------
    var col = $app.findCollectionByNameOrId('app_controls_history')
    var rec = new Record(col)
    rec.set('rule_key', key)
    rec.set(
      'old_value',
      JSON.stringify(
        diffs.map(function (d) {
          return { campo: d.field, antigo: d.old }
        }),
      ),
    )
    rec.set(
      'new_value',
      JSON.stringify(
        diffs.map(function (d) {
          return { campo: d.field, novo: d.neu }
        }),
      ),
    )
    rec.set('source', source)
    rec.set('changed_by', changedBy || '')
    $app.saveNoValidate(rec)
  } catch (err) {
    // Histórico é observador: uma falha de registro não pode quebrar a mudança.
    try {
      console.error('[app_controls_history] falhou ao gravar histórico: ' + err)
    } catch (_) {}
  }

  return e.next()
}, 'app_controls')

onRecordCreateSuccess((e) => {
  if (e.record.collection().name !== 'app_controls') return e.next()

  try {
    var newRec = e.record
    var key = newRec.getString('key')
    var changedBy = null
    var source = 'criação'
    try {
      var info = e.requestInfo()
      var auth = info && info.auth
      if (auth && auth.id) {
        changedBy = String(auth.id)
        source = 'painel'
      }
    } catch (_) {}

    function __val2(v, field) {
      if (v === null || v === undefined || v === '') return null
      if (field === 'metadata' && typeof v === 'object') {
        var keys = Object.keys(v).sort()
        var out = {}
        for (var i = 0; i < keys.length; i++) out[keys[i]] = v[keys[i]]
        return JSON.stringify(out)
      }
      return String(v)
    }

    var col = $app.findCollectionByNameOrId('app_controls_history')
    var rec = new Record(col)
    rec.set('rule_key', key)
    rec.set(
      'old_value',
      JSON.stringify([{ campo: 'is_active', antigo: null }]),
    )
    rec.set(
      'new_value',
      JSON.stringify([
        { campo: 'is_active', novo: !!newRec.getBool('is_active') },
      ]),
    )
    rec.set('source', source)
    rec.set('changed_by', changedBy || '')
    $app.saveNoValidate(rec)
  } catch (err) {
    try {
      console.error('[app_controls_history] falhou ao gravar criação: ' + err)
    } catch (_) {}
  }

  return e.next()
}, 'app_controls')
