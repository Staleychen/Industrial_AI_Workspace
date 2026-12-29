import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { useWorkspace } from '../../api/hooks'
import { Loading } from '../../components/common'
import TaskCard from '../../components/TaskCard'

export default function DesignApp() {
  const navigate = useNavigate()
  const { ws, loading, reload } = useWorkspace('design')
  const [query, setQuery] = useState('M-101 主轴承装配与测点布置')
  const [running, setRunning] = useState(false)

  if (loading && !ws) return <Loading />

  const analyze = async () => {
    if (!query.trim()) {
      message.warning('请输入检索主题')
      return
    }
    setRunning(true)
    try {
      const res = await api.post('/apps/design/analyze', { query })
      message.success('已生成设计检索与变更影响分析草稿（P2 观察储备）')
      reload()
      if (res.task?.id) navigate(`/tasks/${res.task.id}`)
    } catch (e: any) {
      message.error(e.message || '执行失败')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <Alert
        type="warning"
        showIcon
        message={<span style={{ fontSize: 13 }}>研发设计辅助为 P2 观察储备场景：长期价值大但知识密集、验证复杂。当前只做图纸/标准检索与变更影响分析草稿，不替代设计校核与 PLM 变更审批。</span>}
      />

      <div className="wb-card">
        <div className="wb-card-title">图纸 / 标准检索</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="输入检索主题，例如：M-101 主轴承装配与测点布置" />
          <Button type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={analyze}>
            检索并生成影响分析草稿
          </Button>
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">图纸与工艺文件（PLM 只读）</div>
          {(ws?.docs || []).map((d: any) => (
            <div key={d.id} style={{ padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
              <div className="wb-flex-between">
                <strong style={{ fontSize: 13 }}>{d.title}</strong>
                <span className="wb-flex">
                  <Tag color="blue" style={{ marginInlineEnd: 0 }}>{d.version}</Tag>
                  <span className="wb-subtle">{d.owner}</span>
                </span>
              </div>
              <div className="wb-muted" style={{ fontSize: 12.5 }}>{d.summary}</div>
            </div>
          ))}
        </div>
        <div className="wb-card">
          <div className="wb-card-title">最近任务</div>
          {(ws?.recentTasks || []).length ? (
            <div className="wb-stack">
              {ws.recentTasks.map((t: any) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          ) : (
            <div className="wb-muted">暂无任务。该场景处于观察储备阶段，建议先完成数据与知识可行性评估，再选择 1 个高频、低风险设计任务试点。</div>
          )}
        </div>
      </div>
    </div>
  )
}
