import React, { useEffect, useState } from 'react'
import { Button, Segmented, Steps } from 'antd'
import { message } from '../utils/feedback'
import { ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector, useAppDispatch, bumpRefresh } from '../store'
import { PageHeader, Loading, ErrorBox, EmptyHint } from '../components/common'
import ApprovalCard from '../components/ApprovalCard'

const STATUS_OPTIONS = [
  { value: 'pending', label: '待审批' },
  { value: 'done', label: '已完成' },
  { value: 'rejected', label: '已驳回' },
  { value: '', label: '全部' }
]

export default function ApprovalsPage() {
  const user = useAppSelector((s) => s.session.user)
  const dispatch = useAppDispatch()
  const refreshTick = useAppSelector((s) => s.session.refreshTick)
  const [status, setStatus] = useState('pending')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    api
      .get('/approvals', { status: status || undefined })
      .then((res) => setData(res))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [status, refreshTick])

  const counts = data?.counts || {}
  const total = Object.values(counts).reduce((s: number, v: any) => s + Number(v || 0), 0)

  return (
    <div className="page-wrap">
      <PageHeader
        title="审批中心"
        description="所有写操作遵循“建议—仿真—审批—执行—回执”：AI 只生成结构化草案，系统做约束校验与影响预览，人确认后执行并回读回执；幂等键防重复提交，失败先核实。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16 }}>
        <Steps
          size="small"
          current={1}
          items={[
            { title: '建议', description: 'AI 生成结构化草案' },
            { title: '仿真 / 影响预览', description: '约束校验 + 影响范围 + 可回滚' },
            { title: '人工审批', description: '按角色授权，二次确认' },
            { title: '受控执行', description: '幂等键 + 回读校验' },
            { title: '回执', description: '业务系统回执归档审计' }
          ]}
        />
      </div>

      <div className="wb-flex-between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <Segmented
          value={status}
          onChange={(v) => setStatus(String(v))}
          options={STATUS_OPTIONS.map((o) => ({
            value: o.value,
            label: o.value === '' ? `全部（${total}）` : `${o.label}（${counts[o.value] || 0}）`
          }))}
        />
        <span className="wb-subtle">当前身份：{user?.name}（{user?.roleName}）</span>
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : data?.approvals?.length ? (
        <div className="wb-stack" style={{ gap: 14 }}>
          {data.approvals.map((ap: any) => (
            <ApprovalCard
              key={ap.id}
              approval={ap}
              user={user}
              defaultOpen={ap.status === 'pending'}
              onChanged={() => {
                dispatch(bumpRefresh())
                load()
              }}
            />
          ))}
        </div>
      ) : (
        <div className="wb-card">
          <EmptyHint text={status === 'pending' ? '当前没有待审批的写操作' : '没有符合条件的审批记录'} />
        </div>
      )}
    </div>
  )
}
