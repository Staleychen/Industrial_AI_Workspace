// 超级智能体中枢端到端验收：万物皆插件目录、自然语言生成/挂载应用、创建技能→生成智能体→绑定、普通岗位治理、跨系统任务
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787'
const API = process.env.E2E_API || 'http://127.0.0.1:8787'
const CHROME = process.env.CHROME_PATH || [
  '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/microsoft-edge'
].find((p) => fs.existsSync(p)) || (() => { try { return chromium.executablePath() } catch { return '' } })()
const E2E_PASSWORD = process.env.E2E_PASSWORD || 'Workbench@2026!'
const SHOTS_DIR = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS_DIR, { recursive: true })
const results = []; let failed = 0
const consoleErrors = []; const pageErrors = []; const failedResponses = []
const assert = (c, m) => { if (!c) throw new Error(m) }

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1080 } })
const page = await context.newPage()
page.setDefaultTimeout(20000)
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => pageErrors.push(e.message))
page.on('response', (r) => { if (r.status() >= 400) { failedResponses.push(`${r.status()} ${r.url()}`); console.log(`  [http ${r.status()}] ${r.url()}`) } })

async function shot(name) { await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`) }) }
async function step(name, fn) {
  const started = Date.now()
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - started }); console.log(`  ✔ ${name}`) }
  catch (e) {
    failed++
    const err = String(e?.message || e).split('\n')[0]
    results.push({ name, ok: false, ms: Date.now() - started, error: err })
    console.log(`  ✖ ${name}\n      ${err}`)
    try { await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) }) } catch { /* ignore */ }
  }
}
async function waitText(re, timeout = 20000) { await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout }) }
async function waitHash(prefix, timeout = 12000) { await page.waitForFunction((p) => location.hash.startsWith(p), prefix, { timeout }) }
async function waitToast(re, timeout = 12000) { await page.locator('.ant-message-notice').filter({ hasText: re }).first().waitFor({ state: 'visible', timeout }) }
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
  await page.waitForTimeout(350)
}
async function sendHub(text) {
  const ta = page.locator('.hub-composer textarea').first()
  await ta.waitFor({ state: 'visible', timeout: 10000 })
  await ta.fill(text)
  await page.locator('.hub-composer button.ant-btn-primary').first().click()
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
async function waitDraft(timeout = 75000) {
  const card = page.locator('.hub-draft-card').last()
  await card.waitFor({ state: 'visible', timeout })
  return card
}
async function waitResult(timeout = 25000) {
  const card = page.locator('.hub-result-card').last()
  await card.waitFor({ state: 'visible', timeout })
  return card
}

if (process.env.E2E_ALLOW_RESET !== 'true') { console.error('端到端需隔离实例 E2E_ALLOW_RESET=true'); process.exit(2) }
const reset = await apiFetch('/dev/reset', { method: 'POST' })
assert(reset.status === 200, '重置测试库失败')

await step('超级智能体中枢入口与插件目录：工作台/侧栏入口、8 类插件、搜索与标签页', async () => {
  await openAs('u_admin', '/hub')
  await page.locator('.hub-chat-card').waitFor({ state: 'visible', timeout: 15000 })
  await waitText('万物皆插件')
  await waitText('超级智能体中枢', 10000)
  const menu = await page.locator('.ant-menu-item').allInnerTexts()
  assert(menu.some((x) => x.includes('超级智能体中枢')), '侧边栏缺少超级智能体中枢入口')
  assert((await page.locator('.hub-example-card').count()) === 8, '中枢欢迎页应展示 8 个自然语言示例')
  assert((await page.locator('.hub-kpi').count()) >= 8, '中枢 KPI 条应展示 8 类插件统计')
  const cat = await apiFetch('/hub/plugins')
  assert(cat.status === 200 && cat.data.counts.systems === 11 && cat.data.counts.tools === 12 && cat.data.counts.builtinApps === 8, '插件目录统计不符')
  assert(cat.data.byType.tool.some((t) => t.key === 'generate_app') && cat.data.byType.tool.some((t) => t.key === 'create_skill') && cat.data.byType.tool.some((t) => t.key === 'mount_app'), '插件目录缺少中枢工厂工具')
  await page.locator('.hub-plugin-panel').getByText('工具', { exact: false }).first().click()
  await page.waitForTimeout(250)
  await waitText('自然语言生成应用', 8000)
  await page.getByPlaceholder(/搜索系统/).fill('CMMS')
  await page.waitForTimeout(200)
  await page.locator('.hub-plugin-tabs .ant-tabs-tab', { hasText: '系统' }).click()
  await waitText('CMMS / EAM 设备管理', 8000)
  await page.getByPlaceholder(/搜索系统/).fill('')
  await shot('hub-01-overview')
})

await step('自然语言生成应用并挂载：应用草稿 → 确认挂载 → 动态应用真实聚合多系统数据 → 筛选/抽屉/导出', async () => {
  await openAs('u_admin', '/hub')
  await sendHub('帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台')
  const card = await waitDraft(25000)
  const txt = await card.innerText()
  for (const k of ['设备点检应用', '应用草稿', '维修工单', '点检记录', '设备台账', '备件库存']) assert(txt.includes(k), `应用草稿缺少：${k}`)
  await shot('hub-02-app-draft')
  await card.getByRole('button', { name: '生成并挂载' }).click()
  const result = await waitResult(20000)
  const rt = await result.innerText()
  assert(rt.includes('设备点检应用') && rt.includes('已挂载') && rt.includes('custom-cmms-01'), '应用挂载结果卡片不正确')
  await shot('hub-03-app-mounted')
  const ws = await apiFetch('/apps/custom-cmms-01/workspace')
  assert(ws.status === 200 && ws.data.custom === true && ws.data.views.length === 4, '应用工作区数据不符')
  assert(ws.data.views.map((v) => v.label).sort().join(',') === ['维修工单', '点检记录', '备件库存', '设备台账'].sort().join(','), '动态应用视图与自然语言描述不一致')
  assert(ws.data.views.find((v) => v.resource === 'work_orders').rows.length >= 3, '动态应用维修工单无真实数据')
  await result.getByRole('button', { name: '打开应用' }).click()
  await waitHash('#/apps/custom-cmms-01')
  await waitText('设备点检应用')
  await waitText('AI 生成应用', 10000)
  await waitText('WO-2025-0148', 10000)
  assert((await page.locator('.ant-tabs-tab').count()) >= 4, '动态应用数据视图页签不足')
  await page.locator('.ant-tabs-tab', { hasText: '设备台账' }).click()
  await waitText('C-201', 8000)
  const searchInput = page.locator('input[placeholder^="在「设备台账」中筛选"]')
  await searchInput.fill('C-201')
  await page.waitForTimeout(250)
  const row = page.locator('.ant-table-tbody tr.ant-table-row:visible').filter({ hasText: 'C-201' }).first()
  await row.locator('td').nth(1).click()
  await page.locator('.ant-drawer-content').waitFor({ state: 'visible', timeout: 8000 })
  await waitText('记录详情', 6000)
  await page.locator('.ant-drawer-close').click()
  await page.locator('.ant-drawer-content').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
  const dlPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null)
  await page.getByRole('button', { name: '导出 CSV' }).click()
  const dl = await dlPromise
  assert(dl, '动态应用 CSV 导出未触发下载')
  await waitText('交给超级智能体中枢继续处理', 8000)
  await shot('hub-04-dynamic-app')
})

await step('挂载生效验证：工作台快捷应用优先展示、应用中心展示 AI 生成应用并支持筛选', async () => {
  await openAs('u_admin', '/')
  await waitText('北极星指标')
  await waitText('超级智能体中枢 · 万物皆插件', 8000)
  const quickCard = page.locator('.wb-card', { hasText: '快捷应用（按岗位推荐）' }).locator('.wb-clickable').filter({ hasText: '设备点检应用' }).first()
  await quickCard.waitFor({ state: 'visible', timeout: 8000 })
  await quickCard.click()
  await waitHash('#/apps/custom-cmms-01')
  await waitText('设备点检应用', 8000)
  const wb = await apiFetch('/workbench')
  assert(wb.data.quickApps.some((a) => a.key === 'custom-cmms-01' && a.custom && a.mounted), '工作台接口 quickApps 未包含挂载应用')
  assert(wb.data.hubCounts && wb.data.hubCounts.customApps >= 1, '工作台缺少插件统计')
  await openAs('u_admin', '/apps')
  await waitText('应用中心')
  const card = page.locator('.wb-card.wb-clickable').filter({ hasText: '设备点检应用' }).first()
  await card.waitFor({ state: 'visible', timeout: 8000 })
  assert((await card.innerText()).includes('AI 生成应用'), '应用中心自定义应用缺少 AI 生成标记')
  await page.getByRole('button', { name: /AI 生成（1）/ }).click()
  await page.waitForTimeout(250)
  assert((await page.locator('.wb-card.wb-clickable').filter({ hasText: '设备点检应用' }).count()) === 1, '应用中心 AI 生成筛选异常')
  await shot('hub-05-app-center')
})

await step('插件目录管理：应用页签中下线/重新挂载自定义应用', async () => {
  await openAs('u_admin', '/hub')
  await page.locator('.hub-plugin-tabs .ant-tabs-tab', { hasText: '应用' }).click()
  await page.waitForTimeout(300)
  const row = page.locator('.hub-plugin-row').filter({ hasText: '设备点检应用' }).first()
  await row.waitFor({ state: 'visible', timeout: 8000 })
  assert((await row.innerText()).includes('已挂载'), '插件目录未显示应用已挂载')
  await row.getByRole('button', { name: '下线' }).click()
  await waitToast('应用已下线')
  let apps = await apiFetch('/apps')
  assert(apps.data.apps.find((a) => a.key === 'custom-cmms-01').mounted === false, '下线后应用 mounted 应为 false')
  await page.waitForTimeout(500)
  await page.locator('.hub-plugin-row').filter({ hasText: '设备点检应用' }).first().getByRole('button', { name: '挂载' }).click()
  await waitToast('应用已挂载')
  apps = await apiFetch('/apps')
  assert(apps.data.apps.find((a) => a.key === 'custom-cmms-01').mounted === true, '重新挂载失败')
})

let skillId = ''
await step('自然语言创建技能并上架：草稿卡片 → 保存并上架 → 技能中心落库', async () => {
  await openAs('u_admin', '/hub')
  await sendHub('帮我创建一个设备润滑管理技能并上架，沉淀 M-101 润滑判断与处置流程')
  const card = await waitDraft(75000)
  const txt = await card.innerText()
  assert(txt.includes('技能草稿') && txt.includes('设备润滑管理技能'), '技能草稿卡片信息不正确')
  await shot('hub-06-skill-draft')
  await card.getByRole('button', { name: '保存并上架' }).click()
  const result = await waitResult(20000)
  assert((await result.innerText()).includes('已上架'), '技能上架结果卡片异常')
  const skills = await apiFetch('/skills')
  const created = skills.data.skills.find((s) => s.source === '超级智能体中枢' && s.name.includes('设备润滑管理'))
  assert(created && created.status === '已上架', '技能中心未查到中枢生成并上架的技能')
  skillId = created.id
  await shot('hub-07-skill-created')
})

let agentId = ''
await step('“用它生成智能体”：结果卡片预填 → 智能体草稿自动绑定新技能 → 创建并上线 → 打开智能体对话', async () => {
  const result = page.locator('.hub-result-card').filter({ hasText: '设备润滑管理技能' }).first()
  await result.getByRole('button', { name: '用它生成智能体' }).click()
  await page.waitForTimeout(500)
  const ta = page.locator('.hub-composer textarea').first()
  const val = await ta.inputValue()
  assert(val.includes('用技能「设备润滑管理技能」创建一个智能体'), `预填提示不正确：${val}`)
  await page.locator('.hub-composer button.ant-btn-primary').first().click()
  const card = await waitDraft(75000)
  const txt = await card.innerText()
  assert(txt.includes('智能体草稿') && txt.includes('关联技能'), '智能体草稿卡片缺少关联技能信息')
  assert(txt.includes(skillId), '智能体草稿未自动绑定刚创建的中枢技能')
  await shot('hub-08-agent-draft')
  await card.getByRole('button', { name: '创建并上线' }).click()
  const r = await waitResult(20000)
  assert((await r.innerText()).includes('已上线'), '智能体上线结果卡片异常')
  const agents = await apiFetch('/agents')
  const created = agents.data.agents.find((a) => a.source === '超级智能体中枢' && (a.skills || []).includes(skillId))
  assert(created && created.status === '已上线', '智能体中心未查到中枢生成并上线的智能体')
  agentId = created.id
  await r.getByRole('button', { name: '使用该智能体' }).click()
  await waitHash('#/chat?agent=')
  await page.locator('.agent-welcome').waitFor({ state: 'visible', timeout: 12000 })
  await waitText(created.name, 8000)
  await shot('hub-09-agent-chat')
})

await step('普通岗位（设备工程师）：自然语言生成并挂载应用；技能只能保存草稿待管理员上架', async () => {
  await openAs('u_equip', '/hub')
  await sendHub('帮我做一个设备故障分析应用，查看 CMMS 故障记录和设备台账并挂载到工作台')
  const card = await waitDraft(30000)
  const txt = await card.innerText()
  assert(txt.includes('设备故障分析应用') && txt.includes('故障记录'), '普通岗位应用草稿不正确')
  await card.getByRole('button', { name: '生成并挂载' }).click()
  const r = await waitResult(20000)
  assert((await r.innerText()).includes('已挂载'), '普通岗位挂载应用失败')
  const apps = await apiFetch('/apps', { userId: 'u_equip' })
  const newApp = apps.data.apps.find((a) => a.custom && a.mounted && a.name.includes('设备故障分析'))
  assert(newApp, '普通岗位生成的应用未挂载到应用中心')
  assert((await apiFetch('/apps/' + newApp.key + '/workspace', { userId: 'u_equip' })).status === 200, '普通岗位无法打开自己生成的应用')
  // 新对话创建技能（降级为草稿）
  await page.getByRole('button', { name: '新对话' }).click()
  await page.waitForTimeout(300)
  await sendHub('创建一个点检技能并上架')
  const skCard = await waitDraft(75000)
  const skTxt = await skCard.innerText()
  assert(skTxt.includes('技能草稿') && skTxt.includes('普通岗位'), '普通岗位技能草稿治理提示缺失')
  const primary = skCard.getByRole('button', { name: /保存为草稿/ })
  assert(await primary.count(), '普通岗位应为保存草稿按钮')
  await primary.click()
  const skR = await waitResult(20000)
  const rt = await skR.innerText()
  assert(rt.includes('待管理员上架/上线') && rt.includes('未上架'), '普通岗位上架应降级为草稿待管理员确认')
  const skills = await apiFetch('/skills')
  const pendingSkill = skills.data.skills.find((s) => s.source === '超级智能体中枢' && s.status === '未上架' && s.name.includes('点检技能'))
  assert(pendingSkill, '未找到普通岗位保存的未上架技能草稿')
  await shot('hub-10-worker-governance')
})

await step('跨系统任务闭环：诊断 M-101 振动升高并生成工单草案 → 任务详情/交付物/审批草案', async () => {
  await openAs('u_admin', '/hub')
  await sendHub('诊断 M-101 振动升高并生成工单草案')
  const msg = page.locator('.hub-msg.assistant').last()
  await msg.waitFor({ state: 'visible', timeout: 60000 })
  await waitText('查看任务与执行轨迹', 60000)
  const body = await page.locator('.hub-messages').innerText()
  assert(body.includes('设备点检与检修') && body.includes('M-101'), '中枢跨系统任务回复缺少场景/设备信息')
  const goTask = msg.getByRole('button', { name: '查看任务与执行轨迹' })
  await goTask.waitFor({ state: 'visible', timeout: 15000 })
  await goTask.click()
  await waitHash('#/tasks/', 12000)
  await page.waitForTimeout(800)
  const taskText = await page.locator('.wb-main').innerText()
  assert(taskText.length > 200 && (taskText.includes('M-101') || taskText.includes('任务')), '任务详情页未正常加载')
  await shot('hub-11-cross-task')
})

console.log('')
console.log(`超级智能体中枢验收：${results.filter((r) => r.ok).length} 通过 / ${failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) console.log('consoleErrors:', consoleErrors.slice(0, 8))
if (pageErrors.length) console.log('pageErrors:', pageErrors.slice(0, 8))
if (failedResponses.length) console.log('failedResponses:', [...new Set(failedResponses)].slice(0, 8))
if (consoleErrors.length || pageErrors.length || failedResponses.length) failed += 1
fs.writeFileSync(path.join(__dirname, 'hub-acceptance-report.json'), JSON.stringify({ time: new Date().toISOString(), passed: results.filter((r) => r.ok).length, failed, consoleErrors, pageErrors, failedResponses: [...new Set(failedResponses)], results }, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
