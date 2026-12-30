import { Router } from 'express'
import { rows, one, parseJson, toJson, nowIso, updateRow, insertRow, uid, migrate, PLATFORM_NAME } from '../db.js'
import { seedAll } from '../seed/index.js'
import { ROLES, TASK_STATUS, APPROVAL_STATUS, ACTION_LEVELS, SCENARIO_APPS, DATA_LEVELS } from '../constants.js'
import {
  hydrateTask, hydrateApproval, hydrateArtifact, hydrateMessage, hydrateScenario, hydrateEvaluation,
  hydrateKnowledgeAsset, hydrateTerm
} from '../services/serialize.js'
import { appendAudit, verifyAuditChain } from '../services/audit.js'
import { createApproval, decideApproval, listApprovals, HttpError } from '../services/approvalService.js'
import { ensureSystemData } from '../services/systemHub.js'
import { runTask, getTaskDetail, searchClauses } from '../services/taskEngine.js'
import { createTaskRecord, taskWithMeta, getActor, actorFromUser, SCENARIO_DEFAULTS, asyncRoute } from './helpers.js'
import { routeModel, externalLlmConfig } from '../services/modelGateway.js'
import { summarizeProduction, round } from '../domain/kpi.js'
import { genSeries, evaluateSensorSeries } from '../domain/timeseries.js'
import { analyzeEnergy } from '../domain/energy.js'
import { analyzeKitting } from '../domain/kitting.js'
import { analyzeHazards, gradeQuiz } from '../domain/safety.js'

function userView(u) {
  if (!u) return null
  const role = ROLES.find((r) => r.key === u.role)
  return {
    id: u.id, name: u.name, role: u.role, roleName: role?.name || u.role_name || u.role, shortRole: role?.short || u.role,
    title: u.title, dept: u.dept, siteId: u.site_id, color: u.color, permissions: parseJson(u.permissions, []), description: u.description,
    status: u.status || '启用', createdAt: u.created_at || null, updatedAt: u.updated_at || null, isSuperAdmin: u.role === 'admin'
  }
}

export function apiRouter(db) {
  const r = Router()

  r.get('/health', (req, res) => res.json({ status: 'ok', service: 'industrial-workbench-server', time: nowIso() }))

  // 演示环境数据重置：清空全部业务表并重新写入种子数据（用于验收/演示复现；生产部署可设置 ENABLE_DEMO_RESET=false 关闭）
  r.post('/dev/reset', (req, res) => {
    if (process.env.ENABLE_DEMO_RESET === 'false') return res.status(403).json({ error: '演示数据重置已关闭' })
    const tables = rows(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((t) => t.name)
    db.exec('PRAGMA foreign_keys = OFF;')
    tables.forEach((name) => db.exec(`DROP TABLE IF EXISTS "${name}"`))
    db.exec('PRAGMA foreign_keys = ON;')
    migrate(db)
    seedAll(db)
    ensureSystemData(db)
    res.json({ ok: true, seeded: true, time: nowIso(), tables: tables.length })
  })

  // ============ 会话 / 启动数据 ============
  r.get('/bootstrap', (req, res) => {
    const tenant = one(db, 'SELECT * FROM tenants LIMIT 1')
    const sites = rows(db, 'SELECT * FROM sites').map((s) => ({ id: s.id, name: s.name, type: s.type, parentId: s.parent_id, description: s.description }))
    const users = rows(db, "SELECT * FROM users WHERE COALESCE(status, '启用') != '停用' ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, rowid ASC").map(userView)
    const settings = rows(db, 'SELECT * FROM settings').map((s) => ({ key: s.key, value: s.value }))
    const counts = {
      tasks: one(db, 'SELECT COUNT(*) AS c FROM tasks')?.c || 0,
      approvalsPending: one(db, "SELECT COUNT(*) AS c FROM approvals WHERE status = 'pending'")?.c || 0,
      artifacts: one(db, 'SELECT COUNT(*) AS c FROM artifacts')?.c || 0,
      knowledge: one(db, 'SELECT COUNT(*) AS c FROM knowledge_assets')?.c || 0,
      skills: one(db, 'SELECT COUNT(*) AS c FROM skills')?.c || 0,
      agents: one(db, 'SELECT COUNT(*) AS c FROM agents')?.c || 0,
      connectors: one(db, 'SELECT COUNT(*) AS c FROM connectors')?.c || 0,
      models: one(db, 'SELECT COUNT(*) AS c FROM models')?.c || 0
    }
    res.json({
      tenant, sites, users, roles: ROLES, taskStatus: TASK_STATUS, approvalStatus: APPROVAL_STATUS,
      actionLevels: ACTION_LEVELS, apps: SCENARIO_APPS, dataLevels: DATA_LEVELS, settings, counts,
      platformName: PLATFORM_NAME,
      modelProvider: externalLlmConfig() ? 'openai-compatible' : 'local',
      serverTime: nowIso()
    })
  })

  r.get('/users', (req, res) => {
    res.json({ users: rows(db, "SELECT * FROM users WHERE COALESCE(status, '启用') != '停用' ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, rowid ASC").map(userView) })
  })

  // ============ 工作台首页 ============
  r.get('/workbench', (req, res) => {
    const rawUser = getActor(req, db) || one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
    const user = userView(rawUser)
    const allTasks = rows(db, 'SELECT * FROM tasks ORDER BY created_at DESC').map((t) => taskWithMeta(db, t))
    const myTasks = allTasks.filter((t) => t.userId === user.id)
    const roleTasks = allTasks.filter((t) => t.role === user.role)
    const visibleTasks = myTasks.length ? [...myTasks, ...roleTasks.filter((t) => t.id !== myTasks[0]?.id && !myTasks.some((m) => m.id === t.id))] : roleTasks
    const pendingApprovals = listApprovals(db, { status: 'pending' })
    const canApprove = (approval) => ['manager', 'itot', 'admin'].includes(user.role) || user.role === approval.approverRole
    const myApprovals = pendingApprovals.filter(canApprove)
    const enrichApproval = (a) => {
      const reqUser = a.requestedBy ? one(db, 'SELECT name FROM users WHERE id = ?', a.requestedBy) : null
      const t = a.taskId ? one(db, 'SELECT code FROM tasks WHERE id = ?', a.taskId) : null
      return { ...a, requestedByName: reqUser?.name || a.requestedBy || '系统', taskCode: t?.code || null }
    }
    const latestKpi = rows(db, 'SELECT * FROM kpi_daily ORDER BY date DESC LIMIT 14').reverse()
    const current = latestKpi[latestKpi.length - 1] || null
    const alarms = rows(db, 'SELECT * FROM alarms ORDER BY occurred_at DESC').slice(0, 6).map((a) => ({
      ...a, equipmentCode: one(db, 'SELECT code, name FROM equipment WHERE id = ?', a.equipment_id)?.code || a.equipment_id
    }))
    const hazards = rows(db, 'SELECT * FROM safety_hazards ORDER BY CASE level WHEN \'高\' THEN 1 WHEN \'中\' THEN 2 ELSE 3 END').filter((h) => h.status !== '已关闭').slice(0, 3)
    const artifacts = rows(db, 'SELECT * FROM artifacts ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
    const totalTasks = allTasks.length
    const completedTasks = allTasks.filter((t) => t.status === 'completed').length
    const quickApps = SCENARIO_APPS.filter((a) => a.roles.includes(user.role) || user.role === 'itot' || user.role === 'manager' || user.role === 'admin')
    const scenarios = rows(db, 'SELECT * FROM scenarios ORDER BY CASE priority WHEN \'P0\' THEN 1 WHEN \'P1\' THEN 2 ELSE 3 END').map(hydrateScenario)
    res.json({
      user,
      stats: {
        myTasks: myTasks.length || roleTasks.length,
        pendingApprovals: myApprovals.length,
        openAlarms: alarms.filter((a) => a.status !== '已关闭').length,
        highHazards: hazards.filter((h) => h.level === '高').length,
        artifacts: artifacts.length,
        closedLoopTasks: completedTasks
      },
      myTasks: (visibleTasks.length ? visibleTasks : allTasks).slice(0, 6),
      todoApprovals: (myApprovals.length ? myApprovals : pendingApprovals).slice(0, 4).map(enrichApproval),
      quickApps: quickApps.length ? quickApps : SCENARIO_APPS,
      kpi: { current, trend: latestKpi, summary: summarizeProduction(latestKpi) },
      alarms, hazards, recentArtifacts: artifacts, scenarios: scenarios.slice(0, 5),
      northStar: { closedLoopTasks: completedTasks, totalTasks, closureRate: totalTasks ? round(completedTasks / totalTasks, 3) : 0 }
    })
  })

  // ============ 任务与对话 ============
  r.get('/tasks', (req, res) => {
    const { status, scenarioKey, userId, q } = req.query
    let list = rows(db, 'SELECT * FROM tasks ORDER BY created_at DESC').map((t) => taskWithMeta(db, t))
    if (status) list = list.filter((t) => t.status === status)
    if (scenarioKey) list = list.filter((t) => t.scenarioKey === scenarioKey)
    if (userId) list = list.filter((t) => t.userId === userId)
    if (q) {
      const k = String(q).toLowerCase()
      list = list.filter((t) => `${t.code} ${t.title} ${t.goal} ${t.scenarioName}`.toLowerCase().includes(k))
    }
    const all = rows(db, 'SELECT status, COUNT(*) AS c FROM tasks GROUP BY status')
    const byStatus = Object.fromEntries(Object.keys(TASK_STATUS).map((k) => [k, all.find((a) => a.status === k)?.c || 0]))
    res.json({ tasks: list, byStatus, total: list.length })
  })

  r.post('/tasks', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const task = createTaskRecord(db, req.body || {}, actor)
    if (req.body?.runNow) {
      return runTask(db, task.id, { actor }).then((result) => res.status(201).json({ task: result.task, result })).catch((e) => res.status(e.status || 500).json({ error: e.message }))
    }
    res.status(201).json({ task })
  })

  r.get('/tasks/:id', (req, res) => {
    const detail = getTaskDetail(db, req.params.id)
    if (!detail) return res.status(404).json({ error: '任务单不存在' })
    const user = one(db, 'SELECT * FROM users WHERE id = ?', detail.task.userId)
    const scenario = one(db, 'SELECT * FROM scenarios WHERE key = ?', detail.task.scenarioKey)
    res.json({ ...detail, task: { ...detail.task, userName: user?.name || detail.task.userId, roleName: user?.role_name || detail.task.role, scenarioName: scenario?.name || detail.task.scenarioKey } })
  })

  r.patch('/tasks/:id', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const row = one(db, 'SELECT * FROM tasks WHERE id = ?', req.params.id)
    if (!row) return res.status(404).json({ error: '任务单不存在' })
    const { status } = req.body || {}
    if (status === 'cancelled') {
      updateRow(db, 'tasks', row.id, { status: 'cancelled', stage: '已取消', updated_at: nowIso() })
      appendAudit(db, { actor: actorFromUser(actor), action: 'task.cancel', targetType: 'task', targetId: row.id, detail: { code: row.code } })
      return res.json({ task: taskWithMeta(db, one(db, 'SELECT * FROM tasks WHERE id = ?', row.id)) })
    }
    res.status(400).json({ error: '仅支持取消任务（status=cancelled）' })
  })

  r.post('/tasks/:id/run', asyncRoute(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const result = await runTask(db, req.params.id, { actor, userInput: req.body?.userInput || null })
    res.json(result)
  }))

  r.post('/tasks/:id/messages', asyncRoute(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const content = String(req.body?.content || '').trim()
    if (!content) return res.status(400).json({ error: '消息内容不能为空' })
    const row = one(db, 'SELECT * FROM tasks WHERE id = ?', req.params.id)
    if (!row) return res.status(404).json({ error: '任务单不存在' })
    insertRow(db, 'task_messages', {
      id: uid('msg'), task_id: row.id, role: 'user', content, steps_json: '[]', citations_json: '[]', artifact_ids_json: '[]', meta_json: '{}', created_at: nowIso()
    })
    const result = await runTask(db, row.id, { actor, userInput: content })
    res.json(result)
  }))

  // ============ 审批中心 ============
  r.get('/approvals', (req, res) => {
    const { status } = req.query
    let list = listApprovals(db, { status })
    list = list.map((a) => {
      const reqUser = a.requestedBy ? one(db, 'SELECT name, role_name FROM users WHERE id = ?', a.requestedBy) : null
      const task = a.taskId ? one(db, 'SELECT code, title FROM tasks WHERE id = ?', a.taskId) : null
      return { ...a, requestedByName: reqUser?.name || a.requestedBy || '系统', taskCode: task?.code || null, taskTitle: task?.title || null }
    })
    const counts = rows(db, 'SELECT status, COUNT(*) AS c FROM approvals GROUP BY status')
    res.json({ approvals: list, counts: Object.fromEntries(counts.map((c) => [c.status, c.c])) })
  })

  r.get('/approvals/:id', (req, res) => {
    const row = one(db, 'SELECT * FROM approvals WHERE id = ? OR code = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '审批单不存在' })
    const task = row.task_id ? one(db, 'SELECT * FROM tasks WHERE id = ?', row.task_id) : null
    const artifacts = task ? rows(db, 'SELECT * FROM artifacts WHERE task_id = ?', task.id).map(hydrateArtifact) : []
    res.json({ approval: hydrateApproval(row), task: task ? hydrateTask(task) : null, artifacts })
  })

  r.post('/approvals/:id/decide', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择审批人）' })
    const { decision, note } = req.body || {}
    const result = decideApproval(db, { id: req.params.id, decision, actor: actorFromUser(actor), note })
    res.json(result)
  })

  // ============ 交付物中心 ============
  r.get('/artifacts', (req, res) => {
    const { type, status, q, taskId } = req.query
    let list = rows(db, 'SELECT * FROM artifacts ORDER BY created_at DESC').map(hydrateArtifact)
    if (type) list = list.filter((a) => a.type === type)
    if (status) list = list.filter((a) => a.status === status)
    if (taskId) list = list.filter((a) => a.taskId === taskId)
    if (q) {
      const k = String(q).toLowerCase()
      list = list.filter((a) => `${a.code} ${a.title} ${a.type}`.toLowerCase().includes(k))
    }
    const withMeta = list.map((a) => {
      const task = a.taskId ? one(db, 'SELECT code, title FROM tasks WHERE id = ?', a.taskId) : null
      return { ...a, taskCode: task?.code || null, taskTitle: task?.title || null }
    })
    const types = rows(db, 'SELECT type, COUNT(*) AS c FROM artifacts GROUP BY type').map((t) => ({ type: t.type, count: t.c }))
    res.json({ artifacts: withMeta, types })
  })

  r.get('/artifacts/:id', (req, res) => {
    const row = one(db, 'SELECT * FROM artifacts WHERE id = ? OR code = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '交付物不存在' })
    const artifact = hydrateArtifact(row)
    const task = artifact.taskId ? one(db, 'SELECT code, title FROM tasks WHERE id = ?', artifact.taskId) : null
    res.json({ artifact, task: task ? { code: task.code, title: task.title } : null })
  })

  r.post('/artifacts/:id/sign', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const row = one(db, 'SELECT * FROM artifacts WHERE id = ?', req.params.id)
    if (!row) return res.status(404).json({ error: '交付物不存在' })
    const ts = nowIso()
    updateRow(db, 'artifacts', row.id, { status: '已签署', signed_by: actor.name, signed_at: ts, updated_at: ts })
    appendAudit(db, { actor: actorFromUser(actor), action: 'artifact.sign', targetType: 'artifact', targetId: row.id, detail: { code: row.code, title: row.title } })
    res.json({ artifact: hydrateArtifact(one(db, 'SELECT * FROM artifacts WHERE id = ?', row.id)) })
  })

  r.post('/artifacts/:id/archive', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const row = one(db, 'SELECT * FROM artifacts WHERE id = ?', req.params.id)
    if (!row) return res.status(404).json({ error: '交付物不存在' })
    const ts = nowIso()
    updateRow(db, 'artifacts', row.id, { archived: 1, status: '已归档', updated_at: ts })
    appendAudit(db, { actor: actorFromUser(actor), action: 'artifact.archive', targetType: 'artifact', targetId: row.id, detail: { code: row.code, title: row.title } })
    res.json({ artifact: hydrateArtifact(one(db, 'SELECT * FROM artifacts WHERE id = ?', row.id)) })
  })

  // ============ 应用中心 ============
  r.get('/apps', (req, res) => {
    const scenarios = rows(db, 'SELECT * FROM scenarios').map(hydrateScenario)
    const apps = SCENARIO_APPS.map((a) => {
      const sc = scenarios.find((s) => s.key === a.key)
      const taskCount = one(db, 'SELECT COUNT(*) AS c FROM tasks WHERE scenario_key = ?', a.key)?.c || 0
      return {
        ...a,
        description: sc?.description || '',
        stage: sc?.stage || '',
        owner: sc?.owner || '',
        baseline: sc?.baseline || '',
        targetKpi: sc?.targetKpi || '',
        valueScore: sc?.valueScore || 0,
        feasibilityScore: sc?.feasibilityScore || 0,
        replicabilityScore: sc?.replicabilityScore || 0,
        strategicScore: sc?.strategicScore || 0,
        outputs: sc?.outputs || [],
        guardrails: sc?.guardrails || [],
        workflow: sc?.workflow || [],
        successCriteria: sc?.successCriteria || '',
        taskCount
      }
    })
    res.json({ apps })
  })

  r.get('/apps/:key/workspace', (req, res) => {
    const key = req.params.key
    const scenario = one(db, 'SELECT * FROM scenarios WHERE key = ?', key)
    if (!scenario) return res.status(404).json({ error: '应用不存在' })
    const base = { scenario: hydrateScenario(scenario), app: SCENARIO_APPS.find((a) => a.key === key) || null }
    if (key === 'equipment') {
      const equipment = rows(db, 'SELECT * FROM equipment').map((e) => ({ id: e.id, code: e.code, name: e.name, type: e.type, line: e.line, status: e.status, criticality: e.criticality, tags: parseJson(e.tags_json, []), meta: parseJson(e.meta_json, {}) }))
      const alarms = rows(db, 'SELECT * FROM alarms ORDER BY occurred_at DESC').map((a) => ({ ...a, equipmentCode: one(db, 'SELECT code FROM equipment WHERE id = ?', a.equipment_id)?.code || a.equipment_id }))
      const workOrders = rows(db, 'SELECT * FROM work_orders ORDER BY created_at DESC').map((w) => ({ ...w, equipmentCode: one(db, 'SELECT code, name FROM equipment WHERE id = ?', w.equipment_id)?.code || w.equipment_id }))
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type IN (\'diagnosis_report\',\'work_order_draft\') ORDER BY created_at DESC LIMIT 6').map(hydrateArtifact)
      const recentTasks = rows(db, 'SELECT * FROM tasks WHERE scenario_key = ? ORDER BY created_at DESC LIMIT 5', key).map((t) => taskWithMeta(db, t))
      return res.json({ ...base, equipment, alarms, workOrders, artifacts, recentTasks })
    }
    if (key === 'quality') {
      const defects = rows(db, 'SELECT * FROM quality_defects ORDER BY found_at DESC').map((d) => ({ ...d, params: parseJson(d.params_json, {}) }))
      const complaints = rows(db, 'SELECT * FROM customer_complaints ORDER BY occurred_at DESC')
      const batches = rows(db, 'SELECT * FROM batches ORDER BY start_at DESC').map((b) => ({ ...b, params: parseJson(b.params_json, {}) }))
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type = \'8d_report\' ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      const recentTasks = rows(db, 'SELECT * FROM tasks WHERE scenario_key = ? ORDER BY created_at DESC LIMIT 5', key).map((t) => taskWithMeta(db, t))
      return res.json({ ...base, defects, complaints, batches, artifacts, recentTasks })
    }
    if (key === 'sop') {
      const ops = rows(db, 'SELECT * FROM sop_operations ORDER BY process, step_no').map((o) => ({ ...o, params_json: parseJson(o.params_json, []) }))
      const processes = [...new Set(ops.map((o) => o.process))]
      const docs = rows(db, "SELECT * FROM knowledge_assets WHERE id IN ('KA-002','KA-008') OR type = '规范与手册'").map(hydrateKnowledgeAsset)
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type = \'sop_card\' ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      const recentTasks = rows(db, 'SELECT * FROM tasks WHERE scenario_key = ? ORDER BY created_at DESC LIMIT 5', key).map((t) => taskWithMeta(db, t))
      return res.json({ ...base, operations: ops, processes, docs, artifacts, recentTasks })
    }
    if (key === 'shift') {
      const kpiDaily = rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC')
      const shifts = rows(db, 'SELECT * FROM production_shifts ORDER BY date DESC').map((s) => ({ ...s, key_events_json: parseJson(s.key_events_json, []), handover_json: parseJson(s.handover_json, {}) }))
      const alarms = rows(db, 'SELECT * FROM alarms ORDER BY occurred_at DESC LIMIT 5').map((a) => ({ ...a, equipmentCode: one(db, 'SELECT code FROM equipment WHERE id = ?', a.equipment_id)?.code || a.equipment_id }))
      const defects = rows(db, 'SELECT * FROM quality_defects ORDER BY found_at DESC LIMIT 4')
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type = \'shift_summary\' ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      const recentTasks = rows(db, 'SELECT * FROM tasks WHERE scenario_key = ? ORDER BY created_at DESC LIMIT 5', key).map((t) => taskWithMeta(db, t))
      return res.json({ ...base, kpiDaily, shifts, alarms, defects, artifacts, recentTasks })
    }
    if (key === 'safety') {
      const questions = rows(db, 'SELECT id, category, question, options_json, difficulty, ref_clause FROM safety_questions').map((q) => ({ id: q.id, category: q.category, question: q.question, options: parseJson(q.options_json, []), difficulty: q.difficulty, refClause: q.ref_clause }))
      const hazards = rows(db, 'SELECT * FROM safety_hazards ORDER BY CASE level WHEN \'高\' THEN 1 WHEN \'中\' THEN 2 ELSE 3 END').map((h) => ({ ...h }))
      const analysis = analyzeHazards(hazards)
      const docs = rows(db, "SELECT * FROM knowledge_assets WHERE id IN ('KA-005','KA-006')").map(hydrateKnowledgeAsset)
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type IN (\'training_qa\',\'training_quiz\',\'quiz_result\') ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      return res.json({ ...base, questions, hazards, hazardAnalysis: analysis, docs, artifacts })
    }
    if (key === 'energy') {
      const records = rows(db, 'SELECT * FROM energy_records ORDER BY date DESC, line').map((r) => ({ ...r }))
      const analysis = analyzeEnergy({ records })
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type = \'energy_report\' ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      return res.json({ ...base, records, analysis, artifacts })
    }
    if (key === 'kitting') {
      const items = rows(db, 'SELECT * FROM material_kits ORDER BY order_no').map((m) => ({ ...m, kits_json: parseJson(m.kits_json, []) }))
      const analysis = analyzeKitting({ items })
      const artifacts = rows(db, 'SELECT * FROM artifacts WHERE type = \'kitting_report\' ORDER BY created_at DESC LIMIT 5').map(hydrateArtifact)
      return res.json({ ...base, items, analysis, artifacts })
    }
    if (key === 'design') {
      const docs = rows(db, "SELECT * FROM knowledge_assets WHERE type = '图纸与工艺文件' OR id = 'KA-001'").map(hydrateKnowledgeAsset)
      const recentTasks = rows(db, 'SELECT * FROM tasks WHERE scenario_key = ? ORDER BY created_at DESC LIMIT 5', key).map((t) => taskWithMeta(db, t))
      return res.json({ ...base, docs, recentTasks })
    }
    res.status(404).json({ error: '未实现的应用' })
  })

  r.post('/apps/:key/analyze', asyncRoute(async (req, res) => {
    const key = req.params.key
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const body = req.body || {}
    const def = SCENARIO_DEFAULTS[key]
    if (!def) return res.status(404).json({ error: '应用不存在' })
    let object = body.object || {}
    let title = body.title || ''
    let firstMessage = body.question || body.firstMessage || ''
    let goal = body.goal || ''

    if (key === 'equipment') {
      const eq = one(db, 'SELECT * FROM equipment WHERE code = ? OR id = ?', body.equipmentCode || 'M-101', body.equipmentCode || 'M-101') || one(db, 'SELECT * FROM equipment WHERE code = ?', 'M-101')
      object = { 工厂: '苏州一号工厂', 产线: eq.line, 设备: `${eq.code} ${eq.name}`, 时间窗: body.window || '近 24 小时' }
      title = body.title || `${eq.code} ${eq.name} 诊断与检修方案`
      goal = goal || `定位 ${eq.code} 异常原因，给出检修建议并生成工单草案；只读设备数据，禁止自动下发。`
      firstMessage = firstMessage || `请诊断 ${eq.code} ${eq.name} 的异常测点并生成检修方案。`
    } else if (key === 'quality') {
      const defect = one(db, 'SELECT * FROM quality_defects WHERE id = ? OR code = ?', body.defectId || body.defectCode || 'qd-1', body.defectId || body.defectCode || 'qd-1') || one(db, 'SELECT * FROM quality_defects LIMIT 1')
      object = { 工厂: '苏州一号工厂', 产线: '烧结线', 产品: defect.product, 批次: defect.batch_no, 缺陷编号: defect.code }
      title = body.title || `${defect.batch_no} ${defect.defect_type} 质量分析与 8D`
      goal = goal || `分析批次 ${defect.batch_no} ${defect.defect_type} 缺陷根因，生成 8D 报告草案与纠正措施清单。`
      firstMessage = firstMessage || `分析批次 ${defect.batch_no} 的${defect.defect_type}问题并生成 8D 草案。`
    } else if (key === 'sop') {
      const processName = body.process || '烧结'
      object = { 工厂: '苏州一号工厂', 产线: processName === '烧结' ? '烧结线' : '一号喷煤线', 工序: processName, 问题: body.question || '请核对当前工步参数是否在 SOP 标准窗口内', 实际参数: body.actualParams || [] }
      title = body.title || `${processName}工序 SOP 问答与参数核对`
      goal = goal || `依据现行《${processName}工序工艺操作规程》回答工步问题并核对参数窗口。`
      firstMessage = body.question || '请核对当前工步参数是否在 SOP 标准窗口内。'
    } else if (key === 'shift') {
      const date = body.date || one(db, 'SELECT MAX(date) AS d FROM kpi_daily')?.d
      object = { 工厂: '苏州一号工厂', 日期: date, 班次: '夜班 → 白班' }
      title = body.title || `${date} 班前会与交接班摘要`
      goal = goal || '汇总生产指标、班次、报警与缺陷数据，生成班前会摘要与交接班重点。'
      firstMessage = firstMessage || `生成 ${date} 班前会摘要和交接班重点。`
    } else if (key === 'safety') {
      object = { 工厂: '苏州一号工厂', 区域: body.area || '高炉区域', 主题: body.question || '高炉煤气区域作业安全要求' }
      title = body.title || '安全规程问答'
      goal = goal || '回答安全规程问题并附现行规程条款引用。'
      firstMessage = firstMessage || body.question || '请说明相关安全作业要求。'
    } else if (key === 'energy') {
      object = { 工厂: '苏州一号工厂', 时间窗: '近 10 天', 范围: '分线/分区域' }
      title = body.title || '近 10 天能耗异常分析与节能建议'
      goal = goal || '对比能耗基线，识别异常用电并给出解释与节能措施建议。'
      firstMessage = firstMessage || '分析近 10 天能耗异常并给出节能建议。'
    } else if (key === 'kitting') {
      object = { 工厂: '苏州一号工厂', 时间窗: '本周', 范围: '全部在制订单' }
      title = body.title || '本周订单齐套检查与交付风险'
      goal = goal || '检查订单齐套情况，输出缺口、交付风险与跟单建议。'
      firstMessage = firstMessage || '检查本周订单齐套情况并给出风险清单。'
    } else if (key === 'design') {
      object = { 工厂: '苏州一号工厂', 问题: body.query || 'M-101 装配图与关键部件说明' }
      title = body.title || '图纸标准检索与变更影响分析'
      goal = goal || '检索图纸与标准条款，生成设计变更影响分析草稿（P2 观察储备）。'
      firstMessage = firstMessage || body.query || '检索 M-101 相关图纸与标准。'
    }

    const task = createTaskRecord(db, { scenarioKey: key, title, goal, object, firstMessage, question: firstMessage, priority: body.priority, modelCode: body.modelCode }, actor)
    const result = await runTask(db, task.id, { actor })
    res.status(201).json(result)
  }))

  // 安全：问答 / 组卷 / 评分
  r.post('/safety/ask', asyncRoute(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const question = String(req.body?.question || '').trim()
    if (!question) return res.status(400).json({ error: '请输入问题' })
    const task = createTaskRecord(db, {
      scenarioKey: 'safety',
      title: `安全规程问答：${question.slice(0, 30)}`,
      goal: '回答安全规程问题并附现行规程条款引用。',
      object: { 工厂: '苏州一号工厂', 区域: '高炉区域', 问题: question },
      question,
      firstMessage: question
    }, actor)
    const result = await runTask(db, task.id, { actor })
    res.status(201).json(result)
  }))

  r.post('/safety/quiz', asyncRoute(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const count = Math.max(1, Math.min(8, Number(req.body?.count || 5)))
    const task = createTaskRecord(db, {
      scenarioKey: 'safety',
      title: `高炉区域安全考核（${count} 题）`,
      goal: '组卷并生成安全考核试卷（答案不下发，评分由后端完成）。',
      object: { 工厂: '苏州一号工厂', 题数: count, 类型: '考核' },
      firstMessage: `生成 ${count} 道安全考核题。`
    }, actor)
    const result = await runTask(db, task.id, { actor })
    res.status(201).json(result)
  }))

  r.post('/safety/grade', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const { answers = {}, artifactId = null, questionIds = null } = req.body || {}
    let ids = questionIds
    if (!ids && artifactId) {
      const art = one(db, 'SELECT * FROM artifacts WHERE id = ?', artifactId)
      const content = parseJson(art?.content_json, {})
      ids = (content.questions || []).map((q) => q.id)
    }
    if (!ids || !ids.length) return res.status(400).json({ error: '缺少试卷题目（questionIds 或 artifactId）' })
    const all = rows(db, 'SELECT * FROM safety_questions').map((q) => ({ ...q, options: parseJson(q.options_json, []) }))
    const questions = all.filter((q) => ids.includes(q.id))
    const result = gradeQuiz(questions, answers)
    const ts = nowIso()
    const artId = uid('art')
    const seq = (one(db, 'SELECT COUNT(*) AS c FROM artifacts')?.c || 0) + 1
    insertRow(db, 'artifacts', {
      id: artId, code: `ART-${ts.slice(0, 10).replace(/-/g, '')}-${String(seq).padStart(3, '0')}`, task_id: null, type: 'quiz_result',
      title: `安全考核结果（${actor.name}，${result.score} 分）`, format: 'form',
      content_json: toJson({ examinee: actor.name, ...result, gradedAt: ts }), status: result.passed ? '已通过' : '未通过',
      version: 1, signed_by: null, signed_at: null, archived: 0, created_at: ts, updated_at: ts
    })
    appendAudit(db, { actor: actorFromUser(actor), action: 'safety.quiz.grade', targetType: 'artifact', targetId: artId, detail: { score: result.score, passed: result.passed, total: result.total } })
    res.json({ ...result, artifactId: artId })
  })

  // ============ 场景工厂 ============
  r.get('/scenarios', (req, res) => {
    const scenarios = rows(db, 'SELECT * FROM scenarios ORDER BY CASE priority WHEN \'P0\' THEN 1 WHEN \'P1\' THEN 2 ELSE 3 END, value_score DESC').map(hydrateScenario)
    const packages = rows(db, 'SELECT * FROM scenario_packages').map((p) => ({ id: p.id, scenarioKey: p.scenario_key, name: p.name, version: p.version, assets: parseJson(p.assets_json, []), reusePct: p.reuse_pct, replicationWeeks: p.replication_weeks, status: p.status }))
    const gates = rows(db, 'SELECT * FROM gates').map((g) => ({ id: g.id, milestone: g.milestone, month: g.month, title: g.title, status: g.status, questions: g.questions, checklist: parseJson(g.checklist_json, []) }))
    res.json({ scenarios, packages, gates })
  })

  r.get('/scenarios/:key', (req, res) => {
    const row = one(db, 'SELECT * FROM scenarios WHERE key = ? OR id = ?', req.params.key, req.params.key)
    if (!row) return res.status(404).json({ error: '场景不存在' })
    const pkg = one(db, 'SELECT * FROM scenario_packages WHERE scenario_key = ?', row.key)
    const skillRows = rows(db, 'SELECT * FROM skills').map((s) => ({ id: s.id, name: s.name, key: s.key, stats: parseJson(s.stats_json, {}) }))
    const evalRows = rows(db, 'SELECT * FROM evaluations').map(hydrateEvaluation)
    res.json({
      scenario: hydrateScenario(row),
      package: pkg ? { id: pkg.id, name: pkg.name, version: pkg.version, assets: parseJson(pkg.assets_json, []), reusePct: pkg.reuse_pct, replicationWeeks: pkg.replication_weeks, status: pkg.status } : null,
      skills: skillRows, evaluations: evalRows
    })
  })

  r.post('/gates/:id/toggle', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    if (!['manager', 'itot', 'admin'].includes(actor.role)) return res.status(403).json({ error: '仅厂长/ITOT/超级管理员 可调整阶段门检查项' })
    const row = one(db, 'SELECT * FROM gates WHERE id = ? OR milestone = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '阶段门不存在' })
    const index = Number(req.body?.index)
    const checklist = parseJson(row.checklist_json, [])
    if (!checklist[index]) return res.status(400).json({ error: '检查项不存在' })
    checklist[index].passed = !checklist[index].passed
    updateRow(db, 'gates', row.id, { checklist_json: toJson(checklist) })
    appendAudit(db, { actor: actorFromUser(actor), action: 'gate.checklist.toggle', targetType: 'gate', targetId: row.id, detail: { dimension: checklist[index].dimension, passed: checklist[index].passed } })
    res.json({ gate: { id: row.id, milestone: row.milestone, month: row.month, title: row.title, status: row.status, questions: row.questions, checklist } })
  })

  // ============ 运营看板 ============
  r.get('/operations/overview', (req, res) => {
    const tasks = rows(db, 'SELECT * FROM tasks ORDER BY created_at DESC').map(hydrateTask)
    const totalTasks = tasks.length
    const statusCounts = {}
    tasks.forEach((t) => (statusCounts[t.status] = (statusCounts[t.status] || 0) + 1))
    const completedTasks = statusCounts.completed || 0
    const closureRate = totalTasks ? completedTasks / totalTasks : 0

    const artifacts = rows(db, 'SELECT * FROM artifacts').map(hydrateArtifact)
    const accepted = artifacts.filter((a) => a.signedBy || a.archived || ['已签署', '已归档', '已下发', '已通过'].includes(a.status)).length
    const acceptanceRate = artifacts.length ? accepted / artifacts.length : 0
    const pendingSign = artifacts.filter((a) => a.status === '待签署' || a.status === '待审批' || a.status === '待确认').length

    const runs = rows(db, 'SELECT * FROM task_runs')
    const runMetrics = runs.map((r) => parseJson(r.metrics_json, {}))
    const totalTokens = runMetrics.reduce((s, m) => s + (m.totalTokens || 0), 0)
    const totalCost = runMetrics.reduce((s, m) => s + (m.totalCost || 0), 0)
    const avgDuration = runMetrics.length ? runMetrics.reduce((s, m) => s + (m.durationMs || 0), 0) / runMetrics.length : 0
    const successRate = runs.length ? runs.filter((r) => ['succeeded', 'awaiting_approval'].includes(r.status)).length / runs.length : 1
    const humanInterventionRate = totalTasks ? (statusCounts.awaiting_approval || 0) / totalTasks : 0

    const assistantMsgs = rows(db, "SELECT * FROM task_messages WHERE role = 'assistant'")
    const citedMsgs = assistantMsgs.filter((m) => (parseJson(m.citations_json, []) || []).length > 0).length
    const citationRate = assistantMsgs.length ? citedMsgs / assistantMsgs.length : 0

    const kpiRows = rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC')
    const summary = summarizeProduction(kpiRows)
    const current = kpiRows[kpiRows.length - 1] || null
    const baseline = { oee: 0.76, defectRate: 0.028, downtimeMin: 55, fpy: 0.95 }
    const value = {
      baseline,
      current: current ? { oee: current.oee, defectRate: current.defect_rate, downtimeMin: current.downtime_min, fpy: current.fpy } : null,
      oeeImprovePct: current ? round((current.oee - baseline.oee) * 100, 1) : 0,
      defectReducePct: current ? round(((baseline.defectRate - current.defect_rate) / baseline.defectRate) * 100, 1) : 0,
      downtimeReduceMin: current ? round(baseline.downtimeMin - current.downtime_min, 1) : 0,
      estimatedMonthlyValueYuan: current ? Math.round((current.oee - baseline.oee) * 100 * 12000 + (baseline.defectRate - current.defect_rate) * 100 * 8600) : 0,
      note: '经营价值按试点假设口径折算（非财务承诺），需以财务基线复核'
    }

    const models = rows(db, 'SELECT * FROM models ORDER BY used_tokens DESC').map((m) => ({
      code: m.code, name: m.name, provider: m.provider, modelType: m.model_type, usedTokens: m.used_tokens, quotaTokens: m.quota_tokens,
      inputPrice: m.input_price, outputPrice: m.output_price, dataLevel: m.data_level, latencyMs: m.latency_ms,
      usagePct: m.quota_tokens ? round(m.used_tokens / m.quota_tokens, 3) : null
    }))
    const skills = rows(db, 'SELECT * FROM skills').map((s) => ({ id: s.id, key: s.key, name: s.name, category: s.category, stats: parseJson(s.stats_json, {}), lifecycle: s.lifecycle }))
    const quotas = rows(db, 'SELECT * FROM quotas')
    const gates = rows(db, 'SELECT * FROM gates').map((g) => ({ id: g.id, milestone: g.milestone, title: g.title, status: g.status, checklist: parseJson(g.checklist_json, []) }))
    const packages = rows(db, 'SELECT * FROM scenario_packages').map((p) => ({ name: p.name, version: p.version, reusePct: p.reuse_pct, replicationWeeks: p.replication_weeks, status: p.status }))
    res.json({
      northStar: { name: '每周形成回执的闭环任务数', weeklyClosedLoop: completedTasks, target: 30, unit: '个/周', closureRate: round(closureRate, 3) },
      taskStats: { total: totalTasks, byStatus: statusCounts, completed: completedTasks, pending: statusCounts.pending || 0, awaitingApproval: statusCounts.awaiting_approval || 0 },
      artifactStats: { total: artifacts.length, accepted, acceptanceRate: round(acceptanceRate, 3), pendingSign },
      runStats: { runs: runs.length, successRate: round(successRate, 3), avgDurationMs: Math.round(avgDuration), totalTokens, totalCost: round(totalCost, 3) },
      processStats: { humanInterventionRate: round(humanInterventionRate, 3), citationRate: round(citationRate, 3), knowledgeCitationRate: round(citationRate, 3) },
      kpi: { summary, trend: kpiRows, current },
      value,
      models, skills, quotas, gates, packages,
      scenarioDistribution: tasks.reduce((acc, t) => { acc[t.scenarioKey] = (acc[t.scenarioKey] || 0) + 1; return acc }, {})
    })
  })

  // 兼容：登录/切换会话（只读）
  r.post('/session/switch', (req, res) => {
    const user = one(db, 'SELECT * FROM users WHERE id = ?', req.body?.userId)
    if (!user) return res.status(404).json({ error: '用户不存在' })
    if (user.status === '停用') return res.status(403).json({ error: '账号已停用，请联系超级管理员' })
    appendAudit(db, { actor: actorFromUser(user), action: 'session.switch', targetType: 'user', targetId: user.id, detail: { role: user.role } })
    res.json({ user: userView(user) })
  })

  return r
}
