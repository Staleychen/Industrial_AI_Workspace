import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Checkbox, Progress, Steps, Table, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ArrowRightOutlined, ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { useAppSelector } from '../store'
import { PageHeader, Loading, ErrorBox, PriorityTag, StatusTag, fmtPct } from '../components/common'
import EChart from '../components/Charts'

const PRIORITY_COLOR: Record<string, string> = { P0: '#E45757', P1: '#F3AD48', P2: '#8fa4c2' }

const escHtml = (v: any) => String(v ?? '').replace(/[&<>"']/g, (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c] || c)

export default function ScenariosPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const user = useAppSelector((s) => s.session.user)
  const { data, loading, error, reload } = useLoader('/scenarios')
  const [selectedKey, setSelectedKey] = useState('equipment')
  const [detail, setDetail] = useState<any>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailSeqRef = useRef(0)

  const scenarios: any[] = data?.scenarios || []
  const packages: any[] = data?.packages || []
  const gates: any[] = data?.gates || []

  const loadDetail = async (key: string) => {
    const seq = ++detailSeqRef.current
    setDetailLoading(true)
    setDetailError('')
    try {
      const res = await api.get(`/scenarios/${key}`)
      if (seq !== detailSeqRef.current) return
      setSelectedKey(key)
      setDetail(res)
    } catch (e: any) {
      if (seq !== detailSeqRef.current) return
      const msg = e?.message || '加载场景详情失败'
      setDetailError(msg)
      message.error(msg)
    } finally {
      if (seq === detailSeqRef.current) setDetailLoading(false)
    }
  }

  const queryKey = searchParams.get('key') || ''
  useEffect(() => {
    if (loading || !scenarios.length) return
    const wanted = queryKey && scenarios.some((x: any) => x.key === queryKey) ? queryKey : selectedKey
    if (!detail || wanted !== selectedKey || detailError) loadDetail(wanted)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, scenarios.length, queryKey])

  const scenarioNumbers = useMemo(() => {
    const map: Record<string, number> = {}
    scenarios.forEach((s, i) => {
      map[s.key] = i + 1
    })
    return map
  }, [scenarios])

  const matrixPoints = useMemo(() => {
    const totals: Record<string, number> = {}
    scenarios.forEach((s) => {
      const key = `${s.feasibilityScore}|${s.valueScore}`
      totals[key] = (totals[key] || 0) + 1
    })
    const seen: Record<string, number> = {}
    return scenarios.map((s) => {
      const base = `${s.feasibilityScore}|${s.valueScore}`
      const dupIndex = seen[base] || 0
      seen[base] = dupIndex + 1
      const group = totals[base] || 1
      let dx = 0
      let dy = 0
      if (group > 1) {
        const angle = (Math.PI * 2 * dupIndex) / group
        dx = Math.cos(angle) * 0.58
        dy = Math.sin(angle) * 0.48
      }
      return {
        key: s.key,
        name: s.name,
        priority: s.priority,
        number: scenarioNumbers[s.key],
        x: s.feasibilityScore + dx,
        y: s.valueScore + dy,
        rep: s.replicabilityScore,
        feasibility: s.feasibilityScore,
        value: s.valueScore,
        jittered: group > 1
      }
    })
  }, [scenarios, scenarioNumbers])

  const matrixOption = useMemo(
    () => ({
      legend: { right: 0, top: 0, itemWidth: 10, itemHeight: 8, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 40, top: 44, bottom: 46, containLabel: true },
      tooltip: {
        formatter: (p: any) => {
          const d = p.data
          return `<b>${escHtml(d[4])}. ${escHtml(d[3])}</b>（${escHtml(d[6])}）<br/>业务价值 ${escHtml(d[8])} · 落地可行性 ${escHtml(d[7])} · 可复制性 ${escHtml(d[2])}${d[9] ? '<br/><span style="color:#8fa4c2">同分场景为避免重叠已小幅错开显示</span>' : ''}`
        }
      },
      xAxis: { name: '落地可行性 →', nameLocation: 'middle', nameGap: 28, min: 0, max: 10, interval: 2, splitLine: { lineStyle: { type: 'dashed', color: '#e9edf4' } } },
      yAxis: { name: '业务价值 →', min: 0, max: 10, interval: 2, splitLine: { lineStyle: { type: 'dashed', color: '#e9edf4' } } },
      series: ['P0', 'P1', 'P2'].map((p) => ({
        name: p,
        type: 'scatter',
        symbolSize: (d: any) => 18 + d[2] * 1.5,
        itemStyle: { color: PRIORITY_COLOR[p], opacity: 0.88, borderColor: '#fff', borderWidth: 2 },
        emphasis: { scale: 1.15 },
        label: {
          show: true,
          position: 'inside',
          formatter: (x: any) => String(x.data[4]),
          fontSize: 12,
          fontWeight: 700,
          color: '#ffffff'
        },
        data: matrixPoints
          .filter((m) => m.priority === p)
          .map((m) => [m.x, m.y, m.rep, m.name, m.number, m.key, m.priority, m.feasibility, m.value, m.jittered])
      }))
    }),
    [matrixPoints]
  )

  const matrixEvents = useMemo(
    () => ({
      click: (params: any) => {
        const key = params?.data?.[5]
        if (key) loadDetail(key)
      }
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const toggleGate = async (g: any, index: number) => {
    if (!['manager', 'itot', 'admin'].includes(user?.role || '')) {
      message.warning('仅厂长/经营层或 IT/OT 角色可调整阶段门检查项')
      return
    }
    try {
      await api.post(`/gates/${g.id}/toggle`, { index })
      message.success('已更新阶段门检查项')
      reload()
    } catch (e: any) {
      message.error(e.message || '更新失败')
    }
  }

  if (loading && !data) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} onRetry={reload} /></div>

  const cur = detail?.scenario

  return (
    <div className="page-wrap">
      <PageHeader
        title="场景工厂"
        description="五步法：选（四维筛选：业务价值 · 落地可行性 · 可复制性 · 战略契合）→ 验（2–6 周 PoC）→ 建（场景包）→ 评（统一评测）→ 复（跨产线/工厂复制）。验收不是“按时上线”，而是“有基线、有闭环、有复用、有价值”。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={reload}>
            刷新
          </Button>
        }
      />

      <div className="wb-grid" style={{ gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: 16, alignItems: 'start', marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>场景优先级矩阵</span>
            <span className="wb-subtle">气泡内编号对应右侧场景清单 · 气泡大小 = 可复制性 · 点击气泡或场景卡查看场景包</span>
          </div>
          <EChart option={matrixOption} height={340} onEvents={matrixEvents} />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>场景清单</span>
            <span className="wb-subtle">编号与矩阵一致 · P0 立即启动 · P1 重点培育 · P2 观察储备</span>
          </div>
          <div className="wb-stack" style={{ gap: 8, maxHeight: 350, overflow: 'auto' }}>
            {scenarios.map((s, idx) => (
              <div
                key={s.key}
                className="wb-hover-card wb-clickable"
                onClick={() => loadDetail(s.key)}
                style={{
                  border: `1px solid ${s.key === selectedKey ? '#aac6ec' : 'var(--border)'}`,
                  background: s.key === selectedKey ? '#f2f8ff' : '#fff',
                  borderRadius: 8,
                  padding: '8px 10px'
                }}
              >
                <div className="wb-flex-between">
                  <span className="wb-flex" style={{ gap: 6, alignItems: 'center' }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: PRIORITY_COLOR[s.priority],
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 700,
                        flexShrink: 0
                      }}
                    >
                      {scenarioNumbers[s.key] ?? idx + 1}
                    </span>
                    <strong style={{ fontSize: 13.5 }}>{s.name}</strong>
                  </span>
                  <span className="wb-flex">
                    <PriorityTag priority={s.priority} />
                    <Tag color="blue" style={{ marginInlineEnd: 0 }}>{s.stage}</Tag>
                  </span>
                </div>
                <div className="wb-subtle" style={{ marginTop: 2 }}>
                  价值 {s.valueScore} · 可行性 {s.feasibilityScore} · 可复制 {s.replicabilityScore} · 战略 {s.strategicScore} · {s.owner}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="wb-card" style={{ marginBottom: 16 }}>
        {detailLoading && !cur ? (
          <Loading text="加载场景详情…" />
        ) : !cur ? (
          <div className="wb-stack" style={{ gap: 8 }}>
            <div style={{ color: '#cf1322' }}>{detailError || '场景详情加载失败'}</div>
            <div>
              <Button icon={<ReloadOutlined />} onClick={() => loadDetail(selectedKey)}>重试加载详情</Button>
            </div>
          </div>
        ) : (
          <>
            {detailError ? (
              <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={<span style={{ fontSize: 12.5 }}>场景详情刷新失败：{detailError}（当前展示上一次成功加载的内容）</span>} />
            ) : null}
            <div className="wb-flex-between" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: 16 }}>{cur.name}</span>
                  <PriorityTag priority={cur.priority} />
                  <Tag color="blue" style={{ marginInlineEnd: 0 }}>{cur.stage}</Tag>
                </div>
                <div className="wb-muted" style={{ fontSize: 13, marginTop: 4 }}>{cur.description}</div>
                <div className="wb-subtle" style={{ marginTop: 4 }}>业务 Owner：{cur.owner}</div>
              </div>
              <div className="wb-stack" style={{ gap: 8, alignItems: 'flex-end' }}>
                <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => navigate(`/apps/${cur.key}`)}>
                  进入应用运行
                </Button>
                {detail.package ? (
                  <div className="wb-card" style={{ padding: 10, minWidth: 250, background: '#fbfcfe' }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {detail.package.name} <span className="wb-subtle">{detail.package.version}</span>
                    </div>
                    <div className="wb-subtle">
                      复用率 {detail.package.reusePct}% · 复制周期 {detail.package.replicationWeeks} 周 · {detail.package.status}
                    </div>
                    <div className="wb-flex" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                      {detail.package.assets.slice(0, 6).map((a: string) => (
                        <Tag key={a} style={{ marginInlineEnd: 0 }}>{a}</Tag>
                      ))}
                    </div>
                  </div>
                ) : (
                  <Tag>尚无场景包</Tag>
                )}
              </div>
            </div>

            <div className="wb-grid wb-grid-4" style={{ marginTop: 12, gap: 12 }}>
              {[
                { label: '业务价值', value: cur.valueScore },
                { label: '落地可行性', value: cur.feasibilityScore },
                { label: '可复制性', value: cur.replicabilityScore },
                { label: '战略契合', value: cur.strategicScore }
              ].map((x) => (
                <div key={x.label}>
                  <div className="wb-subtle">{x.label}</div>
                  <Progress percent={x.value * 10} size="small" format={() => `${x.value}/10`} />
                </div>
              ))}
            </div>

            <div className="wb-divider" />
            <div className="wb-grid" style={{ gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>任务链（工作流）</div>
                <Steps
                  direction="vertical"
                  size="small"
                  current={-1}
                  items={(cur.workflow || []).map((w: string, i: number) => ({ title: <span style={{ fontSize: 12.5 }}>{w}</span>, key: i, status: 'process' as const }))}
                />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>基线 / 目标 / 验收</div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 4 }}><strong>基线：</strong>{cur.baseline}</div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 4 }}><strong>目标：</strong>{cur.targetKpi}</div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 8 }}><strong>成功标准：</strong>{cur.successCriteria}</div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>输出与护栏</div>
                <div className="wb-flex" style={{ flexWrap: 'wrap', marginBottom: 6 }}>
                  {(cur.outputs || []).map((o: string) => (
                    <Tag key={o} color="blue" style={{ marginInlineEnd: 0 }}>{o}</Tag>
                  ))}
                </div>
                {(cur.guardrails || []).map((g: string, i: number) => (
                  <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>· {g}</div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16, marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>场景包（可复制资产）</span>
            <span className="wb-subtle">数据接口 + 任务模板 + 技能/工具 + 输出模板 + 验收规则 + 护栏</span>
          </div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={packages}
            columns={[
              { title: '场景包', render: (_: any, p: any) => <div><strong style={{ fontSize: 13 }}>{p.name}</strong><div className="wb-subtle">{p.version} · {p.assets.length} 项资产</div></div> },
              { title: '复用率', dataIndex: 'reusePct', width: 70, render: (v: number) => `${v}%` },
              { title: '复制周期', dataIndex: 'replicationWeeks', width: 76, render: (v: number) => `${v} 周` },
              { title: '状态', dataIndex: 'status', width: 76, render: (v: string) => <StatusTag status={v} /> }
            ]}
          />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>90 天冲刺与关键交付物</span>
            <span className="wb-subtle">D1 立项书 → D5 两个场景 MVP → D7 场景包与复制手册 V1 → D8 Go/No-Go</span>
          </div>
          <Steps
            direction="vertical"
            size="small"
            current={2}
            items={[
              { title: 'S1 基线与范围（2 周）', description: 'D1 灯塔场景立项书与价值基线；D2 数据与系统连接清单' },
              { title: 'S2 底座与配置（4 周）', description: 'D3 任务单/知识/技能配置；D4 接口、权限与审计基线' },
              { title: 'S3 两个场景 MVP（4 周）', description: 'D5 真实用户端到端任务；人工审批与业务回执' },
              { title: 'S4 评效果与复制（3 周）', description: 'D6 评测与价值报告；D7 场景包与复制手册；D8 规模化方案' }
            ]}
          />
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <span>阶段门检查清单</span>
          <span className="wb-subtle">任一“否”形成整改计划；高风险项未关闭时不进入下一阶段（当前身份：{user?.roleName}）</span>
        </div>
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 12.5 }}>阶段门：M1（第 6 个月 · 验证）→ M2（第 12 个月 · 复制周期缩短 ≥50%）→ M3（第 18 个月 · 5–8 场景包、10–15 客户）→ M4（第 30 个月 · 伙伴交付 ≥30%、进入 3 个行业）。</span>} />
        <div className="wb-grid wb-grid-2" style={{ gap: 14 }}>
          {gates.map((g) => {
            const done = (g.checklist || []).filter((c: any) => c.passed).length
            const total = (g.checklist || []).length
            return (
              <div key={g.id} className="wb-card" style={{ background: '#fbfcfe' }}>
                <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 650 }}>
                      {g.milestone} · {g.title}
                    </div>
                    <div className="wb-subtle">{g.month} · 必须回答：{g.questions}</div>
                  </div>
                  <div className="wb-flex" style={{ flexShrink: 0 }}>
                    <Tag color={done === total ? 'green' : 'blue'} style={{ marginInlineEnd: 0 }}>
                      {done}/{total}
                    </Tag>
                    <StatusTag status={g.status} />
                  </div>
                </div>
                <Progress percent={total ? Math.round((done / total) * 100) : 0} size="small" style={{ margin: '6px 0' }} />
                <div className="wb-stack" style={{ gap: 4 }}>
                  {(g.checklist || []).map((c: any, i: number) => (
                    <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12.5 }}>
                      <Checkbox checked={c.passed} onChange={() => toggleGate(g, i)} />
                      <div>
                        <strong>{c.dimension}</strong>：{c.standard}
                        {c.note ? <span className="wb-subtle">（{c.note}）</span> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
