import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import { getTwinOverview, getTwinLayout, getTwinDevice, getTwinAlarms, getTwinTrend } from '../server/src/services/twinService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

test('数字孪生厂区 overview：KPI 与真实台账/KPI/能耗/隐患一致', () => {
  const db = seededDb()
  const ov = getTwinOverview(db)
  assert.match(ov.campus.name, /数字孪生厂区/)
  assert.equal(ov.campus.zoneCount, 6)
  assert.equal(ov.zones.length, 6)
  assert.ok(ov.campus.buildingCount >= 20)
  assert.ok(ov.campus.realEquipmentCount >= 6)
  assert.ok(ov.campus.iotCount >= 15)
  assert.equal(ov.kpi.devicesTotal, ov.campus.realEquipmentCount + ov.campus.iotCount)
  assert.equal(ov.kpi.devicesOnline, 22, '22 台在线（仅 ACS-01 离线）')
  assert.equal(ov.kpi.devicesTotal, 23)
  assert.equal(ov.kpi.onlineRate, 95.7)
  assert.equal(ov.kpi.alarmsOpen, rows(db, "SELECT * FROM alarms WHERE status <> '已关闭'").length)
  assert.equal(ov.kpi.alarmsHigh, rows(db, "SELECT * FROM alarms WHERE status <> '已关闭' AND level = '高'").length)
  assert.equal(ov.kpi.hazardsOpen, rows(db, "SELECT * FROM safety_hazards WHERE status <> '已关闭'").length)
  assert.equal(ov.kpi.hazardsHigh, rows(db, "SELECT * FROM safety_hazards WHERE status <> '已关闭' AND level = '高'").length)
  const kpiRow = rows(db, 'SELECT * FROM kpi_daily ORDER BY date DESC LIMIT 1')[0]
  assert.equal(ov.kpi.oee, kpiRow.oee)
  assert.equal(ov.kpi.outputQty, kpiRow.output_qty)
  assert.equal(ov.kpi.energyKwh, kpiRow.energy_kwh, '综合能耗 KPI 应与 kpi_daily 同源')
  assert.equal(ov.kpi.energySource, 'kpi_daily')
  const energySum = rows(db, 'SELECT SUM(kwh) AS kwh FROM energy_records WHERE date = ?', kpiRow.date)[0].kwh
  assert.ok(Math.abs(ov.kpi.meteredEnergyKwh - energySum) < 0.2)
  assert.equal(ov.kpi.connectedSystems, rows(db, 'SELECT * FROM connectors').length)
  assert.equal(ov.zones.reduce((s, z) => s + z.deviceCount, 0), ov.kpi.devicesTotal)
  assert.ok(ov.openAlarms.length > 0 && ov.hazardsOpen.length > 0)
  assert.ok(ov.environment.weather && ov.environment.shift)
})

test('数字孪生厂区 layout：分区/建筑/道路/管廊/点位坐标合法且无重复编码', () => {
  const db = seededDb()
  const lay = getTwinLayout(db)
  assert.equal(lay.zones.length, 6)
  assert.equal(lay.buildings.length, 22)
  assert.ok(lay.roads.length >= 4 && lay.pipelines.length >= 4 && lay.gates.length >= 2)
  assert.ok(lay.devices.length >= 20)
  const codes = new Set()
  const zoneIds = new Set(lay.zones.map((z) => z.id))
  const buildingIds = new Set(lay.buildings.map((b) => b.id))
  for (const d of lay.devices) {
    assert.ok(!codes.has(d.code), `设备编码重复：${d.code}`)
    codes.add(d.code)
    assert.ok(zoneIds.has(d.zoneId), `设备 ${d.code} 分区无效`)
    if (d.buildingId) assert.ok(buildingIds.has(d.buildingId), `设备 ${d.code} 建筑无效`)
    assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y), `设备 ${d.code} 坐标非法`)
    assert.ok(d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 64, `设备 ${d.code} 坐标越界`)
    assert.ok(['运行', '预警', '报警', '检修', '离线', '待机'].includes(d.status) || d.status === '运行', `设备 ${d.code} 状态异常`)
    assert.ok(Array.isArray(d.metrics) && d.metrics.length >= 1, `设备 ${d.code} 缺少指标`)
    assert.equal(typeof d.health, 'number')
  }
  // 平台真实设备 6 台（一号工厂）
  assert.equal(lay.devices.filter((d) => d.source === 'platform').length, 6)
  const m101 = lay.devices.find((d) => d.code === 'M-101')
  assert.ok(m101)
  assert.equal(m101.status, '预警')
  assert.equal(m101.openAlarmCount, 4)
  const vib = m101.metrics.find((m) => m.tag === 'M101-VIB-X')
  assert.ok(Math.abs(vib.value - 7.611) < 0.01)
  const moist = m101.metrics.find((m) => m.tag === 'M101-OIL-MOIST')
  assert.ok(Math.abs(moist.value - 0.214) < 0.01)
  assert.equal(vib.status, '报警')
})

test('数字孪生设备详情：真实设备 M-101 与无测点设备 H-301、模拟物联点均可查看并返回趋势/告警/联动', () => {
  const db = seededDb()
  const d = getTwinDevice(db, 'M-101')
  assert.ok(d)
  assert.equal(d.device.source, 'platform')
  assert.equal(d.device.metrics.length, 5)
  assert.equal(d.trends.length, 5)
  assert.equal(d.alarms.length, 4)
  assert.match(d.device.diagnoseUrl, /^\/apps\/equipment\?equipment=M-101$/)
  for (const t of d.trends) {
    assert.equal(t.points.length, 48)
    assert.ok(Math.abs(t.points[t.points.length - 1].value - t.latest) < 0.001, `${t.name} 趋势末值时序与最新值不一致`)
  }
  assert.equal(d.trends.find((t) => t.tag === 'M101-VIB-X').latest, 7.611)

  const h = getTwinDevice(db, 'H-301')
  assert.ok(h && h.device.source === 'platform')
  assert.equal(h.trends.length, 3, 'H-301 无台账测点应有 3 个模拟辅助指标趋势')
  assert.equal(h.alarms.length, 0)
  assert.equal(h.trends[0].points.at(-1).value, h.trends[0].latest)

  const iot = getTwinDevice(db, 'GAS-01')
  assert.ok(iot && iot.device.source === 'iot')
  assert.equal(iot.device.status, '预警')
  assert.equal(iot.device.diagnoseUrl, null)
  assert.ok(iot.trends.length >= 3)
  assert.ok(iot.hazards.length >= 2, '煤气区域应关联安全隐患')
  const co = iot.trends.find((t) => t.name === 'CO 浓度')
  assert.equal(co.latest, 18)
  assert.equal(co.points.at(-1).value, 18)

  assert.equal(getTwinDevice(db, 'NOT-EXIST'), null)
})

test('数字孪生报警/隐患筛选与趋势接口', () => {
  const db = seededDb()
  const high = getTwinAlarms(db, { level: '高' })
  assert.equal(high.totalAlarms, 2)
  assert.equal(high.totalHazards, 2)
  assert.ok(high.alarms.every((a) => a.level === '高' && a.zoneId && a.equipmentCode))
  const open = getTwinAlarms(db, { status: '未确认' })
  assert.equal(open.totalAlarms, 4)
  const util = getTwinAlarms(db, { zoneId: 'z-utility' })
  assert.ok(util.totalHazards >= 2)

  const trend = getTwinTrend(db, 'M-101', { metric: 'sd4', points: 24 })
  assert.equal(trend.selected.sensorId, 'sd4')
  assert.match(trend.selected.name, /润滑油水分/)
  assert.equal(trend.points.length, 24)
  assert.ok(trend.sensors.length === 5)
  const clamp = getTwinTrend(db, 'M-101', { metric: 'sd1', points: 1 })
  assert.equal(clamp.points.length, 12)
  assert.equal(getTwinTrend(db, 'MISSING'), null)
})

test('数字孪生数据自洽：站点隔离、台账状态优先、指标状态与阈值一致', () => {
  const db = seededDb()
  const before = getTwinOverview(db)
  const beforeAlarms = getTwinAlarms(db, {})
  // 二号工厂设备（P-301）的报警不得混入一号工厂孪生 KPI/报警列表
  db.prepare("INSERT INTO alarms (id, code, equipment_id, sensor_id, level, message, occurred_at, status) VALUES ('al-site2', 'AL-SITE2', 'eq_p301', NULL, '高', '二号工厂测试报警', '2026-12-29T08:00:00.000Z', '未确认')").run()
  const after = getTwinOverview(db)
  assert.equal(after.kpi.alarmsOpen, before.kpi.alarmsOpen)
  assert.equal(after.kpi.alarmsHigh, before.kpi.alarmsHigh)
  const afterAlarms = getTwinAlarms(db, {})
  assert.ok(!afterAlarms.alarms.some((a) => a.id === 'al-site2'), 'site-2 报警不应出现在一号工厂孪生中')

  // 台账状态优先：停用/预警状态正确映射
  db.prepare("UPDATE equipment SET status = '预警' WHERE code = 'F-101'").run()
  let lay = getTwinLayout(db)
  assert.equal(lay.devices.find((d) => d.code === 'F-101').status, '预警')
  db.prepare("UPDATE equipment SET status = '停用' WHERE code = 'M-101'").run()
  lay = getTwinLayout(db)
  assert.equal(lay.devices.find((d) => d.code === 'M-101').status, '离线', '停用设备不应因未关闭报警显示为预警')

  // 指标状态与阈值一致（GAS-01 CO 18ppm 正常；HAZ-01 湿度 68%RH > 65 预警）
  const lay2 = getTwinLayout(db)
  const gas = lay2.devices.find((d) => d.code === 'GAS-01')
  assert.equal(gas.status, '预警')
  assert.equal(gas.metrics.find((m) => m.key === 'co').status, '正常')
  assert.equal(gas.metrics.find((m) => m.key === 'co').value, 18)
  const haz = lay2.devices.find((d) => d.code === 'HAZ-01')
  assert.equal(haz.metrics.find((m) => m.key === 'humid').status, '预警')
  for (const d of lay2.devices) {
    for (const m of d.metrics || []) {
      if (!['正常', '预警', '报警'].includes(m.status) || typeof m.value !== 'number') continue
      const high = m.warnHigh !== null && m.warnHigh !== undefined && m.value > m.warnHigh
      const low = m.warnLow !== null && m.warnLow !== undefined && m.value < m.warnLow
      if (m.status === '正常') assert.ok(!high && !low, `${d.code}/${m.label} 值为 ${m.value}，状态却标为正常`)
      else assert.ok(high || low, `${d.code}/${m.label} 值为 ${m.value}，状态标为${m.status}却未越阈值`)
    }
  }
})
