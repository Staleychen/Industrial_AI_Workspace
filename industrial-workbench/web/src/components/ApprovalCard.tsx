import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Modal, Tag, Steps } from 'antd'
import { message } from '../utils/feedback'
import { CheckOutlined, CloseOutlined, SafetyOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { RiskTag, StatusTag, formatDateTime, renderValue } from './common'

export function canApprove(approval: any, user: any): boolean {
  if (!user || !approval) return false
  // 职责分离：申请人不能审批自己提交的申请
  if (approval.requestedBy && user.id && approval.requestedBy === user.id) return false
  const perms: string[] = Array.isArray(user.permissions) ? user.permissions : []
  if (perms.includes('*') || perms.includes('approvals:approve_all')) return true
  const role = approval.approverRole
  const action = approval.actionType
  let required = ''
  if (role === 'equipment' || action === 'write_work_order') required = 'approvals:approve_work_order'
  else if (role === 'quality' || action === 'write_qms_action') required = 'approvals:approve_quality'
  else if (role === 'process' || action === 'process_change') required = 'approvals:approve_process'
  else if (role) required = `approvals:approve_${role}`
  return Boolean(required && perms.includes(required))
}

const ROLE_LABEL: Record<string, string> = {
  equipment: '设备工程师 / 设备主管',
  quality: '质量工程师 / 质量经理',
  process: '工艺工程师 / 工艺主管',
  manager: '厂长 / 经营层',
  itot: 'IT/OT 与数据团队',
  operator: '班组长',
  planning: '计划主管'
}

export default function ApprovalCard({
  approval,
  user,
  onChanged,
  defaultOpen = false
}: {
  approval: any
  user?: any
  onChanged?: () => void
  defaultOpen?: boolean
}) {
  const navigate = useNavigate()
  const [modalOpen, setModalOpen] = useState(false)
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [detailOpen, setDetailOpen] = useState(defaultOpen)

  const isPending = approval.status === 'pending'
  const allowed = isPending && canApprove(approval, user)
  const preview = approval.preview || {}
  const impact = approval.impact || {}

  const submit = async () => {
    setSubmitting(true)
    try {
      await api.post(`/approvals/${approval.id}/decide`, { decision, note })
      message.success(decision === 'approve' ? '审批通过，已执行受控写入并返回回执' : '已驳回')
      setModalOpen(false)
      onChanged?.()
    } catch (e: any) {
      message.error(e.message || '审批失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="wb-card" style={{ padding: 16 }}>
      <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <SafetyOutlined style={{ color: '#f3ad48' }} />
            <strong style={{ fontSize: 14.5 }}>{approval.title}</strong>
          </div>
          <div className="wb-subtle" style={{ marginTop: 3 }}>
            {approval.code} · {approval.requestedByName || approval.requestedBy || '系统'} 发起 · {formatDateTime(approval.createdAt)}
            {approval.taskCode ? ` · 关联任务 ${approval.taskCode}` : ''}
          </div>
        </div>
        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
          <RiskTag risk={approval.riskLevel} />
          <StatusTag status={approval.status} kind="approval" />
          <Button size="small" type="link" onClick={() => setDetailOpen((v) => !v)}>
            {detailOpen ? '收起' : '展开详情'}
          </Button>
        </div>
      </div>

      <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <Tag>动作：{approval.actionType}</Tag>
        <Tag>审批角色：{ROLE_LABEL[approval.approverRole] || approval.approverRole}</Tag>
        {approval.decidedBy ? <Tag>处理人：{approval.decidedBy}</Tag> : null}
        {approval.idempotencyKey ? <Tag color="blue">幂等键：{approval.idempotencyKey}</Tag> : null}
      </div>

      {isPending ? (
        <div className="wb-info-strip" style={{ marginTop: 10 }}>
          写操作不会自动执行：AI 仅生成结构化草案，由系统做约束校验与影响预览；人工确认后执行并回读回执。失败先核实，不重复提交。
        </div>
      ) : null}

      {approval.status === 'done' && approval.receipt ? (
        <Alert
          style={{ marginTop: 10 }}
          type="success"
          showIcon
          message={
            <span style={{ fontSize: 13 }}>
              已完成 · {approval.receipt.system} 回执 <strong>{approval.receipt.receiptNo}</strong> · {approval.receipt.message || '已受理'}
            </span>
          }
          description={
            approval.receipt.readBack ? (
              <span className="wb-muted" style={{ fontSize: 12.5 }}>
                回读校验：{JSON.stringify(approval.receipt.readBack)}
              </span>
            ) : undefined
          }
        />
      ) : null}

      {approval.status === 'rejected' && approval.decisionNote ? (
        <Alert style={{ marginTop: 10 }} type="error" showIcon message={<span style={{ fontSize: 13 }}>驳回意见：{approval.decisionNote}</span>} />
      ) : null}

      {detailOpen ? (
        <>
          <div className="wb-grid wb-grid-2" style={{ marginTop: 12 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>动作预览（将写入的目标系统与字段）</div>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#fbfcfe', fontSize: 12.5 }}>
                <div className="wb-muted" style={{ marginBottom: 4 }}>
                  {preview.system} · {preview.action} {preview.method ? `· ${preview.method}` : ''}
                </div>
                {preview.fields
                  ? Object.entries(preview.fields).map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                        <span className="wb-subtle" style={{ minWidth: 96 }}>
                          {k}
                        </span>
                        <span style={{ wordBreak: 'break-word' }}>{renderValue(v)}</span>
                      </div>
                    ))
                  : Object.entries(preview)
                      .filter(([k]) => !['system', 'action', 'method'].includes(k))
                      .map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                          <span className="wb-subtle" style={{ minWidth: 96 }}>
                            {k}
                          </span>
                          <span>{renderValue(v)}</span>
                        </div>
                      ))}
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>影响预览</div>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: '#fbfcfe', fontSize: 12.5 }}>
                {Object.entries(impact).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                    <span className="wb-subtle" style={{ minWidth: 96 }}>
                      {k}
                    </span>
                    <span>{renderValue(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {approval.timeline?.length ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>审批与执行时间线</div>
              <Steps
                direction="vertical"
                size="small"
                current={approval.timeline.length - 1}
                items={approval.timeline.map((t: any) => ({
                  title: `${t.action} · ${t.actor}`,
                  description: <span className="wb-muted">{t.note}（{formatDateTime(t.ts)}）</span>
                }))}
              />
            </div>
          ) : null}
        </>
      ) : null}

      <div className="wb-flex" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        {approval.taskId ? (
          <Button size="small" type="link" onClick={() => navigate(`/tasks/${approval.taskId}`)}>
            查看关联任务
          </Button>
        ) : null}
        {isPending && allowed ? (
          <>
            <Button
              size="small"
              danger
              icon={<CloseOutlined />}
              onClick={() => {
                setDecision('reject')
                setNote('')
                setModalOpen(true)
              }}
            >
              驳回
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<CheckOutlined />}
              onClick={() => {
                setDecision('approve')
                setNote('')
                setModalOpen(true)
              }}
            >
              核对并执行
            </Button>
          </>
        ) : isPending ? (
          <span className="wb-subtle">
            {approval.requestedBy && user?.id === approval.requestedBy
              ? '申请人不能审批本人提交的申请（职责分离），请由其他具备权限的人员复核'
              : `当前账号（${user?.name || user?.roleName || '-'}）缺少该动作的审批权限，需由 ${ROLE_LABEL[approval.approverRole] || approval.approverRole} 或具备审批权限的管理人员处理`}
          </span>
        ) : null}
      </div>

      <Modal
        open={modalOpen}
        title={decision === 'approve' ? '核对并执行：二次确认' : '驳回审批'}
        onCancel={() => setModalOpen(false)}
        onOk={submit}
        confirmLoading={submitting}
        okText={decision === 'approve' ? '确认执行并取回执' : '确认驳回'}
        okButtonProps={{ danger: decision === 'reject' }}
      >
        {decision === 'approve' ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 10 }}
            message="执行前核对"
            description="请核对目标系统、设备/批次与影响预览。确认后将写入目标系统并返回回执；如失败请先核实回执状态，勿重复提交（幂等键已启用）。"
          />
        ) : null}
        <div style={{ marginBottom: 6 }} className="wb-muted">
          {decision === 'approve' ? '审批意见（可选）' : '驳回原因'}
        </div>
        <Input.TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision === 'approve' ? '例如：核对无误，同意执行' : '请填写驳回原因'} />
      </Modal>
    </div>
  )
}
