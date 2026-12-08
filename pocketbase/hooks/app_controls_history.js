// ============================================================================
// HISTÓRICO DE ALTERAÇÕES DE REGRAS — rastreabilidade do registro único.
//
// POR QUE (08/12/2026): regras do dono vivem num registro único (app_controls).
// O Mauro reclamava que regras "mudavam sozinhas": sem histórico não dá para
// saber O QUE mudou, QUANDO e por QUE caminho. Este hook grava a diferença de
// TODA alteração em app_controls — venha do painel, de uma migration, de outro
// hook ou de um ajuste manual no painel do PocketBase.
//
// MECANISMO: onRecordBeforeUpdateSuccess captura o valor antigo DIRETO do
// registro original antes de a alteração ser aplicada, e grava um registro em
// app_controls_history dentro do mesmo callback (padrão provado em outros
// on_* deste projeto). Callback = tudo inline; sem require, sem escopo de topo.
//
// IGNORA: alterações sem diff real (valor igual — nada é gravado) e caminhos
// técnicos internos (criações de bootstrap, sync de backup) para não poluir o
// histórico.
// ============================================================================

// Caminhos técnicos que NÃO são mudança de regra de negócio (não vão ao histórico).
var __historyIgnoredSources = {
  _migration_apply: true,
  _backup_restore: true,
  _pb_bootstrap: true,
}

function __historyIgnore(path) {
  if (!path) return false
  return __historyIgnoredSources[path] === true
}

// Serializa o valor "do jeito que o painel lê": bool -> 'true'/'false', string direta.
function __historyValue(rec, field) {
  try {
    var v = rec.get(field)
    if (v === null || v === undefined) return ''
    if (typeof v === 'boolean') return v ? 'true' : 'false'
    return String(v)
  } catch (_) {
    return ''
  }
}

function __historyDiff(rec, oldRec) {
  var diffs = []
  var fields = [
    'is_active',
    'metadata',
    'description',
    'name',
    'paused_by',
    'paused_at',
    'resumed_by',
    'resumed_at',
  ]
  for (var i = 0; i < fields.length; i++) {
    var f = fields[i]
    var nv = __historyValue(rec, f)
    var ov = __historyValue(oldRec, f)
    if (nv !== ov) {
      diffs.push({ field: f, old: ov, new: nv })
    }
  }
  return diffs
}

// Monta e grava o registro de histórico. Retorna true se gravou.
function __historyRecord(ruleKey, diffs, source, changedBy, ruleId) {
  if (!diffs || diffs.length === 0) return false
  try {
    var col = $app.findCollectionByNameOrId('app_controls_history')
    var rec = new Record(col)
    rec.set('rule_key', ruleKey)
    rec.set('source', source)
    rec.set('changed_by', changedBy || '')
    try {
      rec.set('old_value', JSON.stringify(diffs))
    } catch (_e) {
      rec.set('old_value', diffs.length + ' campo(s) alterado(s)')
    }
    try {
      rec.set(
        'new_value',
        JSON.stringify(
          diffs.map(function (d) {
            return d.field + '=' + d.new
          }),
        ),
      )
    } catch (_e2) {
      rec.set('new_value', diffs.length + ' campo(s) alterado(s)')
    }
    $app.save(rec)
    return true
  } catch (err) {
    console.warn(
      '[app_controls_history] falha ao gravar histórico da regra ' + ruleKey + ': ' + err,
    )
    return false
  }
}

// ---------------- UPDATE (o caso principal: alguém muda uma regra) ----------------
onRecordBeforeUpdateSuccess(function (e) {
  var rec = e.record
  var colName = rec.collection().name
  if (colName !== 'app_controls') return

  // 1. Valor antigo — do registro ORIGINAL, antes de a alteração ser aplicada.
  //    rec.original() preserva o estado do banco; rec em si já vem com os novos valores.
  var oldRec
  try {
    oldRec = rec.original()
  } catch (_o) {
    oldRec = null
  }

  var ruleKey = ''
  try {
    ruleKey = rec.getString('key')
  } catch (_k) {}

  // 2. Origem — decifrada de dentro do próprio evento, sem depender de escopo externo.
  //    - auth do request presente  -> 'painel'
  //    - sem auth                  -> 'backend' (hook/migration/manual no PB)
  var source = 'backend'
  var changedBy = ''
  try {
    var info = e.requestInfo()
    if (info && info.auth) {
      source = 'painel'
      try {
        changedBy = info.auth.getString('email') || ''
      } catch (_em) {
        changedBy = ''
      }
    }
  } catch (_ri) {}

  // 3. Diff — só grava quando algo REALMENTE mudou (aceitação 3).
  if (!oldRec) return
  var diffs = __historyDiff(rec, oldRec)
  if (diffs.length === 0) return

  // 4. Ignora caminhos técnicos internos.
  var path = ''
  try {
    var ctx = rec.get('_migration_path')
    path = typeof ctx === 'string' ? ctx : ''
  } catch (_c) {}

  if (__historyIgnore(path)) return

  var rid = ''
  try {
    rid = rec.getId()
  } catch (_id) {}

  __historyRecord(ruleKey, diffs, source, changedBy, rid)
}, 'app_controls')

// ---------------- CREATE (chave nova nascendo com valor inicial) ----------------
// Registrar a criação como "regra entrou no ar" — rastreabilidade completa do
// registro único (o dono vê quando cada chave começou a existir e com qual valor).
onRecordAfterCreateSuccess(function (e) {
  var rec = e.record
  var colName = rec.collection().name
  if (colName !== 'app_controls') return

  var ruleKey = ''
  try {
    ruleKey = rec.getString('key')
  } catch (_k) {}

  var source = 'backend'
  var changedBy = ''
  try {
    var info = e.requestInfo()
    if (info && info.auth) {
      source = 'painel'
      try {
        changedBy = info.auth.getString('email') || ''
      } catch (_em2) {
        changedBy = ''
      }
    }
  } catch (_ri2) {}

  var active = __historyValue(rec, 'is_active')
  var diffs = [{ field: 'is_active', old: '', new: active }]
  try {
    var md = rec.get('metadata')
    if (md !== null && md !== undefined) {
      diffs.push({
        field: 'metadata',
        old: '',
        new: typeof md === 'string' ? md : JSON.stringify(md),
      })
    }
  } catch (_m) {}

  __historyRecord(ruleKey, diffs, source, changedBy, '')
}, 'app_controls')
