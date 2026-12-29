// 知识与数据种子：知识资产、条款、SOP 工步、安全题库与隐患
const assets = [
  {
    id: 'KA-001', type: '规范与手册', title: '立式磨机 M-101 操作与维护手册', owner: '张明远', version: 'v3.2',
    effective_date: '2026-03-01', expiry_date: '2027-02-28', scope_json: ['M-101', '磨机', '一号喷煤线'], permission: '内部',
    status: '生效', tags_json: ['磨机', '振动', '轴承', '润滑', '检修', '设备'],
    file_ref: 'KB/equipment/M-101-manual-v3.2.pdf',
    summary: 'M-101 立式磨机的运行监盘、振动与温度阈值、润滑管理、故障分析与检修安全要求。'
  },
  {
    id: 'KA-002', type: '规范与手册', title: '烧结工序工艺操作规程', owner: '李文博', version: 'v2.1',
    effective_date: '2026-01-01', expiry_date: '2027-12-31', scope_json: ['烧结', '烧结线', '回转窑'], permission: '内部',
    status: '生效', tags_json: ['烧结', '工艺', '温度', '冷却速率', 'SOP', '变更'],
    file_ref: 'KB/process/sintering-sop-v2.1.docx',
    summary: '烧结工序配料、布料、点火、烧结、冷却、筛分工步及关键工艺参数控制窗口与变更管理要求。'
  },
  {
    id: 'KA-003', type: '经验与案例', title: 'M-101 磨机振动升高故障处置案例', owner: '张明远', version: 'v1.0',
    effective_date: '2025-12-10', expiry_date: '2028-12-10', scope_json: ['M-101', '设备', '振动'], permission: '内部',
    status: '生效', tags_json: ['M-101', '振动', '轴承磨损', '案例', '检修'],
    file_ref: 'KB/cases/M-101-vibration-case.docx',
    summary: '2025 年 11 月 M-101 振动由 3.0 升至 7.4 mm/s 的故障发现、诊断、处置与效果复盘。'
  },
  {
    id: 'KA-004', type: '经验与案例', title: 'B20260912 烧结裂纹 8D 案例', owner: '陈思雨', version: 'v1.0',
    effective_date: '2026-06-20', expiry_date: '2028-06-20', scope_json: ['烧结', '烧结裂纹', '质量'], permission: '内部',
    status: '生效', tags_json: ['烧结裂纹', '8D', '质量', '冷却速率', '烧结温度'],
    file_ref: 'KB/cases/B20260912-8D.docx',
    summary: '烧结齿轮坯表面裂纹的 8D 分析：根因是烧结温度偏高叠加冷却速率过快，含纠正措施与横向展开。'
  },
  {
    id: 'KA-005', type: '规范与手册', title: '高炉区域安全作业规程', owner: 'EHS 安全部', version: 'v4.0',
    effective_date: '2026-01-01', expiry_date: '2027-12-31', scope_json: ['高炉', '炼铁', '全厂'], permission: '内部',
    status: '生效', tags_json: ['安全', '高炉', '煤气', '受限空间', '动火', 'LOTO', '劳保'],
    file_ref: 'KB/safety/blast-furnace-safety-v4.0.pdf',
    summary: '高炉区域煤气防护、受限空间、动火作业、挂牌上锁与劳动防护用品强制要求。'
  },
  {
    id: 'KA-006', type: '规范与手册', title: '设备检修作业安全规程', owner: 'EHS 安全部', version: 'v2.3',
    effective_date: '2025-07-01', expiry_date: '2027-06-30', scope_json: ['检修', '设备', '全厂'], permission: '内部',
    status: '生效', tags_json: ['检修', '能量隔离', '挂牌上锁', '作业许可', '安全'],
    file_ref: 'KB/safety/maintenance-safety-v2.3.pdf',
    summary: '检修前能量隔离、挂牌上锁、作业许可与监护人要求。'
  },
  {
    id: 'KA-007', type: '规范与手册', title: '烧结齿轮坯检验规范', owner: '陈思雨', version: 'v1.8',
    effective_date: '2026-02-01', expiry_date: '2027-01-31', scope_json: ['烧结齿轮坯', '质量', '检验'], permission: '内部',
    status: '生效', tags_json: ['检验', '裂纹', '尺寸', '抽样', '质量'],
    file_ref: 'KB/quality/inspection-spec-v1.8.pdf',
    summary: '烧结齿轮坯外观、尺寸与抽样检验要求。'
  },
  {
    id: 'KA-008', type: '图纸与工艺文件', title: 'M-101 磨机装配图及关键部件说明', owner: '设计部', version: 'v3.2',
    effective_date: '2026-03-01', expiry_date: '2027-02-28', scope_json: ['M-101', '图纸'], permission: '内部',
    status: '生效', tags_json: ['M-101', '装配图', '主轴承', '测点'],
    file_ref: 'KB/drawings/DWG-M101-00.pdf',
    summary: 'M-101 主轴承装配关系、润滑管路与振动/温度测点位置说明。'
  },
  {
    id: 'KA-009', type: '运行与业务数据', title: '制造运营指标字典（ISO 22400 / ISO 22400-2）', owner: '周启航', version: 'v1.0',
    effective_date: '2026-01-01', expiry_date: '2029-12-31', scope_json: ['全厂', '指标'], permission: '内部',
    status: '生效', tags_json: ['OEE', 'KPI', 'ISO 22400', 'FPY', '不良率', 'MTBF', '成本'],
    file_ref: 'KB/data/kpi-dictionary-v1.0.md',
    summary: 'OEE、一次通过率、不良率、MTBF、MTTR 及单任务成本等统一口径。'
  },
  {
    id: 'KA-010', type: '评测与反馈', title: '设备诊断评测集 v1.0', owner: '周启航', version: 'v1.0',
    effective_date: '2026-11-01', expiry_date: '2027-10-31', scope_json: ['设备', '评测'], permission: '内部',
    status: '生效', tags_json: ['评测', '诊断', '基准集'],
    file_ref: 'KB/eval/equipment-diagnosis-golden-v1.0.jsonl',
    summary: '设备诊断任务评测样本与验收口径（准确率、引用正确率、闭环率）。'
  },
  {
    id: 'KA-011', type: '规范与手册', title: 'M-101 磨机检修规程（旧版）', owner: '张明远', version: 'v2.0',
    effective_date: '2024-03-01', expiry_date: '2025-12-31', scope_json: ['M-101'], permission: '内部',
    status: '已过期（降级）', tags_json: ['M-101', '检修', '旧版'],
    file_ref: 'KB/equipment/M-101-overhaul-v2.0.pdf',
    summary: '已被 v3.2 手册替代，系统自动降级，不参与默认检索，仅历史追溯可见。'
  }
]

const terms = [
  // KA-001
  { id: 'kt-101', asset_id: 'KA-001', clause: '4.1', section: '适用范围与设备参数', keywords_json: ['M-101', '磨机', '参数', '额定功率', '转速'], content: '本手册适用于一号喷煤线立式磨机 M-101。主电机额定功率 1250 kW，额定转速 990 r/min，设计台时产量 55 t/h；主轴承型号 23244CC/W33。' },
  { id: 'kt-102', asset_id: 'KA-001', clause: '5.2', section: '振动监测与报警阈值', keywords_json: ['振动', '阈值', '4.5', '7.1', '报警', '预警', '监测', 'mm/s'], content: 'M-101 振动监测点位于主轴承座 X、Y 向及减速机输入端。振动速度有效值正常应 ≤4.5 mm/s；达到 4.5 mm/s 为预警，需加密监测并安排检查；≥7.1 mm/s 为报警，应立即停机检查并上报设备工程师。' },
  { id: 'kt-103', asset_id: 'KA-001', clause: '5.3', section: '轴承温度与温升控制', keywords_json: ['轴承温度', '温度', '75', '85', '温升', '轴承'], content: '主轴承正常运行温度 ≤75℃；达到 75℃ 为预警，≥85℃ 为报警。温升速率超过 2℃/h 时应检查润滑状态、冷却水流量与轴承安装情况。' },
  { id: 'kt-104', asset_id: 'KA-001', clause: '6.1', section: '润滑管理', keywords_json: ['润滑', '润滑脂', '补加', '周期', '720', '锂基'], content: '主轴承每运行 720 小时补充锂基润滑脂 NLGI 2 号；更换润滑脂时应排净旧脂并清洁油路。润滑油水分含量应 ≤0.1%，超过时应取样送检并排查密封。' },
  { id: 'kt-105', asset_id: 'KA-001', clause: '7.2', section: '振动故障分析', keywords_json: ['振动', '故障分析', '轴承磨损', '润滑不良', '包络解调', '温度升高', '密封泄漏', '油液水分'], content: '当振动升高同时伴随轴承温度升高时，应优先排查轴承滚道磨损与润滑不良；可采用包络解调确认轴承早期损伤。油液水分升高提示密封泄漏或冷却水渗入，应结合铁谱分析判定。' },
  { id: 'kt-106', asset_id: 'KA-001', clause: '8.1', section: '检修安全', keywords_json: ['检修', '安全', '停机', '断电', '挂牌上锁', 'LOTO', '能量隔离'], content: '检修前必须停机、断电、办理作业许可并执行挂牌上锁（LOTO），确认能量隔离完成。禁止在设备运行状态下调整联轴器、紧固地脚螺栓或开启防护罩。' },
  // KA-002
  { id: 'kt-201', asset_id: 'KA-002', clause: '3.1', section: '配料与混料', keywords_json: ['配料', '配碳量', '水分', '混料', '烧结'], content: '烧结混合料配碳量控制在 4.2%~4.6%（目标 4.4%），混合料水分控制在 6.0%~7.0%。每班次至少抽检 2 次并记录。' },
  { id: 'kt-202', asset_id: 'KA-002', clause: '4.2', section: '烧结温度控制', keywords_json: ['烧结温度', '温度', '1130', '1165', '1150', '过烧', '裂纹'], content: '烧结温度控制窗口为 1130~1165℃（目标 1150℃）。温度超过 1165℃ 为预警，超过 1170℃ 易产生过烧并显著增加烧结裂纹风险；应立即调整风量与配碳。' },
  { id: 'kt-203', asset_id: 'KA-002', clause: '4.3', section: '冷却速率控制', keywords_json: ['冷却速率', '冷却', '20', '30', '热应力', '裂纹'], content: '烧结后冷却速率应控制在 20~30 ℃/min。冷却速率超过 30 ℃/min 会增大热应力，与裂纹缺陷相关；超过 35 ℃/min 必须降低冷却风量并通知工艺工程师。' },
  { id: 'kt-204', asset_id: 'KA-002', clause: '4.4', section: '保温时间控制', keywords_json: ['保温时间', '保温', '40', '50', '强度'], content: '烧结保温时间应保持在 40~50 min；不足 40 min 会导致烧结矿强度下降，影响后续加工性能。' },
  { id: 'kt-205', asset_id: 'KA-002', clause: '5.1', section: '首件检验与过程巡检', keywords_json: ['首件', '检验', '巡检', '抽样'], content: '每批次开机或参数变更后必须执行首件检验，确认外观与关键尺寸合格后方可批量生产；过程巡检每 2 小时一次并记录工艺参数。' },
  { id: 'kt-206', asset_id: 'KA-002', clause: '6.2', section: '工艺参数变更管理', keywords_json: ['变更', '工艺参数', '审批', '变更评估', '超窗口'], content: '工艺参数超出控制窗口或需要调整控制上下限时，必须提交工艺变更申请并附影响评估，由工艺主管审批后方可执行；变更后连续跟踪 3 个批次。' },
  // KA-003
  { id: 'kt-301', asset_id: 'KA-003', clause: '案例 1.1', section: '故障现象', keywords_json: ['M-101', '振动', '案例', '轴承温度', '升高'], content: '2025-11-08 夜班，M-101 振动 X 向由 3.0 mm/s 逐步上升至 7.4 mm/s，主轴承温度由 60℃ 升至 82℃，同时润滑油水分由 0.04% 升至 0.16%，触发高振动报警。' },
  { id: 'kt-302', asset_id: 'KA-003', clause: '案例 1.2', section: '诊断与处置过程', keywords_json: ['处置', '诊断', '轴承', '更换', '润滑脂', '包络解调', '铁谱'], content: '停机后取油样分析，铁谱显示铁磁性磨粒明显升高；振动包络解调出现轴承外圈故障特征频率。拆检确认主轴承外圈滚道剥落，现场更换同型号轴承并补加锂基润滑脂、更换密封件。' },
  { id: 'kt-303', asset_id: 'KA-003', clause: '案例 1.3', section: '效果与启示', keywords_json: ['效果', '复盘', '检修', '启示'], content: '处置后振动回落至 2.8 mm/s，轴承温度 61℃，检修历时 6 小时未影响次日生产计划。启示：振动与温度同步上升时应优先安排停机检查，避免发展为抱轴事故；油液水分升高需同步核查密封。' },
  // KA-004
  { id: 'kt-401', asset_id: 'KA-004', clause: '案例 2.1', section: '现象与围堵', keywords_json: ['烧结裂纹', '批次', '围堵', '案例'], content: '批次 B20260912 在烧结炉出口发现表面裂纹 23 件。立即隔离同批次在制品与库存共 860 件并 100% 复检，通知仓储暂停发运。' },
  { id: 'kt-402', asset_id: 'KA-004', clause: '案例 2.2', section: '根因分析', keywords_json: ['根因', '烧结温度', '冷却速率', '裂纹', '热应力'], content: '过程参数复核发现烧结温度峰值 1182℃（超出 1130~1165℃ 窗口），冷却速率 37 ℃/min（超出 20~30 ℃/min 窗口），叠加导致热应力裂纹。' },
  { id: 'kt-403', asset_id: 'KA-004', clause: '案例 2.3', section: '措施与横向展开', keywords_json: ['纠正措施', 'SPC', '控制限', '横向展开'], content: '将烧结温度与冷却速率纳入 SPC 在线监控并设置偏离报警；修订工艺卡；横向排查 2# 烧结线同类参数窗口。实施后连续 3 个批次裂纹缺陷为零。' },
  // KA-005
  { id: 'kt-501', asset_id: 'KA-005', clause: '5.1', section: '受限空间作业', keywords_json: ['受限空间', '通风', '检测', '作业', '审批'], content: '进入高炉本体、料仓、除尘器等受限空间作业，必须执行“先通风、再检测、后作业”原则，办理受限空间作业许可证，连续检测氧含量与有毒有害气体，全程设专人监护。' },
  { id: 'kt-502', asset_id: 'KA-005', clause: '5.2', section: '动火作业', keywords_json: ['动火', '许可证', '灭火', '监护', '可燃物'], content: '高炉区域动火作业必须提前办理动火许可证，清理半径 10 米内可燃物，配备足够灭火器材并设专人监护；作业完毕检查确认无火种残留。' },
  { id: 'kt-503', asset_id: 'KA-005', clause: '5.3', section: '高炉煤气防护', keywords_json: ['煤气', 'CO', '检测仪', '两人同行', '空气呼吸器'], content: '进入煤气区域必须两人以上同行，并佩戴便携式 CO 检测仪；当 CO 浓度超过 24 ppm 时必须佩戴空气呼吸器并佩戴 CO 报警器。发现人员煤气中毒时，救援人员必须佩戴空气呼吸器后方可进入现场，严禁盲目施救。' },
  { id: 'kt-504', asset_id: 'KA-005', clause: '5.4', section: '挂牌上锁（LOTO）', keywords_json: ['LOTO', '挂牌上锁', '一人一锁', '能量隔离', '检修'], content: '检修作业必须执行停机、断电、泄压、降温等能量隔离措施并挂牌上锁（LOTO）。实行“一人一锁”，每位作业人员使用个人锁具并自行保管钥匙；作业结束由本人解锁。' },
  { id: 'kt-505', asset_id: 'KA-005', clause: '5.5', section: '劳动防护用品', keywords_json: ['劳保', '安全帽', '防护眼镜', '隔热手套', '防尘口罩'], content: '高炉区域作业必须正确穿戴安全帽、防护眼镜、隔热手套与防尘口罩；炉前作业须穿戴隔热服与防砸鞋。进入现场前由班组长进行劳保用品检查。' },
  // KA-006
  { id: 'kt-601', asset_id: 'KA-006', clause: '3.1', section: '检修前能量隔离', keywords_json: ['检修', '能量隔离', '断电', '泄压', '降温', '挂牌上锁'], content: '检修前必须执行能量隔离：切断电源、关闭并锁定阀门、泄放余压、降温至安全范围，经确认无残能后方可开始作业，并填写能量隔离确认单。' },
  { id: 'kt-602', asset_id: 'KA-006', clause: '3.2', section: '作业许可与监护人', keywords_json: ['作业许可', '监护人', '审批'], content: '高风险检修作业必须办理作业许可证，明确作业内容、风险与措施，并指定监护人；作业许可证不得超期或转让，作业条件变化或有效期届满后应重新办理。' },
  // KA-007
  { id: 'kt-701', asset_id: 'KA-007', clause: '4.1', section: '外观检验', keywords_json: ['外观', '裂纹', '划伤', '气孔', '检验'], content: '烧结齿轮坯表面不允许存在裂纹；允许轻微划伤深度不超过 0.1 mm；气孔直径大于 1.5 mm 判为不合格。' },
  { id: 'kt-702', asset_id: 'KA-007', clause: '4.2', section: '尺寸检验', keywords_json: ['尺寸', '外径', '公差', '180'], content: '烧结齿轮坯外径 φ180±0.2 mm，孔径 φ60±0.05 mm，宽度 40±0.1 mm；关键尺寸每 2 小时抽检一次并记录。' },
  { id: 'kt-703', asset_id: 'KA-007', clause: '5.1', section: '抽样方案', keywords_json: ['抽样', 'AQL', 'GB/T 2828.1', '批次'], content: '进货与过程检验按 GB/T 2828.1 一般检验水平 II，AQL 0.65 执行；发现致命缺陷（裂纹）时整批加严检验。' },
  // KA-008
  { id: 'kt-801', asset_id: 'KA-008', clause: '2.1', section: '主轴承装配与测点', keywords_json: ['装配', '主轴承', '测点', '振动', '温度'], content: '主轴承采用双列调心滚子轴承 23244CC/W33，振动测点布置在轴承座 X/Y 向，温度测点位于轴承外圈上部。检修时须核对测点安装扭矩与电缆屏蔽接地。' },
  { id: 'kt-802', asset_id: 'KA-008', clause: '2.2', section: '润滑管路与密封', keywords_json: ['润滑管路', '密封', '油脂', '泄漏'], content: '润滑脂管路每季度检查接头密封性；骨架油封为双唇结构，发现渗油或油液水分升高时优先检查油封与冷却水腔密封。' },
  // KA-009
  { id: 'kt-901', asset_id: 'KA-009', clause: '1.1', section: 'OEE 计算口径', keywords_json: ['OEE', '可用率', '性能率', '质量率', 'ISO 22400'], content: 'OEE = 可用率 × 性能率 × 质量率。可用率 = 实际运行时间 / 计划时间；性能率 = (理想节拍 × 总产量) / 实际运行时间；质量率 = 合格品数 / 总产量。' },
  { id: 'kt-902', asset_id: 'KA-009', clause: '1.2', section: '质量与可靠性指标', keywords_json: ['一次通过率', 'FPY', '不良率', 'MTBF', 'MTTR'], content: '一次通过率 FPY = 一次合格数 / 投入总数；不良率 = 不良品数 / 总产量；MTBF = 累计运行小时 / 故障次数；MTTR = 累计维修小时 / 维修次数。' },
  { id: 'kt-903', asset_id: 'KA-009', clause: '1.3', section: '单任务成本口径', keywords_json: ['成本', '单任务成本', '模型调用', '人工复核'], content: '单任务成本 = 模型调用 + 工具/检索 + 存储/计算 + 人工复核 + 运维摊销；用于核算场景经济性与 ROI。' },
  // KA-010
  { id: 'kt-1001', asset_id: 'KA-010', clause: '评测说明', section: '设备诊断评测集 v1.0', keywords_json: ['评测', '设备诊断', '准确率', '引用正确率'], content: '评测集包含 48 条设备诊断样本，覆盖振动、温度、润滑与电气故障；验收口径：根因准确率 ≥85%，引用正确率 ≥90%，闭环率 ≥70%，人工介入率不高于 30%。' }
]

export const knowledge = { assets, terms }

export const sopOperations = [
  { id: 'sop-1', process: '烧结', step_no: 1, title: '配料与混料', params_json: [{ name: '配碳量', value: 4.4, min: 4.2, max: 4.6, unit: '%' }, { name: '混合料水分', value: 6.5, min: 6.0, max: 7.0, unit: '%' }], cautions: '每班次抽检 2 次并记录；配碳量偏离时同步复核称量系统。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-2', process: '烧结', step_no: 2, title: '布料', params_json: [{ name: '料层厚度', value: 720, min: 680, max: 760, unit: 'mm' }], cautions: '注意料面平整，防止偏析。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-3', process: '烧结', step_no: 3, title: '点火', params_json: [{ name: '点火温度', value: 1080, min: 1050, max: 1120, unit: '℃' }, { name: '点火时间', value: 60, min: 55, max: 70, unit: 's' }], cautions: '点火不良时立即调整煤气与助燃风比例。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-4', process: '烧结', step_no: 4, title: '烧结', params_json: [{ name: '烧结温度', value: 1150, min: 1130, max: 1165, unit: '℃' }, { name: '主管负压', value: -12.5, min: -14, max: -11, unit: 'kPa' }], cautions: '温度超过 1165℃ 预警，>1170℃ 易过烧产生裂纹，立即调整风量与配碳。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-5', process: '烧结', step_no: 5, title: '冷却', params_json: [{ name: '冷却速率', value: 25, min: 20, max: 30, unit: '℃/min' }, { name: '冷却终点温度', value: 120, min: 80, max: 150, unit: '℃' }], cautions: '冷却速率 >30 ℃/min 会增大热应力，>35 ℃/min 必须降低冷却风量并通知工艺工程师。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-6', process: '烧结', step_no: 6, title: '筛分与检验', params_json: [{ name: '保温时间', value: 45, min: 40, max: 50, unit: 'min' }], cautions: '首件检验合格后方可批量流转；每 2 小时巡检一次。', version: 'v2.1', equipment_code: 'K-201' },
  { id: 'sop-7', process: '喷煤', step_no: 1, title: '磨机运行监控', params_json: [{ name: '磨机出口温度', value: 95, min: 85, max: 105, unit: '℃' }], cautions: '出口温度异常时检查热风阀与煤粉水分。', version: 'v2.0', equipment_code: 'M-101' },
  { id: 'sop-8', process: '喷煤', step_no: 2, title: '喷吹控制', params_json: [{ name: '喷吹压力', value: 0.65, min: 0.55, max: 0.75, unit: 'MPa' }], cautions: '压力波动时检查罐压与流化状态。', version: 'v2.0', equipment_code: 'M-101' },
  { id: 'sop-9', process: '机加', step_no: 1, title: '下料', params_json: [{ name: '长度', value: 210, min: 205, max: 215, unit: 'mm' }], cautions: '核对材料牌号与炉批号。', version: 'v1.5', equipment_code: 'P-301' },
  { id: 'sop-10', process: '机加', step_no: 2, title: '粗车', params_json: [{ name: '转速', value: 850, min: 800, max: 900, unit: 'r/min' }, { name: '进给', value: 0.25, min: 0.2, max: 0.3, unit: 'mm/r' }], cautions: '刀具磨损超限时更换刀片。', version: 'v1.5', equipment_code: 'P-301' },
  { id: 'sop-11', process: '机加', step_no: 3, title: '精车', params_json: [{ name: '转速', value: 1250, min: 1200, max: 1300, unit: 'r/min' }, { name: '外径', value: 180, min: 179.8, max: 180.2, unit: 'mm' }], cautions: '首件测量外径并记录。', version: '1.5', equipment_code: 'P-301' }
].map((s) => ({ ...s, version: s.version === '1.5' ? 'v1.5' : s.version }))

export const safetyQuestions = [
  { id: 'sq1', category: '高炉煤气防护', question: '进入高炉煤气区域作业，以下哪种做法是正确的？', options_json: ['A. 单独快速通过即可', 'B. 两人以上同行并携带便携式 CO 检测仪', 'C. 屏住呼吸快速通过', 'D. 只要戴普通口罩就可以'], answer: 'B', explanation: '高炉煤气区域必须两人以上同行并佩戴便携式 CO 检测仪；CO 超过 24 ppm 时须佩戴空气呼吸器与 CO 报警器。', difficulty: '易', ref_clause: '《高炉区域安全作业规程》5.3' },
  { id: 'sq2', category: '受限空间', question: '受限空间作业的正确顺序是什么？', options_json: ['A. 先检测、再通风、后作业', 'B. 先通风、再检测、后作业', 'C. 直接进入作业、同时通风', 'D. 先作业、再办理许可'], answer: 'B', explanation: '必须执行“先通风、再检测、后作业”原则，办理受限空间作业许可证并全程设专人监护。', difficulty: '易', ref_clause: '《高炉区域安全作业规程》5.1' },
  { id: 'sq3', category: '动火作业', question: '高炉区域动火作业前，下列哪项不是必须的？', options_json: ['A. 办理动火许可证', 'B. 清理半径 10 米内可燃物', 'C. 配备灭火器材并设专人监护', 'D. 只要口头告知班组长即可开始作业'], answer: 'D', explanation: '动火作业必须办理许可证、清理可燃物、配备灭火器材并设专人监护，不能仅口头告知。', difficulty: '中', ref_clause: '《高炉区域安全作业规程》5.2' },
  { id: 'sq4', category: '检修安全', question: '设备检修前能量隔离的正确做法是？', options_json: ['A. 停机即可开始检修', 'B. 停机、断电、泄压降温并挂牌上锁（LOTO）', 'C. 只需按下急停按钮', 'D. 由检修人员口头确认即可'], answer: 'B', explanation: '必须执行停机、断电、泄压、降温等能量隔离并挂牌上锁，确认无残能后方可作业。', difficulty: '易', ref_clause: '《设备检修作业安全规程》3.1' },
  { id: 'sq5', category: '作业许可', question: '作业许可证有效期届满后，正确做法是？', options_json: ['A. 由监护人同意后继续使用', 'B. 重新办理作业许可', 'C. 自行延长有效期', 'D. 只要作业内容没变就可以继续'], answer: 'B', explanation: '作业许可证不得超期或转让；有效期届满或作业条件变化后应重新办理。', difficulty: '中', ref_clause: '《设备检修作业安全规程》3.2' },
  { id: 'sq6', category: '应急救援', question: '发现同事在高炉煤气区域晕倒，首先应该怎么做？', options_json: ['A. 立即冲进去把人拖出来', 'B. 佩戴空气呼吸器并立即报告救援，严禁盲目施救', 'C. 先拍照记录再呼救', 'D. 屏气进入将其扶出'], answer: 'B', explanation: '救援人员必须佩戴空气呼吸器后方可进入现场，并立即报告救援，严禁盲目施救造成二次伤害。', difficulty: '中', ref_clause: '《高炉区域安全作业规程》5.3' },
  { id: 'sq7', category: '挂牌上锁', question: '检修作业中“一人一锁”是指？', options_json: ['A. 全班组共用一把锁', 'B. 每位作业人员使用个人锁具并自行保管钥匙', 'C. 只有班长可以上锁', 'D. 检修结束后统一由值班室解锁'], answer: 'B', explanation: '实行一人一锁，每位作业人员使用个人锁具并自行保管钥匙，作业结束由本人解锁。', difficulty: '易', ref_clause: '《高炉区域安全作业规程》5.4' },
  { id: 'sq8', category: '劳动防护', question: '进入高炉区域作业必须正确穿戴的劳动防护用品不包括？', options_json: ['A. 安全帽', 'B. 防护眼镜与隔热手套', 'C. 防尘口罩', 'D. 拖鞋'], answer: 'D', explanation: '高炉区域必须穿戴安全帽、防护眼镜、隔热手套与防尘口罩；炉前作业还须穿戴隔热服与防砸鞋。', difficulty: '易', ref_clause: '《高炉区域安全作业规程》5.5' }
]

export const safetyHazards = [
  { id: 'HZ-001', area: '高炉炉前平台', title: '炉前平台东侧照明不足，夜间巡检视线不良', level: '中', status: '整改中', found_at: '2026-12-18', owner: '设备动力部', rectify_deadline: '2026-12-31', suggestion: '增补防爆 LED 照明灯具 6 盏并调整照射角度', source: 'EHS 周检' },
  { id: 'HZ-002', area: '一号喷煤线', title: '2# 皮带机尾轮防护罩缺失', level: '高', status: '整改中', found_at: '2026-12-22', owner: '炼铁车间', rectify_deadline: '2026-12-30', suggestion: '立即停机安装符合标准的防护罩并加装警示标识', source: '班组隐患上报' },
  { id: 'HZ-003', area: '空压站', title: '1# 空压机压力表超过检定周期', level: '中', status: '待整改', found_at: '2026-12-20', owner: '设备动力部', rectify_deadline: '2027-01-05', suggestion: '更换并送检压力表，建立计量器具台账提醒', source: 'EHS 月检' },
  { id: 'HZ-004', area: '烧结平台', title: '烧结平台楼梯扶手连接松动', level: '低', status: '待整改', found_at: '2026-12-24', owner: '炼铁车间', rectify_deadline: '2027-01-10', suggestion: '紧固螺栓并检查相邻扶手固定情况', source: '日常巡检' },
  { id: 'HZ-005', area: '煤气区域', title: '固定式 CO 报警仪 #3 故障显示异常', level: '高', status: '待整改', found_at: '2026-12-26', owner: '安全环保部', rectify_deadline: '2026-12-29', suggestion: '挂牌停用并立即更换；更换前该区域作业使用便携式检测仪并加密巡检', source: 'EHS 专项检查' },
  { id: 'HZ-006', area: '成品库', title: '消防通道临时堆放包装物', level: '中', status: '已关闭', found_at: '2026-12-05', owner: '计划物流部', rectify_deadline: '2026-12-08', suggestion: '清理通道并划定定置线', source: 'EHS 周检' }
]
