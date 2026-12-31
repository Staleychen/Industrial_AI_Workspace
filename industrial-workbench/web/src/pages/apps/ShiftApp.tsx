import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Select, Table, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { Loading, StatCard, StatusTag, fmtPct, formatDateTime } from '../../components/common'
import EChart from '../../components/Charts'
import ArtifactList from '../../components/ArtifactList'
import TaskCard from '../../components/TaskCard'

export default function ShiftApp({ ws, loading = false, reload = () => undefined }: any = {}) {
  const navigate = useNavigate()
  const kpiDaily = ws?.kpiDaily || []
  const [date, setDate] = useState('')
  const [running, setRunning] = useState(false)
  const activeDate = date || kpiDaily[kpiDaily.length - 1]?.date || ''

  const current = kpiDaily.find((r: any) => r.date === activeDate) || kpiDaily[kpiDaily.length - 1]
  const dayShifts = (ws?.shifts || []).filter((s: any) => s.date === activeDate)

  const chartOption = useMemo(
    () => ({
      legend: { top: 0, itemWidth: 10, itemHeight: 8, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: kpiDaily.map((r: any) => String(r.date).slice(5)), axisLabel: { fontSize: 11 } },
      yAxis: [
        { type: 'value', name: '比率', min: (v: any) => Math.max(0, Math.min(0.9, Math.floor(v.min * 10) / 10)), max: 1, axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%`, fontSize: 11 } },
        { type: 'value', name: '停机(min)', axisLabel: { fontSize: 11 }, splitLine: { show: false } }
      ],
      series: [
        { name: 'OEE', type: 'line', smooth: true, showSymbol: false, data: kpiDaily.map((r: any) => r.oee) },
        { name: '一次通过率', type: 'line', smooth: true, showSymbol: false, data: kpiDaily.map((r: any) => r.fpy) },
        { name: '停机分钟', type: 'bar', yAxisIndex: 1, barWidth: 8, itemStyle: { color: '#F3AD48', opacity: 0.55 }, data: kpiDaily.map((r: any) => r.downtime_min) }
      ]
    }),
    [kpiDaily]
  )

  if (loading && !ws) return <Loading />

  const analyze = async () => {
    setRunning(true)
    try {
      const res = await api.post('/apps/shift/analyze', { date: activeDate })
      message.success('已生成班前会摘要与交接班记录')
      reload()
      if (res.task?.id) navigate(`/tasks/${res.task.id}`)
    } catch (e: any) {
      message.error(e.message || '生成失败')
    } finally {
      setRunning(false)
    }
  }

  const latestHandover = dayShifts.find((s: any) => s.handover_json)?.handover_json || dayShifts[0]?.handover_json

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong>日期：</strong>
        <Select
          style={{ width: 150 }}
          value={activeDate}
          onChange={setDate}
          options={[...kpiDaily].reverse().map((r: any) => ({ value: r.date, label: r.date }))}
        />
        <Button type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={analyze}>
          生成班前会摘要与交接班记录
        </Button>
        <span className="wb-subtle">所有数字由程序基于 KPI 日表、班次、报警与缺陷数据计算，来源可查，不允许生成式编造。</span>
      </div>

      <div className="wb-grid wb-grid-3" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
        <StatCard title="OEE" value={fmtPct(current?.oee)} hint={current?.date} color="#2A80E9" />
        <StatCard title="一次通过率" value={fmtPct(current?.fpy)} color="#3CAD87" />
        <StatCard title="不良率" value={fmtPct(current?.defect_rate, 2)} color="#E45757" />
        <StatCard title="停机" value={current?.downtime_min ?? '-'} suffix="分钟" color="#F3AD48" />
        <StatCard title="产量" value={current?.output_qty ?? '-'} suffix="件" color="#7C5CFC" />
        <StatCard title="能耗" value={current?.energy_kwh ?? '-'} suffix="kWh" color="#13A8A8" />
      </div>

      <div className="wb-grid" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(300px, 1fr)', gap: 16, alignItems: 'start' }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>近 14 天 KPI 趋势</span>
            <span className="wb-subtle">OEE / 一次通过率 / 停机</span>
          </div>
          <EChart option={chartOption} height={290} />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>交接班重点</span>
            {latestHandover ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{activeDate}</Tag> : null}
          </div>
          {latestHandover ? (
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>重点事项</div>
              {(latestHandover.mustKnow || []).map((x: string, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 13, padding: '2px 0' }}>
                  · {x}
                </div>
              ))}
              <div style={{ fontWeight: 600, fontSize: 13, margin: '8px 0 4px' }}>接班待办</div>
              {(latestHandover.todo || []).map((x: string, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 13, padding: '2px 0' }}>
                  · {x}
                </div>
              ))}
              {latestHandover.safety ? (
                <Alert style={{ marginTop: 8 }} type="warning" showIcon message={<span style={{ fontSize: 12.5 }}>{latestHandover.safety}</span>} />
              ) : null}
            </div>
          ) : (
            <div className="wb-muted">当日暂无交接班记录</div>
          )}
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <span>班次记录（{activeDate}）</span>
          <span className="wb-subtle">生产数字与目标缺口由程序计算</span>
        </div>
        <Table
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={dayShifts}
          columns={[
            { title: '班次', dataIndex: 'shift', width: 70 },
            { title: '产线', dataIndex: 'line', width: 100 },
            { title: '班组长', dataIndex: 'leader', width: 76 },
            { title: '产量 / 目标', render: (_: any, r: any) => `${r.output_qty} / ${r.target_qty}` },
            { title: '缺口', render: (_: any, r: any) => (r.output_qty < r.target_qty ? <Tag color="orange" style={{ marginInlineEnd: 0 }}>{r.target_qty - r.output_qty}</Tag> : <Tag color="green" style={{ marginInlineEnd: 0 }}>达标</Tag>) },
            { title: '停机', dataIndex: 'downtime_min', width: 70, render: (v: number) => `${v} min` },
            { title: '关键事件', render: (_: any, r: any) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{(r.key_events_json || []).join('；') || '-'}</span> },
            { title: '摘要', dataIndex: 'summary', render: (v: string) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{v}</span> }
          ]}
        />
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">班前会 / 交接班交付物</div>
          <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无摘要交付物" />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">最近任务</div>
          <div className="wb-stack">
            {(ws?.recentTasks || []).slice(0, 3).map((t: any) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
