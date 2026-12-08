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
      if (field === 'value') {
        // FONTE ÚNICA DA INSTRUÇÃO (08/12/2026): o texto canônico muda o
        // comportamento da Bia — tem que aparecer no histórico. Registro
        // resumido (início + contagem de chars) para não inflar o histórico.
        var s = String(v)
        return '(chars=' + s.length + ') ' + s.substring(0, 400)
      }
      return !!v
    }

    var pairs = [
      { field: 'is_active', old: __val(oldRec, 'is_active'), neu: __val(newRec, 'is_active') },
      { field: 'metadata', old: __val(oldRec, 'metadata'), neu: __val(newRec, 'metadata') },
      {
        field: 'description',
        old: __val(oldRec, 'description'),
        neu: __val(newRec, 'description'),
      },
      { field: 'value', old: __val(oldRec, 'value'), neu: __val(newRec, 'value') },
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

// -------------------------------------------------------------
// ROTA DE PROVA — GET /backend/v1/regras/historico/prova
// Exercita o mecanismo ao vivo: (1) cria chave de prova em app_controls,
// (2) salva de novo com o MESMO valor (não deve gerar registro),
// (3) muda o valor (deve gerar registro), (4) lê o histórico da chave,
// (5) limpa a chave de prova e seus registros de histórico e devolve a prova.
// Padrão bia_*_prova do projeto: prova viva > leitura de código.
// -------------------------------------------------------------
routerAdd('GET', '/backend/v1/regras/historico/prova', function (c) {
  var provaKey = 'prova_historico_ac'
  var colApp = $app.findCollectionByNameOrId('app_controls')
  var colHist = $app.findCollectionByNameOrId('app_controls_history')

  // limpa resto de prova anterior, se houver
  try {
    var old = $app.findFirstRecordByFilter('app_controls', "key = '" + provaKey + "'")
    if (old) $app.delete(old)
  } catch (_) {}
  try {
    var olds = $app.findRecordsByFilter(
      'app_controls_history',
      "rule_key = '" + provaKey + "'",
      '-created',
      50,
      0,
    )
    for (var z = 0; z < olds.length; z++) $app.delete(olds[z])
  } catch (_) {}

  // (1) cria a chave de prova
  var rec = new Record(colApp)
  rec.set('key', provaKey)
  rec.set('is_active', true)
  rec.set('description', 'chave temporaria de prova do historico')
  $app.saveNoValidate(rec)

  // (2) salva de novo SEM mudar nada -> NAO deve registrar
  rec.set('description', 'chave temporaria de prova do historico')
  $app.saveNoValidate(rec)

  // (3) muda o valor -> DEVE registrar
  rec.set('is_active', false)
  $app.saveNoValidate(rec)

  // (4) lê o histórico da chave
  var hist = []
  try {
    var rows = $app.findRecordsByFilter(
      'app_controls_history',
      "rule_key = '" + provaKey + "'",
      '-created',
      10,
      0,
    )
    for (var i = 0; i < rows.length; i++) {
      hist.push({
        id: rows[i].id,
        old_value: rows[i].getString('old_value'),
        new_value: rows[i].getString('new_value'),
        source: rows[i].getString('source'),
        changed_by: rows[i].getString('changed_by'),
        created: rows[i].getString('created'),
      })
    }
  } catch (err) {
    hist.push({ erro_leitura: String(err) })
  }

  // (5) limpa a prova
  try {
    $app.delete(rec)
  } catch (_) {}
  try {
    var rows2 = $app.findRecordsByFilter(
      'app_controls_history',
      "rule_key = '" + provaKey + "'",
      '-created',
      50,
      0,
    )
    for (var j = 0; j < rows2.length; j++) $app.delete(rows2[j])
  } catch (_) {}

  return c.json(200, {
    success: true,
    esperado:
      '2 registros: 1 de criacao (is_active true) e 1 de mudanca (true -> false). Nenhum registro do save sem diff.',
    registros_encontrados: hist.length,
    registros: hist,
  })
})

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
    rec.set('old_value', JSON.stringify([{ campo: 'is_active', antigo: null }]))
    // criação inclui o texto inicial resumido quando há (fonte única da instrução)
    var createdValue = String(newRec.get('value') || '')
    var newValueArr = [{ campo: 'is_active', novo: !!newRec.getBool('is_active') }]
    if (createdValue) {
      newValueArr.push({
        campo: 'value',
        novo: '(chars=' + createdValue.length + ') ' + createdValue.substring(0, 400),
      })
    }
    rec.set('new_value', JSON.stringify(newValueArr))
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
