import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Input, Segmented, Select } from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector } from '../store'
import { PageHeader, Loading, ErrorBox, EmptyHint } from '../components/common'
import TaskCard from '../components/TaskCard'

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待执行' },
  { key: 'awaiting_approval', label: '待审批' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' },
  { key: 'failed', label: '执行失败' }
]

export default function TasksPage() {
  const navigate = useNavigate()
  const refreshTick = useAppSelector((s) => s.session.refreshTick)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('all')
  const [scenarioKey, setScenarioKey] = useState<string>('')
  const [q, setQ] = useState('')
  const [apps, setApps] = useState<any[]>([])

  const load = () => {
    setLoading(true)
    setError('')
    api
      .get('/tasks', { status: status === 'all' ? undefined : status, scenarioKey: scenarioKey || undefined, q: q || undefined })
      .then((res) => setData(res))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [status, scenarioKey, q, refreshTick])

  useEffect(() => {
    api.get('/apps').then((res) => setApps(res.apps || [])).catch(() => undefined)
  }, [])

  const byStatus = data?.byStatus || {}
  const totalAll = Object.values(byStatus).reduce((s: number, v: any) => s + Number(v || 0), 0)

  return (
    <div className="page-wrap">
      <PageHeader
        title="任务与对话"
        description="任务单是唯一可执行、可审计、可复用的工作对象；对话只是任务的一种交互形态。任务状态机：草稿 → 待执行 → 执行中 → 待审批 / 已完成（或已取消 / 失败）。"
        extra={
          <>
            <Button icon={<ReloadOutlined />} onClick={load}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/tasks/new')}>
              新建任务单
            </Button>
          </>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
        <Segmented
          value={status}
          onChange={(v) => setStatus(String(v))}
          options={STATUS_TABS.map((t) => ({
            value: t.key,
            label: t.key === 'all' ? `${t.label}（${totalAll}）` : `${t.label}（${byStatus[t.key] || 0}）`
          }))}
        />
        <Select
          style={{ width: 190 }}
          value={scenarioKey || undefined}
          allowClear
          placeholder="全部场景"
          onChange={(v) => setScenarioKey(v || '')}
          options={apps.map((a: any) => ({ label: `${a.name}（${a.priority}）`, value: a.key }))}
        />
        <Input.Search
          style={{ width: 240 }}
          placeholder="搜索任务编号 / 标题 / 场景"
          allowClear
          onSearch={(v) => setQ(v)}
        />
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : data?.tasks?.length ? (
        <div className="wb-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {data.tasks.map((t: any) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>
      ) : (
        <div className="wb-card">
          <EmptyHint
            text="没有符合条件的任务单"
            extra={
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/tasks/new')}>
                新建任务单
              </Button>
            }
          />
        </div>
      )}
    </div>
  )
}
