// 场景优先级矩阵（文字不重叠）与 Codex 风格 AI 对话端到端验收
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

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => pageErrors.push(err.message))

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

async function settle(timeout = 20000) {
  await page.waitForFunction(() => !document.querySelector('.chat-caret'), null, { timeout })
  await page.waitForTimeout(150)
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
assert(reset.status === 200 && reset.data?.ok, '演示数据重置失败')

console.log('A. 场景优先级矩阵')

await step('场景工厂矩阵：编号气泡 + 清单编号映射，无长名称互相重叠', async () => {
  await openAs('u_manager', '/scenarios')
  await waitText('场景优先级矩阵')
  await waitText('编号与矩阵一致')
  await waitText('气泡内编号对应右侧场景清单')
  await page.locator('canvas').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(1000)
  const items = page.locator('.wb-hover-card.wb-clickable')
  const count = await items.count()
  assert(count === 8, `场景清单应为 8 项，实际 ${count}`)
  const firstText = await items.first().innerText()
  assert(firstText.includes('1') && firstText.includes('设备点检与检修'), '场景清单缺少编号 1 映射')
  await shot('36-scenarios-matrix')
  await items.filter({ hasText: '质量分析与 8D' }).first().click()
  await waitText('任务链（工作流）')
  await waitText('基线 / 目标 / 验收')
  const detailText = await page.locator('.wb-main').innerText()
  assert(detailText.includes('质量分析与 8D') && detailText.includes('同类问题重复发生率'), '点击场景后详情未联动更新')
  await shot('37-scenarios-detail')
})

console.log('B. Codex 风格 AI 对话')

await step('进入 AI 对话：导航入口 + 欢迎页 + 快捷提示卡片', async () => {
  await openAs('u_equip', '/')
  await page.locator('.ant-menu-item', { hasText: 'AI 对话' }).click()
  await page.waitForURL(/\/chat/, { timeout: 10000 })
  await waitText('有什么可以帮你？')
  const cards = page.locator('.chat-suggest-card')
  assert((await cards.count()) === 10, `快捷提示卡片应为 10 张，实际 ${await cards.count()}`)
  await waitText('写操作只生成草案并进入审批')
  await shot('38-chat-welcome')
})

await step('对话第一轮：设备诊断 → 识别场景 + 任务单 + 步骤 + 引用 + 产物 + 待审批', async () => {
  await page.locator('.chat-suggest-card', { hasText: '诊断 M-101 振动升高并生成工单草案' }).click()
  await waitBody('已识别为「设备点检与检修」场景', 30000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 30000 })
  await settle()
  const main = await page.locator('.chat-messages').innerText()
  assert(main.includes('轴承磨损 / 润滑不良'), '回复缺少根因结论')
  assert(main.includes('设备诊断报告'), '缺少设备诊断报告产物卡片')
  assert(main.includes('工单草案'), '缺少工单草案产物卡片')
  assert(main.includes('已生成写操作草案，等待人工审批'), '缺少审批提示')
  assert(main.includes('关联任务') && main.includes('待审批'), '缺少关联任务信息')
  assert(main.includes('执行步骤（6 步）'), '缺少 Codex 风格执行步骤折叠块')
  assert(main.includes('参考来源（4 条'), '缺少引用来源折叠块')
  const sessions = page.locator('.chat-session-item')
  assert((await sessions.count()) === 1, '会话列表应有 1 个新会话')
  const sText = await sessions.first().innerText()
  assert(sText.includes('诊断 M-101'), '会话标题未自动生成')
  await shot('39-chat-equipment')

  await page.locator('.chat-step-toggle', { hasText: '执行步骤' }).first().click()
  await waitText('根因假设与方案')
  await waitText('context.assemble').catch(async () => {
    await waitBody('上下文装配')
  })
  await shot('40-chat-steps')

  await page.locator('.chat-artifact-card').first().click()
  await waitText(/交付物预览 · ART-/, 15000)
  await waitText('结构化数据（JSON）')
  await waitText('人工复核点')
  await shot('41-chat-artifact-preview')
  await page.locator('.ant-modal-close').click()
  await page.waitForTimeout(300)
})

await step('多轮上下文：再生成一份工单草案（继承 M-101 设备与场景）', async () => {
  const ta = page.locator('.chat-composer textarea')
  await ta.fill('再生成一份工单草案')
  await ta.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.chat-approval').length >= 2, null, { timeout: 30000 })
  await settle()
  const users = page.locator('.chat-msg.user')
  assert((await users.count()) === 2, `应有 2 条用户消息，实际 ${await users.count()}`)
  const assistantText = await page.locator('.chat-messages').innerText()
  assert((assistantText.match(/已识别为「设备点检与检修」场景/g) || []).length >= 2, '第二条消息未沿用设备场景')
  assert(assistantText.includes('M-101'), '第二条消息未继承 M-101 上下文')
  await shot('42-chat-multiturn')
})

await step('新对话：质量 8D 场景（8D 报告与参数证据）', async () => {
  await page.getByRole('button', { name: /新对话/ }).click()
  await waitText('有什么可以帮你？')
  await page.locator('.chat-suggest-card', { hasText: '分析批次 B20261218 烧结裂纹并生成 8D 报告' }).click()
  await waitBody('已识别为「质量分析与 8D」场景', 30000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 30000 })
  await settle()
  const text = await page.locator('.chat-messages').innerText()
  assert(text.includes('8D 报告'), '缺少 8D 报告产物卡片')
  assert(text.includes('冷却速率'), '缺少参数偏差证据')
  assert(text.includes('完成 8D 草案'), '缺少场景结论摘要')
  assert((await page.locator('.chat-approval').count()) === 0, '质量 8D 场景不应出现写操作审批提示')
  await shot('43-chat-quality')
})

await step('新对话：SOP 场景（问题理解 + 现行条款 + 变更评估草稿）', async () => {
  await page.getByRole('button', { name: /新对话/ }).click()
  await waitText('有什么可以帮你？')
  const ta = page.locator('.chat-composer textarea')
  await ta.fill('烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？')
  await page.locator('.chat-composer-inputrow button').click()
  await waitBody('已识别为「工艺 SOP 助手」场景', 30000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 30000 })
  await settle()
  const text = await page.locator('.chat-messages').innerText()
  assert(text.includes('超出标准范围'), 'SOP 回复缺少超窗口判定')
  assert(text.includes('SOP 操作卡'), '缺少 SOP 操作卡产物卡片')
  assert(text.includes('变更评估草稿'), '缺少变更评估草稿')
  await shot('44-chat-sop')
})

await step('新对话：查询意图（我的待办审批）与帮助意图（你能做什么）', async () => {
  await page.getByRole('button', { name: /新对话/ }).click()
  await waitText('有什么可以帮你？')
  const ta = page.locator('.chat-composer textarea')
  await ta.fill('我的待办审批有哪些？')
  await ta.press('Enter')
  await waitBody('当前没有由你审批的待办事项', 20000)
  await settle()
  const approvalsText = await page.locator('.chat-answer').last().innerText()
  assert(approvalsText.includes('职责分离'), '待办查询未说明职责分离（申请人不能审批本人申请）')
  assert(approvalsText.includes('审批中心'), '待办查询缺少引导')
  await shot('45-chat-query-approvals')

  await page.getByRole('button', { name: /新对话/ }).click()
  await waitText('有什么可以帮你？')
  const ta2 = page.locator('.chat-composer textarea')
  await ta2.fill('你能做什么？')
  await ta2.press('Enter')
  await waitBody('可以这样问我', 20000)
  await settle()
  const helpText = await page.locator('.chat-answer').last().innerText()
  assert(helpText.includes('设备') && helpText.includes('安全') && helpText.includes('我的待办'), '帮助回复缺少场景清单')
  await shot('46-chat-help')
})

await step('会话持久化与切换：刷新后保留 + 点击会话恢复历史', async () => {
  const sessionItems = page.locator('.chat-session-item')
  const count = await sessionItems.count()
  assert(count >= 5, `应有至少 5 个会话，实际 ${count}`)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await waitBody('可以这样问我', 15000)
  await settle()
  await page.locator('.chat-session-item', { hasText: '诊断 M-101' }).first().click()
  await waitBody('轴承磨损 / 润滑不良', 15000)
  await settle()
  const text = await page.locator('.chat-messages').innerText()
  assert(text.includes('已生成写操作草案，等待人工审批'), '切换会话后未恢复历史审批卡片')
  await shot('47-chat-sessions')
})

await step('多用户隔离：质量工程师看不到设备工程师的会话，越权 API 返回 403', async () => {
  const sessions = await apiFetch('/chat/sessions', { userId: 'u_equip' })
  const sid = sessions.data.sessions[0]?.id
  assert(!!sid, '设备工程师应存在会话')
  const denied = await apiFetch(`/chat/sessions/${sid}`, { userId: 'u_quality' })
  assert(denied.status === 403, `越权访问会话应返回 403，实际 ${denied.status}`)
  await openAs('u_quality', '/chat')
  await waitText('有什么可以帮你？')
  assert((await page.locator('.chat-session-item').count()) === 0, '质量工程师不应看到其他用户会话')
  await shot('48-chat-isolation')
})

await step('后端数据核对：对话生成的任务/审批齐全，审计链有效', async () => {
  const tasks = await apiFetch('/tasks', { userId: 'u_equip' })
  assert(tasks.status === 200 && tasks.data.total >= 10, `对话后任务总数应 ≥10，实际 ${tasks.data.total}`)
  const chatTasks = tasks.data.tasks.filter((t) => String(t.title).startsWith('对话任务'))
  assert(chatTasks.length >= 4, `应至少创建 4 个对话任务，实际 ${chatTasks.length}`)
  const pending = await apiFetch('/approvals?status=pending', { userId: 'u_equip' })
  assert(pending.data.approvals.length >= 3, `待审批应 ≥3，实际 ${pending.data.approvals.length}`)
  const verify = await apiFetch('/audit/verify', { userId: 'u_itot' })
  assert(verify.data.valid === true, '审计链校验失败')
  const audit = await apiFetch('/audit?limit=200', { userId: 'u_itot' })
  assert(audit.data.logs.some((l) => l.action === 'chat.message'), '审计日志缺少 chat.message 记录')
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
  screenshots: fs.readdirSync(SHOTS_DIR).filter((f) => /^(3[6-9]|4[0-9])-chat|^(3[6-9])-scenarios/.test(f)).length
}
fs.writeFileSync(path.join(__dirname, 'chat-acceptance-report.json'), JSON.stringify(summary, null, 2))
console.log(`\n验收结果：${summary.passed} 通过 / ${summary.failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) {
  console.log('Console errors (first 5):')
  consoleErrors.slice(0, 5).forEach((e) => console.log(' -', e.slice(0, 300)))
}
if (pageErrors.length) {
  console.log('Page errors (first 5):')
  pageErrors.slice(0, 5).forEach((e) => console.log(' -', e.slice(0, 300)))
}
process.exit(failed > 0 || pageErrors.length > 0 ? 1 : 0)
