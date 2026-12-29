import crypto from 'node:crypto'
import { nowIso, uid } from '../db.js'

function safeJson(v) {
  try {
    return JSON.stringify(v ?? null)
  } catch {
    return 'null'
  }
}

export function computeHash(prevHash, payload) {
  return crypto.createHash('sha256').update(`${prevHash}|${payload}`).digest('hex')
}

// 哈希链审计日志：每条记录的 hash = sha256(prev_hash | 关键字段)
export function appendAudit(db, { actor = {}, action, targetType, targetId, detail = {} }) {
  const last = db.prepare('SELECT seq, hash FROM audit_logs ORDER BY seq DESC LIMIT 1').get()
  const prevHash = last?.hash || 'GENESIS'
  const ts = nowIso()
  const id = uid('aud')
  const payload = safeJson({ ts, actorId: actor.id || 'system', actorName: actor.name || '系统', role: actor.role || 'system', action, targetType, targetId, detail })
  const hash = computeHash(prevHash, payload)
  db.prepare(
    `INSERT INTO audit_logs (id, ts, actor_id, actor_name, role, action, target_type, target_id, detail_json, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, ts, actor.id || 'system', actor.name || '系统', actor.role || 'system', action, targetType || '', targetId || '', safeJson(detail), prevHash, hash)
  return { id, hash, prevHash, ts }
}

export function verifyAuditChain(db) {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY seq ASC').all()
  let prev = 'GENESIS'
  let brokenAt = null
  for (const row of rows) {
    const payload = safeJson({
      ts: row.ts,
      actorId: row.actor_id,
      actorName: row.actor_name,
      role: row.role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail: JSON.parse(row.detail_json || 'null')
    })
    const expected = computeHash(prev, payload)
    if (row.prev_hash !== prev || row.hash !== expected) {
      brokenAt = row.seq
      break
    }
    prev = row.hash
  }
  return { valid: brokenAt === null, total: rows.length, brokenAt, latestHash: prev }
}
