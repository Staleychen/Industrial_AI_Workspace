import React from 'react'
import { Tag, Spin, Empty, Button } from 'antd'
import type { ReactNode } from 'react'

export function PageHeader({ title, description, extra }: { title: ReactNode; description?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h2>{title}</h2>
        {description ? <div className="page-desc">{description}</div> : null}
      </div>
      {extra ? <div className="page-actions">{extra}</div> : null}
    </div>
  )
}

export function StatCard({
  title,
  value,
  suffix,
  hint,
  icon,
  color,
  onClick
}: {
  title: ReactNode
  value: ReactNode
  suffix?: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  color?: string
  onClick?: () => void
}) {
  return (
    <div className={`wb-card wb-hover-card ${onClick ? 'wb-clickable' : ''}`} onClick={onClick}>
      <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="wb-muted" style={{ fontSize: 12.5 }}>
            {title}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: color || 'var(--openwork-heading-color)', lineHeight: 1.35, marginTop: 4 }}>
            {value}
            {suffix ? <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-3)', marginLeft: 4 }}>{suffix}</span> : null}
          </div>
          {hint ? <div className="wb-subtle" style={{ marginTop: 4 }}>{hint}</div> : null}
        </div>
        {icon ? (
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: `${color || 'var(--primary)'}14`,
              color: color || 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              flexShrink: 0
            }}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </div>
  )
}

const STATUS_COLOR: Record<string, string> = {
  待执行: 'gold',
  pending: 'gold',
  执行中: 'processing',
  running: 'processing',
  待审批: 'orange',
  awaiting_approval: 'orange',
  已完成: 'green',
  completed: 'green',
  已取消: 'default',
  cancelled: 'default',
  执行失败: 'red',
  failed: 'red',
  草稿: 'default',
  draft: 'default',
  已通过: 'blue',
  approved: 'blue',
  已驳回: 'red',
  rejected: 'red',
  已过期: 'default',
  expired: 'default',
  done: 'green',
  executing: 'processing',
  已生成: 'blue',
  待签署: 'orange',
  待确认: 'orange',
  待作答: 'geekblue',
  已签署: 'green',
  已下发: 'green',
  已归档: 'default',
  未通过: 'red',
  正常: 'green',
  降级: 'orange',
  生效: 'green',
  '已过期（降级）': 'default',
  已发布: 'green',
  试运行: 'blue',
  灰度中: 'blue',
  评审中: 'orange',
  未开始: 'default'
}

const STATUS_LABEL: Record<string, string> = {
  pending: '待执行',
  running: '执行中',
  awaiting_approval: '待审批',
  completed: '已完成',
  cancelled: '已取消',
  failed: '执行失败',
  draft: '草稿',
  approved: '已通过',
  rejected: '已驳回',
  expired: '已过期',
  done: '已完成',
  executing: '执行中'
}

export function StatusTag({ status, color, kind }: { status?: string; color?: string; kind?: 'task' | 'approval' }) {
  if (!status) return null
  let label = STATUS_LABEL[status] || status
  if (kind === 'approval' && status === 'pending') label = '待审批'
  return (
    <Tag color={color || STATUS_COLOR[status] || 'blue'} style={{ marginInlineEnd: 0 }}>
      {label}
    </Tag>
  )
}

export function PriorityTag({ priority }: { priority?: string }) {
  if (!priority) return null
  const color = priority === 'P0' ? 'red' : priority === 'P1' ? 'orange' : 'default'
  return (
    <Tag color={color} style={{ marginInlineEnd: 0 }}>
      {priority}
    </Tag>
  )
}

export function LevelTag({ level }: { level?: string }) {
  if (!level) return null
  const color = level === 'L1' ? 'blue' : level === 'L2' ? 'purple' : 'volcano'
  const label = level === 'L1' ? 'L1 辅助' : level === 'L2' ? 'L2 分析' : level === 'L3' ? 'L3 闭环（受控）' : level
  return (
    <Tag color={color} style={{ marginInlineEnd: 0 }}>
      {label}
    </Tag>
  )
}

export function RiskTag({ risk }: { risk?: string }) {
  if (!risk) return null
  const color = risk === '高' ? 'red' : risk === '中' ? 'orange' : 'green'
  return (
    <Tag color={color} style={{ marginInlineEnd: 0 }}>
      风险：{risk}
    </Tag>
  )
}

export function Loading({ text = '加载中…' }: { text?: string }) {
  return (
    <div style={{ padding: 56, textAlign: 'center' }}>
      <Spin />
      <div className="wb-muted" style={{ marginTop: 12 }}>
        {text}
      </div>
    </div>
  )
}

export function EmptyHint({ text = '暂无数据', extra }: { text?: string; extra?: ReactNode }) {
  return (
    <div style={{ padding: '28px 12px', textAlign: 'center' }}>
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span className="wb-muted">{text}</span>} />
      {extra ? <div style={{ marginTop: 8 }}>{extra}</div> : null}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="wb-alert-strip" style={{ background: '#fff1f0', borderColor: '#ffccc7', color: '#a8071a' }}>
      <span>{message}</span>
      {onRetry ? (
        <Button size="small" type="link" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  )
}

export function KeyValue({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 8, fontSize: 13, padding: '3px 0' }}>
      <span className="wb-muted" style={{ minWidth: 78, flexShrink: 0 }}>
        {label}
      </span>
      <span style={{ color: 'var(--foreground)', wordBreak: 'break-word' }}>{value}</span>
    </div>
  )
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '-'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return String(iso)
  const diff = Date.now() - t
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  if (diff < 86400000 * 30) return `${Math.floor(diff / 86400000)} 天前`
  return formatDate(iso)
}

export function fmtPct(v?: number | null, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  return `${(Number(v) * 100).toFixed(digits)}%`
}

export function renderValue(v: any): React.ReactNode {
  if (v === null || v === undefined || v === '') return '-'
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join('、')
  return <span className="wb-mono">{JSON.stringify(v)}</span>
}
