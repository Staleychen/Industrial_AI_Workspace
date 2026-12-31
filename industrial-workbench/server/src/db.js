import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'
import { AGENT_PROFILES } from './seed/agentProfiles.js'
import { SUPER_ADMIN_USER, SUPER_ADMIN_PERMISSION } from './seed/base.js'

export const PLATFORM_NAME = '数智江海·工业工作台'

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
  color TEXT, permissions TEXT, description TEXT, status TEXT, created_at TEXT, updated_at TEXT,
  password_hash TEXT, password_changed_at TEXT, must_change_password INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY, user_id TEXT, token_hash TEXT NOT NULL UNIQUE, created_at TEXT, expires_at TEXT,
  last_seen_at TEXT, revoked_at TEXT, ip TEXT, user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions (expires_at);
CREATE TABLE IF NOT EXISTS audit_chain_state (
  id INTEGER PRIMARY KEY CHECK (id = 1), total INTEGER NOT NULL DEFAULT 0, last_seq INTEGER, last_hash TEXT,
  key_version INTEGER NOT NULL DEFAULT 1, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY, applied_at TEXT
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
  acceptance_json TEXT, rollback TEXT, stats_json TEXT, skill_md TEXT,
  status TEXT, source TEXT, tags_json TEXT, author_id TEXT, published_at TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, code TEXT, name TEXT, level TEXT, scenario_key TEXT, model_code TEXT,
  skills_json TEXT, description TEXT, status TEXT, metrics_json TEXT, workflow_json TEXT,
  tagline TEXT, avatar_color TEXT, system_prompt TEXT, opening_message TEXT, suggestions_json TEXT,
  creator_id TEXT, creator_name TEXT, source TEXT, created_at TEXT, updated_at TEXT, published_at TEXT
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
  priority TEXT, assignee TEXT, created_at TEXT, source_task_id TEXT, approval_id TEXT, detail_json TEXT,
  idempotency_key TEXT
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
CREATE TABLE IF NOT EXISTS chat_sessions (
  id TEXT PRIMARY KEY, user_id TEXT, title TEXT, scenario_hint TEXT, agent_id TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, scenario_key TEXT,
  task_id TEXT, approval_id TEXT, steps_json TEXT, citations_json TEXT, artifact_ids_json TEXT,
  meta_json TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS mock_resources (
  id TEXT PRIMARY KEY, system_code TEXT, resource TEXT, record_key TEXT, data_json TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_mock_resources ON mock_resources (system_code, resource, record_key);
CREATE TABLE IF NOT EXISTS dispatch_runs (
  id TEXT PRIMARY KEY, code TEXT, scenario_key TEXT, model_code TEXT, model_name TEXT, status TEXT,
  title TEXT, question TEXT, steps_json TEXT, insights_json TEXT, summary TEXT, recommendations_json TEXT,
  systems_json TEXT, artifact_ids_json TEXT, approval_id TEXT, metrics_json TEXT, created_by TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS system_qa_runs (
  id TEXT PRIMARY KEY, code TEXT, question TEXT, answer TEXT, provider TEXT, model TEXT,
  routed_model_code TEXT, systems_json TEXT, trace_json TEXT, usage_json TEXT,
  rounds INTEGER, duration_ms INTEGER, created_by TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS custom_apps (
  id TEXT PRIMARY KEY, key TEXT UNIQUE, name TEXT, description TEXT, manifest_json TEXT,
  status TEXT, mounted INTEGER DEFAULT 0, source_prompt TEXT, created_by TEXT, created_by_name TEXT,
  created_at TEXT, updated_at TEXT, mounted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_custom_apps_status ON custom_apps (status, mounted);
CREATE TABLE IF NOT EXISTS hub_drafts (
  id TEXT PRIMARY KEY, user_id TEXT, session_id TEXT, kind TEXT, title TEXT, prompt TEXT,
  draft_json TEXT, status TEXT, result_json TEXT, created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_hub_drafts_pending ON hub_drafts (session_id, user_id, status);
`

function ensureColumn(db, table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

export function migrate(db) {
  db.exec(SCHEMA)
  // 增量迁移：技能上架/来源、智能体创建、会话绑定智能体
  for (const [col, def] of [
    ['status', 'TEXT'], ['source', 'TEXT'], ['tags_json', 'TEXT'], ['author_id', 'TEXT'], ['published_at', 'TEXT'], ['created_at', 'TEXT'], ['updated_at', 'TEXT']
  ]) ensureColumn(db, 'skills', col, def)
  for (const [col, def] of [
    ['tagline', 'TEXT'], ['avatar_color', 'TEXT'], ['system_prompt', 'TEXT'], ['opening_message', 'TEXT'], ['suggestions_json', 'TEXT'],
    ['creator_id', 'TEXT'], ['creator_name', 'TEXT'], ['source', 'TEXT'], ['created_at', 'TEXT'], ['updated_at', 'TEXT'], ['published_at', 'TEXT']
  ]) ensureColumn(db, 'agents', col, def)
  ensureColumn(db, 'chat_sessions', 'agent_id', 'TEXT')
  ensureColumn(db, 'work_orders', 'idempotency_key', 'TEXT')
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_work_orders_idem ON work_orders (idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key <> ''")
  for (const [col, def] of [
    ['status', 'TEXT'], ['created_at', 'TEXT'], ['updated_at', 'TEXT'],
    ['password_hash', 'TEXT'], ['password_changed_at', 'TEXT'], ['must_change_password', 'INTEGER DEFAULT 0']
  ]) ensureColumn(db, 'users', col, def)
  db.exec("UPDATE skills SET status = CASE WHEN lifecycle = '已发布' THEN '已上架' ELSE '未上架' END WHERE status IS NULL OR status = ''")
  db.prepare("UPDATE skills SET published_at = COALESCE(published_at, ?) WHERE lifecycle = '已发布' AND (published_at IS NULL OR published_at = '')").run('2026-12-28T00:00:00.000Z')
  // 首次登录不强制改密：旧库遗留标记统一清零，避免与登录响应/文档不一致
  db.exec('UPDATE users SET must_change_password = 0 WHERE COALESCE(must_change_password, 0) <> 0')
  db.exec("UPDATE skills SET source = '内置' WHERE source IS NULL OR source = ''")
  // 为既有数据库中的内置智能体补齐对话人设（不改动用户已配置的字段）
  const seedTs = '2026-12-28T00:00:00.000Z'
  const profileStmt = db.prepare(
    `UPDATE agents SET tagline = COALESCE(tagline, ?), avatar_color = COALESCE(avatar_color, ?), system_prompt = COALESCE(system_prompt, ?),
      opening_message = COALESCE(opening_message, ?), suggestions_json = COALESCE(suggestions_json, ?), source = COALESCE(source, ?),
      creator_id = COALESCE(creator_id, ?), creator_name = COALESCE(creator_name, ?), created_at = COALESCE(created_at, ?),
      updated_at = COALESCE(updated_at, ?), published_at = COALESCE(published_at, ?) WHERE id = ?`
  )
  for (const [id, p] of Object.entries(AGENT_PROFILES)) {
    profileStmt.run(p.tagline, p.avatar_color, p.system_prompt, p.opening_message, JSON.stringify(p.suggestions), '内置', 'u_itot', PLATFORM_NAME, seedTs, seedTs, seedTs, id)
  }
  // 既有数据库：账号状态列回填、确保存在超级管理员账号与权限项（新建数据库由 seedAll 写入，跳过此处）
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c
  if (userCount > 0) {
    db.prepare("UPDATE users SET status = '启用' WHERE status IS NULL OR status = ''").run()
    db.prepare('UPDATE users SET created_at = COALESCE(created_at, ?), updated_at = COALESCE(updated_at, ?) WHERE created_at IS NULL OR updated_at IS NULL').run(seedTs, seedTs)
    const existingAdmin = db.prepare('SELECT id FROM users WHERE id = ?').get(SUPER_ADMIN_USER.id)
    if (!existingAdmin) {
      db.prepare(
        `INSERT INTO users (id, name, role, role_name, title, dept, site_id, color, permissions, description, status, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).run(
        SUPER_ADMIN_USER.id, SUPER_ADMIN_USER.name, SUPER_ADMIN_USER.role, SUPER_ADMIN_USER.role_name, SUPER_ADMIN_USER.title, SUPER_ADMIN_USER.dept,
        SUPER_ADMIN_USER.site_id, SUPER_ADMIN_USER.color, JSON.stringify(SUPER_ADMIN_USER.permissions), SUPER_ADMIN_USER.description, '启用', seedTs, seedTs
      )
    }
    const permExists = db.prepare('SELECT id FROM permissions WHERE id = ?').get(SUPER_ADMIN_PERMISSION.id)
    if (!permExists && db.prepare('SELECT COUNT(*) AS c FROM permissions').get().c > 0) {
      db.prepare('INSERT INTO permissions (id, role, module, actions_json, scope, note) VALUES (?,?,?,?,?,?)').run(
        SUPER_ADMIN_PERMISSION.id, SUPER_ADMIN_PERMISSION.role, SUPER_ADMIN_PERMISSION.module, JSON.stringify(SUPER_ADMIN_PERMISSION.actions_json), SUPER_ADMIN_PERMISSION.scope, SUPER_ADMIN_PERMISSION.note
      )
    }
  }
  // 历史数据中的旧平台名称（内置智能体创建者）统一为更名后的平台名
  db.prepare("UPDATE agents SET creator_name = ? WHERE source = '内置' AND (creator_name IS NULL OR creator_name IN ('工业 AI 工作台', '工业AI工作台'))").run(PLATFORM_NAME)

  // 一次性迁移：旧版 llm_enabled 默认 false 且从未生效；升级为 true（需配置 LLM_BASE_URL 才真正调用），之后管理员显式关闭将被尊重
  const llmMigrated = db.prepare("SELECT id FROM schema_migrations WHERE id = 'llm_enabled_default_true_v1'").get()
  if (!llmMigrated) {
    try {
      const hasSettings = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'").get()
      if (hasSettings) {
        db.prepare("UPDATE settings SET value = 'true', description = ? WHERE key = 'llm_enabled' AND value = 'false'").run('是否启用外部 OpenAI 兼容模型（需配置 LLM_BASE_URL；关闭时不发起任何外部模型请求）')
      }
      db.prepare("INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES ('llm_enabled_default_true_v1', ?)").run(seedTs)
    } catch {
      // ignore on partially initialized databases
    }
  }
}

export function openDb(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  try {
    db.__wbPath = dbPath
  } catch {
    // ignore if driver object is not extensible
  }
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA busy_timeout = 5000;')
  db.exec('PRAGMA synchronous = NORMAL;')
  migrate(db)
  return db
}

let savepointSeq = 0
export function withSavepoint(db, fn, prefix = 'sp') {
  const name = `${prefix}_${++savepointSeq}`
  const depth = Number(db.__wbSpDepth || 0)
  db.__wbSpDepth = depth + 1
  db.exec(`SAVEPOINT ${name}`)
  try {
    const result = fn()
    db.exec(`RELEASE ${name}`)
    db.__wbSpDepth = depth
    if (depth === 0) {
      db.__wbAnchorDirty = null
      try {
        db.__wbOnCommit?.()
      } catch {
        // ignore anchor file flush error; DB anchor still authoritative
      }
      db.__wbOnCommit = null
    }
    return result
  } catch (e) {
    try {
      db.exec(`ROLLBACK TO ${name}`)
      db.exec(`RELEASE ${name}`)
    } catch {
      // ignore rollback errors
    }
    db.__wbSpDepth = depth
    if (depth === 0) {
      db.__wbAnchorDirty = null
      db.__wbOnCommit = null
    }
    throw e
  }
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
