import { insertRow, one, nowIso, uid, withSavepoint, updateRow } from '../db.js'
import { tenants, sites, users, permissions, equipment, sensors, alarms, connectors, models, quotas, settings } from './base.js'
import { knowledge, sopOperations, safetyQuestions, safetyHazards } from './knowledge.js'
import {
  batches, qualityDefects, customerComplaints, kpiDaily, productionShifts, energyRecords,
  materialKits, workOrders, scenarios, scenarioPackages, gates, evaluations
} from './business.js'
import { skills, agents } from './skills.js'
import { AGENT_PROFILES } from './agentProfiles.js'
import { appendAudit } from '../services/audit.js'
import { buildShiftReport } from '../domain/production.js'

function normalizeRow(obj) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    if (k.endsWith('_json')) out[k] = typeof v === 'string' ? v : JSON.stringify(v ?? null)
    else if (typeof v === 'boolean') out[k] = v ? 1 : 0
    else if (v !== null && typeof v === 'object') out[k] = JSON.stringify(v)
    else out[k] = v === undefined ? null : v
  }
  return out
}

function insertMany(db, table, list) {
  for (const item of list) insertRow(db, table, normalizeRow(item))
}

function replaceMany(db, table, list) {
  for (const item of list) {
    const row = normalizeRow(item)
    const keys = Object.keys(row)
    db.prepare(`INSERT OR REPLACE INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]))
  }
}

// 仅刷新种子字段，保留已有运行期状态列（签署/归档/确认/关闭/工单状态等）
function mergeMany(db, table, list, preserveCols = [], pk = 'id') {
  for (const item of list) {
    const row = normalizeRow(item)
    const key = row[pk]
    const existing = key !== undefined ? one(db, `SELECT * FROM ${table} WHERE ${pk} = ?`, key) : null
    if (!existing) {
      insertRow(db, table, row)
      continue
    }
    const upd = { ...row }
    delete upd[pk]
    preserveCols.forEach((c) => delete upd[c])
    if (Object.keys(upd).length) updateRow(db, table, key, upd)
  }
}

const seedTasks = [
  {
    id: 'task-1',
    code: 'T-20261228-001',
    title: 'M-101 磨机振动升高诊断与检修方案',
    scenario_key: 'equipment',
    user_id: 'u_equip',
    role: 'equipment',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 产线: '一号喷煤线', 设备: 'M-101（立式磨机）', 时间窗: '近 24 小时' },
    goal: '定位 M-101 振动升高原因，给出检修建议；不影响当前生产。',
    priority: 'P1',
    constraints_json: ['只读振动与油液数据', '禁止自动下发', '结果需附证据与人工复核点'],
    resources_json: { 知识范围: ['M-101 设备手册 v3.2', 'M-101 振动案例'], 技能: ['设备点检与检修'], 模型: 'auto', 可调用系统: ['SCADA（只读）', '时序数据库（只读）', 'CMMS（受控写）'] },
    responsibility_json: { 发起人: '张明远', 审批人: '设备主管', 交付物: '诊断报告与工单草案', 时限: '48 小时内' },
    status: 'pending',
    stage: '待执行',
    agent_level: 'L2',
    acceptance_criteria: '根因准确率 ≥85%；引用正确率 ≥90%；工单采纳率 ≥70%；结论附测点快照与人工复核点',
    result_summary: null,
    artifact_ids_json: [],
    model_code: null,
    due_at: '2026-12-30T10:00:00.000Z',
    created_at: '2026-12-28T01:20:00.000Z',
    updated_at: '2026-12-28T01:20:00.000Z'
  },
  {
    id: 'task-2',
    code: 'T-20261218-002',
    title: 'B20261218 烧结裂纹质量分析与 8D',
    scenario_key: 'quality',
    user_id: 'u_quality',
    role: 'quality',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 产线: '烧结线', 产品: '烧结齿轮坯', 批次: 'B20261218', 时间窗: '2026-12-18 至 2026-12-28' },
    goal: '分析批次 B20261218 烧结裂纹根因，生成 8D 报告草案与纠正措施清单。',
    priority: 'P0',
    constraints_json: ['结论附证据', '质量放行由人签字', '不自动修改 QMS 记录'],
    resources_json: { 知识范围: ['烧结工序工艺操作规程 v2.1', 'B20260912 8D 案例', '检验规范 v1.8'], 技能: ['质量分析与 8D'], 模型: 'auto', 可调用系统: ['QMS（只读）', 'MES（只读）'] },
    responsibility_json: { 发起人: '陈思雨', 审批人: '质量经理', 交付物: '8D 报告', 时限: '7 天内' },
    status: 'completed',
    stage: '已完成',
    agent_level: 'L2',
    acceptance_criteria: '8D 周期缩短 ≥35%；结论附参数偏差证据；报告采纳率 ≥75%',
    result_summary: '已生成 B20261218 烧结裂纹 8D 报告草案：烧结温度 1185℃ 超窗口 20℃，冷却速率 38℃/min 超窗口 8℃/min，批次 FPY 98.5%（1182/1200，缺陷 18 件）；初步根因为烧结温度偏高叠加冷却速率过快；已生成围堵措施与纠正措施清单，待质量工程师签署。',
    artifact_ids_json: ['art-8d-001'],
    model_code: 'industrial-private-72b',
    due_at: '2026-12-25T10:00:00.000Z',
    created_at: '2026-12-18T08:10:00.000Z',
    updated_at: '2026-12-20T03:30:00.000Z'
  },
  {
    id: 'task-3',
    code: 'T-20261227-003',
    title: 'M-101 主轴承检查与润滑工单下发',
    scenario_key: 'equipment',
    user_id: 'u_equip',
    role: 'equipment',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 产线: '一号喷煤线', 设备: 'M-101', 时间窗: '近 24 小时' },
    goal: '根据诊断结论生成 M-101 主轴承检查与润滑工单草案，经设备主管审批后写回 CMMS。',
    priority: 'P1',
    constraints_json: ['只读设备数据', '写操作必须审批', '幂等键防重复提交'],
    resources_json: { 知识范围: ['M-101 设备手册 v3.2'], 技能: ['设备点检与检修'], 模型: 'auto', 可调用系统: ['CMMS（受控写）'] },
    responsibility_json: { 发起人: '张明远', 审批人: '设备主管', 交付物: 'CMMS 工单草案', 时限: '24 小时内' },
    status: 'awaiting_approval',
    stage: '待审批',
    agent_level: 'L3',
    acceptance_criteria: '工单内容含检查项、备件与安全提示；审批通过后写入 CMMS 并返回回执',
    result_summary: '已生成工单草案并提交审批（AP-20261227-001）：主轴承检查、补加锂基润滑脂、油样铁谱分析；预计停机 4 小时。',
    artifact_ids_json: ['art-diag-002', 'art-wo-001'],
    model_code: 'industrial-private-32b',
    due_at: '2026-12-29T02:00:00.000Z',
    created_at: '2026-12-27T09:05:00.000Z',
    updated_at: '2026-12-27T09:40:00.000Z'
  },
  {
    id: 'task-4',
    code: 'T-20261226-004',
    title: '烧结工序冷却速率参数异常 SOP 问答',
    scenario_key: 'sop',
    user_id: 'u_process',
    role: 'process',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 产线: '烧结线', 工序: '烧结', 设备: 'K-201' },
    goal: '核对当前烧结冷却速率 38℃/min 是否超出 SOP 窗口，并给出步骤建议与变更评估草稿。',
    priority: 'P1',
    constraints_json: ['版本与设备匹配', '高风险工艺需工程师确认', '超窗口必须走变更审批'],
    resources_json: { 知识范围: ['烧结工序工艺操作规程 v2.1'], 技能: ['工艺 SOP 助手'], 模型: 'auto', 可调用系统: ['PLM（只读）'] },
    responsibility_json: { 发起人: '李文博', 审批人: '工艺主管', 交付物: '操作卡与变更评估草稿', 时限: '当班' },
    status: 'completed',
    stage: '已完成',
    agent_level: 'L1',
    acceptance_criteria: '引用现行 SOP 版本与条款；参数比对由程序计算；生成变更评估草稿',
    result_summary: '冷却速率 38℃/min 超出 SOP v2.1 窗口（20~30℃/min），已生成操作卡与变更评估草稿；建议立即降低冷却风量并连续跟踪 3 个批次。',
    artifact_ids_json: ['art-sop-001'],
    model_code: 'industrial-private-32b',
    due_at: '2026-12-26T10:00:00.000Z',
    created_at: '2026-12-26T02:10:00.000Z',
    updated_at: '2026-12-26T02:18:00.000Z'
  },
  {
    id: 'task-5',
    code: 'T-20261228-005',
    title: '2026-12-28 班前会与交接班摘要',
    scenario_key: 'shift',
    user_id: 'u_op',
    role: 'operator',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 日期: '2026-12-28', 班次: '夜班 → 白班' },
    goal: '汇总昨日生产指标与异常，生成班前会摘要与交接班重点。',
    priority: 'P0',
    constraints_json: ['数字由程序计算', '来源可查', '班组长确认后归档'],
    resources_json: { 知识范围: ['制造运营指标字典 v1.0'], 技能: ['生产报表与班前会'], 模型: 'auto', 可调用系统: ['MES（只读）', '报警系统（只读）'] },
    responsibility_json: { 发起人: '王建国', 审批人: '班组长', 交付物: '班前会摘要与交接班记录', 时限: '班前会前' },
    status: 'pending',
    stage: '待执行',
    agent_level: 'L2',
    acceptance_criteria: '指标由程序计算并注明口径；异常清单完整；交接班重点不超过 5 条',
    result_summary: null,
    artifact_ids_json: [],
    model_code: null,
    due_at: '2026-12-28T08:00:00.000Z',
    created_at: '2026-12-28T00:30:00.000Z',
    updated_at: '2026-12-28T00:30:00.000Z'
  },
  {
    id: 'task-6',
    code: 'T-20261228-006',
    title: '高炉煤气区域作业安全规程问答',
    scenario_key: 'safety',
    user_id: 'u_op',
    role: 'operator',
    site_id: 'site-1',
    object_json: { 工厂: '苏州一号工厂', 区域: '高炉煤气区域', 主题: '煤气防护与作业许可' },
    goal: '回答进入高炉煤气区域作业的安全要求，并附现行规程条款引用。',
    priority: 'P0',
    constraints_json: ['引用现行规程', '不替代正式培训与作业许可'],
    resources_json: { 知识范围: ['高炉区域安全作业规程 v4.0'], 技能: ['安全培训与合规'], 模型: 'auto', 可调用系统: [] },
    responsibility_json: { 发起人: '王建国', 审批人: 'EHS', 交付物: '培训问答', 时限: '即时' },
    status: 'pending',
    stage: '待执行',
    agent_level: 'L1',
    acceptance_criteria: '回答准确且条款可核对；过期规程不参与引用',
    result_summary: null,
    artifact_ids_json: [],
    model_code: null,
    due_at: '2026-12-28T09:00:00.000Z',
    created_at: '2026-12-28T00:40:00.000Z',
    updated_at: '2026-12-28T00:40:00.000Z'
  }
]

const seedMessages = [
  { id: 'msg-1', task_id: 'task-1', role: 'user', content: '请诊断 M-101 振动升高原因，给出检修建议并生成工单草案。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: { source: 'task-create' }, created_at: '2026-12-28T01:20:00.000Z' },
  { id: 'msg-2', task_id: 'task-1', role: 'assistant', content: '任务单已创建。将从设备档案、近 24 小时振动/温度/油液时序、报警记录与手册条款装配上下文，执行确定性分析后给出诊断结论与人工复核点。点击“执行任务”开始。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: { status: 'awaiting-run' }, created_at: '2026-12-28T01:20:02.000Z' },
  { id: 'msg-3', task_id: 'task-2', role: 'user', content: '分析批次 B20261218 烧结裂纹原因并生成 8D 报告。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: {}, created_at: '2026-12-18T08:10:00.000Z' },
  {
    id: 'msg-4', task_id: 'task-2', role: 'assistant',
    content: '已完成 B20261218 烧结裂纹分析：过程参数显示烧结温度 1185℃（超出 1130~1165℃ 窗口 20℃）、冷却速率 38℃/min（超出 20~30℃/min 窗口 8℃/min）。初步根因为烧结温度偏高叠加冷却速率过快导致热应力裂纹，已生成 8D 报告草案（D1-D8）与纠正措施清单，请质量工程师确认签署。说明：本次仅有批次参数快照，缺少连续测量序列，SPC 判异未执行，待接入连续数据后补充。',
    steps_json: [
      { name: '上下文装配', tool: 'context.assemble', status: 'done', output: '批次 B20261218、5 条批次参数、同类缺陷 2 条、客诉 1 条、检验规范 v1.8', durationMs: 210 },
      { name: '参数偏差计算', tool: 'quality.deviation', status: 'done', output: '烧结温度 +3.0%（超范围）；冷却速率 +52.0%（超范围）；保温时间 -6.7%（范围内）', durationMs: 35 },
      { name: 'SPC 判异', tool: 'spc.analyze', status: 'skipped', output: '仅参数快照、缺少连续测量序列，SPC 判异未执行（待接入连续数据）', durationMs: 0 },
      { name: '知识条款检索', tool: 'retrieval.search', status: 'done', output: '命中《烧结工序工艺操作规程 v2.1》4.2/4.3/4.4 条与 B20260912 案例 3 条', durationMs: 46 },
      { name: '8D 草案生成', tool: 'eightd.compose', status: 'done', output: '生成 D1-D8 草案与纠正措施 4 条', durationMs: 640 },
      { name: '交付物与复核点', tool: 'artifact.store', status: 'done', output: '8D 报告草案已保存（待签署）', durationMs: 55 }
    ],
    citations_json: [
      { index: 1, assetId: 'KA-002', assetTitle: '烧结工序工艺操作规程', clause: '4.2', section: '烧结温度控制', version: 'v2.1', effectiveDate: '2026-01-01', snippet: '烧结温度控制窗口为 1130~1165℃（目标 1150℃）。温度超过 1165℃ 为预警，超过 1170℃ 易产生过烧并显著增加烧结裂纹风险。' },
      { index: 2, assetId: 'KA-002', assetTitle: '烧结工序工艺操作规程', clause: '4.3', section: '冷却速率控制', version: 'v2.1', effectiveDate: '2026-01-01', snippet: '烧结后冷却速率应控制在 20~30 ℃/min。冷却速率超过 30 ℃/min 会增大热应力，与裂纹缺陷相关。' },
      { index: 3, assetId: 'KA-004', assetTitle: 'B20260912 烧结裂纹 8D 案例', clause: '案例 2.2', section: '根因分析', version: 'v1.0', effectiveDate: '2026-06-20', snippet: '烧结温度峰值 1182℃、冷却速率 37℃/min，叠加导致热应力裂纹。' }
    ],
    artifact_ids_json: ['art-8d-001'],
    meta_json: { modelCode: 'industrial-private-72b', confidence: 0.86, cost: 0.22 },
    created_at: '2026-12-18T08:12:00.000Z'
  },
  { id: 'msg-5', task_id: 'task-3', role: 'user', content: '根据 M-101 诊断结论生成主轴承检查与润滑工单草案。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: {}, created_at: '2026-12-27T09:05:00.000Z' },
  {
    id: 'msg-6', task_id: 'task-3', role: 'assistant',
    content: '已根据诊断结论生成工单草案（主轴承检查与润滑，预计停机 4 小时，备件：锂基润滑脂 NLGI 2 号）并提交设备主管审批（AP-20261227-001）。审批通过后将写入 CMMS 并返回回执；未通过前不会写入生产系统。',
    steps_json: [
      { name: '读取诊断结论', tool: 'context.assemble', status: 'done', output: '采用任务 T-20261228-001 同设备诊断结论与手册条款 8.1', durationMs: 90 },
      { name: '动作分级校验', tool: 'action.grade', status: 'done', output: 'write_work_order 需 L3 授权 + 人工审批；幂等键 task-3-wo-M-101', durationMs: 20 },
      { name: '影响预览生成', tool: 'impact.preview', status: 'done', output: '预计停机 4h，备件 1 项，无安全联锁写操作', durationMs: 60 },
      { name: '提交审批', tool: 'approval.create', status: 'done', output: '审批单 AP-20261227-001 待设备主管审批', durationMs: 45 }
    ],
    citations_json: [{ index: 1, assetId: 'KA-001', assetTitle: '立式磨机 M-101 操作与维护手册', clause: '8.1', section: '检修安全', version: 'v3.2', effectiveDate: '2026-03-01', snippet: '检修前必须停机、断电、办理作业许可并执行挂牌上锁（LOTO），确认能量隔离完成。' }],
    artifact_ids_json: ['art-diag-002', 'art-wo-001'],
    meta_json: { modelCode: 'industrial-private-32b', approvalCode: 'AP-20261227-001' },
    created_at: '2026-12-27T09:08:00.000Z'
  },
  { id: 'msg-7', task_id: 'task-4', role: 'user', content: '当前烧结冷却速率 38℃/min，是否超出 SOP 要求？需要怎么处理？', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: {}, created_at: '2026-12-26T02:10:00.000Z' },
  {
    id: 'msg-8', task_id: 'task-4', role: 'assistant',
    content: '已按《烧结工序工艺操作规程 v2.1》核对：冷却速率标准窗口为 20~30 ℃/min，当前 38 ℃/min 超出上限 8 ℃/min，属于超窗口。建议立即降低冷却风量，将冷却速率回调至 25 ℃/min 附近，并连续跟踪 3 个批次的裂纹缺陷与强度；已生成变更评估草稿（待工艺主管审批）。',
    steps_json: [
      { name: 'SOP 条款检索', tool: 'retrieval.search', status: 'done', output: '《烧结工序工艺操作规程 v2.1》4.3 冷却速率控制', durationMs: 32 },
      { name: '参数窗口比对', tool: 'sop.paramCompare', status: 'done', output: '冷却速率 38 vs 20~30 ℃/min → 超出标准范围', durationMs: 12 },
      { name: '变更评估草稿', tool: 'change.assess', status: 'done', output: '生成影响评估与回退方案（回退至 v2.1 原参数）', durationMs: 180 }
    ],
    citations_json: [
      { index: 1, assetId: 'KA-002', assetTitle: '烧结工序工艺操作规程', clause: '4.3', section: '冷却速率控制', version: 'v2.1', effectiveDate: '2026-01-01', snippet: '烧结后冷却速率应控制在 20~30 ℃/min。冷却速率超过 30 ℃/min 会增大热应力，与裂纹缺陷相关；超过 35 ℃/min 必须降低冷却风量并通知工艺工程师。' },
      { index: 2, assetId: 'KA-002', assetTitle: '烧结工序工艺操作规程', clause: '6.2', section: '工艺参数变更管理', version: 'v2.1', effectiveDate: '2026-01-01', snippet: '工艺参数超出控制窗口或需要调整控制上下限时，必须提交工艺变更申请并附影响评估，由工艺主管审批后方可执行。' }
    ],
    artifact_ids_json: ['art-sop-001'],
    meta_json: { modelCode: 'industrial-private-32b', confidence: 0.88 },
    created_at: '2026-12-26T02:12:00.000Z'
  },
  { id: 'msg-9', task_id: 'task-5', role: 'user', content: '生成今天班前会摘要和交接班重点。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: {}, created_at: '2026-12-28T00:30:00.000Z' },
  { id: 'msg-10', task_id: 'task-5', role: 'assistant', content: '任务单已创建。将汇总 2026-12-28 的 KPI、班次产量、报警与缺陷记录，由程序计算后生成班前会摘要与交接班重点。点击“执行任务”开始。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: { status: 'awaiting-run' }, created_at: '2026-12-28T00:30:02.000Z' },
  { id: 'msg-11', task_id: 'task-6', role: 'user', content: '进入高炉煤气区域作业需要满足哪些安全要求？', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: {}, created_at: '2026-12-28T00:40:00.000Z' },
  { id: 'msg-12', task_id: 'task-6', role: 'assistant', content: '任务单已创建。将检索现行《高炉区域安全作业规程 v4.0》相关条款并给出带引用的回答。点击“执行任务”开始。', steps_json: [], citations_json: [], artifact_ids_json: [], meta_json: { status: 'awaiting-run' }, created_at: '2026-12-28T00:40:02.000Z' }
]

const shiftReport1228 = buildShiftReport({ shifts: productionShifts, kpiRows: kpiDaily, alarms, defects: qualityDefects, date: '2026-12-28' })

const seedArtifacts = [
  {
    id: 'art-8d-001', code: 'ART-20261220-001', task_id: 'task-2', type: '8d_report', title: 'B20261218 烧结裂纹 8D 报告（草案）', format: 'markdown',
    content_json: {
      summary: '针对批次 B20261218 烧结齿轮坯表面裂纹（18 件，FPY 98.5%，1182/1200）完成 8D 分析草案。',
      defect: { code: 'QF-20261218-03', batchNo: 'B20261218', product: '烧结齿轮坯', defectType: '烧结裂纹', qty: 18, severity: '高' },
      deviations: [
        { param: '烧结温度', actual: 1185, target: 1150, range: [1130, 1165], deviationPct: 3, outOfRange: true },
        { param: '冷却速率', actual: 38, target: 25, range: [20, 30], deviationPct: 52, outOfRange: true },
        { param: '保温时间', actual: 42, target: 45, range: [40, 50], deviationPct: -6.7, outOfRange: false },
        { param: '配碳量', actual: 4.45, target: 4.4, range: [4.2, 4.6], deviationPct: 1.1, outOfRange: false }
      ],
      eightD: {
        d1: { title: 'D1 组建团队', content: '质量工程师（组长）、工艺工程师、生产班组长、检验员、设备工程师。' },
        d2: { title: 'D2 问题描述', content: '批次 B20261218 在烧结炉出口发现 18 件表面裂纹；同批次 86 件库存已隔离复检。' },
        d3: { title: 'D3 围堵措施', content: '同批次 100% 复检并隔离；通知仓储暂停发运；联系客户确认在途状态。' },
        d4: { title: 'D4 根本原因', content: '烧结温度 1185℃（超出 1130~1165℃ 窗口）+ 冷却速率 38℃/min（超出 20~30℃/min 窗口）叠加导致热应力裂纹。置信度 78%。' },
        d5: { title: 'D5 永久纠正措施', content: '将烧结温度与冷却速率纳入 SPC 在线监控并设置偏离报警；修订工艺卡；更新岗位 SOP 并完成培训。' },
        d6: { title: 'D6 实施并验证', content: '连续跟踪 3 个批次，验证缺陷率回归基线且 Cpk ≥ 1.33。' },
        d7: { title: 'D7 预防再发', content: '纳入经验案例库、更新 FMEA、横向检查 2# 烧结线同类参数窗口。' },
        d8: { title: 'D8 结案', content: '质量经理审核签署，30 天后复查效果。' }
      },
      citations: ['烧结工序工艺操作规程 v2.1 4.2', '烧结工序工艺操作规程 v2.1 4.3', 'B20260912 烧结裂纹 8D 案例 2.2']
    },
    status: '待签署', version: 1, signed_by: null, signed_at: null, archived: 0,
    created_at: '2026-12-20T03:30:00.000Z', updated_at: '2026-12-20T03:30:00.000Z'
  },
  {
    id: 'art-diag-002', code: 'ART-20261227-002', task_id: 'task-3', type: 'diagnosis_report', title: 'M-101 振动升高诊断报告', format: 'markdown',
    content_json: {
      summary: '近 24 小时 M-101 振动 X 向最新 7.611 mm/s（报警阈值 7.1），轴承温度 79.633℃（预警 75℃），润滑油水分 0.214%（报警阈值 0.2%），主电机电流 63.329 A（预警阈值 62 A）。主要根因：轴承磨损/润滑不良（置信度 82%）。',
      findings: [
        { sensor: '振动 X 向', latest: 7.611, unit: 'mm/s', status: '报警' },
        { sensor: '轴承温度', latest: 79.633, unit: '℃', status: '预警' },
        { sensor: '润滑油水分', latest: 0.214, unit: '%', status: '报警' },
        { sensor: '主电机电流', latest: 63.329, unit: 'A', status: '预警' }
      ],
      recommendations: ['24 小时内安排停机窗口检查主轴承游隙与滚道磨损', '补加/更换锂基润滑脂 NLGI 2 号', '取油样做铁谱分析', '检查密封件与冷却水腔'],
      citations: ['M-101 操作与维护手册 v3.2 5.2/5.3/6.1/7.2', 'M-101 振动案例 案例 1.2'],
      manualReview: ['现场核对测点安装与采样有效性', '核对检修记录与备件库存', '工单草案须经设备主管审批']
    },
    status: '已生成', version: 1, signed_by: null, signed_at: null, archived: 0,
    created_at: '2026-12-27T09:10:00.000Z', updated_at: '2026-12-27T09:10:00.000Z'
  },
  {
    id: 'art-wo-001', code: 'ART-20261227-003', task_id: 'task-3', type: 'work_order_draft', title: '【M-101】轴承磨损/润滑不良检查与处理 工单草案', format: 'form',
    content_json: {
      targetSystem: 'CMMS',
      equipment: 'M-101 立式磨机',
      type: '维修工单',
      priority: '高',
      assigneeRole: '设备工程师',
      estimatedHours: 4,
      parts: ['锂基润滑脂 NLGI 2 号', '主轴承 23244CC/W33（核对备件库存 3 套）'],
      tasks: ['停机挂牌上锁（LOTO），确认能量隔离', '检查主轴承滚道与游隙', '取油样送 LIMS 做铁谱分析', '更换/补加润滑脂并检查密封', '复测振动与温度，恢复运行'],
      safetyNotes: '执行检修前办理停机挂牌上锁（LOTO）；禁止在运行状态下调整联轴器或紧固地脚螺栓。',
      approvalCode: 'AP-20261227-001'
    },
    status: '待审批', version: 1, signed_by: null, signed_at: null, archived: 0,
    created_at: '2026-12-27T09:12:00.000Z', updated_at: '2026-12-27T09:12:00.000Z'
  },
  {
    id: 'art-sop-001', code: 'ART-20261226-004', task_id: 'task-4', type: 'sop_card', title: '烧结工序冷却速率参数异常操作卡（变更评估草稿）', format: 'markdown',
    content_json: {
      process: '烧结',
      question: '当前冷却速率 38℃/min 是否超窗口？',
      comparisons: [
        { name: '冷却速率', value: 38, standard: 25, min: 20, max: 30, unit: '℃/min', status: '超出标准范围', outOfRange: true }
      ],
      steps: ['1. 立即降低冷却风量，将冷却速率回调至 25℃/min 附近', '2. 检查冷却段风门开度与风机频率设定', '3. 连续跟踪 3 个批次的裂纹缺陷与强度', '4. 若 2 个批次内未回落，提交工艺变更评审'],
      changeAssessmentDraft: {
        summary: '拟对冷却速率控制参数提交变更评估；当前 38℃/min 超出 SOP v2.1 窗口。',
        approvalPath: '工艺工程师发起 → 工艺主管审核 → 生产班组执行确认',
        rollback: '若连续 2 批次出现质量异常，回退至 SOP v2.1 原参数'
      }
    },
    status: '待确认', version: 1, signed_by: null, signed_at: null, archived: 0,
    created_at: '2026-12-26T02:16:00.000Z', updated_at: '2026-12-26T02:16:00.000Z'
  },
  {
    id: 'art-shift-003', code: 'ART-20261228-005', task_id: null, type: 'shift_summary', title: '2026-12-28 班前会摘要与交接班记录', format: 'markdown',
    content_json: {
      date: shiftReport1228.date,
      summary: shiftReport1228.summary,
      kpi: shiftReport1228.kpiSummary ? {
        oee: shiftReport1228.kpiSummary.avgOee,
        fpy: shiftReport1228.kpiSummary.avgFpy,
        defectRate: shiftReport1228.kpiSummary.avgDefectRate,
        downtimeMin: shiftReport1228.kpiSummary.totalDownMinutes,
        outputQty: shiftReport1228.kpiSummary.totalOutput
      } : null,
      anomalies: shiftReport1228.anomalies,
      handover: shiftReport1228.handover,
      manualReview: shiftReport1228.manualReview
    },
    status: '已归档', version: 1, signed_by: '王建国', signed_at: '2026-12-29T00:45:00.000Z', archived: 1,
    created_at: '2026-12-29T00:30:00.000Z', updated_at: '2026-12-29T00:45:00.000Z'
  }
]

const seedApprovals = [
  {
    id: 'ap-001', code: 'AP-20261227-001', task_id: 'task-3', title: 'M-101 主轴承检查工单下发 CMMS', action_type: 'write_work_order', risk_level: '低', status: 'pending',
    preview_json: {
      system: 'CMMS / EAM', action: '创建维修工单', method: 'POST /api/work-orders', fields: { equipment: 'M-101', title: '主轴承检查与润滑', type: '维修工单', priority: '高', estimatedHours: 4, parts: ['锂基润滑脂 NLGI 2 号', '主轴承 23244CC/W33'], assigneeRole: '设备工程师' }
    },
    impact_json: { equipment: 'M-101 立式磨机', plannedDowntimeHours: 4, productionImpact: '一号喷煤线短时降负荷，不影响高炉连续生产', safetyImpact: '无安全联锁写操作；检修须执行 LOTO', reversible: '可作废', risks: ['停机窗口安排冲突', '备件库存需核对'] },
    requested_by: 'u_equip', approver_role: 'equipment', decided_by: null, decision_note: null, idempotency_key: 'task-3-wo-M-101',
    receipt_json: null,
    timeline_json: [
      { ts: '2026-12-27T09:12:00.000Z', actor: '系统（AI 草案）', action: '生成工单草案', note: 'L3 受控写，等待人工审批' },
      { ts: '2026-12-27T09:13:00.000Z', actor: '周启航', action: '约束校验通过', note: '权限边界、幂等键、设备编码校验通过；未触碰安全联锁' },
      { ts: '2026-12-27T09:14:00.000Z', actor: '张明远', action: '提交审批', note: '提交设备主管审批' }
    ],
    created_at: '2026-12-27T09:14:00.000Z', updated_at: '2026-12-27T09:14:00.000Z'
  },
  {
    id: 'ap-002', code: 'AP-20261205-002', task_id: null, title: 'B20261205 划伤批次围堵措施回写 QMS', action_type: 'write_qms_action', risk_level: '中', status: 'done',
    preview_json: { system: 'QMS', action: '创建纠正措施单', trade: 'QMS' },
    impact_json: { batch: 'B20261205', qty: 9, note: '围堵措施：缺陷 9 件复检+隔离，不涉及召回' },
    requested_by: 'u_quality', approver_role: 'quality', decided_by: 'u_quality', decision_note: '核对无误，同意',
    idempotency_key: 'qms-action-20261205-01',
    receipt_json: { receiptNo: 'QMS-ACK-20261205-071', system: 'QMS', accepted: true, at: '2026-12-05T08:50:00.000Z' },
    timeline_json: [
      { ts: '2026-12-05T08:10:00.000Z', actor: '系统（AI 草案）', action: '生成围堵措施', note: '批次 B20261205 划伤' },
      { ts: '2026-12-05T08:40:00.000Z', actor: '陈思雨', action: '审批通过', note: '核对无误，同意' },
      { ts: '2026-12-05T08:50:00.000Z', actor: '受控写入适配器', action: '写入 QMS 并返回回执', note: 'QMS-ACK-20261205-071' }
    ],
    created_at: '2026-12-05T08:10:00.000Z', updated_at: '2026-12-05T08:50:00.000Z'
  },
  {
    id: 'ap-003', code: 'AP-20261223-003', task_id: null, title: '烧结工序冷却速率控制限调整（工艺变更）', action_type: 'process_change', risk_level: '高', status: 'rejected',
    preview_json: { system: 'MES 工艺参数', action: '调整冷却速率控制上限', fields: { from: '20~30 ℃/min', to: '25~35 ℃/min' } },
    impact_json: { process: '烧结', qualityRisk: '高', note: '可能增大裂纹风险，需补充验证数据' },
    requested_by: 'u_process', approver_role: 'process', decided_by: 'u_process', decision_note: '高风险工艺变更，需补充连续 3 个批次验证数据后再提交',
    idempotency_key: 'process-change-sintering-cooling-20261223',
    receipt_json: null,
    timeline_json: [
      { ts: '2026-12-23T03:00:00.000Z', actor: '李文博', action: '提交变更评估', note: '建议调整冷却速率控制上限' },
      { ts: '2026-12-23T05:20:00.000Z', actor: '工艺主管', action: '审批驳回', note: '需补充连续 3 个批次验证数据' }
    ],
    created_at: '2026-12-23T03:00:00.000Z', updated_at: '2026-12-23T05:20:00.000Z'
  }
]

export function seedAll(db) {
  const existing = one(db, 'SELECT COUNT(*) AS c FROM users')
  if (existing && existing.c > 0) return false

  return withSavepoint(db, () => {
  insertMany(db, 'tenants', tenants)
  insertMany(db, 'sites', sites)
  insertMany(db, 'users', users)
  insertMany(db, 'permissions', permissions)
  db.prepare("UPDATE users SET status = '启用' WHERE status IS NULL OR status = ''").run()
  db.prepare("UPDATE users SET created_at = COALESCE(created_at, '2026-12-28T00:00:00.000Z'), updated_at = COALESCE(updated_at, '2026-12-28T00:00:00.000Z')").run()
  insertMany(db, 'equipment', equipment)
  insertMany(db, 'sensors', sensors)
  insertMany(db, 'alarms', alarms)
  insertMany(db, 'connectors', connectors)
  insertMany(db, 'models', models)
  insertMany(db, 'quotas', quotas)
  insertMany(db, 'settings', settings)

  insertMany(db, 'knowledge_assets', knowledge.assets)
  insertMany(db, 'knowledge_terms', knowledge.terms)
  insertMany(db, 'sop_operations', sopOperations)
  insertMany(db, 'safety_questions', safetyQuestions)
  insertMany(db, 'safety_hazards', safetyHazards)

  insertMany(db, 'batches', batches)
  insertMany(db, 'quality_defects', qualityDefects)
  insertMany(db, 'customer_complaints', customerComplaints)
  insertMany(db, 'kpi_daily', kpiDaily)
  insertMany(db, 'production_shifts', productionShifts)
  insertMany(db, 'energy_records', energyRecords)
  insertMany(db, 'material_kits', materialKits)
  insertMany(db, 'work_orders', workOrders)
  insertMany(db, 'scenarios', scenarios)
  insertMany(db, 'scenario_packages', scenarioPackages)
  insertMany(db, 'gates', gates)
  insertMany(db, 'evaluations', evaluations)
  insertMany(db, 'skills', skills)
  insertMany(db, 'agents', agents)
  const seedTs = '2026-12-28T00:00:00.000Z'
  db.prepare(
    "UPDATE skills SET status = CASE WHEN lifecycle = '已发布' THEN '已上架' ELSE '未上架' END, source = '内置', published_at = CASE WHEN lifecycle = '已发布' THEN COALESCE(published_at, ?) ELSE published_at END, created_at = COALESCE(created_at, ?), updated_at = COALESCE(updated_at, ?) WHERE status IS NULL OR status = ''"
  ).run(seedTs, seedTs, seedTs)
  const agentProfileStmt = db.prepare(
    'UPDATE agents SET tagline = ?, avatar_color = ?, system_prompt = ?, opening_message = ?, suggestions_json = ?, source = ?, creator_id = ?, creator_name = ?, created_at = COALESCE(created_at, ?), updated_at = COALESCE(updated_at, ?), published_at = COALESCE(published_at, ?) WHERE id = ?'
  )
  for (const a of agents) {
    const p = AGENT_PROFILES[a.id]
    if (!p) continue
    agentProfileStmt.run(p.tagline, p.avatar_color, p.system_prompt, p.opening_message, JSON.stringify(p.suggestions), '内置', 'u_itot', '数智江海·工业工作台', seedTs, seedTs, seedTs, a.id)
  }

  insertMany(db, 'tasks', seedTasks)
  insertMany(db, 'task_messages', seedMessages)
  insertMany(db, 'artifacts', seedArtifacts)
  insertMany(db, 'approvals', seedApprovals)

  const sys = { id: 'system', name: '系统', role: 'system' }
  appendAudit(db, { actor: sys, action: 'seed.initialize', targetType: 'tenant', targetId: 't1', detail: { users: users.length, equipment: equipment.length, knowledge: knowledge.assets.length, scenarios: scenarios.length } })
  appendAudit(db, { actor: { id: 'u_equip', name: '张明远', role: 'equipment' }, action: 'task.create', targetType: 'task', targetId: 'task-1', detail: { code: 'T-20261228-001', title: 'M-101 磨机振动升高诊断与检修方案' } })
  appendAudit(db, { actor: { id: 'u_quality', name: '陈思雨', role: 'quality' }, action: 'task.complete', targetType: 'task', targetId: 'task-2', detail: { artifacts: ['art-8d-001'] } })
  appendAudit(db, { actor: { id: 'u_equip', name: '张明远', role: 'equipment' }, action: 'approval.create', targetType: 'approval', targetId: 'ap-001', detail: { code: 'AP-20261227-001', actionType: 'write_work_order' } })
  appendAudit(db, { actor: { id: 'u_quality', name: '陈思雨', role: 'quality' }, action: 'approval.approve', targetType: 'approval', targetId: 'ap-002', detail: { receipt: 'QMS-ACK-20261205-071' } })
  appendAudit(db, { actor: { id: 'u_process', name: '李文博', role: 'process' }, action: 'approval.reject', targetType: 'approval', targetId: 'ap-003', detail: { reason: '需补充连续 3 个批次验证数据' } })
  return true
  }, 'seed_all')
}

// 一次性生产数据迁移（幂等，由 schema_migrations 标记控制）：刷新种子口径与模拟系统数据，同时保留用户运行期新增记录与密码
export function applySeedV2(db) {
  return withSavepoint(db, () => {
    mergeMany(db, 'alarms', alarms, ['status', 'ack_by', 'root_cause'])
    mergeMany(db, 'connectors', connectors, ['status', 'latency_ms', 'last_health'])
    replaceMany(db, 'batches', batches)
    replaceMany(db, 'quality_defects', qualityDefects)
    replaceMany(db, 'customer_complaints', customerComplaints)
    replaceMany(db, 'kpi_daily', kpiDaily)
    replaceMany(db, 'production_shifts', productionShifts)
    replaceMany(db, 'energy_records', energyRecords)
    replaceMany(db, 'material_kits', materialKits)
    mergeMany(db, 'work_orders', workOrders, ['status', 'assignee'])
    replaceMany(db, 'knowledge_assets', knowledge.assets)
    replaceMany(db, 'knowledge_terms', knowledge.terms)
    replaceMany(db, 'sop_operations', sopOperations)
    replaceMany(db, 'safety_questions', safetyQuestions)
    mergeMany(db, 'safety_hazards', safetyHazards, ['status'])
    // 仅刷新用于口径修正的两份预置诊断/班前会交付物，保留签署/归档等运行期状态
    const refreshArtifacts = seedArtifacts.filter((a) => ['art-shift-003', 'art-diag-002'].includes(a.id))
    mergeMany(db, 'artifacts', refreshArtifacts, ['status', 'signed_by', 'signed_at', 'archived', 'updated_at'])
    const refreshMessages = seedMessages.filter((m) => ['msg-4', 'msg-6'].includes(m.id))
    replaceMany(db, 'task_messages', refreshMessages)
    // 预置审批单幂等键对齐运行期规则（仅仍待审批时）
    db.prepare("UPDATE approvals SET idempotency_key = 'task-3-wo-M-101' WHERE id = 'ap-001' AND status = 'pending' AND (idempotency_key IS NULL OR idempotency_key <> 'task-3-wo-M-101')").run()
    // 内置技能状态与种子保持一致（lifecycle=已发布）
    db.prepare("UPDATE skills SET lifecycle = '已发布', status = '已上架', published_at = COALESCE(published_at, '2026-12-28T00:00:00.000Z') WHERE COALESCE(source, '内置') = '内置' AND lifecycle IN ('草稿', '试运行')").run()
    // 保留管理员可能已显式关闭的 llm_enabled；仅补齐缺失配置
    appendAudit(db, { actor: { id: 'system', name: '系统', role: 'system' }, action: 'system.migrate.seed_v2', targetType: 'system', targetId: 'seed_v2', detail: { tables: ['alarms', 'connectors', 'batches', 'quality_defects', 'kpi_daily', 'material_kits', 'work_orders'] } })
  }, 'seed_v2_migration')
}
