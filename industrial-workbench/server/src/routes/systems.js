import { Router } from 'express'
import { rows, one, uid } from '../db.js'
import { getActor, actorFromUser } from './helpers.js'
import {
  listResource,
  getResourceRecord,
  getSystemOverview,
  getSystemCatalog,
  getSystemSeries,
  validateDraftInput,
  findConnector,
  nextCapaNo
} from '../services/systemHub.js'
import { createApproval, HttpError } from '../services/approvalService.js'
import { getSystemApp, executeSystemAction, SystemAppError } from '../services/systemAppService.js'
import { listDispatchScenarios, runDispatch, getDispatchRuns, getDispatchRun } from '../services/dispatchService.js'
import { askSystems, getQaStatus, listQaRuns, getQaRun } from '../services/systemQaService.js'

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export function systemsRouter(db) {
  const r = Router()
  const canonical = (param) => {
    const c = findConnector(db, param)
    return c ? c.id : String(param).toLowerCase()
  }

  r.get('/systems/overview', (req, res) => {
    res.json({ systems: getSystemCatalog(db) })
  })

  // ===== 跨系统 AI 问答（外部大模型 + 只读系统工具调用） =====
  r.get('/systems/qa/status', (req, res) => {
    res.json(getQaStatus(db))
  })

  r.get('/systems/qa/runs', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    res.json({ runs: listQaRuns(db, req.query.limit || 10) })
  })

  r.get('/systems/qa/runs/:id', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const run = getQaRun(db, req.params.id)
    if (!run) return res.status(404).json({ error: '问答记录不存在' })
    res.json(run)
  })

  r.post('/systems/qa', wrap(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const { question, modelCode = 'auto' } = req.body || {}
    const run = await askSystems(db, { question, modelCode, actor })
    res.status(201).json(run)
  }))

  r.get('/systems/:id/overview', (req, res) => {
    const overview = getSystemOverview(db, req.params.id)
    if (!overview) return res.status(404).json({ error: '系统不存在' })
    res.json(overview)
  })

  // ===== 模拟企业系统业务工作台（沙箱业务功能：看板/新建/状态流转/查询等） =====
  r.get('/systems/:id/app', (req, res) => {
    const actor = getActor(req, db)
    const data = getSystemApp(db, req.params.id, actor)
    if (!data) return res.status(404).json({ error: '系统不存在' })
    res.json(data)
  })

  r.post('/systems/:id/app/action', wrap(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    const { action, payload = {} } = req.body || {}
    if (!action || typeof action !== 'string') return res.status(400).json({ error: '缺少业务操作 action' })
    try {
      const result = executeSystemAction(db, { systemId: req.params.id, action, payload, actor })
      res.json({ ok: true, ...result })
    } catch (e) {
      if (e instanceof SystemAppError) return res.status(e.status).json({ error: e.message })
      throw e
    }
  }))

  r.get('/systems/:id/resources/:resource', (req, res) => {
    const data = listResource(db, canonical(req.params.id), req.params.resource, { q: req.query.q })
    if (!data) return res.status(404).json({ error: '资源不存在' })
    res.json({ systemId: canonical(req.params.id), ...data })
  })

  r.get('/systems/:id/resources/:resource/:key', (req, res) => {
    const rec = getResourceRecord(db, canonical(req.params.id), req.params.resource, req.params.key)
    if (!rec) return res.status(404).json({ error: '记录不存在' })
    res.json({ systemId: canonical(req.params.id), resource: req.params.resource, record: rec })
  })

  r.get('/systems/:id/series', (req, res) => {
    const data = getSystemSeries(db, req.params.id, req.query.measurement)
    if (!data) return res.status(404).json({ error: '系统不存在' })
    res.json(data)
  })

  r.post('/systems/:id/drafts', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const { resource, data = {} } = req.body || {}
    const check = validateDraftInput(db, req.params.id, { resource, data })
    if (check.error) return res.status(check.error[0]).json({ error: check.error[1] })
    const c = check.connector
    let input = null

    if (c.id === 'conn_cmms' && resource === 'work_orders') {
      const title = String(data.title || '').trim()
      if (!title) return res.status(400).json({ error: '工单标题不能为空' })
      const eqCode = String(data.equipment_code || 'M-101').trim()
      const eqRow = one(db, 'SELECT id, code FROM equipment WHERE code = ?', eqCode)
      if (!eqRow) return res.status(400).json({ error: `设备编码不存在：${eqCode}` })
      const parts = Array.isArray(data.parts) ? data.parts : String(data.parts || '').split(/[,，\n]/).map((s) => s.trim()).filter(Boolean)
      const estimatedHours = Math.max(0.5, Math.min(240, Number(data.estimatedHours) || 4))
      input = {
        taskId: null,
        title: `${title}（工单草案下发 CMMS）`,
        actionType: 'write_work_order',
        riskLevel: data.riskLevel || '中',
        approverRole: 'equipment',
        requestedBy: actor.id,
        idempotencyKey: `draft-cmms-${actor.id}-${uid('k')}`,
        actor: actorFromUser(actor),
        preview: {
          system: 'CMMS / EAM', action: '创建维修工单', method: 'POST /api/work-orders',
          fields: { equipment: eqRow.code, title, type: data.type || '维修工单', priority: data.priority || '中', estimatedHours, parts, assigneeRole: '设备工程师' }
        },
        impact: {
          equipment: eqRow.code, plannedDowntimeHours: estimatedHours,
          productionImpact: data.productionImpact || '按计划安排停机，生产线短时降负荷',
          safetyImpact: data.safetyNotes || '检修须执行停机挂牌上锁（LOTO）并确认能量隔离',
          reversible: '可作废', risks: ['停机窗口需与生产计划确认', '备件领用需核对库存并登记 ERP/WMS']
        }
      }
    } else if (c.id === 'conn_qms' && resource === 'capas') {
      const issue = String(data.issue || '').trim()
      const action = String(data.action || '').trim()
      if (!issue) return res.status(400).json({ error: '请填写问题描述（issue）' })
      if (!action) return res.status(400).json({ error: '请填写纠正措施（action）' })
      const capaNo = nextCapaNo(db)
      const source = data.source || '综合调度'
      input = {
        taskId: null,
        title: `新增 CAPA 纠正措施：${issue.slice(0, 26)}`,
        actionType: 'write_qms_action',
        riskLevel: data.riskLevel || '中',
        approverRole: 'quality',
        requestedBy: actor.id,
        idempotencyKey: `draft-qms-${actor.id}-${uid('k')}`,
        actor: actorFromUser(actor),
        preview: {
          system: 'QMS', action: '创建纠正措施 CAPA',
          fields: {
            resource: 'capas', capa_no: capaNo, source, issue, action,
            owner: data.owner || '陈思雨', due_date: data.due_date || '2027-01-15',
            status: '执行中', verify_result: '待验证', linked_ref: data.linked_ref || '综合调度'
          }
        },
        impact: {
          system: 'QMS', note: '新增 CAPA 纠正措施单（不改变既有记录）；质量放行、隔离解除与召回决定仍须质量经理签署',
          reversible: '可关闭/修订'
        }
      }
    } else {
      return res.status(400).json({ error: '不支持的受控写资源' })
    }
    const created = createApproval(db, input)
    res.status(201).json({ approval: created.approval, deduped: created.deduped })
  })

  r.get('/dispatch/scenarios', (req, res) => {
    res.json({ scenarios: listDispatchScenarios(db) })
  })

  r.post('/dispatch/run', wrap(async (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const { scenarioKey = 'equipment_overhaul', modelCode = 'auto', question = null } = req.body || {}
    const run = await runDispatch(db, { scenarioKey, modelCode, question, actor })
    res.status(201).json(run)
  }))

  r.get('/dispatch/runs', (req, res) => {
    res.json({ runs: getDispatchRuns(db, req.query.limit || 20) })
  })

  r.get('/dispatch/runs/:id', (req, res) => {
    const run = getDispatchRun(db, req.params.id)
    if (!run) return res.status(404).json({ error: '调度记录不存在' })
    res.json(run)
  })

  return r
}
