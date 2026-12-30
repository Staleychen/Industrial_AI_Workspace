export const SYSTEM_UI = {
  conn_mes: { code: 'MES', color: '#2A80E9', subtitle: '制造执行 · 工单排产 / 报工 / 批次 / 停机' },
  conn_erp: { code: 'ERP', color: '#7C5CFC', subtitle: '企业资源 · 物料 / 库存 / 采购 / 销售 / 财务' },
  conn_plm: { code: 'PLM', color: '#13A8A8', subtitle: '产品生命周期 · 图纸 / BOM / 工程变更 / 标准' },
  conn_qms: { code: 'QMS', color: '#3CAD87', subtitle: '质量管理 · 检验 / 缺陷 / 客诉 / 8D / CAPA / SPC' },
  conn_cmms: { code: 'CMMS', color: '#F3AD48', subtitle: '设备管理 · 台账 / 工单 / 点检 / 维保 / 备件 / 作业许可' },
  conn_lims: { code: 'LIMS', color: '#E45757', subtitle: '实验室管理 · 样品 / 油液化验 / 材料检测 / 仪器' },
  conn_scada: { code: 'SCADA', color: '#1D6FD8', subtitle: '监控组态 · 实时测点 / 报警 / 控制器节点' },
  conn_opcua: { code: 'OPC-UA', color: '#5C6BC0', subtitle: 'OPC UA 网关 · 地址空间 / 会话 / 订阅' },
  conn_mqtt: { code: 'MQTT', color: '#26A69A', subtitle: 'Sparkplug B 消息总线 · 主题 / 消息 / 边缘节点' },
  conn_tsdb: { code: 'TSDB', color: '#8D6E63', subtitle: '时序数据库 · 测点表 / 统计 / 能耗序列 / 查询模板' },
  conn_wms: { code: 'WMS', color: '#8C6E4B', subtitle: '仓储管理 · 仓库 / 库存 / 出入库 / 流水' }
}

const f = (k, label, type) => ({ k, label, type: type || 'text' })

export const RESOURCE_DEFS = {
  conn_mes: [
    { key: 'production_orders', label: '生产工单', desc: '工单排产与执行进度', keyField: 'order_no', fields: [f('order_no', '工单号', 'mono'), f('product', '产品'), f('line', '产线'), f('plan_qty', '计划量', 'num'), f('done_qty', '完成量', 'num'), f('progress_pct', '进度', 'progress'), f('status', '状态', 'status'), f('priority', '优先级', 'status'), f('planned_end', '计划完工')] },
    { key: 'work_reports', label: '工序报工', desc: '工序级投入产出与节拍记录', keyField: 'report_no', fields: [f('report_no', '报工单号', 'mono'), f('order_no', '工单号', 'mono'), f('process', '工序'), f('equipment_code', '设备'), f('operator', '操作员'), f('shift', '班次'), f('qty_ok', '合格数', 'num'), f('qty_ng', '不良数', 'num'), f('status', '状态', 'status')] },
    { key: 'batches', label: '批次记录', desc: '批次追溯（工单 / 物料批次 / 质量状态）', keyField: 'batch_no', fields: [f('batch_no', '批次号', 'mono'), f('order_no', '工单号', 'mono'), f('product', '产品'), f('line', '产线'), f('qty', '数量', 'num'), f('good_qty', '合格数', 'num'), f('fpy', '一次通过率', 'num'), f('quality_status', '质量状态', 'status'), f('start_at', '开始时间')] },
    { key: 'lines', label: '产线与工位', desc: '产线能力、当前工单与 OEE', keyField: 'code', fields: [f('code', '编码', 'mono'), f('name', '名称'), f('type', '类型'), f('capacity', '产能'), f('status', '状态', 'status'), f('current_order', '当前工单', 'mono'), f('current_product', '当前产品'), f('oee', 'OEE', 'num')] },
    { key: 'downtime_events', label: '停机事件', desc: '停机原因、时长与产量影响', keyField: 'event_no', fields: [f('event_no', '事件号', 'mono'), f('line', '产线'), f('equipment_code', '设备'), f('category', '类别', 'status'), f('reason', '原因'), f('start_at', '开始时间'), f('duration_min', '时长(min)', 'num'), f('related_order', '关联工单', 'mono'), f('status', '状态', 'status')] },
    { key: 'daily_output', label: '日产出与 OEE', desc: '按日汇总的产量 / OEE / 一次通过率 / 停机', keyField: 'date', fields: [f('date', '日期', 'mono'), f('output_qty', '产量(件)', 'num'), f('oee', 'OEE', 'num'), f('fpy', '一次通过率', 'num'), f('downtime_min', '停机(min)', 'num')] }
  ],
  conn_erp: [
    { key: 'materials', label: '物料主数据', desc: '原材料 / 备件 / 成品 / 辅料', keyField: 'material_code', fields: [f('material_code', '物料编码', 'mono'), f('material_name', '物料名称'), f('category', '类别', 'status'), f('spec', '规格'), f('unit', '单位'), f('standard_cost', '标准成本', 'num'), f('safety_stock', '安全库存', 'num'), f('default_supplier', '默认供应商'), f('lead_time_days', '采购周期(天)', 'num')] },
    { key: 'inventory', label: '库存', desc: '分仓库存与可用量', keyField: 'material_code', fields: [f('material_code', '物料编码', 'mono'), f('material_name', '物料名称'), f('warehouse', '仓库'), f('location', '库位', 'mono'), f('qty', '数量', 'num'), f('unit', '单位'), f('available_qty', '可用', 'num'), f('safety_stock', '安全库存', 'num'), f('status', '状态', 'status')] },
    { key: 'purchase_orders', label: '采购订单', desc: '采购下单、承诺交期与到货状态', keyField: 'po_no', fields: [f('po_no', '采购单号', 'mono'), f('supplier', '供应商'), f('material_name', '物料'), f('qty', '数量', 'num'), f('unit', '单位'), f('amount', '金额(元)', 'num'), f('promised_date', '承诺交期'), f('status', '状态', 'status')] },
    { key: 'suppliers', label: '供应商', desc: '供应商档案与绩效', keyField: 'supplier_code', fields: [f('supplier_code', '编码', 'mono'), f('name', '名称'), f('category', '类别'), f('contact', '联系人'), f('phone', '电话'), f('rating', '评级', 'status'), f('on_time_rate', '准时率', 'num'), f('quality_rate', '合格率', 'num')] },
    { key: 'sales_orders', label: '销售订单', desc: '客户订单与交付状态', keyField: 'so_no', fields: [f('so_no', '订单号', 'mono'), f('customer', '客户'), f('product', '产品'), f('qty', '数量', 'num'), f('unit', '单位'), f('due_date', '交期'), f('status', '状态', 'status'), f('priority', '优先级', 'status'), f('linked_order', '关联生产工单', 'mono')] },
    { key: 'bom_lines', label: '生产 BOM', desc: '标准 BOM 行与损耗率', keyField: 'bom_no', fields: [f('bom_no', 'BOM 编号', 'mono'), f('product', '产品'), f('version', '版本', 'mono'), f('seq', '行号', 'num'), f('component_code', '组件编码', 'mono'), f('component_name', '组件名称'), f('qty_per', '单耗', 'num'), f('unit', '单位'), f('scrap_rate', '损耗率')] },
    { key: 'finance_monthly', label: '月度经营', desc: '收入 / 成本 / 毛利（月度）', keyField: 'month', fields: [f('month', '月份', 'mono'), f('revenue', '收入(元)', 'num'), f('material_cost', '材料成本', 'num'), f('labor_cost', '人工成本', 'num'), f('energy_cost', '能源成本', 'num'), f('gross_profit', '毛利', 'num'), f('gross_margin', '毛利率(%)', 'num')] }
  ],
  conn_plm: [
    { key: 'documents', label: '图纸与工艺文件', desc: '受控图纸 / 工艺卡 / 规范', keyField: 'doc_no', fields: [f('doc_no', '文件编号', 'mono'), f('title', '标题'), f('doc_type', '类型', 'status'), f('product', '适用产品'), f('version', '版本', 'mono'), f('status', '状态', 'status'), f('owner', '所有者'), f('effective_date', '生效日期')] },
    { key: 'parts', label: '零部件', desc: '零部件主数据与生命周期', keyField: 'part_no', fields: [f('part_no', '零件号', 'mono'), f('name', '名称'), f('material', '材料'), f('spec', '规格'), f('weight_kg', '重量(kg)', 'num'), f('version', '版本', 'mono'), f('lifecycle_stage', '阶段', 'status'), f('used_on', '适用设备')] },
    { key: 'bom_structures', label: 'EBOM', desc: '设计 BOM 结构', keyField: 'bom_line', fields: [f('bom_line', 'BOM 行', 'mono'), f('parent_part', '父件', 'mono'), f('parent_name', '父件名称'), f('child_part', '子件', 'mono'), f('child_name', '子件名称'), f('qty', '用量', 'num'), f('unit', '单位'), f('find_no', '序号', 'num'), f('version', '版本', 'mono')] },
    { key: 'ecos', label: '工程变更 ECO', desc: '设计/工艺变更及影响', keyField: 'eco_no', fields: [f('eco_no', 'ECO 编号', 'mono'), f('title', '变更标题'), f('affected_item', '受影响对象', 'mono'), f('reason', '变更原因'), f('impact_level', '影响等级', 'status'), f('requester', '发起人'), f('status', '状态', 'status'), f('target_date', '目标日期')] },
    { key: 'standards', label: '标准规范', desc: '国标 / 行标 / 企标清单', keyField: 'std_no', fields: [f('std_no', '标准号', 'mono'), f('title', '标准名称'), f('category', '类别', 'status'), f('issue_date', '发布日期'), f('status', '状态', 'status'), f('scope', '适用范围')] },
    { key: 'tech_parameters', label: '设计工艺参数', desc: '受控工艺窗口与设备阈值', keyField: 'param_key', fields: [f('product', '对象'), f('process', '工序/设备'), f('param', '参数'), f('spec_min', '下限', 'num'), f('spec_max', '上限', 'num'), f('unit', '单位'), f('source_doc', '来源文件', 'mono'), f('version', '版本', 'mono')] }
  ],
  conn_qms: [
    { key: 'inspection_orders', label: '检验单', desc: 'IQC / IPQC / FQC / OQC 检验记录', keyField: 'inspect_no', fields: [f('inspect_no', '检验单号', 'mono'), f('inspect_type', '检验类型', 'status'), f('batch_no', '批次', 'mono'), f('item', '检验对象'), f('sample_qty', '抽样数', 'num'), f('ng_qty', '不合格数', 'num'), f('result', '结果', 'status'), f('inspector', '检验员'), f('inspect_time', '检验时间')] },
    { key: 'defects', label: '缺陷记录', desc: '过程 / 成品缺陷台账', keyField: 'code', fields: [f('code', '缺陷编号', 'mono'), f('batch_no', '批次', 'mono'), f('product', '产品'), f('defect_type', '缺陷类型'), f('qty', '数量', 'num'), f('severity', '严重度', 'status'), f('station', '工位'), f('status', '状态', 'status'), f('found_at', '发现时间')] },
    { key: 'complaints', label: '客诉记录', desc: '客户投诉与处理状态', keyField: 'code', fields: [f('code', '客诉编号', 'mono'), f('customer', '客户'), f('batch_no', '批次', 'mono'), f('product', '产品'), f('symptom', '问题描述'), f('occurred_at', '发生日期'), f('status', '状态', 'status')] },
    { key: 'eight_d_reports', label: '8D 报告', desc: '8D 进度与关闭状态', keyField: 'report_no', fields: [f('report_no', '报告编号', 'mono'), f('batch_no', '批次', 'mono'), f('defect_type', '缺陷类型'), f('owner', '负责人'), f('status', '状态', 'status'), f('progress', '当前步骤', 'status'), f('opened_at', '立项日期'), f('closed_at', '关闭日期')] },
    { key: 'capas', label: 'CAPA 纠正措施', desc: '纠正 / 预防措施闭环', keyField: 'capa_no', fields: [f('capa_no', 'CAPA 编号', 'mono'), f('source', '来源'), f('issue', '问题'), f('action', '措施'), f('owner', '责任人'), f('due_date', '期限'), f('status', '状态', 'status'), f('verify_result', '验证结果')] },
    { key: 'spc_controls', label: 'SPC 控制计划', desc: '关键参数控制限与过程能力', keyField: 'control_no', fields: [f('control_no', '控制编号', 'mono'), f('process', '工序'), f('parameter', '参数'), f('target', '目标', 'num'), f('usl', '上限', 'num'), f('lsl', '下限', 'num'), f('cpk', 'Cpk', 'num'), f('status', '状态', 'status'), f('owner', '负责人')] }
  ],
  conn_cmms: [
    { key: 'equipment', label: '设备台账', desc: '设备档案与关键度', keyField: 'code', fields: [f('code', '设备编码', 'mono'), f('name', '设备名称'), f('type', '类型'), f('line', '产线'), f('location', '位置'), f('criticality', '关键度', 'status'), f('status', '状态', 'status'), f('custodian', '责任人')] },
    { key: 'work_orders', label: '维修工单', desc: '维修 / 检查工单（与审批回执同步）', keyField: 'code', fields: [f('code', '工单号', 'mono'), f('equipment_code', '设备', 'mono'), f('title', '标题'), f('type', '类型', 'status'), f('priority', '优先级', 'status'), f('status', '状态', 'status'), f('assignee', '负责人'), f('created_at', '创建时间')] },
    { key: 'inspections', label: '点检记录', desc: '设备日常点检与异常项', keyField: 'record_no', fields: [f('record_no', '记录号', 'mono'), f('equipment_code', '设备', 'mono'), f('item', '点检项'), f('point', '测点'), f('standard', '标准'), f('value', '实测值'), f('result', '判定', 'status'), f('inspector', '点检人'), f('inspected_at', '时间')] },
    { key: 'maintenance_plans', label: '维保计划', desc: '预防性维护周期与到期状态', keyField: 'plan_no', fields: [f('plan_no', '计划号', 'mono'), f('equipment_code', '设备', 'mono'), f('task', '维保任务'), f('cycle', '周期'), f('last_done', '上次执行'), f('next_due', '下次到期'), f('owner', '负责人'), f('status', '状态', 'status')] },
    { key: 'spare_parts', label: '备件库存', desc: '备件库存 / 安全库存 / 交期', keyField: 'part_code', fields: [f('part_code', '备件编码', 'mono'), f('name', '备件名称'), f('spec', '规格'), f('stock_qty', '库存', 'num'), f('safety_stock', '安全库存', 'num'), f('unit', '单位'), f('location', '库位', 'mono'), f('lead_time_days', '交期(天)', 'num'), f('status', '状态', 'status')] },
    { key: 'fault_records', label: '故障记录', desc: '故障现象 / 根因 / 停机时长', keyField: 'fault_no', fields: [f('fault_no', '故障单号', 'mono'), f('equipment_code', '设备', 'mono'), f('fault_type', '故障类型'), f('symptom', '现象'), f('root_cause', '根因'), f('occurred_at', '发生日期'), f('downtime_min', '停机(min)', 'num'), f('repair_hours', '修复(h)', 'num'), f('status', '状态', 'status')] },
    { key: 'permits', label: '作业许可', desc: '检修 / 动火 / 受限空间许可', keyField: 'permit_no', fields: [f('permit_no', '许可编号', 'mono'), f('type', '类型', 'status'), f('work_content', '作业内容'), f('area', '区域'), f('applicant', '申请人'), f('approver', '审批人'), f('valid_from', '生效时间'), f('status', '状态', 'status'), f('risk_level', '风险', 'status')] },
    { key: 'hazards', label: '隐患台账', desc: '隐患分级与整改', keyField: 'id', fields: [f('id', '隐患编号', 'mono'), f('area', '区域'), f('title', '隐患描述'), f('level', '等级', 'status'), f('status', '状态', 'status'), f('owner', '责任部门'), f('rectify_deadline', '整改期限'), f('found_at', '发现日期')] }
  ],
  conn_lims: [
    { key: 'samples', label: '样品登记', desc: '油液 / 原材料 / 成品取样', keyField: 'sample_no', fields: [f('sample_no', '样品编号', 'mono'), f('sample_type', '类型', 'status'), f('source', '来源'), f('sampled_at', '取样时间'), f('sampled_by', '取样人'), f('priority', '优先级', 'status'), f('status', '状态', 'status'), f('test_items', '检测项目')] },
    { key: 'oil_tests', label: '油液化验', desc: '水分 / 铁谱 / 粘度 / 酸值', keyField: 'test_no', fields: [f('test_no', '化验单号', 'mono'), f('equipment_code', '设备', 'mono'), f('moisture_pct', '水分(%)', 'num'), f('fe_ppm', '铁谱 Fe(ppm)', 'num'), f('viscosity_40c', '粘度 40℃', 'num'), f('acid_value', '酸值', 'num'), f('result', '结果', 'status'), f('tested_at', '检验时间')] },
    { key: 'material_tests', label: '材料检测', desc: '力学性能与成分判定', keyField: 'test_no', fields: [f('test_no', '检测单号', 'mono'), f('batch_no', '批次/炉批', 'mono'), f('material', '材料'), f('tensile_mpa', '抗拉(MPa)', 'num'), f('hardness_hrc', '硬度(HRC)', 'num'), f('composition_ok', '成分合格', 'status'), f('result', '结果', 'status'), f('tested_at', '检测时间')] },
    { key: 'instruments', label: '检测仪器', desc: '仪器状态与校准周期', keyField: 'code', fields: [f('code', '仪器编号', 'mono'), f('name', '名称'), f('model', '型号'), f('location', '位置'), f('status', '状态', 'status'), f('last_calibration', '上次校准'), f('next_calibration', '下次校准')] }
  ],
  conn_scada: [
    { key: 'tags', label: '实时测点', desc: '现场测点快照与报警状态', keyField: 'tag', fields: [f('tag', '位号', 'mono'), f('equipment_code', '设备', 'mono'), f('name', '测点名称'), f('value', '当前值', 'num'), f('unit', '单位'), f('alarm_state', '状态', 'status'), f('warn_high', '预警上限', 'num'), f('alarm_high', '报警上限', 'num')] },
    { key: 'alarms', label: '报警记录', desc: '报警级别与确认状态', keyField: 'code', fields: [f('code', '报警编号', 'mono'), f('equipment_code', '设备', 'mono'), f('level', '级别', 'status'), f('message', '报警内容'), f('occurred_at', '发生时间'), f('status', '状态', 'status'), f('ack_by', '确认人')] },
    { key: 'nodes', label: '控制器/通信节点', desc: 'PLC / DCS / RTU / 网关在线状态', keyField: 'node', fields: [f('node', '节点', 'mono'), f('type', '类型'), f('protocol', '协议'), f('address', '地址', 'mono'), f('status', '状态', 'status'), f('cycle_ms', '采集周期(ms)', 'num'), f('points', '测点数', 'num'), f('last_comm', '最近通信')] }
  ],
  conn_opcua: [
    { key: 'nodes', label: '地址空间节点', desc: 'OPC UA 节点浏览与当前值', keyField: 'node_id', fields: [f('node_id', 'NodeId', 'mono'), f('browse_name', 'BrowseName', 'mono'), f('display_name', '显示名称'), f('data_type', '数据类型'), f('access', '访问权限', 'status'), f('value', '当前值', 'num'), f('unit', '单位'), f('quality', '质量', 'status')] },
    { key: 'sessions', label: '会话', desc: '客户端会话与安全策略', keyField: 'session_id', fields: [f('session_id', '会话 ID', 'mono'), f('client', '客户端'), f('endpoint', '端点', 'mono'), f('status', '状态', 'status'), f('started_at', '建立时间'), f('subscriptions', '订阅数', 'num'), f('security', '安全策略')] },
    { key: 'subscriptions', label: '订阅', desc: '节点订阅与采样周期', keyField: 'sub_id', fields: [f('sub_id', '订阅 ID', 'mono'), f('session_id', '会话', 'mono'), f('node', '节点', 'mono'), f('interval_ms', '发布周期(ms)', 'num'), f('status', '状态', 'status'), f('last_notify', '最近通知')] }
  ],
  conn_mqtt: [
    { key: 'topics', label: '主题', desc: 'Sparkplug B 主题与消息计数', keyField: 'topic', fields: [f('topic', 'Topic', 'mono'), f('edge_node', '边缘节点', 'mono'), f('device', '设备', 'mono'), f('message_type', '消息类型', 'status'), f('qos', 'QoS', 'num'), f('retained', 'Retained', 'status'), f('message_count', '消息数', 'num'), f('last_message_at', '最近消息')] },
    { key: 'messages', label: '最近消息', desc: '最近遥测消息（DDATA）', keyField: 'msg_id', fields: [f('msg_id', '消息 ID', 'mono'), f('topic', 'Topic', 'mono'), f('timestamp', '时间'), f('metric', '指标'), f('value', '值', 'num'), f('unit', '单位'), f('quality', '质量', 'status')] },
    { key: 'edge_nodes', label: '边缘节点', desc: '边缘网关与设备在线状态', keyField: 'node_id', fields: [f('node_id', '节点 ID', 'mono'), f('site', '站点'), f('status', '状态', 'status'), f('protocol', '协议'), f('version', 'Sparkplug 版本', 'mono'), f('devices', '设备数', 'num'), f('last_birth', '最近 Birth'), f('uptime_hours', '在线(h)', 'num')] }
  ],
  conn_tsdb: [
    { key: 'measurements', label: '测点表', desc: '时序 measurement 清单', keyField: 'name', fields: [f('name', '表名', 'mono'), f('equipment_code', '设备', 'mono'), f('field', '字段'), f('unit', '单位'), f('sampling_interval_s', '采样间隔(s)', 'num'), f('points', '点数', 'num'), f('latest', '最新值', 'num'), f('updated_at', '更新时间')] },
    { key: 'series_stats', label: '24h 统计', desc: '窗口统计、趋势与异常判定', keyField: 'measurement', fields: [f('measurement', '表名', 'mono'), f('sensor_name', '测点'), f('min', '最小', 'num'), f('max', '最大', 'num'), f('avg', '均值', 'num'), f('latest', '最新', 'num'), f('std', '标准差', 'num'), f('slope_per_hour', '斜率/小时', 'num'), f('trend', '趋势', 'status'), f('anomaly', '异常', 'status')] },
    { key: 'energy_series', label: '能耗序列', desc: '分线日用电 vs 基线', keyField: 'date', fields: [f('date', '日期', 'mono'), f('line', '产线'), f('area', '区域'), f('kwh', '用电(kWh)', 'num'), f('baseline_kwh', '基线(kWh)', 'num'), f('deviation_pct', '偏差(%)', 'num'), f('saving_kwh', '节电(kWh)', 'num')] },
    { key: 'query_templates', label: '查询模板', desc: '内置时序查询模板', keyField: 'name', fields: [f('name', '模板名称'), f('sql', '查询语句', 'mono'), f('description', '说明')] }
  ],
  conn_wms: [
    { key: 'warehouses', label: '仓库', desc: '仓库 / 库区与容量', keyField: 'code', fields: [f('code', '仓库编码', 'mono'), f('name', '仓库名称'), f('type', '类型'), f('location', '位置'), f('capacity_pct', '容量占用', 'num'), f('manager', '负责人'), f('status', '状态', 'status'), f('zones', '库区', 'num')] },
    { key: 'stock', label: '库存', desc: '批次 / 库位 / 效期 / 状态', keyField: 'sku', fields: [f('sku', '库存 SKU', 'mono'), f('material_code', '物料编码', 'mono'), f('name', '名称'), f('batch_no', '批次', 'mono'), f('qty', '数量', 'num'), f('unit', '单位'), f('location', '库位', 'mono'), f('warehouse', '仓库'), f('status', '状态', 'status'), f('expiry_date', '效期')] },
    { key: 'inbound_orders', label: '入库单', desc: '采购 / 生产 / 退货入库', keyField: 'inbound_no', fields: [f('inbound_no', '入库单号', 'mono'), f('type', '类型', 'status'), f('reference', '关联单据', 'mono'), f('name', '物料'), f('qty', '数量', 'num'), f('unit', '单位'), f('warehouse', '仓库'), f('location', '库位', 'mono'), f('status', '状态', 'status'), f('created_at', '创建时间')] },
    { key: 'outbound_orders', label: '出库单', desc: '生产领料 / 销售出库 / 维修领料', keyField: 'outbound_no', fields: [f('outbound_no', '出库单号', 'mono'), f('type', '类型', 'status'), f('reference', '关联单据', 'mono'), f('name', '物料'), f('qty', '数量', 'num'), f('unit', '单位'), f('warehouse', '仓库'), f('status', '状态', 'status'), f('created_at', '创建时间')] },
    { key: 'stock_movements', label: '库存流水', desc: '出入库流水与结存', keyField: 'move_no', fields: [f('move_no', '流水号', 'mono'), f('time', '时间'), f('type', '类型', 'status'), f('material', '物料'), f('qty', '数量', 'num'), f('unit', '单位'), f('warehouse', '仓库'), f('reference', '关联单据', 'mono'), f('operator', '操作员'), f('balance_after', '结存', 'num')] }
  ]
}
