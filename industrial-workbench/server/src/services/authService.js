import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { one, rows, insertRow, updateRow, nowIso, uid, DEFAULT_DB_PATH } from '../db.js'
import { appendAudit } from './audit.js'

export const DEV_INITIAL_PASSWORD = 'Workbench@2026!'
export const SESSION_COOKIE = 'wb_session'
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 }

export class AuthError extends Error {
  constructor(status, message, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

export function validatePasswordPolicy(password) {
  const pw = String(password ?? '')
  if (pw.length < 8 || pw.length > 128) return { ok: false, message: '密码长度需为 8-128 位' }
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return { ok: false, message: '密码必须同时包含字母与数字' }
  return { ok: true, message: '' }
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_PARAMS.keylen, SCRYPT_PARAMS).toString('hex')
  return `scrypt$1$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  const s = String(stored || '')
  const parts = s.split('$')
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false
  try {
    const salt = parts[2]
    const expected = Buffer.from(parts[3], 'hex')
    const actual = crypto.scryptSync(String(password), salt, expected.length, SCRYPT_PARAMS)
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

function generateStrongPassword() {
  for (let i = 0; i < 8; i++) {
    const candidate = `Z!9a${crypto.randomBytes(12).toString('base64url')}`
    if (validatePasswordPolicy(candidate).ok) return candidate
  }
  throw new Error('无法生成符合策略的初始密码')
}

let cachedInitialPassword = null
export function resolveInitialPassword({ refresh = false } = {}) {
  const isProduction = process.env.NODE_ENV === 'production' || process.env.REQUIRE_INITIAL_PASSWORD === 'true'
  const requirePolicy = (value, source) => {
    if (isProduction) {
      if (value === DEV_INITIAL_PASSWORD) {
        throw new Error('生产环境禁止使用默认演示初始密码 Workbench@2026!，请通过 INITIAL_PASSWORD 设置合规初始密码')
      }
      const policy = validatePasswordPolicy(value)
      if (!policy.ok) {
        throw new Error(`生产初始密码（${source}）不符合密码策略：${policy.message}`)
      }
    }
    return value
  }
  if (process.env.INITIAL_PASSWORD) return requirePolicy(process.env.INITIAL_PASSWORD, 'INITIAL_PASSWORD')
  if (!isProduction) return DEV_INITIAL_PASSWORD
  if (cachedInitialPassword && !refresh) return cachedInitialPassword
  const file = path.join(path.dirname(DEFAULT_DB_PATH === ':memory:' ? path.join(process.cwd(), 'workbench.db') : DEFAULT_DB_PATH), 'initial-admin-password.txt')
  if (fs.existsSync(file)) {
    const existing = fs.readFileSync(file, 'utf8').trim()
    if (existing) {
      requirePolicy(existing, file)
      cachedInitialPassword = existing
      return existing
    }
  }
  const generated = generateStrongPassword()
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${generated}\n`, { mode: 0o600 })
    try {
      fs.chmodSync(file, 0o600)
    } catch {
      // ignore chmod failure
    }
  } catch (e) {
    throw new Error(`无法写入初始密码文件 ${file}：${e?.message || e}；生产环境拒绝继续以免账号凭据不可知`)
  }
  cachedInitialPassword = generated
  console.warn(`[auth] 已生成初始账号密码文件（权限 0600）：${file}；上线后请立即登录并按需修改账号初始密码，或通过 INITIAL_PASSWORD 环境变量预设`)
  return generated
}

// 为尚无密码哈希的账号回填初始密码（用于种子/升级迁移；幂等）
export function ensureUserPasswords(db) {
  const users = rows(db, "SELECT id FROM users WHERE password_hash IS NULL OR password_hash = ''")
  if (!users.length) return 0
  const initial = resolveInitialPassword()
  const ts = nowIso()
  // 每个账号独立随机盐（独立 scrypt hash），避免相同 hash 直接暴露“共用同一初始密码”
  users.forEach((u) => updateRow(db, 'users', u.id, { password_hash: hashPassword(initial), password_changed_at: ts, must_change_password: 0 }))
  return users.length
}

const SESSION_TTL_MS = Math.max(1, Math.min(168, Number(process.env.SESSION_TTL_HOURS || 12))) * 3600 * 1000
const MAX_FAILED = Math.max(3, Math.min(20, Number(process.env.LOGIN_MAX_ATTEMPTS || 5)))
const LOCK_MS = Math.max(30, Math.min(3600, Number(process.env.LOGIN_LOCK_SECONDS || 900))) * 1000
const loginAttempts = new Map()

export function resetLoginLimiter() {
  loginAttempts.clear()
}

function rateKey(ip, userId) {
  return `${ip || 'unknown'}|${String(userId || '').toLowerCase()}`
}

function checkRateLimit(key) {
  const now = Date.now()
  const rec = loginAttempts.get(key)
  if (!rec) return
  if (rec.lockedUntil > now) {
    const retry = Math.ceil((rec.lockedUntil - now) / 1000)
    throw new AuthError(429, `登录尝试过于频繁，请 ${retry} 秒后重试`, { retryAfter: retry })
  }
  if (rec.resetAt <= now) loginAttempts.delete(key)
}

function recordFailure(key) {
  const now = Date.now()
  const rec = loginAttempts.get(key) || { count: 0, resetAt: now + LOCK_MS, lockedUntil: 0 }
  rec.count += 1
  if (rec.count >= MAX_FAILED) {
    rec.lockedUntil = now + LOCK_MS
    rec.count = 0
    rec.resetAt = now + LOCK_MS
  }
  loginAttempts.set(key, rec)
}

function clearFailure(key) {
  loginAttempts.delete(key)
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex')
}

export function createSession(db, userId, { ip = null, userAgent = null } = {}) {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = Date.now()
  const ts = new Date(now).toISOString()
  const expires = new Date(now + SESSION_TTL_MS).toISOString()
  insertRow(db, 'user_sessions', {
    id: uid('ses'),
    user_id: userId,
    token_hash: tokenHash(token),
    created_at: ts,
    expires_at: expires,
    last_seen_at: ts,
    revoked_at: null,
    ip: ip ? String(ip).slice(0, 64) : null,
    user_agent: userAgent ? String(userAgent).slice(0, 240) : null
  })
  // 清理过期/已撤销会话，避免表无限增长
  try {
    db.prepare("DELETE FROM user_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)").run(ts, new Date(now - 7 * 24 * 3600 * 1000).toISOString())
  } catch {
    // ignore cleanup failure
  }
  return { token, expiresAt: expires, ttlMs: SESSION_TTL_MS }
}

export function verifySessionToken(db, token) {
  if (!token || typeof token !== 'string' || token.length < 20 || token.length > 200) return null
  const hash = tokenHash(token)
  const session = one(db, 'SELECT * FROM user_sessions WHERE token_hash = ?', hash)
  if (!session) return null
  if (session.revoked_at) return null
  if (String(session.expires_at) <= nowIso()) return null
  const user = one(db, 'SELECT * FROM users WHERE id = ?', session.user_id)
  if (!user || user.status === '停用') return null
  const now = Date.now()
  if (!session.last_seen_at || now - new Date(session.last_seen_at).getTime() > 5 * 60 * 1000) {
    try {
      updateRow(db, 'user_sessions', session.id, { last_seen_at: new Date(now).toISOString() })
    } catch {
      // ignore
    }
  }
  return { user, session }
}

export function revokeToken(db, token) {
  if (!token) return 0
  const res = db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').run(nowIso(), tokenHash(token))
  return Number(res.changes || 0)
}

export function revokeUserSessions(db, userId, { exceptToken = null } = {}) {
  const exceptHash = exceptToken ? tokenHash(exceptToken) : null
  if (exceptHash) {
    return Number(db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND token_hash != ?').run(nowIso(), userId, exceptHash).changes || 0)
  }
  return Number(db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(nowIso(), userId).changes || 0)
}

export function parseCookies(header) {
  const out = {}
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (!k) continue
    try {
      out[k] = decodeURIComponent(v)
    } catch {
      out[k] = v
    }
  }
  return out
}

export function getBearerToken(req) {
  const auth = String(req.headers?.authorization || '')
  const m = auth.match(/^Bearer\s+(.+)$/i)
  return m ? m[1].trim() : null
}

export function getSessionToken(req) {
  return getBearerToken(req) || parseCookies(req.headers?.cookie)[SESSION_COOKIE] || null
}

export function sessionCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE === 'true' || Boolean(req.secure),
    path: '/',
    maxAge: SESSION_TTL_MS
  }
}

export function setSessionCookie(res, req, token) {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(req))
}

export function clearSessionCookie(res, req) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true' || Boolean(req.secure), path: '/' })
}

export function authenticate(db, { userId, password, ip, userAgent }) {
  const uidStr = String(userId ?? '').trim()
  const pw = String(password ?? '')
  if (!uidStr || !pw) throw new AuthError(400, '请输入账号与密码')
  if (uidStr.length > 64 || pw.length > 256) throw new AuthError(401, '账号或密码错误')
  const key = rateKey(ip, uidStr)
  checkRateLimit(key)
  const user = one(db, 'SELECT * FROM users WHERE id = ?', uidStr)
  let ok = false
  let needsBackfill = false
  if (user) {
    if (user.password_hash) {
      ok = verifyPassword(pw, user.password_hash)
    } else {
      const initial = resolveInitialPassword()
      ok = pw === initial
      needsBackfill = ok
    }
  } else {
    // 固定耗时，降低用户名枚举的时序差异
    try {
      crypto.scryptSync(pw, 'dummy-salt', 32, SCRYPT_PARAMS)
    } catch {
      // ignore
    }
  }
  if (!user || !ok) {
    recordFailure(key)
    appendAudit(db, { actor: { id: uidStr || 'anonymous', name: uidStr || '匿名', role: 'anonymous' }, action: 'auth.login.failed', targetType: 'user', targetId: uidStr, detail: { ip: ip || null } })
    throw new AuthError(401, '账号或密码错误')
  }
  if (user.status === '停用') {
    clearFailure(key)
    appendAudit(db, { actor: { id: user.id, name: user.name, role: user.role }, action: 'auth.login.disabled', targetType: 'user', targetId: user.id, detail: { ip: ip || null } })
    throw new AuthError(403, '账号已停用，请联系超级管理员')
  }
  clearFailure(key)
  if (needsBackfill) {
    updateRow(db, 'users', user.id, { password_hash: hashPassword(pw), password_changed_at: nowIso(), must_change_password: 0 })
  }
  const session = createSession(db, user.id, { ip, userAgent })
  appendAudit(db, { actor: { id: user.id, name: user.name, role: user.role }, action: 'auth.login', targetType: 'user', targetId: user.id, detail: { ip: ip || null } })
  const fresh = one(db, 'SELECT * FROM users WHERE id = ?', user.id)
  return { token: session.token, expiresAt: session.expiresAt, user: fresh, mustChangePassword: false }
}

export function changePassword(db, { userId, currentPassword, newPassword, keepToken = null }) {
  const user = one(db, 'SELECT * FROM users WHERE id = ?', userId)
  if (!user) throw new AuthError(404, '账号不存在')
  const current = String(currentPassword ?? '')
  const next = String(newPassword ?? '')
  if (current === next) throw new AuthError(400, '新密码不能与当前密码相同')
  let ok = false
  if (user.password_hash) ok = verifyPassword(current, user.password_hash)
  else ok = current === resolveInitialPassword()
  if (!ok) throw new AuthError(400, '当前密码不正确')
  const policy = validatePasswordPolicy(next)
  if (!policy.ok) throw new AuthError(400, policy.message)
  const ts = nowIso()
  updateRow(db, 'users', user.id, { password_hash: hashPassword(next), password_changed_at: ts, must_change_password: 0, updated_at: ts })
  revokeUserSessions(db, user.id, { exceptToken: keepToken })
  appendAudit(db, { actor: { id: user.id, name: user.name, role: user.role }, action: 'auth.password.change', targetType: 'user', targetId: user.id, detail: {} })
  return { ok: true }
}

export function setUserPasswordByAdmin(db, { targetUser, newPassword, actor }) {
  const policy = validatePasswordPolicy(newPassword)
  if (!policy.ok) throw new AuthError(400, policy.message)
  const ts = nowIso()
  updateRow(db, 'users', targetUser.id, { password_hash: hashPassword(newPassword), password_changed_at: ts, must_change_password: 0, updated_at: ts })
  revokeUserSessions(db, targetUser.id)
  appendAudit(db, { actor, action: 'account.password.reset', targetType: 'user', targetId: targetUser.id, detail: { id: targetUser.id } })
  return { ok: true }
}


// 测试/演示数据重置后恢复当前操作者的会话令牌，避免重置请求自身导致客户端立即失效
export function restoreSessionToken(db, token, userId, { ttlMs = SESSION_TTL_MS } = {}) {
  if (!token || !userId) return false
  const now = Date.now()
  const ts = new Date(now).toISOString()
  const expires = new Date(now + ttlMs).toISOString()
  insertRow(db, 'user_sessions', {
    id: uid('ses'), user_id: userId, token_hash: tokenHash(token), created_at: ts, expires_at: expires,
    last_seen_at: ts, revoked_at: null, ip: null, user_agent: null
  })
  return true
}

// 生产首次启动安全加固：将仍使用默认演示初始密码的账号轮换为生产初始密码（一次性，写入 schema_migrations 标记）
export function rotateDefaultPasswordsInProduction(db) {
  if (process.env.NODE_ENV !== 'production') return 0
  const marker = one(db, "SELECT id FROM schema_migrations WHERE id = 'production_initial_password_v1'")
  if (marker) return 0
  const initial = resolveInitialPassword()
  const ts = nowIso()
  let count = 0
  for (const u of rows(db, 'SELECT id, password_hash FROM users')) {
    const isDefault = !u.password_hash || verifyPassword(DEV_INITIAL_PASSWORD, u.password_hash)
    if (isDefault) {
      updateRow(db, 'users', u.id, { password_hash: hashPassword(initial), password_changed_at: ts, must_change_password: 0, updated_at: ts })
      count++
    }
  }
  db.prepare("INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES ('production_initial_password_v1', ?)").run(ts)
  if (count > 0) appendAudit(db, { actor: { id: 'system', name: '系统', role: 'system' }, action: 'system.auth.initial_password_rotated', targetType: 'system', targetId: 'users', detail: { rotated: count, initialPasswordSource: process.env.INITIAL_PASSWORD ? 'env' : 'generated-file' } })
  return count
}
