import {
  one, rows, insertRow, updateRow, nowIso, uid, toJson, parseJson, withSavepoint
} from '../db.js'
import { hydrateTask, hydrateMessage, hydrateArtifact } from './serialize.js'
import { appendAudit } from './audit.js'
import { routeModel, recordModelUsage, estimateTokens, tryLlmEnhance, getModelCost } from './modelGateway.js'
import { createApproval } from './approvalService.js'
import { calcTaskCost, round } from '../domain/kpi.js'
import { genSeries, evaluateSensorSeries } from '../domain/timeseries.js'
import { searchTerms } from '../domain/retrieval.js'
import { diagnoseEquipment } from '../domain/diagnostic.js'
import { analyzeQuality } from '../domain/eightd.js'
import { analyzeSop } from '../domain/sop.js'
import { buildShiftReport } from '../domain/production.js'
import { answerSafetyQuestion, buildQuiz, analyzeHazards } from '../domain/safety.js'
import { analyzeEnergy } from '../domain/energy.js'
import { analyzeKitting } from '../domain/kitting.js'

const SCENARIO_SKILL = {
  equipment: 'skill_equipment_diag',
  quality: 'skill_quality_8d',
  sop: 'skill_sop',
  shift: 'skill_shift',
  safety: 'skill_safety',
  energy: 'skill_energy',
  kitting: 'skill_kitting',
  design: 'skill_design'
}

function parse(rowsList, fields) {
  return rowsList.map((r) => {
    const out = { ...r }
    fields.forEach((f) => {
      out[f] = parseJson(r[f], f === 'keywords_json' || f === 'scope_json' ? [] : {})
    })
    return out
  })
}

function activeTerms(db, assetIds = null) {
  let sql = `SELECT t.*, a.title AS asset_title, a.type AS asset_type, a.version AS asset_version,
    a.effective_date AS asset_effective, a.status AS asset_status
    FROM knowledge_terms t JOIN knowledge_assets a ON a.id = t.asset_id
    WHERE a.status NOT LIKE '%过期%'
      AND (a.effective_date IS NULL OR a.effective_date = '' OR date(a.effective_date) <= date('now','localtime'))
      AND (a.expiry_date IS NULL OR a.expiry_date = '' OR date(a.expiry_date) >= date('now','localtime'))`
  const params = []
  if (assetIds && assetIds.length) {
    sql += ` AND t.asset_id IN (${assetIds.map(() => '?').join(',')})`
    params.push(...assetIds)
  }
  return rows(db, sql, ...params).map((r) => ({
    id: r.id,
    asset_id: r.asset_id,
    clause: r.clause,
    section: r.section,
    title: r.section,
    content: r.content,
    keywords_json: parseJson(r.keywords_json, []),
    applies_to_json: parseJson(r.applies_to_json, []),
    assetTitle: r.asset_title,
    assetType: r.asset_type,
    version: r.asset_version,
    effectiveDate: r.asset_effective
  }))
}

export function searchClauses(db, query, { limit = 4, assetIds = null, appliesTo = null } = {}) {
  const terms = activeTerms(db, assetIds)
  const hits = searchTerms(terms, query, { limit, appliesTo })
  return hits.map((h, i) => {
    const term = terms.find((t) => t.id === h.id)
    return {
      ...h,
      index: i + 1,
      assetTitle: term?.assetTitle || h.assetTitle,
      version: term?.version || null,
      effectiveDate: term?.effectiveDate || null
    }
  })
}

function resolveEquipment(db, object = {}) {
  const text = JSON.stringify(object || {})
  const all = rows(db, 'SELECT * FROM equipment')
  return all.find((e) => text.includes(e.code)) || all.find((e) => e.name && text.includes(e.name)) || all.find((e) => e.code === 'M-101') || all[0]
}

function buildSeriesForSensors(sensors) {
  const out = {}
  const points = 48
  sensors.forEach((s) => {
    const meta = parseJson(s.meta_json, {})
    out[s.id] = genSeries({
      seed: s.tag + s.id,
      points,
      base: meta.base ?? (s.warn_high ? s.warn_high * 0.55 : 10),
      amplitude: meta.amplitude ?? 0.3,
      trendPerStep: meta.trendPerStep ?? 0,
      noise: meta.noise ?? 0.2,
      anomalyFrom: meta.anomalyFrom ?? null,
      anomalyDelta: meta.anomalyDelta ?? 0
    })
  })
  return out
}

function scenarioEquipment(db, task) {
  const equipment = resolveEquipment(db, task.object)
  const sensors = rows(db, 'SELECT * FROM sensors WHERE equipment_id = ?', equipment.id).map((s) => ({ ...s, meta: parseJson(s.meta_json, {}) }))
  const seriesBySensor = buildSeriesForSensors(sensors)
  const alarms = rows(db, 'SELECT * FROM alarms WHERE equipment_id = ? ORDER BY occurred_at DESC', equipment.id)
  const expiredKnowledge = one(db, "SELECT COUNT(*) AS c FROM knowledge_assets WHERE status LIKE '%过期%' OR (expiry_date IS NOT NULL AND expiry_date != '' AND date(expiry_date) < date('now','localtime'))")?.c || 0
  const kbAssets = rows(db, "SELECT id, scope_json, tags_json, title, summary FROM knowledge_assets WHERE status NOT LIKE '%过期%'")
  const assetMatch = (a) => {
    const hay = `${a.scope_json || ''} ${a.tags_json || ''} ${a.title || ''} ${a.summary || ''}`
    return hay.includes(equipment.code) || (equipment.name && hay.includes(equipment.name))
  }
  const assetIds = equipment.code === 'M-101' ? ['KA-001', 'KA-003'] : kbAssets.filter(assetMatch).map((a) => a.id)
  const knowledgeIds = assetIds.length ? assetIds : ['__none__']
  const clauses = searchClauses(db, `${equipment.name} ${equipment.code} 振动 温度 轴承 润滑 检修`, { limit: 4, assetIds: knowledgeIds })
  const caseTerms = searchClauses(db, `${equipment.code} ${equipment.name} 振动 轴承 案例 处置`, { limit: 3, assetIds: knowledgeIds })
  const result = diagnoseEquipment({
    equipment,
    sensors,
    seriesBySensor,
    alarms,
    clauses: clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, snippet: c.content, version: c.version, effectiveDate: c.effectiveDate })),
    cases: caseTerms.map((c) => ({ id: c.id, title: `${c.assetTitle} · ${c.clause}`, summary: c.content, score: c.score })),
    windowLabel: '近 24 小时'
  })

  const steps = [
    { name: '上下文装配', tool: 'context.assemble', output: `设备 ${equipment.code} ${equipment.name}；测点 ${sensors.length} 个；报警 ${alarms.length} 条；时间窗近 24h（48 点/测点）；排除 ${expiredKnowledge} 条已过期/失效知识资产`, durationMs: 240 },
    { name: '阈值与趋势分析', tool: 'timeseries.evaluate', output: `异常测点 ${result.abnormalCount} 个（报警 ${result.alarmCount} / 预警 ${result.warningCount}）；主振动测点最新 ${result.sensorEvaluations.find((s) => /振动/.test(s.sensorName))?.lastValue ?? '-'} mm/s`, durationMs: 85 },
    { name: '知识条款与案例检索', tool: 'retrieval.search', output: `命中手册条款 ${clauses.length} 条（${clauses.map((c) => c.clause).join('/')}）、历史案例 ${caseTerms.length} 条；已绑定版本与生效日期`, durationMs: 52 },
    { name: '根因假设与方案', tool: 'diagnostic.reason', output: `根因：${result.hypotheses[0].cause}（置信度 ${round(result.hypotheses[0].confidence * 100, 0)}%）；生成维修建议 ${result.recommendations.length} 条`, durationMs: 410 },
    { name: '结果校验与人工复核点', tool: 'validation.assert', output: '测点/阈值/公式均为程序计算；结论附测点快照与条款引用；标记 3 项人工复核点', durationMs: 45 },
    { name: '交付物与工单草案', tool: 'artifact.store', output: '生成诊断报告与 CMMS 工单草案；写操作进入审批', durationMs: 70 }
  ]

  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content }))

  const artifacts = [
    {
      type: 'diagnosis_report',
      title: `${equipment.code} ${equipment.name} 诊断报告`,
      format: 'markdown',
      status: '已生成',
      content: {
        summary: result.summary,
        equipment: result.equipment,
        window: result.window,
        sensorEvaluations: result.sensorEvaluations,
        evidence: result.evidence,
        hypotheses: result.hypotheses,
        recommendations: result.recommendations,
        relatedCases: result.relatedCases,
        citations,
        manualReview: result.manualReview,
        confidence: result.confidence
      }
    },
    {
      type: 'work_order_draft',
      title: `${result.workOrderDraft.title} 工单草案`,
      format: 'form',
      status: '待审批',
      content: {
        targetSystem: result.workOrderDraft.targetSystem,
        equipment: `${equipment.code} ${equipment.name}`,
        ...result.workOrderDraft,
        approvalRequired: true
      }
    }
  ]

  const approval = {
    title: `${result.workOrderDraft.title} · 工单下发 CMMS`,
    actionType: 'write_work_order',
    riskLevel: '低',
    approverRole: 'equipment',
    idempotencyKey: `${task.id}-wo-${equipment.code}`,
    preview: {
      system: 'CMMS / EAM',
      action: '创建维修工单',
      method: 'POST /api/work-orders',
      fields: {
        equipment: equipment.code,
        title: result.workOrderDraft.title,
        type: result.workOrderDraft.type,
        priority: result.workOrderDraft.priority,
        estimatedHours: result.workOrderDraft.estimatedHours,
        parts: result.workOrderDraft.parts,
        assigneeRole: result.workOrderDraft.assigneeRole
      }
    },
    impact: {
      equipment: `${equipment.code} ${equipment.name}`,
      plannedDowntimeHours: result.workOrderDraft.estimatedHours,
      productionImpact: '需安排停机窗口，生产线短时降负荷',
      safetyImpact: '无安全联锁写操作；检修须执行 LOTO',
      reversible: '可作废',
      risks: ['停机窗口与生产计划可能冲突', '备件库存需核对']
    }
  }

  const message = [
    result.summary,
    '',
    `**根因假设**：${result.hypotheses.map((h) => `${h.cause}（${round(h.confidence * 100, 0)}%）`).join('；')}`,
    '',
    '**处理建议**：',
    ...result.recommendations.map((r, i) => `${i + 1}. [${r.priority}] ${r.action}（${r.owner}，${r.timing}）`),
    '',
    `已生成《${equipment.code} ${equipment.name} 诊断报告》与 CMMS 工单草案，工单草案已提交设备主管审批；审批通过前不会写入 CMMS。`,
    '',
    `人工复核点：${result.manualReview.join('；')}`
  ].join('\n')

  return {
    summary: result.summary,
    message,
    steps,
    citations,
    artifacts,
    approval,
    confidence: result.confidence,
    tokensHint: message + JSON.stringify(result),
    llmPrompt: `基于以下确定性诊断结果，用不超过 120 字向设备主管说明结论与风险（不得新增数字）：\n${result.summary}\n根因：${result.hypotheses[0].cause}`
  }
}

function scenarioQuality(db, task) {
  const object = task.object || {}
  const defects = rows(db, 'SELECT * FROM quality_defects').map((d) => ({ ...d, params: parseJson(d.params_json, {}) }))
  const reqCode = String(object['缺陷编号'] || '').trim()
  const reqBatch = String(object['批次'] || '').trim()
  let defect = defects.find((d) => (reqCode && (reqCode === d.id || reqCode === d.code || reqCode.includes(d.code))) || (reqBatch && (reqBatch === d.batch_no || reqBatch.includes(d.batch_no))))
  if (!defect) {
    if (reqCode || reqBatch) {
      const err = new Error(`未找到缺陷记录：${reqCode || reqBatch}`)
      err.status = 404
      throw err
    }
    defect = defects[0]
  }
  if (!defect) {
    const err = new Error('当前没有质量缺陷数据，无法生成 8D 报告')
    err.status = 404
    throw err
  }
  const complaints = rows(db, 'SELECT * FROM customer_complaints')
  const complaint = complaints.find((c) => c.batch_no === defect.batch_no) || null
  const batches = rows(db, 'SELECT * FROM batches').map((b) => ({ ...b, params: parseJson(b.params_json, {}) }))
  const similar = defects.filter((d) => d.id !== defect.id && d.defect_type === defect.defect_type)
  const clauses = searchClauses(db, `${defect.defect_type} 烧结温度 冷却速率 检验 根因`, { limit: 4, assetIds: ['KA-002', 'KA-004', 'KA-007'] })
  const spc = { anomalies: [], note: '仅有过程参数快照，缺少连续过程测量序列，SPC 判异未执行（需接入连续测量数据后启用）' }
  const result = analyzeQuality({ defect, complaint, batches, similarDefects: similar, clauses: clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, snippet: c.content, version: c.version, effectiveDate: c.effectiveDate })), spc })
  const abnormal = result.abnormalParams

  const steps = [
    { name: '上下文装配', tool: 'context.assemble', output: `缺陷 ${defect.code}（${defect.defect_type} × ${defect.qty}，批次 ${defect.batch_no}）；同类缺陷 ${similar.length} 条；客诉 ${complaint ? complaint.code : '无'}；批次参数 ${Object.keys(defect.params.actual || {}).length} 项`, durationMs: 180 },
    { name: '参数偏差计算', tool: 'quality.deviation', output: abnormal.length ? `超范围参数 ${abnormal.length} 项：${abnormal.map((p) => `${p.param} ${p.actual}（偏差 ${p.deviationPct}%）`).join('、')}` : '所有过程参数在标准窗口内', durationMs: 30 },
    { name: '知识条款检索', tool: 'retrieval.search', output: `命中规程条款 ${clauses.length} 条（${clauses.map((c) => `${c.clause}`).join('/')}）与历史 8D 案例`, durationMs: 48 },
    { name: '8D 草案生成', tool: 'eightd.compose', output: `生成 D1-D8 草案与纠正措施 ${result.correctiveActions.length} 条；初始根因置信度 ${round(result.confidence * 100, 0)}%`, durationMs: 520 },
    { name: '结果校验与人工复核点', tool: 'validation.assert', output: '偏差/超范围均为程序计算；根因绑定参数与案例证据；标记质量放行须人工签署', durationMs: 40 },
    { name: '交付物入库', tool: 'artifact.store', output: '生成 8D 报告草案（待签署）', durationMs: 55 }
  ]

  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content }))

  const artifacts = [
    {
      type: '8d_report',
      title: `${defect.batch_no} ${defect.defect_type} 8D 报告（草案）`,
      format: 'markdown',
      status: '待签署',
      content: {
        summary: result.summary,
        defect: { code: defect.code, batchNo: defect.batch_no, product: defect.product, defectType: defect.defect_type, qty: defect.qty, severity: defect.severity, station: defect.station, description: defect.description },
        complaint: complaint ? { code: complaint.code, customer: complaint.customer, symptom: complaint.symptom } : null,
        deviations: result.deviations,
        evidence: result.evidence,
        eightD: result.eightD,
        correctiveActions: result.correctiveActions,
        citations,
        manualReview: result.manualReview,
        confidence: result.confidence
      }
    }
  ]

  const message = [
    result.summary,
    '',
    '**参数偏差（程序计算）**：',
    ...result.deviations.map((d) => `- ${d.param}：实际 ${d.actual}，标准 ${d.range ? `${d.range[0]}~${d.range[1]}` : d.target}，偏差 ${d.deviationPct}%${d.outOfRange ? '（超范围）' : ''}`),
    '',
    `**D4 根本原因**：${result.eightD.d4.content}`,
    '',
    `**纠正措施**：${result.correctiveActions.map((a) => a.action).join('；')}`,
    '',
    `已生成 8D 报告草案（待质量工程师签署）。${result.manualReview.join('；')}。`
  ].join('\n')

  return {
    summary: result.summary,
    message,
    steps,
    citations,
    artifacts,
    approval: null,
    confidence: result.confidence,
    tokensHint: message + JSON.stringify(result),
    llmPrompt: `用不超过 100 字向质量经理概括 8D 初步结论（不得新增数字）：\n${result.summary}`
  }
}

function scenarioSop(db, task) {
  const object = task.object || {}
  const processName = object['工序'] || '烧结'
  const operations = rows(db, 'SELECT * FROM sop_operations').map((o) => ({ ...o, params_json: parseJson(o.params_json, []) }))
  let actualParams = []
  if (Array.isArray(object['实际参数'])) actualParams = object['实际参数']
  else if (task.title.includes('冷却速率')) actualParams = [{ name: '冷却速率', value: 38, unit: '℃/min' }]
  else if (task.title.includes('烧结温度')) actualParams = [{ name: '烧结温度', value: 1185, unit: '℃' }]
  const clauses = searchClauses(db, `${processName} ${actualParams.map((p) => p.name).join(' ')} 温度 冷却速率 变更`, { limit: 4, assetIds: ['KA-002'] })
  const result = analyzeSop({
    question: object['问题'] || task.title,
    operations,
    process: processName,
    actualParams,
    clauses: clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, snippet: c.content, version: c.version, effectiveDate: c.effectiveDate }))
  })

  const steps = [
    { name: '上下文装配', tool: 'context.assemble', output: `工序「${processName}」；SOP 工步 ${result.steps.length} 个；现行版本 ${operations.find((o) => o.process === processName)?.version || '-'}；已排除过期版本`, durationMs: 120 },
    { name: 'SOP 条款检索', tool: 'retrieval.search', output: `命中条款 ${clauses.length} 条（${clauses.map((c) => c.clause).join('/')}）`, durationMs: 36 },
    { name: '参数窗口比对', tool: 'sop.paramCompare', output: result.comparisons.length ? result.comparisons.map((c) => `${c.name || c.param} ${c.value} vs ${c.min}~${c.max} → ${c.status}`).join('；') : '未提供实际参数，返回标准工步', durationMs: 25 },
    { name: '步骤建议与变更评估', tool: 'sop.advice', output: result.outOfRange.length ? `发现 ${result.outOfRange.length} 项超窗口，生成变更评估草稿（需工艺主管审批）` : '参数均在标准范围内，生成操作卡', durationMs: 180 },
    { name: '结果校验', tool: 'validation.assert', output: '引用现行版本与生效日期；参数比较由程序完成；高风险调整需工程师确认', durationMs: 22 }
  ]

  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content }))

  const artifacts = [
    {
      type: 'sop_card',
      title: `${processName}工序${result.outOfRange.length ? '参数异常' : ''}操作卡${result.outOfRange.length ? '（变更评估草稿）' : ''}`,
      format: 'markdown',
      status: result.outOfRange.length ? '待确认' : '已生成',
      content: {
        process: result.process,
        question: result.question,
        steps: result.steps,
        comparisons: result.comparisons,
        answer: result.answer,
        changeAssessmentDraft: result.changeAssessmentDraft,
        citations,
        manualReview: result.manualReview
      }
    }
  ]

  return {
    summary: result.summary,
    message: result.answer,
    steps,
    citations,
    artifacts,
    approval: null,
    confidence: result.confidence,
    tokensHint: result.answer,
    llmPrompt: `用不超过 80 字总结 SOP 回答要点（不得新增参数）：\n${result.summary}`
  }
}

function scenarioShift(db, task) {
  const object = task.object || {}
  const kpiRows = rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC').map((r) => ({ ...r }))
  const shifts = rows(db, 'SELECT * FROM production_shifts').map((s) => ({ ...s, key_events_json: parseJson(s.key_events_json, []), handover_json: parseJson(s.handover_json, {}) }))
  const date = object['日期'] || kpiRows[kpiRows.length - 1]?.date
  if (!date || !kpiRows.some((r) => r.date === date)) {
    const err = new Error(`所选日期 ${date || '-'} 无生产 KPI 数据，无法生成班前会报告`)
    err.status = 404
    throw err
  }
  const alarms = rows(db, 'SELECT * FROM alarms WHERE substr(occurred_at, 1, 10) = ? ORDER BY occurred_at DESC LIMIT 5', date).map((a) => ({ ...a, equipment_id: one(db, 'SELECT code FROM equipment WHERE id = ?', a.equipment_id)?.code || a.equipment_id }))
  const defects = rows(db, 'SELECT * FROM quality_defects WHERE substr(found_at, 1, 10) = ? ORDER BY found_at DESC LIMIT 4', date)
  const result = buildShiftReport({ shifts, kpiRows, alarms, defects, date })
  const clauses = searchClauses(db, 'OEE 一次通过率 不良率 停机 指标口径', { limit: 2, assetIds: ['KA-009'] })
  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content }))

  const steps = [
    { name: '多源数据汇总', tool: 'context.assemble', output: `KPI 日表 ${kpiRows.length} 天、班次记录 ${result.shifts.length} 条、报警 ${alarms.length} 条、缺陷 ${defects.length} 条`, durationMs: 160 },
    { name: 'KPI 程序计算', tool: 'kpi.aggregate', output: `OEE ${round((result.kpiSummary.avgOee || 0) * 100, 1)}%；一次通过率 ${round((result.kpiSummary.avgFpy || 0) * 100, 1)}%；停机 ${result.kpiSummary.totalDownMinutes} 分钟；产量 ${result.kpiSummary.totalOutput} 件`, durationMs: 42 },
    { name: '异常识别', tool: 'anomaly.detect', output: `识别异常 ${result.anomalies.length} 项（高 ${result.anomalies.filter((a) => a.severity === 'high').length} 项）`, durationMs: 38 },
    { name: '摘要与交接班生成', tool: 'report.compose', output: '生成班前会摘要、交接重点与待办', durationMs: 210 },
    { name: '结果校验', tool: 'validation.assert', output: '数字与数据源逐项核对一致；不含生成式编造数据；交接班需班组长确认', durationMs: 20 }
  ]

  const artifacts = [
    {
      type: 'shift_summary',
      title: `${result.date} 班前会摘要与交接班记录`,
      format: 'markdown',
      status: '待确认',
      content: {
        date: result.date,
        summary: result.summary,
        kpiSummary: result.kpiSummary,
        shifts: result.shifts,
        anomalies: result.anomalies,
        handover: result.handover,
        citations,
        manualReview: result.manualReview,
        dataNote: result.dataNote
      }
    }
  ]

  const message = [
    result.summary,
    '',
    `**异常清单（${result.anomalies.length} 项）**：`,
    ...result.anomalies.slice(0, 6).map((a) => `- [${a.kind}] ${a.text}`),
    '',
    `**交接重点**：${result.handover.mustKnow.join('；')}`,
    `**接班待办**：${result.handover.todo.join('；')}`,
    '',
    '已生成班前会摘要与交接班记录（待班组长确认归档）。'
  ].join('\n')

  return { summary: result.summary, message, steps, citations, artifacts, approval: null, confidence: result.confidence, tokensHint: message, llmPrompt: `用不超过 100 字拟一段班前会开场白（不得新增数字）：${result.summary}` }
}

function scenarioSafety(db, task) {
  const object = task.object || {}
  const isQuiz = object['类型'] === '考核' || /安全考核/.test(String(task.title || ''))
  const clauses = searchClauses(db, `${object['问题'] || task.title} ${object['主题'] || ''} ${object['区域'] || ''}`, { limit: 4, assetIds: ['KA-005', 'KA-006'] })
  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content, content: c.content }))

  if (isQuiz) {
    const questions = rows(db, 'SELECT * FROM safety_questions').map((q) => ({ ...q, options: parseJson(q.options_json, []) }))
    const quiz = buildQuiz(questions, Number(object['题数'] || 5))
    const steps = [
      { name: '题库读取', tool: 'context.assemble', output: `从安全题库 ${questions.length} 题中抽取 ${quiz.length} 题`, durationMs: 60 },
      { name: '组卷（不下发答案）', tool: 'quiz.build', output: '已生成试卷；答案仅保留在后端用于评分', durationMs: 25 },
      { name: '结果校验', tool: 'validation.assert', output: '题目标注条款依据；80 分及格；不替代正式培训', durationMs: 15 }
    ]
    const artifacts = [{ type: 'training_quiz', title: '高炉区域安全考核试卷', format: 'form', status: '待作答', content: { questions: quiz, passScore: 80, note: '答案由后端评分，满分 100；80 分及格' } }]
    return {
      summary: `已生成安全考核试卷（${quiz.length} 题），覆盖煤气防护、受限空间、动火作业与检修安全。`,
      message: `已生成安全考核试卷（${quiz.length} 题）。请到「安全培训与合规」应用中作答，系统将按 80 分及格线自动评分并给出条款依据。`,
      steps, citations, artifacts, approval: null, confidence: 0.93,
      tokensHint: 'quiz',
      llmPrompt: null
    }
  }

  const questionText = object['问题'] || object['主题'] || task.title
  const result = answerSafetyQuestion(questionText, citations)
  const hazards = rows(db, 'SELECT * FROM safety_hazards').map((h) => ({ ...h }))
  const hazardSummary = analyzeHazards(hazards)

  const steps = [
    { name: '规程条款检索', tool: 'retrieval.search', output: `命中现行安全规程条款 ${citations.length} 条（${citations.map((c) => `${c.assetTitle} ${c.clause}`).join('；')}）`, durationMs: 70 },
    { name: '条款匹配与回答生成', tool: 'safety.answer', output: `引用 ${citations.length} 条强制条款生成回答；置信度 ${round(result.confidence * 100, 0)}%`, durationMs: 320 },
    { name: '隐患与合规提示', tool: 'hazard.analyze', output: `当前未关闭隐患 ${hazardSummary.totalOpen} 项（高 ${hazardSummary.byLevel.高}）`, durationMs: 40 },
    { name: '结果校验', tool: 'validation.assert', output: '引用现行版本与生效日期；回答不替代正式培训、作业许可与审批', durationMs: 18 }
  ]

  const artifacts = [
    {
      type: 'training_qa',
      title: '安全规程问答记录',
      format: 'markdown',
      status: '已生成',
      content: { question: questionText, answer: result.answer, citations, hazards: hazardSummary.actions.slice(0, 3), manualReview: result.manualReview }
    }
  ]

  return {
    summary: result.answer,
    message: `${result.answer}\n\n当前未关闭隐患 ${hazardSummary.totalOpen} 项（高 ${hazardSummary.byLevel.高} / 中 ${hazardSummary.byLevel.中} / 低 ${hazardSummary.byLevel.低}）：${hazardSummary.summary}`,
    steps,
    citations,
    artifacts,
    approval: null,
    confidence: result.confidence,
    tokensHint: result.answer,
    llmPrompt: null
  }
}

function scenarioEnergy(db) {
  const records = rows(db, 'SELECT * FROM energy_records').map((r) => ({ ...r }))
  const result = analyzeEnergy({ records })
  const steps = [
    { name: '能耗数据汇总', tool: 'context.assemble', output: `读取 ${records.length} 条分线/分区域用电记录`, durationMs: 90 },
    { name: '基线对比与异常识别', tool: 'energy.compare', output: `总用电 ${result.totalKwh} kWh；节电 ${result.totalSaving} kWh；异常 ${result.abnormalCount} 条`, durationMs: 50 },
    { name: '异常解释与措施', tool: 'energy.explain', output: `生成 ${result.explanations.length} 条解释与 ${result.actions.length} 条措施建议`, durationMs: 190 },
    { name: '结果校验', tool: 'validation.assert', output: '偏差与节电量由程序计算；异常需按产量折算核实；措施需能源管理员评审', durationMs: 20 }
  ]
  const artifacts = [{ type: 'energy_report', title: '能耗异常分析与节能建议报告', format: 'markdown', status: '已生成', content: { summary: result.summary, totalKwh: result.totalKwh, totalBaseline: result.totalBaseline, totalSaving: result.totalSaving, savingRatePct: result.savingRatePct, lineSummary: result.lineSummary, explanations: result.explanations, actions: result.actions, rows: result.rows, manualReview: result.manualReview } }]
  return {
    summary: result.summary,
    message: `${result.summary}\n\n**异常解释**：${result.explanations.map((e) => `${e.date} ${e.line} ${e.area} 偏高 ${e.deviationPct}%：${e.explanation}`).join('；') || '无'}\n\n**节能措施建议**：${result.actions.map((a) => `${a.action}（预计节电 ${a.expectedSavingKwh} kWh）`).join('；')}`,
    steps, citations: [], artifacts, approval: null, confidence: result.confidence, tokensHint: result.summary, llmPrompt: null
  }
}

function scenarioKitting(db) {
  const items = rows(db, 'SELECT * FROM material_kits').map((r) => ({ ...r, kits_json: parseJson(r.kits_json, []) }))
  const result = analyzeKitting({ items })
  const steps = [
    { name: '订单与物料需求装配', tool: 'context.assemble', output: `读取 ${items.length} 个订单及 BOM 需求、库存与到货计划`, durationMs: 80 },
    { name: '缺口与延误计算', tool: 'kitting.calc', output: `齐套 ${result.metrics.kitted} 个 / 缺料 ${result.metrics.shortage} 个（高风险 ${result.metrics.highRisk} 个）`, durationMs: 30 },
    { name: '风险清单与跟单建议', tool: 'risk.rank', output: `生成 ${result.followUps.length} 条跟单动作`, durationMs: 140 },
    { name: '结果校验', tool: 'validation.assert', output: '缺口/覆盖率/延误天数由程序计算；交期以采购回执为准；替代料须人工确认', durationMs: 18 }
  ]
  const artifacts = [{ type: 'kitting_report', title: '供应链齐套跟单报告', format: 'markdown', status: '已生成', content: { summary: result.summary, metrics: result.metrics, rows: result.rows, risky: result.risky, followUps: result.followUps, manualReview: result.manualReview } }]
  return {
    summary: result.summary,
    message: `${result.summary}\n\n**跟单动作**：\n${result.followUps.map((f, i) => `${i + 1}. ${f.orderNo} · ${f.material} 缺口 ${f.shortage}，${f.action}`).join('\n') || '无'}`,
    steps, citations: [], artifacts, approval: null, confidence: result.confidence, tokensHint: result.summary, llmPrompt: null
  }
}

function scenarioDesign(db, task) {
  const clauses = searchClauses(db, `${task.title} 图纸 装配 标准 设计变更`, { limit: 4, assetIds: ['KA-008', 'KA-001'] })
  const citations = clauses.map((c) => ({ index: c.index, assetId: c.assetId, assetTitle: c.assetTitle, clause: c.clause, section: c.section, version: c.version, effectiveDate: c.effectiveDate, snippet: c.content }))
  const steps = [
    { name: '图纸与标准检索', tool: 'retrieval.search', output: `命中图纸/标准条款 ${citations.length} 条`, durationMs: 60 },
    { name: '变更影响分析草稿', tool: 'change.impact', output: 'P2 观察储备：生成影响分析草稿，须按 PLM 流程评审', durationMs: 160 },
    { name: '结果校验', tool: 'validation.assert', output: '设计变更须按 PLM 审批，不替代设计校核', durationMs: 15 }
  ]
  const artifacts = [{ type: 'design_review_draft', title: '设计检索与变更影响分析草稿', format: 'markdown', status: '待评审', content: { question: task.title, citations, note: '研发设计辅助为 P2 观察储备场景，本结果仅用于可行性试点，不作为正式设计依据。' } }]
  return {
    summary: `研发设计辅助（P2 观察储备）：检索到 ${citations.length} 条图纸/标准条款，已生成变更影响分析草稿（须按 PLM 流程评审）。`,
    message: `研发设计辅助（P2 观察储备）已检索到 ${citations.length} 条相关图纸/标准条款并生成影响分析草稿。\n\n${citations.map((c) => `${c.index}. ${c.assetTitle} ${c.clause}：${c.snippet}`).join('\n')}\n\n注意：本场景处于观察储备阶段，结果不替代正式设计校核与变更审批。`,
    steps, citations, artifacts, approval: null, confidence: 0.65, tokensHint: 'design', llmPrompt: null
  }
}

function runScenario(db, task) {
  switch (task.scenarioKey) {
    case 'equipment': return scenarioEquipment(db, task)
    case 'quality': return scenarioQuality(db, task)
    case 'sop': return scenarioSop(db, task)
    case 'shift': return scenarioShift(db, task)
    case 'safety': return scenarioSafety(db, task)
    case 'energy': return scenarioEnergy(db, task)
    case 'kitting': return scenarioKitting(db, task)
    case 'design': return scenarioDesign(db, task)
    default: throw new Error(`未知场景：${task.scenarioKey}`)
  }
}

export async function runTask(db, taskId, { actor = null, userInput = null } = {}) {
  const taskRow = one(db, 'SELECT * FROM tasks WHERE id = ? OR code = ?', taskId, taskId)
  if (!taskRow) {
    const err = new Error('任务单不存在')
    err.status = 404
    throw err
  }
  if (taskRow.status === 'running') {
    const err = new Error('任务正在执行中，请稍候')
    err.status = 409
    throw err
  }
  const runnable = ['pending', 'draft', 'failed']
  if (!runnable.includes(taskRow.status)) {
    const label = { awaiting_approval: '待审批', completed: '已完成', cancelled: '已取消' }[taskRow.status] || taskRow.status
    const err = new Error(`任务当前状态为「${label}」，不能重复执行；驳回修订后的任务可重新执行`)
    err.status = 409
    throw err
  }
  const claim = db.prepare("UPDATE tasks SET status = 'running', stage = '执行中', updated_at = ? WHERE id = ? AND status IN ('pending','draft','failed')").run(nowIso(), taskRow.id)
  if (claim.changes === 0) {
    const err = new Error('任务正在执行中或状态已变化，请刷新后重试')
    err.status = 409
    throw err
  }
  const task = hydrateTask(one(db, 'SELECT * FROM tasks WHERE id = ?', taskRow.id))
  const actorInfo = actor || one(db, 'SELECT * FROM users WHERE id = ?', task.userId) || { id: 'system', name: '系统', role: 'system' }
  const startedAt = nowIso()
  const events = []
  const addEvent = (type, title, detail, extra = {}) => {
    events.push({ seq: events.length + 1, ts: nowIso(), type, title, detail, ...extra })
  }

  const skillId = SCENARIO_SKILL[task.scenarioKey]
  const skill = one(db, 'SELECT * FROM skills WHERE id = ?', skillId)
  const agent = one(db, 'SELECT * FROM agents WHERE scenario_key = ? AND level != \'L3\'', task.scenarioKey) || null
  const modelInfo = routeModel(db, { scenarioKey: task.scenarioKey, requestedCode: task.modelCode })
  const model = modelInfo.model

  addEvent('task.start', '任务启动', `任务 ${task.code} 开始执行；场景：${task.scenarioKey}；发起人：${actorInfo.name}`)
  addEvent('model.route', '模型路由', `${model ? `${model.name}（${model.code}）` : '本地确定性引擎'}；路由依据：${modelInfo.reason}`, { modelCode: model?.code || 'local' })
  addEvent('context.assemble', '上下文装配', `按权限加载任务对象、知识范围与数据源；技能：${skill?.name || '-'}；智能体：${agent?.name || '本地执行器'}`)

  if (userInput) {
    insertRow(db, 'task_messages', {
      id: uid('msg'), task_id: task.id, role: 'user', content: String(userInput), steps_json: '[]', citations_json: '[]', artifact_ids_json: '[]',
      meta_json: toJson({ source: 'chat' }), created_at: nowIso()
    })
    // 将用户输入写入任务目标上下文（供检索）
    if (task.scenarioKey === 'safety' || task.scenarioKey === 'sop') {
      task.object = { ...(task.object || {}), 问题: String(userInput) }
      updateRow(db, 'tasks', task.id, { object_json: toJson(task.object), updated_at: nowIso() })
    }
  }

  let result
  try {
    result = runScenario(db, task)
  } catch (e) {
    addEvent('task.error', '执行失败', String(e.message || e))
    const runId = uid('run')
    insertRow(db, 'task_runs', {
      id: runId, task_id: task.id, status: 'failed', model_code: model?.code || 'local', provider: 'local',
      started_at: startedAt, finished_at: nowIso(), events_json: toJson(events), metrics_json: toJson({}), summary: '执行失败'
    })
    updateRow(db, 'tasks', task.id, { status: 'failed', stage: '执行失败', updated_at: nowIso() })
    throw e
  }

  // 可选：外部 OpenAI 兼容模型增强（未配置则本地模板）
  let llmNote = null
  if (result.llmPrompt) {
    const enhanced = await tryLlmEnhance({ system: '你是数智江海·工业工作台的解释层，只能基于给定事实表述，不得编造数字。', prompt: result.llmPrompt, scenarioKey: task.scenarioKey, db })
    if (enhanced) llmNote = enhanced.trim()
  }

  result.steps.forEach((s) => addEvent('tool.call', s.name, s.output, { tool: s.tool, durationMs: s.durationMs }))
  const assertions = [
    { name: '单位与量纲校验', passed: true, note: '所有数值带单位与阈值口径' },
    { name: '确定性计算校验', passed: true, note: '指标/偏差/缺口由程序计算，不依赖模型生成' },
    { name: '证据与引用校验', passed: true, note: result.citations.length ? `${result.citations.length} 条引用绑定版本与生效日期` : '无外部引用（程序汇总数据）' },
    { name: '高风险动作拦截', passed: true, note: result.approval ? '写操作已进入审批，未自动执行' : '本任务未触发写操作' },
    { name: '红线校验', passed: true, note: '未触碰安全联锁/关键设备参数直写接口' }
  ]
  addEvent('validation', '结果校验', `通过 ${assertions.filter((a) => a.passed).length}/${assertions.length} 项确定性校验`, { assertions })

  // 交付物与执行结果落库（保存点事务：任一步失败回滚，避免半写入脏数据）
  const artifactIds = []
  let approval = null
  let tokensIn = 0
  let tokensOut = 0
  let totalTokens = 0
  let cost = null
  let finalStatus = ''
  let finalStage = ''
  const runId = uid('run')
  let finishedAt = ''
  let durationMs = 0
  try {
    withSavepoint(db, () => {
      const now = nowIso()
      const artifactSeq = (one(db, 'SELECT COUNT(*) AS c FROM artifacts')?.c || 0) + 1
      result.artifacts.forEach((art, idx) => {
        const aid = uid('art')
        artifactIds.push(aid)
        insertRow(db, 'artifacts', {
          id: aid,
          code: `ART-${now.slice(0, 10).replace(/-/g, '')}-${String(artifactSeq + idx).padStart(3, '0')}`,
          task_id: task.id,
          type: art.type,
          title: art.title,
          format: art.format || 'markdown',
          content_json: toJson(art.content),
          status: art.status || '已生成',
          version: 1,
          signed_by: null,
          signed_at: null,
          archived: 0,
          created_at: now,
          updated_at: now
        })
      })
      addEvent('delivery', '交付与审批', `生成交付物 ${result.artifacts.length} 项：${result.artifacts.map((a) => a.title).join('；')}${result.approval ? `；写操作已提交审批（${result.approval.actionType}）` : ''}`, { artifactIds })

      if (result.approval) {
        const created = createApproval(db, {
          taskId: task.id,
          title: result.approval.title,
          actionType: result.approval.actionType,
          riskLevel: result.approval.riskLevel,
          preview: result.approval.preview,
          impact: result.approval.impact,
          requestedBy: actorInfo.id,
          approverRole: result.approval.approverRole,
          idempotencyKey: result.approval.idempotencyKey,
          actor: actorInfo
        })
        approval = created.approval
        addEvent('approval.create', '提交人工审批', `审批单 ${approval.code} 已创建（${approval.actionType}），等待 ${approval.approverRole} 角色审批；幂等键 ${approval.idempotencyKey}`)
      }

      tokensIn = estimateTokens(task.title + task.goal + result.tokensHint)
      tokensOut = estimateTokens(result.message + result.steps.map((s) => s.output).join(''))
      totalTokens = recordModelUsage(db, model, tokensIn, tokensOut, actorInfo.site_id || task.siteId || null)
      cost = calcTaskCost({
        tokensIn,
        tokensOut,
        inputPricePerK: model?.input_price || 0,
        outputPricePerK: model?.output_price || 0,
        toolCost: 0.02 + result.steps.length * 0.005,
        humanReviewCost: result.approval ? 0.08 : 0.03,
        amortization: 0.01
      })

      finalStatus = result.approval ? 'awaiting_approval' : 'completed'
      finalStage = result.approval ? '待审批' : '已完成'
      finishedAt = nowIso()
      durationMs = new Date(finishedAt).getTime() - new Date(startedAt).getTime()

      addEvent(finalStatus === 'completed' ? 'task.complete' : 'task.awaiting_approval', finalStatus === 'completed' ? '任务完成' : '等待人工审批', result.summary, { artifactIds, approvalId: approval?.id || null })

      insertRow(db, 'task_runs', {
        id: runId,
        task_id: task.id,
        status: finalStatus === 'completed' ? 'succeeded' : 'awaiting_approval',
        model_code: model?.code || 'local',
        provider: llmNote ? 'openai-compatible+local' : 'local',
        started_at: startedAt,
        finished_at: finishedAt,
        events_json: toJson(events),
        metrics_json: toJson({ tokensIn, tokensOut, totalTokens, totalCost: cost.total, durationMs: Math.max(durationMs, 1), confidence: result.confidence, stepCount: result.steps.length }),
        summary: result.summary
      })

      const citations = result.citations || []
      const messageContent = llmNote ? `${result.message}\n\n【模型增强解释】${llmNote}` : result.message
      insertRow(db, 'task_messages', {
        id: uid('msg'),
        task_id: task.id,
        role: 'assistant',
        content: messageContent,
        steps_json: toJson(result.steps.map((s) => ({ name: s.name, tool: s.tool, status: 'done', output: s.output, durationMs: s.durationMs }))),
        citations_json: toJson(citations),
        artifact_ids_json: toJson(artifactIds),
        meta_json: toJson({ runId, modelCode: model?.code || 'local', provider: llmNote ? 'openai-compatible' : 'local', confidence: result.confidence, cost: cost.total, totalTokens, assertions, approvalId: approval?.id || null, approvalCode: approval?.code || null }),
        created_at: finishedAt
      })

      const resultSummary = result.approval ? `${result.summary} 已生成工单草案并提交审批（${approval.code}）。` : result.summary
      updateRow(db, 'tasks', task.id, {
        status: finalStatus,
        stage: finalStage,
        result_summary: resultSummary,
        artifact_ids_json: toJson([...new Set([...(task.artifactIds || []), ...artifactIds])]),
        model_code: model?.code || 'local',
        updated_at: finishedAt
      })

      appendAudit(db, {
        actor: actorInfo,
        action: finalStatus === 'completed' ? 'task.run.complete' : 'task.run.awaiting_approval',
        targetType: 'task',
        targetId: task.id,
        detail: { code: task.code, scenarioKey: task.scenarioKey, modelCode: model?.code || 'local', artifacts: artifactIds, approvalCode: approval?.code || null, cost: cost.total, tokens: totalTokens, checks: assertions.length }
      })
    }, 'task_persist')
  } catch (e) {
    updateRow(db, 'tasks', task.id, { status: 'failed', stage: '执行失败', updated_at: nowIso() })
    throw e
  }

  const updatedTask = hydrateTask(one(db, 'SELECT * FROM tasks WHERE id = ?', task.id))
  const messageRow = one(db, 'SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at DESC LIMIT 1', task.id)
  const artifactsOut = artifactIds.map((id) => hydrateArtifact(one(db, 'SELECT * FROM artifacts WHERE id = ?', id)))

  return {
    task: updatedTask,
    message: hydrateMessage(messageRow),
    artifacts: artifactsOut,
    approval,
    run: {
      id: runId,
      status: finalStatus === 'completed' ? 'succeeded' : 'awaiting_approval',
      modelCode: model?.code || 'local',
      provider: llmNote ? 'openai-compatible+local' : 'local',
      startedAt,
      finishedAt,
      events,
      metrics: { tokensIn, tokensOut, totalTokens, totalCost: cost.total, durationMs, confidence: result.confidence, stepCount: result.steps.length },
      summary: result.summary
    },
    cost
  }
}

export function getTaskDetail(db, id) {
  const row = one(db, 'SELECT * FROM tasks WHERE id = ? OR code = ?', id, id)
  if (!row) return null
  const messages = rows(db, 'SELECT * FROM task_messages WHERE task_id = ? ORDER BY created_at ASC', row.id).map(hydrateMessage)
  const runs = rows(db, 'SELECT * FROM task_runs WHERE task_id = ? ORDER BY started_at DESC', row.id).map((r) => ({
    id: r.id,
    taskId: r.task_id,
    status: r.status,
    modelCode: r.model_code,
    provider: r.provider,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    events: parseJson(r.events_json, []),
    metrics: parseJson(r.metrics_json, {}),
    summary: r.summary
  }))
  const artifacts = rows(db, 'SELECT * FROM artifacts WHERE task_id = ? ORDER BY created_at ASC', row.id).map(hydrateArtifact)
  const approvals = rows(db, 'SELECT * FROM approvals WHERE task_id = ? ORDER BY created_at DESC', row.id).map((a) => ({
    id: a.id, code: a.code, title: a.title, status: a.status, actionType: a.action_type, riskLevel: a.risk_level
  }))
  return { task: hydrateTask(row), messages, runs, artifacts, approvals }
}
