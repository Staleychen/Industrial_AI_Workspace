import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DB_PATH = process.env.WB_DB || path.join(__dirname, '..', 'data', 'workbench.db')

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`
}

export function nowIso() {
  return new Date().toISOString()
}

export function parseJson(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return fallback
  }
}

export function toJson(v) {
  return JSON.stringify(v ?? null)
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY, name TEXT, plan TEXT, deploy_mode TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY, tenant_id TEXT, name TEXT, type TEXT, parent_id TEXT, description TEXT, address TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT, role TEXT, role_name TEXT, title TEXT, dept TEXT, site_id TEXT,
  color TEXT, permissions TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, code TEXT, title TEXT, scenario_key TEXT, user_id TEXT, role TEXT, site_id TEXT,
  object_json TEXT, goal TEXT, priority TEXT, constraints_json TEXT, resources_json TEXT,
  responsibility_json TEXT, status TEXT, stage TEXT, agent_level TEXT, acceptance_criteria TEXT,
  result_summary TEXT, artifact_ids_json TEXT, model_code TEXT, due_at TEXT,
  created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS task_messages (
  id TEXT PRIMARY KEY, task_id TEXT, role TEXT, content TEXT, steps_json TEXT,
  citations_json TEXT, artifact_ids_json TEXT, meta_json TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS task_runs (
  id TEXT PRIMARY KEY, task_id TEXT, status TEXT, model_code TEXT, provider TEXT,
  started_at TEXT, finished_at TEXT, events_json TEXT, metrics_json TEXT, summary TEXT
);
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY, code TEXT, task_id TEXT, title TEXT, action_type TEXT, risk_level TEXT,
  status TEXT, preview_json TEXT, impact_json TEXT, requested_by TEXT, approver_role TEXT,
  decided_by TEXT, decision_note TEXT, idempotency_key TEXT, receipt_json TEXT,
  timeline_json TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY, code TEXT, task_id TEXT, type TEXT, title TEXT, format TEXT,
  content_json TEXT, status TEXT, version INTEGER, signed_by TEXT, signed_at TEXT,
  archived INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS knowledge_assets (
  id TEXT PRIMARY KEY, type TEXT, title TEXT, owner TEXT, version TEXT,
  effective_date TEXT, expiry_date TEXT, scope_json TEXT, permission TEXT, status TEXT,
  summary TEXT, tags_json TEXT, file_ref TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS knowledge_terms (
  id TEXT PRIMARY KEY, asset_id TEXT, clause TEXT, section TEXT, content TEXT,
  keywords_json TEXT, applies_to_json TEXT
);
CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY, code TEXT, name TEXT, type TEXT, site_id TEXT, line TEXT,
  parent_id TEXT, status TEXT, criticality TEXT, tags_json TEXT, meta_json TEXT
);
CREATE TABLE IF NOT EXISTS sensors (
  id TEXT PRIMARY KEY, equipment_id TEXT, tag TEXT, name TEXT, unit TEXT,
  sampling_ms INTEGER, warn_low REAL, warn_high REAL, alarm_low REAL, alarm_high REAL, meta_json TEXT
);
CREATE TABLE IF NOT EXISTS alarms (
  id TEXT PRIMARY KEY, equipment_id TEXT, sensor_id TEXT, code TEXT, level TEXT,
  message TEXT, occurred_at TEXT, status TEXT, ack_by TEXT, root_cause TEXT
);
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY, batch_no TEXT, product TEXT, line TEXT, start_at TEXT, end_at TEXT,
  qty INTEGER, fpy REAL, params_json TEXT
);
CREATE TABLE IF NOT EXISTS quality_defects (
  id TEXT PRIMARY KEY, code TEXT, batch_no TEXT, product TEXT, defect_type TEXT, qty INTEGER,
  found_at TEXT, station TEXT, status TEXT, severity TEXT, description TEXT, params_json TEXT
);
CREATE TABLE IF NOT EXISTS customer_complaints (
  id TEXT PRIMARY KEY, code TEXT, customer TEXT, batch_no TEXT, product TEXT,
  symptom TEXT, occurred_at TEXT, status TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY, key TEXT, name TEXT, category TEXT, icon TEXT, description TEXT,
  version TEXT, owner TEXT, agent_level TEXT, lifecycle TEXT, applicable TEXT,
  inputs_json TEXT, outputs_json TEXT, data_sources_json TEXT, tools_json TEXT,
  acceptance_json TEXT, rollback TEXT, stats_json TEXT, skill_md TEXT
);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, code TEXT, name TEXT, level TEXT, scenario_key TEXT, model_code TEXT,
  skills_json TEXT, description TEXT, status TEXT, metrics_json TEXT, workflow_json TEXT
);
CREATE TABLE IF NOT EXISTS connectors (
  id TEXT PRIMARY KEY, code TEXT, name TEXT, category TEXT, system TEXT, protocol TEXT,
  access_level TEXT, status TEXT, endpoint TEXT, latency_ms INTEGER, last_health TEXT,
  description TEXT, schema_json TEXT, samples_json TEXT, owner TEXT
);
CREATE TABLE IF NOT EXISTS models (
  id TEXT PRIMARY KEY, code TEXT, name TEXT, provider TEXT, model_type TEXT, context_window INTEGER,
  input_price REAL, output_price REAL, data_level TEXT, enabled INTEGER, latency_ms INTEGER,
  quality_score REAL, description TEXT, quota_tokens INTEGER, used_tokens INTEGER
);
CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY, key TEXT, name TEXT, priority TEXT, stage TEXT, value_score INTEGER,
  feasibility_score INTEGER, replicability_score INTEGER, strategic_score INTEGER,
  owner TEXT, baseline TEXT, target_kpi TEXT, guardrails_json TEXT, outputs_json TEXT,
  workflow_json TEXT, success_criteria TEXT, description TEXT, icon TEXT
);
CREATE TABLE IF NOT EXISTS scenario_packages (
  id TEXT PRIMARY KEY, scenario_key TEXT, name TEXT, version TEXT, assets_json TEXT,
  reuse_pct INTEGER, replication_weeks INTEGER, status TEXT
);
CREATE TABLE IF NOT EXISTS gates (
  id TEXT PRIMARY KEY, milestone TEXT, month TEXT, title TEXT, questions TEXT,
  checklist_json TEXT, status TEXT
);
CREATE TABLE IF NOT EXISTS evaluations (
  id TEXT PRIMARY KEY, target_type TEXT, target_id TEXT, name TEXT, dataset_size INTEGER,
  metrics_json TEXT, status TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS kpi_daily (
  id TEXT PRIMARY KEY, date TEXT, site_id TEXT, oee REAL, availability REAL, performance REAL,
  quality REAL, fpy REAL, defect_rate REAL, downtime_min REAL, energy_kwh REAL,
  output_qty INTEGER, cost REAL
);
CREATE TABLE IF NOT EXISTS energy_records (
  id TEXT PRIMARY KEY, date TEXT, line TEXT, area TEXT, kwh REAL, baseline_kwh REAL,
  cost REAL, co2 REAL, remark TEXT
);
CREATE TABLE IF NOT EXISTS material_kits (
  id TEXT PRIMARY KEY, order_no TEXT, product TEXT, qty INTEGER, required_date TEXT,
  kits_json TEXT, status TEXT, risk TEXT
);
CREATE TABLE IF NOT EXISTS work_orders (
  id TEXT PRIMARY KEY, code TEXT, equipment_id TEXT, title TEXT, type TEXT, status TEXT,
  priority TEXT, assignee TEXT, created_at TEXT, source_task_id TEXT, approval_id TEXT, detail_json TEXT
);
CREATE TABLE IF NOT EXISTS audit_logs (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, ts TEXT, actor_id TEXT, actor_name TEXT,
  role TEXT, action TEXT, target_type TEXT, target_id TEXT, detail_json TEXT, prev_hash TEXT, hash TEXT
);
CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY, role TEXT, module TEXT, actions_json TEXT, scope TEXT, note TEXT
);
CREATE TABLE IF NOT EXISTS quotas (
  id TEXT PRIMARY KEY, scope TEXT, period TEXT, token_limit INTEGER, token_used INTEGER,
  cost_limit REAL, cost_used REAL, task_limit INTEGER, task_used INTEGER
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS production_shifts (
  id TEXT PRIMARY KEY, date TEXT, shift TEXT, line TEXT, leader TEXT, output_qty INTEGER,
  target_qty INTEGER, downtime_min REAL, key_events_json TEXT, handover_json TEXT, summary TEXT
);
CREATE TABLE IF NOT EXISTS safety_hazards (
  id TEXT PRIMARY KEY, area TEXT, title TEXT, level TEXT, status TEXT, found_at TEXT,
  owner TEXT, rectify_deadline TEXT, suggestion TEXT, source TEXT
);
CREATE TABLE IF NOT EXISTS safety_questions (
  id TEXT PRIMARY KEY, category TEXT, question TEXT, options_json TEXT, answer TEXT,
  explanation TEXT, difficulty TEXT, ref_clause TEXT
);
CREATE TABLE IF NOT EXISTS sop_operations (
  id TEXT PRIMARY KEY, process TEXT, step_no INTEGER, title TEXT, params_json TEXT,
  cautions TEXT, version TEXT, equipment_code TEXT
);
`

export function migrate(db) {
  db.exec(SCHEMA)
}

export function openDb(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  migrate(db)
  return db
}

export function rows(db, sql, ...params) {
  return db.prepare(sql).all(...params)
}

export function one(db, sql, ...params) {
  return db.prepare(sql).get(...params) ?? null
}

export function run(db, sql, ...params) {
  return db.prepare(sql).run(...params)
}

export function insertRow(db, table, obj) {
  const keys = Object.keys(obj)
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
  return db.prepare(sql).run(...keys.map((k) => obj[k] ?? null))
}

export function updateRow(db, table, id, patch) {
  const keys = Object.keys(patch)
  if (!keys.length) return
  const sql = `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`
  db.prepare(sql).run(...keys.map((k) => patch[k] ?? null), id)
}
