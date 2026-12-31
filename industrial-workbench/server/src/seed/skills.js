import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SKILL_ROOT = path.resolve(__dirname, '../../../skills')

function readSkillMd(dir) {
  try {
    return fs.readFileSync(path.join(SKILL_ROOT, dir, 'SKILL.md'), 'utf8')
  } catch {
    return ''
  }
}

export const skills = [
  {
    id: 'skill_equipment_diag',
    key: 'equipment-diagnosis',
    name: '设备点检与检修',
    category: '设备',
    icon: 'ToolOutlined',
    description: '读取设备档案与测点时序，按阈值与趋势做确定性分析，检索手册条款与历史案例，生成诊断报告、维修方案与 CMMS 工单草案。',
    version: 'v1.2.0',
    owner: '张明远',
    agent_level: 'L2',
    lifecycle: '已发布',
    applicable: '设备报警、点检异常、振动/温度/油液异常诊断与检修方案',
    inputs_json: ['equipmentCode（必填）', 'window（默认近 24 小时）', 'focus（可选）'],
    outputs_json: ['设备诊断报告', '维修方案', 'CMMS 工单草案（待审批）', '备件建议'],
    data_sources_json: ['SCADA（OPC UA）', '时序数据库', 'LIMS 油液', 'CMMS 工单', '设备手册 v3.2', '历史案例'],
    tools_json: ['retrieval.search', 'timeseries.stats', 'timeseries.trend', 'threshold.evaluate', 'case.match', 'report.render', 'workorder.draft'],
    acceptance_json: ['测点数值与阈值判定由程序计算', '结论附测点快照与手册条款（含版本）', '工单草案须审批后写回', '人工复核点显式标注'],
    rollback: '审批前可撤回；写回失败按幂等键核实，不重复提交；工单可在 CMMS 作废并保留审计链',
    stats_json: { runs: 86, acceptanceRate: 0.74, avgMinutes: 6, costPerTask: 0.18, citationPrecision: 0.92 },
    skill_md: readSkillMd('equipment-diagnosis')
  },
  {
    id: 'skill_quality_8d',
    key: 'quality-8d',
    name: '质量分析与 8D',
    category: '质量',
    icon: 'SafetyCertificateOutlined',
    description: '缺陷/客诉 → 批次与过程参数追溯 → 根因分析 → 8D 报告 → 纠正措施清单。结论附证据，质量放行由人签。',
    version: 'v1.1.0',
    owner: '陈思雨',
    agent_level: 'L2',
    lifecycle: '已发布',
    applicable: '过程缺陷、客诉分析、8D 报告、SPC 异常解释',
    inputs_json: ['defectCode 或 batchNo', 'complaintCode（可选）', '过程参数实际值与标准窗口'],
    outputs_json: ['8D 报告（D1-D8）', '纠正措施清单', '参数偏差与证据链'],
    data_sources_json: ['QMS 质量数据', '批次参数', 'SRC 判异工具', '检验规范 v1.8', '历史 8D 案例'],
    tools_json: ['quality.deviation', 'spc.analyze', 'retrieval.search', 'case.match', 'report.render'],
    acceptance_json: ['偏差与超范围由程序计算', '根因必须绑定证据', '放行/隔离解除/召回必须人工签署'],
    rollback: '未签署前版本回退；签署后仅追加修订版本并保留历史',
    stats_json: { runs: 52, acceptanceRate: 0.71, avgMinutes: 9, costPerTask: 0.22, citationPrecision: 0.9 },
    skill_md: readSkillMd('quality-8d')
  },
  {
    id: 'skill_sop',
    key: 'sop-assistant',
    name: '工艺 SOP 助手',
    category: '工艺',
    icon: 'ReadOutlined',
    description: '问题/工步 → 检索 SOP 与参数 → 步骤建议 → 引用与确认。版本与设备匹配，高风险工艺需工程师确认。',
    version: 'v1.0.0',
    owner: '李文博',
    agent_level: 'L1',
    lifecycle: '已发布',
    applicable: '工艺规程问答、工步参数查询、变更影响评估草稿',
    inputs_json: ['question', 'process（烧结/喷煤/机加）', 'actualParams（可选）'],
    outputs_json: ['SOP 问答', '操作卡', '变更评估草稿'],
    data_sources_json: ['烧结工序工艺操作规程 v2.1', '喷煤 SOP v2.0', '机加 SOP v1.5', '工艺案例'],
    tools_json: ['retrieval.search', 'sop.paramCompare', 'report.render'],
    acceptance_json: ['回答引用现行版本与生效日期', '参数范围比较由程序完成', '超窗口→变更评估草稿进入审批'],
    rollback: '变更草稿可撤销；参数回退至原 SOP 版本',
    stats_json: { runs: 143, acceptanceRate: 0.82, avgMinutes: 1, costPerTask: 0.05, citationPrecision: 0.94 },
    skill_md: readSkillMd('sop-assistant')
  },
  {
    id: 'skill_shift',
    key: 'shift-report',
    name: '生产报表与班前会',
    category: '生产',
    icon: 'BarChartOutlined',
    description: '多源数据汇总 → 异常识别 → 简报/交接班 → 异常跟踪。数字由程序计算，来源可查。',
    version: 'v1.0.0',
    owner: '王建国',
    agent_level: 'L2',
    lifecycle: '已发布',
    applicable: '班前会摘要、交接班记录、生产异常清单',
    inputs_json: ['date', 'siteId', 'line（可选）'],
    outputs_json: ['班前会摘要', '交接班记录', '异常清单'],
    data_sources_json: ['MES 产量', 'KPI 日表', '报警', '质量缺陷', '班次记录'],
    tools_json: ['kpi.aggregate', 'anomaly.detect', 'report.render'],
    acceptance_json: ['数字全部来自程序汇总', '缺失数据显式标注', '交接班需班组长确认归档'],
    rollback: '重新生成产生新版本；已归档记录不可覆盖',
    stats_json: { runs: 210, acceptanceRate: 0.88, avgMinutes: 2, costPerTask: 0.03, numberConsistency: 1.0 },
    skill_md: readSkillMd('shift-report')
  },
  {
    id: 'skill_safety',
    key: 'safety-training',
    name: '安全培训与合规',
    category: '安全',
    icon: 'AlertOutlined',
    description: '规程问答 → 情景演练 → 考核 → 隐患清单与整改建议。不替代正式培训、作业许可与审批。',
    version: 'v1.0.0',
    owner: 'EHS 安全部',
    agent_level: 'L1',
    lifecycle: '已发布',
    applicable: '安全规程问答、安全考核、隐患分级与整改建议',
    inputs_json: ['mode(qa|quiz|grade|hazards)', 'question / answers / count'],
    outputs_json: ['培训问答', '题库与考核结果', '隐患清单', '整改建议'],
    data_sources_json: ['高炉区域安全作业规程 v4.0', '设备检修作业安全规程 v2.3', '安全题库', '隐患台账'],
    tools_json: ['retrieval.search', 'quiz.build', 'quiz.grade', 'hazard.analyze'],
    acceptance_json: ['引用现行规程条款', '组卷不下发答案', '评分由后端完成（80 分及格）'],
    rollback: '考核与培训记录保留版本，不覆盖历史',
    stats_json: { runs: 167, acceptanceRate: 0.79, avgMinutes: 3, costPerTask: 0.04, passRate: 0.91 },
    skill_md: readSkillMd('safety-training')
  },
  {
    id: 'skill_energy',
    key: 'energy-analysis',
    name: '能耗优化',
    category: '能耗',
    icon: 'ThunderboltOutlined',
    description: '分线/区域能耗对比基线，识别异常并给出解释与节能措施建议。',
    version: 'v0.9.0',
    owner: '能源管理员',
    agent_level: 'L2',
    lifecycle: '已发布',
    applicable: '能耗异常识别、节能措施建议、节能量测算',
    inputs_json: ['时间范围', 'line/area（可选）'],
    outputs_json: ['能耗分析报告', '异常解释', '节能措施清单'],
    data_sources_json: ['能源计量数据', '产量与班次'],
    tools_json: ['energy.compare', 'anomaly.explain', 'report.render'],
    acceptance_json: ['偏差与节电量由程序计算', '异常需按产量折算核实', '措施须能源管理员评审'],
    rollback: '措施未实施前可废弃；不直接控制设备',
    stats_json: { runs: 12, acceptanceRate: 0.66, avgMinutes: 4, costPerTask: 0.07, savingKwh: 1860 },
    skill_md: readSkillMd('energy-analysis')
  },
  {
    id: 'skill_kitting',
    key: 'kitting',
    name: '供应链齐套跟单',
    category: '供应链',
    icon: 'DeliverOutlined',
    description: '按订单核对物料需求与库存/到货计划，计算缺口与延误天数，输出齐套报告与跟单建议。',
    version: 'v0.9.0',
    owner: '刘志强',
    agent_level: 'L2',
    lifecycle: '已发布',
    applicable: '齐套检查、交付风险预警、跟单纪要',
    inputs_json: ['订单范围', 'requiredDate'],
    outputs_json: ['齐套报告', '交付风险清单', '跟单纪要'],
    data_sources_json: ['ERP 库存', 'WMS', '采购到货计划', 'MES 订单'],
    tools_json: ['kitting.calc', 'risk.rank', 'report.render'],
    acceptance_json: ['缺口/覆盖率/延误天数由程序计算', '交期与替代料须人工确认'],
    rollback: '跟单建议可撤销；不直接修改采购订单',
    stats_json: { runs: 18, acceptanceRate: 0.7, avgMinutes: 3, costPerTask: 0.05, advanceDays: 3 },
    skill_md: readSkillMd('kitting')
  },
  {
    id: 'skill_design',
    key: 'design-assist',
    name: '研发设计辅助',
    category: '研发',
    icon: 'BuildOutlined',
    description: '图纸/标准/历史设计检索与设计变更影响分析草稿（P2 观察储备）。',
    version: 'v0.1.0',
    owner: '技术中心',
    agent_level: 'L1',
    lifecycle: '已发布',
    applicable: '图纸标准检索、DFMEA 与变更影响分析（规划）',
    inputs_json: ['query', 'docType（可选）'],
    outputs_json: ['检索报告', '变更影响分析草稿'],
    data_sources_json: ['PLM 图纸/BOM', '标准库'],
    tools_json: ['retrieval.search', 'change.impact'],
    acceptance_json: ['变更须按 PLM 流程审批', '不替代设计校核'],
    rollback: '草稿可弃用',
    stats_json: { runs: 0, acceptanceRate: 0, avgMinutes: 0, costPerTask: 0 },
    skill_md: readSkillMd('design-assist')
  }
]

export const agents = [
  {
    id: 'ag_equipment', code: 'AG-EQUIP-01', name: '设备诊断智能体', level: 'L2', scenario_key: 'equipment', model_code: 'industrial-private-32b',
    skills_json: ['skill_equipment_diag'], description: '面向设备报警与点检异常，执行上下文装配、阈值/趋势分析、条款与案例检索、诊断与工单草案。写操作必须进入审批。',
    status: '已注册', metrics_json: { accuracy: 0.89, citationPrecision: 0.92, runs: 86, closureRate: 0.74, humanInterventionRate: 0.26 },
    workflow_json: ['上下文装配（设备树/测点/报警/历史工单）', '确定性分析（阈值/趋势/统计）', '检索手册条款与维修案例', '根因假设与置信度', '生成诊断报告', '生成 CMMS 工单草案 → 审批']
  },
  {
    id: 'ag_quality', code: 'AG-QUAL-01', name: '质量 8D 智能体', level: 'L2', scenario_key: 'quality', model_code: 'industrial-private-72b',
    skills_json: ['skill_quality_8d'], description: '缺陷/客诉溯源、参数偏差计算、SPC 判异、案例匹配与 8D 草案生成。质量放行由人工签署。',
    status: '已注册', metrics_json: { accuracy: 0.86, citationPrecision: 0.9, runs: 52, closureRate: 0.71, humanInterventionRate: 0.29 },
    workflow_json: ['缺陷/客诉接入', '批次与参数追溯', '参数偏差程序计算 + SPC 判异', '同类案例与规范检索', 'D1-D8 草案生成', '质量工程师审核签字']
  },
  {
    id: 'ag_sop', code: 'AG-SOP-01', name: '工艺 SOP 助手', level: 'L1', scenario_key: 'sop', model_code: 'industrial-private-32b',
    skills_json: ['skill_sop'], description: '面向工艺问答与参数核对，返回现行版本条款与工步建议，生成变更评估草稿（送审批）。',
    status: '已注册', metrics_json: { accuracy: 0.91, citationPrecision: 0.94, runs: 143, closureRate: 0.82, humanInterventionRate: 0.18 },
    workflow_json: ['问题解析（工序/工步）', 'SOP 条款检索（现行版本）', '参数窗口比对', '步骤建议与引用', '变更评估草稿 → 审批']
  },
  {
    id: 'ag_shift', code: 'AG-SHIFT-01', name: '班前会智能体', level: 'L2', scenario_key: 'shift', model_code: 'edge-llm-7b',
    skills_json: ['skill_shift'], description: '汇总 KPI/班次/报警/缺陷，程序计算指标与异常，生成班前会摘要与交接班记录。',
    status: '已注册', metrics_json: { numberConsistency: 1.0, citationPrecision: 0.96, runs: 210, closureRate: 0.88 },
    workflow_json: ['多源数据汇总', 'KPI 程序计算', '异常识别与分级', '摘要与交接班生成', '班组长确认归档']
  },
  {
    id: 'ag_safety', code: 'AG-SAFE-01', name: '安全培训助手', level: 'L1', scenario_key: 'safety', model_code: 'industrial-private-72b',
    skills_json: ['skill_safety'], description: '安全规程问答（带条款引用）、随机组卷与评分、隐患分级与整改建议。不替代正式培训与作业许可。',
    status: '已注册', metrics_json: { accuracy: 0.9, citationPrecision: 0.93, runs: 167, passRate: 0.91 },
    workflow_json: ['规程条款检索', '情景问答', '组卷（不下发答案）', '后端评分', '隐患分析与整改建议']
  },
  {
    id: 'ag_workorder', code: 'AG-WO-01', name: '工单回写代理（受控）', level: 'L3', scenario_key: 'equipment', model_code: 'edge-llm-7b',
    skills_json: ['skill_equipment_diag'], description: '限定边界内执行受控写：仅在人工审批通过后向 CMMS 写入工单草案并读取回执；支持幂等与作废回滚。禁止触碰安全联锁与关键设备参数。',
    status: '灰度中', metrics_json: { approvalCoverage: 1.0, idempotencyVerified: 1.0, rollbackSuccessRate: 1.0, runs: 14 },
    workflow_json: ['接收已审批工单草案', '校验权限边界与幂等键', '调用 CMMS 受控写接口', '读取回执并校验', '失败先核实不重试', '回执归档审计']
  },
  {
    id: 'ag_energy', code: 'AG-ENER-01', name: '能耗分析智能体', level: 'L2', scenario_key: 'energy', model_code: 'industrial-private-32b',
    skills_json: ['skill_energy'], description: '能耗基线对比、异常解释与节能措施建议（P1 重点培育）。',
    status: '已注册', metrics_json: { accuracy: 0.85, runs: 12, closureRate: 0.66 },
    workflow_json: ['读取分线用电', '基线对比', '异常识别与解释', '节能措施建议', '人工评审']
  },
  {
    id: 'ag_kitting', code: 'AG-KIT-01', name: '齐套跟单智能体', level: 'L2', scenario_key: 'kitting', model_code: 'industrial-private-32b',
    skills_json: ['skill_kitting'], description: '订单齐套核对、缺口与延误计算、交付风险清单与跟单建议（P1 重点培育）。',
    status: '已注册', metrics_json: { accuracy: 0.88, runs: 18, closureRate: 0.7 },
    workflow_json: ['读取订单与 BOM', '库存/在途/到货对比', '缺口与延误计算', '风险清单与跟单', '计划确认']
  }
]
