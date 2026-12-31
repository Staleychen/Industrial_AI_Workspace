// 业务数据种子：批次、缺陷、客诉、KPI、班次、能耗、齐套、工单、场景、场景包、阶段门、评测、技能、智能体
function round(n, d = 4) {
  const f = 10 ** d
  return Math.round(n * f) / f
}

export const batches = [
  { id: 'b-1217', batch_no: 'B20261217', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-17 08:10', end_at: '2026-12-17 16:40', qty: 1180, fpy: 0.972, params_json: { 烧结温度: 1152, 冷却速率: 25.4, 保温时间: 45, 配碳量: 4.4 } },
  { id: 'b-1218', batch_no: 'B20261218', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-18 08:05', end_at: '2026-12-18 17:20', qty: 1200, fpy: 0.985, params_json: { 烧结温度: 1185, 冷却速率: 38, 保温时间: 42, 配碳量: 4.45 } },
  { id: 'b-1219', batch_no: 'B20261219', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-19 08:12', end_at: '2026-12-19 16:35', qty: 1210, fpy: 0.968, params_json: { 烧结温度: 1156, 冷却速率: 26.8, 保温时间: 46, 配碳量: 4.4 } },
  { id: 'b-1224', batch_no: 'B20261224', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-24 08:00', end_at: '2026-12-24 16:50', qty: 1185, fpy: 0.974, params_json: { 烧结温度: 1151, 冷却速率: 24.9, 保温时间: 44, 配碳量: 4.35 } },
  { id: 'b-1226', batch_no: 'B20261226', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-26 08:08', end_at: '2026-12-26 17:05', qty: 1195, fpy: 0.963, params_json: { 烧结温度: 1160, 冷却速率: 27.2, 保温时间: 45, 配碳量: 4.42 } },
  { id: 'b-1228', batch_no: 'B20261228', product: '烧结齿轮坯', line: '烧结线', start_at: '2026-12-28 09:30', end_at: '2026-12-28 17:20', qty: 1180, fpy: 0.985, params_json: { 烧结温度: 1168, 冷却速率: 31.5, 保温时间: 43, 配碳量: 4.42 } }
]

export const qualityDefects = [
  {
    id: 'qd-1', code: 'QF-20261218-03', batch_no: 'B20261218', product: '烧结齿轮坯', defect_type: '烧结裂纹', qty: 18,
    found_at: '2026-12-18 14:30', station: '烧结炉出口', status: '处理中', severity: '高',
    description: '烧结炉出口抽检发现端面与齿根多处细小裂纹，集中在批次中后段；同批次已在制品 86 件隔离复检。',
    params_json: {
      actual: { 烧结温度: 1185, 冷却速率: 38, 保温时间: 42, 配碳量: 4.45 },
      standard: {
        烧结温度: { target: 1150, min: 1130, max: 1165 },
        冷却速率: { target: 25, min: 20, max: 30 },
        保温时间: { target: 45, min: 40, max: 50 },
        配碳量: { target: 4.4, min: 4.2, max: 4.6 }
      }
    }
  },
  {
    id: 'qd-2', code: 'QF-20261210-01', batch_no: 'B20261210', product: '烧结齿轮坯', defect_type: '尺寸超差', qty: 7,
    found_at: '2026-12-10 11:20', station: '精车工位', status: '已关闭', severity: '中',
    description: '外径 φ180.4 mm 超出 φ180±0.2 mm 公差。',
    params_json: { actual: { 外径: 180.4, 刀具寿命计数: 1380 }, standard: { 外径: { target: 180, min: 179.8, max: 180.2 } } }
  },
  {
    id: 'qd-3', code: 'QF-20261205-02', batch_no: 'B20261205', product: '烧结齿轮坯', defect_type: '划伤', qty: 9,
    found_at: '2026-12-05 15:10', station: '输送工位', status: '已关闭', severity: '低',
    description: '输送带侧板毛刺造成表面划伤，深度经测量 0.12 mm（超 0.1 mm 限值）。',
    params_json: { actual: { 划伤深度: 0.12 }, standard: { 划伤深度: { target: 0, min: 0, max: 0.1 } } }
  },
  {
    id: 'qd-4', code: 'QF-20260912-02', batch_no: 'B20260912', product: '烧结齿轮坯', defect_type: '烧结裂纹', qty: 23,
    found_at: '2026-09-12 10:40', station: '烧结炉出口', status: '已关闭', severity: '高',
    description: '历史同类裂纹问题，已完成 8D 结案。',
    params_json: {
      actual: { 烧结温度: 1182, 冷却速率: 37, 保温时间: 41 },
      standard: {
        烧结温度: { target: 1150, min: 1130, max: 1165 },
        冷却速率: { target: 25, min: 20, max: 30 },
        保温时间: { target: 45, min: 40, max: 50 }
      }
    }
  },
  {
    id: 'qd-5', code: 'QF-20261228-01', batch_no: 'B20261228', product: '烧结齿轮坯', defect_type: '烧结裂纹', qty: 18,
    found_at: '2026-12-28 16:50', station: '烧结炉出口', status: '处理中', severity: '高',
    description: '抽检发现端面细小裂纹，批次待检隔离。',
    params_json: {
      actual: { 烧结温度: 1168, 冷却速率: 31.5, 保温时间: 43, 配碳量: 4.42 },
      standard: {
        烧结温度: { target: 1150, min: 1130, max: 1165 },
        冷却速率: { target: 25, min: 20, max: 30 },
        保温时间: { target: 45, min: 40, max: 50 },
        配碳量: { target: 4.4, min: 4.2, max: 4.6 }
      }
    }
  }
]

export const customerComplaints = [
  { id: 'cc-1', code: 'CC-2026-018', customer: '华东重工装备有限公司', batch_no: 'B20261218', product: '烧结齿轮坯', symptom: '装机后出现早期裂纹，怀疑来料存在隐性裂纹', occurred_at: '2026-12-27', status: '处理中', description: '客户反馈 12 件在装配后出现裂纹，初步溯源至批次 B20261218。' },
  { id: 'cc-2', code: 'CC-2026-014', customer: '江淮传动科技', batch_no: 'B20261120', product: '烧结齿轮坯', symptom: '尺寸波动装配偏紧', occurred_at: '2026-12-02', status: '已关闭', description: '经复检为客户端装配工装定位偏差，已关闭。' }
]

export const kpiDaily = (() => {
  const rows = []
  const dates = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']
  const downtimeByDate = { '2026-12-18': 80, '2026-12-21': 80, '2026-12-22': 50, '2026-12-23': 120, '2026-12-27': 155, '2026-12-28': 115 }
  const outputByDate = { '2026-12-27': 1190, '2026-12-28': 2017 }
  dates.forEach((date, i) => {
    const wave = Math.sin(i / 2.2)
    const availability = round(0.9 + wave * 0.022 - (i === 3 ? 0.05 : 0), 4)
    const performance = round(0.93 + Math.cos(i / 3) * 0.018, 4)
    const quality = round(0.972 + Math.sin(i / 2.7) * 0.007 - (i === 3 ? 0.045 : 0), 4)
    const fpy = round(Math.max(0, quality - 0.005), 4)
    const oee = round(availability * performance * quality, 4)
    rows.push({
      id: `kpi-${date}`,
      date,
      site_id: 'site-1',
      oee,
      availability,
      performance,
      quality,
      fpy,
      defect_rate: round(1 - fpy, 4),
      downtime_min: downtimeByDate[date] ?? round(32 + wave * 12 + (i === 3 ? 38 : 0), 1),
      energy_kwh: round(33200 + wave * 1600, 1),
      output_qty: outputByDate[date] ?? Math.round(2260 + wave * 120 - (i === 3 ? 140 : 0)),
      cost: round(186000 + wave * 9000, 1)
    })
  })
  return rows
})()

export const productionShifts = [
  { id: 'sh-1', date: '2026-12-28', shift: '夜班', line: '一号喷煤线', leader: '王建国', output_qty: 412, target_qty: 430, downtime_min: 90, key_events_json: ['02:10 M-101 振动 X 向升至 7.611 mm/s 触发高报警（报警阈值 7.1 mm/s）', '02:10–03:40 振动升高报警降负荷检查停机 90 分钟（DT-20261228-01）', '03:40 润滑油水分 0.214% 超过报警阈值 0.2%，已上报设备工程师'], handover_json: { mustKnow: ['M-101 振动与轴承温度持续上升、油液水分超报警阈值，原因待诊断'], todo: ['持续监控 M-101 振动趋势，异常立即停机上报'] }, summary: '夜班喷煤量略低于目标 18 吨，主要受磨机振动升高影响降负荷运行并停机检查 90 分钟。' },
  { id: 'sh-2', date: '2026-12-28', shift: '白班', line: '一号喷煤线', leader: '李海', output_qty: 425, target_qty: 430, downtime_min: 0, key_events_json: ['M-101 振动 X 向 7.611 mm/s，仍处于报警区'], handover_json: { mustKnow: ['M-101 处于报警状态'], todo: ['等待设备诊断结论'] }, summary: '白班运行基本平稳，磨机振动仍处于报警区。' },
  { id: 'sh-3', date: '2026-12-28', shift: '白班', line: '烧结线', leader: '赵磊', output_qty: 1180, target_qty: 1200, downtime_min: 25, key_events_json: ['11:20–11:45 冷却段风量调整停机 25 分钟（DT-20261228-02）', 'B20261228 批次发现裂纹 18 件，待检隔离'], handover_json: { mustKnow: ['烧结裂纹批次围堵进行中'], todo: ['跟踪 8D 措施落实情况'] }, summary: '烧结线产量略低于目标，冷却段风量调整停机 25 分钟，批次裂纹已启动围堵。' },
  { id: 'sh-4', date: '2026-12-27', shift: '夜班', line: '烧结线', leader: '孙强', output_qty: 1190, target_qty: 1200, downtime_min: 155, key_events_json: ['烧结温度波动增大', '烧结线布料机皮带跑偏停机 35 分钟（DT-20261227-04）', '机加一线合金钢棒料缺料停机 120 分钟（DT-20261227-03）'], handover_json: { mustKnow: ['烧结温度需关注', '当日累计停机 155 分钟（含机加一线缺料停机）'], todo: ['每 2 小时复核烧结温度'] }, summary: '夜班烧结线产量略低于目标，叠加设备故障与机加一线缺料停机，当日累计停机 155 分钟。' }
]

export const energyRecords = (() => {
  const templates = [
    { line: '烧结线', area: '主抽风机', baseline: 11800, factor: 0.985 },
    { line: '烧结线', area: '烧结机', baseline: 7600, factor: 1.0 },
    { line: '机加一线', area: '空压站', baseline: 5200, factor: 1.01 },
    { line: '机加一线', area: '机床动力', baseline: 6400, factor: 0.98 }
  ]
  const out = []
  for (let d = 19; d <= 28; d++) {
    const date = `2026-12-${String(d).padStart(2, '0')}`
    templates.forEach((t, ti) => {
      let kwh = round(t.baseline * (t.factor + Math.sin(d / 3 + ti) * 0.012), 1)
      let remark = ''
      if (date === '2026-12-26' && t.area === '空压站') {
        kwh = round(t.baseline * 1.12, 1)
        remark = '较基线偏高 12%，疑似压缩空气管路泄漏，夜班加开一台空压机'
      }
      if (date === '2026-12-23' && t.area === '主抽风机') {
        kwh = round(t.baseline * 1.09, 1)
        remark = '风门开度增大对应高产日，需按产量折算核实'
      }
      out.push({
        id: `en-${date}-${ti}`,
        date,
        line: t.line,
        area: t.area,
        kwh,
        baseline_kwh: t.baseline,
        cost: round(kwh * 0.62, 1),
        co2: round(kwh * 0.5703, 1),
        remark
      })
    })
  }
  return out
})()

export const materialKits = [
  {
    id: 'mk-1', order_no: 'MO-20261228-01', product: '烧结齿轮坯', qty: 1200, required_date: '2026-12-30', status: '缺料', risk: '中',
    kits_json: [
      { material: '烧结矿粉', required: 40000, available: 38000, unit: 'kg', supplier: '宏达粉体', eta: '2026-12-31', po_no: 'PO-20261226-01' },
      { material: '合金添加剂', required: 600, available: 650, unit: 'kg', supplier: '金川材料', eta: '2026-12-27' },
      { material: '包装箱', required: 80, available: 96, unit: '个', supplier: '恒信包装', eta: '2026-12-26' }
    ]
  },
  {
    id: 'mk-2', order_no: 'MO-20261229-02', product: '烧结齿轮坯', qty: 900, required_date: '2027-01-02', status: '缺料', risk: '中',
    kits_json: [
      { material: '烧结矿粉', required: 30000, available: 0, unit: 'kg', supplier: '宏达粉体', eta: null, note: '库存 38000 kg 已由 MO-20261228-01 占用；无在途可用量，需新增采购计划' },
      { material: '包装箱', required: 60, available: 16, unit: '个', supplier: '恒信包装', eta: null, note: '库存 96 个中 80 个已由 MO-20261228-01 占用' }
    ]
  },
  {
    id: 'mk-3', order_no: 'MO-20261230-03', product: '液压缸毛坯', qty: 500, required_date: '2026-12-31', status: '缺料', risk: '高',
    kits_json: [
      { material: '合金钢棒料', required: 500, available: 200, unit: '件', supplier: '宝钢特材', eta: '2027-01-04', po_no: 'PO-20261220-02' },
      { material: '密封件', required: 500, available: 520, unit: '件', supplier: '派克密封', eta: '2026-12-28' }
    ]
  },
  {
    id: 'mk-4', order_no: 'MO-20261231-04', product: '液压缸毛坯', qty: 300, required_date: '2027-01-03', status: '缺料', risk: '中',
    kits_json: [{ material: '合金钢棒料', required: 300, available: 200, unit: '件', supplier: '宝钢特材', eta: '2027-01-04', po_no: 'PO-20261220-02' }]
  },
  { id: 'mk-5', order_no: 'MO-20261227-05', product: '烧结齿轮坯', qty: 600, required_date: '2026-12-29', status: '缺料', risk: '高', kits_json: [{ material: '石墨润滑剂', required: 120, available: 70, unit: 'kg', supplier: '北方碳素', eta: '2027-01-02', po_no: 'PO-20261222-03' }] }
]

export const workOrders = [
  { id: 'wo-1', code: 'WO-2025-0148', equipment_id: 'eq_m101', title: 'M-101 主轴承检查', type: '维修工单', status: '已完成', priority: '中', assignee: '张明远', created_at: '2025-11-08T09:20:00.000Z', source_task_id: null, approval_id: null, detail_json: { note: '更换主轴承与密封，耗时 6 小时，振动恢复至 2.8 mm/s' } },
  { id: 'wo-2', code: 'WO-2026-0151', equipment_id: 'eq_k201', title: 'K-201 烧结温度异常检查', type: '检查工单', status: '已完成', priority: '中', assignee: '李文博', created_at: '2026-12-10T02:15:00.000Z', source_task_id: null, approval_id: null, detail_json: { note: '风量调节阀滞后，已校准执行机构' } },
  { id: 'wo-3', code: 'WO-2026-0155', equipment_id: 'eq_c201', title: 'C-201 排气温度高检查', type: '检查工单', status: '进行中', priority: '低', assignee: '王建国', created_at: '2026-12-26T06:40:00.000Z', source_task_id: null, approval_id: null, detail_json: { note: '清洗冷却器，观察中' } }
]

export const scenarios = [
  {
    id: 'sc-equipment', key: 'equipment', name: '设备点检与检修', priority: 'P0', stage: '灯塔 MVP', icon: 'ToolOutlined',
    value_score: 9, feasibility_score: 8, replicability_score: 9, strategic_score: 9,
    owner: '张明远（设备工程师）', baseline: '异常定位平均 3.5 小时/次，点检闭环率 82%，工单平均返修率 6%',
    target_kpi: '异常定位时间缩短 ≥40%；点检闭环率 ≥95%；工单采纳率 ≥70%；返修率下降',
    description: '报警/点检异常 → 查手册、历史工单与案例 → 诊断 → 维修方案 → 工单草案。只读设备数据，禁止自动下发参数。',
    guardrails_json: ['只读设备与时序数据，不直接写 PLC/安全联锁', '工单草案须经设备主管审批后写回 CMMS', '高风险动作强制人工复核', '结论必须附测点快照与手册条款'],
    outputs_json: ['设备诊断报告', '维修方案', 'CMMS 工单草案', '备件建议'],
    workflow_json: ['接收报警/点检异常', '装配设备档案与 24h 时序', '调用振动/温度阈值与趋势分析', '检索手册条款与历史案例', '生成根因假设与检修方案', '生成工单草案并提交审批', '审批通过后写回 CMMS 并取回回执', '人工修订与复盘回流知识'],
    success_criteria: '定位时间缩短、工单采纳率、返修率；两项均需人工确认与回执'
  },
  {
    id: 'sc-quality', key: 'quality', name: '质量分析与 8D', priority: 'P0', stage: '灯塔 MVP', icon: 'SafetyCertificateOutlined',
    value_score: 9, feasibility_score: 7, replicability_score: 9, strategic_score: 8,
    owner: '陈思雨（质量工程师）', baseline: '8D 平均完成周期 12 天，同类问题重复发生率 15%',
    target_kpi: '8D 周期缩短 ≥35%；重复问题率下降；报告采纳率 ≥75%',
    description: '缺陷/客诉 → 批次与参数追溯 → 根因分析 → 8D 报告 → 措施跟踪。结论附证据，质量放行由人签。',
    guardrails_json: ['质量放行、隔离解除与召回决定必须人工签署', '根因结论须质量工程师确认', '参数偏差由程序计算，禁止编造数据'],
    outputs_json: ['8D 报告', '质量分析看板', '纠正措施清单'],
    workflow_json: ['接收缺陷/客诉', '追溯批次与过程参数', '参数偏差与 SPC 判异', '检索同类案例与检验规范', '生成 8D 草案（D1-D8）', '质量工程师审核签字', '措施跟踪与 3 批次验证', '结案并回流案例库'],
    success_criteria: '8D 周期、重复问题率、报告采纳率'
  },
  {
    id: 'sc-sop', key: 'sop', name: '工艺 SOP 助手', priority: 'P0', stage: '知识底座', icon: 'ReadOutlined',
    value_score: 7, feasibility_score: 9, replicability_score: 9, strategic_score: 8,
    owner: '李文博（工艺工程师）', baseline: 'SOP 检索平均 15 分钟/次，新员工操作问答依赖师傅',
    target_kpi: '响应 <10 秒；引用正确率 ≥90%；月使用率 ≥60%',
    description: '问题/工步 → 检索 SOP、参数与案例 → 步骤建议 → 引用与确认。版本与设备匹配，高风险工艺需工程师确认。',
    guardrails_json: ['回答必须引用现行版本条款与生效日期', '高风险工艺参数调整须工程师确认并走变更审批', '过期版本自动降级不参与默认检索'],
    outputs_json: ['SOP 问答', '操作卡', '变更评估草稿'],
    workflow_json: ['解析问题中的工序与工步', '检索现行 SOP 条款', '对比实际参数与标准窗口', '生成步骤建议与风险提示', '标注引用条款与版本', '必要时生成变更评估草稿送审批'],
    success_criteria: '响应时间、引用正确率、使用率；版本与设备匹配'
  },
  {
    id: 'sc-shift', key: 'shift', name: '生产报表与班前会', priority: 'P0', stage: '快速见效', icon: 'BarChartOutlined',
    value_score: 6, feasibility_score: 9, replicability_score: 9, strategic_score: 7,
    owner: '王建国（班组长）', baseline: '班前会材料准备 40 分钟/班，交接班遗漏 2-3 项/周',
    target_kpi: '报表耗时下降 ≥60%；交接班遗漏率 <1%；异常闭环率 ≥90%',
    description: '多源数据汇总 → 异常识别 → 简报/交接班 → 异常跟踪。数字由程序计算，来源可查。',
    guardrails_json: ['所有数字由程序汇总，来源与口径可查', '交接班记录由班组长确认后归档', '不替代 MES/ERP 原始记录'],
    outputs_json: ['班前会摘要', '交接班记录', '异常清单'],
    workflow_json: ['汇总 MES 产量、KPI、报警与缺陷数据', '程序计算 OEE/FPY/停机/产量缺口', '识别异常并分级', '生成班前会摘要与交接班重点', '班组长确认与归档', '异常跟踪至闭环'],
    success_criteria: '报表耗时、遗漏率、异常闭环率'
  },
  {
    id: 'sc-safety', key: 'safety', name: '安全培训与合规', priority: 'P0', stage: '快速见效', icon: 'AlertOutlined',
    value_score: 7, feasibility_score: 8, replicability_score: 9, strategic_score: 7,
    owner: 'EHS 安全部', baseline: '安全规程问答依赖人工，培训覆盖率 85%，隐患逾期率 12%',
    target_kpi: '培训覆盖 ≥100%；考核通过率 ≥90%；隐患整改闭环率 ≥95%',
    description: '规程/事故案例 → 情景问答 → 考核 → 隐患清单与整改建议。不替代正式培训、作业许可与审批。',
    guardrails_json: ['回答引用现行规程条款', '不替代正式培训、作业许可与审批', '高风险作业必须现场确认'],
    outputs_json: ['培训问答', '题库与考核结果', '隐患清单', '整改建议'],
    workflow_json: ['检索安全规程条款', '情景问答与事故案例学习', '随机组卷考核与评分', '隐患分级与整改建议', '培训记录归档与复训提醒'],
    success_criteria: '覆盖率、考核通过率、隐患整改率'
  },
  {
    id: 'sc-energy', key: 'energy', name: '能耗优化', priority: 'P1', stage: '重点培育', icon: 'ThunderboltOutlined',
    value_score: 8, feasibility_score: 5, replicability_score: 7, strategic_score: 7,
    owner: '李文博（工艺工程师）+ 能源管理员', baseline: '单位产品能耗高于集团先进值 6%，异常用电识别依赖人工',
    target_kpi: '异常用电识别率 ≥90%；节电 ≥3%；单位产品能耗下降',
    description: '能耗基线对比 → 异常识别与解释 → 节能措施建议 → 效果复盘',
    guardrails_json: ['节能措施须能源管理员评审', '能耗异常需按产量折算核实', '不直接控制能源设备'],
    outputs_json: ['能耗分析报告', '异常解释', '节能措施清单'],
    workflow_json: ['汇总分线/分区域用电', '对比基线计算偏差', '识别异常并关联产量与班次', '生成解释与措施建议', '人工评审与实施', '效果复盘'],
    success_criteria: '异常可解释、可验证；节能率可核算'
  },
  {
    id: 'sc-kitting', key: 'kitting', name: '供应链齐套跟单', priority: 'P1', stage: '重点培育', icon: 'DeliverOutlined',
    value_score: 8, feasibility_score: 5, replicability_score: 7, strategic_score: 6,
    owner: '刘志强（计划主管）', baseline: '齐套检查 2 小时/日，交付延误发现滞后 2 天',
    target_kpi: '齐套风险提前 3 天识别；交付异常闭环率 ≥90%',
    description: '订单物料需求 → 库存与到货对比 → 缺口与延误预测 → 风险清单与跟单建议',
    guardrails_json: ['替代料与交期调整须计划/采购人工确认', '到货日期以采购系统回执为准'],
    outputs_json: ['齐套报告', '交付风险清单', '跟单纪要'],
    workflow_json: ['读取订单与 BOM 需求', '对比库存、在途与到货计划', '计算缺口与延误天数', '生成风险清单与跟单动作', '计划人工确认并反馈'],
    success_criteria: '齐套风险提前识别；交付异常闭环'
  },
  {
    id: 'sc-design', key: 'design', name: '研发设计辅助', priority: 'P2', stage: '观察储备', icon: 'BuildOutlined',
    value_score: 8, feasibility_score: 3, replicability_score: 6, strategic_score: 8,
    owner: '待定（技术中心）', baseline: '图纸与标准检索分散，设计变更影响分析依赖经验',
    target_kpi: '先完成数据与知识可行性评估，选择 1 个高频低风险设计任务试点',
    description: '图纸/标准/历史设计检索；DFMEA 与设计变更影响分析；设计文档生成',
    guardrails_json: ['设计变更须按 PLM 流程审批', '不替代设计校核与评审'],
    outputs_json: ['检索报告', '变更影响分析草稿'],
    workflow_json: ['知识可行性评估', '选高频低风险任务试点', '图纸/标准检索助手', '变更影响分析'],
    success_criteria: '完成可行性评估并选定试点任务'
  }
]

export const scenarioPackages = [
  { id: 'pkg-1', scenario_key: 'equipment', name: '设备点检与检修场景包', version: 'v1.0', reuse_pct: 68, replication_weeks: 2, status: '已发布', assets_json: ['设备诊断技能包', 'M-101 设备档案', '振动/温度分析脚本', '诊断报告模板', 'CMMS 连接器（受控写）', '维修案例知识库', '设备诊断评测集', '工单审批流模板'] },
  { id: 'pkg-2', scenario_key: 'quality', name: '质量分析与 8D 场景包', version: 'v1.0', reuse_pct: 62, replication_weeks: 2, status: '已发布', assets_json: ['8D 分析技能包', '批次参数数据集', 'SPC 判异工具', '8D 报告模板', 'QMS 连接器（受控写）', '质量案例库', '检验规范知识库'] },
  { id: 'pkg-3', scenario_key: 'sop', name: '工艺 SOP 助手场景包', version: 'v1.0', reuse_pct: 75, replication_weeks: 1, status: '已发布', assets_json: ['SOP 检索技能', '工艺操作规程知识库', '参数比对工具', '变更评估模板', '工艺卡模板'] },
  { id: 'pkg-4', scenario_key: 'shift', name: '生产报表与班前会场景包', version: 'v0.9', reuse_pct: 70, replication_weeks: 1, status: '试运行', assets_json: ['班前会技能', 'KPI 指标字典', 'MES/ERP 只读连接器', '交接班模板', '异常清单模板'] },
  { id: 'pkg-5', scenario_key: 'safety', name: '安全培训与合规场景包', version: 'v0.9', reuse_pct: 58, replication_weeks: 1, status: '试运行', assets_json: ['安全问答技能', '安全规程知识库', '题库 8 题', '隐患清单模板', '整改建议模板'] }
]

export const gates = [
  {
    id: 'M1', milestone: 'M1', month: '第 6 个月', title: '阶段一阶段门：验证', status: '评审中',
    questions: '两个灯塔场景是否形成闭环与可核算价值？用户是否愿意继续用？数据/安全基线是否通过？',
    checklist_json: [
      { dimension: '价值', standard: '有基线、有目标、有复盘；至少 1 项经营指标改善或明确证据；财务/业务认可口径', passed: true, note: '设备异常定位时间、8D 周期基线已锁定' },
      { dimension: '用户', standard: '目标用户真实使用；周活跃与闭环率达到阶段目标；有用户反馈闭环', passed: true, note: '试点 42 名用户，周活跃 68%' },
      { dimension: '闭环', standard: '任务可完成到交付/回执；关键写操作有审批、幂等、回滚与审计', passed: true, note: '工单草案审批→CMMS 回执已跑通' },
      { dimension: '数据', standard: '数据来源、口径、质量、权限、血缘清晰；关键数据缺口有补齐计划', passed: true, note: '设备/工艺语义模型覆盖 1 号工厂' },
      { dimension: '连接', standard: '关键系统连接稳定；失败重试与监控可用；OT 边界与只读/写入分级通过评审', passed: true, note: 'MES/ERP/CMMS/SCADA/OPC UA 已接通只读' },
      { dimension: '安全', standard: '权限、审计、数据分级、内容安全、应急演练通过；重大风险有责任人', passed: true, note: '审计链与数据分级基线通过' },
      { dimension: '评测', standard: '模型/技能评测集与回归机制建立；准确率、引用正确率、幻觉率、成本可量化', passed: true, note: '设备诊断准确率 89% / 引用 92%' },
      { dimension: '复用', standard: '场景包、技能、连接器、模板、评测集形成资产清单；第二个场景可复用', passed: true, note: '设备与质量场景包资产已登记' },
      { dimension: '经济性', standard: '单任务成本、交付人天、复用率与单位经济模型可解释；可持续经营', passed: false, note: '待财务确认 8D 周期缩短的收益折算' },
      { dimension: '组织', standard: '业务 Owner、产品、数据 Owner、OT/安全到位；阶段门决策与资源有记录', passed: true, note: '场景铁三角与指导委员会已任命' }
    ]
  },
  {
    id: 'M2', milestone: 'M2', month: '第 12 个月', title: '阶段二阶段门：复制',
    status: '未开始',
    questions: '第二个同类场景是否更快交付？复用资产是否可迁移？成本是否下降？',
    checklist_json: [
      { dimension: '价值', standard: '复制场景有独立基线与价值证据', passed: false, note: '' },
      { dimension: '复用', standard: '第二同类场景复制周期较首个缩短 ≥50%', passed: false, note: '目标 ≤2 周' },
      { dimension: '复用', standard: '技能/连接器复用率 ≥50%', passed: false, note: '' },
      { dimension: '用户', standard: '新增产线用户周活跃 ≥60%', passed: false, note: '' },
      { dimension: '经济性', standard: '单任务成本逐场景下降', passed: false, note: '' }
    ]
  },
  { id: 'M3', milestone: 'M3', month: '第 18 个月', title: '阶段二阶段门：复制规模化', status: '未开始', questions: '5—8 个场景包是否成立？客户是否愿意付费/续约？伙伴是否能独立交付？', checklist_json: [{ dimension: '场景资产', standard: '5—8 个场景包，10—15 家付费客户', passed: false, note: '' }, { dimension: '生态', standard: '伙伴可独立交付，认证与质量标准建立', passed: false, note: '' }, { dimension: '复用', standard: '第二个同类场景复制周期缩短 ≥50%', passed: false, note: '' }] },
  { id: 'M4', milestone: 'M4', month: '第 30 个月', title: '阶段三阶段门：规模化', status: '未开始', questions: '行业资产是否形成？伙伴交付占比 ≥30%、订阅/生态收入占比 ≥30%？是否进入 3 个左右行业？', checklist_json: [{ dimension: '行业资产', standard: '行业数据集、评测集、行业模型与模板形成', passed: false, note: '' }, { dimension: '生态', standard: '伙伴交付占比 ≥30%；订阅/生态收入占新增合同 ≥30%', passed: false, note: '' }, { dimension: '客户', standard: '进入 3 个左右行业；SLA 与客户满意度稳定', passed: false, note: '' }] }
]

export const evaluations = [
  { id: 'eval-1', target_type: 'skill', target_id: 'skill_equipment_diag', name: '设备诊断技能评测（48 样本）', dataset_size: 48, metrics_json: { rootCauseAccuracy: 0.89, citationPrecision: 0.92, closureRate: 0.74, humanInterventionRate: 0.26, hallucinationRate: 0.02, avgLatencyMs: 1280, avgCost: 0.18 }, status: '通过', created_at: '2026-12-20T08:00:00.000Z' },
  { id: 'eval-2', target_type: 'skill', target_id: 'skill_quality_8d', name: '质量 8D 技能评测（32 样本）', dataset_size: 32, metrics_json: { rootCauseAccuracy: 0.86, citationPrecision: 0.9, closureRate: 0.71, humanInterventionRate: 0.29, hallucinationRate: 0.03, avgLatencyMs: 1620, avgCost: 0.22 }, status: '通过', created_at: '2026-12-21T08:00:00.000Z' },
  { id: 'eval-3', target_type: 'skill', target_id: 'skill_sop', name: '工艺 SOP 助手评测（40 样本）', dataset_size: 40, metrics_json: { citationPrecision: 0.94, answerAccuracy: 0.91, versionMatchRate: 1.0, avgLatencyMs: 640, avgCost: 0.05 }, status: '通过', created_at: '2026-12-22T08:00:00.000Z' },
  { id: 'eval-4', target_type: 'skill', target_id: 'skill_shift', name: '班前会数字一致性评测（20 样本）', dataset_size: 20, metrics_json: { numberConsistency: 1.0, summaryCompleteness: 0.93, missingRate: 0.01, avgLatencyMs: 480, avgCost: 0.03 }, status: '通过', created_at: '2026-12-22T08:00:00.000Z' },
  { id: 'eval-5', target_type: 'skill', target_id: 'skill_safety', name: '安全规程问答评测（30 样本）', dataset_size: 30, metrics_json: { citationPrecision: 0.93, answerAccuracy: 0.9, outdatedRefRate: 0.0, avgLatencyMs: 560, avgCost: 0.04 }, status: '通过', created_at: '2026-12-23T08:00:00.000Z' },
  { id: 'eval-6', target_type: 'agent', target_id: 'ag_workorder', name: 'L3 工单回写代理回归评测（12 样本）', dataset_size: 12, metrics_json: { approvalCoverage: 1.0, idempotencyVerified: 1.0, rollbackSuccessRate: 1.0, incidentCount: 0 }, status: '通过', created_at: '2026-12-23T08:00:00.000Z' }
]

export { round }
