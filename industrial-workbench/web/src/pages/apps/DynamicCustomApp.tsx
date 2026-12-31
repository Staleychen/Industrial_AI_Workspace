import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Descriptions, Drawer, Input, Table, Tabs, Tag } from 'antd'
import {
  ArrowRightOutlined, BarChartOutlined, DownloadOutlined, ExportOutlined, ReloadOutlined,
  RobotOutlined, SearchOutlined, SendOutlined, ThunderboltOutlined
} from '@ant-design/icons'
import { message } from '../../utils/feedback'
import EChart from '../../components/Charts'

function tagColor(v: any): string {
  const s = String(v || '')
  if (/报警|异常|缺货|缺料|延期|逾期|离线|不合格|已驳回|冻结|故障|停用|高$/.test(s)) return 'red'
  if (/预警|待|进行中|处理中|生产中|草稿|已派工|已下达|已确认|已挂载|中$/.test(s)) return 'orange'
  if (/正常|合格|已完成|已修复|在线|活动|已关闭|已到货|已出库|已发货|已实施|已批准|已恢复|现行|通过|已发布|运行|已上架|已上线|低$/.test(s)) return 'green'
  return 'blue'
}
function renderCell(v: any, key: string) {
  if (v === null || v === undefined || v === '') return <span className="wb-subtle">—</span>
  if (typeof v === 'object') return <span className="wb-mono" style={{ fontSize: 11.5 }}>{JSON.stringify(v)}</span>
  if (typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString('zh-CN') : String(v)
  const s = String(v)
  if (/(status|result|quality|state|priority|level)$/i.test(key) && s.length <= 12) return <Tag color={tagColor(s)} style={{ marginInlineEnd: 0 }}>{s}</Tag>
  return s.length > 42 ? <span title={s}>{s.slice(0, 42)}…</span> : <span>{s}</span>
}
function formatMetric(n: any) {
  if (typeof n !== 'number') return n ?? '—'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

export default function DynamicCustomApp({ ws, loading = false, reload = () => undefined }: any = {}) {
  const navigate = useNavigate()
  const views = ws?.views || []
  const manifest = ws?.manifest || {}
  const [tab, setTab] = useState('')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<{ title: string; row: any } | null>(null)
  const [prompt, setPrompt] = useState('')

  useEffect(() => {
    if (!views.length) return
    setTab((prev) => (views.some((v: any) => v.key === prev) ? prev : views[0].key))
  }, [ws?.app?.key, views.length])

  const active = views.find((v: any) => v.key === tab) || views[0]
  const filtered = useMemo(() => {
    if (!active) return []
    const k = q.trim().toLowerCase()
    if (!k) return active.rows
    return active.rows.filter((r: any) => active.fields.some((f: any) => String(r[f.key] ?? '').toLowerCase().includes(k)))
  }, [active, q])

  const chartOption = useMemo(() => {
    const c = ws?.chart
    if (!c?.points?.length) return null
    const labelOf = (p: any) => {
      const s = String(p.t || '')
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return c.mode === 'energy' ? s.slice(5) : s.slice(11, 16) || s.slice(5)
      const d = new Date(p.t)
      return Number.isNaN(d.getTime()) ? s : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 48, right: 22, top: 36, bottom: 30 },
      xAxis: { type: 'category', data: c.points.map(labelOf), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: c.unit, scale: true },
      series: [{
        name: c.name, type: 'line', smooth: true, symbol: 'none', data: c.points.map((p: any) => p.value),
        lineStyle: { color: '#2A80E9', width: 2 }, areaStyle: { color: 'rgba(42,128,233,.10)' },
        markLine: {
          silent: true, symbol: 'none',
          data: [
            ...(c.warnHigh != null ? [{ yAxis: c.warnHigh, name: '预警', lineStyle: { color: '#F3AD48', type: 'dashed' } }] : []),
            ...(c.alarmHigh != null ? [{ yAxis: c.alarmHigh, name: '报警', lineStyle: { color: '#E45757', type: 'dashed' } }] : [])
          ]
        }
      }]
    }
  }, [ws?.chart])

  if (!ws) return null
  const exportCsv = () => {
    if (!active) return
    const cols = active.fields
    const esc = (v: any) => {
      if (v === null || v === undefined) return ''
      const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines = [cols.map((f: any) => esc(f.label)).join(','), ...filtered.map((r: any) => cols.map((f: any) => esc(r[f.key])).join(','))]
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${ws.app?.name || 'AI生成应用'}-${active.label}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const askHub = (extra: string, custom?: string) => {
    const summary = (ws.metrics || []).map((m: any) => `${m.label}=${m.value}`).join('，')
    const context = [
      `基于 AI 生成应用「${ws.app?.name}」继续处理。`,
      `应用聚合：${views.map((v: any) => `${v.systemName}·${v.resource}（${v.label}，${v.total}条）`).join('；')}。`,
      `当前指标：${summary}。`,
      `我的要求：${(custom || extra).trim()}`
    ].join('\n')
    navigate(`/hub?q=${encodeURIComponent(context)}`)
  }

  const columns = active ? active.fields.map((f: any) => ({ title: f.label, dataIndex: f.key, key: f.key, render: (v: any) => renderCell(v, f.key) })) : []

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message={<span style={{ fontSize: 13 }}><b>AI 生成应用（沙箱只读聚合）</b>：由超级智能体中枢根据自然语言描述生成，聚合 {views.length} 个跨系统数据视图；不含任意脚本执行，写操作必须由中枢生成任务/审批草案。</span>}
        description={manifest.prompt ? <span className="wb-subtle" style={{ fontSize: 12 }}>生成指令：{manifest.prompt}</span> : null}
        action={<Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={reload}>刷新数据</Button>}
      />

      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        {(ws.metrics || []).map((m: any) => (
          <div key={m.key} className="wb-card" style={{ padding: '12px 14px', minWidth: 150, flex: '1 1 160px', borderTop: `3px solid ${m.color || '#2A80E9'}` }}>
            <div className="wb-subtle" style={{ fontSize: 12 }}>{m.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.4 }}>{formatMetric(m.value)}</div>
            <div className="wb-subtle" style={{ fontSize: 11.5 }}>{m.sub}</div>
          </div>
        ))}
        <div className="wb-card" style={{ padding: '12px 14px', minWidth: 150, flex: '1 1 160px', borderTop: '3px solid #13A8A8' }}>
          <div className="wb-subtle" style={{ fontSize: 12 }}>接入视图</div>
          <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.4 }}>{views.length}</div>
          <div className="wb-subtle" style={{ fontSize: 11.5 }}>{[...new Set(views.map((v: any) => v.systemCode))].join(' / ')}</div>
        </div>
      </div>

      {ws.chart?.points?.length ? (
        <div className="wb-card" style={{ marginBottom: 14 }}>
          <div className="wb-card-title" style={{ marginBottom: 6 }}>
            <span><BarChartOutlined /> {ws.chart.name} · {ws.chart.unit}</span>
            <span className="wb-subtle">最新 {ws.chart.latest} {ws.chart.unit} · 均值 {ws.chart.stats?.mean} · 范围 {ws.chart.stats?.min} ~ {ws.chart.stats?.max} · 趋势 {ws.chart.trend}</span>
          </div>
          {chartOption ? <EChart option={chartOption} height={260} /> : null}
        </div>
      ) : null}

      <div className="wb-card" style={{ marginBottom: 14 }}>
        <div className="wb-card-title" style={{ marginBottom: 8 }}>
          <span><RobotOutlined /> 应用内 AI 助手 · 交给超级智能体中枢继续处理</span>
          <span className="wb-subtle">自动携带当前应用与指标上下文，可跨系统分析、生成任务/工单草案与审批</span>
        </div>
        <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          {['分析当前应用数据并给出结论与建议', '基于当前数据生成跨系统任务方案（写操作仅生成审批草案）', '汇总当前应用数据为班前会摘要'].map((p) => (
            <Button key={p} size="small" icon={<ThunderboltOutlined />} onClick={() => askHub(p)}>{p}</Button>
          ))}
        </div>
        <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onPressEnter={(e) => {
              if ((e.nativeEvent as any).isComposing || (e.nativeEvent as any).keyCode === 229) return
              if (prompt.trim()) askHub('', prompt)
            }}
            placeholder="用自然语言继续：例如“重点看需关注记录，给出处置建议并判断是否要生成工单草案”"
            style={{ flex: 1, minWidth: 260 }}
          />
          <Button type="primary" icon={<SendOutlined />} disabled={!prompt.trim()} onClick={() => askHub('', prompt)}>交给中枢处理</Button>
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-flex-between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13.5 }}>数据视图</strong>
            <span className="wb-subtle">点击行查看详情 · 支持筛选与 CSV 导出 · 数据源为模拟企业系统只读聚合</span>
          </div>
          {active ? (
            <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Input allowClear size="small" prefix={<SearchOutlined />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`在「${active.label}」中筛选`} style={{ width: 210 }} />
              <Button size="small" icon={<DownloadOutlined />} onClick={exportCsv}>导出 CSV</Button>
              <Button size="small" icon={<ExportOutlined />} onClick={() => navigate(`/systems/${active.systemId}`)}>进入原系统</Button>
            </div>
          ) : null}
        </div>
        <Tabs
          activeKey={active?.key}
          onChange={(k) => { setTab(k); setQ('') }}
          items={views.map((v: any) => ({
            key: v.key,
            label: `${v.label}（${v.total}）`,
            children: (
              <>
                <div className="wb-subtle" style={{ fontSize: 12, marginBottom: 8 }}>
                  系统：{v.systemName}（{v.systemCode}） · 资源：<span className="wb-mono">{v.resource}</span> · 共 {v.total} 条{v.filter ? ` · 关键词「${v.filter}」` : ''}
                </div>
                <Table
                  size="small"
                  rowKey={(r: any, i?: number) => String(r.__key || i)}
                  dataSource={filtered}
                  columns={columns}
                  pagination={{ pageSize: 8, hideOnSinglePage: true, size: 'small' }}
                  scroll={{ x: 'max-content' }}
                  onRow={(r: any) => ({ onClick: () => setDetail({ title: `${v.label} · 记录详情`, row: r }), style: { cursor: 'pointer' } })}
                  locale={{ emptyText: '暂无数据' }}
                />
              </>
            )
          }))}
        />
      </div>

      <Drawer open={!!detail} onClose={() => setDetail(null)} width={560} title={detail?.title || '记录详情'}>
        {detail ? (
          <Descriptions column={1} bordered size="small">
            {Object.entries(detail.row || {}).filter(([k]) => !k.startsWith('__')).map(([k, v]) => {
              const def = active?.fields.find((f: any) => f.key === k)
              return <Descriptions.Item key={k} label={def?.label || k}>{typeof v === 'object' ? <pre className="wb-mono" style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}>{JSON.stringify(v, null, 2)}</pre> : String(v ?? '—')}</Descriptions.Item>
            })}
          </Descriptions>
        ) : null}
      </Drawer>
    </div>
  )
}
