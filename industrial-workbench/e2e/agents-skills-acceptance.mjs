// 智能体去使用 / 对话创建专家（类似 WorkBuddy 专家）/ 技能对话创建 + 导入 + 上架 / 跨系统问答迁移到问答界面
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
      await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-studio-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) })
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
const qaStatus = await apiFetch('/systems/qa/status', { userId: 'u_itot' })
if (qaStatus.status !== 200 || !qaStatus.data?.configured) {
  if (process.env.E2E_REQUIRE_LLM === 'true') assert(false, '外部大模型未配置（/api/systems/qa/status 返回未配置）')
  console.log('SKIP：外部大模型未配置（未设置 LLM_BASE_URL/LLM_MODEL 或 settings.llm_enabled=false），跳过真实模型智能体/技能验收。设置 E2E_REQUIRE_LLM=true 可强制失败。')
  const report = { time: new Date().toISOString(), base: BASE, skipped: true, reason: 'llm_not_configured', passed: 0, failed: 0, results: [] }
  fs.writeFileSync(path.join(__dirname, 'agents-skills-acceptance-report.json'), JSON.stringify(report, null, 2))
  process.exit(0)
}

let newAgent = null
let newSkill = null

console.log('▶ 智能体/技能对话创建与问答界面整合验收')

await step('智能体中心：8 个已上线智能体均有「去使用」按钮，点击进入专属对话', async () => {
  await openAs('u_itot', '/agents')
  await waitText('智能体中心')
  await waitText('设备诊断智能体')
  const useButtons = page.getByRole('button', { name: /去使用/ })
  await page.waitForFunction(() => [...document.querySelectorAll('button')].filter((b) => b.innerText.includes('去使用')).length === 8, null, { timeout: 10000 })
  assert((await useButtons.count()) === 8, '8 个种子智能体均应可去使用')
  const card = page.locator('.wb-card').filter({ hasText: '设备诊断智能体' }).first()
  await card.locator('button', { hasText: '去使用' }).click()
  await page.waitForFunction(() => location.hash.startsWith('#/chat?agent=ag_equipment'), null, { timeout: 10000 })
  await page.locator('.chat-welcome.agent-welcome').waitFor({ state: 'visible', timeout: 10000 })
  await waitText('设备诊断智能体')
  await waitText('你好，我是设备诊断智能体')
  await waitText('设备点检与检修')
  assert((await page.locator('.chat-suggest-card').count()) === 3, '智能体欢迎页应有 3 个建议问题')
  assert((await page.locator('.chat-topbar').innerText()).includes('智能体：设备诊断智能体'), '顶栏未显示智能体标识')
  await shot('as-01-agent-welcome')
})

await step('智能体对话：真实 DeepSeek 按人设 + 关联技能读取系统并回答（含步骤与模型信息）', async () => {
  await page.locator('.chat-suggest-card', { hasText: '诊断 M-101 振动升高原因' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.chat-messages')
    return el && el.innerText.includes('设备诊断智能体') && document.querySelector('.chat-meta-foot') && document.querySelector('.chat-meta-foot').innerText.includes('已读取系统') && !document.querySelector('.chat-caret') && !document.querySelector('.chat-thinking')
  }, null, { timeout: 180000 })
  const main = await page.locator('.chat-messages').innerText()
  assert(main.includes('执行步骤（'), '智能体回答缺少工具执行步骤')
  assert(/M-101/.test(main) && /7\.\d|振动|轴承|备件|检修/.test(main), '智能体回答未包含 M-101 分析')
  assert(main.includes('DeepSeek') || main.includes('deepseek'), '未显示 DeepSeek 模型信息')
  await shot('as-02-agent-chat')
  const sessions = await apiFetch('/chat/sessions', { userId: 'u_itot' })
  const sess = sessions.data.sessions.find((s) => s.agentId === 'ag_equipment')
  assert(sess && sess.agentName === '设备诊断智能体', '会话未绑定/展示智能体信息')
  const detail = await apiFetch(`/chat/sessions/${sess.id}`, { userId: 'u_itot' })
  const assistant = detail.data.messages.filter((m) => m.role === 'assistant').pop()
  assert(assistant.meta?.intentType === 'agent' && assistant.meta?.agentId === 'ag_equipment' && assistant.meta?.agentName === '设备诊断智能体', '回复 meta 未标记智能体')
  assert(assistant.meta?.provider === 'deepseek' && assistant.meta?.model, '智能体回复未走 DeepSeek 模型')
  assert((assistant.steps || []).length >= 1, '智能体回复缺少工具调用步骤')
  assert((assistant.meta?.tokens || 0) > 0, '智能体回复缺少 tokens 统计')
  console.log(`    · 会话 ${sess.id} · ${assistant.steps.length} 次工具调用 · 读取 ${(assistant.meta.systemsRead || []).length}/11 · ${assistant.meta.tokens} tokens`)
})

await step('智能体入口复用：安全培训助手「去使用」显示专属欢迎页', async () => {
  await openAs('u_itot', '/agents')
  const card = page.locator('.wb-card').filter({ hasText: '安全培训助手' }).first()
  await card.locator('button', { hasText: '去使用' }).click()
  await page.waitForFunction(() => location.hash.startsWith('#/chat?agent=ag_safety'), null, { timeout: 10000 })
  await page.locator('.chat-welcome.agent-welcome').waitFor({ state: 'visible', timeout: 10000 })
  const welcome = await page.locator('.chat-welcome.agent-welcome').innerText()
  assert(welcome.includes('安全培训助手') && welcome.includes('高炉煤气区域'), '安全培训助手欢迎页内容不完整')
  await shot('as-03-agent-safety-welcome')
})

await step('创建智能体（对话式）：DeepSeek 生成草稿 → 创建并上线 → 去使用对话', async () => {
  await openAs('u_itot', '/agents')
  await page.getByRole('button', { name: /创建智能体/ }).click()
  await waitText('创建智能体（对话式 · 类似 WorkBuddy 专家）')
  const drawer = page.locator('.ant-drawer-content').filter({ hasText: '创建智能体（对话式' }).first()
  const ta = drawer.locator('textarea[placeholder^="描述你想要的专家"]')
  await ta.fill('帮我创建一位专注高炉喷煤能耗分析的专家，叫能耗管家，语气专业简洁，先给结论再列数据，关联能耗分析技能')
  await drawer.locator('button', { hasText: '发送' }).click()
  await page.waitForFunction(() => {
    const d = document.querySelector('.ant-drawer-content')
    if (!d || !d.innerText.includes('智能体配置草稿')) return false
    return [...d.querySelectorAll('input')].some((i) => i.value.includes('能耗'))
  }, null, { timeout: 120000 })
  await page.locator('button', { hasText: '创建并上线' }).waitFor({ state: 'visible', timeout: 10000 })
  await shot('as-04-agent-create')
  await page.locator('button', { hasText: '创建并上线' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-drawer-open'), null, { timeout: 10000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('能耗管家')), null, { timeout: 15000 })
  const agents = await apiFetch('/agents', { userId: 'u_itot' })
  newAgent = agents.data.agents.find((a) => a.name === '能耗管家')
  assert(newAgent, '新智能体未出现在 /api/agents')
  assert(newAgent.status === '已上线' && newAgent.source === '对话创建', '新智能体状态或来源不正确')
  assert(newAgent.openingMessage && newAgent.systemPrompt && (newAgent.suggestions || []).length >= 2, '新智能体缺少对话人设字段')
  assert(newAgent.code.startsWith('AG-CUSTOM-'), '新智能体编码未生成')
  console.log(`    · 新建智能体 ${newAgent.code} ${newAgent.name} · ${newAgent.level} · 关联技能 ${(newAgent.skillDetails || []).length} 个 · 建议问题 ${newAgent.suggestions.length}`)

  const card = page.locator('.wb-card').filter({ hasText: '能耗管家' }).first()
  await card.locator('button', { hasText: '去使用' }).click()
  await page.waitForFunction((id) => location.hash.includes(`agent=${id}`), newAgent.id, { timeout: 10000 })
  await page.locator('.chat-welcome.agent-welcome').waitFor({ state: 'visible', timeout: 10000 })
  assert((await page.locator('.chat-welcome.agent-welcome').innerText()).includes('能耗管家'), '新智能体欢迎页未显示')
  await shot('as-05-created-agent-welcome')
  const composer = page.locator('.chat-composer textarea')
  await composer.fill('你好，请用一句话介绍你的角色与你可调用的数据能力')
  await page.locator('.chat-composer button.ant-btn-primary').click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.chat-messages')
    return el && document.querySelector('.chat-meta-foot') && !document.querySelector('.chat-caret') && !document.querySelector('.chat-thinking')
  }, null, { timeout: 120000 })
  const main = await page.locator('.chat-messages').innerText()
  assert(/能耗|智能体|数据/.test(main), '新智能体未返回有效回答')
  const sessions = await apiFetch('/chat/sessions', { userId: 'u_itot' })
  const sess = sessions.data.sessions.find((s) => s.agentId === newAgent.id)
  assert(sess, '新智能体会话未保存')
  const detail = await apiFetch(`/chat/sessions/${sess.id}`, { userId: 'u_itot' })
  const assistant = detail.data.messages.filter((m) => m.role === 'assistant').pop()
  assert(assistant.meta?.intentType === 'agent' && assistant.meta?.agentName === '能耗管家' && assistant.meta?.agentId === newAgent.id, '新智能体回复未使用其身份')
  assert(assistant.meta?.provider === 'deepseek', '新智能体未使用 DeepSeek')
  await shot('as-06-created-agent-chat')
})

await step('对话创建技能：DeepSeek 生成 SKILL.md 草稿 → 保存并上架', async () => {
  await openAs('u_itot', '/skills')
  await waitText('技能中心')
  await page.getByRole('button', { name: /对话创建技能/ }).click()
  await waitText('对话创建技能（生成 SKILL.md 技能包）')
  const drawer = page.locator('.ant-drawer-content').filter({ hasText: '对话创建技能（生成 SKILL.md' }).first()
  await drawer.locator('.qa-prompt-chip').first().click()
  await drawer.locator('button', { hasText: '发送' }).click()
  await page.waitForFunction(() => {
    const d = document.querySelector('.ant-drawer-content')
    if (!d) return false
    const inputs = [...d.querySelectorAll('input')]
    const textareas = [...d.querySelectorAll('textarea')]
    return inputs.some((i) => i.value.includes('润滑')) && textareas.some((t) => t.value.includes('---') && t.value.includes('name:'))
  }, null, { timeout: 120000 })
  await page.locator('button', { hasText: '保存并上架' }).waitFor({ state: 'visible', timeout: 10000 })
  await shot('as-07-skill-create')
  await page.locator('button', { hasText: '保存并上架' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-drawer-open'), null, { timeout: 10000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('润滑')), null, { timeout: 15000 })
  const skills = await apiFetch('/skills', { userId: 'u_itot' })
  newSkill = skills.data.skills.find((s) => s.source === '对话创建')
  assert(newSkill, '对话创建的技能未出现在 /api/skills')
  assert(newSkill.status === '已上架' && newSkill.lifecycle === '已发布', '对话创建技能未上架')
  assert(/润滑/.test(newSkill.name), `技能名称不符合预期：${newSkill.name}`)
  const skillDetail = await apiFetch(`/skills/${newSkill.id}`, { userId: 'u_itot' })
  assert(skillDetail.status === 200, '获取新建技能详情失败')
  const md = skillDetail.data.skill.skillMd || ''
  assert(md.startsWith('---') && md.includes('## '), '技能缺少 SKILL.md 结构')
  assert(newSkill.category && newSkill.version && newSkill.owner, '技能缺少基础字段')
  await shot('as-08-skill-created')
  console.log(`    · 新建技能 ${newSkill.key} ${newSkill.name}（${newSkill.category} · ${newSkill.agentLevel} · ${newSkill.version}）· ${newSkill.status} · ${newSkill.source}`)
})

await step('导入技能：上传 SKILL.md → 未上架 → 点击上架', async () => {
  const md = `---
name: bearing-lubrication-check
description: "轴承润滑检查技能包：核对油位、油脂牌号、补加周期与油液化验，生成润滑检查清单与补加建议。"
author: 设备动力部
version: v1.0.0
---

# 轴承润滑检查

> 用法示例：检查 M-101 主轴承润滑状态

## 输入契约

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| equipmentCode | 是 | 设备编码，如 M-101 |
| focus | 否 | 关注项 |

## 输出契约

- 润滑检查清单
- 补加建议与备件领用草案（进入审批）

## 确定性校验（验收规则）

1. 油液水分、铁谱、库存与周期必须来自 LIMS / CMMS / ERP 工具返回数据，不得编造。
2. 备件领用与工单写入必须经审批后执行。

## 回滚

- 审批前可撤回；领料/工单失败按幂等键核实，不重复提交。
`
  const tmpFile = path.join('/tmp/zhanlu', `import-skill-${Date.now()}.md`)
  fs.writeFileSync(tmpFile, md, 'utf8')
  await page.getByRole('button', { name: /导入 Skill/ }).click()
  await waitText('导入技能包（SKILL.md / JSON）')
  const modal = page.locator('.ant-modal-content').filter({ hasText: '导入技能包' }).first()
  await modal.locator('input[type=file]').setInputFiles(tmpFile)
  await page.waitForFunction(() => {
    const m = document.querySelector('.ant-modal-content')
    if (!m) return false
    return m.innerText.includes('已选择') || [...m.querySelectorAll('textarea')].some((t) => t.value.includes('bearing-lubrication-check'))
  }, null, { timeout: 10000 })
  await shot('as-09-skill-import')
  await modal.locator('button', { hasText: '导入技能' }).click()
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 10000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('轴承润滑检查')), null, { timeout: 15000 })
  const skills = await apiFetch('/skills', { userId: 'u_itot' })
  const imported = skills.data.skills.find((s) => s.key === 'bearing-lubrication-check')
  assert(imported, '导入技能未写入 /api/skills')
  assert(imported.status === '未上架' && imported.source === '导入', '导入技能状态/来源应为 未上架/导入')
  assert(imported.owner === '设备动力部' && imported.category === '设备', '导入解析字段不正确')
  assert((imported.inputs || []).includes('equipmentCode') && (imported.acceptance || []).length >= 2, '导入未解析输入契约与验收规则')
  const card = page.locator('.wb-card').filter({ hasText: '轴承润滑检查' }).first()
  assert((await card.innerText()).includes('未上架'), '导入技能卡片应显示未上架')
  await shot('as-10-skill-imported')
  await card.locator('button', { hasText: '上架' }).click()
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('.wb-card')].filter((c) => c.innerText.includes('轴承润滑检查'))
    return cards.length && cards.some((c) => c.innerText.includes('已上架'))
  }, null, { timeout: 10000 })
  const after = await apiFetch('/skills/bearing-lubrication-check', { userId: 'u_itot' })
  assert(after.data.skill.status === '已上架' && after.data.skill.publishedAt, '导入技能上架失败')
  await shot('as-11-skill-published')
  fs.rmSync(tmpFile, { force: true })
})

await step('跨系统问答迁移：系统集成界面不再展示，问答界面提供入口并可读取全部系统', async () => {
  await openAs('u_itot', '/systems')
  await waitText('企业系统集群')
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 10000 })
  assert((await page.locator('.qa-panel').count()) === 0, '企业系统页面不应再展示跨系统问答面板')
  assert(!(await page.locator('body').innerText()).includes('跨系统 AI 问答 · 读取全部企业系统'), '企业系统页面仍包含跨系统问答标题')
  await waitText('前往 AI 对话 · 跨系统问答')

  await openAs('u_itot', '/connections')
  await waitText('连接与模型中心')
  assert((await page.getByRole('tab', { name: /企业系统/ }).count()) === 0, '企业系统视图不应在连接与模型中重复出现')
  await page.getByRole('button', { name: /前往企业系统（11）/ }).click()
  await page.waitForFunction(() => location.hash === '#/systems', null, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 10000 })
  assert((await page.locator('.qa-panel').count()) === 0, '企业系统页面不应展示跨系统问答面板')

  await openAs('u_itot', '/chat')
  await page.locator('.chat-layout').waitFor({ state: 'visible', timeout: 10000 })
  await page.locator('.chat-topbar button', { hasText: '跨系统数据问答' }).waitFor({ state: 'visible', timeout: 5000 })
  // 新建通用对话，验证欢迎页入口与快捷卡片数量保持不变
  await page.locator('.chat-sessions-head button', { hasText: '新对话' }).click()
  await waitText('有什么可以帮你？')
  assert((await page.locator('.chat-suggest-card').count()) === 10, '通用对话欢迎页快捷卡片应保持 10 张')
  await page.locator('button', { hasText: '跨系统数据问答（读取全部企业系统）' }).click()
  await page.locator('.chat-qa-page').waitFor({ state: 'visible', timeout: 10000 })
  await waitText('跨系统 AI 问答 · 读取全部企业系统')
  await waitText('DeepSeek · deepseek-chat 已连接')
  await shot('as-12-chat-qa-page')
  await page.locator('.qa-prompt-chip', { hasText: '读取全部 11 个系统并逐一汇总' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.qa-system-chip.read').length === 11, null, { timeout: 150000 })
  await waitText('已读取全部 11 套企业系统数据')
  const qaText = await page.locator('.qa-result').innerText()
  assert(qaText.includes('模型读取轨迹（') && qaText.includes('read_all_systems'), '问答界面未展示工具读取轨迹')
  const runs = await apiFetch('/systems/qa/runs?limit=3', { userId: 'u_itot' })
  assert(runs.data.runs.length >= 1 && runs.data.runs[0].systemsRead === 11, '问答记录未覆盖 11 套系统')
  await shot('as-13-chat-qa-result')
  await page.locator('.chat-qa-head button', { hasText: '返回 AI 对话' }).click()
  await page.locator('.chat-qa-page').waitFor({ state: 'hidden', timeout: 5000 })
  await page.locator('.chat-layout').waitFor({ state: 'visible', timeout: 5000 })
})

await step('审计链路与数据核对', async () => {
  const verify = await apiFetch('/audit/verify', { userId: 'u_itot' })
  assert(verify.status === 200 && verify.data.valid === true, '审计哈希链校验失败')
  const audit = await apiFetch('/audit?limit=300', { userId: 'u_itot' })
  const actions = new Set((audit.data.logs || []).map((l) => l.action))
  for (const a of ['agent.create', 'skill.create', 'skill.import', 'skill.publish']) {
    assert(actions.has(a), `审计日志缺少 ${a}`)
  }
  assert(newAgent && newSkill, '缺少本轮创建的智能体/技能记录')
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
  results,
  created: {
    agent: newAgent ? { id: newAgent.id, code: newAgent.code, name: newAgent.name, level: newAgent.level, status: newAgent.status, source: newAgent.source, skills: newAgent.skillNames } : null,
    skill: newSkill ? { id: newSkill.id, key: newSkill.key, name: newSkill.name, category: newSkill.category, status: newSkill.status, source: newSkill.source, version: newSkill.version } : null
  }
}
fs.writeFileSync(path.join(__dirname, 'agents-skills-acceptance-report.json'), JSON.stringify(report, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
