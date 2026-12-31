// 企业系统集群（MES/ERP/…/WMS 模拟实例）、系统工作台、受控写与跨系统综合调度端到端验收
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const context = await browser.newContext({ viewport: { width: 1600, height: 1080 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => pageErrors.push(err.message))
page.on('response', (res) => {
  if (res.status() >= 400) {
    failedResponses.push(`${res.status()} ${res.url()}`)
    console.log(`  [http ${res.status()}] ${res.url()}`)
  }
})

async function shot(name) {
  await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`) })
}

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
    try {
      await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) })
    } catch {
      // ignore
    }
  }
}

async function waitText(re, timeout = 15000) {
  await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}

async function waitBody(text, timeout = 20000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout })
}

async function openAs(userId, hash) {
  await page.goto(`${BASE.replace(/\/$/, '')}/`, { waitUntil: 'domcontentloaded' })
  const login = await page.evaluate(async ({ uid, pw }) => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ userId: uid, password: pw })
    })
    return { ok: r.ok, status: r.status, text: await r.text() }
  }, { uid: userId, pw: E2E_PASSWORD })
  if (!login.ok) throw new Error(`浏览器登录失败（${userId}）：HTTP ${login.status} ${login.text}`)
  await page.goto(`${BASE.replace(/\/$/, '')}/#${hash}`, { waitUntil: 'domcontentloaded' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await page.waitForTimeout(350)
}

const apiTokenCache = new Map()
async function apiLogin(userId) {
  if (apiTokenCache.has(userId)) return apiTokenCache.get(userId)
  const res = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password: E2E_PASSWORD })
  })
  let data = null
  try { data = await res.json() } catch { data = null }
  if (!res.ok) {
    const err = new Error(`E2E API 登录失败（${userId}）：HTTP ${res.status} ${data?.error || ''}`)
    err.status = res.status
    err.data = data
    throw err
  }
  apiTokenCache.set(userId, data.token)
  return data.token
}

async function apiFetch(pathname, { method = 'GET', userId = 'u_itot', body } = {}) {
  const token = await apiLogin(userId)
  const res = await fetch(`${API}/api${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  return { status: res.status, data }
}

if (process.env.E2E_ALLOW_RESET !== 'true') {
  console.error('安全保护：端到端脚本会重置目标数据库。请使用隔离测试实例（临时 WB_DB）并设置 E2E_ALLOW_RESET=true；推荐执行 npm run test:e2e:isolated。')
  process.exit(2)
}
const reset = await apiFetch('/dev/reset', { method: 'POST', userId: 'u_itot' })
assert(reset.status === 200, `重置失败：${reset.status}`)

console.log('▶ 企业系统集群与综合调度验收')

await step('连接与模型中心：连接器 / 综合调度 / 模型网关页签与去重后的企业系统入口', async () => {
  await openAs('u_equip', '/connections')
  await waitText('连接与模型中心')
  await page.getByRole('tab', { name: /连接器（11）/ }).waitFor({ state: 'visible' })
  await page.getByRole('tab', { name: '综合调度' }).waitFor({ state: 'visible' })
  await page.getByRole('tab', { name: /模型网关（7）/ }).waitFor({ state: 'visible' })
  assert((await page.getByRole('tab', { name: /企业系统/ }).count()) === 0, '企业系统视图不应在连接与模型中重复出现')
  await page.getByRole('button', { name: /前往企业系统（11）/ }).waitFor({ state: 'visible' })
  const enterButtons = page.getByRole('button', { name: /进入系统/ })
  assert((await enterButtons.count()) === 11, `连接器卡片“进入系统”按钮数量应为 11，实际 ${await enterButtons.count()}`)
  await shot('sys-01-connections')
})

await step('企业系统集群：11 套系统实例与资源统计展示', async () => {
  await page.getByRole('button', { name: /前往企业系统（11）/ }).click()
  await page.waitForFunction(() => location.hash === '#/systems', null, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 15000 })
  await waitText('MES 制造执行系统')
  await waitText('ERP 企业资源计划')
  await waitText('CMMS / EAM 设备管理')
  await waitText('时序数据库（TDengine）')
  const body = await page.locator('body').innerText()
  assert(body.includes('11') && body.includes('460'), '未显示系统数量与业务记录统计')
  assert((await page.locator('.sys-res-pill').count()) > 30, '系统资源标签渲染不足')
  await shot('sys-02-systems-cluster')
})

await step('MES 系统工作台：资源切换、搜索、详情抽屉与健康检查', async () => {
  // 企业系统视图唯一入口在 /systems（连接与模型不再重复企业系统页签）
  const mesCard = page.locator('.sys-card').filter({ hasText: 'MES 制造执行系统' }).first()
  await mesCard.click()
  await page.waitForFunction(() => location.hash.startsWith('#/systems/conn_mes'), null, { timeout: 10000 })
  await waitText('MES 制造执行系统')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await waitText('系统资源')
  assert((await page.locator('.sys-resource-card').count()) === 6, 'MES 应有 6 类资源')
  await waitText('MO-20261228-PM01')
  await waitText('烧结齿轮坯')
  const search = page.locator('input[placeholder^="在「生产工单」中搜索"]')
  await search.fill('PM01')
  await search.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length === 1, null, { timeout: 10000 })
  await page.locator('.ant-table-tbody tr.ant-table-row').first().click()
  await page.locator('.ant-drawer-content').waitFor({ state: 'visible', timeout: 8000 })
  await waitText('plan_qty')
  const drawerText = await page.locator('.ant-drawer-content').innerText()
  assert(drawerText.includes('3600') && drawerText.includes('一号喷煤线'), '详情抽屉缺少工单关键字段')
  await page.locator('.ant-drawer-close').click()
  await page.locator('.ant-drawer-content').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
  await page.getByRole('button', { name: /健康检查/ }).click()
  await waitText('健康检查 · MES 制造执行系统')
  await waitText('通过')
  await page.locator('.ant-modal-close').first().click()
  await shot('sys-03-mes-workspace')
})

await step('企业系统导航与 ERP / SCADA / TSDB 浏览（含时序图）', async () => {
  await page.getByRole('menuitem', { name: '企业系统' }).click()
  await page.waitForFunction(() => location.hash === '#/systems', null, { timeout: 10000 })
  await waitText('企业系统集群')
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 10000 })
  const erpCard = page.locator('.sys-card').filter({ hasText: 'ERP 企业资源计划' }).first()
  await erpCard.click()
  await page.waitForFunction(() => location.hash.startsWith('#/systems/conn_erp'), null, { timeout: 10000 })
  await waitText('ERP 企业资源计划')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.locator('.sys-resource-card').filter({ hasText: '库存' }).first().click()
  await waitText('RM-0003')
  await waitText('低于安全库存')
  await page.locator('.sys-resource-card').filter({ hasText: '采购订单' }).first().click()
  await waitText('PO-20261220-02')
  await waitText('延期')

  await page.goto(`${BASE}/#/systems/conn_scada`, { waitUntil: 'domcontentloaded' })
  await waitText('SCADA 监控组态')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
  await waitText('M101-VIB-X')
  await waitText('报警')
  const scadaText = await page.locator('body').innerText()
  assert(scadaText.includes('时序数据浏览器') && scadaText.includes('最新'), 'SCADA 时序浏览器未展示')
  await shot('sys-04-scada')

  await page.goto(`${BASE}/#/systems/conn_tsdb`, { waitUntil: 'domcontentloaded' })
  await waitText('时序数据库（TDengine）')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.locator('.sys-resource-card').filter({ hasText: '24h 统计' }).first().click()
  await waitText('m101_vib_x')
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
  const tsdbText = await page.locator('body').innerText()
  assert(tsdbText.includes('24h 统计') && tsdbText.includes('上升') && tsdbText.includes('异常'), 'TSDB 统计资源未正确显示')
  await shot('sys-05-tsdb')
})

await step('CMMS 受控写：草案 → 审批 → 回执写入系统资源', async () => {
  await openAs('u_equip', '/systems/conn_cmms')
  await waitText('CMMS / EAM 设备管理')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.getByRole('button', { name: /新建维修工单草案/ }).click()
  await waitText('受控写操作不会直接写入生产系统')
  await page.locator('.ant-modal').getByRole('button', { name: '提交审批' }).click()
  await waitText('已生成受控写审批单')
  await shot('sys-06-cmms-draft')
  // 职责分离：申请人 u_equip 不能自审批，切换具备审批权限的厂长账号执行
  await openAs('u_manager', '/approvals')
  await waitText('审批中心')
  const card = page.locator('.wb-card').filter({ hasText: '工单草案下发 CMMS' }).first()
  await card.waitFor({ state: 'visible', timeout: 10000 })
  await card.getByRole('button', { name: '核对并执行' }).click()
  await waitText('核对并执行：二次确认')
  await page.locator('.ant-modal textarea').fill('核对无误，同意执行')
  await page.locator('.ant-modal').getByRole('button', { name: '确认执行并取回执' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.locator('.ant-segmented-item', { hasText: '已完成' }).click()
  await waitText(/CMMS-ACK-/, 15000)
  const woRes = await apiFetch('/systems/conn_cmms/resources/work_orders?q=' + encodeURIComponent('主轴承检查与润滑处置'), { userId: 'u_equip' })
  assert(woRes.status === 200 && woRes.data.total >= 1, '审批后 CMMS 资源未出现新工单')
  const newWo = woRes.data.rows[0]
  assert(newWo.status === '待派工' && newWo.equipment_code === 'M-101', '新工单状态或设备不正确')

  await openAs('u_equip', '/systems/conn_cmms')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.locator('.sys-resource-card').filter({ hasText: '维修工单' }).first().click()
  await waitText('主轴承检查与润滑处置')
  await waitText('待派工')
  await shot('sys-07-cmms-work-orders')
})

await step('综合调度（M-101）：跨 8 系统工具调用、报告预览与审批下发', async () => {
  await openAs('u_equip', '/connections')
  await page.getByRole('tab', { name: '综合调度' }).click()
  await waitText('跨系统综合调度台')
  await page.waitForFunction(() => document.querySelectorAll('.dispatch-scenario').length === 6, null, { timeout: 10000 })
  await waitText('推荐模型：')
  await page.getByRole('button', { name: /开始综合调度/ }).click()
  await waitText('跨系统工具调用轨迹', 25000)
  await page.getByText('跨系统发现与风险').first().waitFor({ state: 'visible', timeout: 25000 })
  await waitText('综合结论与建议')
  const body = await page.locator('body').innerText()
  for (const code of ['SCADA', 'TSDB', 'OPC-UA', 'LIMS', 'CMMS', 'ERP', 'WMS', 'MES']) {
    assert(body.includes(code), `调度轨迹缺少系统 ${code}`)
  }
  assert(body.includes('8 个系统协同') && body.includes('9 步工具调用'), '调度统计标签不正确')
  assert((await page.locator('.dispatch-step').count()) === 9, '工具调用轨迹步数应为 9')
  assert((await page.locator('.dispatch-insight').count()) >= 4, '洞察卡片不足')
  await shot('sys-08-dispatch-result')

  // 展开返回数据
  await page.locator('.dispatch-step').first().getByRole('button', { name: /查看返回数据/ }).click()
  await page.locator('.dispatch-step').first().locator('.ant-table').waitFor({ state: 'visible', timeout: 5000 })
  assert((await page.locator('.dispatch-step').first().innerText()).includes('M101-VIB-X'), '返回数据表未显示测点')
  await shot('sys-09-dispatch-records')

  // 预览调度报告
  await page.getByRole('button', { name: /预览调度报告/ }).click()
  await page.locator('.ant-modal').filter({ hasText: 'M-101 振动异常跨系统综合调度报告' }).waitFor({ state: 'visible', timeout: 10000 })
  await waitText('跨系统工具调用轨迹（9 步）')
  await waitText('调度信息')
  await shot('sys-10-dispatch-report')
  await page.locator('.ant-modal-close').filter({ visible: true }).first().click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 5000 })

  // 调度审批下发给 CMMS（申请人 u_equip 不能自审批，由厂长复核）
  await openAs('u_manager', '/approvals')
  await waitText('审批中心')
  const card = page.locator('.wb-card').filter({ hasText: 'M-101 主轴承检查与润滑处置工单下发 CMMS（综合调度）' }).first()
  await card.waitFor({ state: 'visible', timeout: 10000 })
  await card.getByRole('button', { name: '核对并执行' }).click()
  await waitText('核对并执行：二次确认')
  await page.locator('.ant-modal textarea').fill('同意综合调度建议，按低负荷窗口检修')
  await page.locator('.ant-modal').getByRole('button', { name: '确认执行并取回执' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.locator('.ant-segmented-item', { hasText: '已完成' }).click()
  await waitText(/CMMS-ACK-/, 15000)
  const arts = await apiFetch('/artifacts?type=dispatch_report', { userId: 'u_equip' })
  assert(arts.status === 200 && arts.data.artifacts.length >= 1, '交付中心缺少 dispatch_report 类型交付物')
  const dispWo = await apiFetch('/systems/conn_cmms/resources/work_orders?q=' + encodeURIComponent('主轴承检查与润滑处置（综合调度）'), { userId: 'u_equip' })
  assert(dispWo.status === 200 && dispWo.data.total >= 1, '综合调度审批后 CMMS 未出现新工单')
  assert(dispWo.data.rows.some((w) => w.status === '待派工'), '综合调度工单状态应为待派工')
})

await step('综合调度（质量追溯 + 指定模型）：CAPA 审批写入 QMS', async () => {
  await openAs('u_equip', '/connections')
  await page.getByRole('tab', { name: '综合调度' }).click()
  await waitText('跨系统综合调度台')
  await page.locator('.dispatch-scenario').filter({ hasText: 'B20261218 质量追溯' }).click()
  const modelSelect = page.locator('.ant-select').filter({ hasText: 'auto（自动路由' }).first()
  await modelSelect.click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Qwen2.5-72B-Instruct' }).click()
  await page.getByRole('button', { name: /开始综合调度/ }).click()
  await waitText('跨系统工具调用轨迹', 25000)
  await page.getByText('跨系统发现与风险').first().waitFor({ state: 'visible', timeout: 25000 })
  await waitText('综合结论与建议')
  const body = await page.locator('body').innerText()
  assert(body.includes('Qwen2.5-72B-Instruct'), '未显示指定调度模型')
  assert(body.includes('6 个系统协同') && body.includes('8 步工具调用'), '质量调度统计标签不正确')
  assert(body.includes('CAPA-2026-021'), '质量调度未给出 CAPA 建议')
  await shot('sys-11-dispatch-quality')

  await page.locator('.wb-card').filter({ hasText: '受控写审批' }).getByRole('button', { name: '前往审批中心' }).click()
  await waitText('审批中心')
  // 切换为质量工程师身份处理质量审批
  await openAs('u_quality', '/approvals')
  await waitText('审批中心')
  const card = page.locator('.wb-card').filter({ hasText: '新增 CAPA 纠正措施：B20261218 烧结裂纹参数收紧与库存冻结' }).first()
  await card.waitFor({ state: 'visible', timeout: 10000 })
  await card.getByRole('button', { name: '核对并执行' }).click()
  await waitText('核对并执行：二次确认')
  await page.locator('.ant-modal textarea').fill('同意创建 CAPA，按措施执行')
  await page.locator('.ant-modal').getByRole('button', { name: '确认执行并取回执' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.locator('.ant-segmented-item', { hasText: '已完成' }).click()
  await waitText(/QMS-ACK-/, 15000)
  const capa = await apiFetch('/systems/conn_qms/resources/capas?q=CAPA-2026-021', { userId: 'u_quality' })
  assert(capa.status === 200 && capa.data.total === 1, 'QMS 资源未写入 CAPA-2026-021')
  assert(capa.data.rows[0].status === '执行中' && capa.data.rows[0].owner === '李文博', 'CAPA 字段不符合预期')
  await openAs('u_quality', '/systems/conn_qms')
  await page.getByRole('button', { name: '数据资源浏览' }).click()
  await page.locator('.sys-resource-card').filter({ hasText: 'CAPA 纠正措施' }).first().click()
  await waitText('CAPA-2026-021')
  await shot('sys-12-qms-capas')
})

await step('交付中心与模型用量：调度报告可检索、模型用量已计费', async () => {
  await openAs('u_equip', '/artifacts')
  await waitText('交付中心')
  const search = page.locator('input[placeholder*="搜索标题"]')
  await search.fill('M-101 振动异常跨系统综合调度报告')
  await search.press('Enter')
  await waitText('M-101 振动异常跨系统综合调度报告', 12000)
  const body = await page.locator('body').innerText()
  assert(body.includes('跨系统综合调度报告'), '交付物类型标签未显示')
  await shot('sys-13-artifacts')

  const models = await apiFetch('/models', { userId: 'u_equip' })
  const m32 = models.data.models.find((m) => m.code === 'industrial-private-32b')
  const m72 = models.data.models.find((m) => m.code === 'industrial-private-72b')
  assert((m32?.usedTokens || 0) > 0, 'industrial-private-32b 模型用量未增加')
  assert((m72?.usedTokens || 0) > 0, 'industrial-private-72b 模型用量未增加')
  const runs = await apiFetch('/dispatch/runs', { userId: 'u_equip' })
  assert(runs.data.runs.length === 2, `调度记录应为 2 条，实际 ${runs.data.runs.length}`)
  const artDetail = await apiFetch('/artifacts?type=dispatch_report', { userId: 'u_equip' })
  assert(artDetail.data.artifacts.length === 2, '调度报告交付物应为 2 份')
})

console.log('')
console.log(`验收结果：${results.filter((r) => r.ok).length} 通过 / ${failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) console.log('consoleErrors:', consoleErrors.slice(0, 8))
if (pageErrors.length) console.log('pageErrors:', pageErrors.slice(0, 8))
if (failedResponses.length) console.log('failedResponses:', [...new Set(failedResponses)].slice(0, 8))
if (consoleErrors.length || pageErrors.length || failedResponses.length) failed += 1

const report = {
  time: new Date().toISOString(),
  base: BASE,
  passed: results.filter((r) => r.ok).length,
  failed,
  consoleErrors,
  pageErrors,
  failedResponses: [...new Set(failedResponses)],
  results
}
fs.writeFileSync(path.join(__dirname, 'systems-acceptance-report.json'), JSON.stringify(report, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
