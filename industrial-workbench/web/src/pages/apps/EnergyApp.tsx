import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Table, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { useWorkspace } from '../../api/hooks'
import { Loading, StatCard } from '../../components/common'
import EChart from '../../components/Charts'
import ArtifactList from '../../components/ArtifactList'

export default function EnergyApp() {
  const navigate = useNavigate()
  const { ws, loading, reload } = useWorkspace('energy')
  const [running, setRunning] = useState(false)
  const records = ws?.records || []
  const analysis = ws?.analysis || {}

  const daily = useMemo(() => {
    const map: Record<string, { date: string; kwh: number; baseline: number }> = {}
    records.forEach((r: any) => {
      if (!map[r.date]) map[r.date] = { date: r.date, kwh: 0, baseline: 0 }
      map[r.date].kwh += Number(r.kwh || 0)
      map[r.date].baseline += Number(r.baseline_kwh || 0)
    })
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date))
  }, [records])

  const option = useMemo(
    () => ({
      legend: { top: 0, itemWidth: 10, itemHeight: 8, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: daily.map((d) => d.date.slice(5)), axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value', name: 'kWh', axisLabel: { fontSize: 11 } },
      series: [
        { name: '实际用电', type: 'line', smooth: true, data: daily.map((d) => Math.round(d.kwh)), areaStyle: { opacity: 0.08 } },
        { name: '基线', type: 'line', smooth: true, data: daily.map((d) => Math.round(d.baseline)), lineStyle: { type: 'dashed' } }
      ]
    }),
    [daily]
  )

  const lineOption = useMemo(
    () => ({
      grid: { left: 50, right: 20, top: 28, bottom: 30, containLabel: true },
      tooltip: { trigger: 'axis', valueFormatter: (v: any) => `${v}%` },
      xAxis: { type: 'category', data: (analysis.lineSummary || []).map((l: any) => `${l.line}·${l.line}`), axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value', name: '偏差 %' },
      series: [
        {
          type: 'bar',
          barWidth: 26,
          data: (analysis.lineSummary || []).map((l: any) => ({
            value: l.deviationPct,
            itemStyle: { color: l.deviationPct > 0 ? '#E45757' : '#3CAD87' }
          })),
          label: { show: true, position: 'top', formatter: '{c}%' }
        }
      ]
    }),
    [analysis]
  )

  if (loading && !ws) return <Loading />

  const analyze = async () => {
    setRunning(true)
    try {
      const res = await api.post('/apps/energy/analyze', {})
      message.success('已生成能耗分析报告')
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
          AI 生成能耗分析报告
        </Button>
        <span className="wb-subtle">偏差与节电量由程序计算；异常解释需按产量折算核实；节能措施须能源管理员评审，不直接控制设备。</span>
      </div>

      <div className="wb-grid wb-grid-4">
        <StatCard title="统计周期总用电" value={analysis.totalKwh ?? '-'} suffix="kWh" />
        <StatCard title="基线用电" value={analysis.totalBaseline ?? '-'} suffix="kWh" color="#8fa4c2" />
        <StatCard title="累计节电" value={analysis.totalSaving ?? '-'} suffix={`kWh（${analysis.savingRatePct ?? 0}%）`} color="#3CAD87" />
        <StatCard title="异常用电记录" value={analysis.abnormalCount ?? 0} suffix="条" color="#E45757" />
      </div>

      <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{analysis.summary}</span>} />

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>日用电 vs 基线（全部产线汇总）</span>
            <span className="wb-subtle">近 10 天</span>
          </div>
          <EChart option={option} height={270} />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>分线偏差 %</span>
            <span className="wb-subtle">正值为高于基线</span>
          </div>
          <EChart option={lineOption} height={270} />
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">异常用电记录与解释</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={analysis.abnormalRows || []}
            columns={[
              { title: '日期', dataIndex: 'date', width: 90 },
              { title: '产线/区域', render: (_: any, r: any) => `${r.line} · ${r.area}`, width: 110 },
              { title: '用电', dataIndex: 'kwh', width: 70 },
              { title: '基线', dataIndex: 'baseline_kwh', width: 62 },
              { title: '偏差', dataIndex: 'deviationPct', width: 62, render: (v: number) => <Tag color={v > 10 ? 'red' : 'orange'} style={{ marginInlineEnd: 0 }}>+{v}%</Tag> },
              { title: '备注/解释', render: (_: any, r: any) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{r.remark || '-'}</span> }
            ]}
          />
          <div style={{ marginTop: 10 }}>
            {(analysis.explanations || []).map((e: any, i: number) => (
              <div key={i} className="wb-muted" style={{ fontSize: 12.5, padding: '4px 0' }}>
                · {e.date} {e.line} {e.area}（+{e.deviationPct}%）：{e.explanation}
              </div>
            ))}
          </div>
        </div>
        <div className="wb-card">
          <div className="wb-card-title">分线汇总与节能措施</div>
          <Table
            size="small"
            pagination={false}
            rowKey="line"
            dataSource={analysis.lineSummary || []}
            columns={[
              { title: '产线', dataIndex: 'line' },
              { title: '用电 kWh', dataIndex: 'kwh' },
              { title: '基线 kWh', dataIndex: 'baseline' },
              { title: '偏差', dataIndex: 'deviationPct', render: (v: number) => `${v > 0 ? '+' : ''}${v}%` }
            ]}
          />
          <div style={{ marginTop: 12, fontWeight: 600, fontSize: 13 }}>节能措施建议</div>
          {(analysis.actions || []).map((a: any, i: number) => (
            <div key={i} style={{ fontSize: 13, padding: '5px 0', borderBottom: '1px dashed var(--border)' }}>
              {a.action}
              <div className="wb-subtle">
                预计节电 {a.expectedSavingKwh} kWh · 责任人 {a.owner}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">最近能耗分析交付物</div>
        <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无能耗分析报告" />
      </div>
    </div>
  )
}
