import { rows, one, insertRow, nowIso, uid, toJson, parseJson } from '../db.js'
import { getResourceRows, getSystemCatalog } from './systemHub.js'
import { createApproval, HttpError } from './approvalService.js'
import { routeModel, recordModelUsage, estimateTokens, tryLlmEnhance } from './modelGateway.js'
import { calcTaskCost, round } from '../domain/kpi.js'
import { appendAudit } from './audit.js'
import { hydrateArtifact, hydrateApproval } from './serialize.js'
import { nextCapaNo } from './systemHub.js'

const R = (db, sys, res) => getResourceRows(db, sys, res)
const pickFields = (list, keys) =>
  (list || []).map((r) => {
    const o = {}
    for (const k of keys) if (r[k] !== undefined && r[k] !== null) o[k] = r[k]
    return o
  })

function buildEquipmentScenario({ db, step }) {
  const tags = R(db, 'conn_scada', 'tags').filter((t) => t.equipment_code === 'M-101')
  const vib = tags.find((t) => t.name === '振动 X 向') || tags[0]
  const temp = tags.find((t) => t.name === '轴承温度')
  const moist = tags.find((t) => t.name === '润滑油水分')
  const stats = R(db, 'conn_tsdb', 'series_stats')
  const vibStat = stats.find((s) => s.measurement === 'm101_vib_x')
  const tempStat = stats.find((s) => s.measurement === 'm101_temp_brg')
  const opc = R(db, 'conn_opcua', 'nodes').filter((n) => String(n.browse_name).startsWith('M101'))
  const oils = R(db, 'conn_lims', 'oil_tests')
    .filter((o) => o.equipment_code === 'M-101')
    .sort((a, b) => String(b.tested_at).localeCompare(String(a.tested_at)))
  const latestOil = oils[0]
  const plans = R(db, 'conn_cmms', 'maintenance_plans').filter((p) => p.equipment_code === 'M-101')
  const overduePlans = plans.filter((p) => /逾期|到期/.test(p.status))
  const parts = R(db, 'conn_cmms', 'spare_parts').filter((p) => ['SP-0101', 'SP-0103', 'SP-0104'].includes(p.part_code))
  const bearingPart = parts.find((p) => p.part_code === 'SP-0101')
  const inv = R(db, 'conn_erp', 'inventory').filter((i) => ['SP-0101', 'SP-0103', 'SP-0104', 'FG-1003'].includes(i.material_code))
  const bearingInv = inv.find((i) => i.material_code === 'SP-0101')
  const coalInv = inv.find((i) => i.material_code === 'FG-1003')
  const pos = R(db, 'conn_erp', 'purchase_orders').filter((p) => p.material_code === 'SP-0101')
  const wms = R(db, 'conn_wms', 'stock').filter((s) => ['SP-0101', 'SP-0103', 'SP-0104'].includes(s.material_code))
  const mesOrders = R(db, 'conn_mes', 'production_orders').filter((o) => o.line === '一号喷煤线' && o.status === '进行中')
  const order = mesOrders[0]
  const coalStock = Number(coalInv?.qty || 3200)

  const steps = [
    step('conn_scada', '读取 M-101 实时测点', "tags WHERE equipment_code = 'M-101'", pickFields(tags, ['tag', 'name', 'value', 'unit', 'alarm_state', 'alarm_high']),
      `${tags.length} 个测点，其中 ${tags.filter((t) => t.alarm_state !== '正常').length} 项报警/预警`,
      `振动 X 向 ${vib?.value} mm/s（报警阈值 ${vib?.alarm_high} mm/s，${vib?.alarm_state}）；轴承温度 ${temp?.value}℃（${temp?.alarm_state}）`),
    step('conn_tsdb', '查询 24 小时趋势统计', "series_stats WHERE measurement IN ('m101_vib_x','m101_temp_brg')", pickFields([vibStat, tempStat].filter(Boolean), ['measurement', 'sensor_name', 'min', 'max', 'avg', 'latest', 'slope_per_hour', 'trend', 'anomaly']),
      `振动均值 ${vibStat?.avg} mm/s、最新 ${vibStat?.latest} mm/s、斜率 ${vibStat?.slope_per_hour}/小时（${vibStat?.trend}）`,
      `振动趋势${vibStat?.trend}：24h 内由约 ${vibStat?.min} 升至 ${vibStat?.max} mm/s，超出报警阈值`),
    step('conn_opcua', '读取 OPC UA 地址空间节点', "READ nodes WHERE browse_name LIKE 'M101.%'", pickFields(opc.slice(0, 8), ['browse_name', 'display_name', 'data_type', 'value', 'unit', 'quality']),
      `${opc.length} 个 M101 节点，质量均为 Good；包含运行状态与主电机转速节点`,
      `M101.RunState=${opc.find((n) => n.browse_name === 'M101.RunState')?.value || 'RUNNING'}；主电机转速 990 r/min，设备处于带病运行`),
    step('conn_lims', '查询 M-101 油液化验结果', "oil_tests WHERE equipment_code = 'M-101' ORDER BY tested_at DESC", pickFields(oils, ['test_no', 'moisture_pct', 'fe_ppm', 'viscosity_40c', 'acid_value', 'result', 'tested_at']),
      `最近化验 ${latestOil?.result}：水分 ${latestOil?.moisture_pct}%（限值 0.1%），铁谱 ${latestOil?.fe_ppm} ppm，粘度 ${latestOil?.viscosity_40c} cSt`,
      `水分与铁谱连续升高，提示密封泄漏与轴承磨损（${latestOil?.conclusion || ''}）`),
    step('conn_cmms', '读取 M-101 维保计划与点检', "maintenance_plans WHERE equipment_code = 'M-101'", pickFields(plans, ['plan_no', 'task', 'cycle', 'last_done', 'next_due', 'owner', 'status']),
      `${plans.length} 项维保计划：${overduePlans.map((p) => p.plan_no).join('、')} 已逾期或即将到期`,
      `主轴承检查与油液取样计划均已逾期，本次检修可一并关闭`),
    step('conn_cmms', '查询 CMMS 备件库存', "spare_parts WHERE part_code IN ('SP-0101','SP-0103','SP-0104')", pickFields(parts, ['part_code', 'name', 'stock_qty', 'safety_stock', 'unit', 'location', 'status']),
      `主轴承 23244CC/W33 库存 ${bearingPart?.stock_qty} 套（安全库存 ${bearingPart?.safety_stock}），锂基润滑脂 48 kg（偏低），骨架油封 54 件`,
      `主轴承库存可满足本次检修，位于 ${bearingPart?.location}，无需紧急采购`),
    step('conn_erp', '核对 ERP 库存与采购在途', "inventory + purchase_orders WHERE material_code = 'SP-0101'", pickFields(inv, ['material_code', 'material_name', 'warehouse', 'qty', 'available_qty', 'safety_stock', 'status']),
      `ERP 主轴承可用 ${bearingInv?.available_qty} 套；煤粉成品库存 ${coalStock} t（可支撑约 ${round(coalStock / 2600 * 24, 1)} 小时）`,
      `采购在途 ${pos[0]?.po_no || '-'}：主轴承 ${pos[0]?.qty || 0} 套，预计 ${pos[0]?.promised_date || '-'} 到货，不影响本次检修`),
    step('conn_wms', '核对备件库位与账实', "stock WHERE material_code IN ('SP-0101','SP-0103','SP-0104')", pickFields(wms, ['sku', 'name', 'batch_no', 'qty', 'unit', 'location', 'warehouse', 'status']),
      `${wms.length} 项备件在备件库A，账实一致，主轴承库位 A-02-03`,
      `主轴承 ${wms.find((s) => s.material_code === 'SP-0101')?.qty ?? 0} 套可立即领用，领用后需在 ERP/WMS 登记`),
    step('conn_mes', '评估 MES 生产工单与排产影响', "production_orders WHERE line = '一号喷煤线' AND status = '进行中'", pickFields(mesOrders, ['order_no', 'product', 'plan_qty', 'done_qty', 'progress_pct', 'status', 'planned_end', 'customer']),
      `在制工单 ${order?.order_no}（${order?.product}）进度 ${order?.progress_pct}%，主设备 M-101`,
      `检修预计停机 4h，影响煤粉产量约 450 t；煤粉库存 ${coalStock} t 可支撑，建议安排在 22:00 后低负荷窗口`)
  ]

  const insights = [
    { level: 'risk', title: '报警级振动异常', text: `M-101 振动 X 向 ${vib?.value} mm/s 超过报警阈值 ${vib?.alarm_high} mm/s，结合温升与油液异常，主要根因为「轴承磨损 / 润滑不良」（置信度 82%）` },
    { level: 'warn', title: '油液化验异常', text: `润滑油水分 ${latestOil?.moisture_pct}%（限值 0.1%）、铁谱 ${latestOil?.fe_ppm} ppm，提示密封泄漏与轴承早期磨损，建议检修时同步更换骨架油封` },
    { level: 'ok', title: '备件可立即领用', text: `主轴承 23244CC/W33 库存 ${bearingPart?.stock_qty} 套（备件库A-${bearingPart?.location}，安全库存 ${bearingPart?.safety_stock}）；在途 ${pos[0]?.qty || 0} 套预计 ${pos[0]?.promised_date || '-'} 到货，不影响本次检修` },
    { level: 'info', title: '生产影响可控', text: `检修停机 4h 影响煤粉产量约 450 t；煤粉成品库存 ${coalStock} t、日耗约 2600 t，可支撑至检修结束；建议安排 22:00–02:00 低负荷窗口` },
    { level: 'warn', title: '维保计划已逾期', text: 'MP-M101-02 主轴承检查（应于 2026-12-25 完成）与 MP-M101-03 油液取样（应于 2026-12-28 完成）均已逾期，本次检修可一并关闭' }
  ]
  const recommendations = [
    '立即提交 M-101 主轴承检查与润滑处置工单草案，经设备主管审批后下发 CMMS',
    '领用主轴承 23244CC/W33 1 套、锂基润滑脂 NLGI 2 号、骨架油封 180×220×18 2 件（备件库A）',
    '检修须办理停机挂牌上锁（LOTO）与 WP-20261228-01 作业许可，同步安排煤粉低负荷检修窗口',
    '取油样送 LIMS 复核铁谱与水分；检修后连续跟踪振动与温度 48 小时',
    '本次关闭 MP-M101-02 / MP-M101-03，并按手册 6.1 条恢复 720 小时润滑周期'
  ]
  const summary = [
    '## M-101 振动异常跨系统综合调度结论',
    `**调度范围**：SCADA / TSDB / OPC UA / LIMS / CMMS / ERP / WMS / MES（8 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **故障判断**：M-101 振动 X 向 ${vib?.value} mm/s 超过报警阈值 ${vib?.alarm_high} mm/s，24 小时趋势${vibStat?.trend}（${vibStat?.min} → ${vibStat?.max} mm/s）；轴承温度 ${temp?.value}℃；油液水分 ${latestOil?.moisture_pct}%、铁谱 ${latestOil?.fe_ppm} ppm，加权结论为「轴承磨损 / 润滑不良」（置信度 82%）。`,
    `2. **资源准备**：主轴承 23244CC/W33 库存 ${bearingPart?.stock_qty} 套（备件库A-${bearingPart?.location}），安全库存 ${bearingPart?.safety_stock} 套，可立即领用；在途 ${pos[0]?.qty || 0} 套预计 ${pos[0]?.promised_date || '-'} 到货，不影响本次检修。`,
    `3. **生产影响**：在制工单 ${order?.order_no} 进度 ${order?.progress_pct}%；计划停机 4h 影响煤粉产量约 450 t，煤粉成品库存 ${coalStock} t 可支撑，建议安排在 22:00 后低负荷窗口。`,
    `4. **维保闭环**：MP-M101-02 / MP-M101-03 两项计划已逾期，本次检修一并关闭。`,
    '',
    '**建议**：立即提交 CMMS 维修工单草案进入人工审批，审批通过后将工单写入 CMMS 并返回回执。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_scada', 'conn_tsdb', 'conn_opcua', 'conn_lims', 'conn_cmms', 'conn_erp', 'conn_wms', 'conn_mes'],
    artifactTitle: 'M-101 振动异常跨系统综合调度报告',
    approvalDraft: {
      title: 'M-101 主轴承检查与润滑处置工单下发 CMMS（综合调度）',
      actionType: 'write_work_order',
      riskLevel: '低',
      approverRole: 'equipment',
      preview: {
        system: 'CMMS / EAM', action: '创建维修工单', method: 'POST /api/work-orders',
        fields: {
          equipment: 'M-101', title: '主轴承检查与润滑处置（综合调度）', type: '维修工单', priority: '高', estimatedHours: 4,
          parts: ['主轴承 23244CC/W33（备件库A-A-02-03，领用 1 套）', '锂基润滑脂 NLGI 2 号（库存 48kg，补加）', '骨架油封 180×220×18（更换 2 件）'],
          assigneeRole: '设备工程师'
        }
      },
      impact: {
        equipment: 'M-101 立式磨机', plannedDowntimeHours: 4,
        productionImpact: '一号喷煤线短时降负荷，影响煤粉产量约 450 t，煤粉成品库存可支撑',
        safetyImpact: '无安全联锁写操作；检修须执行 LOTO 并办理 WP-20261228-01 作业许可',
        reversible: '可作废', risks: ['停机窗口需与生产计划确认', '备件领用需确认库存并登记 ERP/WMS']
      }
    }
  }
}

function buildQualityScenario({ db, step }) {
  const nextCapa = nextCapaNo(db)
  const defects = R(db, 'conn_qms', 'defects').filter((d) => d.defect_type === '烧结裂纹')
  const target = defects.find((d) => d.batch_no === 'B20261218') || defects[0]
  const inspections = R(db, 'conn_qms', 'inspection_orders').filter((i) => i.batch_no === 'B20261218')
  const complaints = R(db, 'conn_qms', 'complaints').filter((c) => c.batch_no === 'B20261218')
  const capas = R(db, 'conn_qms', 'capas').filter((c) => c.linked_ref === 'B20261218' || /8D-2026-1218|CC-2026-018/.test(`${c.source} ${c.linked_ref}`))
  const eightD = R(db, 'conn_qms', 'eight_d_reports').find((e) => e.batch_no === 'B20261218')
  const reports = R(db, 'conn_mes', 'work_reports').filter((r) => r.order_no === 'MO-20261218-12')
  const batch = R(db, 'conn_mes', 'batches').find((b) => b.batch_no === 'B20261218')
  const matTests = R(db, 'conn_lims', 'material_tests').filter((t) => t.batch_no === 'B20261218')
  const params = R(db, 'conn_plm', 'tech_parameters').filter((p) => p.product === '烧结齿轮坯')
  const stock = R(db, 'conn_wms', 'stock').filter((s) => s.material_code === 'FG-1001')
  const frozen = stock.find((s) => s.batch_no === 'B20261218')
  const outs = R(db, 'conn_wms', 'outbound_orders').filter((o) => o.reference === 'SO-2026-018')
  const orders = R(db, 'conn_erp', 'sales_orders').filter((s) => s.customer === '华东重工装备')
  const cpk = R(db, 'conn_qms', 'spc_controls').find((s) => s.control_no === 'SPC-SIN-COOL')

  const steps = [
    step('conn_qms', '检索批次缺陷记录', "defects WHERE defect_type = '烧结裂纹'", pickFields(defects, ['code', 'batch_no', 'product', 'defect_type', 'qty', 'severity', 'station', 'status', 'found_at']),
      `检索到 ${defects.length} 条烧结裂纹缺陷记录（含历史同类 B20260912）`,
      `${target?.code}：批次 ${target?.batch_no} 烧结裂纹 ${target?.qty} 件（严重度 ${target?.severity}，工位 ${target?.station}）`),
    step('conn_qms', '查询检验单与客诉', "inspection_orders + complaints WHERE batch_no = 'B20261218'", pickFields(inspections, ['inspect_no', 'inspect_type', 'batch_no', 'item', 'sample_qty', 'ng_qty', 'result', 'inspector', 'inspect_time']),
      `批次 B20261218 检验单 ${inspections.length} 张（${inspections.map((i) => i.result).join('、')}）；客诉 ${complaints.length} 条`,
      `客诉 ${complaints[0]?.code || '—'}：${complaints[0]?.customer || '客户'}反馈「${complaints[0]?.symptom || '—'}」`),
    step('conn_qms', '跟踪 8D 与 CAPA 进度', "capas WHERE linked_ref = 'B20261218'", pickFields(capas, ['capa_no', 'source', 'issue', 'action', 'owner', 'due_date', 'status']),
      `关联 CAPA ${capas.length} 项：${capas.map((c) => `${c.capa_no} ${c.status}`).join('、')}`,
      `8D-2026-1218 当前处于「${eightD?.progress || 'D4 根因确认'}」，需质量经理推动关闭`),
    step('conn_mes', '追溯 MES 批次与工序报工', "work_reports WHERE order_no = 'MO-20261218-12'", pickFields(reports, ['report_no', 'process', 'equipment_code', 'operator', 'shift', 'qty_ok', 'qty_ng', 'status', 'start_time', 'note']),
      `批次 B20261218：产量 ${batch?.qty} 件、合格 ${batch?.good_qty} 件、FPY ${(batch?.fpy * 100).toFixed(1)}%；工序参数 烧结温度 ${batch?.params?.烧结温度}℃ / 冷却速率 ${batch?.params?.冷却速率}℃/min / 保温 ${batch?.params?.保温时间}min`,
      `烧结工序报工显示烧结温度 1185℃、冷却速率 38℃/min，均超出工艺窗口`),
    step('conn_lims', '核对成品与来料检测', "material_tests WHERE batch_no = 'B20261218'", pickFields(matTests, ['test_no', 'batch_no', 'material', 'tensile_mpa', 'hardness_hrc', 'composition_ok', 'result', 'tested_at']),
      `成品检测 ${matTests[0]?.result}：抗拉 ${matTests[0]?.tensile_mpa} MPa、硬度 ${matTests[0]?.hardness_hrc} HRC、成分合格`,
      'LIMS 结果显示材料性能与成分合格，排除原材料因素；IQC-20261226-01 合金添加剂来料检验合格'),
    step('conn_plm', '对照受控工艺参数标准', "tech_parameters WHERE product = '烧结齿轮坯'", pickFields(params, ['product', 'process', 'param', 'spec_min', 'spec_max', 'unit', 'source_doc', 'version']),
      `烧结齿轮坯受控工艺参数 ${params.length} 项（来源 WI-SINTER-01/02 v2.1）`,
      '烧结温度标准 1130~1165℃（实际 1185，超上限 20℃）；冷却速率标准 20~30℃/min（实际 38，超上限 8℃/min）'),
    step('conn_wms', '追溯成品库存与出货流向', "stock WHERE material_code = 'FG-1001'", pickFields(stock, ['sku', 'batch_no', 'qty', 'unit', 'location', 'warehouse', 'status']),
      `烧结齿轮坯成品库存 ${stock.length} 个批次共 ${stock.reduce((s, x) => s + Number(x.qty || 0), 0)} 件；批次 B20261218 库存 ${frozen?.qty} 件（${frozen?.location}，状态 ${frozen?.status}）`,
      `批次 B20261218 已向客户发出 ${outs[0]?.qty || 0} 件（${outs[0]?.outbound_no || '—'}，${outs[0]?.created_at || '—'}）`),
    step('conn_erp', '核对客户订单与交付影响', "sales_orders WHERE customer = '华东重工装备'", pickFields(orders, ['so_no', 'customer', 'product', 'qty', 'unit', 'due_date', 'status', 'priority', 'linked_order']),
      `华东重工装备在制/待交付订单 ${orders.length} 个；SO-2026-018 数量 ${orders.find((o) => o.so_no === 'SO-2026-018')?.qty} 件，交期 ${orders.find((o) => o.so_no === 'SO-2026-018')?.due_date}`,
      'SO-2026-018 已发首批 12 件，需立即通知客户并评估召回转序；同客户 SO-2026-017 需确认是否受同批次影响')
  ]

  const insights = [
    { level: 'risk', title: '根因定位：温度与冷却双超窗口', text: 'MES 过程参数显示烧结温度 1185℃（标准 1130~1165℃）与冷却速率 38℃/min（标准 20~30℃/min）同时超窗口，PLM 受控标准与 8D 分析一致；LIMS 成品力学性能与成分合格，排除材料因素' },
    { level: 'risk', title: '追溯范围：库存冻结与已发货 12 件', text: `WMS 批次 B20261218 成品库存 ${frozen?.qty} 件（${frozen?.location}，已冻结）；已向华东重工装备发出 ${outs[0]?.qty || 0} 件（${outs[0]?.outbound_no || '—'}），需通知客户并评估召回` },
    { level: 'warn', title: 'SPC 能力不足', text: `QMS 控制计划 SPC-SIN-COOL（冷却速率）Cpk 仅 ${cpk?.cpk ?? 0.92}，处于预警状态，需纳入在线监控并设置偏离报警` },
    { level: 'warn', title: '8D / CAPA 进行中', text: '8D-2026-1218 处于 D4 根因确认；CAPA-2026-018（参数收紧）与 CAPA-2026-020（库存冻结与追溯）执行中，需质量经理推动关闭' },
    { level: 'info', title: '历史同类问题', text: '历史 8D-2026-0912 同样因烧结温度 1182℃ 与冷却速率 37℃/min 导致裂纹，应横向展开至全部烧结线并验证措施有效性' }
  ]
  const recommendations = [
    '立即冻结批次 B20261218 剩余库存（86 件）并通知华东重工装备，质量经理评估已发 12 件的召回范围',
    '锁定烧结温度 1130~1165℃ 与冷却速率 20~30℃/min 控制窗口，纳入 SPC 在线监控并设置偏离报警',
    `在 QMS 新增 CAPA 纠正措施（综合调度建议 ${nextCapa}），经质量经理审批后写入 QMS`,
    '完成 8D-2026-1218 根因确认与 D5/D6 措施验证，连续跟踪 3 个批次并更新检验规范'
  ]
  const summary = [
    '## B20261218 烧结裂纹跨系统质量追溯结论',
    `**调度范围**：QMS / MES / LIMS / PLM / WMS / ERP（6 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **根因**：MES 过程参数 烧结温度 1185℃（超上限 20℃）+ 冷却速率 38℃/min（超上限 8℃/min），对照 PLM WI-SINTER-01/02 v2.1 标准及历史 8D-2026-0912 案例，判定为热应力裂纹根因；LIMS 成品检测合格，排除材料因素。`,
    `2. **追溯**：QMS 缺陷 ${target?.qty} 件、检验单 ${inspections[0]?.inspect_no} 不合格、客诉 ${complaints[0]?.code}；WMS 同批次库存 ${frozen?.qty} 件已冻结，另已发货 ${outs[0]?.qty || 0} 件至华东重工装备（SO-2026-018）。`,
    `3. **风险**：SPC-SIN-COOL Cpk 仅 ${cpk?.cpk ?? 0.92}（预警）；8D-2026-1218 仍处于 D4 阶段，CAPA-2026-018/020 执行中。`,
    '',
    '**建议**：冻结库存并通知客户 → 收紧工艺窗口并纳入 SPC → 在 QMS 新增 CAPA（需质量经理审批后写入）→ 完成 8D 并横向展开。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_qms', 'conn_mes', 'conn_lims', 'conn_plm', 'conn_wms', 'conn_erp'],
    artifactTitle: 'B20261218 烧结裂纹跨系统质量追溯报告',
    approvalDraft: {
      title: '新增 CAPA 纠正措施：B20261218 烧结裂纹参数收紧与库存冻结',
      actionType: 'write_qms_action',
      riskLevel: '中',
      approverRole: 'quality',
      preview: {
        system: 'QMS', action: '创建纠正措施 CAPA',
        fields: {
          resource: 'capas', capa_no: nextCapa, source: '综合调度 / 8D-2026-1218',
          issue: '批次 B20261218 烧结裂纹：烧结温度与冷却速率双超工艺窗口',
          action: '锁定烧结温度 1130~1165℃ 与冷却速率 20~30℃ 控制窗口，纳入 SPC 在线监控并设置偏离报警；冻结同批次库存并通知客户',
          owner: '李文博', due_date: '2027-01-15', status: '执行中', verify_result: '待验证', linked_ref: 'B20261218'
        }
      },
      impact: {
        system: 'QMS', batch: 'B20261218', note: '新增 CAPA 纠正措施单（不改变既有记录）；质量放行、隔离解除与召回决定仍须质量经理签署', reversible: '可关闭/修订'
      }
    }
  }
}

function buildKittingScenario({ db, step }) {
  const sales = R(db, 'conn_erp', 'sales_orders').filter((s) => s.status !== '已发货')
  const mesOrders = R(db, 'conn_mes', 'production_orders').filter((o) => ['待排产', '进行中'].includes(o.status))
  const inv = R(db, 'conn_erp', 'inventory').filter((i) => ['RM-0001', 'RM-0002', 'RM-0003', 'RM-0004', 'PK-0001'].includes(i.material_code))
  const pos = R(db, 'conn_erp', 'purchase_orders').filter((p) => ['在途', '延期', '已下单'].includes(p.status))
  const stock = R(db, 'conn_wms', 'stock').filter((s) => s.warehouse === '原料库B')
  const inbounds = R(db, 'conn_wms', 'inbound_orders').filter((i) => i.status !== '已完成')
  const inspections = R(db, 'conn_qms', 'inspection_orders').filter((i) => i.inspect_type === '来料检验')
  const riskOrder = sales.find((s) => s.so_no === 'SO-2026-020')
  const riskPo = pos.find((p) => p.po_no === 'PO-20261220-02')
  const riskyMo = mesOrders.find((o) => o.order_no === 'MO-20261230-03')

  const steps = [
    step('conn_erp', '读取未交付销售订单', "sales_orders WHERE status != '已发货'", pickFields(sales, ['so_no', 'customer', 'product', 'qty', 'unit', 'due_date', 'status', 'priority', 'linked_order']),
      `未交付订单 ${sales.length} 个，最近交期集中在 2026-12-30 至 2027-01-05`,
      `${riskOrder?.so_no}：${riskOrder?.customer} ${riskOrder?.product} ${riskOrder?.qty} ${riskOrder?.unit}，交期 ${riskOrder?.due_date}，状态 ${riskOrder?.status}`),
    step('conn_mes', '核对在制与待排产工单', "production_orders WHERE status IN ('待排产','进行中')", pickFields(mesOrders, ['order_no', 'product', 'line', 'plan_qty', 'done_qty', 'progress_pct', 'status', 'planned_start', 'customer', 'remark']),
      `在制/待排产工单 ${mesOrders.length} 个，其中待排产 ${mesOrders.filter((o) => o.status === '待排产').length} 个`,
      `${riskyMo?.order_no}：${riskyMo?.product} ${riskyMo?.plan_qty} 件待排产，${riskyMo?.remark || '缺料'}`),
    step('conn_erp', '核对原料与包材库存', "inventory WHERE material_code IN ('RM-0001','RM-0002','RM-0003','RM-0004','PK-0001')", pickFields(inv, ['material_code', 'material_name', 'warehouse', 'qty', 'available_qty', 'safety_stock', 'status']),
      `5 项关键物料中 ${inv.filter((i) => i.status !== '正常').length} 项低于安全库存`,
      `合金钢棒料可用 ${inv.find((i) => i.material_code === 'RM-0003')?.available_qty} 件（需求 500，缺口 300）；烧结矿粉可用 ${inv.find((i) => i.material_code === 'RM-0001')?.available_qty} kg（需求 40000，缺口 2000）`),
    step('conn_erp', '跟踪采购在途与交期', "purchase_orders WHERE status IN ('在途','延期')", pickFields(pos, ['po_no', 'supplier', 'material_name', 'qty', 'unit', 'promised_date', 'status', 'remark']),
      `在途/延期采购订单 ${pos.length} 个，其中延期 ${pos.filter((p) => p.status === '延期').length} 个`,
      `${riskPo?.po_no}：${riskPo?.material_name} ${riskPo?.qty} ${riskPo?.unit}，承诺交期 ${riskPo?.promised_date}，${riskPo?.remark || ''}`),
    step('conn_wms', '核对原料库账实库存', "stock WHERE warehouse = '原料库B'", pickFields(stock, ['sku', 'material_code', 'name', 'batch_no', 'qty', 'unit', 'location', 'status']),
      `原料库B 共 ${stock.length} 个批次，账实一致；合金钢棒料 ${stock.find((s) => s.material_code === 'RM-0003')?.qty} 件`,
      `烧结矿粉 ${stock.find((s) => s.material_code === 'RM-0001')?.qty} kg；石墨润滑剂 ${stock.find((s) => s.material_code === 'RM-0004')?.qty} kg`),
    step('conn_wms', '核对待入库单据', "inbound_orders WHERE status != '已完成'", pickFields(inbounds, ['inbound_no', 'type', 'reference', 'name', 'qty', 'unit', 'warehouse', 'status', 'created_at']),
      `待收货 ${inbounds.filter((i) => i.status === '待收货').length} 单、质检中 ${inbounds.filter((i) => i.status === '质检中').length} 单`,
      `${inbounds.find((i) => i.type === '采购入库')?.inbound_no || '—'}：烧结矿粉 2000 kg 待收货（对应 PO-20261226-01）`),
    step('conn_qms', '核查来料检验状态', "inspection_orders WHERE inspect_type = '来料检验'", pickFields(inspections, ['inspect_no', 'batch_no', 'item', 'sample_qty', 'ng_qty', 'result', 'inspector', 'inspect_time']),
      `来料检验 ${inspections.length} 单，全部合格，不构成齐套阻塞`,
      `合金添加剂（L20261225-03）与合金钢棒料（L20261224-01）均已检验合格`)
  ]

  const insights = [
    { level: 'risk', title: '高风险缺料：合金钢棒料缺口 300 件', text: `${riskyMo?.order_no}（${riskyMo?.product} ${riskyMo?.plan_qty} 件）缺合金钢棒料 300 件；PO-20261220-02 承诺交期 2027-01-04，较需求日期 2026-12-31 延迟 4 天，直接影响 ${riskOrder?.so_no}（${riskOrder?.customer}，${riskOrder?.qty} 件，交期 ${riskOrder?.due_date}）` },
    { level: 'warn', title: '中风险缺料：烧结矿粉缺口 2000 kg', text: 'MO-20261228-01 需求 40000 kg、可用 38000 kg，缺口 2000 kg；PO-20261226-01 预计 2026-12-31 到货，较交期 2026-12-30 晚 1 天，影响 SO-2026-017（华东重工装备）' },
    { level: 'warn', title: '石墨润滑剂缺料（高风险）', text: 'MO-20261227-05 需求 120 kg、库存 70 kg，缺口 50 kg；PO-20261222-03 承诺 2027-01-02 到货，较需求日期 2026-12-29 延迟 4 天，影响当前工单（进度 70%）' },
    { level: 'ok', title: '来料质量无阻塞', text: 'QMS 来料检验：合金添加剂（L20261225-03）与合金钢棒料（L20261224-01）均合格；烧结矿粉在途 2000 kg 已锁定' }
  ]
  const recommendations = [
    '针对 PO-20261220-02 联系宝钢特材确认加急发货，或申请跨厂调拨合金钢棒料 300 件优先保障 SO-2026-020',
    '评估替代料/调整排产：暂停低优先级 MO-20261231-04，将产能优先分配给 SO-2026-017 / SO-2026-020',
    '对 PO-20261226-01（烧结矿粉 2000 kg）与 PO-20261222-03（石墨润滑剂 50 kg）提前预约到货检验，压缩收货周期',
    '与销售同步 SO-2026-020 延期风险，必要时与徐工液压协商分批交付'
  ]
  const summary = [
    '## 本周订单齐套与交付风险综合调度结论',
    `**调度范围**：ERP / MES / WMS / QMS（4 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **高风险**：${riskyMo?.order_no}（${riskyMo?.product} ${riskyMo?.plan_qty} 件）缺合金钢棒料 300 件，预计 2027-01-04 到货，较需求日期延迟 4 天，影响 ${riskOrder?.so_no}（${riskOrder?.customer}，${riskOrder?.qty} 件，交期 ${riskOrder?.due_date}）。`,
    '2. **中风险**：MO-20261228-01 缺烧结矿粉 2000 kg（PO 预计 12-31 到货，延迟 1 天）；MO-20261227-05 缺石墨润滑剂 50 kg（PO 预计 2027-01-02 到货，较需求日期延迟 4 天）。',
    '3. **质量**：来料检验全部合格，齐套风险主要来自供应交期而非质量。',
    '',
    '**建议**：催交/调拨合金钢棒料 → 调整排产优先保障高优先级订单 → 提前预约到货检验 → 与销售同步延期风险。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_erp', 'conn_mes', 'conn_wms', 'conn_qms'],
    artifactTitle: '本周订单齐套与交付风险综合调度报告',
    approvalDraft: null
  }
}

function buildEnergyScenario({ db, step }) {
  const energy = R(db, 'conn_tsdb', 'energy_series')
  const abnormal = energy.filter((e) => Number(e.deviation_pct) >= 5).sort((a, b) => Number(b.deviation_pct) - Number(a.deviation_pct))
  const topAbnormal = abnormal[0]
  const scada = R(db, 'conn_scada', 'tags').filter((t) => t.equipment_code === 'C-201')
  const daily = R(db, 'conn_mes', 'daily_output').filter((d) => ['2026-12-23', '2026-12-26'].includes(d.date))
  const fin = R(db, 'conn_erp', 'finance_monthly').slice(-3).reverse()
  const decFin = fin[0]
  const plans = R(db, 'conn_cmms', 'maintenance_plans').filter((p) => p.equipment_code === 'C-201')
  const faults = R(db, 'conn_cmms', 'fault_records').filter((f) => f.equipment_code === 'C-201')
  const d26 = daily.find((d) => d.date === '2026-12-26')
  const d23 = daily.find((d) => d.date === '2026-12-23')

  const steps = [
    step('conn_tsdb', '查询分区域能耗基线与偏差', "energy_series WHERE abs(deviation_pct) >= 5 ORDER BY deviation_pct DESC", pickFields(abnormal, ['date', 'line', 'area', 'kwh', 'baseline_kwh', 'deviation_pct', 'saving_kwh', 'remark']),
      `近 10 天 40 条分区域用电记录中识别 ${abnormal.length} 条异常（偏差 ≥5%）`,
      `${topAbnormal?.date} ${topAbnormal?.line} ${topAbnormal?.area}：${topAbnormal?.kwh} kWh，较基线 ${topAbnormal?.baseline_kwh} kWh 偏高 ${topAbnormal?.deviation_pct}%`),
    step('conn_scada', '核查空压站设备实时状态', "tags WHERE equipment_code = 'C-201'", pickFields(scada, ['tag', 'name', 'value', 'unit', 'alarm_state', 'alarm_high']),
      `空压机 C-201 测点 ${scada.length} 个，全部正常`,
      `排气温度 ${scada.find((s) => s.name === '排气温度')?.value}℃、出口压力 ${scada.find((s) => s.name === '出口压力')?.value} MPa`),
    step('conn_mes', '对照 MES 日产出排除产量因素', "daily_output WHERE date IN ('2026-12-23','2026-12-26')", pickFields(daily, ['date', 'output_qty', 'oee', 'fpy', 'downtime_min']),
      `12-26 产量 ${d26?.output_qty} 件、OEE ${((d26?.oee || 0) * 100).toFixed(1)}%；12-23 产量 ${d23?.output_qty} 件`,
      `12-26 产量与 12-23 基本持平，空压站 +12% 用电无法由产量增长解释，重点排查泄漏与夜间加机`),
    step('conn_erp', '核算能源成本与收入占比', "finance_monthly ORDER BY month DESC LIMIT 3", pickFields(fin, ['month', 'revenue', 'energy_cost', 'material_cost', 'gross_profit', 'gross_margin']),
      `12 月能源成本 ${Number(decFin?.energy_cost || 0).toLocaleString('en-US')} 元，收入 ${Number(decFin?.revenue || 0).toLocaleString('en-US')} 元`,
      `能源成本占收入约 ${round((decFin?.energy_cost / decFin?.revenue) * 100, 1)}%，为第二大成本项，节能收益可量化`),
    step('conn_cmms', '核查空压站维保与故障记录', "maintenance_plans + fault_records WHERE equipment_code = 'C-201'", pickFields(plans, ['plan_no', 'equipment_code', 'task', 'cycle', 'last_done', 'next_due', 'owner', 'status']),
      `C-201 维保计划 ${plans.length} 项（下次到期 ${plans[0]?.next_due}）；历史故障 ${faults.length} 条`,
      `12-22 排气温度高故障已修复（根因：${faults[0]?.root_cause || '冷却水流量偏低'}）；建议提前执行冷却器清洗与滤芯更换`)
  ]

  const insights = [
    { level: 'risk', title: '空压站异常用电 +12%', text: `${topAbnormal?.date} ${topAbnormal?.line} ${topAbnormal?.area} 用电 ${topAbnormal?.kwh} kWh，较基线 ${topAbnormal?.baseline_kwh} kWh 偏高 ${topAbnormal?.deviation_pct}%（约 +${round((topAbnormal?.kwh || 0) - (topAbnormal?.baseline_kwh || 0), 1)} kWh），MES 产量未同步上升，疑似管路泄漏或夜班加开一台空压机` },
    { level: 'warn', title: '主抽风机高产日偏高需折算核实', text: '2026-12-23 烧结线主抽风机用电较基线偏高 9%（+1062 kWh），当日为高产日（对照 MES 日产出），需按单位产品能耗折算后再判定是否异常' },
    { level: 'warn', title: '空压站维保到期', text: `MP-C201-01 冷却器清洗与滤芯更换将于 ${plans[0]?.next_due} 到期；12-22 已发生一次排气温度高故障，建议提前执行` },
    { level: 'info', title: '能源成本占用高', text: `12 月能源成本 ${Number(decFin?.energy_cost || 0).toLocaleString('en-US')} 元，占收入 ${round((decFin?.energy_cost / decFin?.revenue) * 100, 1)}%；空压系统泄漏排查与变频评估可形成可量化的节电收益` }
  ]
  const recommendations = [
    '对空压站开展压缩空气管路泄漏排查（重点为夜班加机时段），预计可回收异常用电约 600 kWh/月',
    '对主抽风机按 MES 日产出折算单位产品能耗，区分高产与真实异常',
    '结合 ERP 能源成本数据推进错峰用电与空压机变频改造评估',
    '提前执行 C-201 冷却器清洗与滤芯更换（MP-C201-01）'
  ]
  const summary = [
    '## 高能耗异常跨系统综合调度结论',
    `**调度范围**：TSDB / SCADA / MES / ERP / CMMS（5 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **主要异常**：${topAbnormal?.date} ${topAbnormal?.line} ${topAbnormal?.area} 用电 ${topAbnormal?.kwh} kWh，较基线偏高 ${topAbnormal?.deviation_pct}%；同期 MES 产量未增长（12-26 产量 ${d26?.output_qty} 件），疑似压缩空气泄漏或夜间加开空压机，且当天 SCADA 设备测点均正常。`,
    '2. **次要项**：12-23 烧结线主抽风机偏高 9%，为高产日，需按单位产品能耗折算核实。',
    `3. **经济性**：12 月能源成本 ${Number(decFin?.energy_cost || 0).toLocaleString('en-US')} 元，占收入 ${round((decFin?.energy_cost / decFin?.revenue) * 100, 1)}%；C-201 维保计划 ${plans[0]?.next_due} 到期，12-22 已发生排气温度高故障。`,
    '',
    '**建议**：空压站管路泄漏排查 + 主抽风机单位能耗折算 + 错峰/变频评估 + 提前完成 C-201 维保。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_tsdb', 'conn_scada', 'conn_mes', 'conn_erp', 'conn_cmms'],
    artifactTitle: '高能耗异常跨系统综合调度分析报告',
    approvalDraft: null
  }
}

function buildChangeScenario({ db, step }) {
  const eco = R(db, 'conn_plm', 'ecos').find((e) => e.eco_no === 'ECO-2026-004')
  const oldPart = R(db, 'conn_plm', 'parts').find((p) => p.part_no === 'PT-23244')
  const newPart = R(db, 'conn_plm', 'parts').find((p) => p.part_no === 'PT-23248')
  const ebom = R(db, 'conn_plm', 'bom_structures').filter((b) => b.parent_part === 'MT-M101')
  const mats = R(db, 'conn_erp', 'materials').filter((m) => ['SP-0101', 'SP-0102'].includes(m.material_code))
  const inv = R(db, 'conn_erp', 'inventory').filter((i) => ['SP-0101', 'SP-0102'].includes(i.material_code))
  const pos = R(db, 'conn_erp', 'purchase_orders').filter((p) => p.material_code === 'SP-0101')
  const mesOrders = R(db, 'conn_mes', 'production_orders').filter((o) => o.line === '一号喷煤线' && o.status === '进行中')
  const spares = R(db, 'conn_cmms', 'spare_parts').filter((p) => ['SP-0101', 'SP-0102'].includes(p.part_code))
  const wms = R(db, 'conn_wms', 'stock').filter((s) => ['SP-0101', 'SP-0102'].includes(s.material_code))
  const newSpare = spares.find((s) => s.part_code === 'SP-0102')
  const oldInv = inv.find((i) => i.material_code === 'SP-0101')
  const newInv = inv.find((i) => i.material_code === 'SP-0102')
  const order = mesOrders[0]

  const steps = [
    step('conn_plm', '读取工程变更单 ECO-2026-004', "ecos WHERE eco_no = 'ECO-2026-004'", pickFields([eco].filter(Boolean), ['eco_no', 'title', 'affected_item', 'reason', 'impact_level', 'requester', 'status', 'submitted_at', 'target_date', 'description']),
      `ECO-2026-004：影响等级 ${eco?.impact_level}，状态 ${eco?.status}，目标实施 ${eco?.target_date}`,
      `${eco?.title}（${eco?.affected_item}）`),
    step('conn_plm', '核对新旧主轴承零件定义', "parts WHERE part_no IN ('PT-23244','PT-23248')", pickFields([oldPart, newPart].filter(Boolean), ['part_no', 'name', 'material', 'spec', 'weight_kg', 'version', 'lifecycle_stage', 'used_on']),
      `旧件 PT-23244 量产（库存件），新件 PT-23248 处于「${newPart?.lifecycle_stage}」阶段`,
      `新件规格 ${newPart?.spec}，较旧件重量增加 ${round((newPart?.weight_kg || 0) - (oldPart?.weight_kg || 0), 1)} kg`),
    step('conn_plm', '分析 M-101 总成 EBOM 受影响结构', "bom_structures WHERE parent_part = 'MT-M101'", pickFields(ebom, ['bom_line', 'parent_part', 'parent_name', 'child_part', 'child_name', 'qty', 'unit', 'version']),
      `M-101 总成 EBOM 共 ${ebom.length} 行，其中主轴承行（用量 2 套，版本 v3.2）需替换为 PT-23248 并升版`,
      `EBOM 主轴承行：${ebom.find((b) => b.child_part === 'PT-23244')?.child_name} × ${ebom.find((b) => b.child_part === 'PT-23244')?.qty} 套 → 需更新为 23248CC/W33`),
    step('conn_erp', '核对物料主数据与库存', "materials + inventory WHERE material_code IN ('SP-0101','SP-0102')", pickFields(inv, ['material_code', 'material_name', 'warehouse', 'qty', 'available_qty', 'safety_stock', 'status']),
      `旧件库存 ${oldInv?.qty} 套（安全库存 ${oldInv?.safety_stock}）；新件库存 ${newInv?.qty} 套（安全库存 ${newInv?.safety_stock}，状态 ${newInv?.status}）`,
      `标准成本：${mats.find((m) => m.material_code === 'SP-0101')?.standard_cost} → ${mats.find((m) => m.material_code === 'SP-0102')?.standard_cost} 元/套（+180 元，+2.6%）`),
    step('conn_erp', '核对在途采购订单', "purchase_orders WHERE material_code = 'SP-0101'", pickFields(pos, ['po_no', 'supplier', 'material_name', 'qty', 'unit', 'promised_date', 'status', 'remark']),
      `旧件在途采购：${pos[0]?.po_no || '—'} ${pos[0]?.qty || 0} 套（预计 ${pos[0]?.promised_date || '—'} 到货）`,
      '建议评估将旧件在途订单调整为升级件采购，避免旧件库存进一步积压'),
    step('conn_cmms', '核对 CMMS 备件与维保影响', "spare_parts WHERE part_code IN ('SP-0101','SP-0102')", pickFields(spares, ['part_code', 'name', 'spec', 'stock_qty', 'safety_stock', 'unit', 'location', 'lead_time_days', 'status']),
      `CMMS 备件：旧件 ${spares.find((s) => s.part_code === 'SP-0101')?.stock_qty} 套、新件 ${newSpare?.stock_qty} 套（${newSpare?.status}）`,
      `新件采购周期 ${newSpare?.lead_time_days} 天，须在 2027-01-05 前下单以确保 2027-02-01 实施前到货；同步更新 STD-MNT-009 润滑脂牌号与点检标准`),
    step('conn_mes', '评估 MES 在制工单影响', "production_orders WHERE line = '一号喷煤线' AND status = '进行中'", pickFields(mesOrders, ['order_no', 'product', 'line', 'plan_qty', 'done_qty', 'progress_pct', 'status', 'planned_end']),
      `一号喷煤线在制工单 ${mesOrders.length} 个：${order?.order_no} 进度 ${order?.progress_pct}%`,
      '建议切换窗口与 2027 年一季度定修同步，不影响当前在制工单'),
    step('conn_wms', '核对 WMS 备件库存', "stock WHERE material_code IN ('SP-0101','SP-0102')", pickFields(wms, ['sku', 'material_code', 'name', 'qty', 'unit', 'location', 'warehouse', 'status']),
      `备件库A 旧件库存 ${wms.find((s) => s.material_code === 'SP-0101')?.qty ?? 0} 套；新件未入库`,
      '旧件库存 3 套可继续作为过渡备件，需评估消耗或调拨计划')
  ]

  const insights = [
    { level: 'risk', title: '变更影响等级：高', text: 'ECO-2026-004 同时影响 PLM EBOM、ERP 物料/库存、CMMS 备件与维保标准；新轴承 23248CC/W33 处于试制阶段，ERP 与 CMMS 库存均为 0（安全库存 1 套）' },
    { level: 'warn', title: '采购与切换窗口', text: '新件采购周期 25 天，若 2027-02-01 实施需在 2027-01-05 前下单；旧件在途 PO-20261215-04（2 套，2027-01-03 到货）建议评估改为新件采购' },
    { level: 'warn', title: 'BOM 与标准同步', text: 'M-101 EBOM 主轴承行（PT-23244 × 2 套，版本 v3.2）需替换为 PT-23248 并升版；STD-MNT-009 润滑脂牌号、点检标准与备件清单需同步更新' },
    { level: 'info', title: '成本与生产影响', text: '单件成本 +180 元/套（6800 → 6980，+2.6%），每台 2 套；当前在制工单 MO-20261228-PM01（进度 88%）不受影响，建议与 2027 年一季度定修窗口对齐' }
  ]
  const recommendations = [
    'PLM：补充新轴承试装与寿命验证报告，更新 EBOM 主轴承行并升版 DWG-M101-00 / STD-MNT-009',
    'ERP：在 2027-01-05 前完成 SP-0102 采购，评估 PO-20261215-04 变更或取消',
    'CMMS：同步新件备件参数、润滑脂牌号与点检标准；WMS 评估旧件库存消耗/调拨',
    'MES/生产：将 ECO 生效日期与 2027 年一季度定修窗口对齐，确认切换当班作业指导'
  ]
  const summary = [
    '## ECO-2026-004 跨系统变更影响评估结论',
    `**调度范围**：PLM / ERP / CMMS / MES / WMS（5 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **变更内容**：${eco?.title}（${eco?.affected_item}，影响等级 ${eco?.impact_level}，目标实施 ${eco?.target_date}）。`,
    `2. **影响范围**：PLM EBOM 主轴承行（PT-23244 × 2 套，v3.2）需替换为 PT-23248 并升版；ERP 库存新件 0 套（安全库存 1）、旧件 3 套；CMMS 备件/润滑脂牌号/点检标准需同步；WMS 旧件库存 3 套需评估。`,
    `3. **供应与成本**：新件采购周期 25 天，建议 2027-01-05 前下单；旧件在途 PO-20261215-04 2 套建议转为新件采购；单件成本 +180 元/套（+2.6%）。`,
    `4. **生产**：在制工单 ${order?.order_no} 进度 ${order?.progress_pct}%，不受影响；建议与 2027 年一季度定修窗口对齐。`,
    '',
    '**建议**：PLM 补验证并升版 EBOM → ERP 提前采购 → CMMS/WMS 同步备件与标准 → 生产按定修窗口实施。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_plm', 'conn_erp', 'conn_cmms', 'conn_mes', 'conn_wms'],
    artifactTitle: 'ECO-2026-004 跨系统变更影响评估报告',
    approvalDraft: null
  }
}

function buildSafetyScenario({ db, step }) {
  const permits = R(db, 'conn_cmms', 'permits')
  const pendingPermits = permits.filter((p) => p.status === '待审批')
  const hazards = R(db, 'conn_cmms', 'hazards').filter((h) => h.status !== '已关闭')
  const highHazards = hazards.filter((h) => h.level === '高')
  const gasTags = R(db, 'conn_scada', 'tags').filter((t) => ['GT-CO-01', 'GT-GAS-PRES'].includes(t.tag))
  const plans = R(db, 'conn_cmms', 'maintenance_plans').filter((p) => p.equipment_code === 'M-101')
  const mesOrders = R(db, 'conn_mes', 'production_orders').filter((o) => o.line === '一号喷煤线' && o.status === '进行中')
  const docs = R(db, 'conn_plm', 'documents').filter((d) => ['STD-SAFE-004', 'STD-MNT-009'].includes(d.doc_no))
  const co = gasTags.find((t) => t.tag === 'GT-CO-01')
  const pres = gasTags.find((t) => t.tag === 'GT-GAS-PRES')
  const pressureText = pres && Number(pres.value) > Number(pres.warn_high)
    ? `管网压力 ${pres.value} kPa（预警阈值 ${pres.warn_high} kPa，偏高）`
    : `管网压力 ${pres?.value ?? '-'} kPa（正常）`
  const order = mesOrders[0]

  const steps = [
    step('conn_cmms', '查询待审批作业许可', "permits WHERE status = '待审批'", pickFields(pendingPermits, ['permit_no', 'type', 'work_content', 'area', 'applicant', 'approver', 'valid_from', 'risk_level', 'status']),
      `待审批作业许可 ${pendingPermits.length} 项，其中高风险 ${pendingPermits.filter((p) => p.risk_level === '高').length} 项（动火作业）`,
      `${pendingPermits.find((p) => p.permit_no === 'WP-20261228-01')?.permit_no}：M-101 主轴承检查与润滑（${pendingPermits.find((p) => p.permit_no === 'WP-20261228-01')?.status}）`),
    step('conn_cmms', '读取未关闭隐患台账', "hazards WHERE status != '已关闭'", pickFields(hazards, ['id', 'area', 'title', 'level', 'status', 'owner', 'rectify_deadline']),
      `未关闭隐患 ${hazards.length} 项（高风险 ${highHazards.length} 项）`,
      `高风险：${highHazards.map((h) => `${h.id} ${h.title}（期限 ${h.rectify_deadline}）`).join('；')}`),
    step('conn_scada', '读取煤气区域安全测点', "tags WHERE tag IN ('GT-CO-01','GT-GAS-PRES')", pickFields(gasTags, ['tag', 'name', 'value', 'unit', 'alarm_state', 'warn_high', 'alarm_high']),
      `煤气区域 CO 浓度 ${co?.value} ppm（预警 24 / 报警 50 ppm）；${pressureText}`,
      `作业前 30 分钟内需复测 CO，确保 <24 ppm 并携带便携式检测仪`),
    step('conn_cmms', '核对检修计划与作业内容', "maintenance_plans WHERE equipment_code = 'M-101'", pickFields(plans, ['plan_no', 'task', 'cycle', 'last_done', 'next_due', 'owner', 'status']),
      `M-101 检修相关计划 ${plans.length} 项（均已逾期/即将到期），需在本次作业中一并执行`,
      '作业前必须办理停机、断电、泄压降温与挂牌上锁（LOTO），确认能量隔离完成'),
    step('conn_mes', '评估检修窗口与生产影响', "production_orders WHERE line = '一号喷煤线' AND status = '进行中'", pickFields(mesOrders, ['order_no', 'product', 'plan_qty', 'done_qty', 'progress_pct', 'status', 'planned_end']),
      `在制工单 ${order?.order_no} 进度 ${order?.progress_pct}%；检修停机 4h 影响煤粉产量约 450 t`,
      '建议安排在 22:00–02:00 低负荷窗口，检修前完成班组安全交底'),
    step('conn_plm', '引用受控安全规程与设备手册', "documents WHERE doc_no IN ('STD-SAFE-004','STD-MNT-009')", pickFields(docs, ['doc_no', 'title', 'doc_type', 'version', 'status', 'owner', 'effective_date']),
      `引用受控规程 ${docs.length} 份：${docs.map((d) => `${d.doc_no} ${d.version}`).join('、')}`,
      '关键条款：STD-SAFE-004 5.1 受限空间（先通风再检测后作业）、5.2 动火作业许可、5.3 煤气区域两人同行 + CO 检测仪、5.4 一人一锁 LOTO')
  ]

  const insights = [
    { level: 'risk', title: '高风险隐患未闭环', text: `${highHazards.map((h) => `${h.id} ${h.title}`).join('；')}；其中 HZ-005 煤气区域 CO 报警仪故障须在 2026-12-29 前更换，作业前使用便携式检测仪加密巡检` },
    { level: 'warn', title: '动火作业未审批不得开工', text: 'WP-20261227-03（喷煤管道焊补，风险 高）待审批；须清理半径 10 米可燃物、配备灭火器材并设专人监护' },
    { level: 'warn', title: 'M-101 检修许可待审批', text: 'WP-20261228-01（M-101 主轴承检查与润滑，风险 中）待审批；需附 LOTO 能量隔离确认单，并按 STD-SAFE-004 5.4 执行一人一锁' },
    { level: 'info', title: '煤气与生产窗口', text: `SCADA 当前 CO 18 ppm（<24 ppm 正常）；作业前 30 分钟复测。检修建议安排 22:00–02:00 低负荷窗口，产量影响约 450 t，煤粉成品库存可支撑` },
    { level: 'ok', title: '规程依据受控', text: `引用 STD-SAFE-004 v4.0 与 STD-MNT-009 v3.2（均为受控版本），作业许可与安全措施必须现场确认` }
  ]
  const recommendations = [
    '立即推进 HZ-005 固定式 CO 报警仪更换（12-29 前完成），更换前煤气区域作业全程使用便携式 CO 检测仪并加密巡检',
    '在 CMMS 完成 WP-20261228-01（M-101 检修）与 WP-20261227-03（动火作业）审批，未审批不得开工',
    '检修前完成停机 LOTO、能量隔离确认单、班组安全交底，并落实一人一锁',
    '将检修窗口安排在 22:00–02:00 低负荷时段，同步跟踪煤粉库存与产量影响',
    '按 STD-SAFE-004 5.3 要求：进入煤气区域两人以上同行并佩戴便携式 CO 检测仪'
  ]
  const summary = [
    '## M-101 检修作业安全合规综合调度结论',
    `**调度范围**：CMMS / SCADA / MES / PLM（4 个系统，${steps.length} 次工具调用）。`,
    '',
    `1. **许可与隐患**：待审批作业许可 ${pendingPermits.length} 项（含动火作业 1 项、M-101 检修 1 项）；未关闭隐患 ${hazards.length} 项，其中高风险 ${highHazards.length} 项（HZ-005 CO 报警仪故障、HZ-002 皮带机防护罩缺失）。`,
    `2. **现场监测**：SCADA 高炉煤气区域 CO 浓度 ${co?.value} ppm（${Number(co?.value) >= Number(co?.warn_high) ? '超预警' : '正常'}），${pressureText}；作业前 30 分钟必须复测。`,
    `3. **作业约束**：M-101 主轴承检查/油液取样计划均已逾期；必须执行停机 LOTO 一人一锁、能量隔离确认，并引用 STD-SAFE-004 v4.0 与 STD-MNT-009 v3.2。`,
    `4. **生产窗口**：在制工单 ${order?.order_no} 进度 ${order?.progress_pct}%；建议 22:00–02:00 低负荷窗口检修，产量影响约 450 t，煤粉库存可支撑。`,
    '',
    '**建议**：先闭环高风险隐患并完成作业许可审批 → 执行 LOTO 与安全交底 → 按低负荷窗口安排检修。'
  ].join('\n')

  return {
    steps, insights, recommendations, summary,
    relatedSystems: ['conn_cmms', 'conn_scada', 'conn_mes', 'conn_plm'],
    artifactTitle: 'M-101 检修作业安全合规综合调度报告',
    approvalDraft: null
  }
}

export const DISPATCH_SCENARIOS = [
  {
    key: 'equipment_overhaul', title: 'M-101 振动异常综合调度', subtitle: '设备诊断 + 备件/采购 + 生产影响评估',
    description: '读取 SCADA 实时测点、TSDB 趋势、OPC UA 节点、LIMS 油液化验、CMMS 台账/维保/备件、ERP 库存/在途、WMS 库位与 MES 工单，形成检修处置方案并生成 CMMS 工单草案审批。',
    question: '请综合调度各业务系统，诊断 M-101 振动升高原因，确认备件与生产影响，并生成检修工单草案。',
    icon: 'tool', routeScenario: 'equipment', builder: buildEquipmentScenario, stepCount: 9,
    relatedSystems: ['conn_scada', 'conn_tsdb', 'conn_opcua', 'conn_lims', 'conn_cmms', 'conn_erp', 'conn_wms', 'conn_mes']
  },
  {
    key: 'quality_trace', title: 'B20261218 质量追溯', subtitle: '缺陷 + 批次参数 + 库存流向 + 客诉',
    description: '跨 QMS、MES、LIMS、PLM、WMS、ERP 追溯批次 B20261218 烧结裂纹缺陷根因、同批次库存与已发货流向、客户订单影响，并生成 QMS CAPA 草案审批。',
    question: '请追溯批次 B20261218 烧结裂纹问题，确认根因、库存与客户流向，并给出处置建议。',
    icon: 'safety', routeScenario: 'quality', builder: buildQualityScenario, stepCount: 8,
    relatedSystems: ['conn_qms', 'conn_mes', 'conn_lims', 'conn_plm', 'conn_wms', 'conn_erp']
  },
  {
    key: 'kitting_delivery', title: '订单齐套与交付风险', subtitle: '销售订单 + 工单 + 库存 + 采购在途',
    description: '组合 ERP 销售订单/库存/采购在途、MES 在制与待排产工单、WMS 原料库与待入库单、QMS 来料检验，评估本周订单齐套缺口与交付风险并给出跟单动作。',
    question: '请核查本周订单齐套与交付风险，列出缺口物料、受影响订单与跟单建议。',
    icon: 'kitting', routeScenario: 'kitting', builder: buildKittingScenario, stepCount: 7,
    relatedSystems: ['conn_erp', 'conn_mes', 'conn_wms', 'conn_qms']
  },
  {
    key: 'energy_ops', title: '高能耗异常综合调度', subtitle: '能耗基线 + 设备状态 + 产量 + 成本',
    description: '结合 TSDB 分区域能耗、SCADA 空压站测点、MES 日产出、ERP 月度能源成本与 CMMS 维保/故障记录，识别异常用电并给出可量化节能建议。',
    question: '请分析近 10 天高能耗异常，排除产量因素，评估能源成本与设备影响并给出节能建议。',
    icon: 'energy', routeScenario: 'energy', builder: buildEnergyScenario, stepCount: 5,
    relatedSystems: ['conn_tsdb', 'conn_scada', 'conn_mes', 'conn_erp', 'conn_cmms']
  },
  {
    key: 'change_impact', title: 'ECO 变更影响评估', subtitle: '工程变更 + BOM + 采购 + 备件 + 生产',
    description: '基于 PLM 工程变更 ECO-2026-004，评估 EBOM、物料库存、采购在途、CMMS 备件与维保标准、MES 工单与成本影响，形成跨系统实施建议。',
    question: '请评估 ECO-2026-004（M-101 主轴承升级）对 BOM、库存、采购、备件与生产的影响。',
    icon: 'design', routeScenario: 'design', builder: buildChangeScenario, stepCount: 8,
    relatedSystems: ['conn_plm', 'conn_erp', 'conn_cmms', 'conn_mes', 'conn_wms']
  },
  {
    key: 'safety_compliance', title: '检修作业安全合规调度', subtitle: '作业许可 + 隐患 + 煤气监测 + 生产窗口',
    description: '组合 CMMS 作业许可与隐患台账、SCADA 煤气区域 CO 测点、MES 在制工单与 PLM 受控安全规程，评估 M-101 检修作业的安全前置条件与建议窗口。',
    question: '请核查 M-101 检修作业的安全许可、隐患与煤气监测状态，评估作业条件与建议窗口。',
    icon: 'safetyApp', routeScenario: 'safety', builder: buildSafetyScenario, stepCount: 6,
    relatedSystems: ['conn_cmms', 'conn_scada', 'conn_mes', 'conn_plm']
  }
]

function hydrateRun(db, row) {
  if (!row) return null
  const artifactIds = parseJson(row.artifact_ids_json, [])
  const artifactRow = artifactIds[0] ? one(db, 'SELECT * FROM artifacts WHERE id = ?', artifactIds[0]) : null
  const approvalRow = row.approval_id ? one(db, 'SELECT * FROM approvals WHERE id = ?', row.approval_id) : null
  const creator = row.created_by ? one(db, 'SELECT name, role_name FROM users WHERE id = ?', row.created_by) : null
  return {
    id: row.id,
    code: row.code,
    scenarioKey: row.scenario_key,
    modelCode: row.model_code,
    modelName: row.model_name,
    status: row.status,
    title: row.title,
    question: row.question,
    steps: parseJson(row.steps_json, []),
    insights: parseJson(row.insights_json, []),
    summary: row.summary,
    recommendations: parseJson(row.recommendations_json, []),
    systems: parseJson(row.systems_json, []),
    artifactIds,
    artifact: artifactRow ? hydrateArtifact(artifactRow) : null,
    approvalId: row.approval_id || null,
    approval: approvalRow ? hydrateApproval(approvalRow) : null,
    metrics: parseJson(row.metrics_json, {}),
    createdBy: row.created_by,
    createdByName: creator?.name || row.created_by,
    createdByRole: creator?.role_name || '',
    createdAt: row.created_at
  }
}

export function listDispatchScenarios(db) {
  const catalog = Object.fromEntries(getSystemCatalog(db).map((s) => [s.id, s]))
  return DISPATCH_SCENARIOS.map((def) => {
    const { builder, ...rest } = def
    const route = routeModel(db, { scenarioKey: def.routeScenario, requestedCode: 'auto' })
    const systems = (def.relatedSystems || []).map((id) => ({
      id,
      name: catalog[id]?.name || id,
      code: catalog[id]?.code || id,
      color: catalog[id]?.color || '#2A80E9',
      protocol: catalog[id]?.protocol || ''
    }))
    return {
      ...rest,
      systems,
      recommendedModel: route.model ? { code: route.model.code, name: route.model.name, provider: route.model.provider, modelType: route.model.model_type, dataLevel: route.model.data_level, reason: route.reason } : null,
      hasApproval: ['equipment_overhaul', 'quality_trace'].includes(def.key)
    }
  })
}

function nextCode(db, prefix, dateStr) {
  const like = `${prefix}-${dateStr}-%`
  const codes = rows(db, 'SELECT code FROM dispatch_runs WHERE code LIKE ?', like).map((r) => Number(String(r.code).split('-')[2]) || 0)
  return `${prefix}-${dateStr}-${String(Math.max(0, ...codes) + 1).padStart(3, '0')}`
}

function makeStepBuilder(db) {
  const catalog = Object.fromEntries(getSystemCatalog(db).map((s) => [s.id, s]))
  let stepSeq = 0
  return (systemId, action, query, records, summary, highlight, total) => {
    stepSeq++
    const sys = catalog[systemId] || { name: systemId, code: systemId, color: '#2A80E9', protocol: '' }
    return {
      seq: stepSeq,
      system: systemId,
      systemName: sys.name,
      systemCode: sys.code,
      systemColor: sys.color,
      protocol: sys.protocol,
      action,
      query,
      records: records || [],
      total: total !== undefined ? total : (records || []).length,
      summary,
      highlight,
      durationMs: 32 + ((stepSeq * 19) % 47)
    }
  }
}

// 只读预览一个综合调度场景的结果（不写交付物 / 审批 / 调度历史），供跨系统问答工具调用
export function previewDispatch(db, scenarioKey) {
  const def = DISPATCH_SCENARIOS.find((s) => s.key === scenarioKey)
  if (!def) return null
  return { scenarioKey: def.key, title: def.title, ...def.builder({ db, step: makeStepBuilder(db) }) }
}

export async function runDispatch(db, { scenarioKey, modelCode = 'auto', question = null, actor }) {
  const def = DISPATCH_SCENARIOS.find((s) => s.key === scenarioKey)
  if (!def) throw new HttpError(404, '调度场景不存在')
  if (!actor) throw new HttpError(401, '请先登录（选择用户）')
  const catalog = Object.fromEntries(getSystemCatalog(db).map((s) => [s.id, s]))
  const step = makeStepBuilder(db)
  const start = Date.now()
  const result = def.builder({ db, step })
  const route = routeModel(db, { scenarioKey: def.routeScenario, requestedCode: modelCode })
  const model = route.model
  const q = String(question || def.question).trim()

  let summary = result.summary
  let provider = 'local'
  let llmNote = null
  if (model) {
    const enhanced = await tryLlmEnhance({
      system: '你是数智江海·工业工作台的跨系统调度解释层，只能基于给定事实概括，不得编造数据。',
      prompt: `请用不超过 150 字概括以下跨系统调度结论与首要行动：\n${result.summary.slice(0, 1800)}`,
      scenarioKey: def.key,
      db
    })
    if (enhanced) {
      llmNote = enhanced.trim()
      provider = 'openai-compatible+local'
      summary = `${summary}\n\n### 模型解读\n${llmNote}`
    }
  }

  const durationMs = result.steps.reduce((s, x) => s + (x.durationMs || 0), 0) + 120 + (Date.now() - start)
  const tokensIn = estimateTokens(q + def.description + result.steps.map((s) => `${s.action} ${s.summary}`).join(' '))
  const tokensOut = estimateTokens(summary)
  const totalTokens = recordModelUsage(db, model, tokensIn, tokensOut, actor?.site_id || null)
  const cost = calcTaskCost({
    tokensIn, tokensOut,
    inputPricePerK: model?.input_price || 0,
    outputPricePerK: model?.output_price || 0,
    toolCost: round(0.01 + result.steps.length * 0.008, 4),
    humanReviewCost: result.approvalDraft ? 0.06 : 0.02,
    amortization: 0.01
  })

  const ts = nowIso()
  const dateStr = ts.slice(0, 10).replace(/-/g, '')
  const runId = uid('dpr')
  const runCode = nextCode(db, 'DP', dateStr)

  // artifact
  const artSeq = (one(db, 'SELECT COUNT(*) AS c FROM artifacts')?.c || 0) + 1
  const artifactId = uid('art')
  const artifactCode = `ART-${dateStr}-${String(artSeq).padStart(3, '0')}`
  const recordCount = result.steps.reduce((s, x) => s + (x.total || 0), 0)
  insertRow(db, 'artifacts', {
    id: artifactId,
    code: artifactCode,
    task_id: null,
    type: 'dispatch_report',
    title: result.artifactTitle,
    format: 'markdown',
    content_json: toJson({
      dispatchCode: runCode,
      scenarioKey: def.key,
      scenarioTitle: def.title,
      question: q,
      summary,
      model: model ? { code: model.code, name: model.name, provider: model.provider, modelType: model.model_type, dataLevel: model.data_level, routeReason: route.reason } : null,
      provider,
      systems: result.relatedSystems.map((id) => ({ id, name: catalog[id]?.name || id, code: catalog[id]?.code || id, protocol: catalog[id]?.protocol || '' })),
      steps: result.steps,
      insights: result.insights,
      recommendations: result.recommendations,
      metrics: { tokensIn, tokensOut, totalTokens, durationMs, stepCount: result.steps.length, recordCount },
      generatedAt: ts,
      manualReview: ['调度结果基于各业务系统只读查询与确定性规则计算，写操作必须经人工审批', '请核对数据时效性与业务现场实际情况']
    }),
    status: '已生成',
    version: 1,
    signed_by: null,
    signed_at: null,
    archived: 0,
    created_at: ts,
    updated_at: ts
  })

  let approval = null
  if (result.approvalDraft) {
    const created = createApproval(db, {
      taskId: null,
      title: result.approvalDraft.title,
      actionType: result.approvalDraft.actionType,
      riskLevel: result.approvalDraft.riskLevel,
      preview: result.approvalDraft.preview,
      impact: result.approvalDraft.impact,
      requestedBy: actor.id,
      approverRole: result.approvalDraft.approverRole,
      idempotencyKey: `dispatch-${def.key}-${runCode}`,
      actor
    })
    approval = created.approval
  }

  const metrics = {
    tokensIn, tokensOut, totalTokens, cost: cost.total, durationMs, stepCount: result.steps.length,
    recordCount,
    systemCount: result.relatedSystems.length, confidence: def.key === 'equipment_overhaul' || def.key === 'quality_trace' ? 0.87 : 0.84,
    provider, routeReason: route.reason, dataLevel: model?.data_level || '', modelType: model?.model_type || ''
  }
  insertRow(db, 'dispatch_runs', {
    id: runId,
    code: runCode,
    scenario_key: def.key,
    model_code: model?.code || 'local',
    model_name: model?.name || '本地确定性引擎',
    status: 'succeeded',
    title: def.title,
    question: q,
    steps_json: toJson(result.steps),
    insights_json: toJson(result.insights),
    summary,
    recommendations_json: toJson(result.recommendations),
    systems_json: toJson(result.relatedSystems),
    artifact_ids_json: toJson([artifactId]),
    approval_id: approval?.id || null,
    metrics_json: toJson(metrics),
    created_by: actor.id,
    created_at: ts
  })

  appendAudit(db, {
    actor: { id: actor.id, name: actor.name, role: actor.role },
    action: 'dispatch.run',
    targetType: 'dispatch_run',
    targetId: runId,
    detail: { code: runCode, scenarioKey: def.key, modelCode: model?.code || 'local', systems: result.relatedSystems.length, artifact: artifactCode, approval: approval?.code || null, records: metrics.recordCount }
  })

  const row = one(db, 'SELECT * FROM dispatch_runs WHERE id = ?', runId)
  return hydrateRun(db, row)
}

export function getDispatchRuns(db, limit = 20) {
  const n = Number(limit)
  const lim = Number.isFinite(n) ? Math.max(1, Math.min(Math.floor(n), 100)) : 20
  return rows(db, 'SELECT * FROM dispatch_runs ORDER BY created_at DESC, rowid DESC LIMIT ?', lim).map((r) => {
    const hydrated = hydrateRun(db, r)
    return {
      id: hydrated.id, code: hydrated.code, scenarioKey: hydrated.scenarioKey, title: hydrated.title, question: hydrated.question,
      modelCode: hydrated.modelCode, modelName: hydrated.modelName, status: hydrated.status,
      summary: hydrated.summary, systems: hydrated.systems, metrics: hydrated.metrics,
      artifact: hydrated.artifact ? { id: hydrated.artifact.id, code: hydrated.artifact.code, title: hydrated.artifact.title, status: hydrated.artifact.status, type: hydrated.artifact.type } : null,
      approval: hydrated.approval ? { id: hydrated.approval.id, code: hydrated.approval.code, title: hydrated.approval.title, status: hydrated.approval.status, actionType: hydrated.approval.actionType, riskLevel: hydrated.approval.riskLevel } : null,
      createdBy: hydrated.createdBy, createdByName: hydrated.createdByName, createdAt: hydrated.createdAt,
      insightCount: hydrated.insights.length, stepCount: hydrated.steps.length
    }
  })
}

export function getDispatchRun(db, id) {
  const row = one(db, 'SELECT * FROM dispatch_runs WHERE id = ? OR code = ?', id, id)
  return row ? hydrateRun(db, row) : null
}
