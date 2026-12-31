import { Router } from 'express'
import crypto from 'node:crypto'
import { rows, one, insertRow, updateRow, nowIso, parseJson } from '../db.js'
import { ROLES, ROLE_PERMISSIONS } from '../constants.js'
import { getActor, actorFromUser } from './helpers.js'
import { appendAudit } from '../services/audit.js'
import { hashPassword, validatePasswordPolicy, setUserPasswordByAdmin, revokeUserSessions, AuthError } from '../services/authService.js'

const COLORS = ['#2A80E9', '#7C5CFC', '#13A8A8', '#3CAD87', '#F3AD48', '#E45757', '#26A69A', '#8C6E4B', '#5C6370', '#111827']

function accountView(u) {
  if (!u) return null
  const role = ROLES.find((r) => r.key === u.role)
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    roleName: role?.name || u.role_name || u.role,
    shortRole: role?.short || u.role,
    title: u.title || '',
    dept: u.dept || '',
    siteId: u.site_id || 'site-1',
    color: u.color || '#2A80E9',
    permissions: parseJson(u.permissions, []),
    description: u.description || '',
    status: u.status || '启用',
    createdAt: u.created_at || null,
    updatedAt: u.updated_at || null,
    mustChangePassword: Boolean(u.must_change_password),
    isSuperAdmin: u.role === 'admin'
  }
}

function roleNameOf(roleKey) {
  return ROLES.find((r) => r.key === roleKey)?.name || roleKey
}

export function adminRouter(db) {
  const r = Router()

  const requireAdmin = (req, res, next) => {
    const actor = getActor(req)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    if (actor.role !== 'admin') return res.status(403).json({ error: '仅超级管理员可管理账号' })
    req.actor = actor
    next()
  }

  // 账号列表（含停用账号）+ 统计 + 角色清单
  r.get('/admin/users', requireAdmin, (req, res) => {
    const users = rows(db, "SELECT * FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, rowid ASC").map(accountView)
    res.json({
      users,
      roles: ROLES,
      stats: {
        total: users.length,
        enabled: users.filter((u) => u.status !== '停用').length,
        disabled: users.filter((u) => u.status === '停用').length,
        admins: users.filter((u) => u.role === 'admin' && u.status !== '停用').length,
        roleCount: new Set(users.map((u) => u.role)).size
      }
    })
  })

  // 新增账号（超级管理员）
  r.post('/admin/users', requireAdmin, (req, res) => {
    const body = req.body || {}
    const name = String(body.name || '').trim().slice(0, 30)
    if (!name) return res.status(400).json({ error: '姓名不能为空' })
    const role = String(body.role || '').trim()
    if (!ROLES.some((x) => x.key === role)) return res.status(400).json({ error: '请选择有效的账号角色' })
    const password = String(body.password ?? '')
    const policy = validatePasswordPolicy(password)
    if (!policy.ok) return res.status(400).json({ error: `初始密码不符合策略：${policy.message}` })
    let id = String(body.id || '').trim().toLowerCase()
    if (!id) {
      let seed = crypto.randomBytes(5).toString('hex')
      id = `u_user_${seed}`
      while (one(db, 'SELECT id FROM users WHERE id = ?', id)) seed = crypto.randomBytes(5).toString('hex'), (id = `u_user_${seed}`)
    }
    if (!/^[a-z][a-z0-9_]{2,29}$/.test(id)) return res.status(400).json({ error: '账号 ID 需以小写字母开头，3-30 位小写字母/数字/下划线' })
    if (one(db, 'SELECT id FROM users WHERE id = ?', id)) return res.status(409).json({ error: `账号 ID「${id}」已存在` })
    const status = body.status === '停用' ? '停用' : '启用'
    const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color || '')) ? body.color : COLORS[rows(db, 'SELECT id FROM users').length % COLORS.length]
    const now = nowIso()
    const permissions = ROLE_PERMISSIONS[role] || []
    insertRow(db, 'users', {
      id,
      name,
      role,
      role_name: roleNameOf(role),
      title: String(body.title || '').trim().slice(0, 40) || ROLES.find((x) => x.key === role)?.short || role,
      dept: String(body.dept || '').trim().slice(0, 40),
      site_id: body.siteId || 'site-1',
      color,
      permissions: JSON.stringify(permissions),
      description: String(body.description || '').trim().slice(0, 200),
      status,
      password_hash: hashPassword(password),
      password_changed_at: now,
      must_change_password: 0,
      created_at: now,
      updated_at: now
    })
    appendAudit(db, {
      actor: actorFromUser(req.actor), action: 'account.create', targetType: 'user', targetId: id,
      detail: { id, name, role, roleName: roleNameOf(role), status, permissions, mustChangePassword: false }
    })
    res.status(201).json({ user: accountView(one(db, 'SELECT * FROM users WHERE id = ?', id)) })
  })

  // 编辑账号 / 启停用 / 调整角色（超级管理员）
  r.patch('/admin/users/:id', requireAdmin, (req, res) => {
    const target = one(db, 'SELECT * FROM users WHERE id = ?', req.params.id)
    if (!target) return res.status(404).json({ error: '账号不存在' })
    const body = req.body || {}
    const now = nowIso()
    const upd = { updated_at: now }

    if (body.name !== undefined) {
      const name = String(body.name).trim().slice(0, 30)
      if (!name) return res.status(400).json({ error: '姓名不能为空' })
      upd.name = name
    }
    if (body.title !== undefined) upd.title = String(body.title).trim().slice(0, 40)
    if (body.dept !== undefined) upd.dept = String(body.dept).trim().slice(0, 40)
    if (body.description !== undefined) upd.description = String(body.description).trim().slice(0, 200)
    if (body.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.color))) upd.color = body.color
    if (body.siteId !== undefined) upd.site_id = String(body.siteId || 'site-1')
    if (body.password !== undefined && body.password !== null && body.password !== '') {
      const policy = validatePasswordPolicy(body.password)
      if (!policy.ok) return res.status(400).json({ error: `新密码不符合策略：${policy.message}` })
    }

    let newRole = target.role
    if (body.role !== undefined && body.role !== target.role) {
      if (!ROLES.some((x) => x.key === body.role)) return res.status(400).json({ error: '请选择有效的账号角色' })
      newRole = body.role
      upd.role = newRole
      upd.role_name = roleNameOf(newRole)
      upd.permissions = JSON.stringify(ROLE_PERMISSIONS[newRole] || [])
    }
    let newStatus = target.status === '停用' ? '停用' : '启用'
    if (body.status !== undefined) {
      if (!['启用', '停用'].includes(body.status)) return res.status(400).json({ error: '账号状态仅支持 启用 / 停用' })
      newStatus = body.status
      if (newStatus !== (target.status || '启用')) upd.status = newStatus
    }

    // 保护规则：不能停用当前登录账号；必须至少保留一个启用的超级管理员
    if (target.id === req.actor.id && newStatus === '停用') {
      return res.status(400).json({ error: '不能停用当前登录账号' })
    }
    const wasActiveAdmin = target.role === 'admin' && (target.status || '启用') !== '停用'
    const willBeActiveAdmin = newRole === 'admin' && newStatus !== '停用'
    if (wasActiveAdmin && !willBeActiveAdmin) {
      const others = one(db, "SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND COALESCE(status, '启用') != '停用' AND id != ?", target.id).c
      if (!others) return res.status(400).json({ error: '必须至少保留一个启用的超级管理员账号' })
    }

    updateRow(db, 'users', target.id, upd)
    if (body.password !== undefined && body.password !== null && body.password !== '') {
      setUserPasswordByAdmin(db, { targetUser: target, newPassword: body.password, actor: actorFromUser(req.actor) })
    }
    if (newStatus === '停用' || newRole !== target.role) {
      revokeUserSessions(db, target.id)
    }
    const changed = Object.keys(upd).filter((k) => k !== 'updated_at')
    if (body.password) changed.push('password')
    appendAudit(db, {
      actor: actorFromUser(req.actor), action: 'account.update', targetType: 'user', targetId: target.id,
      detail: { id: target.id, changes: changed, role: newRole, status: newStatus, name: upd.name || target.name }
    })
    res.json({ user: accountView(one(db, 'SELECT * FROM users WHERE id = ?', target.id)) })
  })

  return r
}
