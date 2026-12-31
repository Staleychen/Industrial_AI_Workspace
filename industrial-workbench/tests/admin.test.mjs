import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { verifyAuditChain } from '../server/src/services/audit.js'
import { getActor } from '../server/src/routes/helpers.js'
import { createApproval, decideApproval } from '../server/src/services/approvalService.js'
import { createApp } from '../server/src/index.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

async function withServer(db, fn) {
  const app = createApp(db)
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const port = server.address().port
  try {
    return await fn(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

const TEST_PASSWORD = process.env.INITIAL_PASSWORD || 'Workbench@2026!'
async function rawLogin(base, userId, password = TEST_PASSWORD) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password })
  })
  let data = null
  try { data = await res.json() } catch { data = null }
  return { status: res.status, data }
}
async function req(base, path, { method = 'GET', userId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (userId) {
    const key = `${base}|${userId}`
    if (!tokenCache.has(key)) {
      const login = await rawLogin(base, userId)
      if (login.status !== 200) return { status: login.status, data: { error: login.data?.error || '登录失败' } }
      tokenCache.set(key, login.data.token)
    }
    headers.Authorization = `Bearer ${tokenCache.get(key)}`
  }
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  let data = null
  try { data = await res.json() } catch { data = null }
  return { status: res.status, data }
}
const tokenCache = new Map()

test('超级管理员种子账号：存在、启用、拥有全部权限与权限矩阵项；平台已更名', async () => {
  const db = seededDb()
  const admin = one(db, "SELECT * FROM users WHERE id = 'u_admin'")
  assert.ok(admin, '缺少超级管理员账号 u_admin')
  assert.equal(admin.role, 'admin')
  assert.equal(admin.role_name, '超级管理员')
  assert.equal(admin.status, '启用')
  assert.deepEqual(JSON.parse(admin.permissions), ['*'])
  assert.equal(rows(db, "SELECT * FROM permissions WHERE id = 'p_admin'").length, 1)
  assert.equal(rows(db, 'SELECT * FROM users').length, 8)

  // 生产认证：未经过服务端会话中间件的客户端 header/query/body 身份一律不可信
  const actor = getActor({ headers: { 'x-user-id': 'u_admin' }, query: { userId: 'u_admin' }, body: { userId: 'u_admin' } }, db)
  assert.equal(actor, null)

  // 既有数据库迁移：空库不会误插管理员；已有用户库会补齐管理员与状态列
  const db2 = openDb(':memory:')
  seedAll(db2)
  db2.prepare("DELETE FROM users WHERE id = 'u_admin'").run()
  db2.prepare("UPDATE users SET status = NULL").run()
  const { migrate } = await import('../server/src/db.js')
  migrate(db2)
  assert.ok(one(db2, "SELECT * FROM users WHERE id = 'u_admin'"), '迁移后应补齐超级管理员')
  assert.equal(one(db2, "SELECT status FROM users WHERE id = 'u_equip'").status, '启用')

  await withServer(db, async (base) => {
    const boot = await req(base, '/bootstrap')
    assert.equal(boot.status, 200)
    assert.equal(boot.data.platformName, '数智江海·工业工作台')
    assert.equal(boot.data.users[0].id, 'u_admin', '登录页账号列表应超级管理员优先')
    assert.equal(boot.data.users[0].roleName, '超级管理员')
    assert.ok(boot.data.roles.some((r) => r.key === 'admin'))
  })
})

test('超级管理员拥有所有权限：审批任意角色 / 平台参数 / 阶段门 / 工作台全部快捷应用', async () => {
  const db = seededDb()
  const admin = one(db, "SELECT * FROM users WHERE id = 'u_admin'")
  const equipActor = { id: 'u_equip', name: '张明远', role: 'equipment' }

  // 审批 equipment 与 quality 角色的草案均通过
  const apE = createApproval(db, {
    title: '管理员测试设备工单', actionType: 'write_work_order', riskLevel: '低', approverRole: 'equipment', requestedBy: 'u_equip', actor: equipActor,
    preview: { system: 'CMMS', action: '创建维修工单', fields: { equipment: 'M-101', title: '管理员测试设备工单', type: '维修工单', priority: '中' } }, impact: {}, idempotencyKey: 'admin-test-ap-e'
  }).approval
  const decidedE = decideApproval(db, { id: apE.id, decision: 'approve', actor: admin, note: '超管代审批' })
  assert.equal(decidedE.approval.status, 'done')
  assert.equal(decidedE.approval.receipt.system, 'CMMS')

  const apQ = createApproval(db, {
    title: '管理员测试质量 CAPA', actionType: 'write_qms_action', riskLevel: '中', approverRole: 'quality', requestedBy: 'u_quality', actor: { id: 'u_quality', name: '陈思雨', role: 'quality' },
    preview: { system: 'QMS', action: '创建纠正措施', fields: { resource: 'capas', capa_no: 'CAPA-2026-901', issue: '测试', action: '测试', owner: '陈思雨' } }, impact: {}, idempotencyKey: 'admin-test-ap-q'
  }).approval
  const decidedQ = decideApproval(db, { id: apQ.id, decision: 'approve', actor: admin, note: '超管代审批' })
  assert.equal(decidedQ.approval.status, 'done')
  assert.equal(decidedQ.approval.receipt.system, 'QMS')

  await withServer(db, async (base) => {
    // 工作台：快捷应用全部 8 个
    const wb = await req(base, '/workbench', { userId: 'u_admin' })
    assert.equal(wb.status, 200)
    assert.equal((wb.data.quickApps || []).length, 8, '超级管理员应看到全部快捷应用')
    // 平台参数（原来仅 itot 可改）
    const patchSetting = await req(base, '/settings/audit_retention_days', { method: 'PATCH', userId: 'u_admin', body: { value: '180' } })
    assert.equal(patchSetting.status, 200)
    const patchSetting403 = await req(base, '/settings/audit_retention_days', { method: 'PATCH', userId: 'u_equip', body: { value: '180' } })
    assert.equal(patchSetting403.status, 403)
    // 阶段门（原来仅 manager/itot 可改）
    const gate = rows(db, 'SELECT * FROM gates LIMIT 1')[0]
    const g1 = await req(base, `/gates/${gate.id}/toggle`, { method: 'POST', userId: 'u_admin', body: { index: 0 } })
    assert.equal(g1.status, 200)
    const g2 = await req(base, `/gates/${gate.id}/toggle`, { method: 'POST', userId: 'u_equip', body: { index: 0 } })
    assert.equal(g2.status, 403)
  })
})

test('账号管理 API：仅超级管理员可用；新增/编辑/停用/启用与保护规则 + 审计', async () => {
  const db = seededDb()
  await withServer(db, async (base) => {
    // 非超级管理员无权访问账号管理
    const forbidden = await req(base, '/admin/users', { userId: 'u_itot' })
    assert.equal(forbidden.status, 403)
    assert.match(forbidden.data.error, /仅超级管理员/)
    const noAuth = await req(base, '/admin/users')
    assert.equal(noAuth.status, 401)

    const list = await req(base, '/admin/users', { userId: 'u_admin' })
    assert.equal(list.status, 200)
    assert.equal(list.data.users.length, 8)
    assert.equal(list.data.stats.admins, 1)

    // 新增账号（默认权限/角色名/状态）
    const created = await req(base, '/admin/users', {
      method: 'POST', userId: 'u_admin',
      body: { id: 'u_planner2', name: '李计划', role: 'planning', title: '高级计划员', dept: '计划物流部', description: '新增测试账号', password: TEST_PASSWORD }
    })
    assert.equal(created.status, 201)
    assert.equal(created.data.user.id, 'u_planner2')
    assert.equal(created.data.user.roleName, '计划 / 供应链')
    assert.equal(created.data.user.status, '启用')
    assert.ok(created.data.user.permissions.includes('workbench'))
    assert.ok(!created.data.user.permissions.includes('*'))

    // 校验：重复 ID / 非法 ID / 无效角色 / 空姓名
    assert.equal((await req(base, '/admin/users', { method: 'POST', userId: 'u_admin', body: { id: 'u_planner2', name: '重复', role: 'planning', password: TEST_PASSWORD } })).status, 409)
    assert.equal((await req(base, '/admin/users', { method: 'POST', userId: 'u_admin', body: { id: 'Bad ID', name: '非法', role: 'planning', password: TEST_PASSWORD } })).status, 400)
    assert.equal((await req(base, '/admin/users', { method: 'POST', userId: 'u_admin', body: { id: 'u_badrole', name: '无效角色', role: 'hacker', password: TEST_PASSWORD } })).status, 400)
    assert.equal((await req(base, '/admin/users', { method: 'POST', userId: 'u_admin', body: { id: 'u_noname', name: '', role: 'planning', password: TEST_PASSWORD } })).status, 400)

    // 新账号可使用初始密码登录并建立服务端会话
    const sw1 = await req(base, '/bootstrap', { userId: 'u_planner2' })
    assert.equal(sw1.status, 200)
    assert.equal(sw1.data.me.name, '李计划')
    assert.equal((await rawLogin(base, 'u_planner2', 'wrong-password')).status, 401)

    // 编辑：改角色为质量工程师（权限随之切换）+ 改姓名
    const edited = await req(base, '/admin/users/u_planner2', { method: 'PATCH', userId: 'u_admin', body: { name: '李质量', role: 'quality', dept: '质量部' } })
    assert.equal(edited.status, 200)
    assert.equal(edited.data.user.name, '李质量')
    assert.equal(edited.data.user.roleName, '质量工程师')
    assert.ok(edited.data.user.permissions.includes('approvals:approve_quality'))

    // 停用：登录页不再展示、/session/switch 403、getActor 拒绝
    const disabled = await req(base, '/admin/users/u_planner2', { method: 'PATCH', userId: 'u_admin', body: { status: '停用' } })
    assert.equal(disabled.status, 200)
    assert.equal(disabled.data.user.status, '停用')
    const boot = await req(base, '/bootstrap')
    assert.ok(!boot.data.users.some((u) => u.id === 'u_planner2'), '停用账号不应出现在登录页列表')
    const sw2 = await rawLogin(base, 'u_planner2')
    assert.equal(sw2.status, 403)
    assert.match(sw2.data.error, /账号已停用/)
    assert.equal(getActor({ headers: { 'x-user-id': 'u_planner2' }, query: {}, body: {} }, db), null)
    // 停用前签发的会话立即失效
    const wb = await req(base, '/workbench', { userId: 'u_planner2' })
    assert.equal(wb.status, 401)

    // 重新启用
    const enabled = await req(base, '/admin/users/u_planner2', { method: 'PATCH', userId: 'u_admin', body: { status: '启用' } })
    assert.equal(enabled.data.user.status, '启用')
    tokenCache.delete(`${base}|u_planner2`)
    assert.equal((await rawLogin(base, 'u_planner2')).status, 200)

    // 保护：不能停用当前登录账号
    const selfDisable = await req(base, '/admin/users/u_admin', { method: 'PATCH', userId: 'u_admin', body: { status: '停用' } })
    assert.equal(selfDisable.status, 400)
    assert.match(selfDisable.data.error, /不能停用当前登录账号/)

    // 多管理员：新建第二个超管，由第二个超管停用原超管；最后至少保留一个启用的超管
    const admin2 = await req(base, '/admin/users', { method: 'POST', userId: 'u_admin', body: { id: 'u_admin2', name: '超级管理员二号', role: 'admin', title: '平台管理员', dept: '数字化部', password: TEST_PASSWORD } })
    assert.equal(admin2.status, 201)
    assert.deepEqual(admin2.data.user.permissions, ['*'])
    assert.equal(admin2.data.user.roleName, '超级管理员')
    const disableOriginal = await req(base, '/admin/users/u_admin', { method: 'PATCH', userId: 'u_admin2', body: { status: '停用' } })
    assert.equal(disableOriginal.status, 200)
    assert.equal(disableOriginal.data.user.status, '停用')
    // 此时唯一启用的超级管理员 u_admin2 不能停用/降级自己；尝试降级自己被“不能停用自己”拦住；用其停用自身也 400
    const lastDisable = await req(base, '/admin/users/u_admin2', { method: 'PATCH', userId: 'u_admin2', body: { status: '停用' } })
    assert.equal(lastDisable.status, 400)
    // 再启用原超管，保持两个管理员供后续演示/测试
    assert.equal((await req(base, '/admin/users/u_admin', { method: 'PATCH', userId: 'u_admin2', body: { status: '启用' } })).status, 200)

    // 账号管理审计
    const logs = rows(db, "SELECT * FROM audit_logs WHERE action IN ('account.create','account.update')")
    assert.ok(logs.length >= 5)
    assert.ok(logs.some((l) => l.action === 'account.create' && l.target_id === 'u_planner2'))
    assert.ok(logs.some((l) => l.action === 'account.update' && l.target_id === 'u_planner2'))
    assert.equal(verifyAuditChain(db).valid, true)
  })
})
