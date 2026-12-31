import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb, one, rows, updateRow } from '../server/src/db.js'
import { seedAll, applySeedV2 } from '../server/src/seed/index.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import { createApproval, decideApproval } from '../server/src/services/approvalService.js'
import { appendAudit, verifyAuditChain, upgradeAuditChain } from '../server/src/services/audit.js'
import { resetLoginLimiter, validatePasswordPolicy, resolveInitialPassword, ensureUserPasswords } from '../server/src/services/authService.js'
import { externalLlmConfig, tryLlmEnhance } from '../server/src/services/modelGateway.js'
import { getQaStatus } from '../server/src/services/systemQaService.js'

process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.LLM_BASE_URL = ''
process.env.LLM_API_KEY = ''
process.env.LLM_MODEL = ''

const DEV_PASSWORD = 'Workbench@2026!'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

async function withServer(fn) {
  const { createApp } = await import('../server/src/index.js')
  const db = seededDb()
  const app = createApp(db)
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const base = `http://127.0.0.1:${server.address().port}`
  const call = async (path, { method = 'GET', token, cookie, body, headers = {}, origin } = {}) => {
    const h = { ...headers }
    if (body !== undefined) h['Content-Type'] = 'application/json'
    if (token) h.Authorization = `Bearer ${token}`
    if (cookie) h.Cookie = cookie
    if (origin) h.Origin = origin
    const res = await fetch(`${base}/api${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) })
    let data = null
    try { data = await res.json() } catch { data = await res.text() }
    return { status: res.status, data, headers: res.headers, cookie: res.headers.get('set-cookie') || '' }
  }
  const login = async (userId, password = DEV_PASSWORD) => call('/auth/login', { method: 'POST', body: { userId, password } })
  try {
    return await fn({ db, base, call, login })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('生产认证：公开仅最小 bootstrap；登录签发 HttpOnly 会话；禁止伪造 header 与免密切换', async () => {
  resetLoginLimiter()
  await withServer(async ({ db, call, login }) => {
    const pub = await call('/bootstrap')
    assert.equal(pub.status, 200)
    assert.equal(pub.data.authenticated, false)
    assert.equal(pub.data.users.length, 8)
    assert.equal(pub.data.users[0].id, 'u_admin')
    assert.equal('permissions' in pub.data.users[0], false, '公开账号列表不应暴露权限')
    assert.equal('counts' in pub.data, false, '未登录 bootstrap 不应暴露业务统计')

    // 伪造 X-User-Id / query / body 均不可获得身份
    assert.equal((await call('/workbench', { headers: { 'X-User-Id': 'u_admin' } })).status, 401)
    assert.equal((await call('/workbench?userId=u_admin')).status, 401)
    assert.ok([401, 404].includes((await call('/session/switch', { method: 'POST', body: { userId: 'u_admin' } })).status), '免密切换接口必须不可用')

    const bad = await login('u_admin', 'Wrong@12345')
    assert.equal(bad.status, 401)
    assert.equal(bad.data.error, '账号或密码错误')

    const ok = await login('u_admin')
    assert.equal(ok.status, 200)
    assert.ok(ok.data.token && ok.data.token.length > 30)
    assert.equal(ok.data.user.id, 'u_admin')
    assert.ok(ok.cookie.includes('wb_session='))
    assert.ok(/HttpOnly/i.test(ok.cookie))
    assert.ok(/SameSite=Strict/i.test(ok.cookie))

    const me = await call('/bootstrap', { token: ok.data.token })
    assert.equal(me.data.authenticated, true)
    assert.equal(me.data.me.id, 'u_admin')
    assert.ok(me.data.counts)

    const cookieToken = ok.cookie.split(';')[0]
    const viaCookie = await call('/workbench', { cookie: cookieToken })
    assert.equal(viaCookie.status, 200)
    assert.equal((await call('/auth/session', { cookie: cookieToken })).data.authenticated, true)

    // 退出后会话立即失效
    assert.equal((await call('/auth/logout', { method: 'POST', token: ok.data.token })).status, 200)
    assert.equal((await call('/workbench', { token: ok.data.token })).status, 401)
    assert.equal(one(db, 'SELECT COUNT(*) AS c FROM user_sessions WHERE revoked_at IS NOT NULL').c >= 1, true)
  })
})

test('密码策略：允许 8 位字母+数字初始密码，拒绝纯数字/纯字母/过短密码', () => {
  assert.equal(validatePasswordPolicy('Zz123456').ok, true)
  assert.equal(validatePasswordPolicy('123456').ok, false)
  assert.equal(validatePasswordPolicy('weakpass').ok, false)
  assert.equal(validatePasswordPolicy('Ab1').ok, false)
})

test('生产认证：登录失败限流、密码策略与改密后旧会话/旧密码失效', async () => {
  resetLoginLimiter()
  await withServer(async ({ call, login }) => {
    for (let i = 0; i < 5; i++) assert.equal((await login('u_plan', 'Bad@123456')).status, 401)
    const locked = await login('u_plan', DEV_PASSWORD)
    assert.equal(locked.status, 429)
    assert.ok(Number(locked.headers.get('retry-after')) > 0)

    resetLoginLimiter()
    const ok = await login('u_plan')
    assert.equal(ok.status, 200)
    const token = ok.data.token
    // 第二个会话（用于验证改密后其它会话失效）
    const second = await login('u_plan')
    assert.equal(second.status, 200)

    const weak = await call('/auth/change-password', { method: 'POST', token, body: { currentPassword: DEV_PASSWORD, newPassword: 'weakpass' } })
    assert.equal(weak.status, 400)
    assert.match(weak.data.error, /密码/)
    const wrongCurrent = await call('/auth/change-password', { method: 'POST', token, body: { currentPassword: 'Wrong@12345', newPassword: 'NewPass@2026!' } })
    assert.equal(wrongCurrent.status, 400)
    const changed = await call('/auth/change-password', { method: 'POST', token, body: { currentPassword: DEV_PASSWORD, newPassword: 'NewPass@2026!' } })
    assert.equal(changed.status, 200)

    assert.equal((await call('/workbench', { token })).status, 200, '当前会话应保留')
    assert.equal((await call('/workbench', { token: second.data.token })).status, 401, '其它会话应被撤销')
    assert.equal((await login('u_plan', DEV_PASSWORD)).status, 401, '旧密码应失效')
    assert.equal((await login('u_plan', 'NewPass@2026!')).status, 200, '新密码应可登录')
  })
})

test('生产认证：管理员新增/重置密码遵守策略并撤销目标会话', async () => {
  resetLoginLimiter()
  await withServer(async ({ call, login }) => {
    const admin = await login('u_admin')
    const adminToken = admin.data.token
    const weakCreate = await call('/admin/users', { method: 'POST', token: adminToken, body: { id: 'u_secure1', name: '安全测试', role: 'operator', password: '123456' } })
    assert.equal(weakCreate.status, 400)
    const created = await call('/admin/users', { method: 'POST', token: adminToken, body: { id: 'u_secure1', name: '安全测试', role: 'operator', password: 'FirstPass@2026!' } })
    assert.equal(created.status, 201)
    const u1 = await login('u_secure1', 'FirstPass@2026!')
    assert.equal(u1.status, 200)
    const reset = await call('/admin/users/u_secure1', { method: 'PATCH', token: adminToken, body: { password: 'ResetPass@2026!' } })
    assert.equal(reset.status, 200)
    assert.equal((await call('/workbench', { token: u1.data.token })).status, 401, '重置密码后目标账号旧会话应失效')
    assert.equal((await login('u_secure1', 'FirstPass@2026!')).status, 401)
    const u2 = await login('u_secure1', 'ResetPass@2026!')
    assert.equal(u2.status, 200)
    assert.equal(u2.data.mustChangePassword, false)
  })
})

test('审批职责分离与权限矩阵：禁止自审批，按权限授予审批，管理员可复核他人', () => {
  const db = seededDb()
  const equip = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const quality = one(db, "SELECT * FROM users WHERE id = 'u_quality'")
  const itot = one(db, "SELECT * FROM users WHERE id = 'u_itot'")
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const admin = one(db, "SELECT * FROM users WHERE id = 'u_admin'")

  const apE = createApproval(db, { title: '职责分离-设备', actionType: 'write_work_order', approverRole: 'equipment', requestedBy: equip.id, actor: equip, idempotencyKey: 'sep-e', preview: { fields: { equipment: 'M-101', title: 't' } }, impact: {} }).approval
  assert.throws(() => decideApproval(db, { id: apE.id, decision: 'approve', actor: equip }), (e) => e.status === 403 && /申请人不能审批/.test(e.message))
  assert.throws(() => decideApproval(db, { id: apE.id, decision: 'approve', actor: itot }), (e) => e.status === 403 && /审批权限/.test(e.message))
  assert.throws(() => decideApproval(db, { id: apE.id, decision: 'approve', actor: quality }), (e) => e.status === 403)
  assert.equal(decideApproval(db, { id: apE.id, decision: 'approve', actor: manager, note: '同意' }).approval.status, 'done')

  const apQ = createApproval(db, { title: '职责分离-质量', actionType: 'write_qms_action', approverRole: 'quality', requestedBy: quality.id, actor: quality, idempotencyKey: 'sep-q', preview: { fields: {} }, impact: {} }).approval
  assert.throws(() => decideApproval(db, { id: apQ.id, decision: 'approve', actor: quality }), (e) => e.status === 403 && /申请人不能审批/.test(e.message))
  assert.equal(decideApproval(db, { id: apQ.id, decision: 'approve', actor: admin, note: '超管复核' }).approval.status, 'done')

  const apA = createApproval(db, { title: '职责分离-管理员本人', actionType: 'write_work_order', approverRole: 'equipment', requestedBy: admin.id, actor: admin, idempotencyKey: 'sep-a', preview: { fields: { equipment: 'M-101', title: 't' } }, impact: {} }).approval
  assert.throws(() => decideApproval(db, { id: apA.id, decision: 'approve', actor: admin }), (e) => e.status === 403 && /申请人不能审批/.test(e.message))
  assert.equal(decideApproval(db, { id: apA.id, decision: 'approve', actor: manager, note: '厂长复核' }).approval.status, 'done')
})

test('审计链加固：HMAC 链、锚点检测尾部截断/清空/篡改，并支持旧链一次性重算', () => {
  const db = seededDb()
  const v0 = verifyAuditChain(db)
  assert.equal(v0.valid, true)
  assert.equal(v0.algorithm, 'HMAC-SHA256')
  const before = v0.total

  appendAudit(db, { actor: { id: 'u_admin', name: '超级管理员', role: 'admin' }, action: 'test.audit', targetType: 'system', targetId: 'x', detail: { ok: true } })
  const v1 = verifyAuditChain(db)
  assert.equal(v1.valid, true)
  assert.equal(v1.total, before + 1)

  // 尾部截断：删除最后一条记录，锚点不一致必须失败
  db.prepare('DELETE FROM audit_logs WHERE seq = (SELECT MAX(seq) FROM audit_logs)').run()
  const v2 = verifyAuditChain(db)
  assert.equal(v2.valid, false)
  assert.match(v2.reason || '', /截断|锚点/)

  // 篡改详情
  const db2 = seededDb()
  db2.prepare('UPDATE audit_logs SET detail_json = ? WHERE seq = 1').run('{"tampered":true}')
  assert.equal(verifyAuditChain(db2).valid, false)

  // 清空全部日志但锚点保留
  const db3 = seededDb()
  db3.prepare('DELETE FROM audit_logs').run()
  assert.equal(verifyAuditChain(db3).valid, false)

  // 旧库/状态丢失升级：重算 HMAC 链后恢复有效
  const db4 = seededDb()
  db4.prepare('DELETE FROM audit_chain_state').run()
  db4.prepare('UPDATE audit_logs SET hash = ? WHERE seq = 1').run('legacy-sha256-hash')
  const upgraded = upgradeAuditChain(db4)
  assert.ok(upgraded > 0)
  assert.equal(verifyAuditChain(db4).valid, true)

  // 已存在锚点状态时，upgradeAuditChain 不得重算/洗白被截断或清空的链
  const db5 = seededDb()
  appendAudit(db5, { actor: { id: 'u_admin', name: '超级管理员', role: 'admin' }, action: 'test.audit', targetType: 'system', targetId: 'y', detail: {} })
  db5.prepare('DELETE FROM audit_logs WHERE seq = (SELECT MAX(seq) FROM audit_logs)').run()
  assert.equal(verifyAuditChain(db5).valid, false)
  const rechain1 = upgradeAuditChain(db5)
  assert.equal(rechain1, 0)
  assert.equal(verifyAuditChain(db5).valid, false, '有锚点状态时重启升级不得洗白截断链')
  db5.prepare('DELETE FROM audit_logs').run()
  upgradeAuditChain(db5)
  assert.equal(verifyAuditChain(db5).valid, false, '有锚点状态时清空日志后不得删除锚点/恢复有效')
  assert.ok(one(db5, 'SELECT * FROM audit_chain_state WHERE id = 1'))
})

test('生产初始密码：生产模式强制密码策略、独立盐；种子迁移保留运行期状态', () => {
  const prevEnv = { NODE_ENV: process.env.NODE_ENV, INITIAL_PASSWORD: process.env.INITIAL_PASSWORD }
  try {
    process.env.NODE_ENV = 'production'
    process.env.INITIAL_PASSWORD = '123456'
    assert.throws(() => resolveInitialPassword({ refresh: true }), /密码策略/)
    process.env.INITIAL_PASSWORD = 'Zz123456'
    const db = openDb(':memory:')
    seedAll(db)
    ensureUserPasswords(db)
    const hashes = rows(db, 'SELECT password_hash FROM users').map((u) => u.password_hash)
    assert.equal(new Set(hashes).size, hashes.length, '同一初始密码必须为每个账号生成独立随机盐 hash')
  } finally {
    if (prevEnv.NODE_ENV === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevEnv.NODE_ENV
    if (prevEnv.INITIAL_PASSWORD === undefined) delete process.env.INITIAL_PASSWORD
    else process.env.INITIAL_PASSWORD = prevEnv.INITIAL_PASSWORD
  }
  const db = seededDb()
  db.prepare("UPDATE artifacts SET status = '已签署', signed_by = '陈思雨', archived = 1 WHERE id = 'art-diag-002'").run()
  db.prepare("UPDATE alarms SET status = '已关闭', ack_by = '张明远' WHERE id = 'al1'").run()
  db.prepare("UPDATE work_orders SET status = '进行中', assignee = '测试人' WHERE id = 'wo-1'").run()
  applySeedV2(db)
  const art = one(db, "SELECT status, signed_by, archived FROM artifacts WHERE id = 'art-diag-002'")
  assert.equal(art.status, '已签署')
  assert.equal(art.signed_by, '陈思雨')
  assert.equal(art.archived, 1)
  const al = one(db, "SELECT status, ack_by FROM alarms WHERE id = 'al1'")
  assert.equal(al.status, '已关闭')
  assert.equal(al.ack_by, '张明远')
  const wo = one(db, "SELECT status, assignee FROM work_orders WHERE id = 'wo-1'")
  assert.equal(wo.status, '进行中')
  assert.equal(wo.assignee, '测试人')
  assert.equal(verifyAuditChain(db).valid, true, '种子迁移后审计链应保持有效')
})

test('模块权限：技能/智能体管理写接口按权限校验，普通岗位 403；连接器健康检查按 connections 权限；阶段门 index 校验', async () => {
  resetLoginLimiter()
  await withServer(async ({ db, call, login }) => {
    const equip = await login('u_equip')
    const itot = await login('u_itot')
    const op = await login('u_op')
    const admin = await login('u_admin')
    // u_equip 无 skills/agents 权限
    assert.equal((await call('/skills', { method: 'POST', token: equip.data.token, body: { name: '越权技能' } })).status, 403)
    assert.equal((await call('/agents/draft', { method: 'POST', token: equip.data.token, body: { messages: [] } })).status, 403)
    assert.equal((await call('/models/route-preview', { method: 'POST', token: op.data.token, body: { scenarioKey: 'equipment', requestedCode: 'auto' } })).status, 403)
    // u_equip 有 connections 权限，可执行连接器健康检查与路由预览
    assert.equal((await call('/connectors/conn_mes/test', { method: 'POST', token: equip.data.token, body: {} })).status, 200)
    assert.equal((await call('/models/route-preview', { method: 'POST', token: equip.data.token, body: { scenarioKey: 'equipment', requestedCode: 'auto' } })).status, 200)
    // u_itot 有 skills 权限可进入创建流程（空名称返回 400 而非 403）
    assert.equal((await call('/skills', { method: 'POST', token: itot.data.token, body: { name: '' } })).status, 400)
    // 阶段门 index 必须为非负整数，空/对象 body 不得翻转首项
    const gateId = one(db, 'SELECT id FROM gates LIMIT 1').id
    assert.equal((await call(`/gates/${gateId}/toggle`, { method: 'POST', token: admin.data.token, body: {} })).status, 400)
    assert.equal((await call(`/gates/${gateId}/toggle`, { method: 'POST', token: admin.data.token, body: { index: -1 } })).status, 400)
    assert.equal((await call(`/gates/${gateId}/toggle`, { method: 'POST', token: admin.data.token, body: { index: 0 } })).status, 200)
  })
})

test('llm_enabled 设置生效、敏感场景不外发、CORS/安全头生效', async () => {
  resetLoginLimiter()
  await withServer(async ({ db, call }) => {
    const health = await call('/health')
    assert.equal(health.status, 200)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.ok(health.headers.get('x-request-id'))
    assert.equal((await call('/health', { origin: 'https://evil.example' })).status, 403)
    const allowed = await call('/health', { origin: 'http://localhost:5173' })
    assert.equal(allowed.status, 200)
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173')

    const original = { base: process.env.LLM_BASE_URL, key: process.env.LLM_API_KEY, model: process.env.LLM_MODEL }
    process.env.LLM_BASE_URL = 'https://api.deepseek.com'
    process.env.LLM_API_KEY = 'sk-test-hardening'
    process.env.LLM_MODEL = 'deepseek-chat'
    try {
      db.prepare("UPDATE settings SET value = 'false' WHERE key = 'llm_enabled'").run()
      assert.equal(externalLlmConfig(db), null)
      assert.equal(getQaStatus(db).configured, false)
      assert.equal(await tryLlmEnhance({ system: 's', prompt: 'p', scenarioKey: 'sop', db }), null)
      db.prepare("UPDATE settings SET value = 'true' WHERE key = 'llm_enabled'").run()
      assert.ok(externalLlmConfig(db))
      assert.equal(getQaStatus(db).configured, true)
      // 敏感任务场景默认不向外部网关发送摘要
      assert.equal(await tryLlmEnhance({ system: 's', prompt: 'p', scenarioKey: 'equipment', db }), null)
      assert.equal(await tryLlmEnhance({ system: 's', prompt: 'p', scenarioKey: 'quality', db }), null)
    } finally {
      process.env.LLM_BASE_URL = original.base || ''
      process.env.LLM_API_KEY = original.key || ''
      process.env.LLM_MODEL = original.model || ''
    }
  })
})

test('输入健壮性：任务约束异常类型自动归一化，不产生 500；安全组卷人数非法时回退默认值', async () => {
  resetLoginLimiter()
  await withServer(async ({ db, call, login }) => {
    const admin = await login('u_admin')
    const token = admin.data.token
    const r1 = await call('/tasks', { method: 'POST', token, body: { scenarioKey: 'equipment', title: '异常约束测试', constraints: { bad: true } } })
    assert.equal(r1.status, 201)
    const r2 = await call('/tasks', { method: 'POST', token, body: { scenarioKey: 'equipment', title: '字符串约束测试', constraints: '只读设备; 禁止下发' } })
    assert.equal(r2.status, 201)
    const msgs = rows(db, 'SELECT content FROM task_messages WHERE task_id = ? ORDER BY rowid ASC', r2.data.task.id).map((x) => x.content).join('\n')
    assert.ok(msgs.includes('只读设备；禁止下发'), '约束文案未使用归一化结果')
    const q1 = await call('/safety/quiz', { method: 'POST', token, body: { count: { bad: 1 } } })
    assert.equal(q1.status, 201)
    const q2 = await call('/safety/quiz', { method: 'POST', token, body: { count: 999 } })
    assert.equal(q2.status, 201)
    // 异常字段类型（对象/数组）不产生 500，按默认值安全归一化
    const t3 = await call('/tasks', { method: 'POST', token, body: { scenarioKey: 'equipment', title: { a: 1 }, goal: ['g'], object: 'str', priority: {}, runNow: false } })
    assert.equal(t3.status, 201)
    const cs = await call('/chat/sessions', { method: 'POST', token, body: { title: { x: 1 }, scenarioHint: { y: 2 }, agentId: ['a'] } })
    assert.equal(cs.status, 201)
    const cm = await call(`/chat/sessions/${cs.data.session.id}/messages`, { method: 'POST', token, body: { content: { a: 1 } } })
    assert.equal(cm.status, 400)
    for (const [key, body] of [
      ['equipment', { equipmentCode: { x: 1 }, window: [], title: {} }],
      ['quality', { defectId: { x: 1 }, title: [] }],
      ['sop', { process: { x: 1 }, actualParams: { a: 1 }, question: {} }],
      ['shift', { date: { x: 1 }, title: [] }],
      ['safety', { question: { x: 1 }, area: {} }],
      ['design', { query: { x: 1 }, title: [] }]
    ]) {
      const r = await call(`/apps/${key}/analyze`, { method: 'POST', token, body })
      assert.equal(r.status, 201, `${key} 分析接口异常类型输入应归一化而不是 500`)
    }
  })
})
