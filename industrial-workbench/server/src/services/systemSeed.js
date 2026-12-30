import { rows, parseJson } from '../db.js'
import { genSeries, evaluateSensorSeries } from '../domain/timeseries.js'

function round(n, d = 2) {
  const f = 10 ** d
  return Math.round(Number(n) * f) / f
}

export function buildSystemSeed(db) {
  const out = []
  const add = (system, resource, key, data) => out.push({ system, resource, key: String(key), data })
  const now = '2026-12-29T09:00:00.000Z'

  // ================= MES =================
  const productionOrders = [
    { order_no: 'MO-20261228-PM01', product: '高炉喷吹煤粉', line: '一号喷煤线', plan_qty: 3600, done_qty: 3180, unit: 't', progress_pct: 88, status: '进行中', priority: '高', planned_start: '2026-12-28 08:00', planned_end: '2026-12-30 08:00', customer: '炼铁厂（内部）', so_no: 'SO-2026-021', equipment_code: 'M-101', remark: '主设备 M-101 磨机，日产能约 1800 t' },
    { order_no: 'MO-20261228-01', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1200, done_qty: 1180, unit: '件', progress_pct: 98, status: '进行中', priority: '高', planned_start: '2026-12-28 08:00', planned_end: '2026-12-28 20:00', customer: '华东重工装备', so_no: 'SO-2026-018', equipment_code: 'K-201', remark: '批次 B20261228 待检；发现裂纹 18 件' },
    { order_no: 'MO-20261229-02', product: '烧结齿轮坯', line: '烧结线', plan_qty: 900, done_qty: 0, unit: '件', progress_pct: 0, status: '待排产', priority: '中', planned_start: '2026-12-29 08:00', planned_end: '2026-12-29 20:00', customer: '江淮传动科技', so_no: 'SO-2026-019', equipment_code: 'K-201', remark: '等料：烧结矿粉缺口 2000 kg' },
    { order_no: 'MO-20261230-03', product: '液压缸毛坯', line: '机加一线', plan_qty: 500, done_qty: 0, unit: '件', progress_pct: 0, status: '待排产', priority: '高', planned_start: '2026-12-31 08:00', planned_end: '2027-01-02 20:00', customer: '徐工液压', so_no: 'SO-2026-020', equipment_code: 'P-301', remark: '缺料：合金钢棒料缺口 300 件，预计 2027-01-04 到货' },
    { order_no: 'MO-20261231-04', product: '液压缸毛坯', line: '机加一线', plan_qty: 300, done_qty: 0, unit: '件', progress_pct: 0, status: '待排产', priority: '中', planned_start: '2027-01-03 08:00', planned_end: '2027-01-04 20:00', customer: '三一重装', so_no: 'SO-2026-022', equipment_code: 'P-301', remark: '' },
    { order_no: 'MO-20261227-05', product: '烧结齿轮坯', line: '烧结线', plan_qty: 600, done_qty: 420, unit: '件', progress_pct: 70, status: '进行中', priority: '中', planned_start: '2026-12-27 08:00', planned_end: '2026-12-29 08:00', customer: '华东重工装备', so_no: 'SO-2026-017', equipment_code: 'K-201', remark: '缺料风险：石墨润滑剂库存 70 kg，需求 120 kg' },
    { order_no: 'MO-20261225-06', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1100, done_qty: 1080, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-25 08:00', planned_end: '2026-12-25 19:00', customer: '江淮传动科技', so_no: 'SO-2026-015', equipment_code: 'K-201', remark: '' },
    { order_no: 'MO-20261226-08', product: '液压缸毛坯', line: '机加一线', plan_qty: 280, done_qty: 276, unit: '件', progress_pct: 100, status: '已完成', priority: '低', planned_start: '2026-12-26 08:00', planned_end: '2026-12-26 18:30', customer: '徐工液压', so_no: 'SO-2026-016', equipment_code: 'P-301', remark: '' },
    { order_no: 'MO-20261217-11', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1180, done_qty: 1180, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-17 08:10', planned_end: '2026-12-17 16:40', customer: '华东重工装备', so_no: 'SO-2026-011', equipment_code: 'K-201', remark: '批次 B20261217' },
    { order_no: 'MO-20261218-12', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1200, done_qty: 1200, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-18 08:05', planned_end: '2026-12-18 17:20', customer: '华东重工装备', so_no: 'SO-2026-012', equipment_code: 'K-201', remark: '批次 B20261218 出现裂纹 18 件' },
    { order_no: 'MO-20261219-13', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1210, done_qty: 1210, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-19 08:12', planned_end: '2026-12-19 16:35', customer: '江淮传动科技', so_no: 'SO-2026-013', equipment_code: 'K-201', remark: '批次 B20261219' },
    { order_no: 'MO-20261224-14', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1185, done_qty: 1185, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-24 08:00', planned_end: '2026-12-24 16:50', customer: '华东重工装备', so_no: 'SO-2026-014', equipment_code: 'K-201', remark: '批次 B20261224' },
    { order_no: 'MO-20261226-15', product: '烧结齿轮坯', line: '烧结线', plan_qty: 1195, done_qty: 1195, unit: '件', progress_pct: 100, status: '已完成', priority: '中', planned_start: '2026-12-26 08:08', planned_end: '2026-12-26 17:05', customer: '江淮传动科技', so_no: 'SO-2026-016B', equipment_code: 'K-201', remark: '批次 B20261226' }
  ]
  productionOrders.forEach((o) => add('conn_mes', 'production_orders', o.order_no, o))

  const workReports = [
    { report_no: 'RP-20261228-001', order_no: 'MO-20261228-PM01', process: '磨煤', equipment_code: 'M-101', operator: '王建国', shift: '夜班', qty_ok: 1580, qty_ng: 22, start_time: '2026-12-28 00:00', end_time: '2026-12-28 08:00', standard_cycle_sec: 18, actual_cycle_sec: 18.4, status: '已完成', note: '振动偏高，降负荷运行' },
    { report_no: 'RP-20261228-002', order_no: 'MO-20261228-PM01', process: '喷吹', equipment_code: 'F-101', operator: '李海', shift: '白班', qty_ok: 1600, qty_ng: 0, start_time: '2026-12-28 08:00', end_time: '2026-12-28 16:00', standard_cycle_sec: 18, actual_cycle_sec: 18.1, status: '已完成', note: '' },
    { report_no: 'RP-20261228-003', order_no: 'MO-20261228-01', process: '配料', equipment_code: 'K-201', operator: '赵磊', shift: '白班', qty_ok: 1200, qty_ng: 0, start_time: '2026-12-28 08:00', end_time: '2026-12-28 09:30', standard_cycle_sec: 13, actual_cycle_sec: 13.2, status: '已完成', note: '' },
    { report_no: 'RP-20261228-004', order_no: 'MO-20261228-01', process: '烧结', equipment_code: 'K-201', operator: '赵磊', shift: '白班', qty_ok: 1180, qty_ng: 20, start_time: '2026-12-28 09:30', end_time: '2026-12-28 14:30', standard_cycle_sec: 15, actual_cycle_sec: 14.2, status: '已完成', note: '烧结温度偏高，节拍偏快' },
    { report_no: 'RP-20261228-005', order_no: 'MO-20261228-01', process: '冷却', equipment_code: 'K-201', operator: '赵磊', shift: '白班', qty_ok: 1180, qty_ng: 0, start_time: '2026-12-28 14:30', end_time: '2026-12-28 16:40', standard_cycle_sec: 10.5, actual_cycle_sec: 8.6, status: '已完成', note: '冷却速率偏快（约 38℃/min）' },
    { report_no: 'RP-20261228-006', order_no: 'MO-20261228-01', process: '检验', equipment_code: '质检站', operator: '陈思雨', shift: '白班', qty_ok: 1162, qty_ng: 18, start_time: '2026-12-28 16:40', end_time: '2026-12-28 17:00', standard_cycle_sec: 6, actual_cycle_sec: 6.2, status: '已完成', note: '发现表面裂纹 18 件（QF-20261228-01）' },
    { report_no: 'RP-20261227-007', order_no: 'MO-20261227-05', process: '配料', equipment_code: 'K-201', operator: '孙强', shift: '夜班', qty_ok: 600, qty_ng: 0, start_time: '2026-12-27 08:00', end_time: '2026-12-27 09:10', standard_cycle_sec: 13, actual_cycle_sec: 13.1, status: '已完成', note: '' },
    { report_no: 'RP-20261227-008', order_no: 'MO-20261227-05', process: '烧结', equipment_code: 'K-201', operator: '孙强', shift: '夜班', qty_ok: 420, qty_ng: 3, start_time: '2026-12-27 09:10', end_time: '2026-12-27 16:20', standard_cycle_sec: 15, actual_cycle_sec: 15.4, status: '进行中', note: '工单执行中，剩余 180 件' },
    { report_no: 'RP-20261225-009', order_no: 'MO-20261225-06', process: '烧结', equipment_code: 'K-201', operator: '李海', shift: '白班', qty_ok: 1080, qty_ng: 2, start_time: '2026-12-25 08:00', end_time: '2026-12-25 16:10', standard_cycle_sec: 15, actual_cycle_sec: 15.2, status: '已完成', note: '' },
    { report_no: 'RP-20261227-010', order_no: 'MO-20261228-PM01', process: '磨煤', equipment_code: 'M-101', operator: '王建国', shift: '夜班', qty_ok: 1620, qty_ng: 0, start_time: '2026-12-27 00:00', end_time: '2026-12-27 08:00', standard_cycle_sec: 18, actual_cycle_sec: 17.8, status: '已完成', note: '' },
    { report_no: 'RP-20261226-011', order_no: 'MO-20261226-08', process: '粗车', equipment_code: 'P-301', operator: '刘洋', shift: '白班', qty_ok: 276, qty_ng: 1, start_time: '2026-12-26 08:00', end_time: '2026-12-26 12:00', standard_cycle_sec: 45, actual_cycle_sec: 46.2, status: '已完成', note: '' },
    { report_no: 'RP-20261226-012', order_no: 'MO-20261226-08', process: '精车', equipment_code: 'P-301', operator: '刘洋', shift: '中班', qty_ok: 275, qty_ng: 1, start_time: '2026-12-26 12:30', end_time: '2026-12-26 17:30', standard_cycle_sec: 52, actual_cycle_sec: 53.1, status: '已完成', note: '' },
    { report_no: 'RP-20261218-013', order_no: 'MO-20261218-12', process: '烧结', equipment_code: 'K-201', operator: '赵磊', shift: '白班', qty_ok: 1200, qty_ng: 0, start_time: '2026-12-18 08:05', end_time: '2026-12-18 13:00', standard_cycle_sec: 15, actual_cycle_sec: 13.7, status: '已完成', note: '批次 B20261218：烧结温度 1185℃（超上限 20℃），冷却速率 38℃/min（超上限 8℃/min）' },
    { report_no: 'RP-20261218-014', order_no: 'MO-20261218-12', process: '冷却', equipment_code: 'K-201', operator: '赵磊', shift: '白班', qty_ok: 1200, qty_ng: 0, start_time: '2026-12-18 13:00', end_time: '2026-12-18 15:10', standard_cycle_sec: 10.5, actual_cycle_sec: 8.6, status: '已完成', note: '冷却风量偏大，实测冷却速率约 38℃/min' },
    { report_no: 'RP-20261218-015', order_no: 'MO-20261218-12', process: '检验', equipment_code: '质检站', operator: '陈思雨', shift: '白班', qty_ok: 1182, qty_ng: 18, start_time: '2026-12-18 15:10', end_time: '2026-12-18 15:40', standard_cycle_sec: 6, actual_cycle_sec: 6.1, status: '已完成', note: '发现表面裂纹 18 件（QF-20261218-03）' }
  ]
  workReports.forEach((r) => add('conn_mes', 'work_reports', r.report_no, r))

  const batchRows = rows(db, 'SELECT * FROM batches')
  const batchOrderMap = { B20261217: 'MO-20261217-11', B20261218: 'MO-20261218-12', B20261219: 'MO-20261219-13', B20261224: 'MO-20261224-14', B20261226: 'MO-20261226-15' }
  batchRows.forEach((b) => {
    const good = Math.round(b.qty * b.fpy)
    add('conn_mes', 'batches', b.batch_no, {
      batch_no: b.batch_no, order_no: batchOrderMap[b.batch_no] || '—', product: b.product, line: b.line,
      qty: b.qty, good_qty: good, fpy: b.fpy,
      quality_status: b.fpy < 0.95 ? '待处置（隔离）' : b.fpy < 0.97 ? '待检' : '合格',
      material_lot: b.batch_no === 'B20261218' ? 'L20261215-02' : 'L20261216-01', start_at: b.start_at,
      params: parseJson(b.params_json, {})
    })
  })
  add('conn_mes', 'batches', 'B20261228', { batch_no: 'B20261228', order_no: 'MO-20261228-01', product: '烧结齿轮坯', line: '烧结线', qty: 1180, good_qty: 1162, fpy: 0.985, quality_status: '待检', material_lot: 'L20261226-01', start_at: '2026-12-28 09:30', params: { 烧结温度: 1168, 冷却速率: 31.5, 保温时间: 43, 配碳量: 4.42 } })
  rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC').forEach((k) => {
    add('conn_mes', 'daily_output', k.date, { date: k.date, output_qty: k.output_qty, oee: k.oee, fpy: k.fpy, downtime_min: k.downtime_min })
  })

  const lines = [
    { code: 'LINE-01', name: '一号喷煤线', type: '制粉·喷吹', capacity: '3600 t/d', status: '运行', current_order: 'MO-20261228-PM01', current_product: '高炉喷吹煤粉', oee: 0.79, takt: '18 s/t' },
    { code: 'LINE-02', name: '烧结线', type: '配料·烧结·冷却', capacity: '2400 件/d', status: '运行', current_order: 'MO-20261228-01', current_product: '烧结齿轮坯', oee: 0.78, takt: '15 s/件' },
    { code: 'LINE-03', name: '机加一线', type: '粗车·精车', capacity: '1000 件/d', status: '待料', current_order: 'MO-20261230-03', current_product: '液压缸毛坯', oee: 0, takt: '52 s/件' },
    { code: 'LINE-04', name: '公辅站', type: '空压·循环水', capacity: '120000 m³/h', status: '运行', current_order: '—', current_product: '—', oee: 0.92, takt: '—' },
    { code: 'LINE-05', name: '高炉炼铁线', type: '炼铁', capacity: '2200 m³', status: '运行', current_order: '—', current_product: '铁水', oee: 0.84, takt: '—' }
  ]
  lines.forEach((l) => add('conn_mes', 'lines', l.code, l))

  const downtimes = [
    { event_no: 'DT-20261228-01', line: '一号喷煤线', equipment_code: 'M-101', category: '计划外停机', reason: '设备振动升高报警，降负荷检查', start_at: '2026-12-28 02:10', end_at: '2026-12-28 03:40', duration_min: 90, related_order: 'MO-20261228-PM01', impact_qty: '约 120 t', status: '已恢复' },
    { event_no: 'DT-20261228-02', line: '烧结线', equipment_code: 'K-201', category: '工艺调整', reason: '冷却段风量调整', start_at: '2026-12-28 11:20', end_at: '2026-12-28 11:45', duration_min: 25, related_order: 'MO-20261228-01', impact_qty: '约 40 件', status: '已恢复' },
    { event_no: 'DT-20261227-03', line: '机加一线', equipment_code: 'P-301', category: '缺料停机', reason: '合金钢棒料缺料待料', start_at: '2026-12-27 14:00', end_at: '2026-12-27 16:00', duration_min: 120, related_order: 'MO-20261230-03', impact_qty: '约 80 件', status: '待料' },
    { event_no: 'DT-20261227-04', line: '烧结线', equipment_code: 'K-201', category: '设备故障', reason: '布料机皮带跑偏', start_at: '2026-12-27 09:30', end_at: '2026-12-27 10:05', duration_min: 35, related_order: 'MO-20261227-05', impact_qty: '约 30 件', status: '已恢复' },
    { event_no: 'DT-20261223-05', line: '烧结线', equipment_code: 'K-201', category: '计划检修', reason: '点火炉烧嘴清理', start_at: '2026-12-23 08:00', end_at: '2026-12-23 10:00', duration_min: 120, related_order: '—', impact_qty: '计划内', status: '已完成' },
    { event_no: 'DT-20261222-06', line: '公辅站', equipment_code: 'C-201', category: '设备故障', reason: '冷却水流量低，排气温度高', start_at: '2026-12-22 15:10', end_at: '2026-12-22 16:00', duration_min: 50, related_order: '—', impact_qty: '—', status: '已恢复' },
    { event_no: 'DT-20261221-07', line: '高炉炼铁线', equipment_code: 'H-301', category: '工艺调整', reason: '休风切煤气', start_at: '2026-12-21 06:00', end_at: '2026-12-21 07:20', duration_min: 80, related_order: '—', impact_qty: '—', status: '已恢复' },
    { event_no: 'DT-20261218-08', line: '烧结线', equipment_code: 'K-201', category: '质量停机', reason: '批次 B20261218 隔离复检', start_at: '2026-12-18 15:10', end_at: '2026-12-18 16:30', duration_min: 80, related_order: 'MO-20261218-12', impact_qty: '约 60 件', status: '已恢复' }
  ]
  downtimes.forEach((d) => add('conn_mes', 'downtime_events', d.event_no, d))

  // ================= ERP =================
  const materials = [
    { material_code: 'RM-0001', material_name: '烧结矿粉', category: '原材料', spec: 'Fe≥58%，粒度 0-8mm', unit: 'kg', standard_cost: 0.85, safety_stock: 30000, lead_time_days: 3, default_supplier: '宏达粉体', abc_class: 'A' },
    { material_code: 'RM-0002', material_name: '合金添加剂', category: '原材料', spec: '定制混合粉剂', unit: 'kg', standard_cost: 12.5, safety_stock: 500, lead_time_days: 7, default_supplier: '金川材料', abc_class: 'B' },
    { material_code: 'RM-0003', material_name: '合金钢棒料', category: '原材料', spec: '42CrMo φ120×210', unit: '件', standard_cost: 420, safety_stock: 400, lead_time_days: 15, default_supplier: '宝钢特材', abc_class: 'A' },
    { material_code: 'RM-0004', material_name: '石墨润滑剂', category: '辅料', spec: '石墨基高温脱模剂', unit: 'kg', standard_cost: 18, safety_stock: 100, lead_time_days: 10, default_supplier: '北方碳素', abc_class: 'C' },
    { material_code: 'SP-0101', material_name: '主轴承 23244CC/W33', category: '备件', spec: 'φ220×400×144', unit: '套', standard_cost: 6800, safety_stock: 2, lead_time_days: 25, default_supplier: '瓦轴集团', abc_class: 'A' },
    { material_code: 'SP-0102', material_name: '主轴承 23248CC/W33', category: '备件', spec: 'φ240×440×160（升级件）', unit: '套', standard_cost: 6980, safety_stock: 1, lead_time_days: 25, default_supplier: '瓦轴集团', abc_class: 'A' },
    { material_code: 'SP-0103', material_name: '锂基润滑脂 NLGI 2 号', category: '辅料', spec: '极压锂基脂', unit: 'kg', standard_cost: 42, safety_stock: 50, lead_time_days: 5, default_supplier: '长城润滑', abc_class: 'B' },
    { material_code: 'SP-0104', material_name: '骨架油封 180×220×18', category: '备件', spec: '双唇丁腈橡胶', unit: '件', standard_cost: 65, safety_stock: 20, lead_time_days: 7, default_supplier: '派克密封', abc_class: 'C' },
    { material_code: 'FG-1001', material_name: '烧结齿轮坯', category: '成品', spec: 'φ180×40', unit: '件', standard_cost: 168, safety_stock: 100, lead_time_days: 0, default_supplier: '自产', abc_class: 'A' },
    { material_code: 'FG-1002', material_name: '液压缸毛坯', category: '成品', spec: '42CrMo 锻件', unit: '件', standard_cost: 540, safety_stock: 40, lead_time_days: 0, default_supplier: '自产', abc_class: 'B' },
    { material_code: 'FG-1003', material_name: '高炉喷吹煤粉', category: '成品', spec: '200 目', unit: 't', standard_cost: 520, safety_stock: 800, lead_time_days: 0, default_supplier: '自产', abc_class: 'A' },
    { material_code: 'PK-0001', material_name: '包装箱', category: '包材', spec: '托盘式纸箱', unit: '个', standard_cost: 8.5, safety_stock: 100, lead_time_days: 3, default_supplier: '恒信包装', abc_class: 'C' }
  ]
  materials.forEach((m) => add('conn_erp', 'materials', m.material_code, m))

  const inventory = [
    { material_code: 'SP-0101', material_name: '主轴承 23244CC/W33', warehouse: '备件库A', location: 'A-02-03', qty: 3, unit: '套', reserved_qty: 0, available_qty: 3, safety_stock: 2, status: '正常', last_movement_date: '2026-12-20' },
    { material_code: 'SP-0102', material_name: '主轴承 23248CC/W33', warehouse: '备件库A', location: 'A-02-04', qty: 0, unit: '套', reserved_qty: 0, available_qty: 0, safety_stock: 1, status: '缺货', last_movement_date: '2026-12-01' },
    { material_code: 'SP-0103', material_name: '锂基润滑脂 NLGI 2 号', warehouse: '备件库A', location: 'A-05-01', qty: 48, unit: 'kg', reserved_qty: 0, available_qty: 48, safety_stock: 50, status: '低于安全库存', last_movement_date: '2026-12-24' },
    { material_code: 'SP-0104', material_name: '骨架油封 180×220×18', warehouse: '备件库A', location: 'A-03-02', qty: 24, unit: '件', reserved_qty: 0, available_qty: 24, safety_stock: 20, status: '正常', last_movement_date: '2026-12-26' },
    { material_code: 'RM-0001', material_name: '烧结矿粉', warehouse: '原料库B', location: 'B-01-02', qty: 38000, unit: 'kg', reserved_qty: 0, available_qty: 38000, safety_stock: 30000, status: '正常', last_movement_date: '2026-12-28' },
    { material_code: 'RM-0002', material_name: '合金添加剂', warehouse: '原料库B', location: 'B-03-01', qty: 650, unit: 'kg', reserved_qty: 0, available_qty: 650, safety_stock: 500, status: '正常', last_movement_date: '2026-12-27' },
    { material_code: 'RM-0003', material_name: '合金钢棒料', warehouse: '原料库B', location: 'B-04-01', qty: 200, unit: '件', reserved_qty: 0, available_qty: 200, safety_stock: 400, status: '低于安全库存', last_movement_date: '2026-12-24' },
    { material_code: 'RM-0004', material_name: '石墨润滑剂', warehouse: '原料库B', location: 'B-05-02', qty: 70, unit: 'kg', reserved_qty: 0, available_qty: 70, safety_stock: 100, status: '低于安全库存', last_movement_date: '2026-12-26' },
    { material_code: 'FG-1001', material_name: '烧结齿轮坯', warehouse: '成品库C', location: 'C-02-01', qty: 86, unit: '件', reserved_qty: 86, available_qty: 0, safety_stock: 100, status: '冻结', last_movement_date: '2026-12-28' },
    { material_code: 'FG-1002', material_name: '液压缸毛坯', warehouse: '成品库C', location: 'C-04-02', qty: 120, unit: '件', reserved_qty: 0, available_qty: 120, safety_stock: 40, status: '正常', last_movement_date: '2026-12-26' },
    { material_code: 'PK-0001', material_name: '包装箱', warehouse: '辅料库A', location: 'A-06-01', qty: 96, unit: '个', reserved_qty: 0, available_qty: 96, safety_stock: 100, status: '低于安全库存', last_movement_date: '2026-12-26' },
    { material_code: 'FG-1003', material_name: '高炉喷吹煤粉', warehouse: '成品库C', location: 'C-01-01', qty: 3200, unit: 't', reserved_qty: 0, available_qty: 3200, safety_stock: 800, status: '正常', last_movement_date: '2026-12-28' }
  ]
  inventory.forEach((i) => add('conn_erp', 'inventory', i.material_code, i))

  const purchaseOrders = [
    { po_no: 'PO-20261226-01', supplier: '宏达粉体', supplier_code: 'SUP-001', material_code: 'RM-0001', material_name: '烧结矿粉', qty: 2000, unit: 'kg', unit_price: 0.86, amount: 1720, order_date: '2026-12-26', promised_date: '2026-12-31', actual_date: null, status: '在途', remark: '匹配 MO-20261228-01 缺口 2000 kg' },
    { po_no: 'PO-20261220-02', supplier: '宝钢特材', supplier_code: 'SUP-002', material_code: 'RM-0003', material_name: '合金钢棒料', qty: 300, unit: '件', unit_price: 420, amount: 126000, order_date: '2026-12-20', promised_date: '2027-01-04', actual_date: null, status: '延期', remark: '供应商排产延期，原承诺 2026-12-31' },
    { po_no: 'PO-20261222-03', supplier: '北方碳素', supplier_code: 'SUP-003', material_code: 'RM-0004', material_name: '石墨润滑剂', qty: 50, unit: 'kg', unit_price: 18, amount: 900, order_date: '2026-12-22', promised_date: '2027-01-02', actual_date: null, status: '在途', remark: '匹配 MO-20261227-05 缺口' },
    { po_no: 'PO-20261215-04', supplier: '瓦轴集团', supplier_code: 'SUP-004', material_code: 'SP-0101', material_name: '主轴承 23244CC/W33', qty: 2, unit: '套', unit_price: 6800, amount: 13600, order_date: '2026-12-15', promised_date: '2027-01-03', actual_date: null, status: '在途', remark: '常规补库；现有库存 3 套可满足本次检修' },
    { po_no: 'PO-20261210-05', supplier: '金川材料', supplier_code: 'SUP-005', material_code: 'RM-0002', material_name: '合金添加剂', qty: 600, unit: 'kg', unit_price: 12.5, amount: 7500, order_date: '2026-12-10', promised_date: '2026-12-27', actual_date: '2026-12-27', status: '已到货', remark: '' },
    { po_no: 'PO-20261218-06', supplier: '派克密封', supplier_code: 'SUP-006', material_code: 'SP-0104', material_name: '骨架油封 180×220×18', qty: 30, unit: '件', unit_price: 65, amount: 1950, order_date: '2026-12-18', promised_date: '2026-12-28', actual_date: '2026-12-28', status: '已到货', remark: '' },
    { po_no: 'PO-20261205-07', supplier: '长城润滑', supplier_code: 'SUP-007', material_code: 'SP-0103', material_name: '锂基润滑脂 NLGI 2 号', qty: 60, unit: 'kg', unit_price: 42, amount: 2520, order_date: '2026-12-05', promised_date: '2026-12-08', actual_date: '2026-12-09', status: '已到货', remark: '延迟 1 天到货' },
    { po_no: 'PO-20261224-08', supplier: '恒信包装', supplier_code: 'SUP-008', material_code: 'PK-0001', material_name: '包装箱', qty: 100, unit: '个', unit_price: 8.5, amount: 850, order_date: '2026-12-24', promised_date: '2026-12-26', actual_date: '2026-12-26', status: '已到货', remark: '' }
  ]
  purchaseOrders.forEach((p) => add('conn_erp', 'purchase_orders', p.po_no, p))

  const suppliers = [
    { supplier_code: 'SUP-001', name: '宏达粉体', category: '原材料', contact: '张经理', phone: '0513-88881001', rating: 'A', on_time_rate: 0.96, quality_rate: 0.985, cooperation_since: '2021-03', status: '合格供方' },
    { supplier_code: 'SUP-002', name: '宝钢特材', category: '原材料', contact: '王经理', phone: '021-26641002', rating: 'A', on_time_rate: 0.93, quality_rate: 0.99, cooperation_since: '2020-06', status: '合格供方' },
    { supplier_code: 'SUP-003', name: '北方碳素', category: '辅料', contact: '李经理', phone: '0472-5561003', rating: 'B', on_time_rate: 0.85, quality_rate: 0.96, cooperation_since: '2022-09', status: '限期整改' },
    { supplier_code: 'SUP-004', name: '瓦轴集团', category: '备件', contact: '赵经理', phone: '0411-66551004', rating: 'A', on_time_rate: 0.97, quality_rate: 0.995, cooperation_since: '2019-01', status: '战略供方' },
    { supplier_code: 'SUP-005', name: '金川材料', category: '原材料', contact: '陈经理', phone: '0935-8811005', rating: 'A', on_time_rate: 0.95, quality_rate: 0.98, cooperation_since: '2021-11', status: '合格供方' },
    { supplier_code: 'SUP-006', name: '派克密封', category: '备件', contact: '孙经理', phone: '021-58991006', rating: 'A', on_time_rate: 0.98, quality_rate: 0.99, cooperation_since: '2020-04', status: '合格供方' },
    { supplier_code: 'SUP-007', name: '长城润滑', category: '辅料', contact: '周经理', phone: '010-88991007', rating: 'B', on_time_rate: 0.92, quality_rate: 0.97, cooperation_since: '2022-02', status: '合格供方' },
    { supplier_code: 'SUP-008', name: '恒信包装', category: '包材', contact: '吴经理', phone: '0512-66881008', rating: 'B', on_time_rate: 0.94, quality_rate: 0.98, cooperation_since: '2023-05', status: '合格供方' }
  ]
  suppliers.forEach((s) => add('conn_erp', 'suppliers', s.supplier_code, s))

  const salesOrders = [
    { so_no: 'SO-2026-015', customer: '江淮传动科技', product: '烧结齿轮坯', qty: 1100, unit: '件', unit_price: 245, amount: 269500, order_date: '2026-12-10', due_date: '2026-12-26', status: '已发货', priority: '中', linked_order: 'MO-20261225-06' },
    { so_no: 'SO-2026-016', customer: '徐工液压', product: '液压缸毛坯', qty: 280, unit: '件', unit_price: 560, amount: 156800, order_date: '2026-12-12', due_date: '2026-12-26', status: '已发货', priority: '中', linked_order: 'MO-20261226-08' },
    { so_no: 'SO-2026-017', customer: '华东重工装备', product: '烧结齿轮坯', qty: 600, unit: '件', unit_price: 248, amount: 148800, order_date: '2026-12-15', due_date: '2026-12-30', status: '生产中', priority: '高', linked_order: 'MO-20261227-05' },
    { so_no: 'SO-2026-018', customer: '华东重工装备', product: '烧结齿轮坯', qty: 1200, unit: '件', unit_price: 245, amount: 294000, order_date: '2026-12-16', due_date: '2026-12-30', status: '生产中', priority: '紧急', linked_order: 'MO-20261228-01', remark: '客诉 CC-2026-018 关联批次 B20261218' },
    { so_no: 'SO-2026-019', customer: '江淮传动科技', product: '烧结齿轮坯', qty: 900, unit: '件', unit_price: 245, amount: 220500, order_date: '2026-12-18', due_date: '2027-01-02', status: '待排产', priority: '中', linked_order: 'MO-20261229-02' },
    { so_no: 'SO-2026-020', customer: '徐工液压', product: '液压缸毛坯', qty: 500, unit: '件', unit_price: 560, amount: 280000, order_date: '2026-12-19', due_date: '2026-12-31', status: '待排产', priority: '高', linked_order: 'MO-20261230-03', remark: '缺料：合金钢棒料延迟到货 4 天' },
    { so_no: 'SO-2026-021', customer: '炼铁厂（内部）', product: '高炉喷吹煤粉', qty: 5400, unit: 't', unit_price: 520, amount: 2808000, order_date: '2026-12-20', due_date: '2026-12-31', status: '生产中', priority: '高', linked_order: 'MO-20261228-PM01' },
    { so_no: 'SO-2026-022', customer: '三一重装', product: '液压缸毛坯', qty: 300, unit: '件', unit_price: 560, amount: 168000, order_date: '2026-12-22', due_date: '2027-01-05', status: '待排产', priority: '中', linked_order: 'MO-20261231-04' }
  ]
  salesOrders.forEach((s) => add('conn_erp', 'sales_orders', s.so_no, s))

  const bomRows = [
    { bom_no: 'BOM-1001-v1.8', product: '烧结齿轮坯', version: 'v1.8', seq: 10, component_code: 'RM-0001', component_name: '烧结矿粉', qty_per: 32, unit: 'kg', scrap_rate: '2.5%' },
    { bom_no: 'BOM-1001-v1.8', product: '烧结齿轮坯', version: 'v1.8', seq: 20, component_code: 'RM-0002', component_name: '合金添加剂', qty_per: 0.5, unit: 'kg', scrap_rate: '1.2%' },
    { bom_no: 'BOM-1001-v1.8', product: '烧结齿轮坯', version: 'v1.8', seq: 30, component_code: 'RM-0004', component_name: '石墨润滑剂', qty_per: 0.1, unit: 'kg', scrap_rate: '1.0%' },
    { bom_no: 'BOM-1001-v1.8', product: '烧结齿轮坯', version: 'v1.8', seq: 40, component_code: 'PK-0001', component_name: '包装箱', qty_per: 0.067, unit: '个', scrap_rate: '0%' },
    { bom_no: 'BOM-1002-v1.2', product: '液压缸毛坯', version: 'v1.2', seq: 10, component_code: 'RM-0003', component_name: '合金钢棒料', qty_per: 1.0, unit: '件', scrap_rate: '1.5%' },
    { bom_no: 'BOM-1002-v1.2', product: '液压缸毛坯', version: 'v1.2', seq: 20, component_code: 'SP-0104', component_name: '骨架油封', qty_per: 0.2, unit: '件', scrap_rate: '1.0%' }
  ]
  bomRows.forEach((b, i) => add('conn_erp', 'bom_lines', `${b.bom_no}-${String(b.seq).padStart(2, '0')}`, { ...b, bom_line: `${b.bom_no}-${String(b.seq).padStart(2, '0')}` }))

  const financeMonthly = [
    { month: '2026-07', revenue: 3120000, material_cost: 1680000, labor_cost: 498000, energy_cost: 452000, other_cost: 302000, gross_profit: 190000, gross_margin: 6.1 },
    { month: '2026-08', revenue: 3280000, material_cost: 1740000, labor_cost: 501000, energy_cost: 478000, other_cost: 305000, gross_profit: 256000, gross_margin: 7.8 },
    { month: '2026-09', revenue: 3350000, material_cost: 1760000, labor_cost: 505000, energy_cost: 465000, other_cost: 308000, gross_profit: 312000, gross_margin: 9.3 },
    { month: '2026-10', revenue: 3480000, material_cost: 1790000, labor_cost: 512000, energy_cost: 472000, other_cost: 309000, gross_profit: 397000, gross_margin: 11.4 },
    { month: '2026-11', revenue: 3560000, material_cost: 1810000, labor_cost: 516000, energy_cost: 480000, other_cost: 311000, gross_profit: 443000, gross_margin: 12.4 },
    { month: '2026-12', revenue: 3680000, material_cost: 1840000, labor_cost: 520000, energy_cost: 486000, other_cost: 310000, gross_profit: 524000, gross_margin: 14.2 }
  ]
  financeMonthly.forEach((f) => add('conn_erp', 'finance_monthly', f.month, f))

  // ================= PLM =================
  const documents = [
    { doc_no: 'DWG-M101-00', title: 'M-101 磨机装配图', doc_type: '装配图', product: '立式磨机 M-101', version: 'v3.2', status: '受控', owner: '李设计', effective_date: '2026-03-01', file_ref: 'PLM/DWG-M101-00-v3.2.pdf', change_note: '更新主轴承标注与测点位置' },
    { doc_no: 'DWG-M101-01', title: '主轴承座零件图', doc_type: '零件图', product: '立式磨机 M-101', version: 'v3.2', status: '受控', owner: '李设计', effective_date: '2026-03-01', file_ref: 'PLM/DWG-M101-01-v3.2.pdf', change_note: '' },
    { doc_no: 'WI-SINTER-01', title: '烧结工序工艺卡', doc_type: '工艺卡', product: '烧结齿轮坯', version: 'v2.1', status: '受控', owner: '李文博', effective_date: '2026-01-01', file_ref: 'PLM/WI-SINTER-01-v2.1.pdf', change_note: '烧结温度 1130~1165℃' },
    { doc_no: 'WI-SINTER-02', title: '烧结冷却控制作业指导书', doc_type: '作业指导书', product: '烧结齿轮坯', version: 'v2.1', status: '受控', owner: '李文博', effective_date: '2026-01-01', file_ref: 'PLM/WI-SINTER-02-v2.1.pdf', change_note: '冷却速率 20~30℃/min' },
    { doc_no: 'STD-QC-018', title: '烧结齿轮坯检验规范', doc_type: '检验规范', product: '烧结齿轮坯', version: 'v1.8', status: '受控', owner: '陈思雨', effective_date: '2026-02-01', file_ref: 'PLM/STD-QC-018-v1.8.pdf', change_note: '裂纹不允许，AQL 0.65' },
    { doc_no: 'STD-MNT-009', title: 'M-101 设备维护手册', doc_type: '技术手册', product: '立式磨机 M-101', version: 'v3.2', status: '受控', owner: '张明远', effective_date: '2026-03-01', file_ref: 'PLM/STD-MNT-009-v3.2.pdf', change_note: '振动/温度阈值与润滑周期' },
    { doc_no: 'STD-SAFE-004', title: '高炉区域安全作业规程', doc_type: '安全规程', product: '全厂', version: 'v4.0', status: '受控', owner: 'EHS 安全部', effective_date: '2026-01-01', file_ref: 'PLM/STD-SAFE-004-v4.0.pdf', change_note: '' },
    { doc_no: 'DWG-P301-00', title: '液压机装配图', doc_type: '装配图', product: '液压缸毛坯', version: 'v2.4', status: '受控', owner: '王工', effective_date: '2026-05-10', file_ref: 'PLM/DWG-P301-00-v2.4.pdf', change_note: '' },
    { doc_no: 'DWG-K201-02', title: '回转窑冷却段改造图', doc_type: '零件图', product: '烧结齿轮坯', version: 'v1.0', status: '设计中', owner: '李设计', effective_date: '', file_ref: 'PLM/DWG-K201-02-v1.0-draft.pdf', change_note: 'ECO-2026-002 冷却风道布局优化' }
  ]
  documents.forEach((d) => add('conn_plm', 'documents', d.doc_no, d))

  const parts = [
    { part_no: 'PT-23244', name: '主轴承 23244CC/W33', material: 'GCr15SiMn', spec: 'φ220×400×144', weight_kg: 42.5, version: 'v3.2', lifecycle_stage: '量产', used_on: 'M-101', supplier_code: 'SUP-004' },
    { part_no: 'PT-23248', name: '主轴承 23248CC/W33', material: 'GCr15SiMn', spec: 'φ240×440×160', weight_kg: 52.8, version: 'v1.0', lifecycle_stage: '试制', used_on: 'M-101（升级件）', supplier_code: 'SUP-004' },
    { part_no: 'PT-2101', name: '磨机主电机 YRKK560-8', material: '铜/硅钢', spec: '1250 kW / 990 r/min', weight_kg: 1180, version: 'v3.2', lifecycle_stage: '量产', used_on: 'M-101', supplier_code: '—' },
    { part_no: 'PT-9001', name: '烧结齿轮坯', material: '20CrMo', spec: 'φ180×40', weight_kg: 5.6, version: 'v1.8', lifecycle_stage: '量产', used_on: '成品', supplier_code: '自产' },
    { part_no: 'PT-7301', name: '液压缸毛坯', material: '42CrMo', spec: 'φ120×210', weight_kg: 7.8, version: 'v1.2', lifecycle_stage: '量产', used_on: '成品', supplier_code: '自产' },
    { part_no: 'PT-2310', name: '磨辊辊套', material: 'ZG65Mn', spec: 'φ1600', weight_kg: 340, version: 'v3.0', lifecycle_stage: '量产', used_on: 'M-101', supplier_code: '—' },
    { part_no: 'PT-8801', name: '骨架油封 180×220×18', material: '丁腈橡胶', spec: '180×220×18', weight_kg: 0.25, version: 'v2.0', lifecycle_stage: '量产', used_on: 'M-101', supplier_code: 'SUP-006' },
    { part_no: 'PT-6601', name: '回转窑扬料板', material: '耐热钢', spec: '1200×400×20', weight_kg: 68, version: 'v1.4', lifecycle_stage: '量产', used_on: 'K-201', supplier_code: '—' }
  ]
  parts.forEach((p) => add('conn_plm', 'parts', p.part_no, p))

  const bomStructures = [
    { bom_line: 'EBOM-9001-10', parent_part: 'PT-9001', parent_name: '烧结齿轮坯', child_part: 'RM-0001', child_name: '烧结矿粉', qty: 32, unit: 'kg', find_no: 10, version: 'v1.8' },
    { bom_line: 'EBOM-9001-20', parent_part: 'PT-9001', parent_name: '烧结齿轮坯', child_part: 'RM-0002', child_name: '合金添加剂', qty: 0.5, unit: 'kg', find_no: 20, version: 'v1.8' },
    { bom_line: 'EBOM-9001-30', parent_part: 'PT-9001', parent_name: '烧结齿轮坯', child_part: 'RM-0004', child_name: '石墨润滑剂', qty: 0.1, unit: 'kg', find_no: 30, version: 'v1.8' },
    { bom_line: 'EBOM-9001-40', parent_part: 'PT-9001', parent_name: '烧结齿轮坯', child_part: 'PK-0001', child_name: '包装箱', qty: 0.067, unit: '个', find_no: 40, version: 'v1.8' },
    { bom_line: 'EBOM-7301-10', parent_part: 'PT-7301', parent_name: '液压缸毛坯', child_part: 'RM-0003', child_name: '合金钢棒料', qty: 1.0, unit: '件', find_no: 10, version: 'v1.2' },
    { bom_line: 'EBOM-7301-20', parent_part: 'PT-7301', parent_name: '液压缸毛坯', child_part: 'SP-0104', child_name: '骨架油封', qty: 0.2, unit: '件', find_no: 20, version: 'v1.2' },
    { bom_line: 'EBOM-M101-10', parent_part: 'MT-M101', parent_name: '立式磨机 M-101 总成', child_part: 'PT-23244', child_name: '主轴承 23244CC/W33', qty: 2, unit: '套', find_no: 10, version: 'v3.2' },
    { bom_line: 'EBOM-M101-20', parent_part: 'MT-M101', parent_name: '立式磨机 M-101 总成', child_part: 'PT-2310', child_name: '磨辊辊套', qty: 1, unit: '件', find_no: 20, version: 'v3.2' },
    { bom_line: 'EBOM-M101-30', parent_part: 'MT-M101', parent_name: '立式磨机 M-101 总成', child_part: 'PT-8801', child_name: '骨架油封 180×220×18', qty: 4, unit: '件', find_no: 30, version: 'v3.2' },
    { bom_line: 'EBOM-M101-40', parent_part: 'MT-M101', parent_name: '立式磨机 M-101 总成', child_part: 'PT-2101', child_name: '磨机主电机 YRKK560-8', qty: 1, unit: '台', find_no: 40, version: 'v3.2' }
  ]
  bomStructures.forEach((b) => add('conn_plm', 'bom_structures', b.bom_line, b))

  const ecos = [
    { eco_no: 'ECO-2026-001', title: '烧结齿轮坯检验规范升级（增加裂纹抽检条款）', affected_item: 'STD-QC-018', reason: '客诉与 8D 改进', impact_level: '中', requester: '陈思雨', status: '已实施', submitted_at: '2026-09-20', target_date: '2026-10-15', description: '增加表面裂纹 100% 目视+磁粉抽检要求' },
    { eco_no: 'ECO-2026-002', title: 'K-201 冷却段风道改造', affected_item: 'DWG-K201-02', reason: '提升冷却均匀性，降低裂纹风险', impact_level: '中', requester: '李设计', status: '审批中', submitted_at: '2026-12-20', target_date: '2027-02-10', description: '冷却段风道布局优化，预计施工 5 天' },
    { eco_no: 'ECO-2026-003', title: '烧结齿轮坯包装方式优化', affected_item: 'PK-0001', reason: '包材成本优化与运输防护', impact_level: '低', requester: '王工', status: '已批准', submitted_at: '2026-11-12', target_date: '2026-12-01', description: '托盘式纸箱改为加强型围板箱' },
    { eco_no: 'ECO-2026-004', title: 'M-101 主轴承升级为 23248CC/W33 并变更润滑脂', affected_item: 'PT-23244 → PT-23248', reason: '提升主轴承承载能力与使用寿命', impact_level: '高', requester: '张明远', status: '审批中', submitted_at: '2026-12-22', target_date: '2027-02-01', description: '变更主轴承型号与配套润滑脂牌号，需同步更新 BOM、备件库存与点检标准' },
    { eco_no: 'ECO-2026-005', title: 'M-101 润滑油水分报警阈值收紧', affected_item: 'STD-MNT-009', reason: '早期泄漏预警', impact_level: '中', requester: '张明远', status: '已批准', submitted_at: '2026-12-05', target_date: '2026-12-20', description: '油液水分预警阈值由 0.15% 收紧至 0.10%' },
    { eco_no: 'ECO-2026-006', title: '液压缸毛坯机加节拍优化', affected_item: 'WI-MACH-01', reason: '提升机加线产能', impact_level: '低', requester: '刘工', status: '已驳回', submitted_at: '2026-12-08', target_date: '2026-12-30', description: '刀具寿命未验证，需补充试验数据后重新提交' }
  ]
  ecos.forEach((e) => add('conn_plm', 'ecos', e.eco_no, e))

  const standards = [
    { std_no: 'GB/T 2828.1-2012', title: '计数抽样检验程序 第 1 部分：按接收质量限（AQL）检索的逐批检验抽样计划', category: '国标', issue_date: '2012-11-05', status: '现行', scope: '质量检验' },
    { std_no: 'ISO 22400-2:2014', title: '自动化系统与集成 制造运行管理关键性能指标 第 2 部分：定义与描述', category: '国际标准', issue_date: '2014-10-01', status: '现行', scope: '制造运营 KPI' },
    { std_no: 'GB/T 19001-2016', title: '质量管理体系 要求', category: '国标', issue_date: '2016-12-30', status: '现行', scope: '质量管理体系' },
    { std_no: 'JB/T 8468-2018', title: '锻钢件超声检测', category: '行标', issue_date: '2018-04-01', status: '现行', scope: '原材料检验' },
    { std_no: 'Q/HDZ 001-2026', title: '烧结齿轮坯企业内控标准', category: '企标', issue_date: '2026-01-10', status: '现行', scope: '烧结齿轮坯' }
  ]
  standards.forEach((s) => add('conn_plm', 'standards', s.std_no, s))

  const techParams = [
    { param_key: 'SINTER-TEMP', product: '烧结齿轮坯', process: '烧结', param: '烧结温度', spec_min: 1130, spec_max: 1165, unit: '℃', source_doc: 'WI-SINTER-01', version: 'v2.1' },
    { param_key: 'SINTER-COOL', product: '烧结齿轮坯', process: '冷却', param: '冷却速率', spec_min: 20, spec_max: 30, unit: '℃/min', source_doc: 'WI-SINTER-02', version: 'v2.1' },
    { param_key: 'SINTER-HOLD', product: '烧结齿轮坯', process: '烧结', param: '保温时间', spec_min: 40, spec_max: 50, unit: 'min', source_doc: 'WI-SINTER-01', version: 'v2.1' },
    { param_key: 'SINTER-CARBON', product: '烧结齿轮坯', process: '配料', param: '配碳量', spec_min: 4.2, spec_max: 4.6, unit: '%', source_doc: 'WI-SINTER-01', version: 'v2.1' },
    { param_key: 'M101-VIB', product: '立式磨机 M-101', process: '设备监测', param: '振动速度', spec_min: 0, spec_max: 4.5, unit: 'mm/s', source_doc: 'STD-MNT-009', version: 'v3.2' },
    { param_key: 'M101-TEMP', product: '立式磨机 M-101', process: '设备监测', param: '主轴承温度', spec_min: 0, spec_max: 75, unit: '℃', source_doc: 'STD-MNT-009', version: 'v3.2' },
    { param_key: 'M101-OIL', product: '立式磨机 M-101', process: '设备监测', param: '润滑油水分', spec_min: 0, spec_max: 0.1, unit: '%', source_doc: 'STD-MNT-009', version: 'v3.2' },
    { param_key: 'MACH-OD', product: '液压缸毛坯', process: '精车', param: '外径', spec_min: 179.8, spec_max: 180.2, unit: 'mm', source_doc: 'WI-MACH-01', version: 'v1.5' }
  ]
  techParams.forEach((p) => add('conn_plm', 'tech_parameters', p.param_key, p))

  // ================= QMS =================
  const inspections = [
    { inspect_no: 'IQC-20261226-01', inspect_type: '来料检验', batch_no: 'L20261225-03', item: '合金添加剂', sample_qty: 20, ok_qty: 20, ng_qty: 0, result: '合格', inspector: '检验员组', inspect_time: '2026-12-26 09:00', remark: '金川材料' },
    { inspect_no: 'IPQC-20261218-05', inspect_type: '过程检验', batch_no: 'B20261218', item: '烧结齿轮坯', sample_qty: 80, ok_qty: 62, ng_qty: 18, result: '不合格', inspector: '陈思雨', inspect_time: '2026-12-18 14:30', remark: '发现表面裂纹；关联 QF-20261218-03' },
    { inspect_no: 'FQC-20261228-01', inspect_type: '成品检验', batch_no: 'B20261228', item: '烧结齿轮坯', sample_qty: 50, ok_qty: 48, ng_qty: 2, result: '让步接收', inspector: '陈思雨', inspect_time: '2026-12-28 17:20', remark: '按 GB/T 2828.1 加严检验' },
    { inspect_no: 'IPQC-20261226-03', inspect_type: '过程检验', batch_no: 'B20261226', item: '烧结齿轮坯', sample_qty: 40, ok_qty: 39, ng_qty: 1, result: '合格', inspector: '陈思雨', inspect_time: '2026-12-26 17:30', remark: '' },
    { inspect_no: 'IQC-20261224-02', inspect_type: '来料检验', batch_no: 'L20261224-01', item: '合金钢棒料', sample_qty: 20, ok_qty: 20, ng_qty: 0, result: '合格', inspector: '检验员组', inspect_time: '2026-12-24 09:30', remark: '宝钢特材 42CrMo' },
    { inspect_no: 'FQC-20261226-02', inspect_type: '成品检验', batch_no: 'B20261226-08', item: '液压缸毛坯', sample_qty: 30, ok_qty: 30, ng_qty: 0, result: '合格', inspector: '检验员组', inspect_time: '2026-12-26 18:00', remark: '' },
    { inspect_no: 'OQC-20261227-01', inspect_type: '出货检验', batch_no: 'B20261217', item: '烧结齿轮坯', sample_qty: 30, ok_qty: 30, ng_qty: 0, result: '合格', inspector: '陈思雨', inspect_time: '2026-12-27 10:00', remark: '客户 华东重工装备' },
    { inspect_no: 'IPQC-20261210-01', inspect_type: '过程检验', batch_no: 'B20261210', item: '烧结齿轮坯', sample_qty: 30, ok_qty: 23, ng_qty: 7, result: '不合格', inspector: '陈思雨', inspect_time: '2026-12-10 11:20', remark: '外径超差；关联 QF-20261210-01' },
    { inspect_no: 'IPQC-20261205-02', inspect_type: '过程检验', batch_no: 'B20261205', item: '烧结齿轮坯', sample_qty: 30, ok_qty: 21, ng_qty: 9, result: '不合格', inspector: '陈思雨', inspect_time: '2026-12-05 15:10', remark: '表面划伤；关联 QF-20261205-02' },
    { inspect_no: 'OQC-20261228-02', inspect_type: '出货检验', batch_no: 'B20261224', item: '烧结齿轮坯', sample_qty: 30, ok_qty: 30, ng_qty: 0, result: '合格', inspector: '检验员组', inspect_time: '2026-12-28 09:00', remark: '客户 江淮传动科技' }
  ]
  inspections.forEach((i) => add('conn_qms', 'inspection_orders', i.inspect_no, i))

  rows(db, 'SELECT * FROM quality_defects').forEach((d) => {
    add('conn_qms', 'defects', d.code, { code: d.code, batch_no: d.batch_no, product: d.product, defect_type: d.defect_type, qty: d.qty, severity: d.severity, station: d.station, status: d.status, found_at: d.found_at, description: d.description })
  })
  add('conn_qms', 'defects', 'QF-20261228-01', { code: 'QF-20261228-01', batch_no: 'B20261228', product: '烧结齿轮坯', defect_type: '烧结裂纹', qty: 18, severity: '高', station: '烧结炉出口', status: '处理中', found_at: '2026-12-28 16:50', description: '抽检发现端面细小裂纹，批次待检隔离' })

  rows(db, 'SELECT * FROM customer_complaints').forEach((c) => add('conn_qms', 'complaints', c.code, { code: c.code, customer: c.customer, batch_no: c.batch_no, product: c.product, symptom: c.symptom, occurred_at: c.occurred_at, status: c.status, description: c.description }))

  const eightD = [
    { report_no: '8D-2026-0912', batch_no: 'B20260912', defect_type: '烧结裂纹', owner: '陈思雨', status: '已关闭', progress: 'D8 结案', opened_at: '2026-09-12', closed_at: '2026-09-28' },
    { report_no: '8D-2026-1210', batch_no: 'B20261210', defect_type: '尺寸超差', owner: '陈思雨', status: '已关闭', progress: 'D8 结案', opened_at: '2026-12-10', closed_at: '2026-12-16' },
    { report_no: '8D-2026-1205', batch_no: 'B20261205', defect_type: '划伤', owner: '陈思雨', status: '已关闭', progress: 'D8 结案', opened_at: '2026-12-05', closed_at: '2026-12-11' },
    { report_no: '8D-2026-1218', batch_no: 'B20261218', defect_type: '烧结裂纹', owner: '陈思雨', status: '进行中', progress: 'D4 根因确认', opened_at: '2026-12-18', closed_at: '' },
    { report_no: '8D-2026-1228', batch_no: 'B20261228', defect_type: '烧结裂纹', owner: '陈思雨', status: '进行中', progress: 'D2 问题描述', opened_at: '2026-12-28', closed_at: '' }
  ]
  eightD.forEach((e) => add('conn_qms', 'eight_d_reports', e.report_no, e))

  const capas = [
    { capa_no: 'CAPA-2025-031', source: '8D-2025-1105', issue: '来料水分偏高', action: '供应商整改与加严来料检验', owner: '陈思雨', due_date: '2026-01-15', status: '已关闭', verify_result: '供应商整改验证通过', linked_ref: '已关闭' },
    { capa_no: 'CAPA-2026-009', source: '8D-2026-1205', issue: '输送带侧板毛刺划伤', action: '打磨输送带侧板并增加防护条', owner: '赵磊', due_date: '2026-12-15', status: '已关闭', verify_result: '3 批次无划伤', linked_ref: 'B20261205' },
    { capa_no: 'CAPA-2026-012', source: '8D-2026-1210', issue: '精车外径超差', action: '刀具寿命计数校准至 1200 件并增加首件测量', owner: '刘洋', due_date: '2026-12-20', status: '已关闭', verify_result: '连续 5 批次合格', linked_ref: 'B20261210' },
    { capa_no: 'CAPA-2026-015', source: '内部审核', issue: '检验规程执行偏差', action: '增加检验记录双人复核', owner: '陈思雨', due_date: '2027-01-15', status: '执行中', verify_result: '待验证', linked_ref: 'NC-2026-03' },
    { capa_no: 'CAPA-2026-018', source: '8D-2026-1218', issue: '烧结裂纹批次围堵与参数收紧', action: '将烧结温度与冷却速率纳入 SPC 监控并设置偏离报警', owner: '李文博', due_date: '2027-01-10', status: '执行中', verify_result: '待验证', linked_ref: 'B20261218' },
    { capa_no: 'CAPA-2026-020', source: 'CC-2026-018', issue: '客户端早期裂纹', action: '启动批次 B20261218 库存冻结与追溯', owner: '陈思雨', due_date: '2026-12-31', status: '执行中', verify_result: '待验证', linked_ref: 'CC-2026-018' }
  ]
  capas.forEach((c) => add('conn_qms', 'capas', c.capa_no, c))

  const spc = [
    { control_no: 'SPC-SIN-TEMP', process: '烧结', parameter: '烧结温度', target: 1150, usl: 1165, lsl: 1130, sample_freq: '每 30 分钟', chart_type: 'Xbar-R', cpk: 1.28, status: '正常监测', owner: '李文博' },
    { control_no: 'SPC-SIN-COOL', process: '烧结', parameter: '冷却速率', target: 25, usl: 30, lsl: 20, sample_freq: '每 30 分钟', chart_type: 'Xbar-R', cpk: 0.92, status: '预警', owner: '李文博' },
    { control_no: 'SPC-SIN-HOLD', process: '烧结', parameter: '保温时间', target: 45, usl: 50, lsl: 40, sample_freq: '每批次', chart_type: 'I-MR', cpk: 1.45, status: '正常监测', owner: '李文博' },
    { control_no: 'SPC-MACH-OD', process: '机加', parameter: '外径 φ180', target: 180, usl: 180.2, lsl: 179.8, sample_freq: '每 2 小时', chart_type: 'Xbar-R', cpk: 1.36, status: '正常监测', owner: '刘洋' },
    { control_no: 'SPC-HT-HARD', process: '热处理', parameter: '硬度 HRC', target: 58, usl: 62, lsl: 54, sample_freq: '每炉', chart_type: 'Xbar-R', cpk: 1.21, status: '正常监测', owner: '李文博' }
  ]
  spc.forEach((s) => add('conn_qms', 'spc_controls', s.control_no, s))

  // ================= CMMS =================
  const equipmentRows = rows(db, 'SELECT * FROM equipment')
  const eqCodeById = {}
  equipmentRows.forEach((e) => { eqCodeById[e.id] = e.code })
  const eqExtra = {
    'M-101': { location: '一号喷煤线主厂房', custodian: '张明远', mtbf_hours: 2860, warranty_end: '2027-06-30' },
    'F-101': { location: '一号喷煤线风机房', custodian: '李海', mtbf_hours: 4120, warranty_end: '2027-06-30' },
    'H-301': { location: '炼铁高炉本体', custodian: '周涛', mtbf_hours: 7200, warranty_end: '2028-12-31' },
    'V-201': { location: '热风炉区域', custodian: '周涛', mtbf_hours: 5100, warranty_end: '2028-12-31' },
    'K-201': { location: '烧结主厂房', custodian: '赵磊', mtbf_hours: 2450, warranty_end: '2027-12-31' },
    'C-201': { location: '公辅空压站', custodian: '王建国', mtbf_hours: 3260, warranty_end: '2027-03-31' },
    'P-301': { location: '机加一线', custodian: '刘洋', mtbf_hours: 2980, warranty_end: '2027-09-30' }
  }
  equipmentRows.forEach((e) => {
    const extra = eqExtra[e.code] || { location: '-', custodian: '-', mtbf_hours: 0, warranty_end: '-' }
    const meta = parseJson(e.meta_json, {})
    add('conn_cmms', 'equipment', e.code, {
      code: e.code, name: e.name, type: e.type, line: e.line, location: extra.location, criticality: e.criticality, status: e.status,
      custodian: extra.custodian, mtbf_hours: extra.mtbf_hours, warranty_end: extra.warranty_end, manufacturer: e.code === 'M-101' ? '中信重工' : '—', model: meta.design_capacity || '—'
    })
  })

  rows(db, 'SELECT * FROM work_orders ORDER BY created_at ASC').forEach((w) => {
    const detail = parseJson(w.detail_json, {})
    add('conn_cmms', 'work_orders', w.code, {
      code: w.code, equipment_code: eqCodeById[w.equipment_id] || w.equipment_id, title: w.title, type: w.type, priority: w.priority, status: w.status, assignee: w.assignee, created_at: w.created_at, source_system: 'CMMS', note: detail.note || '', parts: detail.parts || []
    })
  })

  const cmmsInspections = [
    { record_no: 'INS-20261228-01', equipment_code: 'M-101', item: '振动检测', point: '主轴承 X 向', standard: '≤4.5 mm/s', value: '7.18 mm/s', result: '异常', inspector: '王建国', inspected_at: '2026-12-28 02:20', shift: '夜班', remark: '超过报警阈值 7.1 mm/s' },
    { record_no: 'INS-20261228-02', equipment_code: 'M-101', item: '轴承温度', point: '主轴承', standard: '≤75℃', value: '79.2℃', result: '异常', inspector: '王建国', inspected_at: '2026-12-28 02:20', shift: '夜班', remark: '超过预警阈值 4.2℃' },
    { record_no: 'INS-20261228-03', equipment_code: 'M-101', item: '油质检查', point: '润滑油站', standard: '水分 ≤0.1%', value: '0.16%', result: '异常', inspector: '张明远', inspected_at: '2026-12-28 08:10', shift: '白班', remark: '疑似密封泄漏，已取样送 LIMS' },
    { record_no: 'INS-20261228-04', equipment_code: 'F-101', item: '振动检测', point: '风机轴承', standard: '≤4.5 mm/s', value: '2.3 mm/s', result: '正常', inspector: '李海', inspected_at: '2026-12-28 08:20', shift: '白班', remark: '' },
    { record_no: 'INS-20261218-05', equipment_code: 'K-201', item: '工艺参数点检', point: '烧结一区', standard: '1130~1165℃', value: '1185℃', result: '异常', inspector: '赵磊', inspected_at: '2026-12-18 10:00', shift: '白班', remark: '超上限 20℃，批次 B20261218' },
    { record_no: 'INS-20261218-06', equipment_code: 'K-201', item: '冷却速率点检', point: '冷却段', standard: '20~30℃/min', value: '38℃/min', result: '异常', inspector: '赵磊', inspected_at: '2026-12-18 11:30', shift: '白班', remark: '超上限 8℃/min' },
    { record_no: 'INS-20261228-07', equipment_code: 'C-201', item: '排气温度', point: '空压机出口', standard: '≤95℃', value: '78℃', result: '正常', inspector: '王建国', inspected_at: '2026-12-28 08:40', shift: '白班', remark: '' },
    { record_no: 'INS-20261228-08', equipment_code: 'V-201', item: '动作试验', point: '热风阀', standard: '开关时间 ≤30s', value: '22s', result: '正常', inspector: '周涛', inspected_at: '2026-12-28 09:00', shift: '白班', remark: '' },
    { record_no: 'INS-20261227-09', equipment_code: 'P-301', item: '液压压力', point: '主油缸', standard: '16~22 MPa', value: '19.2 MPa', result: '正常', inspector: '刘洋', inspected_at: '2026-12-27 14:10', shift: '中班', remark: '' },
    { record_no: 'INS-20261227-10', equipment_code: 'H-301', item: '炉体温度', point: '炉缸侧壁', standard: '≤420℃', value: '356℃', result: '正常', inspector: '周涛', inspected_at: '2026-12-27 08:30', shift: '白班', remark: '' },
    { record_no: 'INS-20261226-11', equipment_code: 'M-101', item: '振动检测', point: '主轴承 X 向', standard: '≤4.5 mm/s', value: '4.1 mm/s', result: '正常', inspector: '王建国', inspected_at: '2026-12-26 02:10', shift: '夜班', remark: '接近预警值，持续关注' },
    { record_no: 'INS-20261225-12', equipment_code: 'K-201', item: '烧结温度点检', point: '烧结二区', standard: '1130~1165℃', value: '1152℃', result: '正常', inspector: '赵磊', inspected_at: '2026-12-25 10:20', shift: '白班', remark: '' }
  ]
  cmmsInspections.forEach((i) => add('conn_cmms', 'inspections', i.record_no, i))

  const plans = [
    { plan_no: 'MP-M101-01', equipment_code: 'M-101', task: '主轴承润滑脂补加', cycle: '每 720 运行小时', last_done: '2026-11-20', next_due: '2026-12-30', owner: '张明远', status: '即将到期' },
    { plan_no: 'MP-M101-02', equipment_code: 'M-101', task: '主轴承检查（振动/温度趋势）', cycle: '每季度', last_done: '2026-09-25', next_due: '2026-12-25', owner: '张明远', status: '已逾期' },
    { plan_no: 'MP-M101-03', equipment_code: 'M-101', task: '润滑油取样铁谱分析', cycle: '每季度', last_done: '2026-09-28', next_due: '2026-12-28', owner: '张明远', status: '已逾期' },
    { plan_no: 'MP-K201-01', equipment_code: 'K-201', task: '冷却段风门与风机检查', cycle: '每半年', last_done: '2026-07-10', next_due: '2027-01-10', owner: '赵磊', status: '正常' },
    { plan_no: 'MP-C201-01', equipment_code: 'C-201', task: '冷却器清洗与滤芯更换', cycle: '每 2000 小时', last_done: '2026-10-15', next_due: '2027-01-05', owner: '王建国', status: '正常' },
    { plan_no: 'MP-F101-01', equipment_code: 'F-101', task: '风机振动检测与联轴器检查', cycle: '每季度', last_done: '2026-11-18', next_due: '2027-02-18', owner: '李海', status: '正常' }
  ]
  plans.forEach((p) => add('conn_cmms', 'maintenance_plans', p.plan_no, p))

  const spareParts = [
    { part_code: 'SP-0101', name: '主轴承 23244CC/W33', spec: 'φ220×400×144', stock_qty: 3, safety_stock: 2, unit: '套', location: '备件库A-A-02-03', unit_price: 6800, supplier: '瓦轴集团', lead_time_days: 25, status: '正常' },
    { part_code: 'SP-0102', name: '主轴承 23248CC/W33', spec: 'φ240×440×160（升级件）', stock_qty: 0, safety_stock: 1, unit: '套', location: '备件库A-A-02-04', unit_price: 6980, supplier: '瓦轴集团', lead_time_days: 25, status: '缺货' },
    { part_code: 'SP-0103', name: '锂基润滑脂 NLGI 2 号', spec: '极压锂基脂', stock_qty: 48, safety_stock: 50, unit: 'kg', location: '备件库A-A-05-01', unit_price: 42, supplier: '长城润滑', lead_time_days: 5, status: '偏低' },
    { part_code: 'SP-0104', name: '骨架油封 180×220×18', spec: '双唇丁腈橡胶', stock_qty: 24, safety_stock: 20, unit: '件', location: '备件库A-A-03-02', unit_price: 65, supplier: '派克密封', lead_time_days: 7, status: '正常' },
    { part_code: 'SP-0201', name: '磨辊辊套', spec: 'ZG65Mn φ1600', stock_qty: 2, safety_stock: 1, unit: '件', location: '备件库A-B-01-01', unit_price: 28000, supplier: '中信重工', lead_time_days: 40, status: '正常' },
    { part_code: 'SP-0301', name: '扬料板', spec: '耐热钢 1200×400×20', stock_qty: 16, safety_stock: 12, unit: '件', location: '备件库A-C-02-02', unit_price: 1200, supplier: '江苏耐磨', lead_time_days: 15, status: '正常' },
    { part_code: 'SP-0401', name: '离心风机叶轮', spec: 'F-101 专用', stock_qty: 1, safety_stock: 1, unit: '件', location: '备件库A-B-03-01', unit_price: 18500, supplier: '金通风机', lead_time_days: 30, status: '正常' },
    { part_code: 'SP-0501', name: '空压机滤芯', spec: 'C-201 专用', stock_qty: 4, safety_stock: 6, unit: '件', location: '备件库A-D-01-01', unit_price: 320, supplier: '阿特拉斯', lead_time_days: 10, status: '偏低' }
  ]
  spareParts.forEach((s) => add('conn_cmms', 'spare_parts', s.part_code, s))

  const faults = [
    { fault_no: 'FL-2025-1108-01', equipment_code: 'M-101', fault_type: '轴承故障', symptom: '振动 7.4 mm/s、温度 82℃', root_cause: '主轴承外圈滚道剥落、润滑不良', occurred_at: '2025-11-08', downtime_min: 360, repair_hours: 6, status: '已修复', linked_work_order: '—' },
    { fault_no: 'FL-2026-0718-01', equipment_code: 'M-101', fault_type: '润滑故障', symptom: '回油温度偏高', root_cause: '润滑脂加注不足', occurred_at: '2026-07-18', downtime_min: 45, repair_hours: 1, status: '已修复', linked_work_order: '—' },
    { fault_no: 'FL-2026-1222-01', equipment_code: 'C-201', fault_type: '冷却系统', symptom: '排气温度升高', root_cause: '冷却水流量偏低', occurred_at: '2026-12-22', downtime_min: 50, repair_hours: 1.2, status: '已修复', linked_work_order: 'WO-2026-0155' },
    { fault_no: 'FL-2026-1203-01', equipment_code: 'K-201', fault_type: '工艺设备', symptom: '烧结温度波动 ±15℃', root_cause: '风量调节阀执行机构滞后', occurred_at: '2026-12-03', downtime_min: 45, repair_hours: 1.5, status: '已修复', linked_work_order: 'WO-2026-0151' },
    { fault_no: 'FL-2026-1115-02', equipment_code: 'F-101', fault_type: '电气故障', symptom: '电机电流波动', root_cause: '变频器参数漂移', occurred_at: '2026-11-15', downtime_min: 60, repair_hours: 2, status: '已修复', linked_work_order: '—' },
    { fault_no: 'FL-2026-1020-03', equipment_code: 'P-301', fault_type: '液压系统', symptom: '系统压力下降', root_cause: '液压油泄漏（油封老化）', occurred_at: '2026-10-20', downtime_min: 90, repair_hours: 3, status: '已修复', linked_work_order: '—' },
    { fault_no: 'FL-2026-0912-01', equipment_code: 'K-201', fault_type: '其他', symptom: '布料机跑偏', root_cause: '皮带张紧不足', occurred_at: '2026-09-12', downtime_min: 35, repair_hours: 1, status: '已修复', linked_work_order: '—' },
    { fault_no: 'FL-2025-1205-01', equipment_code: 'H-301', fault_type: '阀门故障', symptom: '热风阀动作缓慢', root_cause: '液压站压力不足', occurred_at: '2025-12-05', downtime_min: 75, repair_hours: 2.5, status: '已修复', linked_work_order: '—' }
  ]
  faults.forEach((x) => add('conn_cmms', 'fault_records', x.fault_no, x))

  const permits = [
    { permit_no: 'WP-20261228-01', type: '检修作业', work_content: 'M-101 主轴承检查与润滑（计划）', area: '一号喷煤线', applicant: '张明远', approver: '设备主管', valid_from: '2026-12-29 22:00', valid_to: '2026-12-30 02:00', status: '待审批', risk_level: '中', safety_measures: '停机挂牌上锁 LOTO、能量隔离、气体检测、专人监护' },
    { permit_no: 'WP-20261228-02', type: '受限空间', work_content: '高炉除尘器清灰', area: '三号高炉', applicant: '王建国', approver: '赵磊', valid_from: '2026-12-28 09:00', valid_to: '2026-12-28 12:00', status: '已关闭', risk_level: '高', safety_measures: '先通风、再检测、后作业，连续检测氧含量与 CO，专人监护' },
    { permit_no: 'WP-20261227-03', type: '动火作业', work_content: '喷煤管道焊补', area: '一号喷煤线', applicant: '李强', approver: '设备主管', valid_from: '2026-12-29 14:00', valid_to: '2026-12-29 16:00', status: '待审批', risk_level: '高', safety_measures: '清理半径 10 米可燃物、配备灭火器材、专人监护' },
    { permit_no: 'WP-20261226-04', type: '高处作业', work_content: '烧结平台照明维修', area: '烧结平台', applicant: '刘洋', approver: '赵磊', valid_from: '2026-12-26 10:00', valid_to: '2026-12-26 11:30', status: '已关闭', risk_level: '中', safety_measures: '安全带双钩、警示围栏、专人监护' },
    { permit_no: 'WP-20261220-05', type: '检修作业', work_content: 'K-201 风门执行机构检查', area: '烧结线', applicant: '赵磊', approver: '张明远', valid_from: '2026-12-23 08:00', valid_to: '2026-12-23 11:00', status: '已关闭', risk_level: '中', safety_measures: 'LOTO、能量隔离' }
  ]
  permits.forEach((p) => add('conn_cmms', 'permits', p.permit_no, p))

  rows(db, 'SELECT * FROM safety_hazards').forEach((h) => add('conn_cmms', 'hazards', h.id, { id: h.id, area: h.area, title: h.title, level: h.level, status: h.status, owner: h.owner, rectify_deadline: h.rectify_deadline, found_at: h.found_at, suggestion: h.suggestion, source: h.source }))

  // ================= LIMS =================
  const samples = [
    { sample_no: 'OIL-20261228-01', sample_type: '油液', source: 'M-101 主轴承润滑油', sampled_at: '2026-12-28 08:30', sampled_by: '张明远', priority: '加急', status: '已完成', test_items: '水分 / 铁谱 / 粘度 / 酸值' },
    { sample_no: 'OIL-20261227-02', sample_type: '油液', source: 'M-101 主轴承润滑油', sampled_at: '2026-12-27 09:10', sampled_by: '王建国', priority: '加急', status: '已完成', test_items: '水分 / 铁谱 / 粘度 / 酸值' },
    { sample_no: 'OIL-20261220-01', sample_type: '油液', source: 'C-201 空压机油', sampled_at: '2026-12-20 10:00', sampled_by: '王建国', priority: '常规', status: '已完成', test_items: '水分 / 铁谱 / 粘度 / 酸值' },
    { sample_no: 'MAT-20261226-01', sample_type: '原材料', source: '合金添加剂 L20261225-03', sampled_at: '2026-12-26 08:40', sampled_by: '检验员组', priority: '常规', status: '已完成', test_items: '成分' },
    { sample_no: 'MAT-20261224-01', sample_type: '原材料', source: '合金钢棒料 L20261224-01', sampled_at: '2026-12-24 09:00', sampled_by: '检验员组', priority: '常规', status: '已完成', test_items: '抗拉强度 / 硬度 / 成分' },
    { sample_no: 'FG-20261218-01', sample_type: '成品', source: '烧结齿轮坯 B20261218', sampled_at: '2026-12-18 15:00', sampled_by: '陈思雨', priority: '加急', status: '已完成', test_items: '抗拉强度 / 硬度 / 成分' },
    { sample_no: 'WAT-20261222-01', sample_type: '水质', source: '循环冷却水', sampled_at: '2026-12-22 15:20', sampled_by: '孙强', priority: '常规', status: '已完成', test_items: '浊度 / 电导率 / pH' },
    { sample_no: 'FG-20261210-01', sample_type: '成品', source: '烧结齿轮坯 B20261210', sampled_at: '2026-12-10 11:30', sampled_by: '陈思雨', priority: '常规', status: '已完成', test_items: '抗拉强度 / 硬度 / 成分' }
  ]
  samples.forEach((s) => add('conn_lims', 'samples', s.sample_no, s))

  const oilTests = [
    { test_no: 'OILT-20261228-01', sample_no: 'OIL-20261228-01', equipment_code: 'M-101', moisture_pct: 0.16, fe_ppm: 92, viscosity_40c: 146, acid_value: 1.48, result: '异常', conclusion: '水分超限（≤0.1%），铁磁性磨粒升高，提示润滑劣化或密封泄漏', tested_by: '王工（化验）', tested_at: '2026-12-28 10:20' },
    { test_no: 'OILT-20261227-02', sample_no: 'OIL-20261227-02', equipment_code: 'M-101', moisture_pct: 0.14, fe_ppm: 86, viscosity_40c: 144, acid_value: 1.42, result: '异常', conclusion: '水分与铁谱升高，建议停机检查', tested_by: '王工（化验）', tested_at: '2026-12-27 11:00' },
    { test_no: 'OILT-20261120-01', sample_no: 'OIL-20261120-01', equipment_code: 'M-101', moisture_pct: 0.04, fe_ppm: 22, viscosity_40c: 136, acid_value: 0.86, result: '正常', conclusion: '各项指标正常', tested_by: '王工（化验）', tested_at: '2026-11-20 14:30' },
    { test_no: 'OILT-20261022-01', sample_no: 'OIL-20261022-01', equipment_code: 'M-101', moisture_pct: 0.035, fe_ppm: 20, viscosity_40c: 138, acid_value: 0.82, result: '正常', conclusion: '各项指标正常', tested_by: '王工（化验）', tested_at: '2026-10-22 15:00' },
    { test_no: 'OILT-20261220-01', sample_no: 'OIL-20261220-01', equipment_code: 'C-201', moisture_pct: 0.03, fe_ppm: 18, viscosity_40c: 68, acid_value: 0.35, result: '正常', conclusion: '各项指标正常', tested_by: '王工（化验）', tested_at: '2026-12-20 14:10' },
    { test_no: 'OILT-20260920-01', sample_no: 'OIL-20260920-01', equipment_code: 'M-101', moisture_pct: 0.04, fe_ppm: 24, viscosity_40c: 137, acid_value: 0.85, result: '正常', conclusion: '各项指标正常', tested_by: '王工（化验）', tested_at: '2026-09-20 13:40' }
  ]
  oilTests.forEach((t) => add('conn_lims', 'oil_tests', t.test_no, t))

  const materialTests = [
    { test_no: 'MATT-20261226-01', sample_no: 'MAT-20261226-01', batch_no: 'L20261225-03', material: '合金添加剂', tensile_mpa: null, hardness_hrc: null, composition_ok: '是', result: '合格', tested_by: '赵工（化验）', tested_at: '2026-12-26 14:00' },
    { test_no: 'MATT-20261224-01', sample_no: 'MAT-20261224-01', batch_no: 'L20261224-01', material: '合金钢棒料 42CrMo', tensile_mpa: 980, hardness_hrc: 28.5, composition_ok: '是', result: '合格', tested_by: '赵工（化验）', tested_at: '2026-12-24 15:00' },
    { test_no: 'MATT-20261218-01', sample_no: 'FG-20261218-01', batch_no: 'B20261218', material: '烧结齿轮坯', tensile_mpa: 680, hardness_hrc: 56, composition_ok: '是', result: '合格', tested_by: '赵工（化验）', tested_at: '2026-12-18 17:10' },
    { test_no: 'MATT-20261210-01', sample_no: 'FG-20261210-01', batch_no: 'B20261210', material: '烧结齿轮坯', tensile_mpa: 690, hardness_hrc: 57, composition_ok: '是', result: '合格', tested_by: '赵工（化验）', tested_at: '2026-12-10 16:20' }
  ]
  materialTests.forEach((t) => add('conn_lims', 'material_tests', t.test_no, t))

  const instruments = [
    { code: 'EQ-LAB-01', name: '直读光谱仪', model: 'ARL 4460', location: '化验室', status: '正常', last_calibration: '2026-06-15', next_calibration: '2027-06-14', owner: '赵工' },
    { code: 'EQ-LAB-02', name: '油液颗粒计数仪', model: 'PAMAS S40', location: '油液室', status: '正常', last_calibration: '2026-08-01', next_calibration: '2027-07-31', owner: '王工' },
    { code: 'EQ-LAB-03', name: '万能材料试验机', model: 'UTM-100kN', location: '力学室', status: '正常', last_calibration: '2026-05-20', next_calibration: '2027-05-19', owner: '赵工' },
    { code: 'EQ-LAB-04', name: '洛氏硬度计', model: 'HR-150A', location: '力学室', status: '正常', last_calibration: '2026-07-10', next_calibration: '2027-07-09', owner: '赵工' },
    { code: 'EQ-LAB-05', name: '卡尔费休水分仪', model: 'KF-831', location: '油液室', status: '校准中', last_calibration: '2025-12-20', next_calibration: '2026-12-29', owner: '王工' }
  ]
  instruments.forEach((i) => add('conn_lims', 'instruments', i.code, i))

  // ================= 传感器时序派生：SCADA / OPC UA / TSDB / MQTT =================
  const sensorRows = rows(db, 'SELECT s.*, e.code AS equipment_code FROM sensors s LEFT JOIN equipment e ON e.id = s.equipment_id')
  const sensorEval = {}
  const tagRows = []
  for (const s of sensorRows) {
    const meta = parseJson(s.meta_json, {})
    const series = genSeries({
      seed: s.tag + s.id, points: 48,
      base: meta.base ?? (s.warn_high ? s.warn_high * 0.55 : 10),
      amplitude: meta.amplitude ?? 0.3, trendPerStep: meta.trendPerStep ?? 0, noise: meta.noise ?? 0.2,
      anomalyFrom: meta.anomalyFrom ?? null, anomalyDelta: meta.anomalyDelta ?? 0
    })
    const ev = evaluateSensorSeries(series, s)
    sensorEval[s.id] = { sensor: s, ev, series }
    const alarmState = ev.status === 'alarm' ? '报警' : ev.status === 'warning' ? '预警' : '正常'
    tagRows.push({ tag: s.tag, equipment_code: s.equipment_code, name: s.name, value: ev.lastValue, unit: s.unit, quality: 'good', alarm_state: alarmState, warn_high: s.warn_high, alarm_high: s.alarm_high, update_time: now, sensor_id: s.id })
  }
  tagRows.push({ tag: 'GT-CO-01', equipment_code: 'H-301', name: '高炉煤气区域 CO 浓度', value: 18, unit: 'ppm', quality: 'good', alarm_state: '正常', warn_high: 24, alarm_high: 50, update_time: now, sensor_id: '' })
  tagRows.push({ tag: 'GT-GAS-PRES', equipment_code: 'H-301', name: '高炉煤气管网压力', value: 8.2, unit: 'kPa', quality: 'good', alarm_state: '正常', warn_high: 6, alarm_high: 12, update_time: now, sensor_id: '' })
  tagRows.forEach((t) => add('conn_scada', 'tags', t.tag, t))

  rows(db, 'SELECT a.*, e.code AS equipment_code FROM alarms a LEFT JOIN equipment e ON e.id = a.equipment_id').forEach((a) => {
    add('conn_scada', 'alarms', a.code, { code: a.code, equipment_code: a.equipment_code || a.equipment_id, level: a.level, message: a.message, occurred_at: a.occurred_at, status: a.status, ack_by: a.ack_by || '', root_cause: a.root_cause || '' })
  })

  const scadaNodes = [
    { node: 'PLC-01', type: 'PLC', protocol: 'PROFINET', address: '192.168.10.11', status: '在线', cycle_ms: 500, points: 286, last_comm: now },
    { node: 'PLC-02', type: 'DCS', protocol: 'OPC UA', address: '192.168.10.12', status: '在线', cycle_ms: 1000, points: 412, last_comm: now },
    { node: 'RTU-01', type: 'RTU', protocol: 'Modbus TCP', address: '192.168.20.31', status: '在线', cycle_ms: 1000, points: 42, last_comm: now },
    { node: 'GW-EDGE-01', type: '边缘网关', protocol: 'OPC UA Server', address: 'opc.tcp://edge-gw.site1:4840', status: '在线', cycle_ms: 200, points: 512, last_comm: now },
    { node: 'PLC-03', type: 'PLC', protocol: 'S7', address: '192.168.10.14', status: '在线', cycle_ms: 500, points: 128, last_comm: now },
    { node: 'HIST-SRV', type: '历史站', protocol: 'OPC HDA', address: '192.168.10.50', status: '在线', cycle_ms: 1000, points: 1280, last_comm: now }
  ]
  scadaNodes.forEach((n) => add('conn_scada', 'nodes', n.node, n))

  // OPC UA nodes
  const opcNodes = []
  for (const t of tagRows) {
    const nodeId = `ns=2;s=${t.tag.replace(/-/g, '.')}`
    const row = { node_id: nodeId, browse_name: t.tag, display_name: t.name, data_type: 'Double', access: 'read', value: t.value, unit: t.unit, quality: 'Good', timestamp: now, description: `${t.equipment_code} ${t.name}` }
    opcNodes.push(row)
    add('conn_opcua', 'nodes', nodeId, row)
  }
  const extraOpc = [
    { node_id: 'ns=2;s=M101.RunState', browse_name: 'M101.RunState', display_name: '磨机运行状态', data_type: 'String', access: 'read', value: 'RUNNING', unit: '', quality: 'Good', timestamp: now, description: 'M-101 运行状态' },
    { node_id: 'ns=2;s=M101.Motor.Speed', browse_name: 'M101.Motor.Speed', display_name: '磨机主电机转速', data_type: 'Double', access: 'read', value: 990, unit: 'r/min', quality: 'Good', timestamp: now, description: '主电机额定 990 r/min' },
    { node_id: 'ns=2;s=K201.Cooling.FanFreq', browse_name: 'K201.Cooling.FanFreq', display_name: '烧结冷却风机频率', data_type: 'Double', access: 'read', value: 42.5, unit: 'Hz', quality: 'Good', timestamp: now, description: 'K-201 冷却段风机' },
    { node_id: 'ns=2;s=H301.Gas.CO', browse_name: 'H301.Gas.CO', display_name: '高炉煤气区域 CO', data_type: 'Double', access: 'read', value: 18, unit: 'ppm', quality: 'Good', timestamp: now, description: '煤气区域安全监测' }
  ]
  extraOpc.forEach((n) => {
    opcNodes.push(n)
    add('conn_opcua', 'nodes', n.node_id, n)
  })
  const opcSessions = [
    { session_id: 'SESS-001', client: '数智江海·工业工作台-数据采集', endpoint: 'opc.tcp://edge-gw.site1:4840', status: '活动', started_at: '2026-12-28 08:00', subscriptions: 4, security: 'Basic256Sha256 / Sign&Encrypt' },
    { session_id: 'SESS-002', client: 'SCADA 历史站', endpoint: 'opc.tcp://scada.site1:4840', status: '活动', started_at: '2026-12-27 00:00', subscriptions: 12, security: 'None（内网隔离）' },
    { session_id: 'SESS-003', client: '边缘网关诊断客户端', endpoint: 'opc.tcp://edge-gw.site1:4840', status: '空闲', started_at: '2026-12-29 07:30', subscriptions: 0, security: 'Basic256Sha256 / Sign' }
  ]
  opcSessions.forEach((s) => add('conn_opcua', 'sessions', s.session_id, s))
  const opcSubs = [
    { sub_id: 'SUB-101', session_id: 'SESS-001', node: 'ns=2;s=M101.VIB.X', interval_ms: 1000, status: '活动', last_notify: now },
    { sub_id: 'SUB-102', session_id: 'SESS-001', node: 'ns=2;s=M101.TEMP.BRG', interval_ms: 1000, status: '活动', last_notify: now },
    { sub_id: 'SUB-103', session_id: 'SESS-001', node: 'ns=2;s=M101.OIL.MOIST', interval_ms: 5000, status: '活动', last_notify: now },
    { sub_id: 'SUB-104', session_id: 'SESS-001', node: 'ns=2;s=H301.Gas.CO', interval_ms: 2000, status: '活动', last_notify: now }
  ]
  opcSubs.forEach((s) => add('conn_opcua', 'subscriptions', s.sub_id, s))

  // MQTT
  const mqttTopics = [
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', edge_node: 'SITE1/EDGE-01', device: 'M101', message_type: 'DDATA', qos: 1, retained: '否', message_count: 4823, last_message_at: now },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/F101', edge_node: 'SITE1/EDGE-01', device: 'F101', message_type: 'DDATA', qos: 1, retained: '否', message_count: 2410, last_message_at: now },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/K201', edge_node: 'SITE1/EDGE-01', device: 'K201', message_type: 'DDATA', qos: 1, retained: '否', message_count: 3160, last_message_at: now },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/C201', edge_node: 'SITE1/EDGE-01', device: 'C201', message_type: 'DDATA', qos: 0, retained: '否', message_count: 1580, last_message_at: now },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/H301', edge_node: 'SITE1/EDGE-01', device: 'H301', message_type: 'DDATA', qos: 1, retained: '否', message_count: 2260, last_message_at: now },
    { topic: 'spBv1.0/SITE1/DBIRTH/EDGE-01/M101', edge_node: 'SITE1/EDGE-01', device: 'M101', message_type: 'DBIRTH', qos: 1, retained: '是', message_count: 3, last_message_at: '2026-12-28 00:00' },
    { topic: 'spBv1.0/SITE1/NDATA/EDGE-01', edge_node: 'SITE1/EDGE-01', device: '—', message_type: 'NDATA', qos: 1, retained: '否', message_count: 860, last_message_at: now },
    { topic: 'spBv1.0/SITE1/STATE/EDGE-01', edge_node: 'SITE1/EDGE-01', device: '—', message_type: 'STATE', qos: 1, retained: '是', message_count: 6, last_message_at: '2026-12-28 00:00' },
    { topic: 'spBv1.0/SITE2/DDATA/EDGE-02/P301', edge_node: 'SITE2/EDGE-02', device: 'P301', message_type: 'DDATA', qos: 0, retained: '否', message_count: 920, last_message_at: now }
  ]
  mqttTopics.forEach((t) => add('conn_mqtt', 'topics', t.topic, t))
  const mqttMsgDefs = [
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', metric: 'M101/Vibration/X', unit: 'mm/s', tag: 'M101-VIB-X' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', metric: 'M101/Temperature/Brg', unit: '℃', tag: 'M101-TEMP-BRG' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', metric: 'M101/Oil/Moisture', unit: '%', tag: 'M101-OIL-MOIST' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', metric: 'M101/Current', unit: 'A', tag: 'M101-CURR' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/F101', metric: 'F101/Vibration', unit: 'mm/s', tag: 'F101-VIB' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/F101', metric: 'F101/Current', unit: 'A', tag: 'F101-CURR' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/K201', metric: 'K201/Temp/Zone1', unit: '℃', tag: 'K201-TEMP-Z1' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/K201', metric: 'K201/Temp/Zone2', unit: '℃', tag: 'K201-TEMP-Z2' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/C201', metric: 'C201/Pressure', unit: 'MPa', tag: 'C201-PRESS' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/H301', metric: 'H301/Gas/CO', unit: 'ppm', tag: 'GT-CO-01' },
    { topic: 'spBv1.0/SITE1/DDATA/EDGE-01/M101', metric: 'M101/Motor/Speed', unit: 'r/min', value: 990 },
    { topic: 'spBv1.0/SITE2/DDATA/EDGE-02/P301', metric: 'P301/Press/Hydraulic', unit: 'MPa', tag: 'P301-PRESS' }
  ]
  const tagMap = Object.fromEntries(tagRows.map((t) => [t.tag, t]))
  mqttMsgDefs.forEach((m, i) => {
    const t = tagMap[m.tag]
    const value = t ? t.value : m.value
    const ts = new Date(Date.parse('2026-12-29T09:00:00.000Z') - i * 7000).toISOString()
    add('conn_mqtt', 'messages', `MSG-20261229-${String(i + 1).padStart(3, '0')}`, { msg_id: `MSG-20261229-${String(i + 1).padStart(3, '0')}`, topic: m.topic, timestamp: ts, metric: m.metric, value, unit: m.unit, quality: 'good' })
  })
  const edgeNodes = [
    { node_id: 'EDGE-01', site: '苏州一号工厂', status: '在线', protocol: 'Sparkplug B 3.0', version: '3.0.0', devices: 5, last_birth: '2026-12-28 00:00', uptime_hours: 3820 },
    { node_id: 'EDGE-02', site: '苏州二号工厂', status: '在线', protocol: 'Sparkplug B 3.0', version: '3.0.0', devices: 2, last_birth: '2026-12-28 00:00', uptime_hours: 1975 },
    { node_id: 'EDGE-03', site: '公辅站', status: '在线', protocol: 'Sparkplug B 3.0', version: '3.0.0', devices: 2, last_birth: '2026-12-28 00:00', uptime_hours: 2640 },
    { node_id: 'EDGE-04', site: '备件库网关', status: '离线', protocol: 'Sparkplug B 3.0', version: '3.0.0', devices: 1, last_birth: '2026-12-25 06:20', uptime_hours: 0 }
  ]
  edgeNodes.forEach((e) => add('conn_mqtt', 'edge_nodes', e.node_id, e))

  // TSDB
  const tsMeasurements = []
  const tsStats = []
  for (const s of sensorRows) {
    const { ev, series, sensor } = sensorEval[s.id]
    const name = s.tag.replace(/-/g, '_').toLowerCase()
    const row = { name, equipment_code: s.equipment_code, field: 'value', unit: s.unit, sampling_interval_s: Math.max(1, Math.round(s.sampling_ms / 1000)), retention_days: 365, points: 1440 * 30, latest: ev.lastValue, updated_at: now }
    tsMeasurements.push(row)
    add('conn_tsdb', 'measurements', name, row)
    const slopeHour = round(ev.trend.slopePerStep * 2, 3)
    const stat = {
      measurement: name, sensor_name: `${s.name}（${s.tag}）`, window: '24h', min: ev.stats.min, max: ev.stats.max, avg: ev.stats.mean, latest: ev.lastValue, std: ev.stats.std, slope_per_hour: slopeHour,
      trend: ev.trend.rising ? '上升' : slopeHour < -0.01 ? '下降' : '平稳', anomaly: ev.status !== 'normal' || ev.trend.rising ? '是' : '否', updated_at: now
    }
    tsStats.push(stat)
    add('conn_tsdb', 'series_stats', name, stat)
  }
  rows(db, 'SELECT * FROM energy_records ORDER BY date DESC, line ASC, area ASC').forEach((r) => {
    const row = { date: r.date, line: r.line, area: r.area, kwh: r.kwh, baseline_kwh: r.baseline_kwh, deviation_pct: round(((r.kwh - r.baseline_kwh) / r.baseline_kwh) * 100, 2), saving_kwh: round(r.baseline_kwh - r.kwh, 1), remark: r.remark || '' }
    add('conn_tsdb', 'energy_series', `${r.date}|${r.line}|${r.area}`, row)
  })
  const templates = [
    { name: 'M-101 振动近 24 小时趋势', sql: "SELECT ts, value FROM m101_vib_x WHERE ts > NOW() - INTERVAL '24h' ORDER BY ts ASC", description: '近 24 小时 M-101 振动 X 向序列，阈值 4.5 / 7.1 mm/s' },
    { name: '近 24 小时异常测点', sql: 'SELECT tag, max(value) AS peak FROM tag_values GROUP BY tag HAVING peak > warn_high', description: '超过预警/报警阈值的测点清单' },
    { name: '近 10 天分线能耗对比', sql: 'SELECT date, line, sum(kwh) AS kwh, sum(baseline_kwh) AS baseline FROM energy_series GROUP BY date, line ORDER BY date DESC', description: '分线日用电 vs 基线，识别异常偏差' },
    { name: '批次过程参数回溯', sql: "SELECT batch_no, avg(value) FROM process_params WHERE batch_no = 'B20261218' GROUP BY batch_no", description: '按批次回溯烧结温度 / 冷却速率等过程参数' }
  ]
  templates.forEach((t) => add('conn_tsdb', 'query_templates', t.name, t))

  // ================= WMS =================
  const warehouses = [
    { code: 'WH-A', name: '备件库', type: '备件 / 辅料', location: '苏州一号工厂东区', capacity_pct: 0.62, manager: '王敏', status: '正常', zones: 4 },
    { code: 'WH-B', name: '原料库', type: '原材料', location: '苏州一号工厂北区', capacity_pct: 0.78, manager: '李强', status: '正常', zones: 6 },
    { code: 'WH-C', name: '成品库', type: '成品', location: '苏州一号工厂南区', capacity_pct: 0.54, manager: '张丽', status: '正常', zones: 4 }
  ]
  warehouses.forEach((w) => add('conn_wms', 'warehouses', w.code, w))

  const stockRows = [
    { sku: 'WH-A-SP-0101-01', material_code: 'SP-0101', name: '主轴承 23244CC/W33', batch_no: '—', qty: 3, unit: '套', location: 'A-02-03', warehouse: '备件库A', production_date: '—', expiry_date: '—', status: '正常', owner: '王敏' },
    { sku: 'WH-A-SP-0103-01', material_code: 'SP-0103', name: '锂基润滑脂 NLGI 2 号', batch_no: 'L20261209-01', qty: 48, unit: 'kg', location: 'A-05-01', warehouse: '备件库A', production_date: '2026-11-20', expiry_date: '2027-06-30', status: '正常', owner: '王敏' },
    { sku: 'WH-A-SP-0104-01', material_code: 'SP-0104', name: '骨架油封 180×220×18', batch_no: '—', qty: 24, unit: '件', location: 'A-03-02', warehouse: '备件库A', production_date: '—', expiry_date: '—', status: '正常', owner: '王敏' },
    { sku: 'WH-B-RM-0001-01', material_code: 'RM-0001', name: '烧结矿粉', batch_no: 'L20261226-01', qty: 38000, unit: 'kg', location: 'B-01-02', warehouse: '原料库B', production_date: '2026-12-26', expiry_date: '2027-03-26', status: '正常', owner: '李强' },
    { sku: 'WH-B-RM-0002-01', material_code: 'RM-0002', name: '合金添加剂', batch_no: 'L20261225-03', qty: 650, unit: 'kg', location: 'B-03-01', warehouse: '原料库B', production_date: '2026-12-24', expiry_date: '2027-06-24', status: '正常', owner: '李强' },
    { sku: 'WH-B-RM-0003-01', material_code: 'RM-0003', name: '合金钢棒料', batch_no: 'L20261224-01', qty: 200, unit: '件', location: 'B-04-01', warehouse: '原料库B', production_date: '2026-12-20', expiry_date: '—', status: '正常', owner: '李强' },
    { sku: 'WH-B-RM-0004-01', material_code: 'RM-0004', name: '石墨润滑剂', batch_no: 'L20261212-02', qty: 70, unit: 'kg', location: 'B-05-02', warehouse: '原料库B', production_date: '2026-11-10', expiry_date: '2027-05-10', status: '正常', owner: '李强' },
    { sku: 'WH-C-FG-1001-1218', material_code: 'FG-1001', name: '烧结齿轮坯', batch_no: 'B20261218', qty: 86, unit: '件', location: 'C-02-01', warehouse: '成品库C', production_date: '2026-12-18', expiry_date: '—', status: '冻结', owner: '张丽' },
    { sku: 'WH-C-FG-1001-1217', material_code: 'FG-1001', name: '烧结齿轮坯', batch_no: 'B20261217', qty: 310, unit: '件', location: 'C-01-03', warehouse: '成品库C', production_date: '2026-12-17', expiry_date: '—', status: '正常', owner: '张丽' },
    { sku: 'WH-C-FG-1001-1224', material_code: 'FG-1001', name: '烧结齿轮坯', batch_no: 'B20261224', qty: 420, unit: '件', location: 'C-03-01', warehouse: '成品库C', production_date: '2026-12-24', expiry_date: '—', status: '正常', owner: '张丽' },
    { sku: 'WH-C-FG-1002-1226', material_code: 'FG-1002', name: '液压缸毛坯', batch_no: 'B20261226-08', qty: 120, unit: '件', location: 'C-04-02', warehouse: '成品库C', production_date: '2026-12-26', expiry_date: '—', status: '正常', owner: '张丽' },
    { sku: 'WH-C-FG-1001-1228', material_code: 'FG-1001', name: '烧结齿轮坯', batch_no: 'B20261228', qty: 1180, unit: '件', location: 'C-02-02', warehouse: '成品库C', production_date: '2026-12-28', expiry_date: '—', status: '待检', owner: '张丽' }
  ]
  stockRows.forEach((s) => add('conn_wms', 'stock', s.sku, s))

  const inbound = [
    { inbound_no: 'IN-20261222-01', type: '采购入库', reference: 'PO-20261210-05', name: '合金添加剂', qty: 600, unit: 'kg', warehouse: '原料库B', location: 'B-03-01', status: '已完成', created_at: '2026-12-27 10:00', completed_at: '2026-12-27 11:20', operator: '李强' },
    { inbound_no: 'IN-20261224-02', type: '采购入库', reference: 'PO-20261218-06', name: '骨架油封 180×220×18', qty: 30, unit: '件', warehouse: '备件库A', location: 'A-03-02', status: '已完成', created_at: '2026-12-28 09:00', completed_at: '2026-12-28 09:40', operator: '王敏' },
    { inbound_no: 'IN-20261224-03', type: '采购入库', reference: 'PO-20261205-07', name: '锂基润滑脂 NLGI 2 号', qty: 60, unit: 'kg', warehouse: '备件库A', location: 'A-05-01', status: '已完成', created_at: '2026-12-09 10:00', completed_at: '2026-12-09 10:30', operator: '王敏' },
    { inbound_no: 'IN-20261225-04', type: '生产入库', reference: 'MO-20261225-06', name: '烧结齿轮坯', qty: 1080, unit: '件', warehouse: '成品库C', location: 'C-01-03', status: '已完成', created_at: '2026-12-25 17:30', completed_at: '2026-12-25 18:10', operator: '张丽' },
    { inbound_no: 'IN-20261228-05', type: '生产入库', reference: 'MO-20261228-01', name: '烧结齿轮坯', qty: 1180, unit: '件', warehouse: '成品库C', location: 'C-02-02', status: '质检中', created_at: '2026-12-28 17:30', completed_at: '', operator: '张丽' },
    { inbound_no: 'IN-20261229-06', type: '采购入库', reference: 'PO-20261226-01', name: '烧结矿粉', qty: 2000, unit: 'kg', warehouse: '原料库B', location: 'B-01-02', status: '待收货', created_at: '2026-12-28 16:00', completed_at: '', operator: '李强' }
  ]
  inbound.forEach((i) => add('conn_wms', 'inbound_orders', i.inbound_no, i))

  const outbound = [
    { outbound_no: 'OUT-20261228-01', type: '生产领料', reference: 'MO-20261228-01', name: '烧结矿粉', qty: 40000, unit: 'kg', warehouse: '原料库B', status: '已出库', created_at: '2026-12-28 07:30', operator: '李强' },
    { outbound_no: 'OUT-20261226-02', type: '销售出库', reference: 'SO-2026-018', name: '烧结齿轮坯（批次 B20261218 首批）', qty: 12, unit: '件', warehouse: '成品库C', status: '已出库', created_at: '2026-12-26 10:00', operator: '张丽' },
    { outbound_no: 'OUT-20261226-03', type: '销售出库', reference: 'SO-2026-015', name: '烧结齿轮坯', qty: 1100, unit: '件', warehouse: '成品库C', status: '已出库', created_at: '2026-12-26 14:00', operator: '张丽' },
    { outbound_no: 'OUT-20261226-04', type: '销售出库', reference: 'SO-2026-016', name: '液压缸毛坯', qty: 280, unit: '件', warehouse: '成品库C', status: '已出库', created_at: '2026-12-26 16:30', operator: '张丽' },
    { outbound_no: 'OUT-20261226-05', type: '维修领料', reference: 'WO-2026-0155', name: '空压机滤芯', qty: 2, unit: '件', warehouse: '备件库A', status: '已出库', created_at: '2026-12-26 09:20', operator: '王敏' },
    { outbound_no: 'OUT-20261227-06', type: '生产领料', reference: 'MO-20261227-05', name: '石墨润滑剂', qty: 50, unit: 'kg', warehouse: '原料库B', status: '缺货', created_at: '2026-12-27 08:00', operator: '李强' }
  ]
  outbound.forEach((o) => add('conn_wms', 'outbound_orders', o.outbound_no, o))

  const movements = [
    { move_no: 'MV-20261226-01', time: '2026-12-26 09:30', type: '入库', material: '烧结矿粉', qty: 40000, unit: 'kg', warehouse: '原料库B', reference: 'IN-20261226-02', operator: '李强', balance_after: 78000 },
    { move_no: 'MV-20261226-02', time: '2026-12-26 10:05', type: '出库', material: '烧结齿轮坯', qty: -12, unit: '件', warehouse: '成品库C', reference: 'OUT-20261226-02', operator: '张丽', balance_after: 86 },
    { move_no: 'MV-20261226-03', time: '2026-12-26 14:10', type: '出库', material: '烧结齿轮坯', qty: -1100, unit: '件', warehouse: '成品库C', reference: 'OUT-20261226-03', operator: '张丽', balance_after: 310 },
    { move_no: 'MV-20261227-04', time: '2026-12-27 10:00', type: '入库', material: '合金添加剂', qty: 600, unit: 'kg', warehouse: '原料库B', reference: 'IN-20261222-01', operator: '李强', balance_after: 650 },
    { move_no: 'MV-20261228-05', time: '2026-12-28 07:30', type: '出库', material: '烧结矿粉', qty: -40000, unit: 'kg', warehouse: '原料库B', reference: 'OUT-20261228-01', operator: '李强', balance_after: 38000 },
    { move_no: 'MV-20261228-06', time: '2026-12-28 09:00', type: '入库', material: '骨架油封', qty: 30, unit: '件', warehouse: '备件库A', reference: 'IN-20261224-02', operator: '王敏', balance_after: 24 },
    { move_no: 'MV-20261228-07', time: '2026-12-28 17:40', type: '入库', material: '烧结齿轮坯', qty: 1180, unit: '件', warehouse: '成品库C', reference: 'IN-20261228-05', operator: '张丽', balance_after: 1180 },
    { move_no: 'MV-20261225-08', time: '2026-12-25 18:10', type: '入库', material: '烧结齿轮坯', qty: 1080, unit: '件', warehouse: '成品库C', reference: 'IN-20261225-04', operator: '张丽', balance_after: 420 }
  ]
  movements.forEach((m) => add('conn_wms', 'stock_movements', m.move_no, m))

  return out
}
