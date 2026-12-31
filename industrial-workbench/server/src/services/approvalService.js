import { one, rows, insertRow, updateRow, nowIso, uid, toJson, parseJson, withSavepoint } from '../db.js'
import { hydrateApproval } from './serialize.js'
import { appendAudit } from './audit.js'
import { insertMockResource } from './systemHub.js'
import { canApproveApproval } from './permissions.js'

export class HttpError extends Error {
  constructor(status, message, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

function nextWorkOrderCode(db, ts) {
  const year = String(ts).slice(0, 4)
  const codes = rows(db, 'SELECT code FROM work_orders WHERE code LIKE ?', `WO-${year}-%`).map((r) => Number(String(r.code).split('-').pop()) || 0)
  const next = Math.max(160, ...codes) + 1
  return `WO-${year}-${String(next).padStart(4, '0')}`
}

function uniqueMockKey(db, system, resource, base) {
  let key = String(base)
  let i = 2
  while (one(db, 'SELECT id FROM mock_resources WHERE system_code = ? AND resource = ? AND record_key = ?', system, resource, key)) {
    key = `${base}-R${i}`
    i += 1
  }
  return key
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
  const requester = requestedBy || actor.id || null
  if (idempotencyKey) {
    const existing = one(
      db,
      "SELECT * FROM approvals WHERE idempotency_key = ? AND COALESCE(requested_by, '') = COALESCE(?, '') AND status IN ('pending','approved','executing','done')",
      idempotencyKey,
      requester
    )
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
    requested_by: requester,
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

export function decideApproval(db, { id, decision, actor, note = '' }) {
  const row = one(db, 'SELECT * FROM approvals WHERE id = ? OR code = ?', id, id)
  if (!row) throw new HttpError(404, '审批单不存在')
  if (!['approve', 'reject'].includes(decision)) throw new HttpError(400, 'decision 必须为 approve 或 reject')
  if (!actor) throw new HttpError(401, '请先登录')
  if (row.requested_by && row.requested_by === actor.id) {
    throw new HttpError(403, '申请人不能审批自己提交的申请，请由其他具备权限的人员复核（职责分离）')
  }
  if (!canApproveApproval(actor, row)) {
    throw new HttpError(403, '当前账号缺少该动作的审批权限')
  }
  if (row.status !== 'pending') {
    if (row.status === 'done' && decision === 'approve') {
      return { approval: hydrateApproval(row), idempotent: true }
    }
    throw new HttpError(409, `审批单当前状态为「${row.status}」，不能重复处理`)
  }
  let taskRow = null
  if (row.task_id) {
    taskRow = one(db, 'SELECT * FROM tasks WHERE id = ?', row.task_id)
    if (!taskRow) throw new HttpError(409, '关联任务单不存在，无法处理审批')
    if (taskRow.status !== 'awaiting_approval') {
      throw new HttpError(409, `关联任务当前状态为「${taskRow.status}」，不能审批（仅待审批状态可处理）`)
    }
  }
  const ts = nowIso()
  const timeline = parseJson(row.timeline_json, [])

  if (decision === 'reject') {
    withSavepoint(db, () => {
      timeline.push({ ts, actor: actor.name || actor.id, action: '审批驳回', note: note || '审批人驳回' })
      updateRow(db, 'approvals', row.id, {
        status: 'rejected',
        decided_by: actor.id,
        decision_note: note,
        timeline_json: toJson(timeline),
        updated_at: ts
      })
      if (taskRow) {
        const otherPending = rows(db, "SELECT * FROM approvals WHERE task_id = ? AND id <> ? AND status = 'pending'", taskRow.id, row.id)
        otherPending.forEach((ap) => {
          const tl = parseJson(ap.timeline_json, [])
          tl.push({ ts, actor: '系统', action: '审批作废', note: `关联审批 ${row.code} 已驳回，待任务修订后重新提交` })
          updateRow(db, 'approvals', ap.id, { status: 'expired', timeline_json: toJson(tl), updated_at: ts })
        })
        const summary = `${taskRow.result_summary || ''}${taskRow.result_summary ? ' ' : ''}审批 ${row.code} 已驳回（${note || '待修订'}）。`.trim()
        updateRow(db, 'tasks', taskRow.id, { status: 'pending', stage: '已驳回（待修订）', result_summary: summary, updated_at: ts })
        rows(db, "SELECT * FROM artifacts WHERE task_id = ? AND type = 'work_order_draft'", taskRow.id).forEach((a) => {
          updateRow(db, 'artifacts', a.id, { status: '已驳回', updated_at: ts })
        })
      }
      appendAudit(db, { actor, action: 'approval.reject', targetType: 'approval', targetId: row.id, detail: { code: row.code, note } })
    }, 'approval_reject')
    return { approval: hydrateApproval(one(db, 'SELECT * FROM approvals WHERE id = ?', row.id)) }
  }

  // 审批通过 → 仿真/执行 → 回执（事务保证审批、写入、回执与任务状态一致）
  timeline.push({ ts, actor: actor.name || actor.id, action: '审批通过', note: note || '核对无误，同意执行' })
  let receipt = null
  let workOrderId = null
  const preview = parseJson(row.preview_json, {})
  const fields = preview.fields || {}

  withSavepoint(db, () => {
    if (row.action_type === 'write_work_order') {
      timeline.push({ ts, actor: '受控写入适配器（CMMS）', action: '执行受控写入', note: `幂等键 ${row.idempotency_key || '-'}；写入前二次校验设备编码与权限边界` })
      const existingWo = row.idempotency_key
        ? one(db, 'SELECT * FROM work_orders WHERE idempotency_key = ?', row.idempotency_key)
        : one(db, 'SELECT * FROM work_orders WHERE approval_id = ?', row.id)
      const equipmentCode = String(fields.equipment || 'M-101').trim().slice(0, 64)
      if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(equipmentCode)) {
        throw new HttpError(409, `设备编码校验失败：${equipmentCode || '-'} 格式非法，已回滚工单写入`)
      }
      const equipment = one(db, 'SELECT * FROM equipment WHERE code = ?', equipmentCode)
      if (!equipment) {
        throw new HttpError(409, `设备编码校验失败：${equipmentCode} 不存在，已回滚工单写入，请核对后重新提交审批`)
      }
      const receiptNo = `CMMS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${row.code.split('-').pop()}`
      if (existingWo) {
        workOrderId = existingWo.id
        receipt = {
          receiptNo,
          system: 'CMMS',
          accepted: true,
          at: ts,
          externalId: existingWo.code,
          message: '工单已存在（幂等命中），未重复创建',
          readBack: { equipment: equipment?.code || equipmentCode, title: existingWo.title, status: existingWo.status }
        }
      } else {
        const externalId = nextWorkOrderCode(db, ts)
        receipt = {
          receiptNo,
          system: 'CMMS',
          accepted: true,
          at: ts,
          externalId,
          message: '工单已创建并进入待派工状态',
          readBack: { equipment: equipment?.code || equipmentCode, title: fields.title || row.title, status: '待派工' }
        }
        workOrderId = uid('wo')
        insertRow(db, 'work_orders', {
          id: workOrderId,
          code: externalId,
          equipment_id: equipment?.id || 'eq_m101',
          title: fields.title || row.title,
          type: fields.type || '维修工单',
          status: '待派工',
          priority: fields.priority || '中',
          assignee: actor.name || '设备工程师',
          created_at: ts,
          source_task_id: row.task_id,
          approval_id: row.id,
          idempotency_key: row.idempotency_key,
          detail_json: toJson({ fromApproval: row.code, parts: fields.parts || [], estimatedHours: fields.estimatedHours || null, receiptNo })
        })
        insertMockResource(db, 'conn_cmms', 'work_orders', externalId, {
          code: externalId,
          equipment_code: equipment?.code || equipmentCode,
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
      const receiptNo = `QMS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${row.code.split('-').pop()}`
      receipt = { receiptNo, system: 'QMS', accepted: true, at: ts, message: '纠正措施单已创建' }
      if (fields.resource === 'capas' && fields.capa_no) {
        const capaKey = uniqueMockKey(db, 'conn_qms', 'capas', String(fields.capa_no).trim())
        const capaData = {
          capa_no: capaKey,
          source: fields.source || '综合调度',
          issue: fields.issue || row.title,
          action: fields.action || '',
          owner: fields.owner || '陈思雨',
          due_date: fields.due_date || '',
          status: fields.status || '执行中',
          verify_result: fields.verify_result || '待验证',
          linked_ref: fields.linked_ref || ''
        }
        insertMockResource(db, 'conn_qms', 'capas', capaKey, capaData)
        receipt.externalId = capaKey
        receipt.message = `纠正措施单 ${capaKey} 已创建`
        receipt.readBack = { capa_no: capaKey, status: capaData.status, owner: capaData.owner }
      }
    } else {
      receipt = { receiptNo: `SYS-ACK-${ts.slice(0, 10).replace(/-/g, '')}-${row.code.split('-').pop()}`, system: '工作台', accepted: true, at: ts, message: '动作已记录，未直接写入生产系统' }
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
    if (taskRow) {
      const summary = `${taskRow.result_summary || ''}${taskRow.result_summary ? ' ' : ''}审批 ${row.code} 已通过，回执 ${receipt.receiptNo}（${receipt.system}）。`.trim()
      updateRow(db, 'tasks', taskRow.id, { status: 'completed', stage: '已闭环', result_summary: summary, updated_at: ts })
    }
    appendAudit(db, { actor, action: 'approval.approve', targetType: 'approval', targetId: row.id, detail: { code: row.code, receipt, workOrderId } })
  }, 'approval_approve')
  return { approval: hydrateApproval(one(db, 'SELECT * FROM approvals WHERE id = ?', row.id)), workOrderId }
}

export function listApprovals(db, { status, taskId } = {}) {
  const where = []
  const params = []
  if (status) {
    where.push('status = ?')
    params.push(status)
  }
  if (taskId) {
    where.push('task_id = ?')
    params.push(taskId)
  }
  const sql = `SELECT * FROM approvals ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC`
  return rows(db, sql, ...params).map(hydrateApproval)
}
