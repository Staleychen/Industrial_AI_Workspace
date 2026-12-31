// 模拟企业系统业务工作台端到端：11 套系统业务页签、MES/CMMS/ERP/LIMS/WMS/PLM/MQTT/SCADA 真实点击操作与数据联动
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787'
const API = process.env.E2E_API || 'http://127.0.0.1:8787'
const CHROME = process.env.CHROME_PATH || [
  '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/microsoft-edge'
].find((p) => fs.existsSync(p)) || (() => { try { return chromium.executablePath() } catch { return '' } })()
const E2E_PASSWORD = process.env.E2E_PASSWORD || 'Workbench@2026!'
const SHOTS_DIR = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS_DIR, { recursive: true })

const results = []
let failed = 0
const consoleErrors = []
const pageErrors = []
const failedResponses = []
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1080 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
page.on('pageerror', (err) => pageErrors.push(err.message))
page.on('response', (res) => { if (res.status() >= 400) { failedResponses.push(`${res.status()} ${res.url()}`); console.log(`  [http ${res.status()}] ${res.url()}`) } })

async function shot(name) { await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`) }) }
async function step(name, fn) {
  const started = Date.now()
  try {
    await fn()
    results.push({ name, ok: true, ms: Date.now() - started })
    console.log(`  ✔ ${name}`)
  } catch (e) {
    failed++
    const err = String(e?.message || e).split('\n')[0]
    results.push({ name, ok: false, ms: Date.now() - started, error: err })
    console.log(`  ✖ ${name}\n      ${err}`)
    try { await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) }) } catch { /* ignore */ }
  }
}
async function waitText(re, timeout = 15000) { await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout }) }
async function waitToast(re, timeout = 10000) { await page.locator('.ant-message-notice').filter({ hasText: re }).first().waitFor({ state: 'visible', timeout }) }
async function closeModal() {
  const modal = page.locator('.ant-modal:visible').last()
  await modal.getByRole('button', { name: '取消' }).click().catch(async () => { await modal.locator('.ant-modal-close').click() })
  await modal.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
}
async function openAs(userId, hash) {
  await page.goto(`${BASE.replace(/\/$/, '')}/`, { waitUntil: 'domcontentloaded' })
  const login = await page.evaluate(async ({ uid, pw }) => {
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ userId: uid, password: pw }) })
    return { ok: r.ok, status: r.status, text: await r.text() }
  }, { uid: userId, pw: E2E_PASSWORD })
  if (!login.ok) throw new Error(`浏览器登录失败（${userId}）：HTTP ${login.status} ${login.text}`)
  await page.goto(`${BASE.replace(/\/$/, '')}/#${hash}`, { waitUntil: 'domcontentloaded' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await page.waitForTimeout(400)
}
const apiTokenCache = new Map()
async function apiLogin(userId) {
  if (apiTokenCache.has(userId)) return apiTokenCache.get(userId)
  const res = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, password: E2E_PASSWORD }) })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`E2E API 登录失败（${userId}）：HTTP ${res.status} ${data?.error || ''}`)
  apiTokenCache.set(userId, data.token)
  return data.token
}
async function apiFetch(pathname, { method = 'GET', userId = 'u_admin', body } = {}) {
  const token = await apiLogin(userId)
  const res = await fetch(`${API}/api${pathname}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => null)
  return { status: res.status, data }
}
async function filterCard(title, key) {
  const card = page.locator('.wb-card').filter({ has: page.locator('.wb-card-title', { hasText: title }) }).first()
  await card.waitFor({ state: 'visible', timeout: 10000 })
  const inp = card.locator('input').first()
  await inp.fill(key)
  await page.waitForTimeout(300)
  const row = card.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: key }).first()
  await row.waitFor({ state: 'visible', timeout: 8000 })
  return { card, row }
}
async function modalSubmit(name) {
  const modal = page.locator('.ant-modal:visible').last()
  await modal.waitFor({ state: 'visible', timeout: 8000 })
  await modal.getByRole('button', { name }).click()
}
async function waitModalHidden() { await page.locator('.ant-modal:visible').waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {}) }

if (process.env.E2E_ALLOW_RESET !== 'true') {
  console.error('安全保护：端到端脚本会重置目标数据库。请使用隔离测试实例（临时 WB_DB）并设置 E2E_ALLOW_RESET=true。')
  process.exit(2)
}
const reset = await apiFetch('/dev/reset', { method: 'POST' })
assert(reset.status === 200, `重置测试库失败：${reset.status}`)

const SYSTEMS = [
  ['conn_mes', 'MES 制造执行系统', '生产工单'], ['conn_erp', 'ERP 企业资源计划', '销售订单'], ['conn_plm', 'PLM 产品生命周期管理', '图纸文档'],
  ['conn_qms', 'QMS 质量管理系统', '检验单'], ['conn_cmms', 'CMMS / EAM 设备管理', '维修工单'], ['conn_lims', 'LIMS 实验室管理', '样品检验'],
  ['conn_scada', 'SCADA 监控组态', '实时测点'], ['conn_opcua', 'OPC UA 网关（边缘）', '节点浏览'], ['conn_mqtt', 'MQTT / Sparkplug B 消息总线', '主题订阅'],
  ['conn_tsdb', '时序数据库（TDengine）', 'TSDB 时序查询'], ['conn_wms', 'WMS 仓储管理', '库存台账']
]

await step('11 套模拟企业系统业务工作台均加载：看板/页签可切换、无空白或报错', async () => {
  for (const [id, name, firstTab] of SYSTEMS) {
    await openAs('u_admin', `/systems/${id}`)
    await waitText(name)
    await waitText('沙箱模拟系统')
    await waitText(firstTab)
    const tabs = page.locator('.ant-tabs-tab')
    const n = await tabs.count()
    assert(n >= 4 || id === 'conn_scada' || id === 'conn_opcua' || id === 'conn_mqtt' || id === 'conn_tsdb', `${name} 业务页签不足（${n}）`)
    for (let i = 0; i < n; i++) {
      await tabs.nth(i).click()
      await page.waitForTimeout(280)
      assert((await page.locator('.wb-main').innerText()).length > 200, `${name} 第 ${i + 1} 个业务页签内容为空`)
      if (i === 0 && id === 'conn_tsdb') await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
    }
    const body = await page.locator('body').innerText()
    assert(!body.includes('暂未实现业务工作台'), `${name} 缺少业务工作台`)
    assert(body.includes('CSV') || body.includes('导出'), `${name} 缺少导出功能`)
  }
  await shot('biz-01-all-systems')
})

await step('MES 点击流：新建工单 → 下达 → 开工 → 报工完工，工单/报工/状态联动', async () => {
  await openAs('u_admin', '/systems/conn_mes')
  await waitText('生产工单（')
  await page.getByRole('button', { name: /新建工单/ }).click()
  const modal = page.locator('.ant-modal:visible')
  await modal.locator('[data-field="product"] input').fill('E2E烧结齿轮坯')
  await modal.locator('[data-field="plan_qty"] input').fill('100')
  await modalSubmit('创建工单')
  await waitToast('制造工单 MO-')
  await waitModalHidden()
  const res = await apiFetch('/systems/conn_mes/resources/production_orders?q=' + encodeURIComponent('E2E烧结齿轮坯'))
  assert(res.data.total === 1, `MES 新建工单未落库：${res.data.total}`)
  const order = res.data.rows[0]
  assert(order.status === '待下达' && order.plan_qty === 100, 'MES 新工单状态/数量不符')
  const { row } = await filterCard('生产工单', order.order_no)
  await row.getByRole('button', { name: /下\s*达/ }).click()
  await waitToast('已下达至产线')
  await row.getByRole('button', { name: /开\s*工/ }).click()
  await waitToast('已开工')
  await row.getByRole('button', { name: /报\s*工/ }).click()
  const rm = page.locator('.ant-modal:visible')
  await rm.locator('[data-field="qty_ok"] input').fill('100')
  await rm.locator('[data-field="qty_ng"] input').fill('0')
  await modalSubmit('提交报工')
  await waitToast('报工完成')
  await waitModalHidden()
  const after = await apiFetch('/systems/conn_mes/resources/production_orders/' + encodeURIComponent(order.order_no))
  assert(after.data.record.status === '已完成' && Number(after.data.record.done_qty) === 100, 'MES 报工后工单未完工')
  const reports = await apiFetch('/systems/conn_mes/resources/work_reports?q=' + encodeURIComponent(order.order_no))
  assert(reports.data.total === 1 && Number(reports.data.rows[0].qty_ok) === 100, 'MES 报工记录未生成')
  await shot('biz-02-mes')
})

await step('CMMS 点击流：新建维修工单 → 派工 → 开始维修 → 完工 → 验收，全流程状态推进', async () => {
  await openAs('u_admin', '/systems/conn_cmms')
  await waitText('维修工单（')
  await page.getByRole('button', { name: '新建维修工单' }).click()
  const modal = page.locator('.ant-modal:visible')
  await modal.locator('[data-field="title"] input').fill('E2E空压机异响检查')
  await modalSubmit('创建工单')
  await waitToast('已创建（待派工）')
  await waitModalHidden()
  const res = await apiFetch('/systems/conn_cmms/resources/work_orders?q=' + encodeURIComponent('E2E空压机异响检查'))
  assert(res.data.total === 1, 'CMMS 新工单未落库')
  const wo = res.data.rows[0]
  const { row } = await filterCard('维修工单', wo.code)
  await row.getByRole('button', { name: /派\s*工/ }).click()
  await modalSubmit('确认派工')
  await waitToast('已派工给')
  await waitModalHidden()
  await row.getByRole('button', { name: '开始维修' }).click()
  await waitToast('已开始维修')
  await row.getByRole('button', { name: /完\s*工/ }).click()
  const cm = page.locator('.ant-modal:visible')
  await cm.locator('[data-field="repair_hours"] input').fill('1.5')
  await modalSubmit('提交完工')
  await waitToast('已完工，待验收')
  await waitModalHidden()
  await row.getByRole('button', { name: /验\s*收/ }).click()
  await waitToast('验收通过')
  const after = await apiFetch('/systems/conn_cmms/resources/work_orders/' + encodeURIComponent(wo.code))
  assert(after.data.record.status === '已完成' && Number(after.data.record.repair_hours) === 1.5, 'CMMS 验收后状态/工时不符')
  await shot('biz-03-cmms')
})

await step('ERP 点击流：新建销售订单 → 确认订单，列表与状态联动', async () => {
  await openAs('u_admin', '/systems/conn_erp')
  await waitText('销售订单（')
  const before = await apiFetch('/systems/conn_erp/resources/sales_orders')
  await page.getByRole('button', { name: '新建销售订单' }).click()
  const modal = page.locator('.ant-modal:visible')
  await modal.locator('[data-field="qty"] input').fill('12')
  await modalSubmit('创建订单')
  await waitToast('销售订单 SO-')
  await waitModalHidden()
  const afterCreate = await apiFetch('/systems/conn_erp/resources/sales_orders')
  assert(afterCreate.data.total === before.data.total + 1, 'ERP 销售订单数量未增加')
  const so = await apiFetch('/systems/conn_erp/resources/sales_orders?q=SO-2026-')
  const fresh = so.data.rows.find((r) => !before.data.rows.some((b) => b.so_no === r.so_no))
  assert(fresh && fresh.status === '待确认' && Number(fresh.qty) === 12, 'ERP 新销售订单字段不符')
  const { row } = await filterCard('销售订单', fresh.so_no)
  await row.getByRole('button', { name: '确认订单' }).click()
  await waitToast('已确认')
  const confirmed = await apiFetch('/systems/conn_erp/resources/sales_orders/' + encodeURIComponent(fresh.so_no))
  assert(confirmed.data.record.status === '已确认', 'ERP 销售订单未确认')
  await shot('biz-04-erp')
})

await step('LIMS 点击流：登记样品 → 录入油液结果 → 审核通过', async () => {
  await openAs('u_admin', '/systems/conn_lims')
  await waitText('样品检验（')
  await page.getByRole('button', { name: '登记样品' }).click()
  const modal = page.locator('.ant-modal:visible')
  await modal.locator('[data-field="source"] input').fill('E2E M-101 主轴承润滑油')
  await modalSubmit('登记样品')
  await waitToast('已登记（待检）')
  await waitModalHidden()
  const res = await apiFetch('/systems/conn_lims/resources/samples?q=' + encodeURIComponent('E2E M-101 主轴承润滑油'))
  assert(res.data.total === 1, 'LIMS 样品未登记')
  const sample = res.data.rows[0]
  const { row } = await filterCard('实验室样品与审核', sample.sample_no)
  await row.getByRole('button', { name: '油液结果' }).click()
  const om = page.locator('.ant-modal:visible')
  await om.locator('[data-field="fe_ppm"] input').fill('24')
  await modalSubmit('提交结果')
  await waitToast('检验结果已录入')
  await waitModalHidden()
  await row.getByRole('button', { name: '审核通过' }).click()
  await waitToast('审核通过')
  const after = await apiFetch('/systems/conn_lims/resources/samples/' + encodeURIComponent(sample.sample_no))
  assert(after.data.record.status === '已完成' && after.data.record.result === '正常', 'LIMS 审核后状态/结果不符')
  await shot('biz-05-lims')
})

await step('WMS 点击流：新建入库单 → 确认收货上架，生成库存流水', async () => {
  await openAs('u_admin', '/systems/conn_wms')
  await waitText('库存台账（')
  await page.getByRole('button', { name: '新建入库单' }).first().click()
  const modal = page.locator('.ant-modal:visible')
  await modal.locator('[data-field="material_code"] input').fill('FG-1001')
  await modal.locator('[data-field="qty"] input').fill('15')
  await modalSubmit('创建入库单')
  await waitToast('入库单 IN-')
  await waitModalHidden()
  const all = await apiFetch('/systems/conn_wms/resources/inbound_orders?q=FG-1001')
  const inbound = all.data.rows[all.data.rows.length - 1]
  assert(inbound && inbound.status === '待收货', 'WMS 入库单未创建或状态不符')
  await page.getByRole('tab', { name: /入库单/ }).click()
  await page.waitForTimeout(300)
  const { row } = await filterCard('入库单', inbound.inbound_no)
  await row.getByRole('button', { name: '确认收货上架' }).click()
  await waitToast('已收货上架')
  const updated = await apiFetch('/systems/conn_wms/resources/inbound_orders/' + encodeURIComponent(inbound.inbound_no))
  assert(updated.data.record.status === '已完成', 'WMS 入库单未完成')
  const moves = await apiFetch('/systems/conn_wms/resources/stock_movements?q=' + encodeURIComponent(inbound.inbound_no))
  assert(moves.data.total === 1 && Number(moves.data.rows[0].qty) === 15, 'WMS 入库流水未生成或数量不符')
  await shot('biz-06-wms')
})

await step('SCADA/OPC UA/MQTT/PLM/TSDB 业务交互：报警确认、节点读取、发布消息、新建文档、时序查询导出', async () => {
  await openAs('u_admin', '/systems/conn_scada')
  await waitText('实时测点（')
  await page.getByRole('tab', { name: /报警中心/ }).click()
  await page.waitForTimeout(300)
  const alarm = (await apiFetch('/systems/conn_scada/resources/alarms')).data.rows.find((a) => a.status === '未确认')
  assert(alarm, 'SCADA 无未确认报警')
  const { row: ar } = await filterCard('SCADA 报警', alarm.code)
  await ar.getByRole('button', { name: /确\s*认/ }).click()
  await modalSubmit('确认报警')
  await waitToast('已确认')
  await waitModalHidden()
  const ack = await apiFetch('/systems/conn_scada/resources/alarms/' + encodeURIComponent(alarm.code))
  assert(ack.data.record.status === '已确认' && ack.data.record.ack_by, 'SCADA 报警确认失败')

  await openAs('u_admin', '/systems/conn_opcua')
  await waitText('节点浏览（')
  await page.getByRole('button', { name: /读\s*取/ }).first().click()
  await waitText('节点读取结果')
  await page.locator('.ant-drawer-close').click()
  await page.locator('.ant-drawer-content').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})

  await openAs('u_admin', '/systems/conn_mqtt')
  await waitText('主题订阅（')
  await page.getByRole('button', { name: '发布模拟消息' }).first().click()
  const mm = page.locator('.ant-modal:visible')
  await modalSubmit('发布消息')
  await waitToast('已发布到')
  await waitModalHidden()

  await openAs('u_admin', '/systems/conn_plm')
  await waitText('图纸文档（')
  await page.getByRole('button', { name: '新建图纸' }).click()
  const pm = page.locator('.ant-modal:visible')
  await pm.locator('[data-field="title"] input').fill('E2E 测试图纸')
  await modalSubmit('创建文档')
  await waitToast('已创建（设计中）')
  await waitModalHidden()
  const doc = await apiFetch('/systems/conn_plm/resources/documents?q=' + encodeURIComponent('E2E 测试图纸'))
  assert(doc.data.total === 1 && doc.data.rows[0].status === '设计中', 'PLM 图纸未创建')

  await openAs('u_admin', '/systems/conn_tsdb')
  await waitText('TSDB 时序查询')
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
  const dlPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null)
  await page.getByRole('button', { name: '导出 CSV' }).click()
  const dl = await dlPromise
  assert(dl, 'TSDB 导出 CSV 未触发下载')
  await shot('biz-07-interactions')
})

console.log('')
console.log(`业务工作台验收：${results.filter((r) => r.ok).length} 通过 / ${failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) console.log('consoleErrors:', consoleErrors.slice(0, 8))
if (pageErrors.length) console.log('pageErrors:', pageErrors.slice(0, 8))
if (failedResponses.length) console.log('failedResponses:', [...new Set(failedResponses)].slice(0, 8))
if (consoleErrors.length || pageErrors.length || failedResponses.length) failed += 1
fs.writeFileSync(path.join(__dirname, 'system-apps-acceptance-report.json'), JSON.stringify({ time: new Date().toISOString(), passed: results.filter((r) => r.ok).length, failed, consoleErrors, pageErrors, failedResponses: [...new Set(failedResponses)], results }, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
