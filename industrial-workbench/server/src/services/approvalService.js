import { one, rows, insertRow, updateRow, nowIso, uid, toJson, parseJson } from '../db.js'
import { hydrateApproval } from './serialize.js'
import { appendAudit } from './audit.js'
import { insertMockResource } from './systemHub.js'

export class HttpError extends Error {
  constructor(status, message, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

export function createApproval(db, input) {
  const {
    taskId = null,
    title,
    actionType,
    riskLevel = '中',
    preview = {},
    impact = {},
    requestedBy = null,
    approverRole = 'equipment',
    idempotencyKey,
    actor = {},
    initialTimeline = null
  } = input
  if (idempotencyKey) {
    const existing = one(db, 'SELECT * FROM approvals WHERE idempotency_key = ? AND status IN (\'pending\',\'approved\',\'executing\',\'done\')', idempotencyKey)
    if (existing) return { approval: hydrateApproval(existing), deduped: true }
  }
  const ts = nowIso()
  const id = uid('ap')
  const dateStr = ts.slice(0, 10).replace(/-/g, '')
  const existingCodes = rows(db, 'SELECT code FROM approvals WHERE code LIKE ?', `AP-${dateStr}-%`).map((x) => Number(String(x.code).split('-')[2]) || 0)
  const nextSeq = Math.max(0, ...existingCodes) + 1
  const code = `AP-${dateStr}-${String(nextSeq).padStart(3, '0')}`
  const timeline = initialTimeline || [
    { ts, actor: actor.name || 'AI 草案', action: '生成动作草案', note: `动作类型：${actionType}（风险等级：${riskLevel}）` },
    { ts, actor: '系统', action: '约束校验通过', note: '权限边界、幂等键、参数校验通过；写操作须人工审批' },
    { ts, actor: actor.name || '申请人', action: '提交审批', note: `审批角色：${approverRole}` }
  ]
  const row = {
    id,
    code,
    task_id: taskId,
    title,
    action_type: actionType,
    risk_level: riskLevel,
    status: 'pending',
    preview_json: toJson(preview),
    impact_json: toJson(impact),
    requested_by: requestedBy || actor.id || null,
    approver_role: approverRole,
    decided_by: null,
    decision_note: null,
    idempotency_key: idempotencyKey || null,
    receipt_json: null,
    timeline_json: toJson(timeline),
    created_at: ts,
    updated_at: ts
  }
  insertRow(db, 'approvals', row)
  appendAudit(db, { actor, action: 'approval.create', targetType: 'approval', targetId: id, detail: { code, title, actionType, riskLevel, taskId } })
  return { approval: hydrateApproval(one(db, 'SELECT * FROM approvals WHERE id = ?', id)), deduped: false }
}

function canApprove(actor, approverRole) {
  if (!actor) return false
  if (['manager', 'itot', 'admin'].includes(actor.role)) return true
  if (actor.role === approverRole) return true
  if (approverRole === 'equipment' && actor.role === 'equipment') return true
  if (approverRole === 'quality' && actor.role === 'quality') return true
  if (approverRole === 'process' && actor.role === 'process') return true
  return false
}

export function decideApproval(db, { id, decision, actor, note = '' }) {
  const row = one(db, 'SELECT * FROM approvals WHERE id = ? OR code = ?', id, id)
  if (!row) throw new HttpError(404, '审批单不存在')
  if (row.status !== 'pending') {
    if (row.status === 'done' && decision === 'approve') {
      return { approval: hydrateApproval(row), idempotent: true }
    }
    throw new HttpError(409, `审批单当前状态为「${row.status}」，不能重复处理`)
  }
  if (!canApprove(actor, row.approver_role)) {
    throw new HttpError(403, '当前角色无权审批该动作')
  }
  if (!['approve', 'reject'].includes(decision)) throw new HttpError(400, 'decision 必须为 approve 或 reject')
  const ts = nowIso()
  const timeline = parseJson(row.timeline_json, [])
  if (decision === 'reject') {
    timeline.push({ ts, actor: actor.name || actor.id, action: '审批驳回', note: note || '审批人驳回' })
    updateRow(db, 'approvals', row.id, {
      status: 'rejected',
      decided_by: actor.id,
      decision_note: note,
      timeline_json: toJson(timeline),
      updated_at: ts
    })
    if (row.task_id) {
      const task = one(db, 'SELECT * FROM tasks WHERE id = ?', row.task_id)
      if (task) updateRow(db, 'tasks', task.id, { status: 'completed', stage: '已驳回（待修订）', updated_at: ts })
    }
    appendAudit(db, { actor, action: 'approval.reject', targetType: 'approval', targetId: row.id, detail: { code: row.code, note } })
    return { approval: hydrateApproval(one(db, 'SELECT * FROM approvals WHERE id = ?', row.id)) }
  }

  // 审批通过 → 仿真/执行 → 回执
  timeline.push({ ts, actor: actor.name || actor.id, action: '审批通过', note: note || '核对无误，同意执行' })
  let receipt = null
  let workOrderId = null
  const preview = parseJson(row.preview_json, {})
  const fields = preview.fields || {}

  if (row.action_type === 'write_work_order') {
    timeline.push({ ts, actor: '受控写入适配器（CMMS）', action: '执行受控写入', note: `幂等键 ${row.idempotency_key || '-'}；写入前二次校验设备编码与权限边界` })
    const existingWo = row.idempotency_key ? one(db, 'SELECT * FROM work_orders WHERE code = ?', `WO-ACK-${row.idempotency_key}`) : null
    const receiptNo = `CMMS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`
    receipt = {
      receiptNo,
      system: 'CMMS',
      accepted: true,
      at: ts,
      externalId: `WO-2026-${String(160 + (one(db, 'SELECT COUNT(*) AS c FROM work_orders')?.c || 0)).padStart(4, '0')}`,
      message: '工单已创建并进入待派工状态',
      readBack: { equipment: fields.equipment || 'M-101', title: fields.title || row.title, status: '待派工' }
    }
    if (!existingWo) {
      workOrderId = uid('wo')
      const equipmentCode = String(fields.equipment || 'M-101').replace(/[^A-Za-z0-9-]/g, '')
      const equipment = one(db, 'SELECT * FROM equipment WHERE code = ?', equipmentCode) || one(db, 'SELECT * FROM equipment WHERE code = ?', 'M-101')
      insertRow(db, 'work_orders', {
        id: workOrderId,
        code: receipt.externalId,
        equipment_id: equipment?.id || 'eq_m101',
        title: fields.title || row.title,
        type: fields.type || '维修工单',
        status: '待派工',
        priority: fields.priority || '中',
        assignee: actor.name || '设备工程师',
        created_at: ts,
        source_task_id: row.task_id,
        approval_id: row.id,
        detail_json: toJson({ fromApproval: row.code, parts: fields.parts || [], estimatedHours: fields.estimatedHours || null, receiptNo })
      })
      insertMockResource(db, 'conn_cmms', 'work_orders', receipt.externalId, {
        code: receipt.externalId,
        equipment_code: equipmentCode,
        title: fields.title || row.title,
        type: fields.type || '维修工单',
        priority: fields.priority || '中',
        status: '待派工',
        assignee: actor.name || '设备工程师',
        created_at: ts,
        source_system: 'CMMS',
        note: `来自审批 ${row.code}`,
        parts: fields.parts || []
      })
    }
    // 更新对应工单草案交付物
    if (row.task_id) {
      const arts = rows(db, 'SELECT * FROM artifacts WHERE task_id = ? AND type = ?', row.task_id, 'work_order_draft')
      arts.forEach((a) => {
        const content = parseJson(a.content_json, {})
        content.receipt = receipt
        updateRow(db, 'artifacts', a.id, { status: '已下发', content_json: toJson(content), updated_at: ts })
      })
    }
  } else if (row.action_type === 'write_qms_action') {
    timeline.push({ ts, actor: '受控写入适配器（QMS）', action: '执行受控写入', note: `幂等键 ${row.idempotency_key || '-'}；写入前二次校验字段与权限边界` })
    receipt = { receiptNo: `QMS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`, system: 'QMS', accepted: true, at: ts, message: '纠正措施单已创建' }
    if (fields.resource === 'capas' && fields.capa_no) {
      const capaData = {
        capa_no: fields.capa_no,
        source: fields.source || '综合调度',
        issue: fields.issue || row.title,
        action: fields.action || '',
        owner: fields.owner || '陈思雨',
        due_date: fields.due_date || '',
        status: fields.status || '执行中',
        verify_result: fields.verify_result || '待验证',
        linked_ref: fields.linked_ref || ''
      }
      insertMockResource(db, 'conn_qms', 'capas', fields.capa_no, capaData)
      receipt.externalId = fields.capa_no
      receipt.message = `纠正措施单 ${fields.capa_no} 已创建`
      receipt.readBack = { capa_no: fields.capa_no, status: capaData.status, owner: capaData.owner }
    }
  } else {
    receipt = { receiptNo: `SYS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 900) + 100)}`, system: '工作台', accepted: true, at: ts, message: '动作已记录，未直接写入生产系统' }
  }
  timeline.push({ ts, actor: '受控写入适配器', action: '读取回执', note: `${receipt.system} 回执 ${receipt.receiptNo}；${receipt.message}` })

  updateRow(db, 'approvals', row.id, {
    status: 'done',
    decided_by: actor.id,
    decision_note: note,
    receipt_json: toJson(receipt),
    timeline_json: toJson(timeline),
    updated_at: ts
  })
  if (row.task_id) {
    const task = one(db, 'SELECT * FROM tasks WHERE id = ?', row.task_id)
    if (task) {
      const summary = `${task.result_summary || ''}${task.result_summary ? ' ' : ''}审批 ${row.code} 已通过，回执 ${receipt.receiptNo}（${receipt.system}）。`.trim()
      updateRow(db, 'tasks', task.id, { status: 'completed', stage: '已闭环', result_summary: summary, updated_at: ts })
    }
  }
  appendAudit(db, { actor, action: 'approval.approve', targetType: 'approval', targetId: row.id, detail: { code: row.code, receipt, workOrderId } })
  return { approval: hydrateApproval(one(db, 'SELECT * FROM approvals WHERE id = ?', row.id)), workOrderId }
}

export function listApprovals(db, { status } = {}) {
  const list = status ? rows(db, 'SELECT * FROM approvals WHERE status = ? ORDER BY created_at DESC', status) : rows(db, 'SELECT * FROM approvals ORDER BY created_at DESC')
  return list.map(hydrateApproval)
}
