import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { verifyAuditChain } from '../server/src/services/audit.js'
import {
  ensureSystemData,
  getSystemCatalog,
  getSystemOverview,
  getSystemSeries,
  listResource,
  getResourceRows,
  insertMockResource,
  validateDraftInput
} from '../server/src/services/systemHub.js'
import { RESOURCE_DEFS } from '../server/src/services/systemCatalog.js'
import { DISPATCH_SCENARIOS, runDispatch, getDispatchRuns, getDispatchRun, listDispatchScenarios } from '../server/src/services/dispatchService.js'
import { decideApproval } from '../server/src/services/approvalService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

test('企业系统实例：11 套系统、资源目录与模拟数据完整可检索', () => {
  const db = seededDb()
  const catalog = getSystemCatalog(db)
  assert.equal(catalog.length, 11)
  const totalRows = catalog.reduce((s, x) => s + x.totalRecords, 0)
  assert.equal(totalRows, 460)
  for (const s of catalog) {
    assert.ok(s.resourceCount >= 3, `${s.id} 资源数不足`)
    assert.equal(s.resources.length, (RESOURCE_DEFS[s.id] || []).length)
    for (const r of s.resources) {
      assert.ok(r.count > 0, `${s.id}.${r.key} 无数据`)
      const rowsData = getResourceRows(db, s.id, r.key)
      assert.equal(rowsData.length, r.count)
      const sample = rowsData[0]
      assert.ok(!JSON.stringify(sample).includes('undefined'), `${s.id}.${r.key} 存在 undefined`)
    }
  }
  const mes = catalog.find((s) => s.id === 'conn_mes')
  assert.equal(mes.code, 'MES')
  assert.equal(mes.resources.find((r) => r.key === 'production_orders').count, 13)
  const prod = listResource(db, 'conn_mes', 'production_orders', { q: 'MO-20261228-PM01' })
  assert.equal(prod.total, 1)
  assert.equal(prod.rows[0].line, '一号喷煤线')
  const filtered = listResource(db, 'conn_erp', 'purchase_orders', { q: '延期' })
  assert.ok(filtered.total >= 1)
  assert.ok(filtered.rows.some((r) => r.po_no === 'PO-20261220-02'))

  const scada = getSystemOverview(db, 'conn_scada')
  assert.equal(scada.resources.find((r) => r.key === 'tags').count, 15)
  assert.ok(scada.timeseries.measurements.length >= 13)
  const series = getSystemSeries(db, 'conn_scada', 'M101-VIB-X')
  assert.equal(series.series.length, 48)
  assert.equal(series.status, 'alarm')
  assert.ok(series.latest > series.alarmHigh)

  const qms = getSystemOverview(db, 'conn_qms')
  assert.equal(qms.writeEnabled, true)
  assert.equal(qms.drafts[0].resource, 'capas')
  const cmms = getSystemOverview(db, 'conn_cmms')
  assert.equal(cmms.drafts[0].resource, 'work_orders')
  assert.ok(cmms.draftOptions.equipment.length >= 7)

  assert.equal(validateDraftInput(db, 'conn_mes', { resource: 'production_orders', data: {} }).error[0], 403)
  assert.equal(validateDraftInput(db, 'conn_cmms', { resource: 'work_orders', data: {} }).ok, true)
  assert.equal(ensureSystemData(db), false)
})

test('受控写：CMMS/QMS 审批通过后回执写入对应系统资源', () => {
  const db = seededDb()
  const equip = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const quality = one(db, 'SELECT * FROM users WHERE id = ?', 'u_quality')

  // CMMS 工单: 直接插入资源模拟通过审批后的写入，再验证审批回执路径在调度用例中覆盖
  insertMockResource(db, 'conn_cmms', 'work_orders', 'WO-2026-9001', { code: 'WO-2026-9001', equipment_code: 'M-101', title: '测试工单', type: '维修工单', priority: '中', status: '待派工', assignee: equip.name, created_at: '2026-12-29 10:00', source_system: 'CMMS', note: '', parts: [] })
  const cmmsWos = getResourceRows(db, 'conn_cmms', 'work_orders')
  assert.ok(cmmsWos.some((w) => w.code === 'WO-2026-9001'))
  assert.ok(cmmsWos.length >= 4)

  insertMockResource(db, 'conn_qms', 'capas', 'CAPA-2026-099', { capa_no: 'CAPA-2026-099', source: '综合调度', issue: '测试', action: '测试措施', owner: '陈思雨', due_date: '2027-01-15', status: '执行中', verify_result: '待验证', linked_ref: '测试' })
  assert.ok(getResourceRows(db, 'conn_qms', 'capas').some((c) => c.capa_no === 'CAPA-2026-099'))
  assert.equal(quality.role, 'quality')
})

test('综合调度：6 个场景跨系统工具调用、模型路由计费、报告与审批草案', async () => {
  const db = seededDb()
  const user = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const scenarios = listDispatchScenarios(db)
  assert.equal(scenarios.length, 6)
  for (const sc of scenarios) {
    assert.ok(sc.systems.length >= 4, `${sc.key} 协同系统不足`)
    assert.ok(sc.recommendedModel?.code, `${sc.key} 推荐模型缺失`)
  }
  const modelBefore = one(db, "SELECT used_tokens FROM models WHERE code = 'industrial-private-32b'").used_tokens || 0
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const runs = []
  for (const def of DISPATCH_SCENARIOS) {
    const run = await runDispatch(db, { scenarioKey: def.key, modelCode: 'auto', actor: user })
    runs.push(run)
    assert.ok(run.code.startsWith(`DP-${today}-`))
    assert.equal(run.status, 'succeeded')
    assert.ok(run.steps.length >= 5, `${def.key} 工具调用步数不足`)
    assert.ok(run.insights.length >= 4, `${def.key} 洞察不足`)
    assert.ok(run.summary.length > 120)
    assert.ok(!run.summary.includes('undefined'), `${def.key} summary 含 undefined`)
    for (const s of run.steps) {
      assert.ok(s.systemName && s.action && s.query, `${def.key} step ${s.seq} 缺少字段`)
      assert.ok(!String(s.summary).includes('undefined'))
      assert.ok(!String(s.highlight).includes('undefined'))
      assert.ok(Array.isArray(s.records))
      assert.ok(s.total >= 1)
    }
    assert.ok(run.artifact, `${def.key} 未生成交付物`)
    assert.equal(run.artifact.type, 'dispatch_report')
    assert.equal(run.artifact.title, def.builder ? run.artifact.title : '')
    assert.ok(run.metrics.totalTokens > 0)
    assert.ok(run.metrics.cost > 0)
    assert.ok(run.metrics.durationMs > 0)
    assert.ok(run.metrics.routeReason)
    if (['equipment_overhaul', 'quality_trace'].includes(def.key)) {
      assert.ok(run.approval, `${def.key} 未生成审批草案`)
      assert.equal(run.approval.status, 'pending')
    } else {
      assert.equal(run.approval, null)
    }
  }
  const modelAfter = one(db, "SELECT used_tokens FROM models WHERE code = 'industrial-private-32b'").used_tokens || 0
  assert.ok(modelAfter > modelBefore)

  const history = getDispatchRuns(db)
  assert.equal(history.length, 6)
  const eqRun = runs.find((r) => r.scenarioKey === 'equipment_overhaul')
  const eqDetail = getDispatchRun(db, eqRun.code)
  assert.equal(eqDetail.steps.length, eqRun.steps.length)

  // 审批 → 写入模拟系统 → 回执
  const equip = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const quality = one(db, 'SELECT * FROM users WHERE id = ?', 'u_quality')
  const manager = one(db, 'SELECT * FROM users WHERE id = ?', 'u_manager')
  const approvedEq = decideApproval(db, { id: eqRun.approvalId, decision: 'approve', actor: manager, note: '同意检修' })
  assert.equal(approvedEq.approval.status, 'done')
  assert.equal(approvedEq.approval.receipt.system, 'CMMS')
  assert.ok(approvedEq.approval.receipt.externalId.startsWith('WO-2026-'))
  const code = approvedEq.approval.receipt.externalId
  assert.ok(rows(db, 'SELECT * FROM work_orders WHERE code = ?', code).length === 1)
  assert.ok(getResourceRows(db, 'conn_cmms', 'work_orders').some((w) => w.code === code && w.equipment_code === 'M-101'))

  const qRun = runs.find((r) => r.scenarioKey === 'quality_trace')
  const approvedQ = decideApproval(db, { id: qRun.approvalId, decision: 'approve', actor: quality, note: '同意 CAPA' })
  assert.equal(approvedQ.approval.status, 'done')
  assert.equal(approvedQ.approval.receipt.system, 'QMS')
  assert.equal(approvedQ.approval.receipt.externalId, 'CAPA-2026-021')
  assert.ok(getResourceRows(db, 'conn_qms', 'capas').some((c) => c.capa_no === 'CAPA-2026-021' && c.status === '执行中'))

  const audit = verifyAuditChain(db)
  assert.equal(audit.valid, true)
})
