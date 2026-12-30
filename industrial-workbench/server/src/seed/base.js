// 基础种子数据：租户、工厂、用户、权限、设备、传感器、报警、连接器、模型、配额
export const tenants = [
  {
    id: 't1',
    name: '华东智造集团',
    plan: '企业版',
    deploy_mode: 'hybrid',
    description: '混合部署：控制面与知识库在企业内网，执行面部署在工厂边缘；模型按敏感度路由至私有化与受控云服务。'
  }
]

export const sites = [
  { id: 'site-1', tenant_id: 't1', name: '苏州一号工厂', type: '炼铁·烧结', parent_id: null, description: '高炉炼铁与烧结产线，含三号高炉、一号喷煤线', address: '江苏省苏州市工业园区' },
  { id: 'site-2', tenant_id: 't1', name: '苏州二号工厂', type: '机加·装配', parent_id: null, description: '机加与装配产线，含液压机与装配线', address: '江苏省苏州市高新区' },
  { id: 'site-1-line-1', tenant_id: 't1', name: '一号喷煤线', type: '产线', parent_id: 'site-1', description: '喷煤制粉与喷吹系统', address: '' },
  { id: 'site-1-line-2', tenant_id: 't1', name: '烧结线', type: '产线', parent_id: 'site-1', description: '烧结配料、烧结与冷却', address: '' },
  { id: 'site-2-line-1', tenant_id: 't1', name: '机加一线', type: '产线', parent_id: 'site-2', description: '液压成型与精密机加', address: '' }
]

// 超级管理员账号：用于账号管理，拥有平台全部权限（仍须遵循审批、审计与三条红线）
export const SUPER_ADMIN_USER = {
  id: 'u_admin', name: '超级管理员', role: 'admin', role_name: '超级管理员', title: '平台超级管理员', dept: '数字化部',
  site_id: 'site-1', color: '#111827', permissions: ['*'],
  description: '管理平台账号与角色，拥有全部模块权限；审批与写操作仍须留痕审计，不绕过三条红线'
}

export const SUPER_ADMIN_PERMISSION = {
  id: 'p_admin', role: 'admin', module: '平台全部模块', actions_json: ['所有模块访问', '账号与角色管理', '审批全部动作', '系统参数配置', '连接器与模型管理', '技能与智能体管理', '审计查看'], scope: '全平台', note: '超级管理员：账号管理 + 全部权限；不绕过三条红线、审批回执与审计留痕'
}

export const users = [
  SUPER_ADMIN_USER,
  {
    id: 'u_op', name: '王建国', role: 'operator', role_name: '一线操作工 / 班组长', title: '喷煤线班长', dept: '炼铁车间',
    site_id: 'site-1', color: '#2A80E9', permissions: ['workbench', 'apps', 'tasks', 'approvals:view', 'knowledge', 'artifacts', 'safety'],
    description: '负责一号喷煤线交接班、点检与异常上报'
  },
  {
    id: 'u_process', name: '李文博', role: 'process', role_name: '工艺工程师', title: '工艺工程师', dept: '技术质量部',
    site_id: 'site-1', color: '#7C5CFC', permissions: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'sop', 'approvals:view'],
    description: '负责烧结与喷煤工艺参数、SOP 与变更评估'
  },
  {
    id: 'u_equip', name: '张明远', role: 'equipment', role_name: '设备工程师', title: '设备工程师', dept: '设备动力部',
    site_id: 'site-1', color: '#13A8A8', permissions: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view', 'approvals:approve_work_order', 'connections'],
    description: '负责设备点检、诊断、检修方案与备件'
  },
  {
    id: 'u_quality', name: '陈思雨', role: 'quality', role_name: '质量工程师', title: '质量工程师', dept: '质量部',
    site_id: 'site-1', color: '#3CAD87', permissions: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view', 'approvals:approve_quality'],
    description: '负责过程质量、客诉、8D 与 SPC'
  },
  {
    id: 'u_plan', name: '刘志强', role: 'planning', role_name: '计划 / 供应链', title: '计划主管', dept: '计划物流部',
    site_id: 'site-1', color: '#8C6E4B', permissions: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view'],
    description: '负责排产、齐套与交付跟单'
  },
  {
    id: 'u_manager', name: '赵国栋', role: 'manager', role_name: '厂长 / 经营层', title: '副厂长', dept: '厂部',
    site_id: 'site-1', color: '#E45757', permissions: ['workbench', 'apps', 'tasks', 'approvals:view', 'approvals:approve_all', 'artifacts', 'operations', 'governance:view'],
    description: '负责经营分析、异常预警与改进决策'
  },
  {
    id: 'u_itot', name: '周启航', role: 'itot', role_name: 'IT / OT / 数据团队', title: '平台架构师', dept: '数字化部',
    site_id: 'site-1', color: '#5C6370', permissions: ['workbench', 'apps', 'tasks', 'knowledge', 'skills', 'agents', 'connections', 'models', 'operations', 'governance', 'settings', 'artifacts'],
    description: '负责平台建设、系统集成、数据治理与安全审计'
  }
]

export const permissions = [
  { id: 'p1', role: 'operator', module: '设备点检与检修', actions_json: ['查看', '使用', '发起任务'], scope: '本产线', note: '只读设备数据，禁止下发参数' },
  { id: 'p2', role: 'operator', module: '安全培训与合规', actions_json: ['查看', '使用', '参加考核'], scope: '本厂', note: '不替代正式培训与作业许可' },
  { id: 'p3', role: 'operator', module: '生产报表与班前会', actions_json: ['查看', '使用', '确认交接班'], scope: '本产线', note: '数字程序计算，班组确认归档' },
  { id: 'p4', role: 'equipment', module: '设备点检与检修', actions_json: ['查看', '使用', '发起任务', '审批工单草案'], scope: '本厂', note: '工单写入 CMMS 需审批与回执' },
  { id: 'p5', role: 'equipment', module: '连接器（只读）', actions_json: ['查看', '调试查询'], scope: '设备域', note: '只读连接，受控写入走审批' },
  { id: 'p6', role: 'quality', module: '质量分析与 8D', actions_json: ['查看', '使用', '发起任务', '签署 8D 报告'], scope: '本厂', note: '质量放行与召回由质量经理签字' },
  { id: 'p7', role: 'process', module: '工艺 SOP 助手', actions_json: ['查看', '使用', '生成变更评估草稿'], scope: '本厂', note: '高风险工艺参数调整需审批' },
  { id: 'p8', role: 'planning', module: '供应链齐套跟单', actions_json: ['查看', '使用', '确认跟单'], scope: '本厂', note: '替代料与交期调整须人工确认' },
  { id: 'p9', role: 'manager', module: '运营与治理', actions_json: ['查看', '审批高危动作', '查看审计'], scope: '本厂', note: '经营指标与阶段门评审' },
  { id: 'p10', role: 'itot', module: '平台治理', actions_json: ['管理连接器', '管理模型', '管理技能', '查看审计', '配置配额', '数据分级'], scope: '全租户', note: '最小权限与双人复核' },
  { id: 'p11', role: 'operator', module: '设备控制（写）', actions_json: [], scope: '-', note: '红线：禁止任何直接写安全联锁/关键设备参数的权限' },
  { id: 'p12', role: 'itot', module: '安全联锁（写）', actions_json: [], scope: '-', note: '红线：平台无直连控制层写接口' },
  SUPER_ADMIN_PERMISSION
]

const tsBase = (hourAgo) => new Date(Date.now() - hourAgo * 3600 * 1000).toISOString()

export const equipment = [
  { id: 'eq_h1', code: 'H-301', name: '三号高炉', type: '高炉', site_id: 'site-1', line: '炼铁线', parent_id: null, status: '运行', criticality: 'A', tags_json: ['高炉', '炼铁', '关键设备'], meta_json: { design_capacity: '2200 m³', commissioned: '2018-06' } },
  { id: 'eq_m101', code: 'M-101', name: '立式磨机', type: '磨机', site_id: 'site-1', line: '一号喷煤线', parent_id: 'eq_h1', status: '预警', criticality: 'A', tags_json: ['磨机', '喷煤', '振动监测'], meta_json: { design_capacity: '55 t/h', commissioned: '2018-06', main_bearing: '23244CC/W33' } },
  { id: 'eq_f101', code: 'F-101', name: '喷煤风机', type: '离心风机', site_id: 'site-1', line: '一号喷煤线', parent_id: 'eq_h1', status: '运行', criticality: 'B', tags_json: ['风机', '喷煤'], meta_json: { design_capacity: '120000 m³/h' } },
  { id: 'eq_v201', code: 'V-201', name: '热风阀', type: '阀门', site_id: 'site-1', line: '炼铁线', parent_id: 'eq_h1', status: '运行', criticality: 'B', tags_json: ['阀门', '热风'], meta_json: {} },
  { id: 'eq_k201', code: 'K-201', name: '2# 回转窑', type: '回转窑', site_id: 'site-1', line: '烧结线', parent_id: null, status: '运行', criticality: 'A', tags_json: ['烧结', '回转窑'], meta_json: { zones: 3 } },
  { id: 'eq_c201', code: 'C-201', name: '空压机', type: '空压机', site_id: 'site-1', line: '公辅', parent_id: null, status: '运行', criticality: 'B', tags_json: ['公辅', '空压'], meta_json: {} },
  { id: 'eq_p301', code: 'P-301', name: '液压机', type: '液压机', site_id: 'site-2', line: '机加一线', parent_id: null, status: '运行', criticality: 'B', tags_json: ['机加', '液压'], meta_json: {} }
]

export const sensors = [
  { id: 'sd1', equipment_id: 'eq_m101', tag: 'M101-VIB-X', name: '振动 X 向', unit: 'mm/s', sampling_ms: 60000, warn_low: null, warn_high: 4.5, alarm_low: null, alarm_high: 7.1, meta_json: { incident: true, base: 3.05, amplitude: 0.35, trendPerStep: 0.045, anomalyFrom: 34, anomalyDelta: 2.6, noise: 0.16 } },
  { id: 'sd2', equipment_id: 'eq_m101', tag: 'M101-VIB-Y', name: '振动 Y 向', unit: 'mm/s', sampling_ms: 60000, warn_low: null, warn_high: 4.5, alarm_low: null, alarm_high: 7.1, meta_json: { incident: true, base: 2.75, amplitude: 0.3, trendPerStep: 0.03, anomalyFrom: 36, anomalyDelta: 2.0, noise: 0.15 } },
  { id: 'sd3', equipment_id: 'eq_m101', tag: 'M101-TEMP-BRG', name: '轴承温度', unit: '℃', sampling_ms: 60000, warn_low: null, warn_high: 75, alarm_low: null, alarm_high: 85, meta_json: { incident: true, base: 58, amplitude: 1.2, trendPerStep: 0.26, anomalyFrom: 32, anomalyDelta: 11, noise: 0.9 } },
  { id: 'sd4', equipment_id: 'eq_m101', tag: 'M101-OIL-MOIST', name: '润滑油水分', unit: '%', sampling_ms: 3600000, warn_low: null, warn_high: 0.1, alarm_low: null, alarm_high: 0.2, meta_json: { incident: true, base: 0.035, amplitude: 0.004, trendPerStep: 0.0012, anomalyFrom: 30, anomalyDelta: 0.13, noise: 0.005 } },
  { id: 'sd5', equipment_id: 'eq_m101', tag: 'M101-CURR', name: '主电机电流', unit: 'A', sampling_ms: 60000, warn_low: null, warn_high: 62, alarm_low: null, alarm_high: 72, meta_json: { incident: true, base: 51, amplitude: 1.5, trendPerStep: 0.1, anomalyFrom: 35, anomalyDelta: 9, noise: 0.8 } },
  { id: 'sd6', equipment_id: 'eq_f101', tag: 'F101-VIB', name: '风机振动', unit: 'mm/s', sampling_ms: 60000, warn_low: null, warn_high: 4.5, alarm_low: null, alarm_high: 7.1, meta_json: { base: 2.2, amplitude: 0.2, trendPerStep: 0.001, noise: 0.12 } },
  { id: 'sd7', equipment_id: 'eq_f101', tag: 'F101-TEMP', name: '风机轴承温度', unit: '℃', sampling_ms: 60000, warn_low: null, warn_high: 75, alarm_low: null, alarm_high: 85, meta_json: { base: 52, amplitude: 1.0, trendPerStep: 0.002, noise: 0.6 } },
  { id: 'sd8', equipment_id: 'eq_f101', tag: 'F101-CURR', name: '风机电流', unit: 'A', sampling_ms: 60000, warn_low: null, warn_high: 120, alarm_low: null, alarm_high: 140, meta_json: { base: 96, amplitude: 2.5, trendPerStep: 0.002, noise: 1.1 } },
  { id: 'sd9', equipment_id: 'eq_k201', tag: 'K201-TEMP-Z1', name: '烧结温度 一区', unit: '℃', sampling_ms: 60000, warn_low: 1130, warn_high: 1165, alarm_low: 1100, alarm_high: 1190, meta_json: { base: 1147, amplitude: 4, trendPerStep: 0.02, noise: 2.2 } },
  { id: 'sd10', equipment_id: 'eq_k201', tag: 'K201-TEMP-Z2', name: '烧结温度 二区', unit: '℃', sampling_ms: 60000, warn_low: 1130, warn_high: 1165, alarm_low: 1100, alarm_high: 1190, meta_json: { base: 1152, amplitude: 4, trendPerStep: 0.01, noise: 2.0 } },
  { id: 'sd11', equipment_id: 'eq_c201', tag: 'C201-TEMP', name: '排气温度', unit: '℃', sampling_ms: 60000, warn_low: null, warn_high: 95, alarm_low: null, alarm_high: 105, meta_json: { base: 78, amplitude: 2, trendPerStep: 0.005, noise: 1.4 } },
  { id: 'sd12', equipment_id: 'eq_c201', tag: 'C201-PRESS', name: '出口压力', unit: 'MPa', sampling_ms: 60000, warn_low: 0.55, warn_high: 0.8, alarm_low: 0.45, alarm_high: 0.9, meta_json: { base: 0.69, amplitude: 0.02, trendPerStep: 0.0001, noise: 0.01 } },
  { id: 'sd13', equipment_id: 'eq_p301', tag: 'P301-PRESS', name: '液压压力', unit: 'MPa', sampling_ms: 60000, warn_low: 16, warn_high: 22, alarm_low: 14, alarm_high: 24, meta_json: { base: 19.2, amplitude: 0.4, trendPerStep: 0.001, noise: 0.2 } }
]

export const alarms = [
  { id: 'al1', equipment_id: 'eq_m101', sensor_id: 'sd1', code: 'M101-HI-VIB-071', level: '高', message: '磨机振动 X 向超过报警阈值（7.1 mm/s），已连续 3 个采样点超限', occurred_at: tsBase(3.2), status: '未确认', ack_by: null, root_cause: null },
  { id: 'al2', equipment_id: 'eq_m101', sensor_id: 'sd3', code: 'M101-HI-TEMP-021', level: '中', message: '磨机主轴承温度高于预警值（75℃）', occurred_at: tsBase(4.5), status: '未确认', ack_by: null, root_cause: null },
  { id: 'al3', equipment_id: 'eq_m101', sensor_id: 'sd4', code: 'M101-OIL-MOIST-005', level: '中', message: '润滑油水分含量升高（>0.1%），疑似密封泄漏', occurred_at: tsBase(9), status: '已确认', ack_by: '张明远', root_cause: null },
  { id: 'al4', equipment_id: 'eq_k201', sensor_id: 'sd9', code: 'K201-HI-TEMP-012', level: '中', message: '烧结一区温度偏高（1168℃），短时超出工艺窗口', occurred_at: tsBase(28), status: '已关闭', ack_by: '李文博', root_cause: '配碳波动与风量调节滞后' },
  { id: 'al5', equipment_id: 'eq_c201', sensor_id: 'sd11', code: 'C201-HI-TEMP-003', level: '低', message: '空压机排气温度接近预警值', occurred_at: tsBase(52), status: '已关闭', ack_by: '王建国', root_cause: '冷却水流量偏低' }
]

export const connectors = [
  { id: 'conn_mes', code: 'MES', name: 'MES 制造执行系统', category: '业务系统层', system: 'MES', protocol: 'REST API', access_level: 'read', status: '正常', endpoint: 'https://mes.inside.example/api/v2', latency_ms: 42, last_health: tsBase(0.1), description: '生产工单、工序报工、批次与在制品数据；只读接入，写入需走审批后由适配器回写。', owner: '周启航', schema_json: [{ table: 'work_orders', fields: ['order_no', 'product', 'line', 'plan_qty', 'done_qty', 'status'] }, { table: 'batch_records', fields: ['batch_no', 'product', 'start_at', 'end_at', 'fpy'] }], samples_json: [{ order_no: 'MO-20261228-01', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1200, done_qty: 1180, status: '进行中' }] },
  { id: 'conn_erp', code: 'ERP', name: 'ERP 企业资源计划', category: '业务系统层', system: 'ERP', protocol: 'OpenAPI', access_level: 'read', status: '正常', endpoint: 'https://erp.inside.example/openapi', latency_ms: 68, last_health: tsBase(0.12), description: '物料主数据、库存、采购订单与成本数据；只读。', owner: '周启航', schema_json: [{ table: 'material_stock', fields: ['material_code', 'material_name', 'qty', 'unit', 'warehouse'] }], samples_json: [{ material_code: 'RM-0042', material_name: '轴承 23244CC/W33', qty: 3, unit: '套', warehouse: '备件库A' }] },
  { id: 'conn_plm', code: 'PLM', name: 'PLM 产品生命周期管理', category: '业务系统层', system: 'PLM', protocol: 'OpenAPI', access_level: 'read', status: '正常', endpoint: 'https://plm.inside.example/api', latency_ms: 95, last_health: tsBase(0.2), description: '图纸、BOM、工艺文件与设计变更；只读。', owner: '周启航', schema_json: [{ table: 'documents', fields: ['doc_no', 'title', 'version', 'effective_date'] }], samples_json: [{ doc_no: 'DWG-M101-00', title: 'M-101 磨机装配图', version: 'v3.2', effective_date: '2026-03-01' }] },
  { id: 'conn_qms', code: 'QMS', name: 'QMS 质量管理系统', category: '业务系统层', system: 'QMS', protocol: 'REST API', access_level: 'write_controlled', status: '正常', endpoint: 'https://qms.inside.example/api', latency_ms: 55, last_health: tsBase(0.15), description: '检验记录、缺陷、客诉、8D 报告与纠正措施；报告回写需人工审批与回执。', owner: '周启航', schema_json: [{ table: 'defects', fields: ['code', 'batch_no', 'defect_type', 'qty', 'status'] }, { table: '8d_reports', fields: ['report_no', 'batch_no', 'status', 'owner'] }], samples_json: [{ code: 'QF-20261218-03', batch_no: 'B20261218', defect_type: '烧结裂纹', qty: 18, status: '处理中' }] },
  { id: 'conn_cmms', code: 'CMMS', name: 'CMMS / EAM 设备管理', category: '业务系统层', system: 'CMMS', protocol: 'REST API', access_level: 'write_controlled', status: '正常', endpoint: 'https://cmms.inside.example/api', latency_ms: 60, last_health: tsBase(0.18), description: '设备台账、点检记录、工单与备件；仅允许在人工审批后写入工单草案并返回回执。', owner: '周启航', schema_json: [{ table: 'work_orders', fields: ['wo_no', 'equipment_code', 'title', 'priority', 'status'] }, { table: 'inspection_records', fields: ['equipment_code', 'item', 'result', 'inspector', 'ts'] }], samples_json: [{ wo_no: 'WO-2026-0148', equipment_code: 'M-101', title: '主轴承检查', priority: '中', status: '已完成' }] },
  { id: 'conn_lims', code: 'LIMS', name: 'LIMS 实验室管理', category: '业务系统层', system: 'LIMS', protocol: 'REST API', access_level: 'read', status: '正常', endpoint: 'https://lims.inside.example/api', latency_ms: 110, last_health: tsBase(0.25), description: '油液化验、金相与成分分析结果；只读。', owner: '周启航', schema_json: [{ table: 'oil_tests', fields: ['sample_no', 'equipment_code', 'moisture_pct', 'fe_ppm', 'tested_at'] }], samples_json: [{ sample_no: 'OIL-20261227-02', equipment_code: 'M-101', moisture_pct: 0.16, fe_ppm: 92, tested_at: '2026-12-27' }] },
  { id: 'conn_scada', code: 'SCADA', name: 'SCADA 监控组态', category: '现场与设备层', system: 'SCADA', protocol: 'OPC UA', access_level: 'read', status: '正常', endpoint: 'opc.tcp://scada.inside.example:4840', latency_ms: 28, last_health: tsBase(0.05), description: '实时测点与报警；按 IEC 62443 区域/管道隔离，只读接入。', owner: '周启航', schema_json: [{ table: 'tags', fields: ['tag', 'equipment_code', 'value', 'unit', 'quality', 'ts'] }], samples_json: [{ tag: 'M101-VIB-X', equipment_code: 'M-101', value: 7.18, unit: 'mm/s', quality: 'good', ts: tsBase(0.02) }] },
  { id: 'conn_opcua', code: 'OPC-UA', name: 'OPC UA 网关（边缘）', category: '现场与设备层', system: 'PLC/DCS', protocol: 'OPC UA (IEC 62541)', access_level: 'read', status: '正常', endpoint: 'opc.tcp://edge-gw.site1:4840', latency_ms: 35, last_health: tsBase(0.04), description: '设备与边缘网关只读访问；禁止直接写 PLC/安全联锁。', owner: '周启航', schema_json: [{ node: 'ns=2;s=M101.Vibration.X', type: 'Double', access: 'read' }], samples_json: [{ node: 'ns=2;s=M101.Vibration.X', value: 7.18, quality: 'Good' }] },
  { id: 'conn_mqtt', code: 'MQTT', name: 'MQTT / Sparkplug B 消息总线', category: '现场与设备层', system: '边缘消息总线', protocol: 'MQTT + Sparkplug B', access_level: 'read', status: '正常', endpoint: 'mqtts://edge-broker.site1:8883', latency_ms: 18, last_health: tsBase(0.03), description: '设备状态与测点消息订阅；按 Sparkplug B 主题与状态管理。', owner: '周启航', schema_json: [{ topic: 'spBv1.0/SITE1/DDATA/M101', fields: ['metric', 'value', 'timestamp', 'quality'] }], samples_json: [{ topic: 'spBv1.0/SITE1/DDATA/M101', metric: 'M101-VIB-X', value: 7.18, quality: 'good' }] },
  { id: 'conn_tsdb', code: 'TSDB', name: '时序数据库（TDengine）', category: '数据平台层', system: '时序库', protocol: 'SQL/HTTP', access_level: 'read', status: '正常', endpoint: 'http://tsdb.inside.example:6041', latency_ms: 22, last_health: tsBase(0.06), description: '设备时序数据查询与历史回放；按行列权限受控查询并记录审计。', owner: '周启航', schema_json: [{ table: 'm101_vib_x', fields: ['ts', 'value', 'quality'] }], samples_json: [{ ts: tsBase(0.03), value: 7.18, quality: 1 }] },
  { id: 'conn_wms', code: 'WMS', name: 'WMS 仓储管理', category: '业务系统层', system: 'WMS', protocol: 'REST API', access_level: 'read', status: '降级', endpoint: 'https://wms.inside.example/api', latency_ms: 380, last_health: tsBase(0.3), description: '库存与出入库单据；当前主节点延迟偏高，已切换只读缓存并记录告警。', owner: '周启航', schema_json: [{ table: 'stock', fields: ['sku', 'qty', 'location'] }], samples_json: [{ sku: 'RM-0042', qty: 3, location: '备件库A' }] }
]

export const models = [
  { id: 'm_private_llm', code: 'industrial-private-72b', name: '厂内私有通用大模型 (Qwen2.5-72B-Instruct)', provider: '私有化（内网 GPU）', model_type: '通用大模型', context_window: 131072, input_price: 0, output_price: 0, data_level: '机密', enabled: 1, latency_ms: 840, quality_score: 0.88, description: '处理敏感/机密级任务与设备、质量知识问答；数据不出厂。', quota_tokens: 20000000, used_tokens: 6120000 },
  { id: 'm_private_32b', code: 'industrial-private-32b', name: '行业微调模型 (Industrial-32B)', provider: '私有化（内网 GPU）', model_type: '行业大模型', context_window: 65536, input_price: 0, output_price: 0, data_level: '敏感', enabled: 1, latency_ms: 610, quality_score: 0.84, description: '冶金/机加工艺与设备领域微调模型，适合结构化分析。', quota_tokens: 15000000, used_tokens: 2800000 },
  { id: 'm_cloud_llm', code: 'cloud-general-v1', name: '通用大模型（云端 API）', provider: '受控云服务', model_type: '通用大模型', context_window: 128000, input_price: 0.002, output_price: 0.006, data_level: '公开', enabled: 1, latency_ms: 1450, quality_score: 0.91, description: '用于脱敏后的报告撰写与通用推理；敏感数据自动脱敏后调用。', quota_tokens: 5000000, used_tokens: 760000 },
  { id: 'm_vision', code: 'vision-defect-v2', name: '视觉质检小模型 (Defect-Vision v2)', provider: '私有化（产线 GPU）', model_type: '视觉小模型', context_window: 0, input_price: 0, output_price: 0, data_level: '内部', enabled: 1, latency_ms: 120, quality_score: 0.92, description: '表面缺陷检测与分类（裂纹、划伤、气孔）。', quota_tokens: 0, used_tokens: 0 },
  { id: 'm_timeseries', code: 'ts-forecast-v1', name: '时序预测小模型 (TS-Forecast v1)', provider: '边缘节点', model_type: '时序小模型', context_window: 0, input_price: 0, output_price: 0, data_level: '内部', enabled: 1, latency_ms: 85, quality_score: 0.86, description: '设备振动/温度趋势预测与剩余寿命估计。', quota_tokens: 0, used_tokens: 0 },
  { id: 'm_edge', code: 'edge-llm-7b', name: '边缘轻量模型 (Edge-LLM-7B)', provider: '工厂边缘节点', model_type: '边缘模型', context_window: 32768, input_price: 0, output_price: 0, data_level: '机密', enabled: 1, latency_ms: 45, quality_score: 0.76, description: '断网降级与低时延任务，满足数据不出厂。', quota_tokens: 3000000, used_tokens: 410000 },
  { id: 'm_embed', code: 'bge-m3', name: '向量检索模型 (bge-m3)', provider: '私有化', model_type: '向量模型', context_window: 8192, input_price: 0, output_price: 0, data_level: '内部', enabled: 1, latency_ms: 30, quality_score: 0.9, description: '知识条款与案例的语义检索（本地向量库）。', quota_tokens: 0, used_tokens: 0 }
]

export const quotas = [
  { id: 'q_tenant', scope: '租户：华东智造集团（本月）', period: '2026-12', token_limit: 40000000, token_used: 10090000, cost_limit: 5000, cost_used: 420.5, task_limit: 5000, task_used: 1284 },
  { id: 'q_site1', scope: '工厂：苏州一号工厂（本月）', period: '2026-12', token_limit: 30000000, token_used: 8200000, cost_limit: 3500, cost_used: 360.2, task_limit: 3500, task_used: 972 },
  { id: 'q_site2', scope: '工厂：苏州二号工厂（本月）', period: '2026-12', token_limit: 10000000, token_used: 1890000, cost_limit: 1500, cost_used: 60.3, task_limit: 1500, task_used: 312 }
]

export const settings = [
  { key: 'deploy_mode', value: 'hybrid', description: '部署模式：hybrid（控制面/知识库企业内网 + 执行面工厂边缘）' },
  { key: 'model_provider', value: 'local', description: '模型调用方式：local（本地确定性模板）或 openai-compatible（配置 LLM_BASE_URL 后启用）' },
  { key: 'llm_enabled', value: 'false', description: '是否启用外部 OpenAI 兼容模型（未配置时自动降级为本地模板）' },
  { key: 'dag_level', value: 'L2', description: '默认智能体授权等级上限（高风险动作禁止自动执行）' },
  { key: 'audit_retention_days', value: '180', description: '审计日志保留周期（天）' }
]
