import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Input, Select, Tag, Alert } from 'antd'
import { message } from '../utils/feedback'
import { PlayCircleOutlined, SaveOutlined, ArrowLeftOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector } from '../store'
import { PageHeader, KeyValue } from '../components/common'

const DEFS: Record<string, any> = {
  equipment: {
    title: '设备诊断与检修方案',
    priority: 'P0',
    level: 'L2',
    goal: '分析设备异常测点，给出根因假设、维修方案与工单草案；不影响当前生产。',
    constraints: '只读设备数据，禁止自动下发参数\n工单草案须审批后写回 CMMS\n结果附证据与人工复核点',
    knowledge: 'M-101 设备手册 v3.2、M-101 振动案例',
    skill: '设备点检与检修',
    systems: 'SCADA（只读）、时序数据库（只读）、CMMS（受控写）',
    approver: '设备主管',
    deliverable: '诊断报告、工单草案、备件建议',
    acceptance: '根因准确率 ≥85%；引用正确率 ≥90%；工单采纳率 ≥70%；结论附测点快照与人工复核点'
  },
  quality: {
    title: '质量分析与 8D',
    priority: 'P0',
    level: 'L2',
    goal: '分析缺陷根因，生成 8D 报告草案与纠正措施清单。',
    constraints: '结论附证据\n质量放行由人签字\n不自动修改 QMS 记录',
    knowledge: '烧结工序工艺操作规程 v2.1、B20260912 8D 案例、检验规范 v1.8',
    skill: '质量分析与 8D',
    systems: 'QMS（只读）、MES（只读）',
    approver: '质量经理',
    deliverable: '8D 报告、纠正措施清单',
    acceptance: '结论附参数偏差证据；质量放行由人签；报告采纳率 ≥75%'
  },
  sop: {
    title: '工艺 SOP 问答与参数核对',
    priority: 'P0',
    level: 'L1',
    goal: '检索现行 SOP 条款，核对参数窗口并给出步骤建议。',
    constraints: '版本与设备匹配\n高风险工艺需工程师确认\n超窗口必须走变更审批',
    knowledge: '烧结工序工艺操作规程 v2.1',
    skill: '工艺 SOP 助手',
    systems: 'PLM（只读）',
    approver: '工艺主管',
    deliverable: '操作卡、变更评估草稿',
    acceptance: '引用现行版本条款；参数比较由程序完成；超窗口生成变更评估草稿'
  },
  shift: {
    title: '生产报表与班前会摘要',
    priority: 'P0',
    level: 'L2',
    goal: '汇总生产指标与异常，生成班前会摘要与交接班重点。',
    constraints: '数字由程序计算\n来源可查\n班组长确认后归档',
    knowledge: '制造运营指标字典 v1.0',
    skill: '生产报表与班前会',
    systems: 'MES（只读）、报警系统（只读）',
    approver: '班组长',
    deliverable: '班前会摘要、交接班记录、异常清单',
    acceptance: '指标由程序计算并注明口径；异常清单完整；交接班重点不超过 5 条'
  },
  safety: {
    title: '安全规程问答与考核',
    priority: 'P0',
    level: 'L1',
    goal: '回答安全规程问题并附现行规程条款引用。',
    constraints: '引用现行规程\n不替代正式培训与作业许可',
    knowledge: '高炉区域安全作业规程 v4.0',
    skill: '安全培训与合规',
    systems: 'LMS / EHS（记录）',
    approver: 'EHS',
    deliverable: '培训问答、题库与考核结果',
    acceptance: '回答准确且条款可核对；组卷不下发答案；80 分及格'
  },
  energy: {
    title: '能耗分析与节能建议',
    priority: 'P1',
    level: 'L2',
    goal: '对比能耗基线，识别异常用电并给出解释与节能措施建议。',
    constraints: '节能措施须能源管理员评审\n不直接控制设备\n异常需按产量折算核实',
    knowledge: '制造运营指标字典 v1.0',
    skill: '能耗优化',
    systems: '能源计量系统（只读）',
    approver: '能源管理员',
    deliverable: '能耗分析报告、节能措施清单',
    acceptance: '偏差与节电量由程序计算；异常可解释、可验证'
  },
  kitting: {
    title: '供应链齐套跟单',
    priority: 'P1',
    level: 'L2',
    goal: '检查订单齐套情况，输出缺口、风险与跟单建议。',
    constraints: '替代料与交期调整须人工确认\n到货日期以采购回执为准',
    knowledge: '制造运营指标字典 v1.0',
    skill: '供应链齐套跟单',
    systems: 'ERP（只读）、WMS（只读）',
    approver: '计划主管',
    deliverable: '齐套报告、交付风险清单、跟单纪要',
    acceptance: '缺口/覆盖率/延误天数由程序计算'
  },
  design: {
    title: '研发设计检索与变更影响分析',
    priority: 'P2',
    level: 'L1',
    goal: '检索图纸/标准并生成变更影响分析草稿（P2 观察储备）。',
    constraints: '不替代设计校核与评审\n设计变更须按 PLM 流程审批',
    knowledge: 'M-101 磨机装配图 v3.2',
    skill: '研发设计辅助',
    systems: 'PLM（只读）',
    approver: '技术中心',
    deliverable: '检索报告、变更影响分析草稿',
    acceptance: '检索结果附图纸/标准引用；变更须按 PLM 流程评审'
  }
}

const SCENARIOS = [
  { value: 'equipment', label: '设备点检与检修（P0 灯塔 MVP）' },
  { value: 'quality', label: '质量分析与 8D（P0 灯塔 MVP）' },
  { value: 'sop', label: '工艺 SOP 助手（P0 知识底座）' },
  { value: 'shift', label: '生产报表与班前会（P0 快速见效）' },
  { value: 'safety', label: '安全培训与合规（P0 快速见效）' },
  { value: 'energy', label: '能耗优化（P1 重点培育）' },
  { value: 'kitting', label: '供应链齐套跟单（P1 重点培育）' },
  { value: 'design', label: '研发设计辅助（P2 观察储备）' }
]

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
        {label}
        {hint ? <span className="wb-subtle" style={{ fontWeight: 400, marginLeft: 8 }}>{hint}</span> : null}
      </div>
      {children}
    </div>
  )
}

export default function TaskNewPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const user = useAppSelector((s) => s.session.user)
  const rawInitScenario = searchParams.get('scenario') || 'equipment'
  const initScenario = DEFS[rawInitScenario] ? rawInitScenario : 'equipment'
  const def = DEFS[initScenario] || DEFS.equipment
  const defaultQuestionFor = (key: string) =>
    key === 'sop'
      ? '当前烧结冷却速率 38℃/min 是否超出 SOP 标准窗口？'
      : key === 'safety'
        ? '进入高炉煤气区域作业有哪些安全要求？'
        : ''
  const defaultParamsFor = (key: string) => (key === 'sop' ? '冷却速率=38' : '')

  const [scenarioKey, setScenarioKey] = useState(initScenario)
  const [title, setTitle] = useState(searchParams.get('title') || def.title)
  const [priority, setPriority] = useState<string>(def.priority)
  const [goal, setGoal] = useState(def.goal)
  const [constraints, setConstraints] = useState<string>(def.constraints)
  const [knowledge, setKnowledge] = useState<string>(def.knowledge)
  const [skill, setSkill] = useState<string>(def.skill)
  const [modelCode, setModelCode] = useState('auto')
  const [systems, setSystems] = useState<string>(def.systems)
  const [approver, setApprover] = useState(def.approver)
  const [deliverable, setDeliverable] = useState(def.deliverable)
  const [sla, setSla] = useState('48 小时内')
  const [acceptance, setAcceptance] = useState(def.acceptance)
  const [submitting, setSubmitting] = useState(false)

  // 对象字段
  const [equipmentCode, setEquipmentCode] = useState('M-101')
  const [timeWindow, setTimeWindow] = useState('近 24 小时')
  const [defects, setDefects] = useState<any[]>([])
  const [defectCode, setDefectCode] = useState('qd-1')
  const [processName, setProcessName] = useState('烧结')
  const [question, setQuestion] = useState(() => defaultQuestionFor(initScenario))
  const [actualParamsText, setActualParamsText] = useState(() => defaultParamsFor(initScenario))
  const [date, setDate] = useState('2026-12-28')
  const [shiftName, setShiftName] = useState('夜班 → 白班')
  const [area, setArea] = useState('高炉煤气区域')
  const [designQuery, setDesignQuery] = useState('M-101 主轴承装配与测点布置')

  const [equipments, setEquipments] = useState<any[]>([])
  const [models, setModels] = useState<any[]>([])

  useEffect(() => {
    let alive = true
    api.get('/semantic/equipment').then((r) => { if (alive) setEquipments(r.equipment || []) }).catch(() => undefined)
    api.get('/models').then((r) => { if (alive) setModels(r.models || []) }).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (scenarioKey !== 'quality') return
    let alive = true
    api.get('/apps/quality/workspace').then((r) => { if (alive) setDefects(r.defects || []) }).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [scenarioKey])

  const applyScenario = (key: string) => {
    setScenarioKey(key)
    const d = DEFS[key] || DEFS.equipment
    setTitle(d.title)
    setPriority(d.priority)
    setGoal(d.goal)
    setConstraints(d.constraints)
    setKnowledge(d.knowledge)
    setSkill(d.skill)
    setSystems(d.systems)
    setApprover(d.approver)
    setDeliverable(d.deliverable)
    setAcceptance(d.acceptance)
    setQuestion(defaultQuestionFor(key))
    setActualParamsText(defaultParamsFor(key))
  }

  const selectedDefect = useMemo(() => defects.find((d) => d.id === defectCode) || defects[0], [defects, defectCode])
  const selectedEquipment = useMemo(() => equipments.find((e) => e.code === equipmentCode) || equipments.find((e) => e.code === 'M-101'), [equipments, equipmentCode])

  const objectPreview = useMemo(() => {
    switch (scenarioKey) {
      case 'equipment':
        return { 工厂: '苏州一号工厂', 产线: selectedEquipment?.line || '一号喷煤线', 设备: `${equipmentCode} ${selectedEquipment?.name || ''}`.trim(), 时间窗: timeWindow }
      case 'quality':
        return { 工厂: '苏州一号工厂', 产线: '烧结线', 产品: selectedDefect?.product || '烧结齿轮坯', 批次: selectedDefect?.batch_no || 'B20261218', 缺陷编号: selectedDefect?.code || '' }
      case 'sop':
        return { 工厂: '苏州一号工厂', 产线: processName === '烧结' ? '烧结线' : '一号喷煤线', 工序: processName, 问题: question }
      case 'shift':
        return { 工厂: '苏州一号工厂', 日期: date, 班次: shiftName }
      case 'safety':
        return { 工厂: '苏州一号工厂', 区域: area, 主题: question, 问题: question }
      case 'energy':
        return { 工厂: '苏州一号工厂', 时间窗: '近 10 天', 范围: '分线/分区域' }
      case 'kitting':
        return { 工厂: '苏州一号工厂', 时间窗: '本周', 范围: '全部在制订单' }
      case 'design':
        return { 工厂: '苏州一号工厂', 问题: designQuery }
      default:
        return {}
    }
  }, [scenarioKey, selectedEquipment, equipmentCode, timeWindow, selectedDefect, processName, question, date, shiftName, area, designQuery])

  const parseActualParams = () => {
    return actualParamsText
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [name, ...rest] = s.split(/[=:：]/)
        const rawVal = rest.join('=').trim()
        if (!rawVal) return null
        const num = Number(rawVal)
        return { name: (name || '').trim(), value: Number.isFinite(num) && rawVal !== '' ? num : rawVal }
      })
      .filter((p): p is { name: string; value: string | number } => Boolean(p && p.name))
  }

  const submit = async (runNow: boolean) => {
    if (!title.trim()) {
      message.warning('请填写任务标题')
      return
    }
    setSubmitting(true)
    try {
      const object: any = { ...objectPreview }
      if (scenarioKey === 'sop') object['实际参数'] = parseActualParams()
      if (scenarioKey === 'safety') object['问题'] = question
      if (scenarioKey === 'design') object['问题'] = designQuery
      const firstMessage =
        scenarioKey === 'sop' || scenarioKey === 'safety'
          ? question.trim()
          : scenarioKey === 'design'
            ? designQuery.trim()
            : ''
      const body = {
        scenarioKey,
        title,
        goal,
        priority,
        object,
        constraints: constraints.split('\n').map((s) => s.trim()).filter(Boolean),
        resources: {
          知识范围: knowledge.split(/[、,，]/).map((s) => s.trim()).filter(Boolean),
          技能: [skill],
          模型: modelCode,
          可调用系统: systems.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
        },
        responsibility: { 发起人: user?.name, 审批人: approver, 交付物: deliverable, 时限: sla },
        acceptanceCriteria: acceptance,
        modelCode,
        question: firstMessage || undefined,
        firstMessage: firstMessage || undefined,
        runNow
      }
      const res = await api.post('/tasks', body)
      message.success(runNow ? '任务已创建并执行完成' : '任务单已创建')
      navigate(`/tasks/${res.task.id}`)
    } catch (e: any) {
      message.error(e.message || '创建失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="新建任务单"
        description="任务单至少包含五组字段：对象、目标、约束、资源、责任与验收。这些字段决定 AI 可以访问什么数据、使用什么工具、由谁确认结果。"
        extra={
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/tasks')}>
            返回任务列表
          </Button>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)', gap: 16, alignItems: 'start' }}>
        <div className="wb-stack" style={{ gap: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">一、对象：工厂 / 产线 / 设备或批次 / 时间窗</div>
            <Field label="场景与技能">
              <Select value={scenarioKey} onChange={applyScenario} options={SCENARIOS} style={{ width: '100%' }} />
            </Field>
            <Field label="任务标题">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：M-101 磨机振动升高诊断与检修方案" />
            </Field>
            {scenarioKey === 'equipment' && (
              <div className="wb-grid wb-grid-2">
                <Field label="设备" hint="只读设备数据">
                  <Select
                    value={equipmentCode}
                    onChange={setEquipmentCode}
                    style={{ width: '100%' }}
                    options={(equipments.length ? equipments : [{ code: 'M-101', name: '立式磨机 M-101', line: '一号喷煤线' }]).map((e: any) => ({
                      value: e.code,
                      label: `${e.code} ${e.name}（${e.line}）`
                    }))}
                  />
                </Field>
                <Field label="时间窗">
                  <Input value={timeWindow} onChange={(e) => setTimeWindow(e.target.value)} />
                </Field>
              </div>
            )}
            {scenarioKey === 'quality' && (
              <div className="wb-grid wb-grid-2">
                <Field label="缺陷记录" hint="批次与参数自动带入">
                  <Select
                    value={selectedDefect?.id}
                    onChange={setDefectCode}
                    style={{ width: '100%' }}
                    options={defects.map((d: any) => ({ value: d.id, label: `${d.code} · ${d.batch_no} · ${d.defect_type} × ${d.qty}` }))}
                  />
                </Field>
                <Field label="关联客诉">
                  <Input
                    disabled
                    value={
                      selectedDefect?.batch_no === 'B20261218'
                        ? 'CC-2026-018 · 华东重工装备 · 早期裂纹'
                        : selectedDefect?.batch_no === 'B20261205'
                          ? '无'
                          : '自动按批次匹配'
                    }
                  />
                </Field>
              </div>
            )}
            {scenarioKey === 'sop' && (
              <div className="wb-grid wb-grid-2">
                <Field label="工序">
                  <Select
                    value={processName}
                    onChange={setProcessName}
                    style={{ width: '100%' }}
                    options={[
                      { value: '烧结', label: '烧结（SOP v2.1）' },
                      { value: '喷煤', label: '喷煤（SOP v2.0）' },
                      { value: '机加', label: '机加（SOP v1.5）' }
                    ]}
                  />
                </Field>
                <Field label="实际参数" hint="格式：名称=数值，可多个">
                  <Input value={actualParamsText} onChange={(e) => setActualParamsText(e.target.value)} placeholder="冷却速率=38" />
                </Field>
              </div>
            )}
            {scenarioKey === 'shift' && (
              <div className="wb-grid wb-grid-2">
                <Field label="日期">
                  <Input value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="班次">
                  <Input value={shiftName} onChange={(e) => setShiftName(e.target.value)} />
                </Field>
              </div>
            )}
            {scenarioKey === 'safety' && (
              <Field label="区域">
                <Input value={area} onChange={(e) => setArea(e.target.value)} />
              </Field>
            )}
            {scenarioKey === 'design' && (
              <Field label="检索主题">
                <Input value={designQuery} onChange={(e) => setDesignQuery(e.target.value)} />
              </Field>
            )}
            {(scenarioKey === 'sop' || scenarioKey === 'safety') && (
              <Field label="问题描述">
                <Input.TextArea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="请输入要询问的工艺或安全问题" />
              </Field>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">二、目标：要解决的问题、期望结果、优先级</div>
            <Field label="目标">
              <Input.TextArea rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} />
            </Field>
            <Field label="优先级">
              <Select
                value={priority}
                onChange={setPriority}
                style={{ width: 160 }}
                options={[
                  { value: 'P0', label: 'P0 立即启动' },
                  { value: 'P1', label: 'P1 重点培育' },
                  { value: 'P2', label: 'P2 观察储备' }
                ]}
              />
            </Field>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">三、约束：单位、阈值、安全边界、数据权限、不可用工具</div>
            <Field label="约束列表" hint="每行一条">
              <Input.TextArea rows={3} value={constraints} onChange={(e) => setConstraints(e.target.value)} />
            </Field>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">四、资源：知识范围、技能、模型、可调用系统</div>
            <div className="wb-grid wb-grid-2">
              <Field label="知识范围">
                <Input value={knowledge} onChange={(e) => setKnowledge(e.target.value)} />
              </Field>
              <Field label="技能">
                <Input value={skill} onChange={(e) => setSkill(e.target.value)} />
              </Field>
              <Field label="模型路由">
                <Select
                  value={modelCode}
                  onChange={setModelCode}
                  style={{ width: '100%' }}
                  options={[
                    { value: 'auto', label: 'auto（按敏感度/任务类型/成本自动路由）' },
                    ...models.map((m: any) => ({ value: m.code, label: `${m.name}（${m.dataLevel} · ${m.provider}）` }))
                  ]}
                />
              </Field>
              <Field label="可调用系统">
                <Input value={systems} onChange={(e) => setSystems(e.target.value)} />
              </Field>
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">五、责任与验收：发起人、审批人、交付物、时限与验收标准</div>
            <div className="wb-grid wb-grid-2">
              <Field label="发起人">
                <Input value={`${user?.name}（${user?.roleName}）`} disabled />
              </Field>
              <Field label="审批人">
                <Input value={approver} onChange={(e) => setApprover(e.target.value)} />
              </Field>
              <Field label="交付物">
                <Input value={deliverable} onChange={(e) => setDeliverable(e.target.value)} />
              </Field>
              <Field label="时限">
                <Input value={sla} onChange={(e) => setSla(e.target.value)} />
              </Field>
            </div>
            <Field label="验收标准">
              <Input.TextArea rows={2} value={acceptance} onChange={(e) => setAcceptance(e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="wb-stack" style={{ gap: 16, position: 'sticky', top: 76 }}>
          <div className="wb-card">
            <div className="wb-card-title">任务单预览</div>
            <div className="wb-flex" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
              <Tag color="blue">{SCENARIOS.find((s) => s.value === scenarioKey)?.label.split('（')[0]}</Tag>
              <Tag color={priority === 'P0' ? 'red' : priority === 'P1' ? 'orange' : 'default'}>{priority}</Tag>
              <Tag color="purple">{DEFS[scenarioKey]?.level}</Tag>
            </div>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>{title}</div>
            {Object.entries(objectPreview).map(([k, v]) => (
              <KeyValue key={k} label={k} value={String(v ?? '-')} />
            ))}
            {scenarioKey === 'sop' ? <KeyValue label="实际参数" value={actualParamsText || '-'} /> : null}
            <div className="wb-divider" />
            <KeyValue label="目标" value={goal} />
            <KeyValue label="审批人" value={approver} />
            <KeyValue label="交付物" value={deliverable} />
            <KeyValue label="时限" value={sla} />
            <div className="wb-divider" />
            <div className="wb-subtle" style={{ lineHeight: 1.7 }}>
              红线：不直控安全联锁/关键设备参数；无审批不回写生产系统；不用未授权数据训练或微调模型。
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-stack">
              <Button type="primary" icon={<PlayCircleOutlined />} loading={submitting} onClick={() => submit(true)} block size="large">
                保存并立即执行
              </Button>
              <Button icon={<SaveOutlined />} loading={submitting} onClick={() => submit(false)} block>
                仅保存任务单
              </Button>
            </div>
            <Alert
              style={{ marginTop: 12 }}
              type="info"
              showIcon
              message={<span style={{ fontSize: 12.5 }}>执行将走完整链路：上下文装配 → 计划与技能选择 → 工具执行 → 结果校验 → 交付与审批 → 回执与复盘。写操作只生成审批单，不自动写入。</span>}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
