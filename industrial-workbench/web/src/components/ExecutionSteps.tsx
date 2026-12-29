import React from 'react'
import { Tag } from 'antd'
import { CheckCircleFilled, ClockCircleOutlined } from '@ant-design/icons'

export function StepsList({ steps }: { steps?: any[] }) {
  if (!steps || !steps.length) return null
  return (
    <div>
      {steps.map((s, i) => (
        <div className="wb-step-row" key={`${s.tool || s.name}-${i}`}>
          <div className="wb-step-index">{i + 1}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {s.name} <Tag style={{ marginInlineStart: 4, fontSize: 11 }}>{s.tool}</Tag>
              </div>
              <div className="wb-subtle wb-flex" style={{ gap: 4 }}>
                {s.durationMs ? <span>{s.durationMs}ms</span> : null}
                <CheckCircleFilled style={{ color: '#3CAD87' }} />
              </div>
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {s.output}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

const EVENT_ICON: Record<string, string> = {
  'task.start': '启动',
  'model.route': '模型路由',
  'context.assemble': '上下文装配',
  'tool.call': '工具执行',
  validation: '结果校验',
  delivery: '交付与审批',
  'approval.create': '提交审批',
  'task.complete': '任务完成',
  'task.awaiting_approval': '等待审批',
  'task.error': '执行失败'
}

export function RunTimeline({ events }: { events?: any[] }) {
  if (!events || !events.length) return <div className="wb-subtle">暂无执行事件</div>
  return (
    <div className="wb-stack" style={{ gap: 0 }}>
      {events.map((e, i) => (
        <div key={e.seq || i} className="wb-step-row">
          <div style={{ width: 22, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
            {i === events.length - 1 ? <CheckCircleFilled style={{ color: '#2A80E9', marginTop: 3 }} /> : <ClockCircleOutlined style={{ color: '#8fa4c2', marginTop: 3 }} />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13 }}>{e.title}</strong>
              <Tag style={{ fontSize: 11 }}>{EVENT_ICON[e.type] || e.type}</Tag>
              <span className="wb-subtle">{e.ts ? new Date(e.ts).toLocaleTimeString('zh-CN', { hour12: false }) : ''}</span>
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {e.detail}
            </div>
            {e.assertions ? (
              <div style={{ marginTop: 6 }}>
                {e.assertions.map((a: any, idx: number) => (
                  <div key={idx} style={{ fontSize: 12.5, color: 'var(--color-text-2)' }}>
                    <CheckCircleFilled style={{ color: a.passed ? '#3CAD87' : '#E45757', marginRight: 6 }} />
                    {a.name}：{a.note}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  )
}
