import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { nowIso, uid, DEFAULT_DB_PATH } from '../db.js'

let cachedKey = null

function auditKeyPath() {
  const dbPath = DEFAULT_DB_PATH
  if (dbPath && dbPath !== ':memory:') return path.join(path.dirname(path.resolve(dbPath)), 'audit-hmac.key')
  return path.join(path.dirname(DEFAULT_DB_PATH), 'audit-hmac.key')
}

function auditKey() {
  if (cachedKey) return cachedKey
  if (process.env.AUDIT_HMAC_KEY) {
    cachedKey = Buffer.from(process.env.AUDIT_HMAC_KEY, 'utf8')
    return cachedKey
  }
  if (process.env.NODE_ENV === 'unit-test') {
    cachedKey = crypto.randomBytes(32)
    return cachedKey
  }
  const keyFile = auditKeyPath()
  if (fs.existsSync(keyFile)) {
    const raw = fs.readFileSync(keyFile, 'utf8').trim()
    if (raw) {
      const parsed = Buffer.from(raw, 'hex')
      if (parsed.length >= 16) {
        cachedKey = parsed
        return cachedKey
      }
    }
    throw new Error(`审计 HMAC 密钥文件格式无效：${keyFile}（应包含至少 32 位十六进制密钥）；请恢复备份密钥，禁止静默覆盖历史审计链`)
  }
  const key = crypto.randomBytes(32)
  try {
    fs.mkdirSync(path.dirname(keyFile), { recursive: true })
    fs.writeFileSync(keyFile, `${key.toString('hex')}\n`, { mode: 0o600 })
    try {
      fs.chmodSync(keyFile, 0o600)
    } catch {
      // ignore chmod failure
    }
  } catch (e) {
    throw new Error(`无法写入审计 HMAC 密钥文件 ${keyFile}：${e?.message || e}`)
  }
  cachedKey = key
  return cachedKey
}

function safeJson(v) {
  try {
    return JSON.stringify(v ?? null)
  } catch {
    return 'null'
  }
}

function payloadOf({ seq, id, ts, actorId, actorName, role, action, targetType, targetId, detail }) {
  return safeJson({ seq, id, ts, actorId, actorName, role, action, targetType, targetId, detail })
}

export function computeHash(prevHash, payload) {
  return crypto.createHmac('sha256', auditKey()).update(`${prevHash}|${payload}`).digest('hex')
}

function anchorFilePath(db) {
  const dbPath = db?.__wbPath
  if (!dbPath || dbPath === ':memory:') return null
  return `${path.resolve(dbPath)}.audit-anchor`
}

function writeAnchorFile(db, state) {
  const file = anchorFilePath(db)
  if (!file) return
  try {
    fs.writeFileSync(file, `${JSON.stringify({ total: state.total, lastSeq: state.last_seq, lastHash: state.last_hash })}\n`, { mode: 0o600 })
  } catch (e) {
    console.warn(`[audit] 锚点文件写入失败 ${file}: ${e?.message || e}`)
  }
}

function readAnchorFile(db) {
  const file = anchorFilePath(db)
  if (!file) return null
  try {
    if (!fs.existsSync(file)) return null
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    return data && typeof data === 'object' ? data : null
  } catch {
    return { corrupted: true }
  }
}

function getAnchorState(db) {
  const state = db.prepare('SELECT * FROM audit_chain_state WHERE id = 1').get()
  return state || null
}

// 哈希链审计日志：hash = HMAC-SHA256(key, prev_hash | seq/id/关键字段)，并在 audit_chain_state 与锚点文件中记录链头
export function appendAudit(db, { actor = {}, action, targetType, targetId, detail = {} }) {
  const sp = `audit_append_${Math.floor(Math.random() * 1e9)}`
  db.exec(`SAVEPOINT ${sp}`)
  try {
    const last = db.prepare('SELECT seq, hash FROM audit_logs ORDER BY seq DESC LIMIT 1').get()
    const prevHash = last?.hash || 'GENESIS'
    const nextSeq = Number(last?.seq || 0) + 1
    const ts = nowIso()
    const id = uid('aud')
    const actorId = actor.id || 'system'
    const actorName = actor.name || '系统'
    const role = actor.role || 'system'
    const cleanDetail = detail ?? {}
    const payload = payloadOf({ seq: nextSeq, id, ts, actorId, actorName, role, action, targetType, targetId, detail: cleanDetail })
    const hash = computeHash(prevHash, payload)
    db.prepare(
      `INSERT INTO audit_logs (seq, id, ts, actor_id, actor_name, role, action, target_type, target_id, detail_json, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(nextSeq, id, ts, actorId, actorName, role, action, targetType || '', targetId || '', safeJson(cleanDetail), prevHash, hash)
    const prevState = getAnchorState(db)
    const total = Number(prevState?.total ?? db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get().c ?? 0)
    const nextTotal = last ? total + 1 : 1
    const state = { total: nextTotal, last_seq: nextSeq, last_hash: hash, updated_at: ts }
    db.prepare(
      `INSERT INTO audit_chain_state (id, total, last_seq, last_hash, key_version, updated_at) VALUES (1, ?, ?, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET total = excluded.total, last_seq = excluded.last_seq, last_hash = excluded.last_hash, updated_at = excluded.updated_at`
    ).run(nextTotal, nextSeq, hash, ts)
    db.exec(`RELEASE ${sp}`)
    // 处于外层事务/保存点中时延迟到最外层提交后再写锚点文件，避免事务回滚造成锚点与数据库失配
    if (db.isTransaction || Number(db.__wbSpDepth || 0) > 0) {
      db.__wbAnchorDirty = state
      db.__wbOnCommit = () => {
        const latest = getAnchorState(db)
        if (latest) writeAnchorFile(db, latest)
      }
    } else {
      writeAnchorFile(db, state)
    }
    return { id, hash, prevHash, ts, seq: nextSeq }
  } catch (e) {
    try {
      db.exec(`ROLLBACK TO ${sp}`)
      db.exec(`RELEASE ${sp}`)
    } catch {
      // ignore
    }
    throw e
  }
}

export function verifyAuditChain(db) {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY seq ASC').all()
  let prev = 'GENESIS'
  let brokenAt = null
  let reason = null
  for (const row of rows) {
    let detail = null
    try {
      detail = JSON.parse(row.detail_json || 'null')
    } catch {
      detail = row.detail_json
    }
    const payload = payloadOf({
      seq: row.seq,
      id: row.id,
      ts: row.ts,
      actorId: row.actor_id,
      actorName: row.actor_name,
      role: row.role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail
    })
    const expected = computeHash(prev, payload)
    if (row.prev_hash !== prev || row.hash !== expected) {
      brokenAt = row.seq
      reason = `第 ${row.seq} 条记录哈希链校验失败`
      break
    }
    prev = row.hash
  }
  const total = rows.length
  const latestSeq = rows.length ? rows[rows.length - 1].seq : null
  const latestHash = prev
  let anchorOk = true
  let anchorError = null
  const state = getAnchorState(db)
  if (total > 0) {
    if (!state) {
      anchorOk = false
      anchorError = '缺少审计链锚点状态'
    } else if (Number(state.total) !== total || Number(state.last_seq) !== latestSeq || state.last_hash !== latestHash) {
      anchorOk = false
      anchorError = '审计链锚点不一致（疑似存在尾部截断、删除或锚点篡改）'
    }
    const fileAnchor = readAnchorFile(db)
    if (anchorFilePath(db)) {
      if (!fileAnchor) {
        anchorOk = false
        anchorError = anchorError || '审计链锚点文件缺失'
      } else if (fileAnchor.corrupted || Number(fileAnchor.total) !== total || Number(fileAnchor.lastSeq) !== latestSeq || fileAnchor.lastHash !== latestHash) {
        anchorOk = false
        anchorError = anchorError || '审计链锚点文件与数据库不一致'
      }
    }
  } else if (state && Number(state.total) > 0) {
    anchorOk = false
    anchorError = '审计日志为空但锚点记录非空（疑似清空日志）'
  }
  return {
    valid: brokenAt === null && anchorOk,
    total,
    brokenAt,
    latestHash,
    latestSeq,
    reason: reason || anchorError,
    anchorOk,
    algorithm: 'HMAC-SHA256'
  }
}

// 升级既有明文 SHA-256 审计链为 HMAC 链并写入锚点（仅在锚点缺失时执行一次；返回重算条数）
export function upgradeAuditChain(db) {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY seq ASC').all()
  const state = getAnchorState(db)
  // 已存在锚点状态时绝不重算/覆盖链（无论是否一致），保留篡改证据交由 verifyAuditChain 报警；
  // 仅在旧库首次升级（无 state 且已有旧日志）时一次性重算 HMAC 链并写入锚点。
  if (state) {
    // 若锚点文件缺失（如从旧备份仅恢复 DB），在 DB 链本身一致时补写文件；不修改 state
    const file = anchorFilePath(db)
    if (file && !fs.existsSync(file) && rows.length > 0) {
      const last = rows[rows.length - 1]
      if (Number(state.total) === rows.length && Number(state.last_seq) === last.seq && state.last_hash === last.hash) {
        writeAnchorFile(db, { total: state.total, last_seq: state.last_seq, last_hash: state.last_hash })
      }
    }
    return 0
  }
  if (!rows.length) return 0
  const sp = `audit_upgrade_${Date.now()}`
  db.exec(`SAVEPOINT ${sp}`)
  try {
    let prev = 'GENESIS'
    const upd = db.prepare('UPDATE audit_logs SET prev_hash = ?, hash = ? WHERE seq = ?')
    for (const row of rows) {
      let detail = null
      try {
        detail = JSON.parse(row.detail_json || 'null')
      } catch {
        detail = row.detail_json
      }
      const payload = payloadOf({
        seq: row.seq, id: row.id, ts: row.ts, actorId: row.actor_id, actorName: row.actor_name, role: row.role,
        action: row.action, targetType: row.target_type, targetId: row.target_id, detail
      })
      const hash = computeHash(prev, payload)
      upd.run(prev, hash, row.seq)
      prev = hash
    }
    const last = rows[rows.length - 1]
    const ts = nowIso()
    db.prepare(
      `INSERT INTO audit_chain_state (id, total, last_seq, last_hash, key_version, updated_at) VALUES (1, ?, ?, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET total = excluded.total, last_seq = excluded.last_seq, last_hash = excluded.last_hash, updated_at = excluded.updated_at`
    ).run(rows.length, last.seq, prev, ts)
    writeAnchorFile(db, { total: rows.length, last_seq: last.seq, last_hash: prev })
    db.exec(`RELEASE ${sp}`)
    return rows.length
  } catch (e) {
    try {
      db.exec(`ROLLBACK TO ${sp}`)
      db.exec(`RELEASE ${sp}`)
    } catch {
      // ignore
    }
    throw e
  }
}
