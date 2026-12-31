import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Descriptions, Drawer, Input, InputNumber, Modal, Progress, Select, Spin, Table, Tag } from 'antd'
import { message } from '../utils/feedback'
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  ClockCircleOutlined,
  DatabaseOutlined,
  EditOutlined,
  HeartOutlined,
  ReloadOutlined,
  SearchOutlined,
  AppstoreOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatusTag, formatDateTime, timeAgo } from '../components/common'
import EChart from '../components/Charts'
import SystemBizWorkspace from './SystemBizWorkspace'

const ACCESS: Record<string, { label: string; color: string }> = {
  read: { label: '只读', color: 'blue' },
  write_suggest: { label: '建议型写', color: 'gold' },
  write_controlled: { label: '受控写（需审批）', color: 'orange' }
}

function statusColor(v: string): string {
  const s = String(v || '')
  if (/报警|异常|缺货|缺料|延期|逾期|离线|不合格|已驳回|冻结|拒绝|故障|高危/.test(s)) return 'red'
  if (/预警|待检|待排产|进行中|生产中|在途|待审批|待收货|待上架|质检中|即将到期|偏低|试制|设计中|审批中|校准中|执行中|待验证|让步接收|低于安全库存|处理中|待派工|空闲|停用|维护中/.test(s)) return 'orange'
  if (/正常|合格|已完成|已修复|在线|活动|已关闭|已到货|已出库|已发货|已实施|已批准|已恢复|量产|运行|现行|受控|完成|充足|预期|通过|已到货|有效/.test(s)) return 'green'
  return 'blue'
}

function renderRaw(v: any): React.ReactNode {
  if (v === null || v === undefined || v === '') return <span className="wb-subtle">—</span>
  if (typeof v === 'object') return <pre className="wb-mono" style={{ margin: 0, whiteSpace: 'pre-wrap', background: '#f7f9fc', padding: 8, borderRadius: 6 }}>{JSON.stringify(v, null, 2)}</pre>
  return <span>{String(v)}</span>
}

export default function SystemWorkspacePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const overviewLoader = useLoader(`/systems/${id}/overview`)
  const overviewData = overviewLoader.data
  const overview =
    overviewData && (overviewData.system?.id === id || String(overviewData.system?.code || '').toLowerCase() === String(id).toLowerCase())
      ? overviewData
      : null
  const [activeRes, setActiveRes] = useState('')
  const [q, setQ] = useState('')
  const [data, setData] = useState<any>(null)
  const [resLoading, setResLoading] = useState(false)
  const [resError, setResError] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [tick, setTick] = useState(0)
  const [checking, setChecking] = useState(false)
  const [health, setHealth] = useState<any>(null)
  const [tsTag, setTsTag] = useState('')
  const [series, setSeries] = useState<any>(null)
  const [seriesLoading, setSeriesLoading] = useState(false)
  const [draftOpen, setDraftOpen] = useState(false)
  const [draftForm, setDraftForm] = useState<any>({})
  const [draftSubmitting, setDraftSubmitting] = useState(false)
  const [draftResult, setDraftResult] = useState<any>(null)
  const [viewMode, setViewMode] = useState<'biz' | 'resources'>('biz')

  useEffect(() => {
    setActiveRes('')
    setQ('')
    setData(null)
    setDetail(null)
    setDraftResult(null)
    setTsTag('')
    setSeries(null)
    setViewMode('biz')
  }, [id])

  useEffect(() => {
    if (!overview) return
    const res = overview.resources || []
    setActiveRes((prev) => (res.some((r: any) => r.key === prev) ? prev : overview.primaryResource || res[0]?.key || ''))
    if (overview.timeseries?.measurements?.length) {
      setTsTag((prev) => (prev && overview.timeseries.measurements.some((m: any) => m.value === prev) ? prev : overview.timeseries.measurements[0].value))
    }
  }, [overview])

  useEffect(() => {
    if (!activeRes || !overview) return
    let alive = true
    setData(null)
    setResLoading(true)
    setResError('')
    api
      .get(`/systems/${id}/resources/${activeRes}`, { q: q || undefined })
      .then((res) => {
        if (alive) setData(res)
      })
      .catch((e: any) => {
        if (alive) {
          setData(null)
          setResError(e.message || '加载失败')
        }
      })
      .finally(() => {
        if (alive) setResLoading(false)
      })
    return () => {
      alive = false
    }
  }, [id, activeRes, q, tick, overview?.system?.id])

  useEffect(() => {
    if (!tsTag || !overview?.timeseries) return
    let alive = true
    setSeriesLoading(true)
    setSeries(null)
    api
      .get(`/systems/${id}/series`, { measurement: tsTag })
      .then((res) => {
        if (alive) setSeries(res)
      })
      .catch(() => {
        if (alive) setSeries(null)
      })
      .finally(() => {
        if (alive) setSeriesLoading(false)
      })
    return () => {
      alive = false
    }
  }, [id, tsTag, overview?.system?.id])

  const resDef = useMemo(() => {
    const res = overview?.resources || []
    return res.find((r: any) => r.key === activeRes) || data?.resource || null
  }, [overview, activeRes, data])

  if (overviewLoader.loading && !overview) return <Loading text="正在加载系统工作台…" />
  if (overviewLoader.error) return <ErrorBox message={overviewLoader.error} onRetry={overviewLoader.reload} />
  if (!overview) return <Loading text="正在加载系统工作台…" />

  const sys = overview.system
  const acc = ACCESS[sys.accessLevel] || { label: sys.accessLevel, color: 'default' }
  const rows: any[] = data?.rows || []
  const columns = (resDef?.fields || []).map((f: any) => ({
    title: f.label,
    dataIndex: f.k,
    key: f.k,
    render: (v: any) => {
      if (v === null || v === undefined || v === '') return <span className="wb-subtle">—</span>
      if (f.type === 'progress') {
        const n = Number(v) || 0
        return (
          <div style={{ minWidth: 86 }}>
            <Progress percent={Math.min(100, n)} size="small" style={{ marginBottom: 0 }} />
            <span className="wb-subtle">{n}%</span>
          </div>
        )
      }
      if (f.type === 'status') return <Tag color={statusColor(String(v))} style={{ marginInlineEnd: 0 }}>{String(v)}</Tag>
      if (f.type === 'mono') return <span className="wb-mono">{String(v)}</span>
      if (f.type === 'num' && typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString('en-US') : String(v)
      if (typeof v === 'object') return <span className="wb-mono" style={{ fontSize: 11.5 }}>{JSON.stringify(v)}</span>
      return String(v)
    }
  }))

  const reloadAll = () => {
    overviewLoader.reload()
    setTick((t) => t + 1)
  }

  const runHealth = async () => {
    setChecking(true)
    try {
      const res = await api.post(`/connectors/${sys.id}/test`, {})
      setHealth(res)
      overviewLoader.reload()
    } catch (e: any) {
      message.error(e.message || '健康检查失败')
    } finally {
      setChecking(false)
    }
  }

  const openDraft = (d: any) => {
    if (d.resource === 'work_orders') {
      setDraftForm({
        equipment_code: 'M-101',
        title: '主轴承检查与润滑处置（综合调度）',
        type: '维修工单',
        priority: '高',
        estimatedHours: 4,
        parts: '主轴承 23244CC/W33（备件库A-A-02-03，领用 1 套）, 锂基润滑脂 NLGI 2 号（补加）, 骨架油封 180×220×18（更换 2 件）',
        productionImpact: '一号喷煤线短时降负荷，影响煤粉产量约 450 t，煤粉成品库存可支撑',
        safetyNotes: '检修须执行停机挂牌上锁（LOTO）与能量隔离，并办理 WP-20261228-01 作业许可'
      })
    } else {
      setDraftForm({
        source: '综合调度',
        issue: '批次 B20261218 烧结裂纹：烧结温度与冷却速率双超工艺窗口',
        action: '锁定烧结温度 1130~1165℃ 与冷却速率 20~30℃ 控制窗口，纳入 SPC 在线监控并设置偏离报警；冻结同批次库存并通知客户',
        owner: '李文博',
        due_date: '2027-01-15',
        linked_ref: 'B20261218'
      })
    }
    setDraftOpen(true)
  }

  const submitDraft = async () => {
    const d = overview.drafts?.[0]
    if (!d) return
    setDraftSubmitting(true)
    try {
      const res = await api.post(`/systems/${sys.id}/drafts`, { resource: d.resource, data: draftForm })
      setDraftOpen(false)
      setDraftResult(res.approval)
      message.success(`已生成审批单 ${res.approval.code}，请前往审批中心处理`)
    } catch (e: any) {
      message.error(e.message || '提交失败')
    } finally {
      setDraftSubmitting(false)
    }
  }

  const chartOption = series?.series?.length
    ? {
        tooltip: { trigger: 'axis' },
        legend: { top: 0, data: [series.name] },
        grid: { left: 52, right: 28, top: 42, bottom: 34, containLabel: true },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: series.series.map((p: any) => {
            const d = new Date(p.ts)
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
          })
        },
        yAxis: { type: 'value', name: series.unit },
        series: [
          {
            name: series.name,
            type: 'line',
            smooth: true,
            showSymbol: false,
            data: series.series.map((p: any) => p.value),
            lineStyle: { width: 2 },
            areaStyle: { opacity: 0.08 },
            markLine: {
              symbol: 'none',
              label: { formatter: '{b} {c}' },
              data: [
                ...(series.warnHigh != null ? [{ yAxis: series.warnHigh, name: '预警', lineStyle: { color: '#F3AD48', type: 'dashed' } }] : []),
                ...(series.alarmHigh != null ? [{ yAxis: series.alarmHigh, name: '报警', lineStyle: { color: '#E45757', type: 'dashed' } }] : [])
              ]
            }
          }
        ]
      }
    : null

  if (viewMode === 'biz') {
    return (
      <div className="page-wrap">
        <PageHeader
          title={
            <span className="wb-flex" style={{ gap: 10, flexWrap: 'wrap' }}>
              <span className="sys-logo" style={{ background: sys.color, width: 38, height: 38, fontSize: sys.code.length > 4 ? 10 : 12 }}>{sys.code}</span>
              <span>{sys.name}</span>
              <Tag color={acc.color} style={{ marginInlineEnd: 0 }}>真实连接器：{acc.label}</Tag>
              <StatusTag status={sys.status} />
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>模拟业务沙箱</Tag>
            </span>
          }
          description={`${sys.subtitle || ''} · ${sys.description}`}
          extra={
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/connections')}>返回连接与模型</Button>
              <Button icon={<ApartmentOutlined />} onClick={() => navigate('/systems')}>企业系统集群</Button>
              <Button icon={<DatabaseOutlined />} onClick={() => setViewMode('resources')}>数据资源浏览</Button>
            </div>
          }
        />
        <SystemBizWorkspace systemId={sys.id} />
      </div>
    )
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title={
          <span className="wb-flex" style={{ gap: 10, flexWrap: 'wrap' }}>
            <span className="sys-logo" style={{ background: sys.color, width: 38, height: 38, fontSize: sys.code.length > 4 ? 10 : 12 }}>{sys.code}</span>
            <span>{sys.name}</span>
            <Tag color={acc.color} style={{ marginInlineEnd: 0 }}>{acc.label}</Tag>
            <StatusTag status={sys.status} />
          </span>
        }
        description={`${sys.subtitle || ''} · ${sys.description}`}
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/connections')}>返回连接与模型</Button>
            <Button type="primary" icon={<AppstoreOutlined />} onClick={() => setViewMode('biz')}>进入业务工作台</Button>
            <Button icon={<ApartmentOutlined />} onClick={() => navigate('/systems')}>企业系统集群</Button>
            <Button icon={<ReloadOutlined />} onClick={reloadAll}>刷新</Button>
          </div>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16 }}>
        <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Tag color="geekblue">协议 {sys.protocol}</Tag>
            <Tag>Owner {sys.owner}</Tag>
            <Tag>端点 {sys.endpoint}</Tag>
            <Tag>延迟 {sys.latencyMs} ms</Tag>
            <Tag>最近检查 {timeAgo(sys.lastHealth)}（{formatDateTime(sys.lastHealth)}）</Tag>
            <Tag color="purple">资源 {overview.resourceCount} 类 / 记录 {overview.totalRecords} 条</Tag>
          </div>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button icon={<HeartOutlined />} loading={checking} onClick={runHealth}>健康检查</Button>
            {(overview.drafts || []).map((d: any) => (
              <Button key={d.resource} type="primary" icon={<EditOutlined />} onClick={() => openDraft(d)}>
                {d.label}
              </Button>
            ))}
          </div>
        </div>
        {sys.accessLevel !== 'read' ? (
          <Alert
            style={{ marginTop: 10 }}
            type="warning"
            showIcon
            message={
              <span style={{ fontSize: 12.5 }}>
                受控写系统：只读查询直接放行；新建 / 修改须先生成审批草案，经人类审批通过后由受控写入适配器执行，并返回幂等回执（回执同步到该系统的资源列表）。
              </span>
            }
          />
        ) : null}
        {draftResult ? (
          <Alert
            style={{ marginTop: 10 }}
            type="success"
            showIcon
            message={<span style={{ fontSize: 13 }}>已生成受控写审批单 <b>{draftResult.code}</b>：{draftResult.title}（{draftResult.status === 'pending' ? '待审批' : draftResult.status}）</span>}
            action={
              <div className="wb-flex">
                <Button size="small" type="primary" onClick={() => navigate('/approvals')}>前往审批中心</Button>
                <Button size="small" onClick={() => setDraftResult(null)}>关闭</Button>
              </div>
            }
          />
        ) : null}
      </div>

      <div className="wb-card" style={{ marginBottom: 16 }}>
        <div className="wb-card-title">
          <span>系统资源</span>
          <span className="wb-subtle">点击切换资源；共 {overview.resources.length} 类</span>
        </div>
        <div className="sys-resource-grid">
          {(overview.resources || []).map((r: any) => (
            <div
              key={r.key}
              className={`sys-resource-card ${activeRes === r.key ? 'active' : ''}`}
              onClick={() => {
                setActiveRes(r.key)
                setQ('')
                setDetail(null)
              }}
            >
              <DatabaseOutlined style={{ color: sys.color, fontSize: 15, marginTop: 2 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="wb-flex-between" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{r.label}</span>
                  <span className="sys-count-pill" style={{ background: `${sys.color}16`, color: sys.color }}>{r.count}</span>
                </div>
                <div className="wb-subtle" style={{ marginTop: 2 }}>{r.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {overview.timeseries ? (
        <div className="wb-card" style={{ marginBottom: 16 }}>
          <div className="wb-card-title">
            <span>时序数据浏览器（{sys.protocol}）</span>
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <Tag color={series?.status === 'alarm' ? 'red' : series?.status === 'warning' ? 'orange' : 'green'}>
                {series?.status === 'alarm' ? '报警' : series?.status === 'warning' ? '预警' : '正常'}
              </Tag>
              {series ? <span className="wb-subtle">最新 {series.latest} {series.unit} · 均值 {series.stats?.mean} · 范围 {series.stats?.min} ~ {series.stats?.max}</span> : null}
              <Select
                size="small"
                style={{ width: 330 }}
                value={tsTag || undefined}
                onChange={setTsTag}
                options={(overview.timeseries.measurements || []).map((m: any) => ({ value: m.value, label: m.label }))}
              />
            </div>
          </div>
          {seriesLoading ? (
            <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin /></div>
          ) : chartOption ? (
            <EChart option={chartOption} height={280} />
          ) : (
            <div className="wb-subtle">选择测点查看最近 24 小时趋势</div>
          )}
        </div>
      ) : null}

      <div className="wb-card">
        <div className="wb-card-title">
          <span>
            {resDef?.label || '资源列表'}
            {resDef?.desc ? <span className="wb-subtle" style={{ fontWeight: 400, marginLeft: 8 }}>{resDef.desc}</span> : null}
          </span>
          <div className="wb-flex">
            <span className="wb-subtle">共 {data?.total ?? rows.length} 条</span>
            <Input.Search
              allowClear
              size="small"
              style={{ width: 250 }}
              placeholder={`在「${resDef?.label || ''}」中搜索…`}
              prefix={<SearchOutlined />}
              onSearch={(v) => setQ(v)}
              onChange={(e) => {
                if (!e.target.value) setQ('')
              }}
            />
          </div>
        </div>
        {resError ? <ErrorBox message={resError} onRetry={() => setTick((t) => t + 1)} /> : null}
        <Table
          size="small"
          rowKey={(r: any) => r.__id || r.__key || JSON.stringify(r)}
          loading={resLoading}
          dataSource={rows}
          columns={[...columns, { title: '', key: '__op', width: 58, fixed: 'right' as const, render: (_: any, r: any) => <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setDetail(r)}>详情</Button> }]}
          pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
          scroll={{ x: 'max-content' }}
          onRow={(r: any) => ({ onClick: () => setDetail(r), style: { cursor: 'pointer' } })}
          locale={{ emptyText: '暂无匹配记录' }}
        />
      </div>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={580}
        title={
          detail ? (
            <span className="wb-flex" style={{ gap: 8 }}>
              <Tag style={{ background: sys.color, color: '#fff', borderColor: 'transparent', marginInlineEnd: 0 }}>{sys.code}</Tag>
              <span>{resDef?.label} · {String(detail[resDef?.keyField] ?? detail.__key ?? '')}</span>
            </span>
          ) : ''
        }
      >
        {detail ? (
          <>
            <Descriptions size="small" column={1} bordered>
              {Object.entries(detail)
                .filter(([k]) => !k.startsWith('__'))
                .map(([k, v]) => {
                  const fieldDef = (resDef?.fields || []).find((f: any) => f.k === k)
                  return (
                    <Descriptions.Item key={k} label={<span>{fieldDef?.label || k}<span className="wb-subtle wb-mono" style={{ marginLeft: 6 }}>{k}</span></span>}>
                      {fieldDef?.type === 'status' && typeof v === 'string' ? <Tag color={statusColor(v)} style={{ marginInlineEnd: 0 }}>{v}</Tag> : renderRaw(v)}
                    </Descriptions.Item>
                  )
                })}
            </Descriptions>
            <div className="wb-subtle" style={{ marginTop: 10 }}>
              记录 ID：{detail.__id || '—'} · 最近更新：{formatDateTime(detail.__updated)} · 数据源：{sys.name}（{sys.protocol}）
            </div>
          </>
        ) : null}
      </Drawer>

      <Modal
        open={draftOpen}
        onCancel={() => setDraftOpen(false)}
        title={overview.drafts?.[0]?.label || '受控写草案'}
        okText="提交审批"
        cancelText="取消"
        confirmLoading={draftSubmitting}
        onOk={submitDraft}
        width={620}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={<span style={{ fontSize: 12.5 }}>受控写操作不会直接写入生产系统：先创建审批草案（含预览、影响评估与幂等键），审批通过后由适配器写入并返回回执。</span>}
        />
        {overview.drafts?.[0]?.resource === 'work_orders' ? (
          <div className="wb-stack" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">设备</div>
              <Select
                style={{ width: '100%' }}
                value={draftForm.equipment_code}
                onChange={(v) => setDraftForm((f: any) => ({ ...f, equipment_code: v }))}
                options={(overview.draftOptions?.equipment || []).map((e: any) => ({ value: e.value, label: e.label }))}
              />
            </div>
            <div>
              <div className="wb-subtle">工单标题</div>
              <Input value={draftForm.title} onChange={(e) => setDraftForm((f: any) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="wb-grid wb-grid-3" style={{ gap: 10 }}>
              <div>
                <div className="wb-subtle">类型</div>
                <Select style={{ width: '100%' }} value={draftForm.type} onChange={(v) => setDraftForm((f: any) => ({ ...f, type: v }))} options={['维修工单', '检查工单', '润滑保养', '校准工单'].map((x) => ({ value: x, label: x }))} />
              </div>
              <div>
                <div className="wb-subtle">优先级</div>
                <Select style={{ width: '100%' }} value={draftForm.priority} onChange={(v) => setDraftForm((f: any) => ({ ...f, priority: v }))} options={['高', '中', '低'].map((x) => ({ value: x, label: x }))} />
              </div>
              <div>
                <div className="wb-subtle">预计工时（h）</div>
                <InputNumber style={{ width: '100%' }} min={0.5} step={0.5} value={draftForm.estimatedHours} onChange={(v) => setDraftForm((f: any) => ({ ...f, estimatedHours: v }))} />
              </div>
            </div>
            <div>
              <div className="wb-subtle">备件清单（逗号分隔）</div>
              <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} value={draftForm.parts} onChange={(e) => setDraftForm((f: any) => ({ ...f, parts: e.target.value }))} />
            </div>
            <div>
              <div className="wb-subtle">生产影响</div>
              <Input value={draftForm.productionImpact} onChange={(e) => setDraftForm((f: any) => ({ ...f, productionImpact: e.target.value }))} />
            </div>
            <div>
              <div className="wb-subtle">安全措施</div>
              <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} value={draftForm.safetyNotes} onChange={(e) => setDraftForm((f: any) => ({ ...f, safetyNotes: e.target.value }))} />
            </div>
          </div>
        ) : (
          <div className="wb-stack" style={{ gap: 10 }}>
            <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
              <div>
                <div className="wb-subtle">来源</div>
                <Input value={draftForm.source} onChange={(e) => setDraftForm((f: any) => ({ ...f, source: e.target.value }))} />
              </div>
              <div>
                <div className="wb-subtle">责任人</div>
                <Select style={{ width: '100%' }} value={draftForm.owner} onChange={(v) => setDraftForm((f: any) => ({ ...f, owner: v }))} options={(overview.draftOptions?.owners || []).map((o: any) => ({ value: o.value, label: o.label }))} />
              </div>
            </div>
            <div>
              <div className="wb-subtle">问题描述</div>
              <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} value={draftForm.issue} onChange={(e) => setDraftForm((f: any) => ({ ...f, issue: e.target.value }))} />
            </div>
            <div>
              <div className="wb-subtle">纠正措施</div>
              <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} value={draftForm.action} onChange={(e) => setDraftForm((f: any) => ({ ...f, action: e.target.value }))} />
            </div>
            <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
              <div>
                <div className="wb-subtle">期限</div>
                <Input value={draftForm.due_date} onChange={(e) => setDraftForm((f: any) => ({ ...f, due_date: e.target.value }))} placeholder="2027-01-15" />
              </div>
              <div>
                <div className="wb-subtle">关联批次 / 单据</div>
                <Input value={draftForm.linked_ref} onChange={(e) => setDraftForm((f: any) => ({ ...f, linked_ref: e.target.value }))} placeholder="B20261218" />
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!health} onCancel={() => setHealth(null)} footer={null} width={640} title={health ? `健康检查 · ${sys.name}` : ''}>
        {health ? (
          <>
            <Alert
              type={health.status === '正常' ? 'success' : 'warning'}
              showIcon
              message={<span style={{ fontSize: 13 }}>状态：{health.status} · 延迟 {health.latencyMs} ms · 权限 {ACCESS[health.accessLevel]?.label || health.accessLevel}</span>}
            />
            <div style={{ marginTop: 10 }}>
              {(health.checks || []).map((c: any) => (
                <div key={c.name} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                  <Tag color={c.passed ? 'green' : 'orange'} style={{ marginInlineEnd: 0 }}>{c.passed ? '通过' : '关注'}</Tag>
                  <div>
                    <strong>{c.name}</strong>
                    <div className="wb-muted" style={{ fontSize: 12.5 }}>{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
            {health.sample ? (
              <div style={{ marginTop: 10 }}>
                <div className="wb-subtle" style={{ marginBottom: 4 }}>数据样例</div>
                <pre className="wb-mono" style={{ background: '#f7f9fc', padding: 10, borderRadius: 8, overflow: 'auto', margin: 0 }}>{JSON.stringify(health.sample, null, 2)}</pre>
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>
    </div>
  )
}
