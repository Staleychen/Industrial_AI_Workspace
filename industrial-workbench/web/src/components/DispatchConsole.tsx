import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Modal, Select, Spin, Table, Tag, Tooltip } from 'antd'
import { message } from '../utils/feedback'
import {
  ApartmentOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DeploymentUnitOutlined,
  ExperimentOutlined,
  FileDoneOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
  ToolOutlined,
  WarningOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { Loading, ErrorBox, StatCard, StatusTag, formatDateTime, timeAgo } from './common'
import MarkdownView from './MarkdownView'
import ArtifactBody from './ArtifactViewer'

const SCENARIO_ICON: Record<string, React.ReactNode> = {
  tool: <ToolOutlined />,
  safety: <SafetyCertificateOutlined />,
  kitting: <DeploymentUnitOutlined />,
  energy: <ThunderboltOutlined />,
  design: <ExperimentOutlined />,
  safetyApp: <SafetyCertificateOutlined />
}

const FIELD_LABEL: Record<string, string> = {
  tag: '位号', name: '名称', value: '数值', unit: '单位', alarm_state: '状态', alarm_high: '报警上限', warn_high: '预警上限',
  equipment_code: '设备', measurement: '测点表', sensor_name: '测点', min: '最小', max: '最大', avg: '均值', latest: '最新',
  slope_per_hour: '斜率/小时', trend: '趋势', anomaly: '异常', browse_name: 'BrowseName', display_name: '显示名称', data_type: '类型', quality: '质量',
  test_no: '化验单号', moisture_pct: '水分%', fe_ppm: '铁谱 ppm', viscosity_40c: '粘度', acid_value: '酸值', result: '结果', tested_at: '检验时间',
  plan_no: '计划号', task: '维保任务', cycle: '周期', last_done: '上次执行', next_due: '下次到期', owner: '负责人', status: '状态',
  part_code: '备件编码', stock_qty: '库存', safety_stock: '安全库存', location: '库位', lead_time_days: '交期(天)', spec: '规格',
  material_code: '物料编码', material_name: '物料名称', warehouse: '仓库', qty: '数量', available_qty: '可用量', sku: 'SKU', batch_no: '批次',
  order_no: '工单号', product: '产品', line: '产线', plan_qty: '计划量', done_qty: '完成量', progress_pct: '进度%', planned_end: '计划完工',
  planned_start: '计划开始', customer: '客户', remark: '说明', code: '编号', defect_type: '缺陷类型', severity: '严重度', station: '工位', found_at: '发现时间',
  inspect_no: '检验单号', inspect_type: '检验类型', item: '检验对象', sample_qty: '抽样数', ng_qty: '不合格数', inspector: '检验员', inspect_time: '检验时间',
  capa_no: 'CAPA 编号', source: '来源', issue: '问题', action: '措施', due_date: '期限', report_no: '报告编号', progress: '进度',
  process: '工序', operator: '操作员', shift: '班次', qty_ok: '合格数', qty_ng: '不良数', start_time: '开始时间', end_time: '结束时间', note: '备注',
  param: '参数', spec_min: '下限', spec_max: '上限', source_doc: '来源文件', version: '版本', doc_no: '文件号', title: '标题', doc_type: '类型',
  so_no: '销售订单', priority: '优先级', linked_order: '关联工单', linked_ref: '关联', amount: '金额', material: '材料', tensile_mpa: '抗拉 MPa', hardness_hrc: '硬度 HRC', composition_ok: '成分合格',
  date: '日期', area: '区域', kwh: '用电 kWh', baseline_kwh: '基线 kWh', deviation_pct: '偏差%', saving_kwh: '节电 kWh',
  month: '月份', revenue: '收入', energy_cost: '能源成本', material_cost: '材料成本', gross_profit: '毛利', gross_margin: '毛利率%',
  eco_no: 'ECO 编号', affected_item: '受影响对象', reason: '原因', impact_level: '影响等级', requester: '发起人', submitted_at: '提交时间', target_date: '目标日期', description: '描述',
  permit_no: '许可编号', type: '类型', work_content: '作业内容', applicant: '申请人', approver: '审批人', valid_from: '生效时间', risk_level: '风险等级',
  id: '编号', level: '等级', rectify_deadline: '整改期限', output_qty: '产量', oee: 'OEE', fpy: 'FPY', downtime_min: '停机 min',
  child_part: '子件', child_name: '子件名称', parent_part: '父件', parent_name: '父件名称', find_no: '序号', bom_line: 'BOM 行',
  eco_no2: 'ECO', fault_no: '故障单号', created_at: '创建时间', reference: '关联单据', outbound_no: '出库单号', inbound_no: '入库单号',
  score: '分值', actual: '实际值'
}

const INSIGHT_META: Record<string, any> = {
  risk: { label: '风险', color: '#E45757', bg: '#fff2f0', border: '#ffccc7', icon: <CloseCircleOutlined /> },
  warn: { label: '关注', color: '#D48806', bg: '#fffbe6', border: '#ffe58f', icon: <WarningOutlined /> },
  ok: { label: '有利', color: '#2F9E6E', bg: '#f0fbf5', border: '#b7ebd2', icon: <CheckCircleOutlined /> },
  info: { label: '信息', color: '#2A80E9', bg: '#f0f6ff', border: '#bcd9ff', icon: <InfoCircleOutlined /> }
}

function RecordTable({ records }: { records: any[] }) {
  if (!records?.length) return <div className="wb-subtle">无返回记录</div>
  const keys = Object.keys(records[0]).filter((k) => !k.startsWith('__')).slice(0, 9)
  const columns = keys.map((k) => ({
    title: FIELD_LABEL[k] || k,
    dataIndex: k,
    key: k,
    render: (v: any) => {
      if (v === null || v === undefined || v === '') return <span className="wb-subtle">—</span>
      if (typeof v === 'object') return <span className="wb-mono" style={{ fontSize: 11.5 }}>{JSON.stringify(v)}</span>
      return String(v)
    }
  }))
  return (
    <Table
      size="small"
      pagination={false}
      rowKey={(_, i) => String(i)}
      dataSource={records}
      columns={columns}
      scroll={{ x: 'max-content' }}
      style={{ marginTop: 4 }}
    />
  )
}

function StepCard({ step, expanded, onToggle }: { step: any; expanded: boolean; onToggle: () => void }) {
  return (
    <div className="dispatch-step">
      <div className="dispatch-step-dot" style={{ background: step.systemColor }}>{step.seq}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Tag style={{ background: step.systemColor, color: '#fff', borderColor: 'transparent', marginInlineEnd: 0, fontWeight: 600 }}>{step.systemCode}</Tag>
            <strong style={{ fontSize: 13.5 }}>{step.action}</strong>
          </div>
          <span className="wb-subtle" style={{ whiteSpace: 'nowrap', marginLeft: 8 }}>{step.protocol} · {step.durationMs} ms · {step.total} 条</span>
        </div>
        <div className="wb-mono" style={{ color: 'var(--color-text-3)', marginTop: 4, wordBreak: 'break-all' }}>{step.query}</div>
        <div className="dispatch-highlight" style={{ borderLeftColor: step.systemColor }}>{step.highlight}</div>
        <div className="wb-muted" style={{ fontSize: 12.5 }}>{step.summary}</div>
        {step.records?.length ? (
          <div style={{ marginTop: 4 }}>
            <Button size="small" type="link" style={{ paddingLeft: 0 }} onClick={onToggle}>
              {expanded ? '收起返回数据' : `查看返回数据（${step.total} 条）`}
            </Button>
            {expanded ? <RecordTable records={step.records} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function DispatchConsole() {
  const navigate = useNavigate()
  const scenariosLoader = useLoader('/dispatch/scenarios')
  const modelsLoader = useLoader('/models')
  const runsLoader = useLoader('/dispatch/runs', { limit: 12 })
  const [scenarioKey, setScenarioKey] = useState('equipment_overhaul')
  const [modelCode, setModelCode] = useState('auto')
  const [question, setQuestion] = useState('')
  const [run, setRun] = useState<any>(null)
  const [running, setRunning] = useState(false)
  const [reveal, setReveal] = useState(0)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [artifactOpen, setArtifactOpen] = useState(false)
  const [loadingRunId, setLoadingRunId] = useState('')
  const reqTokenRef = useRef(0)

  const scenarios: any[] = scenariosLoader.data?.scenarios || []
  const models: any[] = modelsLoader.data?.models || []
  const runs: any[] = runsLoader.data?.runs || []
  const selected = useMemo(() => scenarios.find((s) => s.key === scenarioKey) || null, [scenarios, scenarioKey])

  useEffect(() => {
    if (!selected) return
    setQuestion((prev) => (prev && !running ? prev : selected.question || ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.key])

  useEffect(() => {
    if (!run) return
    const len = run.steps?.length || 0
    if (reveal >= len) return
    const t = setTimeout(() => setReveal((v) => Math.min(len, v + 1)), 140)
    return () => clearTimeout(t)
  }, [run, reveal])

  const selectScenario = (key: string) => {
    if (running) {
      message.warning('正在执行综合调度，请稍候…')
      return
    }
    reqTokenRef.current += 1
    setLoadingRunId('')
    setScenarioKey(key)
    setRun(null)
    setReveal(0)
    setExpanded({})
    const sc = scenarios.find((s) => s.key === key)
    if (sc) setQuestion(sc.question || '')
  }

  const startRun = async () => {
    if (!selected || running) return
    const token = ++reqTokenRef.current
    setLoadingRunId('')
    setRunning(true)
    setRun(null)
    setReveal(0)
    setExpanded({})
    try {
      const res = await api.post('/dispatch/run', { scenarioKey: selected.key, modelCode, question: question.trim() || selected.question })
      if (token !== reqTokenRef.current) return
      setRun(res)
      runsLoader.reload()
    } catch (e: any) {
      if (token === reqTokenRef.current) message.error(e.message || '综合调度执行失败')
    } finally {
      if (token === reqTokenRef.current) setRunning(false)
    }
  }

  const openHistory = async (item: any) => {
    if (running) {
      message.warning('正在执行综合调度，请稍候…')
      return
    }
    if (item.id === run?.id) return
    const token = ++reqTokenRef.current
    setLoadingRunId(item.id)
    try {
      const res = await api.get(`/dispatch/runs/${item.id}`)
      if (token !== reqTokenRef.current) return
      setRun(res)
      setReveal(res.steps?.length || 0)
      setExpanded({})
      setScenarioKey(res.scenarioKey)
    } catch (e: any) {
      if (token === reqTokenRef.current) message.error(e.message || '加载调度记录失败')
    } finally {
      if (token === reqTokenRef.current) setLoadingRunId('')
    }
  }

  if (scenariosLoader.loading && !scenariosLoader.data) return <Loading text="正在加载综合调度场景…" />
  if (scenariosLoader.error) return <ErrorBox message={scenariosLoader.error} onRetry={scenariosLoader.reload} />

  const visibleSteps = run ? (run.steps || []).slice(0, reveal) : []
  const currentStep = run && reveal < (run.steps?.length || 0) ? run.steps[reveal] : null
  const systemsTotal = scenarios.reduce((m, s) => {
    s.systems?.forEach((x: any) => m.add(x.id))
    return m
  }, new Set<string>()).size

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-grid wb-grid-4">
        <StatCard title="企业系统" value={11} suffix="套" icon={<ApartmentOutlined />} hint="业务 / 数据 / 现场 / 仓储系统实例" />
        <StatCard title="综合调度场景" value={scenarios.length} suffix="个" icon={<ThunderboltOutlined />} color="#7C5CFC" hint={`覆盖 ${systemsTotal} 套系统的跨系统联合查询`} />
        <StatCard title="已配置模型" value={models.length} suffix="个" icon={<ExperimentOutlined />} color="#13A8A8" hint="自动路由按数据敏感度 / 任务类型选择" />
        <StatCard title="调度记录" value={runs.length} suffix="次" color="#3CAD87" icon={<ClockCircleOutlined />} hint="工具调用轨迹、报告与审批全程留痕" />
      </div>

      <div className="dispatch-layout">
        <div className="wb-stack" style={{ gap: 12 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>调度场景</span>
              <span className="wb-subtle">选择业务目标</span>
            </div>
            <div className="wb-stack" style={{ gap: 8 }}>
              {scenarios.map((sc) => (
                <div
                  key={sc.key}
                  className={`dispatch-scenario ${sc.key === scenarioKey ? 'active' : ''}`}
                  onClick={() => selectScenario(sc.key)}
                >
                  <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                    <div className="wb-flex" style={{ alignItems: 'flex-start', gap: 8 }}>
                      <span className="dispatch-scenario-icon">{SCENARIO_ICON[sc.icon] || <ThunderboltOutlined />}</span>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{sc.title}</div>
                        <div className="wb-subtle" style={{ marginTop: 1 }}>{sc.subtitle}</div>
                      </div>
                    </div>
                    {sc.hasApproval ? <Tag color="orange" style={{ marginInlineEnd: 0 }}>含审批草案</Tag> : null}
                  </div>
                  <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap', gap: 4 }}>
                    {(sc.systems || []).slice(0, 6).map((x: any) => (
                      <span key={x.id} className="sys-code-pill" style={{ background: `${x.color}18`, color: x.color, borderColor: `${x.color}44` }}>{x.code}</span>
                    ))}
                    {(sc.systems || []).length > 6 ? <span className="sys-code-pill">+{sc.systems.length - 6}</span> : null}
                  </div>
                  <div className="wb-subtle" style={{ marginTop: 6 }}>
                    推荐模型：{sc.recommendedModel?.name || '自动路由'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>模型与调度指令</span>
              <span className="wb-subtle">模型可替换，业务逻辑不锁死</span>
            </div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>调度模型</div>
            <Select
              style={{ width: '100%' }}
              value={modelCode}
              disabled={running}
              onChange={setModelCode}
              options={[
                { value: 'auto', label: 'auto（自动路由 · 按数据敏感度与任务类型选择）' },
                ...models.map((m: any) => ({ value: m.code, label: `${m.name} · ${m.dataLevel} · ${m.provider}` }))
              ]}
            />
            {selected?.recommendedModel ? (
              <div className="wb-subtle" style={{ marginTop: 6, lineHeight: 1.6 }}>
                <b>自动路由建议：</b>{selected.recommendedModel.name}（{selected.recommendedModel.modelType} · {selected.recommendedModel.dataLevel}）<br />
                {selected.recommendedModel.reason}
              </div>
            ) : null}
            <div className="wb-subtle" style={{ margin: '12px 0 4px' }}>调度目标</div>
            <Input.TextArea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={running}
              autoSize={{ minRows: 3, maxRows: 6 }}
              placeholder="描述需要跨系统综合调度的业务目标…"
            />
            <Button
              type="primary"
              block
              size="large"
              style={{ marginTop: 10 }}
              icon={<ThunderboltOutlined />}
              loading={running}
              onClick={startRun}
            >
              {running ? '跨系统综合调度中…' : '开始综合调度'}
            </Button>
            <div className="wb-subtle" style={{ marginTop: 8, lineHeight: 1.6 }}>
              模型负责意图理解、结果解释与报告生成；系统查询与指标计算由确定性工具完成；任何写操作进入人工审批 + 回执。
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>历史调度记录</span>
              <Button size="small" type="text" icon={<ReloadOutlined />} onClick={runsLoader.reload} />
            </div>
            {runs.length ? (
              <div className="wb-stack" style={{ gap: 6 }}>
                {runs.slice(0, 8).map((r: any) => (
                  <div
                    key={r.id}
                    className={`dispatch-run-item ${run?.id === r.id ? 'active' : ''}`}
                    onClick={() => openHistory(r)}
                  >
                    <div className="wb-flex-between">
                      <span className="wb-mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>{r.code}</span>
                      <span className="wb-subtle">{timeAgo(r.createdAt)}</span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 550, marginTop: 2 }}>{r.title}</div>
                    <div className="wb-subtle" style={{ marginTop: 2 }}>
                      {r.modelName} · {r.stepCount} 步{r.approval ? ` · 审批 ${r.approval.code}` : ''}
                      {loadingRunId === r.id ? ' · 加载中…' : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="wb-subtle">暂无调度记录，执行一次综合调度后将在此显示。</div>
            )}
          </div>
        </div>

        <div className="wb-stack" style={{ gap: 16, minWidth: 0 }}>
          {!run ? (
            <div className="wb-card" style={{ minHeight: 420, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {running ? (
                <div style={{ textAlign: 'center' }}>
                  <Spin size="large" />
                  <div style={{ marginTop: 12, fontWeight: 600 }}>正在执行综合调度…</div>
                  <div className="wb-subtle" style={{ marginTop: 6 }}>
                    模型路由 → 连接器权限校验 → 跨系统工具调用 → 结果关联分析 → 生成调度报告与审批草案
                  </div>
                  {selected ? (
                    <div className="wb-flex" style={{ justifyContent: 'center', marginTop: 10, flexWrap: 'wrap', gap: 4 }}>
                      {(selected.systems || []).map((x: any) => (
                        <span key={x.id} className="sys-code-pill" style={{ background: `${x.color}18`, color: x.color, borderColor: `${x.color}44` }}>{x.code}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div style={{ textAlign: 'center', maxWidth: 560 }}>
                  <div style={{ fontSize: 38, color: 'var(--primary)', marginBottom: 6 }}><ThunderboltOutlined /></div>
                  <div style={{ fontWeight: 650, fontSize: 16 }}>跨系统综合调度台</div>
                  <div className="wb-muted" style={{ marginTop: 8, lineHeight: 1.7 }}>
                    选择左侧调度场景与模型，点击「开始综合调度」。工作台将按场景编排跨系统工具调用：读取实时/业务数据、关联分析、生成调度结论与报告；涉及写入的动作自动生成审批草案，审批通过后写入目标系统并返回回执。
                  </div>
                  {selected ? (
                    <Alert
                      style={{ marginTop: 14, textAlign: 'left' }}
                      type="info"
                      showIcon
                      message={<span style={{ fontSize: 12.5 }}>{selected.description}</span>}
                    />
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="wb-card">
                <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div className="wb-subtle">
                      {run.code} · {formatDateTime(run.createdAt)} · 发起人 {run.createdByName}
                    </div>
                    <div style={{ fontWeight: 650, fontSize: 17, marginTop: 2 }}>{run.title}</div>
                    <div className="wb-muted" style={{ marginTop: 4 }}>{run.question}</div>
                  </div>
                  <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                    <Tag color="purple" style={{ marginInlineEnd: 0 }}>模型：{run.modelName}</Tag>
                    <Tag color="blue" style={{ marginInlineEnd: 0 }}>{(run.metrics?.provider || 'local').includes('openai') ? '模型增强' : '本地确定性 + 模型路由'}</Tag>
                    <Tag color="green" style={{ marginInlineEnd: 0 }}>状态：{run.status === 'succeeded' ? '已完成' : run.status}</Tag>
                  </div>
                </div>
                <div className="wb-flex" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                  <Tag>{run.systems?.length || 0} 个系统协同</Tag>
                  <Tag>{run.steps?.length || 0} 步工具调用</Tag>
                  <Tag>{run.metrics?.recordCount || 0} 条业务记录</Tag>
                  <Tag>{run.metrics?.totalTokens || 0} tokens</Tag>
                  <Tag>成本 ¥{Number(run.metrics?.cost || 0).toFixed(3)}</Tag>
                  <Tag>用时 {(Number(run.metrics?.durationMs || 0) / 1000).toFixed(2)} s</Tag>
                </div>
                {run.metrics?.routeReason ? (
                  <div className="wb-subtle" style={{ marginTop: 8 }}>
                    <b>模型路由：</b>{run.metrics.routeReason}
                  </div>
                ) : null}
              </div>

              <div className="wb-card">
                <div className="wb-card-title">
                  <span>跨系统工具调用轨迹</span>
                  <span className="wb-subtle">{run.steps.length} 步 · 只读查询 · 全程审计留痕</span>
                </div>
                <div>
                  {visibleSteps.map((step: any) => (
                    <StepCard
                      key={step.seq}
                      step={step}
                      expanded={!!expanded[step.seq]}
                      onToggle={() => setExpanded((e) => ({ ...e, [step.seq]: !e[step.seq] }))}
                    />
                  ))}
                  {currentStep ? (
                    <div className="wb-flex" style={{ padding: '10px 0 4px', color: 'var(--color-text-2)', fontSize: 13 }}>
                      <Spin size="small" />
                      <span style={{ marginLeft: 8 }}>
                        正在调用 {currentStep.systemCode} · {currentStep.action}…
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              {reveal >= (run.steps?.length || 0) ? (
                <>
                  <div className="wb-card">
                    <div className="wb-card-title">
                      <span>跨系统发现与风险</span>
                      <span className="wb-subtle">{run.insights.length} 条洞察</span>
                    </div>
                    <div className="wb-grid wb-grid-2">
                      {(run.insights || []).map((ins: any, i: number) => {
                        const meta = INSIGHT_META[ins.level] || INSIGHT_META.info
                        return (
                          <div key={i} className="dispatch-insight" style={{ background: meta.bg, borderColor: meta.border }}>
                            <div className="wb-flex" style={{ alignItems: 'flex-start', gap: 8 }}>
                              <span style={{ color: meta.color, fontSize: 15, marginTop: 1 }}>{meta.icon}</span>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 13.2, color: meta.color }}>
                                  <Tag style={{ background: meta.color, color: '#fff', borderColor: 'transparent', marginInlineEnd: 6, fontSize: 11 }}>{meta.label}</Tag>
                                  {ins.title}
                                </div>
                                <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.65 }}>{ins.text}</div>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="wb-card">
                    <div className="wb-card-title">
                      <span>综合结论与建议</span>
                      <span className="wb-subtle">基于各系统实测数据与确定性规则生成</span>
                    </div>
                    <MarkdownView content={run.summary || ''} />
                    {run.recommendations?.length ? (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>建议动作</div>
                        <div className="wb-stack" style={{ gap: 6 }}>
                          {run.recommendations.map((rec: string, i: number) => (
                            <div key={i} className="wb-flex" style={{ alignItems: 'flex-start', gap: 8, fontSize: 13 }}>
                              <span className="dispatch-rec-no">{i + 1}</span>
                              <span>{rec}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <Alert
                      style={{ marginTop: 14 }}
                      type="warning"
                      showIcon
                      message={<span style={{ fontSize: 12.5 }}>调度结果基于各业务系统只读查询与确定性规则计算；涉及 CMMS / QMS / ERP 等写入的动作均生成审批草案，须经对应角色人工审批后执行并返回回执。请核对数据时效性与现场实际情况。</span>}
                    />
                  </div>

                  <div className="wb-grid wb-grid-2">
                    <div className="wb-card">
                      <div className="wb-card-title">
                        <span>调度报告交付物</span>
                        <FileDoneOutlined style={{ color: 'var(--primary)' }} />
                      </div>
                      {run.artifact ? (
                        <>
                          <div className="wb-flex-between">
                            <div>
                              <div style={{ fontWeight: 600 }}>{run.artifact.title}</div>
                              <div className="wb-subtle" style={{ marginTop: 3 }}>{run.artifact.code} · {run.artifact.type === 'dispatch_report' ? '跨系统综合调度报告' : run.artifact.type}</div>
                            </div>
                            <StatusTag status={run.artifact.status} />
                          </div>
                          <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8 }}>
                            已保存至交付中心，含完整工具调用轨迹、返回数据、洞察与建议，可预览、签署、归档与下载。
                          </div>
                          <div className="wb-flex" style={{ marginTop: 10 }}>
                            <Button type="primary" size="small" icon={<FileTextOutlined />} onClick={() => setArtifactOpen(true)}>
                              预览调度报告
                            </Button>
                            <Button size="small" onClick={() => navigate('/artifacts')}>前往交付中心</Button>
                          </div>
                        </>
                      ) : (
                        <div className="wb-subtle">本次调度未生成交付物</div>
                      )}
                    </div>

                    <div className="wb-card">
                      <div className="wb-card-title">
                        <span>受控写审批</span>
                        <SafetyCertificateOutlined style={{ color: '#D48806' }} />
                      </div>
                      {run.approval ? (
                        <>
                          <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{run.approval.title}</div>
                            <StatusTag status={run.approval.status} kind="approval" />
                          </div>
                          <div className="wb-subtle" style={{ marginTop: 4 }}>
                            {run.approval.code} · {run.approval.preview?.system || '受控写'} · {run.approval.preview?.action || run.approval.actionType}
                          </div>
                          <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8 }}>
                            审批通过后将由受控写入适配器执行写入并返回回执（幂等键防重复写入）；可在审批中心查看预览、影响评估与时间线。
                          </div>
                          {run.approval.receipt ? (
                            <Alert
                              style={{ marginTop: 8 }}
                              type="success"
                              showIcon
                              message={<span style={{ fontSize: 12.5 }}>回执 {run.approval.receipt.receiptNo}：{run.approval.receipt.message}</span>}
                            />
                          ) : null}
                          <div className="wb-flex" style={{ marginTop: 10 }}>
                            <Button type="primary" size="small" onClick={() => navigate('/approvals')}>前往审批中心</Button>
                          </div>
                        </>
                      ) : (
                        <div className="wb-subtle">本场景为只读综合分析，不涉及写入动作；如需下发工单/措施，可在对应系统工作台或审批中心发起受控写草案。</div>
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>

      <Modal
        open={artifactOpen}
        onCancel={() => setArtifactOpen(false)}
        width={960}
        title={run?.artifact ? `${run.artifact.title} · ${run.artifact.code}` : '调度报告'}
        footer={[
          <Button key="go" type="primary" onClick={() => { setArtifactOpen(false); navigate('/artifacts') }}>前往交付中心</Button>,
          <Button key="close" onClick={() => setArtifactOpen(false)}>关闭</Button>
        ]}
      >
        {run?.artifact ? <ArtifactBody artifact={run.artifact} /> : null}
      </Modal>
    </div>
  )
}
