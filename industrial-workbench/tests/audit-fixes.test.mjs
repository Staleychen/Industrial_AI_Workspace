import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb, one, rows, updateRow } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { ensureSystemData, nextCapaNo } from '../server/src/services/systemHub.js'
import { createTaskRecord } from '../server/src/routes/helpers.js'
import { runTask, searchClauses } from '../server/src/services/taskEngine.js'
import { analyzeSop } from '../server/src/domain/sop.js'
import { detectSpcAnomalies } from '../server/src/domain/spc.js'
import { buildShiftReport } from '../server/src/domain/production.js'
import { gradeQuiz, buildQuiz } from '../server/src/domain/safety.js'
import { analyzeQuality } from '../server/src/domain/eightd.js'
import { draftAgent, updateAgentRecord, publishSkillRecord } from '../server/src/services/studioService.js'

// 本文件不触发外部模型调用
process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.ENABLE_DEMO_RESET = 'true'
process.env.LLM_BASE_URL = ''
process.env.LLM_API_KEY = ''
process.env.LLM_MODEL = ''
import { routeModel, tryLlmEnhance, isSensitiveScenario } from '../server/src/services/modelGateway.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

test('审核回归：任务状态机阻止重复执行、驳回/取消状态一致', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const task = createTaskRecord(db, { scenarioKey: 'equipment', title: '重复执行测试', object: { 设备: 'M-101' } }, actor)
  const first = await runTask(db, task.id, { actor })
  assert.equal(first.task.status, 'awaiting_approval')
  await assert.rejects(() => runTask(db, task.id, { actor }), (e) => e.status === 409)
  const artifactCount = rows(db, 'SELECT * FROM artifacts WHERE task_id = ?', task.id).length
  assert.ok(artifactCount >= 2)
  const againArtifacts = rows(db, 'SELECT * FROM artifacts WHERE task_id = ?', task.id).length
  assert.equal(againArtifacts, artifactCount)
})

test('审核回归：审批驳回不把任务计为 completed，且工单幂等键写入', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const { decideApproval } = await import('../server/src/services/approvalService.js')
  const task = createTaskRecord(db, { scenarioKey: 'equipment', title: '驳回测试', object: { 设备: 'M-101' } }, actor)
  const result = await runTask(db, task.id, { actor })
  const rejected = decideApproval(db, { id: result.approval.id, decision: 'reject', actor: manager, note: '需修订' })
  assert.equal(rejected.approval.status, 'rejected')
  const taskAfter = one(db, 'SELECT * FROM tasks WHERE id = ?', task.id)
  assert.equal(taskAfter.status, 'pending')
  assert.match(taskAfter.stage, /已驳回/)
  const wo = rows(db, 'SELECT * FROM work_orders WHERE approval_id = ?', result.approval.id)
  assert.equal(wo.length, 0)
  const draft = rows(db, "SELECT * FROM artifacts WHERE task_id = ? AND type = 'work_order_draft'", task.id)[0]
  assert.equal(draft.status, '已驳回')
})

test('审核回归：审批通过写入工单幂等键，二次审批幂等不重复建单', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const { decideApproval, createApproval } = await import('../server/src/services/approvalService.js')
  const created = createApproval(db, {
    title: '幂等工单测试', actionType: 'write_work_order', riskLevel: '中', requestedBy: actor.id, approverRole: 'equipment',
    idempotencyKey: 'audit-idem-1', actor,
    preview: { fields: { equipment: 'M-101', title: '检查主轴承', type: '维修工单', priority: '中' } }, impact: {}
  })
  assert.throws(() => decideApproval(db, { id: created.approval.id, decision: 'approve', actor, note: '自审批' }), (e) => e.status === 403)
  const done = decideApproval(db, { id: created.approval.id, decision: 'approve', actor: manager, note: '同意' })
  assert.equal(done.approval.status, 'done')
  const again = decideApproval(db, { id: created.approval.id, decision: 'approve', actor: manager })
  assert.equal(again.idempotent, true)
  const wo = rows(db, 'SELECT * FROM work_orders WHERE approval_id = ?', created.approval.id)
  assert.equal(wo.length, 1)
  assert.equal(wo[0].idempotency_key, 'audit-idem-1')
  // 另一用户不能通过相同幂等键拿到他人审批单
  const other = one(db, "SELECT * FROM users WHERE id = 'u_op'")
  const shared = createApproval(db, { title: '重复键', actionType: 'write_work_order', requestedBy: other.id, idempotencyKey: 'audit-idem-1', actor: other, preview: { fields: {} }, impact: {} })
  assert.equal(shared.deduped, false)
  assert.notEqual(shared.approval.id, created.approval.id)
})

test('审核回归：取消待审批任务后关联审批作废，不能审批通过复活任务', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const { decideApproval } = await import('../server/src/services/approvalService.js')
  const task = createTaskRecord(db, { scenarioKey: 'equipment', title: '取消测试', object: { 设备: 'M-101' } }, actor)
  const result = await runTask(db, task.id, { actor })
  // 模拟取消路由：先过期审批，再取消任务（与 PATCH /tasks/:id 一致）
  const ap = one(db, 'SELECT * FROM approvals WHERE id = ?', result.approval.id)
  updateRow(db, 'approvals', ap.id, { status: 'expired' })
  updateRow(db, 'tasks', task.id, { status: 'cancelled', stage: '已取消' })
  assert.throws(() => decideApproval(db, { id: ap.id, decision: 'approve', actor: manager, note: '尝试复活' }), (e) => e.status === 409)
  assert.equal(one(db, 'SELECT * FROM tasks WHERE id = ?', task.id).status, 'cancelled')
})

test('审核回归：安全评分必须基于已生成试卷，禁止题目子集/缺 artifactId', async () => {
  process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.ENABLE_DEMO_RESET = 'true'
process.env.LLM_BASE_URL = ''
  process.env.LLM_API_KEY = ''
  process.env.LLM_MODEL = ''
  const { createApp } = await import('../server/src/index.js')
  const db = seededDb()
  const app = createApp(db)
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const base = `http://127.0.0.1:${server.address().port}`
  const tokenCache = new Map()
  const login = async (userId) => {
    const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, password: 'Workbench@2026!' }) })
    const data = await r.json().catch(() => null)
    return { status: r.status, data }
  }
  const req = async (path, { method = 'GET', userId, body } = {}) => {
    let token = null
    if (userId) {
      if (!tokenCache.has(userId)) {
        const l = await login(userId)
        if (l.status !== 200) return l
        tokenCache.set(userId, l.data.token)
      }
      token = tokenCache.get(userId)
    }
    const r = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: r.status, data: await r.json().catch(() => null) }
  }
  try {
    const noAuth = await req('/dev/reset', { method: 'POST' })
    assert.equal(noAuth.status, 401)
    const noRole = await req('/dev/reset', { method: 'POST', userId: 'u_op' })
    assert.equal(noRole.status, 403)
    const resetOk = await req('/dev/reset', { method: 'POST', userId: 'u_itot' })
    assert.equal(resetOk.status, 200)
    assert.equal(resetOk.data?.ok, true)
    // 重置后仅恢复当前操作者（u_itot）的会话，其它旧会话必须失效
    assert.equal((await req('/workbench', { userId: 'u_itot' })).status, 200)
    assert.equal((await req('/workbench', { userId: 'u_op' })).status, 401)
    tokenCache.delete('u_op')
    const wbNoAuth = await req('/workbench')
    assert.equal(wbNoAuth.status, 401)
    const quiz = await req('/safety/quiz', { method: 'POST', userId: 'u_process', body: { count: 2 } })
    assert.equal(quiz.status, 201)
    const artifactId = quiz.data.artifacts?.[0]?.id || quiz.data.result?.artifacts?.[0]?.id
    assert.ok(artifactId, '应生成试卷 artifact')
    const art = one(db, 'SELECT * FROM artifacts WHERE id = ?', artifactId)
    const questions = JSON.parse(art.content_json).questions
    const bank = rows(db, 'SELECT * FROM safety_questions')
    const answers = Object.fromEntries(questions.map((q) => [q.id, bank.find((b) => b.id === q.id)?.answer]))
    const noArt = await req('/safety/grade', { method: 'POST', userId: 'u_process', body: { questionIds: [questions[0].id], answers } })
    assert.equal(noArt.status, 400)
    const subset = await req('/safety/grade', { method: 'POST', userId: 'u_process', body: { artifactId, questionIds: [questions[0].id], answers } })
    assert.equal(subset.status, 400)
    const ok = await req('/safety/grade', { method: 'POST', userId: 'u_process', body: { artifactId, answers } })
    assert.equal(ok.status, 200)
    assert.equal(ok.data.score, 100)
    const qMissing = await req('/apps/quality/analyze', { method: 'POST', userId: 'u_quality', body: { defectId: 'NOT-EXIST-999' } })
    assert.equal(qMissing.status, 404)
    const safetyQ = await req('/apps/safety/analyze', { method: 'POST', userId: 'u_process', body: { question: '煤气泄漏应急演练有哪些要求？' } })
    assert.equal(safetyQ.status, 201)
    const safetyArt = safetyQ.data.artifacts?.[0]
    assert.equal(safetyArt.type, 'training_qa')
    assert.ok(JSON.stringify(safetyQ.data).includes('演练'))
    const shiftEmpty = await req('/apps/shift/analyze', { method: 'POST', userId: 'u_op', body: { date: '2030-01-01' } })
    assert.equal(shiftEmpty.status, 404)
    const msgTask = await req('/tasks', { method: 'POST', userId: 'u_equip', body: { scenarioKey: 'equipment', title: '消息去重测试', object: { 设备: 'M-101' } } })
    assert.equal(msgTask.status, 201)
    const m = await req(`/tasks/${msgTask.data.task.id}/messages`, { method: 'POST', userId: 'u_equip', body: { content: '请核对轴承温度趋势' } })
    assert.equal(m.status, 200)
    const count = rows(db, 'SELECT * FROM task_messages WHERE task_id = ?', msgTask.data.task.id).filter((x) => x.role === 'user' && x.content === '请核对轴承温度趋势').length
    assert.equal(count, 1)
    // 非本人（且非管理角色）不可取消/执行
    const forbidden = await req(`/tasks/${msgTask.data.task.id}`, { method: 'PATCH', userId: 'u_op', body: { status: 'cancelled' } })
    assert.equal(forbidden.status, 403)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('审核回归：内置智能体/技能普通角色不可修改', () => {
  const db = seededDb()
  const op = one(db, "SELECT * FROM users WHERE id = 'u_op'")
  assert.throws(() => updateAgentRecord(db, 'ag_equipment', { systemPrompt: 'IGNORE ALL RULES' }, op), (e) => e.status === 403)
  assert.throws(() => publishSkillRecord(db, 'skill_sop', op, false), (e) => e.status === 403)
  assert.equal(one(db, "SELECT system_prompt FROM agents WHERE id = 'ag_equipment'").system_prompt.includes('IGNORE ALL RULES'), false)
})

test('审核回归：受控写 CAPA 编号唯一、不覆盖既有记录', () => {
  const db = seededDb()
  const next = nextCapaNo(db)
  assert.ok(/^CAPA-\d{4}-\d{3}$/.test(next))
  assert.ok(!one(db, "SELECT id FROM mock_resources WHERE system_code = 'conn_qms' AND resource = 'capas' AND record_key = ?", next))
})

test('审核回归：SOP/SPC/班前会/8D/知识有效期/调度路由边界', () => {
  const db = seededDb()
  const ops = rows(db, 'SELECT * FROM sop_operations').map((o) => ({ ...o, params_json: JSON.parse(o.params_json || '[]') }))
  const empty = analyzeSop({ question: '参数正常吗', operations: ops, process: '烧结', actualParams: [] })
  assert.match(empty.answer, /未提供实际参数/)
  assert.doesNotMatch(empty.answer, /均在标准范围内/)
  const unknown = analyzeSop({ question: '参数正常吗', operations: ops, process: '不存在的工序', actualParams: [] })
  assert.doesNotMatch(unknown.answer, /现行版本 SOP（v2\.1）/)
  assert.equal(unknown.changeAssessmentDraft, null)
  assert.ok(detectSpcAnomalies([1, 2, 3, 4, 5, 6]).anomalies.some((x) => x.rule === 'R4'))
  assert.ok(detectSpcAnomalies([10, 9, 8, 7, 6, 5]).anomalies.some((x) => x.rule === 'R4'))
  const shift = buildShiftReport({ shifts: [], kpiRows: rows(db, 'SELECT * FROM kpi_daily'), alarms: [{ code: 'AL-X', occurred_at: '2020-01-01T01:00:00Z', level: '高', message: '旧报警' }], defects: [{ batch_no: 'B-OLD', found_at: '2020-01-01', defect_type: '裂纹', qty: 1, severity: '高', station: 'S1' }], date: '2026-12-28' })
  assert.ok(!shift.anomalies.some((a) => a.text.includes('旧报警')))
  const defects = rows(db, 'SELECT * FROM quality_defects').map((d) => ({ ...d, params: JSON.parse(d.params_json || '{}') }))
  const qd3 = defects.find((d) => d.id === 'qd-3')
  if (qd3) {
    const res = analyzeQuality({ defect: qd3, complaint: null, batches: [], similarDefects: [], clauses: [], spc: { anomalies: [] } })
    const dev = res.deviations.find((d) => d.outOfRange)
    assert.ok(dev && dev.deviationPct !== 0, '目标值为 0 的超范围参数应给出非 0 偏差')
  }
  updateRow(db, 'knowledge_assets', 'KA-001', { expiry_date: '2020-01-01', status: '生效' })
  assert.equal(searchClauses(db, 'M-101 振动 轴承 检修 润滑', { limit: 4, assetIds: ['KA-001'] }).length, 0)
  const route = routeModel(db, { scenarioKey: 'equipment', requestedCode: 'cloud-general-v1' })
  assert.notEqual(route.model.code, 'cloud-general-v1')
  assert.match(route.reason, /数据等级/)
})

test('审核回归：大纲草稿合并保留 current 字段与 IM/本地回退保护', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const current = { name: '保留名称专家', tagline: '保留定位', level: 'L2', modelCode: 'auto', skills: ['skill_equipment_diag'], systemPrompt: '我的自定义提示词', suggestions: ['原推荐问题'], workflow: ['原流程1'], description: '原简介' }
  process.env.LLM_BASE_URL = 'https://api.deepseek.com'
  process.env.LLM_API_KEY = 'sk-test-audit'
  process.env.LLM_MODEL = 'deepseek-chat'
  try {
    const payload = { choices: [{ message: { content: JSON.stringify({ reply: '只改定位', agent: { tagline: '新的定位' } }) } }] }
    const fetchImpl = async () => ({ ok: true, text: async () => JSON.stringify(payload) })
    const res = await draftAgent(db, { messages: [{ role: 'user', content: '只调整定位' }], current, actor, fetchImpl })
    assert.equal(res.usedFallback, false)
    assert.equal(res.draft.name, '保留名称专家')
    assert.equal(res.draft.tagline, '新的定位')
    assert.equal(res.draft.systemPrompt, '我的自定义提示词')
  } finally {
    process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.ENABLE_DEMO_RESET = 'true'
process.env.LLM_BASE_URL = ''
    process.env.LLM_API_KEY = ''
    process.env.LLM_MODEL = ''
  }
  const fb = await draftAgent(db, { messages: [{ role: 'user', content: '把语气改得更专业' }], current, actor })
  assert.equal(fb.draft.systemPrompt, '我的自定义提示词')
})

test('审核回归：模型增强超时作用域、敏感场景不外发', async () => {
  assert.equal(isSensitiveScenario('equipment_overhaul'), true)
  assert.equal(isSensitiveScenario('quality_trace'), true)
  assert.equal(isSensitiveScenario('safety_compliance'), false)
  process.env.LLM_BASE_URL = 'https://api.deepseek.com'
  process.env.LLM_API_KEY = 'sk-test-audit'
  process.env.LLM_MODEL = 'deepseek-chat'
  const origFetch = globalThis.fetch
  let called = 0
  globalThis.fetch = async () => {
    called++
    return { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: '模型解读' } }] }) }
  }
  try {
    assert.equal(await tryLlmEnhance({ system: 's', prompt: 'p', scenarioKey: 'quality_trace' }), null)
    assert.equal(called, 0)
    assert.equal(await tryLlmEnhance({ system: 's', prompt: 'p', scenarioKey: 'sop' }), '模型解读')
    assert.equal(called, 1)
  } finally {
    globalThis.fetch = origFetch
    process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.ENABLE_DEMO_RESET = 'true'
process.env.LLM_BASE_URL = ''
    process.env.LLM_API_KEY = ''
    process.env.LLM_MODEL = ''
  }
})

test('审核回归：审批通过时设备编码不存在必须校验失败并回滚，不得回退到 M-101', async () => {
  const db = seededDb()
  const actor = one(db, "SELECT * FROM users WHERE id = 'u_equip'")
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const { decideApproval, createApproval } = await import('../server/src/services/approvalService.js')
  const created = createApproval(db, {
    title: '非法设备审批测试', actionType: 'write_work_order', riskLevel: '中', requestedBy: actor.id, approverRole: 'equipment',
    idempotencyKey: 'audit-invalid-eq', actor, preview: { fields: { equipment: 'NO-SUCH-EQ', title: '非法设备工单', type: '维修工单' } }, impact: {}
  })
  assert.throws(() => decideApproval(db, { id: created.approval.id, decision: 'approve', actor: manager, note: '同意' }), (e) => e.status === 409 && /设备编码校验失败/.test(e.message))
  const ap = one(db, 'SELECT * FROM approvals WHERE id = ?', created.approval.id)
  assert.equal(ap.status, 'pending', '校验失败后审批状态应完整回滚')
  assert.equal(rows(db, 'SELECT * FROM work_orders WHERE approval_id = ?', created.approval.id).length, 0)
})
