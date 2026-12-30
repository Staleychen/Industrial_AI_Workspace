import { rows, one, insertRow, updateRow, nowIso, uid, toJson, parseJson } from '../db.js'
import { RESOURCE_DEFS, SYSTEM_UI } from './systemCatalog.js'
import { buildSystemSeed } from './systemSeed.js'
import { genSeries, evaluateSensorSeries } from '../domain/timeseries.js'

export function ensureSystemData(db) {
  const c = one(db, 'SELECT COUNT(*) AS c FROM mock_resources')
  if (c && c.c > 0) return false
  const seed = buildSystemSeed(db)
  const ts = nowIso()
  db.exec('BEGIN')
  try {
    for (const item of seed) {
      insertRow(db, 'mock_resources', {
        id: uid('mr'),
        system_code: item.system,
        resource: item.resource,
        record_key: item.key,
        data_json: toJson(item.data),
        updated_at: ts
      })
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return true
}

export function insertMockResource(db, system, resource, key, data) {
  const existing = one(db, 'SELECT id FROM mock_resources WHERE system_code = ? AND resource = ? AND record_key = ?', system, resource, String(key))
  const ts = nowIso()
  if (existing) {
    updateRow(db, 'mock_resources', existing.id, { data_json: toJson(data), updated_at: ts })
    return existing.id
  }
  const id = uid('mr')
  insertRow(db, 'mock_resources', { id, system_code: system, resource, record_key: String(key), data_json: toJson(data), updated_at: ts })
  return id
}

function hydrating(row) {
  return { ...parseJson(row.data_json, {}), __id: row.id, __key: row.record_key, __updated: row.updated_at }
}

export function getResourceRows(db, system, resource) {
  return rows(db, 'SELECT * FROM mock_resources WHERE system_code = ? AND resource = ? ORDER BY rowid ASC', system, resource).map(hydrating)
}

export function getResourceDef(system, resource) {
  return (RESOURCE_DEFS[system] || []).find((d) => d.key === resource) || null
}

export function listResource(db, system, resource, { q } = {}) {
  const def = getResourceDef(system, resource)
  if (!def) return null
  let list = getResourceRows(db, system, resource)
  if (q && String(q).trim()) {
    const k = String(q).trim().toLowerCase()
    list = list.filter((row) => Object.entries(row).filter(([key]) => !key.startsWith('__')).some(([, v]) => {
      if (v === null || v === undefined) return false
      if (typeof v === 'object') return JSON.stringify(v).toLowerCase().includes(k)
      return String(v).toLowerCase().includes(k)
    }))
  }
  return { resource: { key: def.key, label: def.label, desc: def.desc, keyField: def.keyField, fields: def.fields }, rows: list, total: list.length }
}

export function getResourceRecord(db, system, resource, key) {
  const row = one(db, 'SELECT * FROM mock_resources WHERE system_code = ? AND resource = ? AND (record_key = ? OR id = ?)', system, resource, String(key), String(key))
  return row ? hydrating(row) : null
}

function connectorView(c) {
  const ui = SYSTEM_UI[c.id] || { code: c.code, color: '#2A80E9', subtitle: '' }
  return {
    id: c.id,
    code: ui.code || c.code,
    name: c.name,
    category: c.category,
    system: c.system,
    protocol: c.protocol,
    accessLevel: c.access_level,
    status: c.status,
    endpoint: c.endpoint,
    latencyMs: c.latency_ms,
    lastHealth: c.last_health,
    description: c.description,
    owner: c.owner,
    color: ui.color,
    subtitle: ui.subtitle,
    schema: parseJson(c.schema_json, []),
    samples: parseJson(c.samples_json, [])
  }
}

function resourceCounts(db) {
  const map = {}
  rows(db, 'SELECT system_code, resource, COUNT(*) AS c FROM mock_resources GROUP BY system_code, resource').forEach((r) => {
    if (!map[r.system_code]) map[r.system_code] = {}
    map[r.system_code][r.resource] = r.c
  })
  return map
}

export function getSystemCatalog(db) {
  const connectors = rows(db, 'SELECT * FROM connectors ORDER BY rowid ASC')
  const counts = resourceCounts(db)
  return connectors.map((c) => {
    const defs = RESOURCE_DEFS[c.id] || []
    const resources = defs.map((d) => ({ key: d.key, label: d.label, desc: d.desc, count: counts[c.id]?.[d.key] || 0, fields: d.fields }))
    return {
      ...connectorView(c),
      resourceCount: resources.length,
      totalRecords: resources.reduce((s, r) => s + r.count, 0),
      resources
    }
  })
}

export function findConnector(db, systemId) {
  return one(db, 'SELECT * FROM connectors WHERE id = ? OR code = ? OR lower(id) = ? OR lower(code) = ?', systemId, systemId, String(systemId).toLowerCase(), String(systemId).toLowerCase())
}

export function getSystemOverview(db, systemId) {
  const c = findConnector(db, systemId)
  if (!c) return null
  const counts = resourceCounts(db)
  const defs = RESOURCE_DEFS[c.id] || []
  const resources = defs.map((d) => ({ key: d.key, label: d.label, desc: d.desc, count: counts[c.id]?.[d.key] || 0, fields: d.fields }))
  const base = connectorView(c)
  const overview = {
    system: base,
    resources,
    resourceCount: resources.length,
    totalRecords: resources.reduce((s, r) => s + r.count, 0),
    primaryResource: resources[0]?.key || null,
    writeEnabled: c.access_level !== 'read',
    drafts: c.id === 'conn_cmms'
      ? [{ resource: 'work_orders', label: '新建维修工单草案（受控写 · 需审批）', actionType: 'write_work_order', approverRole: '设备主管' }]
      : c.id === 'conn_qms'
        ? [{ resource: 'capas', label: '新建 CAPA 纠正措施草案（受控写 · 需审批）', actionType: 'write_qms_action', approverRole: '质量经理' }]
        : []
  }
  if (c.id === 'conn_scada' || c.id === 'conn_tsdb') {
    const sensors = rows(db, 'SELECT s.tag, s.name, s.unit, e.code AS equipment_code FROM sensors s LEFT JOIN equipment e ON e.id = s.equipment_id ORDER BY s.rowid ASC')
    overview.timeseries = {
      measurements: sensors.map((s) => ({ value: s.tag, label: `${s.tag} · ${s.name}（${s.equipment_code}，${s.unit}）` }))
    }
  }
  if (c.id === 'conn_cmms') {
    overview.draftOptions = {
      equipment: rows(db, 'SELECT code, name, line FROM equipment ORDER BY rowid ASC').map((e) => ({ value: e.code, label: `${e.code} ${e.name}（${e.line}）` }))
    }
  }
  if (c.id === 'conn_qms') {
    overview.draftOptions = {
      owners: ['陈思雨', '李文博', '赵磊', '张明远', '刘洋'].map((n) => ({ value: n, label: n }))
    }
  }
  return overview
}

export function getSystemSeries(db, systemId, measurement) {
  const c = findConnector(db, systemId)
  if (!c) return null
  const sensors = rows(db, 'SELECT s.*, e.code AS equipment_code FROM sensors s LEFT JOIN equipment e ON e.id = s.equipment_id ORDER BY s.rowid ASC')
  let sensor = null
  if (measurement) {
    const m = String(measurement).toLowerCase()
    sensor = sensors.find((s) => String(s.tag).toLowerCase() === m || String(s.id).toLowerCase() === m || String(s.tag).toLowerCase().replace(/-/g, '_') === m)
  }
  if (!sensor) sensor = sensors[0]
  if (!sensor) return { measurements: [], series: null }
  const meta = parseJson(sensor.meta_json, {})
  const series = genSeries({
    seed: sensor.tag + sensor.id, points: 48,
    base: meta.base ?? (sensor.warn_high ? sensor.warn_high * 0.55 : 10),
    amplitude: meta.amplitude ?? 0.3, trendPerStep: meta.trendPerStep ?? 0, noise: meta.noise ?? 0.2,
    anomalyFrom: meta.anomalyFrom ?? null, anomalyDelta: meta.anomalyDelta ?? 0
  })
  const ev = evaluateSensorSeries(series, sensor)
  return {
    measurement: sensor.tag,
    name: sensor.name,
    unit: sensor.unit,
    equipmentCode: sensor.equipment_code,
    warnHigh: sensor.warn_high,
    alarmHigh: sensor.alarm_high,
    warnLow: sensor.warn_low,
    alarmLow: sensor.alarm_low,
    series,
    stats: ev.stats,
    trend: ev.trend,
    status: ev.status,
    latest: ev.lastValue
  }
}

export function validateDraftInput(db, systemId, { resource, data = {} }) {
  const c = findConnector(db, systemId)
  if (!c) return { error: [404, '系统不存在'] }
  if (c.access_level === 'read') return { error: [403, '只读连接器不支持写入草案'] }
  if (resourcesAllowed(c.id).includes(resource)) return { ok: true, connector: c }
  return { error: [400, '该资源不支持受控写草案'] }
}

export function resourcesAllowed(systemId) {
  if (systemId === 'conn_cmms') return ['work_orders']
  if (systemId === 'conn_qms') return ['capas']
  return []
}

export function systemName(db, systemId) {
  const c = findConnector(db, systemId)
  return c ? { name: c.name, code: SYSTEM_UI[c.id]?.code || c.code, color: SYSTEM_UI[c.id]?.color || '#2A80E9', protocol: c.protocol } : { name: systemId, code: systemId, color: '#8fa4c2', protocol: '' }
}
