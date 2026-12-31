import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, rows, parseJson } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { calcOee, calcFpy, calcDefectRate, calcMtbf, calcTaskCost, summarizeProduction } from '../server/src/domain/kpi.js'
import { genSeries, evaluateSensorSeries, stats, linearTrend } from '../server/src/domain/timeseries.js'
import { spcLimits, detectSpcAnomalies } from '../server/src/domain/spc.js'
import { searchTerms, tokenize } from '../server/src/domain/retrieval.js'
import { diagnoseEquipment } from '../server/src/domain/diagnostic.js'
import { analyzeQuality } from '../server/src/domain/eightd.js'
import { analyzeSop } from '../server/src/domain/sop.js'
import { buildShiftReport } from '../server/src/domain/production.js'
import { answerSafetyQuestion, buildQuiz, gradeQuiz, analyzeHazards } from '../server/src/domain/safety.js'
import { analyzeEnergy } from '../server/src/domain/energy.js'
import { analyzeKitting } from '../server/src/domain/kitting.js'
import { appendAudit, verifyAuditChain } from '../server/src/services/audit.js'
import { runTask, getTaskDetail } from '../server/src/services/taskEngine.js'
import { createTaskRecord } from '../server/src/routes/helpers.js'
import { decideApproval } from '../server/src/services/approvalService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  return db
}

test('OEE 按 ISO 22400 计算：可用率 × 性能率 × 质量率', () => {
  const res = calcOee({ plannedMinutes: 480, runMinutes: 432, idealCycleSec: 18, totalCount: 1200, goodCount: 1152 })
  assert.equal(res.availability, 0.9)
  assert.equal(res.performance, 0.8333)
  assert.equal(res.quality, 0.96)
  assert.equal(res.oee, Math.round(0.9 * (18 * 1200 / (432 * 60)) * 0.96 * 10000) / 10000)
  assert.match(res.formula, /ISO 22400/)
})

test('FPY / 不良率 / MTBF / 单任务成本', () => {
  assert.equal(calcFpy(1000, 970), 0.97)
  assert.equal(calcDefectRate(30, 1000), 0.03)
  assert.equal(calcMtbf(1000, 4), 250)
  const cost = calcTaskCost({ tokensIn: 1000, tokensOut: 500, inputPricePerK: 0.002, outputPricePerK: 0.006, toolCost: 0.02, humanReviewCost: 0.03, amortization: 0.01 })
  assert.equal(cost.modelCost, 0.005)
  assert.equal(cost.total, 0.065)
})

test('时序生成确定性、趋势与阈值评测', () => {
  const a = genSeries({ seed: 'x', points: 10, base: 1, trendPerStep: 0.1, noise: 0, amplitude: 0, endTs: 1700000000000 })
  const b = genSeries({ seed: 'x', points: 10, base: 1, trendPerStep: 0.1, noise: 0, amplitude: 0, endTs: 1700000000000 })
  assert.deepEqual(a, b)
  assert.equal(linearTrend(a.map((p) => p.value)).slope, 0.1)
  assert.equal(evaluateSensorSeries(a, { id: 's', name: 'v', tag: 'v', unit: 'mm/s', warn_high: 1.5, alarm_high: 1.8 }).status, 'alarm')
  assert.equal(stats([1, 2, 3, 4]).mean, 2.5)
})

test('SPC 判异：超控制限与连续趋势', () => {
  const limits = spcLimits([10, 10.1, 9.9, 10.2, 9.8, 10.05, 9.95])
  assert.ok(limits.ucl > limits.mean && limits.lcl < limits.mean)
  const values = [10, 10.1, 9.9, 10.2, 9.8, 10, 10.05, 9.95, 10.1, 10, 9.95, 10.05, 10.1, 9.9, 10, 10.05, 9.95, 10.1, 10, 40]
  const { anomalies } = detectSpcAnomalies(values)
  assert.ok(anomalies.some((x) => x.rule === 'R1' && x.index === 19))
  const rising = [10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5]
  assert.ok(detectSpcAnomalies(rising).anomalies.some((x) => x.rule === 'R4'))
})

test('知识检索：关键词命中手册条款，过期知识不参与默认检索', () => {
  const db = seededDb()
  const terms = rows(db, `SELECT t.*, a.title AS assetTitle, a.version AS version, a.type AS type, a.effective_date AS effectiveDate FROM knowledge_terms t JOIN knowledge_assets a ON a.id = t.asset_id WHERE a.status NOT LIKE '%过期%'`).map((t) => ({
    ...t, keywords_json: parseJson(t.keywords_json, []), title: t.section
  }))
  const hits = searchTerms(terms, 'M-101 振动 7.1 报警阈值', { limit: 5 })
  assert.ok(hits.length > 0)
  assert.ok(hits.slice(0, 3).some((h) => h.clause === '5.2'))
  assert.ok(!hits.some((h) => h.assetId === 'KA-011'))
  assert.ok(tokenize('M-101 振动').size > 3)
})

test('设备诊断引擎：M-101 振动异常 → 轴承磨损/润滑不良 + 工单草案', () => {
  const db = seededDb()
  const equipment = rows(db, 'SELECT * FROM equipment').find((e) => e.code === 'M-101')
  const sensors = rows(db, 'SELECT * FROM sensors WHERE equipment_id = ?', equipment.id).map((s) => ({ ...s, meta: parseJson(s.meta_json, {}) }))
  assert.ok(sensors.length >= 5)
  const seriesBySensor = {}
  sensors.forEach((s) => {
    seriesBySensor[s.id] = genSeries({ seed: s.tag + s.id, points: 48, base: s.meta.base, amplitude: s.meta.amplitude, trendPerStep: s.meta.trendPerStep, noise: s.meta.noise, anomalyFrom: s.meta.anomalyFrom, anomalyDelta: s.meta.anomalyDelta })
  })
  const alarms = rows(db, 'SELECT * FROM alarms WHERE equipment_id = ?', equipment.id)
  const res = diagnoseEquipment({ equipment, sensors, seriesBySensor, alarms, clauses: [], cases: [] })
  assert.ok(res.abnormalCount >= 3)
  assert.equal(res.hypotheses[0].cause, '轴承磨损 / 润滑不良')
  assert.ok(res.hypotheses[0].confidence >= 0.8)
  assert.ok(res.evidence.some((e) => e.kind === 'timeseries'))
  assert.ok(res.recommendations.length >= 2)
  assert.equal(res.workOrderDraft.targetSystem, 'CMMS')
  assert.ok(res.manualReview.length >= 2)
})

test('质量 8D 引擎：B20261218 烧结裂纹参数偏差与 D1-D8', () => {
  const db = seededDb()
  const defects = rows(db, 'SELECT * FROM quality_defects').map((d) => ({ ...d, params: parseJson(d.params_json, {}) }))
  const defect = defects.find((d) => d.batch_no === 'B20261218')
  const complaints = rows(db, 'SELECT * FROM customer_complaints')
  const complaint = complaints.find((c) => c.batch_no === 'B20261218')
  const batches = rows(db, 'SELECT * FROM batches')
  const similar = defects.filter((d) => d.defect_type === defect.defect_type && d.id !== defect.id)
  const res = analyzeQuality({ defect, complaint, batches, similarDefects: similar, clauses: [], spc: { anomalies: [] } })
  const abnormal = res.abnormalParams.map((p) => p.param)
  assert.ok(abnormal.includes('烧结温度'))
  assert.ok(abnormal.includes('冷却速率'))
  assert.equal(res.deviations.find((d) => d.param === '冷却速率').outOfRange, true)
  for (const k of ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']) assert.ok(res.eightD[k].title)
  assert.ok(res.correctiveActions.length >= 3)
  assert.ok(res.manualReview.some((m) => /签署|签字/.test(m)))
})

test('SOP 引擎：冷却速率 38℃/min 超出 20~30 窗口并生成变更评估草稿', () => {
  const db = seededDb()
  const operations = rows(db, 'SELECT * FROM sop_operations').map((o) => ({ ...o, params_json: parseJson(o.params_json, []) }))
  const res = analyzeSop({ question: '冷却速率是否超窗口', operations, process: '烧结', actualParams: [{ name: '冷却速率', value: 38, unit: '℃/min' }] })
  assert.equal(res.outOfRange.length, 1)
  assert.equal(res.outOfRange[0].name, '冷却速率')
  assert.match(res.answer, /超出标准范围|超窗口|超出上限|超出标准窗口/)
  assert.ok(res.changeAssessmentDraft.approvalPath.includes('工艺主管'))
})

test('班前会引擎：KPI 数字来自程序计算且异常可识别', () => {
  const db = seededDb()
  const kpiRows = rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC')
  const shifts = rows(db, 'SELECT * FROM production_shifts')
  const res = buildShiftReport({ shifts, kpiRows, alarms: [], defects: [], date: '2026-12-28' })
  assert.equal(res.date, '2026-12-28')
  assert.ok(res.kpiRows.length > 0)
  assert.ok(res.kpiSummary.avgOee > 0.5 && res.kpiSummary.avgOee < 1)
  assert.ok(res.anomalies.length >= 1)
  assert.ok(res.handover.todo.length >= 1)
  assert.ok(res.summary.includes('班前会摘要'))
})

test('安全引擎：问答带引用、组卷不下发答案、评分 80 分及格', () => {
  const clauses = [{ index: 1, assetTitle: '高炉区域安全作业规程', clause: '5.3', section: '高炉煤气防护', snippet: '两人以上同行并佩戴便携式 CO 检测仪', content: '两人以上同行并佩戴便携式 CO 检测仪' }]
  const qa = answerSafetyQuestion('煤气区域作业要求', clauses)
  assert.ok(qa.answer.includes('5.3'))
  const db = seededDb()
  const qs = rows(db, 'SELECT * FROM safety_questions').map((q) => ({ ...q, options: parseJson(q.options_json, []) }))
  const quiz = buildQuiz(qs, 5)
  assert.equal(quiz.length, 5)
  assert.ok(quiz.every((q) => q.answer === undefined && !('answer' in q)))
  const allCorrect = Object.fromEntries(qs.slice(0, 5).map((q) => [q.id, q.answer]))
  const grade = gradeQuiz(qs.slice(0, 5), allCorrect)
  assert.equal(grade.score, 100)
  assert.equal(grade.passed, true)
  const grade2 = gradeQuiz(qs.slice(0, 5), { [qs[0].id]: 'A' })
  assert.equal(grade2.passed, false)
  const hazards = analyzeHazards(rows(db, 'SELECT * FROM safety_hazards'))
  assert.equal(hazards.totalOpen, 5)
  assert.ok(hazards.byLevel.高 >= 1)
})

test('能耗与齐套引擎：异常识别与缺口计算', () => {
  const db = seededDb()
  const energy = analyzeEnergy({ records: rows(db, 'SELECT * FROM energy_records') })
  assert.ok(energy.abnormalCount >= 1)
  assert.ok(energy.explanations.some((e) => e.area === '空压站'))
  assert.ok(energy.totalKwh > 0)
  const items = rows(db, 'SELECT * FROM material_kits').map((m) => ({ ...m, kits_json: parseJson(m.kits_json, []) }))
  const kit = analyzeKitting({ items })
  assert.equal(kit.metrics.total, 5)
  assert.equal(kit.metrics.shortage, 5)
  assert.equal(kit.metrics.highRisk, 2)
  assert.ok(kit.followUps.length >= 3)
  assert.ok(kit.risky.some((r) => r.risk === '高'))
})

test('审计链：哈希链有效，篡改可被发现', () => {
  const db = seededDb()
  const before = verifyAuditChain(db)
  assert.equal(before.valid, true)
  appendAudit(db, { actor: { id: 'u_itot', name: '周启航', role: 'itot' }, action: 'test.event', targetType: 'test', targetId: 't', detail: { ok: true } })
  const after = verifyAuditChain(db)
  assert.equal(after.valid, true)
  assert.equal(after.total, before.total + 1)
  db.prepare('UPDATE audit_logs SET detail_json = ? WHERE seq = 1').run('{"tampered":true}')
  assert.equal(verifyAuditChain(db).valid, false)
  // 其余持久化数据为内存库，不污染磁盘数据库
})

test('任务执行闭环：任务单创建 → 执行 → 待审批 → 审批通过 → CMMS 回执', async () => {
  const db = seededDb()
  const actor = rows(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')[0]
  const task = createTaskRecord(db, { scenarioKey: 'equipment', title: 'M-101 振动诊断测试', object: { 设备: 'M-101' } }, actor)
  assert.equal(task.status, 'pending')
  assert.ok(task.code.startsWith('T-'))
  const result = await runTask(db, task.id, { actor })
  assert.equal(result.task.status, 'awaiting_approval')
  assert.ok(result.artifacts.length >= 2)
  assert.ok(result.approval && result.approval.status === 'pending')
  assert.ok(result.run.events.length >= 6)
  assert.ok(result.run.events.some((e) => e.type === 'validation'))
  assert.ok(result.message.steps.length >= 4)
  assert.ok(result.cost.total > 0)

  // 审批权限、职责分离与回执
  const qualityUser = rows(db, 'SELECT * FROM users WHERE id = ?', 'u_quality')[0]
  const manager = rows(db, 'SELECT * FROM users WHERE id = ?', 'u_manager')[0]
  assert.throws(() => decideApproval(db, { id: result.approval.id, decision: 'approve', actor: qualityUser }), /审批权限|无权/)
  // 申请人不能自审批
  assert.throws(() => decideApproval(db, { id: result.approval.id, decision: 'approve', actor }), /申请人不能审批/)
  const decided = decideApproval(db, { id: result.approval.id, decision: 'approve', actor: manager, note: '同意' })
  assert.equal(decided.approval.status, 'done')
  assert.ok(decided.approval.receipt.receiptNo.startsWith('CMMS-ACK-'))
  assert.ok(decided.workOrderId)
  const detail = getTaskDetail(db, task.id)
  assert.equal(detail.task.status, 'completed')
  // 幂等：重复审批不报错、不重复创建工单
  const again = decideApproval(db, { id: result.approval.id, decision: 'approve', actor: manager })
  assert.equal(again.idempotent, true)
  assert.equal(rows(db, 'SELECT * FROM work_orders WHERE approval_id = ?', result.approval.id).length, 1)
})
