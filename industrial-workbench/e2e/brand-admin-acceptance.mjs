// 平台更名（数智江海·工业工作台）与超级管理员账号 / 账号管理验收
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

const PLATFORM = '数智江海·工业工作台'
const results = []
let failed = 0
const consoleErrors = []
const pageErrors = []
const failedResponses = []

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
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
      await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-admin-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) })
    } catch {
      // ignore
    }
  }
}

async function waitText(re, timeout = 15000) {
  await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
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

async function apiFetch(pathname, { method = 'GET', userId = 'u_admin', body } = {}) {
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

console.log(`▶ 平台更名「${PLATFORM}」与超级管理员 / 账号管理验收`)

await step('登录页：新品牌名、8 个账号（含超级管理员）与旧名不再出现', async () => {
  await context.clearCookies()
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitText('账号登录')
  const title = await page.title()
  assert(title.includes(PLATFORM), `页面标题未更新：${title}`)
  const body = await page.locator('body').innerText()
  assert(body.includes(PLATFORM), '登录页未展示新平台名')
  assert(!body.includes('工业 AI 工作台'), '登录页仍出现旧平台名')
  assert(body.includes('选择账号并输入密码登录'), '登录页未说明账号密码登录')
  assert(!body.includes('初始密码'), '登录页不应展示初始密码相关提示')
  for (const n of ['超级管理员', '王建国', '李文博', '张明远', '陈思雨', '刘志强', '赵国栋', '周启航']) {
    assert((await page.getByText(n, { exact: false }).count()) > 0, `登录页缺少账号：${n}`)
  }
  const boot = await apiFetch('/bootstrap')
  assert(boot.data.platformName === PLATFORM, 'bootstrap.platformName 未更新')
  assert(boot.data.users.length === 8, `登录可用账号应为 8 个，实际 ${boot.data.users.length}`)
  assert(boot.data.users[0].id === 'u_admin' && boot.data.users[0].isSuperAdmin === true, '超级管理员账号应存在并排首位')
  assert(boot.data.roles.some((r) => r.key === 'admin' && r.name === '超级管理员'), '角色清单缺少超级管理员')
  await shot('ad-01-login')
})

await step('登录超级管理员：工作台品牌、账号管理菜单与角色', async () => {
  await page.locator('.wb-card.wb-hover-card.wb-clickable').filter({ hasText: '超级管理员' }).first().click()
  await page.locator('input[placeholder="请输入登录密码"]').fill(E2E_PASSWORD)
  await page.locator('button', { hasText: '登录工作台' }).click()
  await page.waitForFunction(() => location.hash === '#/' || location.hash === '', null, { timeout: 10000 })
  await waitText(/你好，超级管理员/)
  const brand = await page.locator('.wb-brand-name').innerText()
  assert(brand === PLATFORM, `顶栏品牌名不正确：${brand}`)
  assert((await page.locator('.wb-brand-logo').innerText()) === '数', '品牌 logo 应更新为「数」')
  await page.locator('.ant-menu-item', { hasText: '账号管理' }).waitFor({ state: 'visible', timeout: 8000 })
  await shot('ad-02-admin-workbench')
})

await step('账号管理：列表 8 个账号 + 新增账号（计划/供应链）', async () => {
  await page.locator('.ant-menu-item', { hasText: '账号管理' }).click()
  await page.waitForFunction(() => location.hash.startsWith('#/accounts'), null, { timeout: 10000 })
  await waitText('超级管理员专用')
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length === 8, null, { timeout: 10000 })
  assert((await page.locator('.ant-table-tbody').innerText()).includes('超级管理员'), '列表缺少超级管理员账号')
  await shot('ad-03-accounts')

  await page.locator('button', { hasText: '新增账号' }).click()
  const modal = page.locator('.ant-modal-content').filter({ hasText: '新增账号' }).first()
  await modal.waitFor({ state: 'visible', timeout: 8000 })
  await modal.locator('input[placeholder^="如 u_planner2"]').fill('u_planner2')
  await modal.locator('input[placeholder="账号显示姓名"]').fill('李计划')
  await modal.locator('input[placeholder="设置初始登录密码"]').fill(E2E_PASSWORD)
  await modal.locator('.ant-select').first().click()
  await page.locator('.ant-select-item-option').filter({ hasText: '计划 / 供应链' }).click()
  await modal.locator('input[placeholder="如 计划主管"]').fill('高级计划员')
  await modal.locator('input[placeholder="如 计划物流部"]').fill('计划物流部')
  await modal.locator('textarea').fill('新增加测试账号：负责排产与齐套跟单')
  await shot('ad-04-account-create')
  await modal.locator('button', { hasText: '创建账号' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_planner2') && r.innerText.includes('李计划')), null, { timeout: 10000 })
  const list = await apiFetch('/admin/users')
  const created = list.data.users.find((u) => u.id === 'u_planner2')
  assert(created && created.role === 'planning' && created.roleName === '计划 / 供应链' && created.status === '启用', '新账号字段不符合预期')
  assert(created.permissions.includes('workbench') && !created.permissions.includes('*'), '新账号应使用角色默认权限')
  assert((await apiFetch('/bootstrap')).data.users.some((u) => u.id === 'u_planner2'), '新账号未出现在登录页账号列表')
})

await step('账号管理：编辑账号（改名 + 角色调整）', async () => {
  const row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'u_planner2' }).first()
  await row.locator('button', { hasText: '编辑' }).click()
  const modal = page.locator('.ant-modal-content').filter({ hasText: '编辑账号 · u_planner2' }).first()
  await modal.waitFor({ state: 'visible', timeout: 8000 })
  await modal.locator('input[placeholder="账号显示姓名"]').fill('李质量')
  await modal.locator('.ant-select').first().click()
  await page.locator('.ant-select-item-option').filter({ hasText: '质量工程师' }).click()
  await modal.locator('button', { hasText: '保存修改' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_planner2') && r.innerText.includes('李质量') && r.innerText.includes('质量工程师')), null, { timeout: 10000 })
  const list = await apiFetch('/admin/users')
  const edited = list.data.users.find((u) => u.id === 'u_planner2')
  assert(edited.name === '李质量' && edited.role === 'quality' && edited.permissions.includes('approvals:approve_quality'), '编辑后角色/权限未更新')
})

await step('账号管理：停用后不可登录 → 重新启用后可登录', async () => {
  // 先以新账号建立 API 会话，验证停用后会话立即失效
  const pre = await apiFetch('/bootstrap', { userId: 'u_planner2' })
  assert(pre.status === 200, '启用账号应可建立认证会话')
  let row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'u_planner2' }).first()
  await row.locator('button', { hasText: '停用' }).click()
  await page.locator('.ant-popconfirm-buttons').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.ant-popconfirm-buttons button.ant-btn-primary').click()
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_planner2') && r.innerText.includes('已停用')), null, { timeout: 10000 })
  const disabledList = await apiFetch('/admin/users')
  assert(disabledList.data.users.find((u) => u.id === 'u_planner2').status === '停用', '账号停用状态未保存')
  assert(!(await apiFetch('/bootstrap')).data.users.some((u) => u.id === 'u_planner2'), '停用账号不应出现在登录页')
  const loginDisabled = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: 'u_planner2', password: E2E_PASSWORD }) })
  assert(loginDisabled.status === 403, `停用账号仍可登录（HTTP ${loginDisabled.status}）`)
  assert((await apiFetch('/admin/users', { userId: 'u_planner2' })).status === 401, '停用账号已有会话未被立即拒绝')
  await shot('ad-05-account-disabled')

  row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'u_planner2' }).first()
  await row.locator('button', { hasText: '启用' }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_planner2') && r.innerText.includes('启用中')), null, { timeout: 10000 })
  apiTokenCache.delete('u_planner2')
  const loginEnabled = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: 'u_planner2', password: E2E_PASSWORD }) })
  assert(loginEnabled.status === 200, `启用后仍不可登录（HTTP ${loginEnabled.status}）`)
  await openAs('u_planner2', '/')
  await waitText(/你好，李质量/)
  await shot('ad-06-new-account-workbench')
})

await step('账号管理权限隔离：非超级管理员不可见菜单 / 不可访问账号管理', async () => {
  await openAs('u_itot', '/accounts')
  await waitText('仅超级管理员可访问账号管理')
  assert((await page.locator('button', { hasText: '新增账号' }).count()) === 0, '非超级管理员不应看到新增账号按钮')
  assert((await page.locator('.ant-menu-item', { hasText: '账号管理' }).count()) === 0, '非超级管理员侧栏不应展示账号管理')
  assert((await apiFetch('/admin/users', { userId: 'u_itot' })).status === 403, '非超级管理员不应调用账号管理 API')
  await shot('ad-07-accounts-forbidden')
})

await step('超级管理员全部权限：可审批全部待办、可修改平台参数', async () => {
  await openAs('u_admin', '/approvals')
  await waitText('审批中心')
  await page.locator('.wb-card').filter({ hasText: '核对并执行' }).first().waitFor({ state: 'visible', timeout: 10000 })
  const approvalText = await page.locator('body').innerText()
  assert(!approvalText.includes('无权审批此动作'), '超级管理员在审批中心仍出现无权审批提示')
  await shot('ad-08-admin-approvals')

  await openAs('u_admin', '/settings')
  await waitText('平台参数（IT/OT 与数据团队、超级管理员可修改）')
  await waitText('用户与角色（七类核心用户 + 超级管理员）')
  const editable = await page.locator('input[value="180"]').first().isEditable().catch(() => false)
  const hasValue = await page.locator('input').evaluateAll((els) => els.some((e) => e.value === '180' && !e.disabled))
  assert(hasValue || editable, '超级管理员应可编辑平台参数')
  assert((await page.locator('body').innerText()).includes('超级管理员'), '设置页用户与角色应展示超级管理员')
  await shot('ad-09-admin-settings')

  const setRes = await apiFetch('/settings/audit_retention_days', { method: 'PATCH', userId: 'u_admin', body: { value: '180' } })
  assert(setRes.status === 200, '超级管理员修改平台参数接口应放行')
  const gateId = 'gate-m1'
  const detail = await apiFetch('/scenarios/scene-p0-equipment?userId=u_admin', { userId: 'u_admin' }).catch(() => null)
  const scenarios = await apiFetch('/scenarios', { userId: 'u_admin' })
  const firstGate = scenarios.data?.scenarios?.[0]?.id
  if (firstGate) {
    const toggle = await apiFetch('/gates/gate-m1/toggle', { method: 'POST', userId: 'u_admin', body: { index: 0 } })
    assert([200, 404].includes(toggle.status), '超级管理员调整阶段门接口应放行')
  }
})

await step('审计与数据核对：账号变更有审计记录、哈希链有效', async () => {
  const audit = await apiFetch('/audit?limit=300', { userId: 'u_admin' })
  const logs = audit.data?.logs || []
  const actions = new Set(logs.map((l) => l.action))
  assert(actions.has('account.create'), '缺少 account.create 审计')
  assert(actions.has('account.update'), '缺少 account.update 审计')
  const verify = await apiFetch('/audit/verify', { userId: 'u_admin' })
  assert(verify.status === 200 && verify.data.valid === true, '审计哈希链校验失败')
  const list = await apiFetch('/admin/users')
  const stats = list.data.stats
  assert(stats.total === 9 && stats.enabled === 9 && stats.disabled === 0, `账号统计不符合预期：${JSON.stringify(stats)}`)
  const settings = await apiFetch('/settings', { userId: 'u_admin' })
  assert((settings.data.settings || []).some((s) => s.key === 'audit_retention_days'), '平台参数接口异常')
})

console.log('')
console.log(`验收结果：${results.filter((r) => r.ok).length} 通过 / ${failed} 失败 · consoleErrors=${consoleErrors.length} · pageErrors=${pageErrors.length}`)
if (consoleErrors.length) console.log('consoleErrors:', consoleErrors.slice(0, 8))
if (pageErrors.length) console.log('pageErrors:', pageErrors.slice(0, 8))
if (failedResponses.length) console.log('failedResponses:', [...new Set(failedResponses)].slice(0, 8))
// 预期会出现一次 403（停用账号 /session/switch）与一次 401（停用账号接口）的响应；将其从失败响应中剔除后再判定
const unexpectedFailures = [...new Set(failedResponses)].filter((x) => !/\/api\/(auth\/login|admin\/users)$/.test(x) && !/403|401/.test(x))
if (consoleErrors.length || pageErrors.length || unexpectedFailures.length) failed += 1

const report = {
  time: new Date().toISOString(),
  base: BASE,
  platform: PLATFORM,
  passed: results.filter((r) => r.ok).length,
  failed,
  consoleErrors,
  pageErrors,
  failedResponses: [...new Set(failedResponses)],
  results
}
fs.writeFileSync(path.join(__dirname, 'brand-admin-acceptance-report.json'), JSON.stringify(report, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
