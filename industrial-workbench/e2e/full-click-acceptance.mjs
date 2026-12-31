// 全功能逐项点击验收：遍历全部导航/模块/标签页/开关/弹窗/抽屉与去重后的职责边界入口
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787'
const API = process.env.E2E_API || 'http://127.0.0.1:8787'
const CHROME = process.env.CHROME_PATH || [
  '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/microsoft-edge'
].find((p) => fs.existsSync(p)) || (() => { try { return chromium.executablePath() } catch { return '' } })()
const E2E_PASSWORD = process.env.E2E_PASSWORD || 'Workbench@2026!'
const SHOTS_DIR = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS_DIR, { recursive: true })

const results = []
let failed = 0
const consoleErrors = []
const pageErrors = []
const failedRequests = []
const ignoreHttp = [/\/api\/auth\/login$/]

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
async function waitText(text, timeout = 15000) {
  await page.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}
async function waitHash(prefix, timeout = 10000) {
  await page.waitForFunction((p) => location.hash.startsWith(p), prefix, { timeout })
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
    try { await shot(`FAIL-click-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_').slice(0, 26)}`) } catch { /* ignore */ }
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
    return { ok: r.ok, status: r.status }
  }, { uid: userId, pw: E2E_PASSWORD })
  if (!login.ok) throw new Error(`浏览器登录失败（${userId}）：HTTP ${login.status}`)
  await page.goto(`${BASE.replace(/\/$/, '')}/#${hash}`, { waitUntil: 'domcontentloaded' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await page.waitForTimeout(300)
}
async function gotoHash(hash) {
  await page.goto(`${BASE.replace(/\/$/, '')}/#${hash}`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(450)
}
async function closeModal() {
  const modal = page.locator('.ant-modal-wrap:not([style*="display: none"]) .ant-modal').last()
  await modal.locator('.ant-modal-close').first().click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 6000 }).catch(() => {})
}
async function closeDrawer() {
  const drawer = page.locator('.ant-drawer-open .ant-drawer-content').last()
  await drawer.locator('.ant-drawer-close').first().click()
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
page.on('response', (r) => {
  if (r.status() >= 400 && !r.url().includes('/api/auth/session')) {
    if (!ignoreHttp.some((x) => x.test(new URL(r.url()).pathname))) failedRequests.push(`${r.status()} ${r.url()}`)
  }
})

// 预置一个已生成交付物供签署/归档测试（通过 admin 调用受控写审批太重，直接使用种子待签署/待审批交付物）
await openAs('u_admin', '/')
console.log('▶ 全功能逐项点击验收')

await step('登录态与首次登录体验：不强制改密、不出现初始密码提示，管理员导航完整', async () => {
  const body = await page.locator('body').innerText()
  assert(!body.includes('当前为初始密码') && !body.includes('首次登录请') && !body.includes('修改密码以继续') && !body.includes('初始密码'), '首次登录不应出现强制改密或初始密码提示')
  await waitText('北极星指标')
  const menu = await page.locator('.ant-menu-item').allInnerTexts()
  for (const name of ['工作台', '数字孪生厂区', 'AI 对话', '任务与对话', '应用中心', '知识与数据', '技能中心', '智能体', '连接与模型', '企业系统', '交付中心', '审批中心', '运营看板', '治理与审计', '场景工厂', '账号管理', '设置']) {
    assert(menu.some((x) => x.includes(name)), `侧边栏缺少模块：${name}`)
  }
  await shot('click-01-workbench')
})

await step('工作台：8 个快捷应用逐一点击进入并返回 + 新建任务单入口', async () => {
  const quick = page.locator('.wb-card', { hasText: '快捷应用（按岗位推荐）' }).locator('.wb-clickable')
  const count = await quick.count()
  assert(count === 8, `管理员快捷应用应为 8 个，实际 ${count}`)
  const names = []
  for (let i = 0; i < count; i++) names.push((await quick.nth(i).innerText()).split('\n')[0])
  for (const name of names) {
    await gotoHash('/')
    await waitText('北极星指标')
    await page.locator('.wb-card', { hasText: '快捷应用（按岗位推荐）' }).locator('.wb-clickable').filter({ hasText: name }).first().click()
    await waitHash('#/apps/')
    await page.waitForTimeout(350)
    const t = await page.locator('.wb-main').innerText()
    assert(t.includes(name), `快捷应用 ${name} 未进入对应应用`)
  }
  await gotoHash('/')
  await page.getByRole('button', { name: /新建任务单/ }).first().click()
  await waitHash('#/tasks/new')
  await waitText('新建任务单')
})

await step('任务与对话：筛选/新建/任务详情/返回', async () => {
  await openAs('u_admin', '/tasks')
  await waitText('任务与对话')
  await page.locator('.ant-segmented-item').filter({ hasText: '待执行' }).click()
  await page.waitForTimeout(400)
  await page.locator('.ant-segmented-item').filter({ hasText: '全部' }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: /新建任务单/ }).first().click()
  await waitHash('#/tasks/new')
  await waitText('场景与技能')
  await waitText('保存并立即执行')
  await page.getByRole('button', { name: '仅保存任务单' }).click()
  await waitHash('#/tasks/')
  await waitText('任务单（五字段组）')
  await page.waitForTimeout(500)
  await shot('click-02-task-detail')
})

await step('AI 对话：普通对话欢迎页、快捷提示、跨系统问答模式往返、会话列表', async () => {
  await openAs('u_admin', '/chat')
  await waitText('AI 对话')
  await waitText('有什么可以帮你？')
  assert((await page.locator('.chat-suggest-card').count()) === 10, '欢迎页快捷卡片应为 10 张')
  await page.locator('.chat-topsbar, .chat-topbar, .chat-header').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
  await page.getByRole('button', { name: /跨系统数据问答/ }).first().click()
  await page.locator('.chat-qa-page').waitFor({ state: 'visible', timeout: 8000 })
  await waitText('跨系统 AI 问答 · 读取全部企业系统')
  await page.getByRole('button', { name: /返回 AI 对话/ }).click()
  await waitText('有什么可以帮你？')
  await page.getByRole('button', { name: /新对话/ }).first().click()
  await page.waitForTimeout(300)
  await shot('click-03-chat')
})

await step('应用中心：8 个应用卡/无重复评分标签 + 应用工作台去重场景上下文 + 场景规划入口', async () => {
  await openAs('u_admin', '/apps')
  await waitText('应用中心')
  const cards = page.locator('.wb-card.wb-hover-card.wb-clickable')
  assert((await cards.count()) === 8, `应用中心应为 8 个应用，实际 ${await cards.count()}`)
  const body = await page.locator('body').innerText()
  assert(!body.includes('价值 9') && !body.includes('可行性 8'), '应用中心不应重复展示场景工厂评分标签')
  await cards.filter({ hasText: '设备点检与检修' }).first().click()
  await waitHash('#/apps/equipment')
  await page.locator('[data-testid="app-scenario-context"]').waitFor({ state: 'visible', timeout: 8000 })
  await waitText('护栏与红线')
  await page.getByRole('button', { name: '查看场景规划详情' }).click()
  await waitHash('#/scenarios')
  await page.waitForFunction(() => location.hash.includes('key=equipment'), null, { timeout: 8000 })
  await waitText('场景工厂')
  await page.getByRole('button', { name: '进入应用运行' }).click()
  await waitHash('#/apps/equipment')
  await waitText('设备点检与检修')
  await shot('click-04-apps')
})

await step('知识与数据：四个 Tab、条款搜索、语义模型、指标字典、知识维度数据质量与归口链接', async () => {
  await openAs('u_admin', '/knowledge')
  await waitText('知识与数据中心')
  await page.getByPlaceholder(/M-101|知识|条款|关键字/).first().fill('振动')
  await page.getByRole('button', { name: /检索/ }).first().click().catch(() => {})
  await page.getByRole('tab', { name: '语义模型与指标字典' }).click()
  await waitText('设备对象模型（设备 / 测点 / 位号）')
  await waitText('指标字典（ISO 22400 / 企业口径）')
  await page.getByRole('tab', { name: '数据质量' }).click()
  await waitText('知识与语义质量检查项')
  const qText = await page.locator('body').innerText()
  assert(qText.includes('审计链完整性') && qText.includes('归口'), '数据质量页应给出平台检查归口说明')
  assert((await page.getByText('连接器可用率', { exact: true }).count()) <= 1, '连接器可用率不应重复作为独立检查项展示')
  await page.locator('button', { hasText: '前往连接与模型' }).last().click()
  await waitHash('#/connections')
  await shot('click-05-knowledge')
})

await step('连接与模型：连接器健康检查/数据契约、综合调度、模型网关路由预览、无重复企业系统/配额大卡', async () => {
  await waitText('连接与模型中心')
  assert((await page.getByRole('tab', { name: /企业系统/ }).count()) === 0, '企业系统视图不应重复出现在连接与模型')
  await page.getByRole('button', { name: /前往企业系统（11）/ }).waitFor({ state: 'visible' })
  await page.getByRole('button', { name: '健康检查' }).first().click()
  await waitText('健康检查 · ')
  await closeModal()
  await page.getByRole('button', { name: '查看数据样例 / 契约' }).first().click()
  await waitText('数据契约与样例 ·')
  await closeModal()
  await page.getByRole('tab', { name: '综合调度' }).click()
  await waitText('跨系统综合调度台')
  await page.waitForFunction(() => document.querySelectorAll('.dispatch-scenario').length === 6, null, { timeout: 8000 })
  await page.locator('.dispatch-scenario').first().click()
  await page.getByRole('tab', { name: /模型网关（7）/ }).click()
  await waitText('路由预览')
  await page.getByRole('button', { name: '路由预览' }).click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: /查看配额与成本/ }).click()
  await waitHash('#/governance')
  await waitText('治理与审计')
  await page.getByRole('tab', { name: '配额与成本' }).click()
  await waitText('模型用量明细')
  await shot('click-06-connections')
})

await step('企业系统：11 套系统卡片逐一点击进入工作台 + 查看资源/时序/健康检查/返回', async () => {
  await gotoHash('/systems')
  await waitText('企业系统集群')
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 10000 })
  const names = []
  for (let i = 0; i < 11; i++) names.push(await page.locator('.sys-card').nth(i).locator('.sys-name, strong, [style*="font-weight"]').first().innerText().catch(async () => (await page.locator('.sys-card').nth(i).innerText()).split('\n')[0]))
  for (let i = 0; i < 11; i++) {
    await gotoHash('/systems')
    await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 10000 })
    await page.locator('.sys-card').nth(i).click()
    await waitHash('#/systems/')
    await page.waitForFunction(() => document.querySelectorAll('.ant-tabs-tab').length >= 1, null, { timeout: 12000 })
    const main = await page.locator('.wb-main').innerText()
    assert(main.length > 200 && main.includes('沙箱模拟系统'), `第 ${i + 1} 个系统业务工作台内容为空`)
    if (i === 0) {
      await page.getByRole('button', { name: '数据资源浏览' }).click()
      await page.waitForFunction(() => document.querySelectorAll('.sys-resource-card').length >= 1, null, { timeout: 12000 })
      await page.getByRole('button', { name: /健康检查/ }).first().click()
      await waitText('健康检查 ·')
      await closeModal()
      await shot('click-07-system-workspace')
    }
  }
})

await step('交付中心：筛选/搜索/预览/下载/签署/归档', async () => {
  await openAs('u_admin', '/artifacts')
  await waitText('交付中心')
  const search = page.getByPlaceholder(/搜索标题/).first()
  await search.fill('8D')
  await search.press('Enter')
  await page.waitForTimeout(500)
  await search.fill('')
  await search.press('Enter')
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '预览' }).first().click()
  await waitText('交付物预览 · ART-')
  await page.locator('.ant-modal-wrap:not([style*="display: none"])').waitFor({ state: 'visible', timeout: 8000 })
  const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null)
  await page.locator('.ant-modal-wrap:not([style*="display: none"])').getByRole('button', { name: /下载 JSON/ }).click()
  const dl = await downloadPromise
  assert(dl, '交付物下载未触发')
  await closeModal()
  // 对待签署/待审批交付物点击签署/归档（admin 有权限）
  const signRow = page.locator('tr', { has: page.getByRole('button', { name: '签署' }) }).first()
  if (await signRow.count()) {
    await signRow.getByRole('button', { name: '签署' }).click()
    await page.waitForTimeout(700)
    const archiveRow = page.locator('tr', { has: page.getByRole('button', { name: '归档' }) }).first()
    if (await archiveRow.count()) {
      await archiveRow.getByRole('button', { name: '归档' }).click()
      await page.waitForTimeout(700)
    }
  }
  await shot('click-08-artifacts')
})

await step('审批中心：状态分段切换、审批明细/影响预览展开', async () => {
  await openAs('u_admin', '/approvals')
  await waitText('审批中心')
  for (const label of ['待审批', '已完成', '已驳回', '全部']) {
    await page.locator('.ant-segmented-item').filter({ hasText: label }).click()
    await page.waitForTimeout(400)
  }
  await page.locator('.ant-segmented-item').filter({ hasText: '待审批' }).click()
  await page.waitForTimeout(400)
  const detailBtn = page.getByRole('button', { name: /展开详情/ }).first()
  if (await detailBtn.count()) {
    await detailBtn.click()
    await page.waitForTimeout(500)
  }
  const pending = await apiFetch('/approvals?status=pending', { userId: 'u_equip' })
  assert(pending.status === 200 && pending.data.approvals.length >= 1, '应存在种子待审批单')
  await shot('click-09-approvals')
})

await step('运营看板：KPI/图表 / 场景包摘要去重与场景工厂入口', async () => {
  await openAs('u_admin', '/operations')
  await waitText('运营看板')
  await waitText('北极星指标')
  await page.locator('[data-testid="operations-scenarios-summary"]').waitFor({ state: 'visible', timeout: 8000 })
  assert((await page.locator('[data-testid="operations-scenarios-summary"]').innerText()).includes('前往场景工厂维护'), '运营看板缺少场景工厂入口')
  assert((await page.locator('[data-testid="operations-scenarios-summary"]').locator('.ant-progress').count()) === 0, '运营看板不应重复渲染阶段门进度条')
  await page.getByRole('button', { name: /前往场景工厂维护/ }).click()
  await waitHash('#/scenarios')
  await shot('click-10-operations')
})

await step('治理与审计：审计日志筛选/校验/明细、权限矩阵、配额与成本、数据分类分级', async () => {
  await openAs('u_admin', '/governance')
  await waitText('治理与审计')
  await page.getByRole('button', { name: '校验审计链' }).click()
  await page.waitForTimeout(900)
  const t = await page.locator('body').innerText()
  assert(/校验通过|审计链.*通过|有效的/.test(t) || t.includes('HMAC'), '审计链校验未给出通过反馈')
  const firstRow = page.locator('.ant-table-tbody tr.ant-table-row').first()
  if (await firstRow.count()) {
    await firstRow.click()
    await page.waitForTimeout(500)
    await closeModal()
  }
  await page.getByRole('tab', { name: '权限矩阵' }).click()
  await waitText('动作分级与审批角色')
  await page.getByRole('tab', { name: '配额与成本' }).click()
  await waitText('模型用量明细')
  await page.getByRole('tab', { name: '数据分类分级' }).click()
  await waitText('审计保留与合规基线')
  await shot('click-11-governance')
})

await step('场景工厂：8 项清单/矩阵选择/阶段门勾选/场景包/进入应用运行', async () => {
  await gotoHash('/scenarios')
  await waitText('场景优先级矩阵')
  await waitText('场景清单')
  const items = page.locator('.wb-hover-card.wb-clickable', { hasText: '价值 ' })
  assert((await items.count()) === 8, `场景清单应为 8 项，实际 ${await items.count()}`)
  await items.filter({ hasText: '质量分析与 8D' }).first().click()
  await waitText('任务链（工作流）')
  await waitText('基线 / 目标 / 验收')
  const before = await page.locator('.ant-checkbox-checked').count()
  await page.locator('.ant-checkbox-input').first().click()
  await page.waitForTimeout(800)
  const after = await page.locator('.ant-checkbox-checked').count()
  assert(before !== after, '阶段门检查项勾选未生效')
  await page.getByRole('button', { name: '进入应用运行' }).click()
  await waitHash('#/apps/quality')
  await waitText('质量分析与 8D')
  await shot('click-12-scenarios')
})

await step('交付/治理之外模块：设置角色概览去重与入口、账号管理弹窗、技能/智能体抽屉、数字孪生入口', async () => {
  await openAs('u_admin', '/settings')
  await waitText('租户与部署')
  await waitText('用户与角色（七类核心用户 + 超级管理员）')
  await page.locator('[data-testid="settings-role-overview"]').waitFor({ state: 'visible', timeout: 8000 })
  assert((await page.locator('[data-testid="settings-role-overview"] .ant-table').count()) === 0, '设置页不应重复渲染用户明细表')
  await page.getByRole('button', { name: '查看权限矩阵' }).click()
  await waitHash('#/governance')
  await waitText('治理与审计')
  await openAs('u_admin', '/settings')
  await page.getByRole('button', { name: '前往账号管理' }).click()
  await waitHash('#/accounts')
  await waitText('账号管理')
  await waitText('超级管理员专用')
  await page.getByRole('button', { name: /新增账号/ }).first().click()
  await waitText('新增账号')
  await closeModal()
  const editBtn = page.locator('.ant-table-tbody tr.ant-table-row').first().locator('button', { hasText: '编辑' })
  if (await editBtn.count()) {
    await editBtn.click()
    await page.waitForTimeout(400)
    await closeModal()
  }
  await shot('click-13-settings-accounts')

  await openAs('u_admin', '/skills')
  await waitText('技能中心')
  await page.getByRole('button', { name: /导入 Skill/ }).first().click()
  await page.waitForTimeout(500)
  await closeModal()
  await page.getByRole('button', { name: /对话创建技能/ }).first().click()
  await page.waitForTimeout(500)
  await closeDrawer()
  await page.getByPlaceholder(/搜索技能/).fill('设备')
  await page.getByPlaceholder(/搜索技能/).press('Enter')
  await page.waitForTimeout(500)
  await page.locator('.wb-card.wb-hover-card.wb-clickable').first().click()
  await page.waitForTimeout(700)
  await waitText('导出 SKILL.md')
  await closeDrawer()

  await openAs('u_admin', '/agents')
  await waitText('智能体中心')
  for (const l of ['L1', 'L2', 'L3', '全部']) {
    const b = page.getByRole('button', { name: new RegExp('^' + l) }).first()
    if (await b.count()) { await b.click(); await page.waitForTimeout(200) }
  }
  await page.getByRole('button', { name: /创建智能体/ }).first().click()
  await page.waitForTimeout(500)
  await closeDrawer()
  await page.getByPlaceholder(/搜索智能体/).fill('设备')
  await page.getByPlaceholder(/搜索智能体/).press('Enter')
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /去使用/ }).first().click()
  await waitHash('#/chat')
  await page.waitForTimeout(600)
  await shot('click-14-skills-agents')

  await openAs('u_admin', '/')
  await page.locator('.ant-menu-item', { hasText: '数字孪生厂区' }).click()
  await waitHash('#/twin')
  await page.locator('[data-testid="twin-map-svg"]').waitFor({ state: 'visible', timeout: 12000 })
  await waitText('数字孪生厂区 · 苏州一号工厂')
})

await step('修改密码弹窗与退出重登：无免密切换、首次登录不强制改密', async () => {
  await openAs('u_admin', '/')
  await page.locator('header.wb-topbar').getByText('超级管理员', { exact: true }).last().click()
  await page.getByText('修改密码', { exact: true }).click()
  await waitText('修改登录密码')
  await closeModal()
  await page.locator('header.wb-topbar').getByText('超级管理员', { exact: true }).last().click()
  await page.getByText('退出登录', { exact: true }).click()
  await waitText('账号登录')
  assert((await page.getByText(/切换为/).count()) === 0, '不应存在免密切换身份入口')
  await page.locator('.wb-card.wb-hover-card.wb-clickable').filter({ hasText: '张明远' }).first().click()
  await page.locator('input[placeholder="请输入登录密码"]').fill(E2E_PASSWORD)
  await page.locator('button', { hasText: '登录工作台' }).click()
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await waitText(/你好，张明远/)
  const t = await page.locator('body').innerText()
  assert(!t.includes('当前为初始密码') && !t.includes('请尽快在右上角菜单修改密码'), '首次登录不应提示/强制修改密码')
  await shot('click-15-relogin')
})

await browser.close()
const summary = {
  time: new Date().toISOString(),
  base: BASE,
  passed: results.filter((r) => r.ok).length,
  failed,
  results,
  consoleErrors,
  pageErrors,
  failedRequests: [...new Set(failedRequests)]
}
fs.writeFileSync(path.join(__dirname, 'full-click-acceptance-report.json'), JSON.stringify(summary, null, 2))
console.log(`\n验收结果：${summary.passed} 通过 / ${summary.failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length} · failedRequests=${summary.failedRequests.length}`)
if (consoleErrors.length) console.log('Console errors:', consoleErrors.slice(0, 5))
if (pageErrors.length) console.log('Page errors:', pageErrors.slice(0, 5))
if (summary.failedRequests.length) console.log('Failed requests:', summary.failedRequests.slice(0, 8))
if (failed || consoleErrors.length || pageErrors.length || summary.failedRequests.length) process.exitCode = 1
