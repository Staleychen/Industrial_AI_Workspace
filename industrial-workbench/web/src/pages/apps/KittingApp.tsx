import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Table, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { useWorkspace } from '../../api/hooks'
import { Loading, StatCard, RiskTag } from '../../components/common'
import ArtifactList from '../../components/ArtifactList'

export default function KittingApp() {
  const navigate = useNavigate()
  const { ws, loading, reload } = useWorkspace('kitting')
  const [running, setRunning] = useState(false)
  const analysis = ws?.analysis || {}
  const metrics = analysis.metrics || {}

  if (loading && !ws) return <Loading />

  const analyze = async () => {
    setRunning(true)
    try {
      const res = await api.post('/apps/kitting/analyze', {})
      message.success('已生成齐套跟单报告')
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
      <div className="wb-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={analyze}>
          AI 生成齐套跟单报告
        </Button>
        <span className="wb-subtle">缺口、覆盖率与延误天数由程序计算；到货日期以采购回执为准；替代料与交期调整须计划/采购人工确认。</span>
      </div>

      <div className="wb-grid wb-grid-4">
        <StatCard title="在制订单" value={metrics.total ?? '-'} suffix="个" />
        <StatCard title="齐套订单" value={metrics.kitted ?? '-'} suffix="个" color="#3CAD87" />
        <StatCard title="缺料订单" value={metrics.shortage ?? '-'} suffix="个" color="#F3AD48" />
        <StatCard title="高风险订单" value={metrics.highRisk ?? '-'} suffix="个" color="#E45757" />
      </div>

      <Alert type={metrics.highRisk ? 'warning' : 'info'} showIcon message={<span style={{ fontSize: 13 }}>{analysis.summary}</span>} />

      <div className="wb-card">
        <div className="wb-card-title">
          <span>订单齐套明细</span>
          <span className="wb-subtle">展开查看物料缺口与到货计划</span>
        </div>
        <Table
          size="small"
          pagination={false}
          rowKey="order_no"
          dataSource={analysis.rows || []}
          expandable={{
            expandedRowRender: (row: any) => (
              <Table
                size="small"
                pagination={false}
                rowKey="material"
                dataSource={row.kits || []}
                columns={[
                  { title: '物料', dataIndex: 'material' },
                  { title: '需求', render: (_: any, k: any) => `${k.required} ${k.unit || ''}` },
                  { title: '可用', render: (_: any, k: any) => `${k.available} ${k.unit || ''}` },
                  { title: '缺口', dataIndex: 'shortage', render: (v: number) => (v > 0 ? <Tag color="red" style={{ marginInlineEnd: 0 }}>{v}</Tag> : <Tag color="green" style={{ marginInlineEnd: 0 }}>0</Tag>) },
                  { title: '覆盖率', dataIndex: 'coverage', render: (v: number) => `${Math.round(v * 100)}%` },
                  { title: '供应商', dataIndex: 'supplier' },
                  { title: '预计到货', dataIndex: 'eta', render: (v: string) => v || '未确认' },
                  { title: '延迟', dataIndex: 'delayDays', render: (v: number) => (v > 0 ? <Tag color="red" style={{ marginInlineEnd: 0 }}>{v} 天</Tag> : '-') }
                ]}
              />
            )
          }}
          columns={[
            { title: '订单号', dataIndex: 'order_no', width: 150 },
            { title: '产品', dataIndex: 'product' },
            { title: '数量', dataIndex: 'qty', width: 70 },
            { title: '需求日期', dataIndex: 'required_date', width: 100 },
            { title: '齐套状态', dataIndex: 'status', width: 84, render: (v: string) => <Tag color={v === '齐套' ? 'green' : 'orange'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
            { title: '风险', dataIndex: 'risk', width: 70, render: (v: string) => <RiskTag risk={v} /> },
            { title: '最大延迟', dataIndex: 'worstDelayDays', width: 80, render: (v: number) => (v > 0 ? `${v} 天` : '-') }
          ]}
        />
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">跟单动作建议</div>
          {(analysis.followUps || []).length ? (
            (analysis.followUps || []).map((f: any, i: number) => (
              <div key={i} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                <strong>
                  {f.orderNo} · {f.material}
                </strong>
                <span className="wb-muted">（缺口 {f.shortage}，供应商 {f.supplier}，到货 {f.eta || '未确认'}）</span>
                <div className="wb-muted" style={{ fontSize: 12.5 }}>{f.action}</div>
              </div>
            ))
          ) : (
            <div className="wb-muted">当前无缺料跟单动作</div>
          )}
        </div>
        <div className="wb-card">
          <div className="wb-card-title">齐套跟单交付物</div>
          <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无齐套报告" />
        </div>
      </div>
    </div>
  )
}
