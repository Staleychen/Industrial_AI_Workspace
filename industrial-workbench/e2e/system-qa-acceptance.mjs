// 真实 DeepSeek 跨系统 AI 问答验收：问答读取全部 11 套企业系统（工具调用）+ AI 对话入口 + 综合调度模型解读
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

const ALL_CODES = ['MES', 'ERP', 'PLM', 'QMS', 'CMMS', 'LIMS', 'SCADA', 'MQTT', 'TSDB', 'WMS']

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
      await page.screenshot({ path: path.join(SHOTS_DIR, `FAIL-qa-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}.png`) })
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

async function apiFetch(pathname, { method = 'GET', userId = 'u_equip', body } = {}) {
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

function answerCoversAll(answer) {
  const text = String(answer || '')
  for (const code of ALL_CODES) assert(text.includes(code), `回答未覆盖系统 ${code}`)
  assert(/OPC[\s-]?UA/.test(text), '回答未覆盖系统 OPC UA')
}

if (process.env.E2E_ALLOW_RESET !== 'true') {
  console.error('安全保护：端到端脚本会重置目标数据库。请使用隔离测试实例（临时 WB_DB）并设置 E2E_ALLOW_RESET=true；推荐执行 npm run test:e2e:isolated。')
  process.exit(2)
}
const reset = await apiFetch('/dev/reset', { method: 'POST', userId: 'u_itot' })
assert(reset.status === 200, `重置失败：${reset.status}`)
const status = await apiFetch('/systems/qa/status')
if (status.status !== 200 || !status.data.configured) {
  if (process.env.E2E_REQUIRE_LLM === 'true') assert(false, '外部大模型未配置（/api/systems/qa/status 返回未配置）')
  console.log('SKIP：外部大模型未配置（未设置 LLM_BASE_URL/LLM_MODEL 或 settings.llm_enabled=false），跳过真实模型问答验收。设置 E2E_REQUIRE_LLM=true 可强制失败。')
  const report = { time: new Date().toISOString(), base: BASE, skipped: true, reason: 'llm_not_configured', passed: 0, failed: 0, results: [] }
  fs.writeFileSync(path.join(__dirname, 'system-qa-acceptance-report.json'), JSON.stringify(report, null, 2))
  process.exit(0)
}
assert(['deepseek', 'openai-compatible'].includes(status.data.provider), `期望外部模型 provider，实际 ${status.data.provider}`)
console.log(`▶ 真实 DeepSeek 跨系统 AI 问答验收（模型 ${status.data.model} · ${status.data.systemCount} 套系统 / ${status.data.resourceCount} 类资源 / ${status.data.recordCount} 条记录）`)

let allRun = null
let q2Run = null

await step('配置状态与问答入口：跨系统问答位于 AI 对话界面，DeepSeek 已连接、示例问题与系统统计', async () => {
  await openAs('u_equip', '/systems')
  await waitText('企业系统集群')
  assert((await page.locator('.qa-panel').count()) === 0, '系统集成界面不应再展示跨系统问答面板')
  await page.locator('button', { hasText: '前往 AI 对话 · 跨系统问答' }).click()
  await page.locator('.chat-qa-page').waitFor({ state: 'visible', timeout: 10000 })
  await waitText('跨系统 AI 问答 · 读取全部企业系统')
  await waitText(`${status.data.providerName} · ${status.data.model} 已连接`, 12000)
  assert((await page.getByText('未配置外部大模型').count()) === 0, '仍显示未配置外部大模型')
  const chipCount = await page.locator('.qa-prompt-chip').count()
  assert(chipCount === 5, `示例问题应为 5 个，实际 ${chipCount}`)
  const body = await page.locator('body').innerText()
  assert(body.includes('11 套企业系统') && body.includes('MES · ERP · PLM'), '入口说明未列出企业系统')
  await shot('qa-01-panel')
})

await step('真实 DeepSeek：一次问答读取全部 11 套企业系统（工具调用 + 覆盖 11/11）', async () => {
  await page.locator('.qa-prompt-chip', { hasText: '读取全部 11 个系统并逐一汇总' }).click()
  await waitText('模型读取轨迹（', 150000)
  await page.waitForFunction(() => document.querySelectorAll('.qa-system-chip.read').length === 11 && document.querySelectorAll('.qa-system-chip.unread').length === 0, null, { timeout: 20000 })
  await waitText('已读取全部 11 套企业系统数据')
  const resultText = await page.locator('.qa-result').innerText()
  assert(/DeepSeek|deepseek/.test(resultText), '结果未显示 DeepSeek 模型')
  assert(/工具调用/.test(resultText), '结果未显示工具调用统计')
  const answerEl = page.locator('.qa-result .wb-card').first()
  const answerText = await answerEl.innerText()
  answerCoversAll(answerText)
  assert(answerText.includes('460') && answerText.includes('55'), '回答未包含 55 类资源 / 460 条记录')
  const traceCount = await page.locator('.qa-trace-item').count()
  assert(traceCount >= 1, '读取轨迹为空')
  assert((await page.locator('.qa-trace-list').innerText()).includes('read_all_systems'), '读取轨迹未包含 read_all_systems 工具调用')
  await shot('qa-02-all-systems')

  const runs = await apiFetch('/systems/qa/runs?limit=5')
  assert(runs.status === 200 && runs.data.runs.length >= 1, '问答历史记录未保存')
  const detail = await apiFetch(`/systems/qa/runs/${runs.data.runs[0].id}`)
  assert(detail.status === 200, '读取问答详情失败')
  allRun = detail.data
  assert(allRun.provider === 'deepseek', '问答 provider 应为 deepseek')
  assert(allRun.systemsRead.length === 11 && allRun.systemsAll.length === 11, `systemsRead 应为 11/11，实际 ${allRun.systemsRead.length}/${allRun.systemsAll.length}`)
  assert(allRun.missingSystems.length === 0, '存在未读取系统')
  assert(allRun.trace.some((t) => t.tool === 'read_all_systems'), '真实工具调用缺少 read_all_systems')
  assert(allRun.usage.total_tokens > 1000, 'token 用量异常')
  assert(allRun.usage.prompt_tokens > 0 && allRun.usage.completion_tokens > 0, 'usage 未统计输入/输出 tokens')
  answerCoversAll(allRun.answer)
  console.log(`    · ${allRun.code} · 模型 ${allRun.modelReturned || allRun.model} · ${allRun.rounds} 轮 · ${allRun.trace.length} 次工具调用 · 读取 ${allRun.systemsRead.length}/11 · ${allRun.usage.total_tokens} tokens · ${(allRun.durationMs / 1000).toFixed(1)}s`)

  // 轨迹折叠 / 展开
  await page.getByRole('button', { name: '收起读取轨迹' }).click()
  await page.waitForFunction(() => !document.querySelector('.qa-trace-list'), null, { timeout: 5000 })
  await page.getByRole('button', { name: '展开读取轨迹' }).click()
  await page.locator('.qa-trace-list').waitFor({ state: 'visible', timeout: 5000 })
})

await step('真实 DeepSeek：M-101 振动跨系统问答（按需调用多个系统工具）', async () => {
  await page.locator('.qa-prompt-chip', { hasText: 'M-101 振动报警涉及哪些系统？' }).click()
  await page.waitForFunction(() => {
    const q = document.querySelector('.qa-result')
    return q && q.innerText.includes('M-101 振动报警涉及哪些系统的数据') && document.querySelectorAll('.qa-system-chip.read').length >= 3
  }, null, { timeout: 150000 })
  await waitText('模型读取轨迹（', 150000)
  await shot('qa-03-m101')
  const runs = await apiFetch('/systems/qa/runs?limit=5')
  assert(runs.data.runs.length >= 2, '第二次问答未保存')
  const detail = await apiFetch(`/systems/qa/runs/${runs.data.runs[0].id}`)
  q2Run = detail.data
  assert(q2Run.provider === 'deepseek', 'provider 应为 deepseek')
  assert(q2Run.systemsRead.length >= 3, `M-101 跨系统问答读取系统数不足：${q2Run.systemsRead.length}`)
  assert(q2Run.trace.some((t) => ['query_resource', 'system_overview', 'run_dispatch_scenario', 'get_series', 'read_all_systems'].includes(t.tool)), '缺少系统数据读取工具调用')
  assert(/M-101/.test(q2Run.answer) && /7\.\d|振动|备件|轴承|检修/.test(q2Run.answer), '回答未包含 M-101 相关分析')
  assert(q2Run.usage.total_tokens > 500, 'token 用量异常')
  console.log(`    · ${q2Run.code} · ${q2Run.rounds} 轮 · ${q2Run.trace.length} 次工具调用（${q2Run.trace.map((t) => t.tool).join(', ')}）· 读取 ${q2Run.systemsRead.length}/11 · ${q2Run.usage.total_tokens} tokens · ${(q2Run.durationMs / 1000).toFixed(1)}s`)
})

await step('AI 对话入口：DeepSeek 跨系统问答返回步骤与已读取系统（11/11）', async () => {
  await openAs('u_equip', '/chat')
  await waitText('有什么可以帮你？')
  const ta = page.locator('.chat-composer textarea')
  await ta.fill('请读取全部企业系统，逐一说明各系统核心资源与实际数据')
  await page.locator('.chat-composer button.ant-btn-primary').click()
  await waitBody('已读取系统 11/11 套', 150000)
  await page.waitForFunction(() => !document.querySelector('.chat-caret'), null, { timeout: 20000 })
  const main = await page.locator('.chat-messages').innerText()
  assert(main.includes('跨系统问答'), '对话未展示跨系统问答标签')
  assert(/DeepSeek|deepseek/.test(main), '对话未展示 DeepSeek 模型')
  assert(main.includes('执行步骤（'), '对话未展示工具调用步骤')
  answerCoversAll(main)
  await shot('qa-04-chat')

  const sessions = await apiFetch('/chat/sessions', { userId: 'u_equip' })
  assert(sessions.status === 200 && sessions.data.sessions.length >= 1, '对话会话未保存')
  const session = await apiFetch(`/chat/sessions/${sessions.data.sessions[0].id}`, { userId: 'u_equip' })
  const assistant = (session.data.messages || []).filter((m) => m.role === 'assistant').pop()
  assert(assistant && assistant.meta?.intentType === 'system_qa', '对话消息意图不是 system_qa')
  assert((assistant.meta.systemsRead || []).length === 11, '对话问答 systemsRead 应为 11')
  assert((assistant.steps || []).length >= 1, '对话消息缺少工具调用步骤')
  assert(assistant.meta.provider === 'deepseek' && assistant.meta.tokens > 1000, '对话消息缺少 DeepSeek 元数据')
})

await step('综合调度模型增强：DeepSeek 生成「模型解读」并计入 provider', async () => {
  const res = await apiFetch('/dispatch/run', { method: 'POST', userId: 'u_equip', body: { scenarioKey: 'energy_ops', modelCode: 'auto' } })
  assert(res.status === 201, `调度运行失败：${res.status}`)
  const run = res.data
  assert(run.metrics.provider === 'openai-compatible+local', `调度 provider 应为 openai-compatible+local，实际 ${run.metrics.provider}`)
  const note = String(run.summary).split('### 模型解读')[1] || ''
  assert(/### 模型解读/.test(run.summary) && note.trim().length > 20, '调度结论未包含 DeepSeek 模型解读')
  assert(run.steps.length === 5 && run.artifact?.type === 'dispatch_report', '调度结果不完整')
  console.log(`    · 调度 ${run.code} · provider=${run.metrics.provider} · tokens=${run.metrics.totalTokens} · 摘要含模型解读 ✓`)
  await shot('qa-05-dispatch-model')
})

await step('问答记录、模型用量与审计链路核对', async () => {
  const runs = await apiFetch('/systems/qa/runs?limit=10')
  assert(runs.data.runs.length >= 3, `问答记录应 ≥3（2 次面板 + 1 次对话），实际 ${runs.data.runs.length}`)
  const models = await apiFetch('/models', { userId: 'u_equip' })
  const m32 = models.data.models.find((m) => m.code === 'industrial-private-32b')
  assert((m32?.usedTokens || 0) > 0, '模型用量未累计')
  const audit = await apiFetch('/audit?limit=200', { userId: 'u_itot' })
  const logs = audit.data?.logs || audit.data?.items || []
  assert(logs.some((l) => l.action === 'systems.qa'), '审计日志缺少 systems.qa')
  const verify = await apiFetch('/audit/verify', { userId: 'u_itot' })
  assert(verify.status === 200 && verify.data.valid === true, '审计哈希链校验失败')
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
  model: status.data.model,
  provider: status.data.provider,
  passed: results.filter((r) => r.ok).length,
  failed,
  consoleErrors,
  pageErrors,
  failedResponses: [...new Set(failedResponses)],
  results,
  qaRuns: [allRun, q2Run].filter(Boolean).map((r) => ({
    code: r.code, provider: r.provider, model: r.model, modelReturned: r.modelReturned, rounds: r.rounds,
    toolCalls: r.trace.length, tools: r.trace.map((t) => t.tool), systemsRead: r.systemsRead, totalSystems: r.totalSystems,
    usage: r.usage, durationMs: r.durationMs
  }))
}
fs.writeFileSync(path.join(__dirname, 'system-qa-acceptance-report.json'), JSON.stringify(report, null, 2))
await browser.close()
process.exit(failed ? 1 : 0)
