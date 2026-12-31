import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, one, rows, parseJson, migrate } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { ensureSystemData, getResourceRows, getSystemCatalog } from '../server/src/services/systemHub.js'
import { analyzeKitting } from '../server/src/domain/kitting.js'
import { buildShiftReport } from '../server/src/domain/production.js'
import { previewDispatch } from '../server/src/services/dispatchService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

test('种子口径：B20261218 批次/缺陷/检验/报工/隔离库存/销售链路一致', () => {
  const db = seededDb()
  const batch = one(db, "SELECT * FROM batches WHERE batch_no = 'B20261218'")
  assert.equal(batch.qty, 1200)
  assert.equal(batch.fpy, 1182 / 1200)

  const mesBatch = getResourceRows(db, 'conn_mes', 'batches').find((b) => b.batch_no === 'B20261218')
  assert.equal(mesBatch.qty, 1200)
  assert.equal(mesBatch.good_qty, 1182)
  assert.equal(mesBatch.fpy, 0.985)
  assert.equal(mesBatch.quality_status, '待处置（隔离）')

  const mismatch = getResourceRows(db, 'conn_mes', 'batches').filter((b) => b.good_qty !== Math.round(b.qty * b.fpy))
  assert.deepEqual(mismatch, [])

  const defect = one(db, "SELECT * FROM quality_defects WHERE code = 'QF-20261218-03'")
  assert.equal(defect.qty, 18)
  assert.match(defect.description, /86 件/)
  assert.doesNotMatch(defect.description, /860/)

  const inp = getResourceRows(db, 'conn_qms', 'inspection_orders').find((i) => i.inspect_no === 'IPQC-20261218-05')
  assert.deepEqual([inp.sample_qty, inp.ok_qty, inp.ng_qty], [80, 62, 18])

  const report = getResourceRows(db, 'conn_mes', 'work_reports').find((r) => r.report_no === 'RP-20261218-015')
  assert.deepEqual([report.qty_ok, report.qty_ng], [1182, 18])

  const frozen = getResourceRows(db, 'conn_wms', 'stock').find((s) => s.batch_no === 'B20261218')
  assert.equal(frozen.qty, 86)
  assert.equal(frozen.status, '冻结')

  const art8d = parseJson(one(db, "SELECT content_json FROM artifacts WHERE id = 'art-8d-001'").content_json)
  assert.match(art8d.eightD.d2.content, /86 件/)
  assert.doesNotMatch(JSON.stringify(art8d), /860/)
  assert.match(art8d.summary, /98\.5%/)

  const ap2 = one(db, "SELECT * FROM approvals WHERE id = 'ap-002'")
  assert.match(ap2.title, /B20261205/)
  assert.equal(parseJson(ap2.impact_json, {}).qty, 9)

  const qPrev = previewDispatch(db, 'quality_trace')
  const mesStep = qPrev.steps.find((s) => s.action.includes('追溯 MES'))
  assert.match(mesStep.summary, /合格 1182 件/)
  assert.match(mesStep.summary, /FPY 98\.5%/)
  assert.match(qPrev.summary, /库存 86 件已冻结/)
})

test('种子口径：齐套 material_kits 与 ERP/WMS/采购在途一致', () => {
  const db = seededDb()
  const items = rows(db, 'SELECT * FROM material_kits').map((m) => ({ ...m, kits_json: parseJson(m.kits_json, []) }))
  const res = analyzeKitting({ items })
  assert.equal(res.metrics.total, items.length)
  assert.equal(res.metrics.shortage, res.rows.filter((r) => r.status === '缺料').length)
  assert.equal(res.metrics.kitted, res.rows.filter((r) => r.status === '齐套').length)
  assert.equal(res.metrics.highRisk, res.rows.filter((r) => r.risk === '高').length)
  assert.equal(res.rows.length, res.rows.filter((r) => r.status === (r.shortages.length ? '缺料' : '齐套')).length)

  const mk1 = res.rows.find((r) => r.id === 'mk-1')
  const mk1Powder = mk1.kits.find((k) => k.material === '烧结矿粉')
  assert.deepEqual([mk1Powder.required, mk1Powder.available, mk1Powder.shortage], [40000, 38000, 2000])
  assert.equal(mk1Powder.eta, '2026-12-31')
  assert.equal(mk1Powder.delayDays, 1)

  const mk2 = res.rows.find((r) => r.id === 'mk-2')
  const mk2Powder = mk2.kits.find((k) => k.material === '烧结矿粉')
  assert.equal(mk2.status, '缺料')
  assert.equal(mk2Powder.available, 0)
  assert.ok(mk2Powder.shortage > 0)
  assert.equal(mk2Powder.eta, null)

  const mk4 = res.rows.find((r) => r.id === 'mk-4')
  const mk4Steel = mk4.kits.find((k) => k.material === '合金钢棒料')
  assert.deepEqual([mk4Steel.required, mk4Steel.available, mk4Steel.shortage, mk4Steel.delayDays], [300, 200, 100, 1])
  assert.equal(mk4Steel.eta, '2027-01-04')
  assert.equal(mk4.status, '缺料')

  const mk5 = res.rows.find((r) => r.id === 'mk-5')
  const mk5Graphite = mk5.kits.find((k) => k.material === '石墨润滑剂')
  assert.deepEqual([mk5Graphite.required, mk5Graphite.available, mk5Graphite.shortage, mk5Graphite.delayDays], [120, 70, 50, 4])
  assert.equal(mk5Graphite.eta, '2027-01-02')
  assert.equal(mk5.risk, '高')

  const inv = Object.fromEntries(getResourceRows(db, 'conn_erp', 'inventory').map((i) => [i.material_code, i]))
  assert.equal(inv['RM-0001'].qty, 38000)
  assert.equal(inv['RM-0003'].qty, 200)
  assert.equal(inv['RM-0004'].qty, 70)
  assert.equal(inv['PK-0001'].qty, 96)
  const pos = Object.fromEntries(getResourceRows(db, 'conn_erp', 'purchase_orders').map((p) => [p.po_no, p]))
  assert.equal(pos['PO-20261226-01'].promised_date, '2026-12-31')
  assert.equal(pos['PO-20261220-02'].promised_date, '2027-01-04')
  assert.equal(pos['PO-20261222-03'].promised_date, '2027-01-02')
})

test('种子口径：ERP 成品库存与 WMS 批次库存、流水结存与单据引用一致', () => {
  const db = seededDb()
  const wmsFg = getResourceRows(db, 'conn_wms', 'stock').filter((s) => s.material_code === 'FG-1001')
  const fgSum = wmsFg.reduce((s, x) => s + Number(x.qty), 0)
  assert.equal(fgSum, 1996)
  assert.equal(wmsFg.find((s) => s.batch_no === 'B20261218').qty, 86)

  const erpFg = getResourceRows(db, 'conn_erp', 'inventory').find((i) => i.material_code === 'FG-1001')
  assert.equal(erpFg.qty, fgSum)
  assert.equal(erpFg.reserved_qty, 86)
  assert.equal(erpFg.available_qty, 1910)
  assert.match(erpFg.status, /冻结/)

  const inbounds = getResourceRows(db, 'conn_wms', 'inbound_orders')
  const outbounds = getResourceRows(db, 'conn_wms', 'outbound_orders')
  const docNos = new Set([...inbounds.map((i) => i.inbound_no), ...outbounds.map((o) => o.outbound_no)])
  assert.ok(inbounds.some((i) => i.inbound_no === 'IN-20261226-02'))
  const moves = getResourceRows(db, 'conn_wms', 'stock_movements')
  for (const m of moves) {
    assert.ok(docNos.has(m.reference), `库存流水 ${m.move_no} 引用了不存在的单据 ${m.reference}`)
    assert.ok(Number.isFinite(Number(m.balance_after)) && Number(m.balance_after) >= 0, `库存流水 ${m.move_no} 结存异常`)
  }
  const lastBalanceByMaterial = {}
  for (const m of [...moves].sort((a, b) => String(a.time).localeCompare(String(b.time)))) {
    lastBalanceByMaterial[m.material] = Number(m.balance_after)
  }
  assert.equal(lastBalanceByMaterial['烧结齿轮坯'], fgSum)
  assert.equal(lastBalanceByMaterial['烧结矿粉'], 38000)
  assert.equal(lastBalanceByMaterial['合金添加剂'], 650)
  assert.equal(lastBalanceByMaterial['骨架油封'], 54)

  const stock = Object.fromEntries(getResourceRows(db, 'conn_wms', 'stock').map((s) => [s.material_code, s]))
  const inv = Object.fromEntries(getResourceRows(db, 'conn_erp', 'inventory').map((i) => [i.material_code, i]))
  assert.equal(stock['SP-0104'].qty, inv['SP-0104'].qty)
  assert.equal(getResourceRows(db, 'conn_cmms', 'spare_parts').find((s) => s.part_code === 'SP-0104').stock_qty, inv['SP-0104'].qty)
})

test('种子口径：销售订单 / MES 工单 / 客户 / 批次链路闭合且记录数不变', () => {
  const db = seededDb()
  const sales = getResourceRows(db, 'conn_erp', 'sales_orders')
  const mos = getResourceRows(db, 'conn_mes', 'production_orders')
  assert.equal(sales.length, 8)
  assert.equal(mos.length, 13)
  const soNos = new Set(sales.map((s) => s.so_no))
  assert.deepEqual(mos.filter((m) => !soNos.has(m.so_no)).map((m) => m.order_no), [])

  const so18 = sales.find((s) => s.so_no === 'SO-2026-018')
  assert.equal(so18.customer, '华东重工装备')
  assert.equal(so18.linked_order, 'MO-20261218-12')
  assert.ok(!String(so18.remark || '').includes('B20261218'))
  const mo18 = mos.find((m) => m.order_no === 'MO-20261218-12')
  assert.equal(mo18.so_no, 'SO-2026-018')
  assert.equal(mo18.customer, '华东重工装备')
  const out18 = getResourceRows(db, 'conn_wms', 'outbound_orders').find((o) => o.outbound_no === 'OUT-20261226-02')
  assert.equal(out18.reference, 'SO-2026-018')
  assert.match(out18.name, /B20261218/)

  const mo28 = mos.find((m) => m.order_no === 'MO-20261228-01')
  assert.notEqual(mo28.so_no, 'SO-2026-018')
  assert.ok(soNos.has(mo28.so_no))
  assert.equal(sales.find((s) => s.so_no === mo28.so_no).customer, mo28.customer)

  const mo24 = mos.find((m) => m.order_no === 'MO-20261224-14')
  assert.equal(mo24.customer, '江淮传动科技')
  const so24 = sales.find((s) => s.so_no === mo24.so_no)
  assert.equal(so24.customer, '江淮传动科技')
  const oqc24 = getResourceRows(db, 'conn_qms', 'inspection_orders').find((i) => i.inspect_no === 'OQC-20261228-02')
  assert.match(oqc24.remark, /江淮传动科技/)
})

test('种子口径：KPI FPY ≤ 质量率、停机/产量与 MES 事件及班次汇总一致，预置班前会一致', () => {
  const db = seededDb()
  const kpi = rows(db, 'SELECT * FROM kpi_daily ORDER BY date ASC')
  assert.equal(kpi.length, 14)
  for (const r of kpi) {
    assert.ok(r.fpy <= r.quality, `${r.date} FPY ${r.fpy} 不应高于质量率 ${r.quality}`)
    assert.equal(r.defect_rate, Math.round((1 - r.fpy) * 10000) / 10000)
  }
  const shifts = rows(db, 'SELECT * FROM production_shifts')
  const events = getResourceRows(db, 'conn_mes', 'downtime_events')
  for (const date of ['2026-12-27', '2026-12-28']) {
    const k = kpi.find((r) => r.date === date)
    const dayShifts = shifts.filter((s) => s.date === date)
    const dayEvents = events.filter((e) => String(e.start_at).startsWith(date))
    assert.equal(k.downtime_min, dayShifts.reduce((s, x) => s + Number(x.downtime_min), 0), `${date} KPI 停机与班次汇总一致`)
    assert.equal(k.downtime_min, dayEvents.reduce((s, x) => s + Number(x.duration_min), 0), `${date} KPI 停机与 MES 事件一致`)
    assert.equal(k.output_qty, dayShifts.reduce((s, x) => s + Number(x.output_qty), 0), `${date} KPI 产量与班次汇总一致`)
  }

  const report = buildShiftReport({
    shifts: shifts.map((s) => ({ ...s, key_events_json: parseJson(s.key_events_json, []), handover_json: parseJson(s.handover_json, {}) })),
    kpiRows: kpi,
    alarms: rows(db, 'SELECT * FROM alarms'),
    defects: rows(db, 'SELECT * FROM quality_defects'),
    date: '2026-12-28'
  })
  const art = one(db, "SELECT content_json FROM artifacts WHERE id = 'art-shift-003'")
  const content = parseJson(art.content_json, {})
  assert.equal(content.date, '2026-12-28')
  assert.equal(content.summary, report.summary)
  assert.equal(content.kpi.oee, report.kpiSummary.avgOee)
  assert.equal(content.kpi.fpy, report.kpiSummary.avgFpy)
  assert.equal(content.kpi.defectRate, report.kpiSummary.avgDefectRate)
  assert.equal(content.kpi.downtimeMin, report.kpiSummary.totalDownMinutes)
  assert.equal(content.kpi.outputQty, report.kpiSummary.totalOutput)
  assert.ok(Array.isArray(content.handover.mustKnow) && content.handover.mustKnow.length > 0)
  assert.doesNotMatch(JSON.stringify(content), /78\.4%|96\.1%|2268 件/)
})

test('种子口径：SCADA/TSDB 最新值、报警、点检、LIMS、预置诊断报告与连接器样例统一', () => {
  const db = seededDb()
  const tags = Object.fromEntries(getResourceRows(db, 'conn_scada', 'tags').map((t) => [t.tag, t]))
  assert.deepEqual(
    [tags['M101-VIB-X'].value, tags['M101-VIB-X'].alarm_state],
    [7.611, '报警']
  )
  assert.deepEqual([tags['M101-TEMP-BRG'].value, tags['M101-TEMP-BRG'].alarm_state], [79.633, '预警'])
  assert.deepEqual([tags['M101-OIL-MOIST'].value, tags['M101-OIL-MOIST'].alarm_state], [0.214, '报警'])
  assert.deepEqual([tags['M101-CURR'].value, tags['M101-CURR'].alarm_state], [63.329, '预警'])
  assert.equal(tags['GT-GAS-PRES'].value, 8.2)
  assert.equal(tags['GT-GAS-PRES'].alarm_state, '预警')

  const alarms = getResourceRows(db, 'conn_scada', 'alarms')
  assert.equal(alarms.length, 5)
  const oilAlarm = alarms.find((a) => a.code === 'M101-OIL-MOIST-020')
  assert.ok(oilAlarm)
  assert.equal(oilAlarm.level, '高')
  assert.match(oilAlarm.message, /0\.214%/)
  assert.match(oilAlarm.message, /0\.2%/)
  const curAlarm = alarms.find((a) => a.code === 'M101-CURR-062')
  assert.ok(curAlarm)
  assert.match(curAlarm.message, /63\.329 A/)
  const vibAlarm = alarms.find((a) => a.code === 'M101-HI-VIB-071')
  assert.match(vibAlarm.message, /7\.611 mm\/s/)
  const tempAlarm = alarms.find((a) => a.code === 'M101-HI-TEMP-021')
  assert.match(tempAlarm.message, /79\.633℃/)

  const inspections = Object.fromEntries(getResourceRows(db, 'conn_cmms', 'inspections').map((i) => [i.record_no, i]))
  assert.match(inspections['INS-20261228-01'].value, /7\.611/)
  assert.match(inspections['INS-20261228-02'].value, /79\.633/)
  assert.match(inspections['INS-20261228-03'].value, /0\.214/)

  const oilTests = Object.fromEntries(getResourceRows(db, 'conn_lims', 'oil_tests').map((o) => [o.sample_no, o]))
  assert.equal(oilTests['OIL-20261228-01'].moisture_pct, 0.214)
  assert.equal(oilTests['OIL-20261227-02'].moisture_pct, 0.14)
  assert.equal(oilTests['OIL-20261227-02'].fe_ppm, 86)

  const connectors = Object.fromEntries(rows(db, 'SELECT code, samples_json, schema_json FROM connectors').map((c) => [c.code, { samples: parseJson(c.samples_json, []), schema: parseJson(c.schema_json, []) }]))
  assert.equal(connectors.ERP.samples[0].material_code, 'SP-0101')
  assert.equal(connectors.WMS.samples[0].sku, 'WH-A-SP-0101-01')
  assert.equal(connectors.CMMS.samples[0].wo_no, 'WO-2025-0148')
  assert.equal(connectors.LIMS.samples[0].sample_no, 'OIL-20261227-02')
  assert.deepEqual([connectors.LIMS.samples[0].moisture_pct, connectors.LIMS.samples[0].fe_ppm], [oilTests['OIL-20261227-02'].moisture_pct, oilTests['OIL-20261227-02'].fe_ppm])
  for (const code of ['SCADA', 'OPC-UA', 'MQTT', 'TSDB']) {
    assert.equal(connectors[code].samples[0].value, 7.611, `${code} 样例值应与测点最新值一致`)
  }
  const mqttTopics = getResourceRows(db, 'conn_mqtt', 'topics').map((t) => t.topic)
  assert.ok(mqttTopics.includes(connectors.MQTT.samples[0].topic))
  assert.ok(mqttTopics.includes(connectors.MQTT.schema[0].topic))
  const opcNodes = getResourceRows(db, 'conn_opcua', 'nodes').map((n) => n.node_id)
  assert.ok(opcNodes.includes(connectors['OPC-UA'].samples[0].node))

  const artDiag = parseJson(one(db, "SELECT content_json FROM artifacts WHERE id = 'art-diag-002'").content_json)
  assert.match(artDiag.summary, /7\.611 mm\/s/)
  assert.match(artDiag.summary, /79\.633℃/)
  assert.match(artDiag.summary, /0\.214%/)
  assert.match(artDiag.summary, /63\.329 A/)
  assert.ok(!JSON.stringify(artDiag).includes('7.18'))
  assert.ok(!JSON.stringify(artDiag).includes('0.16'))
})

test('种子口径：时间可复现，每次种子数据一致', () => {
  const snapshot = (db) => ({
    alarms: rows(db, 'SELECT id, occurred_at, message FROM alarms ORDER BY id'),
    connectors: rows(db, 'SELECT id, last_health, samples_json FROM connectors ORDER BY id'),
    resources: rows(db, 'SELECT system_code, resource, record_key, data_json FROM mock_resources ORDER BY system_code, resource, record_key')
  })
  const a = snapshot(seededDb())
  const b = snapshot(seededDb())
  assert.deepEqual(a, b)
  assert.equal(a.resources.length, 460)
  assert.ok(a.alarms.every((x) => !String(x.occurred_at).includes('2026-12-30')))
  assert.ok(a.connectors.every((x) => x.last_health.startsWith('2026-12-29')))
})

test('种子口径：平台业务表与模拟系统同步、工单年份、技能状态、幂等键与 SPC 文案一致', () => {
  const db = seededDb()
  assert.equal(rows(db, 'SELECT * FROM batches').length, 6)
  assert.ok(one(db, "SELECT * FROM batches WHERE batch_no = 'B20261228'"))
  assert.equal(rows(db, 'SELECT * FROM quality_defects').length, 5)
  assert.ok(one(db, "SELECT * FROM quality_defects WHERE code = 'QF-20261228-01' AND batch_no = 'B20261228'"))
  assert.equal(getResourceRows(db, 'conn_mes', 'batches').length, 6)
  assert.equal(getResourceRows(db, 'conn_qms', 'defects').length, 5)

  const catalog = getSystemCatalog(db)
  assert.equal(catalog.length, 11)
  assert.equal(catalog.reduce((s, x) => s + x.resourceCount, 0), 55)
  assert.equal(catalog.reduce((s, x) => s + x.totalRecords, 0), 460)

  const wo = one(db, "SELECT * FROM work_orders WHERE code = 'WO-2025-0148'")
  assert.ok(wo)
  assert.ok(String(wo.created_at).startsWith('2025-11-08'))
  assert.equal(one(db, "SELECT * FROM work_orders WHERE code = 'WO-2026-0148'"), null)
  const fault = getResourceRows(db, 'conn_cmms', 'fault_records').find((f) => f.fault_no === 'FL-2025-1108-01')
  assert.equal(fault.linked_work_order, 'WO-2025-0148')

  const skills = rows(db, 'SELECT * FROM skills')
  assert.equal(skills.length, 8)
  for (const s of skills) {
    assert.equal(s.lifecycle, '已发布')
    assert.equal(s.status, '已上架')
    assert.ok(s.published_at)
  }
  const db2 = seededDb()
  db2.prepare("UPDATE skills SET status = NULL, published_at = NULL").run()
  migrate(db2)
  for (const s of rows(db2, 'SELECT * FROM skills')) {
    assert.equal(s.status, '已上架')
    assert.ok(s.published_at)
  }

  const msg4 = one(db, "SELECT * FROM task_messages WHERE id = 'msg-4'")
  const steps4 = parseJson(msg4.steps_json, [])
  const spcStep = steps4.find((x) => x.name === 'SPC 判异')
  assert.ok(spcStep)
  assert.match(spcStep.output, /缺少连续测量序列/)
  assert.match(spcStep.output, /SPC 判异未执行/)
  assert.doesNotMatch(`${msg4.content} ${spcStep.output}`, /R2\/R4 规则命中/)
  assert.match(msg4.content, /SPC 判异未执行/)

  const ap1 = one(db, "SELECT * FROM approvals WHERE id = 'ap-001'")
  assert.equal(ap1.idempotency_key, 'task-3-wo-M-101')
  const msg6 = one(db, "SELECT * FROM task_messages WHERE id = 'msg-6'")
  assert.match(msg6.steps_json, /幂等键 task-3-wo-M-101/)
  assert.doesNotMatch(msg6.steps_json, /m101-20261227/)

  const safety = previewDispatch(db, 'safety_compliance')
  assert.match(safety.summary, /管网压力 8\.2 kPa（预警阈值 6 kPa，偏高）/)
  assert.match(safety.summary, /CO 浓度 18 ppm/)
})
