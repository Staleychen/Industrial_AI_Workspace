import React, { useMemo } from 'react'
import { Progress, Table, Tag } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, fmtPct, formatDate } from '../components/common'
import EChart from '../components/Charts'

const SCENARIO_LABEL: Record<string, string> = {
  equipment: '设备点检与检修',
  quality: '质量分析与 8D',
  sop: '工艺 SOP 助手',
  shift: '生产报表与班前会',
  safety: '安全培训与合规',
  energy: '能耗优化',
  kitting: '供应链齐套跟单',
  design: '研发设计辅助'
}

export default function OperationsPage() {
  const { data, loading, error, reload } = useLoader('/operations/overview')

  const trendOption = useMemo(() => {
    const trend = data?.kpi?.trend || []
    return {
      legend: { top: 0, itemWidth: 10, itemHeight: 8, textStyle: { fontSize: 11 } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: trend.map((r: any) => String(r.date).slice(5)), axisLabel: { fontSize: 11 } },
      yAxis: [
        { type: 'value', name: '比率', min: 0.6, max: 1, axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%`, fontSize: 11 } },
        { type: 'value', name: '停机(min)', axisLabel: { fontSize: 11 }, splitLine: { show: false } }
      ],
      series: [
        { name: 'OEE', type: 'line', smooth: true, showSymbol: false, data: trend.map((r: any) => r.oee) },
        { name: '一次通过率', type: 'line', smooth: true, showSymbol: false, data: trend.map((r: any) => r.fpy) },
        { name: '停机分钟', type: 'bar', yAxisIndex: 1, barWidth: 7, itemStyle: { color: '#F3AD48', opacity: 0.55 }, data: trend.map((r: any) => r.downtime_min) }
      ]
    }
  }, [data])

  const pieOption = useMemo(() => {
    const dist = data?.scenarioDistribution || {}
    return {
      tooltip: { trigger: 'item' },
      legend: { orient: 'vertical', right: 0, top: 10, textStyle: { fontSize: 11 } },
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['36%', '52%'],
          label: { show: false },
          data: Object.entries(dist).map(([k, v]) => ({ name: SCENARIO_LABEL[k] || k, value: v }))
        }
      ]
    }
  }, [data])

  const skillOption = useMemo(() => {
    const skills = [...(data?.skills || [])].sort((a: any, b: any) => (a.stats?.runs || 0) - (b.stats?.runs || 0))
    return {
      grid: { left: 110, right: 30, top: 10, bottom: 24 },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'value', name: '运行次数' },
      yAxis: { type: 'category', data: skills.map((s: any) => s.name), axisLabel: { fontSize: 11 } },
      series: [{ type: 'bar', barWidth: 12, data: skills.map((s: any) => ({ value: s.stats?.runs || 0, itemStyle: { color: '#2A80E9', borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: 'right', fontSize: 11 } }]
    }
  }, [data])

  if (loading && !data) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} onRetry={reload} /></div>
  if (!data) return null

  const ns = data.northStar
  const v = data.value || {}

  return (
    <div className="page-wrap">
      <PageHeader
        title="运营看板"
        description="北极星指标：每周通过工作台完成并回到业务系统形成回执的闭环任务数（已验收价值任务数）。指标少而硬：闭环率、采纳率、业务价值、复用率、成本。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={reload}>
            刷新
          </Button>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16 }}>
        <div className="wb-flex-between" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            <div className="wb-subtle">北极星指标</div>
            <div style={{ fontSize: 28, fontWeight: 750 }}>
              {ns.weeklyClosedLoop} <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text-3)' }}>/ 目标 {ns.target} {ns.unit}</span>
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              任务闭环率 {fmtPct(ns.closureRate, 0)}（目标 ≥70%）· 任务总量 {data.taskStats.total} · 待审批 {data.taskStats.awaitingApproval}
            </div>
          </div>
          <div style={{ minWidth: 260, flex: 1, maxWidth: 460 }}>
            <Progress percent={Math.min(100, Math.round((ns.weeklyClosedLoop / ns.target) * 100))} strokeColor="#2A80E9" />
          </div>
        </div>
      </div>

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="任务闭环率" value={fmtPct(ns.closureRate, 0)} hint={`已完成 ${data.taskStats.completed} / 总 ${data.taskStats.total}`} color={ns.closureRate >= 0.7 ? '#3CAD87' : '#F3AD48'} />
        <StatCard title="交付物采纳率" value={fmtPct(data.artifactStats.acceptanceRate, 0)} hint={`已采纳 ${data.artifactStats.accepted} / 总 ${data.artifactStats.total}（目标 ≥60%）`} color="#3CAD87" />
        <StatCard title="任务成功率" value={fmtPct(data.runStats.successRate, 0)} hint={`执行 ${data.runStats.runs} 次（目标 ≥95%）`} />
        <StatCard title="人工介入率" value={fmtPct(data.processStats.humanInterventionRate, 0)} hint={`待签署/待审批 ${data.artifactStats.pendingSign}`} color="#F3AD48" />
        <StatCard title="知识引用率" value={fmtPct(data.processStats.citationRate, 0)} hint="带条款引用的回答占比" color="#7C5CFC" />
        <StatCard title="平均处理时长" value={`${Math.round((data.runStats.avgDurationMs || 0) / 100) / 10}s`} hint="执行耗时均值" />
        <StatCard title="总模型成本" value={data.runStats.totalCost} suffix="元" hint={`总 Tokens ${data.runStats.totalTokens}`} color="#13A8A8" />
        <StatCard title="单任务成本" value={data.runStats.runs ? (data.runStats.totalCost / data.runStats.runs).toFixed(3) : '0'} suffix="元/任务" hint="模型 + 工具 + 人工复核 + 摊销" />
      </div>

      <div className="wb-grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(320px, 1fr)', gap: 16, alignItems: 'start', marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>经营指标趋势（近 14 天）</span>
            <span className="wb-subtle">OEE · 一次通过率 · 停机分钟</span>
          </div>
          <EChart option={trendOption} height={300} />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">任务场景分布</div>
          <EChart option={pieOption} height={300} />
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16, marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>价值核算（试点口径）</span>
            <span className="wb-subtle">{v.current ? `最新日期 ${data.kpi.current?.date}` : ''}</span>
          </div>
          <Table
            size="small"
            pagination={false}
            rowKey="name"
            dataSource={[
              { name: 'OEE', baseline: fmtPct(v.baseline?.oee), current: fmtPct(v.current?.oee), change: `+${v.oeeImprovePct ?? 0} 个百分点`, good: (v.oeeImprovePct || 0) >= 0 },
              { name: '不良率', baseline: fmtPct(v.baseline?.defectRate, 2), current: fmtPct(v.current?.defectRate, 2), change: `-${v.defectReducePct ?? 0}%`, good: (v.defectReducePct || 0) >= 0 },
              { name: '停机', baseline: `${v.baseline?.downtimeMin} 分钟`, current: `${v.current?.downtimeMin} 分钟`, change: `-${v.downtimeReduceMin ?? 0} 分钟`, good: (v.downtimeReduceMin || 0) >= 0 },
              { name: '一次通过率', baseline: fmtPct(v.baseline?.fpy), current: fmtPct(v.current?.fpy), change: `${((v.current?.fpy || 0) - (v.baseline?.fpy || 0) >= 0 ? '+' : '') + (((v.current?.fpy || 0) - (v.baseline?.fpy || 0)) * 100).toFixed(1)} 个百分点`, good: (v.current?.fpy || 0) >= (v.baseline?.fpy || 0) }
            ]}
            columns={[
              { title: '指标', dataIndex: 'name' },
              { title: '基线', dataIndex: 'baseline' },
              { title: '当前', dataIndex: 'current' },
              { title: '变化', dataIndex: 'change', render: (t: string, r: any) => <Tag color={r.good ? 'green' : 'red'} style={{ marginInlineEnd: 0 }}>{t}</Tag> }
            ]}
          />
          <div className="wb-alert-strip" style={{ marginTop: 10 }}>
            估算月度经营价值约 <strong>{v.estimatedMonthlyValueYuan?.toLocaleString?.() ?? '-'} 元</strong>。{v.note}
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>技能使用与复用</span>
            <span className="wb-subtle">复用优先：第二个同类场景交付周期显著缩短</span>
          </div>
          <EChart option={skillOption} height={260} />
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">模型用量与成本归集</div>
          <Table
            size="small"
            pagination={false}
            rowKey="code"
            dataSource={data.models || []}
            columns={[
              { title: '模型', render: (_: any, m: any) => <div><strong style={{ fontSize: 12.5 }}>{m.name}</strong><div className="wb-subtle">{m.modelType} · {m.dataLevel}</div></div> },
              { title: 'Tokens', dataIndex: 'usedTokens', width: 90, render: (v: number) => `${(v / 1000).toFixed(0)}k` },
              { title: '配额', width: 120, render: (_: any, m: any) => (m.quotaTokens ? <Progress percent={Math.min(100, Math.round((m.usedTokens / m.quotaTokens) * 100))} size="small" showInfo={false} /> : <span className="wb-subtle">自建</span>) }
            ]}
          />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">场景包与阶段门</div>
          {(data.packages || []).map((p: any) => (
            <div key={p.name} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 12.5 }} className="wb-flex-between">
              <span>
                <strong>{p.name}</strong> <span className="wb-subtle">{p.version}</span>
              </span>
              <span className="wb-flex">
                <Tag color="blue" style={{ marginInlineEnd: 0 }}>复用 {p.reusePct}%</Tag>
                <Tag style={{ marginInlineEnd: 0 }}>{p.replicationWeeks} 周复制</Tag>
                <Tag color={p.status === '已发布' ? 'green' : 'orange'} style={{ marginInlineEnd: 0 }}>{p.status}</Tag>
              </span>
            </div>
          ))}
          <div style={{ marginTop: 10 }}>
            {(data.gates || []).map((g: any) => {
              const done = (g.checklist || []).filter((c: any) => c.passed).length
              const total = (g.checklist || []).length
              return (
                <div key={g.id} style={{ marginBottom: 8 }}>
                  <div className="wb-flex-between" style={{ fontSize: 12.5 }}>
                    <span>
                      <strong>{g.milestone}</strong> {g.title}
                    </span>
                    <span className="wb-subtle">
                      {done}/{total}
                    </span>
                  </div>
                  <Progress percent={total ? Math.round((done / total) * 100) : 0} size="small" strokeColor={done === total ? '#3CAD87' : '#2A80E9'} />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
