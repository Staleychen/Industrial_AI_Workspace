// 数字孪生厂区端到端验收：导航、KPI、分区/图层/缩放、搜索、设备详情/趋势/告警联动、隐患定位、刷新与设备诊断联动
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
async function waitText(text, timeout = 15000) {
  await page.getByText(text).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}
async function waitBody(text, timeout = 20000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout })
}
async function shot(name) {
  await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`), fullPage: false })
}
async function step(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`  ✔ ${name}`)
  } catch (e) {
    failed++
    results.push({ name, ok: false, error: e.message })
    console.log(`  ✖ ${name}\n      ${e.message}`)
    try { await shot(`FAIL-twin-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_').slice(0, 24)}`) } catch { /* ignore */ }
  }
}
const apiTokenCache = new Map()
async function apiLogin(userId) {
  if (apiTokenCache.has(userId)) return apiTokenCache.get(userId)
  const res = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, password: E2E_PASSWORD }) })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`E2E API 登录失败（${userId}）：HTTP ${res.status}`)
  apiTokenCache.set(userId, data.token)
  return data.token
}
async function apiFetch(pathname, { method = 'GET', userId = 'u_itot', body } = {}) {
  const token = await apiLogin(userId)
  const res = await fetch(`${API}/api${pathname}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body !== undefined ? JSON.stringify(body) : undefined })
  let data = null
  try { data = await res.json() } catch { data = null }
  return { status: res.status, data }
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
  await page.waitForTimeout(300)
}

if (process.env.E2E_ALLOW_RESET !== 'true') {
  console.error('安全保护：端到端脚本会重置目标数据库。请使用隔离测试实例并设置 E2E_ALLOW_RESET=true；推荐执行 npm run test:all。')
  process.exit(2)
}
const reset = await apiFetch('/dev/reset', { method: 'POST', userId: 'u_itot' })
assert(reset.status === 200, `重置失败：${reset.status}`)

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
const page = await context.newPage()
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => pageErrors.push(e.message))

await openAs('u_equip', '/')
console.log('▶ 数字孪生厂区验收')

await step('侧边栏导航进入数字孪生厂区：标题/KPI/厂区分区与地图渲染', async () => {
  await page.locator('.ant-menu-item', { hasText: '数字孪生厂区' }).click()
  await page.waitForFunction(() => location.hash === '#/twin', null, { timeout: 10000 })
  await waitBody('数字孪生厂区 · 苏州一号工厂')
  await waitBody('3D 实时映射')
  await page.locator('[data-testid="twin-map-svg"]').waitFor({ state: 'visible', timeout: 15000 })
  const text = await page.locator('body').innerText()
  assert(text.includes('设备在线率') && text.includes('22/23 台在线'), '设备在线率 KPI 应显示 22/23 台在线')
  assert(text.includes('未关闭实时报警'), '缺少报警 KPI')
  assert(text.includes('当日综合能耗'), '缺少能耗 KPI')
  assert(text.includes('企业系统映射'), '缺少系统接入 KPI')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid^="twin-zone-"]').length === 7, null, { timeout: 10000 })
  await waitBody('原料与喷煤区')
  await waitBody('公辅动力区')
  assert((await page.locator('[data-testid="twin-svg-buildings"] polygon').count()) > 500, '孪生建筑面片数量不足')
  assert(await page.locator('[data-testid="twin-svg-buildings"]').isVisible(), '孪生建筑群不可见')
  const bb = await page.locator('[data-testid="twin-svg-buildings"]').boundingBox()
  assert(bb && bb.width > 200 && bb.height > 100, '孪生建筑群渲染尺寸异常')
  assert((await page.locator('g[data-device-code]').count()) === 23, '地图设备点位应为 23 个')
  await shot('twin-01-overview')
})

await step('责任分区筛选 + 搜索 + 图层开关 + 缩放/重置 + 拖拽', async () => {
  await page.locator('[data-testid="twin-zone-z-raw"]').click()
  await waitBody('当前视图：原料与喷煤区')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid^="twin-device-item-"]').length === 2, null, { timeout: 8000 })
  assert((await page.locator('[data-testid="twin-device-item-M-101"]').count()) === 1, '分区筛选应展示 M-101')
  await page.locator('[data-testid="twin-zone-all"]').click()
  await page.locator('[data-testid="twin-svg-zone-z-office"]').click()
  await waitBody('当前视图：中控与研发区')
  await page.locator('[data-testid="twin-zone-all"]').click()
  await page.locator('.twin-search input').fill('M-101')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid^="twin-device-item-"]').length === 1, null, { timeout: 8000 })
  assert((await page.locator('[data-testid="twin-device-item-M-101"]').count()) === 1, '搜索 M-101 未过滤到单设备')
  await page.locator('.twin-search input').fill('')
  await page.locator('[data-testid="twin-layer-buildings"]').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="twin-svg-buildings"]').length === 0, null, { timeout: 5000 })
  await page.locator('[data-testid="twin-layer-buildings"]').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="twin-svg-buildings"]').length === 1, null, { timeout: 5000 })
  await page.locator('[data-testid="twin-layer-iot"]').click()
  await page.locator('[data-testid="twin-layer-iot"]').click()
  await page.locator('[data-testid="twin-layer-alarmPulse"]').click()
  await page.locator('[data-testid="twin-layer-alarmPulse"]').click()
  await page.locator('[data-testid="twin-zoom-in"]').click()
  await page.locator('[data-testid="twin-zoom-out"]').click()
  const svg = page.locator('[data-testid="twin-map-svg"]')
  const box = await svg.boundingBox()
  assert(box, '地图 SVG 不可见')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 25, box.y + box.height / 2 + 15, { steps: 3 })
  await page.mouse.up()
  await page.locator('[data-testid="twin-zoom-reset"]').click()
  await shot('twin-02-interactions')
})

await step('地图设备点位点击 → 详情抽屉 + 指标切换 + 趋势图', async () => {
  await page.locator('[data-testid="twin-device-M-101"]').click()
  await page.locator('.twin-drawer .ant-drawer-content').waitFor({ state: 'visible', timeout: 10000 })
  await waitBody('振动 X 向')
  await page.locator('[data-testid="twin-device-drawer"]').waitFor({ state: 'visible', timeout: 10000 })
  const drawerText = await page.locator('[data-testid="twin-device-drawer"]').innerText()
  assert(drawerText.includes('M-101') && drawerText.includes('7.611') && drawerText.includes('发起 AI 设备诊断'), '设备详情缺少关键指标或诊断按钮')
  await page.waitForFunction(() => document.querySelectorAll('.twin-drawer canvas').length >= 1, null, { timeout: 12000 })
  await page.locator('[data-testid="twin-metric-sd4"]').click()
  await waitBody('实时趋势 · 润滑油水分')
  await page.waitForTimeout(600)
  await page.locator('[data-testid="twin-metric-sd1"]').click()
  await waitBody('实时趋势 · 振动 X 向')
  await shot('twin-03-device-drawer')
  await page.locator('.twin-drawer .ant-drawer-close').click()
  await page.locator('.twin-drawer .ant-drawer-content').waitFor({ state: 'hidden', timeout: 8000 })
})

await step('设备列表点击/模拟物联感知点查看与报警联动、隐患定位', async () => {
  await page.locator('[data-testid="twin-device-item-GAS-01"]').click()
  await waitBody('高炉煤气柜监测站')
  await page.locator('[data-testid="twin-device-drawer"]').waitFor({ state: 'visible', timeout: 10000 })
  assert((await page.locator('[data-testid="twin-iot-conn-btn"]').count()) === 1, '物联感知点应展示查看连接与模型按钮')
  await page.locator('.twin-drawer .ant-drawer-close').click()
  await page.locator('.twin-drawer .ant-drawer-content').waitFor({ state: 'hidden', timeout: 8000 })
  // 报警联动
  await page.locator('[data-testid="twin-alarm-al1"]').click()
  await page.locator('[data-testid="twin-device-drawer"]').waitFor({ state: 'visible', timeout: 10000 })
  await waitBody('M101-HI-VIB-071')
  await page.locator('.twin-drawer .ant-drawer-close').click()
  await page.locator('.twin-drawer .ant-drawer-content').waitFor({ state: 'hidden', timeout: 8000 })
  // 隐患 Tab + 弹窗 + 定位
  await page.locator('[data-testid="twin-tab-hazards"]').click()
  await page.locator('[data-testid="twin-hazard-HZ-003"]').click()
  await waitBody('安全隐患 HZ-003')
  await waitBody('1# 空压机压力表超过检定周期')
  await page.locator('[data-testid="twin-hazard-locate"]').click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 8000 })
  await waitBody('当前视图：公辅动力区')
  await shot('twin-04-hazard-locate')
})

await step('报警层级 API 筛选 / 趋势 API / 刷新 / 自动刷新 / 沉浸模式', async () => {
  const high = await apiFetch('/twin/alarms?level=' + encodeURIComponent('高'), { userId: 'u_equip' })
  assert(high.status === 200 && high.data.totalAlarms === 2 && high.data.totalHazards === 2, '报警/隐患高等级筛选异常')
  const trend = await apiFetch('/twin/trend/M-101?metric=sd4&points=24', { userId: 'u_equip' })
  assert(trend.status === 200 && trend.data.points.length === 24 && trend.data.selected.name.includes('润滑油水分'), '趋势接口返回异常')
  const detail404 = await apiFetch('/twin/devices/NOT-EXIST', { userId: 'u_equip' })
  assert(detail404.status === 404, '不存在设备应返回 404')
  await page.locator('[data-testid="twin-auto-refresh"]').click()
  await waitBody('自动刷新：开')
  await page.locator('[data-testid="twin-auto-refresh"]').click()
  await waitBody('自动刷新：关')
  await page.locator('[data-testid="twin-refresh"]').click()
  await waitBody('最近刷新')
  await page.locator('[data-testid="twin-immersive-btn"]').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="twin-page"]')?.classList.contains('twin-immersive'), null, { timeout: 5000 })
  await shot('twin-05-immersive')
})

await step('沉浸模式：放大缩小 / 旋转 / 俯仰 / 自动环绕 / 拖拽旋转 / 滚轮缩放 / 重置视角', async () => {
  const svg = page.locator('[data-testid="twin-map-svg"]')
  const readCam = async () => {
    const el = svg
    return {
      yaw: Number(await el.getAttribute('data-yaw')),
      pitch: Number(await el.getAttribute('data-pitch')),
      zoom: Number(await el.getAttribute('data-zoom'))
    }
  }
  const c0 = await readCam()
  await page.locator('[data-testid="twin-rotate-left"]').click()
  await page.waitForTimeout(250)
  const c1 = await readCam()
  assert(Math.abs(((c0.yaw - c1.yaw + 360) % 360) - 15) < 0.2, `左旋 15° 未生效：${c0.yaw} → ${c1.yaw}`)
  await page.locator('[data-testid="twin-rotate-right"]').click()
  await page.waitForTimeout(250)
  const c2 = await readCam()
  assert(Math.abs(c2.yaw - c0.yaw) < 0.2, '右旋未恢复到原方位')
  await page.locator('[data-testid="twin-pitch-down"]').click()
  await page.waitForTimeout(250)
  const c3 = await readCam()
  assert(c3.pitch > c2.pitch, `俯仰调整未生效：${c2.pitch} → ${c3.pitch}`)
  await page.locator('[data-testid="twin-pitch-up"]').click()
  await page.locator('[data-testid="twin-zoom-in"]').click()
  await page.waitForTimeout(250)
  const c4 = await readCam()
  assert(c4.zoom > c3.zoom, '沉浸模式放大未生效')
  await page.locator('[data-testid="twin-zoom-out"]').click()
  await page.waitForTimeout(200)
  const c5 = await readCam()
  assert(c5.zoom < c4.zoom, '沉浸模式缩小未生效')
  // 滚轮缩放
  const box = await svg.boundingBox()
  assert(box, 'SVG 不可见')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.55)
  await page.mouse.wheel(0, -240)
  await page.waitForTimeout(300)
  const c6 = await readCam()
  assert(c6.zoom > c5.zoom, `滚轮缩放未生效：${c5.zoom} → ${c6.zoom}`)
  // 自动环绕
  await page.locator('[data-testid="twin-auto-rotate"]').click()
  await page.waitForTimeout(500)
  const c7 = await readCam()
  assert(Math.abs(c7.yaw - c6.yaw) > 1, '自动环绕未改变方位')
  await page.locator('[data-testid="twin-auto-rotate"]').click()
  // 拖拽旋转视角
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.45 + 90, box.y + box.height * 0.5 - 35, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  const c8 = await readCam()
  assert(Math.abs(c8.yaw - c7.yaw) > 8, `拖拽旋转未改变方位角：${c7.yaw} → ${c8.yaw}`)
  assert(c8.pitch > c7.pitch, '拖拽向上未改变俯仰角')
  await shot('twin-06-immersive-angle')
  // 重置视角
  await page.locator('[data-testid="twin-zoom-reset"]').click()
  await page.waitForTimeout(300)
  const c9 = await readCam()
  assert(Math.abs(c9.yaw - 42) < 0.2 && Math.abs(c9.pitch - 36) < 0.2 && Math.abs(c9.zoom - 1) < 0.01, `重置视角未恢复默认：${JSON.stringify(c9)}`)
  await page.locator('[data-testid="twin-immersive-btn"]').click()
  await page.waitForFunction(() => !document.querySelector('[data-testid="twin-page"]')?.classList.contains('twin-immersive'), null, { timeout: 5000 })
  await shot('twin-07-after-immersive')
})

await step('设备诊断联动：孪生 → 设备应用（自动带入 M-101）', async () => {
  await page.locator('[data-testid="twin-zone-z-raw"]').click()
  await page.locator('[data-testid="twin-device-item-M-101"]').click()
  await page.locator('[data-testid="twin-diagnose-btn"]').click()
  await page.waitForFunction(() => location.hash.startsWith('#/apps/equipment?equipment=M-101'), null, { timeout: 10000 })
  await waitBody('设备点检与检修')
  await waitBody('M-101')
  await page.waitForFunction(() => document.querySelectorAll('canvas').length >= 1, null, { timeout: 15000 })
  const text = await page.locator('body').innerText()
  assert(text.includes('M-101') && text.includes('立式磨机'), '孪生联动进入设备应用后未正确带入 M-101')
  await shot('twin-08-equipment-link')
})

await browser.close()
const summary = {
  time: new Date().toISOString(),
  base: BASE,
  passed: results.filter((r) => r.ok).length,
  failed,
  results,
  consoleErrors,
  pageErrors
}
fs.writeFileSync(path.join(__dirname, 'twin-acceptance-report.json'), JSON.stringify(summary, null, 2))
console.log(`\n验收结果：${summary.passed} 通过 / ${summary.failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) {
  console.log('Console errors:', consoleErrors.slice(0, 5))
  process.exitCode = 1
}
if (pageErrors.length) {
  console.log('Page errors:', pageErrors.slice(0, 5))
  process.exitCode = 1
}
if (failed) process.exitCode = 1
