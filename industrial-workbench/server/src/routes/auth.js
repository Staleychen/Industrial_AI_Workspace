import { Router } from 'express'
import { one, rows } from '../db.js'
import { getActor, userView, publicUserView, actorFromUser, asyncRoute } from './helpers.js'
import {
  authenticate,
  changePassword,
  clearSessionCookie,
  getSessionToken,
  revokeToken,
  setSessionCookie,
  AuthError
} from '../services/authService.js'
import { appendAudit } from '../services/audit.js'
import { ROLES, TASK_STATUS, APPROVAL_STATUS, ACTION_LEVELS, SCENARIO_APPS, DATA_LEVELS } from '../constants.js'
import { PLATFORM_NAME } from '../db.js'
import { externalLlmConfig } from '../services/modelGateway.js'

export function authRouter(db) {
  const r = Router()

  r.post('/auth/login', (req, res, next) => {
    try {
      const { userId, password } = req.body || {}
      const ip = req.ip || req.socket?.remoteAddress || ''
      const result = authenticate(db, { userId, password, ip, userAgent: req.headers['user-agent'] || '' })
      setSessionCookie(res, req, result.token)
      res.json({ user: userView(result.user), mustChangePassword: result.mustChangePassword, expiresAt: result.expiresAt, token: result.token })
    } catch (e) {
      if (e instanceof AuthError) {
        if (e.detail?.retryAfter) res.setHeader('Retry-After', String(e.detail.retryAfter))
        return res.status(e.status).json({ error: e.message, ...(e.detail || {}) })
      }
      next(e)
    }
  })

  r.post('/auth/logout', (req, res) => {
    const token = getSessionToken(req)
    if (token) {
      const actor = req.actor
      const revoked = revokeToken(db, token)
      if (actor && revoked) appendAudit(db, { actor: actorFromUser(actor), action: 'auth.logout', targetType: 'user', targetId: actor.id, detail: {} })
    }
    clearSessionCookie(res, req)
    res.json({ ok: true })
  })

  r.get('/auth/session', (req, res) => {
    if (!req.actor) return res.json({ authenticated: false, user: null })
    res.json({ authenticated: true, user: userView(req.actor) })
  })

  r.post('/auth/change-password', (req, res, next) => {
    try {
      const actor = getActor(req)
      if (!actor) return res.status(401).json({ error: '请先登录' })
      const { currentPassword, newPassword } = req.body || {}
      const token = getSessionToken(req)
      changePassword(db, { userId: actor.id, currentPassword, newPassword, keepToken: token })
      res.json({ ok: true })
    } catch (e) {
      if (e instanceof AuthError) return res.status(e.status).json({ error: e.message })
      next(e)
    }
  })

  return r
}

export function publicBootstrap(db, req) {
  const tenant = one(db, 'SELECT id, name, plan, deploy_mode FROM tenants LIMIT 1')
  const sites = rows(db, "SELECT id, name, type, parent_id, description FROM sites WHERE type != '产线'").map((s) => ({ id: s.id, name: s.name, type: s.type, parentId: s.parent_id, description: s.description }))
  const users = rows(db, "SELECT * FROM users WHERE COALESCE(status, '启用') != '停用' ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, rowid ASC").map(publicUserView)
  return {
    authenticated: false,
    me: null,
    tenant,
    sites,
    users,
    roles: ROLES,
    taskStatus: TASK_STATUS,
    approvalStatus: APPROVAL_STATUS,
    actionLevels: ACTION_LEVELS,
    apps: SCENARIO_APPS,
    dataLevels: DATA_LEVELS,
    platformName: PLATFORM_NAME,
    modelProvider: externalLlmConfig(db) ? 'openai-compatible' : 'local',
    authMode: 'session',
    serverTime: new Date().toISOString()
  }
}
