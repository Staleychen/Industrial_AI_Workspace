import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Select, Table, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { useWorkspace } from '../../api/hooks'
import { Loading, StatCard, StatusTag, formatDateTime } from '../../components/common'
import ArtifactList from '../../components/ArtifactList'
import TaskCard from '../../components/TaskCard'

function computeDeviations(params: any) {
  const actual = params?.actual || {}
  const standard = params?.standard || {}
  return Object.keys(actual).map((k) => {
    const a = Number(actual[k])
    const s = standard[k] || {}
    const target = Number(s.target ?? s.value ?? s)
    const min = Number(s.min ?? NaN)
    const max = Number(s.max ?? NaN)
    const outOfRange = (Number.isFinite(min) && a < min) || (Number.isFinite(max) && a > max)
    const deviationPct = Number.isFinite(target) && target !== 0 ? Math.round(((a - target) / target) * 1000) / 10 : 0
    return {
      param: k,
      actual: a,
      target: Number.isFinite(target) ? target : null,
      range: Number.isFinite(min) && Number.isFinite(max) ? `${min} ~ ${max}` : '-',
      deviationPct,
      outOfRange
    }
  })
}

export default function QualityApp() {
  const navigate = useNavigate()
  const { ws, loading, reload } = useWorkspace('quality')
  const defects = ws?.defects || []
  const [defectId, setDefectId] = useState('qd-1')
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!loading && ws && !defects.some((d: any) => d.id === defectId) && defects.length) {
      setDefectId(defects[0].id)
    }
  }, [ws, loading])

  const defect = useMemo(() => defects.find((d: any) => d.id === defectId) || defects[0], [defects, defectId])
  const deviations = useMemo(() => computeDeviations(defect?.params), [defect])
  const complaint = (ws?.complaints || []).find((c: any) => c.batch_no === defect?.batch_no)
  const batch = (ws?.batches || []).find((b: any) => b.batch_no === defect?.batch_no)

  if (loading && !ws) return <Loading />

  const analyze = async () => {
    if (!defect) return
    setRunning(true)
    try {
      const res = await api.post('/apps/quality/analyze', { defectId: defect.id })
      message.success('8D 分析完成，已生成 8D 报告草案')
      reload()
      if (res.task?.id) navigate(`/tasks/${res.task.id}`)
    } catch (e: any) {
      message.error(e.message || '分析失败')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-grid wb-grid-4">
        <StatCard title="缺陷记录" value={defects.length} suffix="条" icon={<SafetyCertificateOutlined />} hint={`严重（高）${defects.filter((d: any) => d.severity === '高').length} 条`} />
        <StatCard title="处理中缺陷" value={defects.filter((d: any) => d.status === '处理中').length} suffix="条" color="#F3AD48" />
        <StatCard title="客诉" value={(ws?.complaints || []).length} suffix="条" color="#E45757" hint="与批次自动关联" />
        <StatCard title="8D 报告" value={(ws?.artifacts || []).length} suffix="份" color="#3CAD87" hint="待签署 / 已签署" />
      </div>

      <div className="wb-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong>选择缺陷记录：</strong>
        <Select
          style={{ width: 360 }}
          value={defect?.id}
          onChange={setDefectId}
          options={defects.map((d: any) => ({ value: d.id, label: `${d.code} · ${d.batch_no} · ${d.defect_type} × ${d.qty}` }))}
        />
        <Button type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={analyze}>
          AI 分析并生成 8D 草案
        </Button>
        <span className="wb-subtle">偏差与超范围由程序计算；根因须质量工程师确认，质量放行由人签。</span>
      </div>

      {defect ? (
        <div className="wb-grid" style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <div className="wb-stack" style={{ gap: 16 }}>
            <div className="wb-card">
              <div className="wb-card-title">
                <span>
                  当前缺陷：{defect.code} · {defect.defect_type}
                </span>
                <div className="wb-flex">
                  <Tag color={defect.severity === '高' ? 'red' : defect.severity === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>
                    {defect.severity}严重度
                  </Tag>
                  <StatusTag status={defect.status === '处理中' ? '待执行' : '已完成'} />
                </div>
              </div>
              <div className="wb-grid wb-grid-3" style={{ gap: 10, marginBottom: 10 }}>
                <div>
                  <div className="wb-subtle">批次</div>
                  <div>{defect.batch_no}</div>
                </div>
                <div>
                  <div className="wb-subtle">产品</div>
                  <div>{defect.product}</div>
                </div>
                <div>
                  <div className="wb-subtle">数量</div>
                  <div>{defect.qty} 件</div>
                </div>
                <div>
                  <div className="wb-subtle">发现工位</div>
                  <div>{defect.station}</div>
                </div>
                <div>
                  <div className="wb-subtle">发现时间</div>
                  <div>{defect.found_at}</div>
                </div>
                <div>
                  <div className="wb-subtle">批次一次通过率</div>
                  <div>{batch ? `${(batch.fpy * 100).toFixed(1)}%` : '-'}</div>
                </div>
              </div>
              <div className="wb-muted" style={{ fontSize: 13 }}>
                {defect.description}
              </div>
              {complaint ? (
                <div className="wb-alert-strip" style={{ marginTop: 10 }}>
                  关联客诉 <strong>{complaint.code}</strong> · {complaint.customer}：{complaint.symptom}（{complaint.occurred_at}）
                </div>
              ) : null}
            </div>

            <div className="wb-card">
              <div className="wb-card-title">
                <span>过程参数偏差（确定性程序计算）</span>
                <span className="wb-subtle">标准窗口来自《烧结工序工艺操作规程 v2.1》</span>
              </div>
              <Table
                size="small"
                pagination={false}
                rowKey="param"
                dataSource={deviations}
                columns={[
                  { title: '过程参数', dataIndex: 'param' },
                  { title: '实际值', dataIndex: 'actual' },
                  { title: '目标', dataIndex: 'target' },
                  { title: '标准窗口', dataIndex: 'range' },
                  { title: '偏差', dataIndex: 'deviationPct', render: (v: number) => `${v > 0 ? '+' : ''}${v}%` },
                  {
                    title: '判定',
                    dataIndex: 'outOfRange',
                    render: (v: boolean) => (v ? <Tag color="red" style={{ marginInlineEnd: 0 }}>超出标准范围</Tag> : <Tag color="green" style={{ marginInlineEnd: 0 }}>范围内</Tag>)
                  }
                ]}
              />
              {deviations.some((d: any) => d.outOfRange) ? (
                <Alert
                  style={{ marginTop: 10 }}
                  type="warning"
                  showIcon
                  message={
                    <span style={{ fontSize: 12.5 }}>
                      超范围参数：{deviations.filter((d: any) => d.outOfRange).map((d: any) => `${d.param}（偏差 ${d.deviationPct}%）`).join('、')}
                    </span>
                  }
                />
              ) : null}
            </div>
          </div>

          <div className="wb-stack" style={{ gap: 16 }}>
            <div className="wb-card">
              <div className="wb-card-title">
                <span>8D 交付物</span>
                <span className="wb-subtle">待签署需质量工程师签字</span>
              </div>
              <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无 8D 报告，点击上方按钮生成" />
            </div>
            <div className="wb-card">
              <div className="wb-card-title">批次参数追溯</div>
              <Table
                size="small"
                pagination={false}
                rowKey="batch_no"
                dataSource={ws?.batches || []}
                columns={[
                  { title: '批次', dataIndex: 'batch_no' },
                  { title: '一次通过率', dataIndex: 'fpy', render: (v: number) => `${(v * 100).toFixed(1)}%` },
                  { title: '烧结温度', render: (_: any, r: any) => `${r.params?.烧结温度 ?? '-'} ℃` },
                  { title: '冷却速率', render: (_: any, r: any) => `${r.params?.冷却速率 ?? '-'} ℃/min` }
                ]}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">全部缺陷记录</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={defects}
            onRow={(r: any) => ({ onClick: () => setDefectId(r.id), style: { cursor: 'pointer', background: r.id === defect?.id ? '#f0f7ff' : undefined } })}
            columns={[
              { title: '编号', dataIndex: 'code', width: 130 },
              { title: '批次', dataIndex: 'batch_no', width: 96 },
              { title: '缺陷类型', dataIndex: 'defect_type', width: 88 },
              { title: '数量', dataIndex: 'qty', width: 56 },
              { title: '严重度', dataIndex: 'severity', width: 64, render: (v: string) => <Tag color={v === '高' ? 'red' : v === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
              { title: '状态', dataIndex: 'status', width: 72 }
            ]}
          />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">客诉记录</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={ws?.complaints || []}
            columns={[
              { title: '客诉编号', dataIndex: 'code', width: 110 },
              { title: '客户', dataIndex: 'customer', width: 140 },
              { title: '批次', dataIndex: 'batch_no', width: 96 },
              { title: '症状', dataIndex: 'symptom' },
              { title: '状态', dataIndex: 'status', width: 70 }
            ]}
          />
        </div>
      </div>

      {ws?.recentTasks?.length ? (
        <div className="wb-card">
          <div className="wb-card-title">最近任务</div>
          <div className="wb-grid wb-grid-2">
            {ws.recentTasks.map((t: any) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
