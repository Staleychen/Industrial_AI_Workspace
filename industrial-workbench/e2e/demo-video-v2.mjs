// 数智江海·工业工作台 · 1080P 全功能演示视频 v2 录制脚本
// 用法：node e2e/demo-video-v2.mjs                         正式录制（自动预置真实 DeepSeek 演示数据 + 1080P 录屏）
//       DEMO_DRY=1 DEMO_SPEED=0.05 node e2e/demo-video-v2.mjs  快速走查（不录制；仍会预置数据，可用 DEMO_SKIP_PRESEED=1 跳过）
// 录制完成后再运行：node e2e/demo-voice-v2.mjs 进行配音、专业字幕烧录、配乐与母带输出成片
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787'
const API = process.env.E2E_API || 'http://127.0.0.1:8787'
const CHROME = process.env.CHROME_PATH || '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'
const DRY = process.env.DEMO_DRY === '1'
const SPEED = Number(process.env.DEMO_SPEED || '1')
const SKIP_PRESEED = process.env.DEMO_SKIP_PRESEED === '1'
const RAW_DIR = process.env.DEMO_RAW_DIR || '/tmp/zhanlu/demo-v2-raw'
const WORK = process.env.DEMO_V2_WORK || '/tmp/zhanlu/demo-v2'
const OUT_DIR = process.env.DEMO_OUT_DIR || path.resolve(__dirname, '../../demo')
const PLAN_FILE = path.join(WORK, 'voice-plan.json')
const PLAN = fs.existsSync(PLAN_FILE) ? JSON.parse(fs.readFileSync(PLAN_FILE, 'utf8')) : null
const VIDEO_BASENAME_WEB = '/tmp/zhanlu/demo-v2/raw.webm'

fs.mkdirSync(RAW_DIR, { recursive: true })
fs.mkdirSync(WORK, { recursive: true })
fs.mkdirSync(OUT_DIR, { recursive: true })
fs.rmSync(RAW_DIR, { recursive: true, force: true })
fs.mkdirSync(RAW_DIR, { recursive: true })

function log(msg) {
  console.log(msg)
}
async function apiFetch(pathname, { method = 'GET', userId = 'u_itot', body, timeout = 300000 } = {}) {
  const res = await fetch(`${API}/api${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(userId ? { 'X-User-Id': userId } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout)
  })
  let data = null
  try { data = await res.json() } catch { data = null }
  return { status: res.status, data }
}

// ---------- 预置演示数据（真实 DeepSeek 记录，录制前生成，避免录屏中长时间等待） ----------
let agentSessionTitle = ''
let qaRunCode = ''
if (!SKIP_PRESEED) {
  log('▶ 重置演示数据')
  const reset = await apiFetch('/dev/reset', { method: 'POST', userId: 'u_itot' })
  if (reset.status !== 200) throw new Error(`重置演示数据失败：HTTP ${reset.status}`)
  log('▶ 预置跨系统问答（真实 DeepSeek：读取全部 11 套企业系统）…')
  const t0 = Date.now()
  const qa = await apiFetch('/systems/qa', {
    method: 'POST', userId: 'u_equip',
    body: { question: '请读取全部 11 个企业系统（MES、ERP、PLM、QMS、CMMS、LIMS、SCADA、OPC UA、MQTT、TSDB、WMS），逐一说明每套系统的资源类别、记录数，并各举一个当前真实数据示例，最后确认读取覆盖 11/11。' }
  })
  if (qa.status >= 400) throw new Error(`预置 QA 失败：${JSON.stringify(qa.data).slice(0, 300)}`)
  qaRunCode = qa.data.code
  log(`  ✔ QA ${qa.data.code} · 读取 ${qa.data.systemsRead?.length}/${qa.data.totalSystems} · ${qa.data.usage?.total_tokens || 0} tokens · ${((Date.now() - t0) / 1000).toFixed(1)}s`)

  log('▶ 预置智能体会话（真实 DeepSeek：设备诊断智能体）…')
  const t1 = Date.now()
  const sess = await apiFetch('/chat/sessions', { method: 'POST', userId: 'u_admin', body: { title: '设备诊断智能体 · M-101 检修评估', agentId: 'ag_equipment' } })
  if (sess.status >= 400) throw new Error(`预置智能体会话失败：${JSON.stringify(sess.data).slice(0, 300)}`)
  const msg = await apiFetch(`/chat/sessions/${sess.data.session.id}/messages`, { method: 'POST', userId: 'u_admin', body: { content: '诊断 M-101 振动升高原因，并确认备件是否满足检修' } })
  if (msg.status >= 400) throw new Error(`预置智能体对话失败：${JSON.stringify(msg.data).slice(0, 300)}`)
  const sessList = await apiFetch('/chat/sessions', { userId: 'u_admin' })
  agentSessionTitle = sessList.data?.sessions?.find((s) => s.id === sess.data.session.id)?.title || '诊断 M-101'
  log(`  ✔ 智能体会话：${agentSessionTitle} · 消息数 ${msg.data.messages?.length || 0} · ${((Date.now() - t1) / 1000).toFixed(1)}s`)
} else {
  log('（DEMO_SKIP_PRESEED=1：跳过重置与预置，沿用当前演示数据库）')
  const sessList = await apiFetch('/chat/sessions', { userId: 'u_admin' })
  agentSessionTitle = sessList.data?.sessions?.find((s) => s.agentId === 'ag_equipment')?.title || '诊断 M-101'
  const qaList = await apiFetch('/systems/qa/runs?limit=5', { userId: 'u_admin' })
  qaRunCode = qaList.data?.runs?.find((r) => /读取全部/.test(r.question || ''))?.code || qaList.data?.runs?.[0]?.code || ''
}

const warnings = []
const chapters = []
let chapterStart = 0
let currentChapterName = ''
let currentChapterKey = ''

function targetFor(key, buffer = 1.2) {
  const n = PLAN?.windows?.[key]?.needed
  return n ? n + buffer : 0
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--lang=zh-CN']
})
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  locale: 'zh-CN',
  ...(DRY ? {} : { recordVideo: { dir: RAW_DIR, size: { width: 1920, height: 1080 } } })
})
const page = await context.newPage()
page.setDefaultTimeout(12000)
const consoleErrors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))

function pause(ms) {
  return page.waitForTimeout(Math.max(30, Math.round(ms * SPEED)))
}
function realWait(ms) {
  return page.waitForTimeout(Math.max(0, Math.round(ms)))
}

// 仅安装鼠标光圈 / 点击涟漪 / 标题卡样式（不再录制旧版底部字幕条；字幕由后期专业 ASS 烧录）
function installOverlay() {
  if (!document.getElementById('demo-style')) {
    const style = document.createElement('style')
    style.id = 'demo-style'
    style.textContent = `
      #demo-cursor { position: fixed; left: -100px; top: -100px; width: 32px; height: 32px; margin-left: -16px; margin-top: -16px; border-radius: 50%; border: 2px solid rgba(42,128,233,.95); background: rgba(42,128,233,.16); box-shadow: 0 0 0 2px rgba(255,255,255,.9), 0 6px 18px rgba(0,0,0,.28); z-index: 2147483647; pointer-events: none; box-sizing: border-box; }
      #demo-cursor::after { content: ''; position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: #2A80E9; }
      .demo-ripple { position: fixed; width: 22px; height: 22px; margin-left: -11px; margin-top: -11px; border-radius: 50%; border: 3px solid rgba(42,128,233,.8); pointer-events: none; z-index: 2147483646; animation: demoRipple .55s ease-out forwards; box-sizing: border-box; }
      @keyframes demoRipple { from { transform: scale(.6); opacity: .95; } to { transform: scale(3.2); opacity: 0; } }
      #demo-titlecard { position: fixed; inset: 0; z-index: 2147483646; display: flex; align-items: center; justify-content: center; padding: 80px; box-sizing: border-box; color: #fff; background: radial-gradient(1100px 620px at 18% 18%, rgba(77,156,255,.36), transparent 62%), radial-gradient(900px 520px at 85% 82%, rgba(29,211,176,.18), transparent 60%), linear-gradient(135deg, #051024 0%, #0a2150 52%, #0e3a86 100%); opacity: 1; transition: opacity .42s ease; font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans SC', sans-serif; animation: demoCardIn .5s ease both; }
      @keyframes demoCardIn { from { opacity: 0; } to { opacity: 1; } }
      #demo-titlecard .demo-card-inner { max-width: 1450px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 22px; }
      #demo-titlecard .demo-logo { width: 88px; height: 88px; border-radius: 24px; background: linear-gradient(135deg, #2A80E9, #4d9cff); display: flex; align-items: center; justify-content: center; font-size: 44px; font-weight: 800; box-shadow: 0 18px 46px rgba(42,128,233,.45); }
      #demo-titlecard .demo-kicker { font-size: 22px; letter-spacing: .3em; color: #7cc4ff; font-weight: 600; }
      #demo-titlecard .demo-title { font-size: 78px; font-weight: 800; letter-spacing: .02em; line-height: 1.18; text-shadow: 0 6px 30px rgba(0,0,0,.35); }
      #demo-titlecard .demo-subtitle { font-size: 28px; color: rgba(255,255,255,.88); line-height: 1.5; }
      #demo-titlecard .demo-items { display: flex; flex-wrap: wrap; gap: 16px; justify-content: center; margin-top: 10px; }
      #demo-titlecard .demo-item { font-size: 23px; font-weight: 600; color: #eaf4ff; border: 1px solid rgba(124,196,255,.45); background: rgba(255,255,255,.08); border-radius: 14px; padding: 14px 26px; }
      #demo-titlecard .demo-card-footer { margin-top: 10px; font-size: 20px; color: rgba(255,255,255,.62); letter-spacing: .03em; }
    `
    document.head.appendChild(style)
  }
  if (!document.getElementById('demo-cursor')) {
    const cur = document.createElement('div')
    cur.id = 'demo-cursor'
    document.body.appendChild(cur)
  }
  if (!window.__demoListeners) {
    window.__demoListeners = true
    document.addEventListener('mousemove', (e) => {
      const cur = document.getElementById('demo-cursor')
      if (cur) {
        cur.style.left = `${e.clientX}px`
        cur.style.top = `${e.clientY}px`
      }
    }, true)
    document.addEventListener('mousedown', (e) => {
      const ripple = document.createElement('div')
      ripple.className = 'demo-ripple'
      ripple.style.left = `${e.clientX}px`
      ripple.style.top = `${e.clientY}px`
      document.body.appendChild(ripple)
      setTimeout(() => ripple.remove(), 650)
    }, true)
  }
}
async function ensureOverlay() {
  await page.evaluate(installOverlay)
}
function showCardFn(data) {
  let el = document.getElementById('demo-titlecard')
  if (el) el.remove()
  el = document.createElement('div')
  el.id = 'demo-titlecard'
  const inner = document.createElement('div')
  inner.className = 'demo-card-inner'
  const add = (cls, text) => {
    const d = document.createElement('div')
    d.className = cls
    d.textContent = text
    inner.appendChild(d)
  }
  const logo = document.createElement('div')
  logo.className = 'demo-logo'
  logo.textContent = '数'
  inner.appendChild(logo)
  if (data.kicker) add('demo-kicker', data.kicker)
  if (data.title) add('demo-title', data.title)
  if (data.subtitle) add('demo-subtitle', data.subtitle)
  if (Array.isArray(data.items) && data.items.length) {
    const row = document.createElement('div')
    row.className = 'demo-items'
    data.items.forEach((t) => {
      const d = document.createElement('div')
      d.className = 'demo-item'
      d.textContent = t
      row.appendChild(d)
    })
    inner.appendChild(row)
  }
  if (data.footer) add('demo-card-footer', data.footer)
  el.appendChild(inner)
  document.body.appendChild(el)
}
async function hideCard() {
  await page.evaluate(() => {
    const el = document.getElementById('demo-titlecard')
    if (!el) return
    el.style.opacity = '0'
    setTimeout(() => el.remove(), 460)
  })
  // 等待遮罩真正移除，避免快速走查时点击被标题卡遮挡
  await page.waitForFunction(() => !document.getElementById('demo-titlecard'), null, { timeout: 4000 }).catch(() => {})
  await pause(300)
}
async function showCard(data) {
  await ensureOverlay()
  await page.evaluate(showCardFn, data)
}
async function chapterCard(num, title, desc) {
  currentChapterName = `${String(num).padStart(2, '0')} · ${title}`
  currentChapterKey = `ch${num}`
  chapterStart = Date.now()
  await showCard({ kicker: `第 ${num} 章`, title, subtitle: desc })
  await pause(2200)
  await hideCard()
}
function finishChapter(ok = true) {
  const key = currentChapterKey
  const elapsed = (Date.now() - chapterStart) / 1000
  const target = targetFor(key, 1.1)
  const seconds = Math.max(elapsed, target)
  chapters.push({ key, name: currentChapterName, seconds: Number(elapsed.toFixed(1)), targetSeconds: Number(target.toFixed(1)), ok })
  if (!DRY && elapsed < target) {
    // 补足章节时长，使旁白自然收束（在下一章节卡出现前完成）
    const need = Math.ceil((target - elapsed) * 1000)
    return page.waitForTimeout(need)
  }
  return Promise.resolve()
}

async function waitText(re, timeout = 15000) {
  await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}
async function waitBody(text, timeout = 25000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout })
}
async function settleChat(timeout = 35000) {
  await page.waitForFunction(() => !document.querySelector('.chat-caret'), null, { timeout })
  await pause(200)
}
async function moveClick(locator, { pauseAfter = 200, timeout = 12000 } = {}) {
  const l = locator.first()
  await l.waitFor({ state: 'visible', timeout })
  await l.scrollIntoViewIfNeeded()
  await pause(200)
  const box = await l.boundingBox()
  if (box) {
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y, { steps: 14 })
    await pause(150)
    await page.mouse.down()
    await pause(60)
    await page.mouse.up()
  } else {
    await l.click()
  }
  if (pauseAfter) await pause(pauseAfter)
}
async function typeText(locator, text, { delay = 26, enter = false, pauseAfter = 200 } = {}) {
  await moveClick(locator, { pauseAfter: 120 })
  await page.keyboard.type(text, { delay: Math.max(5, Math.round(delay * Math.min(1, SPEED + 0.2))) })
  await pause(240)
  if (enter) {
    await page.keyboard.press('Enter')
    await pause(pauseAfter)
  }
}
async function resetScroll() {
  await page.evaluate(() => window.scrollTo(0, 0))
  await pause(120)
}
async function scrollWindowTo(targetY, duration = 650) {
  await page.evaluate(
    ({ targetY, duration }) =>
      new Promise((resolve) => {
        const startY = window.scrollY
        const max = Math.max(0, Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - window.innerHeight)
        const endY = Math.min(Math.max(0, targetY), max)
        if (Math.abs(endY - startY) < 2) return resolve()
        const t0 = performance.now()
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / duration)
          const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
          window.scrollTo(0, startY + (endY - startY) * e)
          if (p < 1) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      }),
    { targetY, duration }
  )
  await pause(140)
}
async function scrollElement(selector, delta, duration = 520) {
  await page.evaluate(
    ({ selector, delta, duration }) =>
      new Promise((resolve) => {
        const el = document.querySelector(selector)
        if (!el) return resolve()
        const start = el.scrollTop
        const max = Math.max(0, el.scrollHeight - el.clientHeight)
        const end = Math.min(max, Math.max(0, start + delta))
        if (Math.abs(end - start) < 2) return resolve()
        const t0 = performance.now()
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / duration)
          const e = 1 - Math.pow(1 - p, 3)
          el.scrollTop = start + (end - start) * e
          if (p < 1) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      }),
    { selector, delta, duration }
  )
  await pause(140)
}
async function chatBottom() {
  await scrollElement('.chat-scroll', 100000, 420)
  await pause(420)
}
async function goMenu(label) {
  await moveClick(page.locator('.ant-menu-item', { hasText: label }), { pauseAfter: 520 })
  await resetScroll()
  await pause(260)
}
async function cleanupAfterError() {
  try {
    await page.evaluate(() => {
      document.querySelectorAll('.ant-modal-close, .ant-drawer-close').forEach((el) => el.click())
    })
  } catch {
    // ignore
  }
  await page.keyboard.press('Escape').catch(() => {})
  await pause(300)
}
async function runChapter(num, title, desc, fn) {
  log(`▶ 第 ${num} 章 · ${title}`)
  await chapterCard(num, title, desc)
  let ok = true
  try {
    await fn()
  } catch (e) {
    ok = false
    const msg = String(e?.message || e).split('\n')[0]
    warnings.push({ chapter: `${num} · ${title}`, error: msg })
    try {
      await page.screenshot({ path: path.join(WORK, `fail-ch${num}.png`) })
      log(`  ✖ ${title}: ${msg}（${page.url()} · 截图 ${path.join(WORK, `fail-ch${num}.png`)}）`)
    } catch {
      log(`  ✖ ${title}: ${msg}`)
    }
    await cleanupAfterError()
    try { await hideCard() } catch { /* ignore */ }
  }
  await finishChapter(ok)
  if (ok) log(`  ✔ ${title}（${(chapters[chapters.length - 1]?.seconds || 0)}s）`)
}

// ---------- 进入登录页 ----------
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await waitText('选择岗位身份进入工作台', 15000)
await page.evaluate(() => localStorage.removeItem('wb_user_id'))
await page.reload({ waitUntil: 'domcontentloaded' })
await waitText('选择岗位身份进入工作台', 15000)
await ensureOverlay()

// ---------- 片头标题卡 ----------
{
  const t0 = Date.now()
  await showCard({
    kicker: '数智江海 · 工业智能体工程化工作台',
    title: '数智江海·工业工作台',
    subtitle: '任务单驱动 · 1 个统一入口 · 1 套可信底座 · 5 类能力中心 · 8 个场景应用',
    items: ['11 套企业系统集群', '综合调度 · 受控审批闭环', 'DeepSeek 跨系统数据问答', '智能体与技能工坊'],
    footer: '全功能演示 · 1080P · 演示身份：七类核心用户 + 超级管理员'
  })
  chapters.push({ key: 'title', name: '片头标题卡', start: Number((t0 / 1000).toFixed(2)), seconds: 0 })
  const hold = targetFor('title', 0.9) || 8.5
  if (DRY) await pause(hold * 1000)
  else await realWait(hold * 1000)
  chapters[chapters.length - 1].seconds = Number(((Date.now() - t0) / 1000).toFixed(1))
  await hideCard()
}

// ================= 第 1 章 =================
await runChapter(1, '统一入口与角色工作台', '七类核心用户 + 超级管理员 · 三条红线 · 角色化工作台', async () => {
  await waitText('选择岗位身份进入工作台', 15000)
  await resetScroll()
  await pause(900)
  await page.mouse.move(960, 500)
  await page.mouse.move(1180, 620, { steps: 14 })
  await pause(500)
  await moveClick(page.locator('.wb-card.wb-hover-card.wb-clickable', { hasText: '张明远' }).first(), { pauseAfter: 350 })
  await waitText(/你好，张明远/, 15000)
  await waitText('北极星指标')
  await resetScroll()
  await pause(1200)
  await scrollWindowTo(560, 700)
  await pause(1100)
  await scrollWindowTo(1180, 750)
  await pause(1400)
  await scrollWindowTo(0, 650)
  await pause(400)
  await moveClick(page.locator('header.wb-topbar').getByText('张明远', { exact: true }), { pauseAfter: 600 })
  await moveClick(page.locator('.ant-dropdown-menu-item', { hasText: '切换为 陈思雨' }), { pauseAfter: 450 })
  await waitText(/你好，陈思雨/, 12000)
  await pause(1300)
  await scrollWindowTo(420, 600)
  await pause(900)
  await resetScroll()
  await pause(400)
})

// ================= 第 2 章 =================
await runChapter(2, '超级管理员与账号管理', '全部权限 · 新增 / 编辑 / 角色调整 / 启用停用 · 审计留痕', async () => {
  await moveClick(page.locator('header.wb-topbar').getByText('陈思雨', { exact: true }), { pauseAfter: 600 })
  await moveClick(page.locator('.ant-dropdown-menu-item', { hasText: '切换为 超级管理员' }), { pauseAfter: 450 })
  await waitText(/你好，超级管理员/, 12000)
  await pause(1200)
  await scrollWindowTo(320, 600)
  await pause(700)
  await resetScroll()
  await pause(300)
  await goMenu('账号管理')
  await waitText('超级管理员专用', 15000)
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length === 8, null, { timeout: 12000 })
  await pause(1200)
  await moveClick(page.locator('button', { hasText: '新增账号' }), { pauseAfter: 500 })
  const modal = page.locator('.ant-modal-content').filter({ hasText: '新增账号' }).first()
  await modal.waitFor({ state: 'visible', timeout: 8000 })
  await typeText(modal.locator('input[placeholder^="如 u_planner2"]'), 'u_demo_plan', { delay: 24 })
  await typeText(modal.locator('input[placeholder="账号显示姓名"]'), '李计划', { delay: 34 })
  await moveClick(modal.locator('.ant-select').first(), { pauseAfter: 350 })
  await moveClick(page.locator('.ant-select-item-option', { hasText: '计划 / 供应链' }), { pauseAfter: 350 })
  await typeText(modal.locator('input[placeholder="如 计划主管"]'), '计划主管', { delay: 28 })
  await typeText(modal.locator('input[placeholder="如 计划物流部"]'), '计划物流部', { delay: 28 })
  await typeText(modal.locator('textarea'), '负责排产与齐套跟单', { delay: 26, pauseAfter: 350 })
  await moveClick(modal.locator('button', { hasText: '创建账号' }), { pauseAfter: 350 })
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 12000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_demo_plan') && r.innerText.includes('李计划')), null, { timeout: 12000 })
  await pause(1200)
  let row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'u_demo_plan' }).first()
  await row.scrollIntoViewIfNeeded()
  await pause(350)
  await moveClick(row.locator('button', { hasText: '停用' }), { pauseAfter: 500 })
  await page.locator('.ant-popconfirm-buttons').waitFor({ state: 'visible', timeout: 6000 })
  await moveClick(page.locator('.ant-popconfirm-buttons button.ant-btn-primary'), { pauseAfter: 500 })
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_demo_plan') && r.innerText.includes('已停用')), null, { timeout: 12000 })
  await pause(900)
  row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: 'u_demo_plan' }).first()
  await moveClick(row.locator('button', { hasText: '启用' }), { pauseAfter: 500 })
  await page.waitForFunction(() => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')].some((r) => r.innerText.includes('u_demo_plan') && r.innerText.includes('启用中')), null, { timeout: 12000 })
  await pause(1100)
})

// ================= 第 3 章 =================
await runChapter(3, 'AI 对话 · 跨系统数据问答', '问答界面统一入口 · DeepSeek 工具调用 · 11 套企业系统 11/11 覆盖', async () => {
  await page.evaluate(() => { location.hash = '#/chat?qa=1' })
  await page.locator('.chat-qa-page').waitFor({ state: 'visible', timeout: 12000 })
  await waitText('跨系统 AI 问答 · 读取全部企业系统', 12000)
  await waitText('DeepSeek · deepseek-chat 已连接', 12000)
  await resetScroll()
  await pause(1200)
  const hist = qaRunCode
    ? page.locator('.qa-history-item').filter({ hasText: qaRunCode }).first()
    : page.locator('.qa-history-item').filter({ hasText: /读取全部/ }).first()
  await hist.waitFor({ state: 'visible', timeout: 10000 })
  await hist.scrollIntoViewIfNeeded()
  await pause(500)
  await moveClick(hist, { pauseAfter: 500 })
  await page.waitForFunction(() => document.querySelectorAll('.qa-system-chip.read').length === 11, null, { timeout: 20000 })
  await waitText('已读取全部 11 套企业系统数据', 8000)
  await pause(1400)
  await page.locator('.qa-result').scrollIntoViewIfNeeded()
  await pause(900)
  const baseY = await page.evaluate(() => window.scrollY)
  await scrollWindowTo(baseY + 260, 650)
  await pause(1600)
  await scrollWindowTo(baseY + 760, 700)
  await pause(1600)
  await scrollWindowTo(baseY + 1260, 700)
  await pause(1500)
  await page.evaluate(() => {
    const el = document.querySelector('.qa-trace-list')
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140)
  })
  await pause(1500)
})

// ================= 第 4 章 =================
await runChapter(4, '智能体中心 · 专家去使用与对话创建', '专属欢迎页 · 人设与关联技能 · 对话式创建专家（类 WorkBuddy）', async () => {
  await goMenu('智能体')
  await waitText('智能体中心', 12000)
  await page.waitForFunction(() => [...document.querySelectorAll('button')].filter((b) => b.innerText.includes('去使用')).length >= 8, null, { timeout: 12000 })
  await pause(1100)
  await scrollWindowTo(420, 650)
  await pause(1100)
  await resetScroll()
  await pause(300)
  const card = page.locator('.wb-card').filter({ hasText: '设备诊断智能体' }).first()
  await moveClick(card.locator('button', { hasText: '去使用' }), { pauseAfter: 450 })
  await page.waitForFunction(() => location.hash.includes('agent=ag_equipment'), null, { timeout: 12000 })
  await page.locator('.chat-welcome.agent-welcome').waitFor({ state: 'visible', timeout: 12000 })
  await pause(1500)
  const sessItem = page.locator('.chat-session-item').filter({ hasText: /设备诊断智能体|诊断 M-101/ }).first()
  await sessItem.waitFor({ state: 'visible', timeout: 10000 })
  await moveClick(sessItem, { pauseAfter: 500 })
  await page.locator('.chat-messages .chat-meta-foot').first().waitFor({ state: 'visible', timeout: 18000 })
  await settleChat(18000)
  await chatBottom()
  await pause(1300)
  await scrollElement('.chat-scroll', -620, 560)
  await pause(1300)
  await chatBottom()
  await pause(800)
  await goMenu('智能体')
  await waitText('智能体中心', 12000)
  await moveClick(page.locator('button', { hasText: '创建智能体' }), { pauseAfter: 500 })
  await waitText('创建智能体（对话式 · 类似 WorkBuddy 专家）', 10000)
  const drawer = page.locator('.ant-drawer-content').filter({ hasText: '创建智能体（对话式' }).first()
  await pause(700)
  await moveClick(drawer.locator('.qa-prompt-chip').first(), { pauseAfter: 600 })
  await moveClick(drawer.locator('button', { hasText: '发送' }), { pauseAfter: 400 })
  await page.waitForFunction(() => {
    const d = document.querySelector('.ant-drawer-content')
    if (!d) return false
    return [...d.querySelectorAll('input')].some((i) => i.value.includes('能耗'))
  }, null, { timeout: 150000 })
  await pause(1500)
  await scrollElement('.ant-drawer-body', 280, 520)
  await pause(1100)
  await moveClick(page.locator('button', { hasText: '创建并上线' }), { pauseAfter: 500 })
  await page.waitForFunction(() => !document.querySelector('.ant-drawer-open'), null, { timeout: 15000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('能耗管家')), null, { timeout: 15000 })
  const newCard = page.locator('.wb-card').filter({ hasText: '能耗管家' }).first()
  await newCard.scrollIntoViewIfNeeded()
  await pause(1600)
})

// ================= 第 5 章 =================
await runChapter(5, '技能中心 · 创建、导入与上架', '对话生成 SKILL.md · 文件导入 · 上架 / 下架 · 运行评测', async () => {
  await goMenu('技能中心')
  await waitText('技能中心', 12000)
  await waitText('设备点检与检修', 12000)
  await pause(1000)
  await scrollWindowTo(380, 600)
  await pause(1000)
  await resetScroll()
  await pause(300)
  await moveClick(page.locator('button', { hasText: '对话创建技能' }), { pauseAfter: 500 })
  await waitText('对话创建技能（生成 SKILL.md 技能包）', 10000)
  const drawer = page.locator('.ant-drawer-content').filter({ hasText: '对话创建技能（生成 SKILL.md' }).first()
  await pause(500)
  await moveClick(drawer.locator('.qa-prompt-chip').first(), { pauseAfter: 500 })
  await moveClick(drawer.locator('button', { hasText: '发送' }), { pauseAfter: 400 })
  await page.waitForFunction(() => {
    const d = document.querySelector('.ant-drawer-content')
    if (!d) return false
    const ins = [...d.querySelectorAll('input')]
    const tas = [...d.querySelectorAll('textarea')]
    return ins.some((i) => i.value.includes('润滑')) && tas.some((t) => t.value.includes('---') && t.value.includes('name:'))
  }, null, { timeout: 150000 })
  await pause(1300)
  await scrollElement('.ant-drawer-body', 260, 520)
  await pause(1000)
  await moveClick(page.locator('button', { hasText: '保存并上架' }), { pauseAfter: 500 })
  await page.waitForFunction(() => !document.querySelector('.ant-drawer-open'), null, { timeout: 15000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('润滑')), null, { timeout: 15000 })
  const newSkillCard = page.locator('.wb-card').filter({ hasText: '润滑' }).first()
  await newSkillCard.scrollIntoViewIfNeeded()
  await pause(1400)
  await resetScroll()
  await pause(250)
  await moveClick(page.locator('button', { hasText: '导入 Skill' }), { pauseAfter: 500 })
  await waitText('导入技能包（SKILL.md / JSON）', 8000)
  const modal = page.locator('.ant-modal-content').filter({ hasText: '导入技能包' }).first()
  await moveClick(modal.locator('button', { hasText: '填入示例 SKILL.md' }), { pauseAfter: 600 })
  await pause(750)
  await moveClick(modal.locator('button', { hasText: '导入技能' }), { pauseAfter: 400 })
  await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal'), null, { timeout: 12000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.wb-card')].some((c) => c.innerText.includes('轴承润滑检查')), null, { timeout: 12000 })
  let impCard = page.locator('.wb-card').filter({ hasText: '轴承润滑检查' }).first()
  await impCard.scrollIntoViewIfNeeded()
  await pause(1500)
  await moveClick(impCard.locator('button', { hasText: '上架' }), { pauseAfter: 500 })
  await page.waitForFunction(() => {
    const cs = [...document.querySelectorAll('.wb-card')].filter((c) => c.innerText.includes('轴承润滑检查'))
    return cs.some((c) => c.innerText.includes('已上架'))
  }, null, { timeout: 10000 })
  await pause(900)
  impCard = page.locator('.wb-card').filter({ hasText: '轴承润滑检查' }).first()
  await moveClick(impCard, { pauseAfter: 600 })
  await waitText('SKILL.md（技能包定义）', 10000)
  await pause(900)
  await scrollElement('.ant-drawer-body', 560, 650)
  await pause(1400)
  await moveClick(page.locator('.ant-drawer-content button', { hasText: '运行评测' }), { pauseAfter: 450 })
  await pause(1400)
  await page.keyboard.press('Escape')
  await page.locator('.ant-drawer-open').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
  await pause(500)
})

// ================= 第 6 章 =================
await runChapter(6, '企业系统集群 · 11 套业务系统', '55 类资源 · 460 条业务记录 · 连接器逐一对接 · 受控写', async () => {
  await goMenu('企业系统')
  await waitText('企业系统集群', 12000)
  await page.waitForFunction(() => document.querySelectorAll('.sys-card').length === 11, null, { timeout: 12000 })
  await pause(1100)
  await scrollWindowTo(480, 650)
  await pause(1200)
  await scrollWindowTo(900, 700)
  await pause(1200)
  await resetScroll()
  await pause(350)
  await moveClick(page.locator('.sys-card').filter({ hasText: 'MES 制造执行系统' }).first(), { pauseAfter: 500 })
  await page.waitForFunction(() => location.hash.startsWith('#/systems/conn_mes'), null, { timeout: 12000 })
  await waitText('MES 制造执行系统', 12000)
  await waitText('系统资源', 12000)
  await waitText('MO-20261228-PM01', 12000)
  await pause(900)
  const search = page.locator('input[placeholder^="在「生产工单」中搜索"]')
  await typeText(search, 'PM01', { delay: 70, enter: true, pauseAfter: 700 })
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length === 1, null, { timeout: 8000 })
  await moveClick(page.locator('.ant-table-tbody tr.ant-table-row').first(), { pauseAfter: 400 })
  await page.locator('.ant-drawer-content').waitFor({ state: 'visible', timeout: 8000 })
  await waitText('plan_qty', 8000)
  await pause(1300)
  await moveClick(page.locator('.ant-drawer-close'), { pauseAfter: 500 })
  await page.evaluate(() => { location.hash = '#/systems/conn_scada' })
  await waitText('SCADA 监控组态', 12000)
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await pause(300)
  await page.locator('.wb-card').filter({ hasText: '时序数据浏览器' }).first().scrollIntoViewIfNeeded()
  await pause(1700)
  await page.evaluate(() => { location.hash = '#/systems/conn_tsdb' })
  await waitText('时序数据库（TDengine）', 12000)
  await page.evaluate(() => window.scrollTo(0, 0))
  await pause(350)
  await moveClick(page.locator('.sys-resource-card').filter({ hasText: '24h 统计' }).first(), { pauseAfter: 500 })
  await waitText('m101_vib_x', 10000)
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 15000 })
  await page.locator('.wb-card').filter({ hasText: '时序数据浏览器' }).first().scrollIntoViewIfNeeded()
  await pause(1700)
})

// ================= 第 7 章 =================
await runChapter(7, '连接与模型 · 综合调度', '11 个连接器 · 7 个模型 · 6 大跨系统场景 · 报告与审批', async () => {
  await goMenu('连接与模型')
  await waitText('连接与模型中心', 12000)
  await waitText('MES 制造执行系统', 12000)
  await pause(1000)
  await scrollWindowTo(360, 600)
  await pause(900)
  await resetScroll()
  await pause(250)
  await moveClick(page.getByRole('tab', { name: /模型网关/ }), { pauseAfter: 550 })
  await waitText('路由预览', 12000)
  await pause(500)
  await moveClick(page.locator('button', { hasText: '路由预览' }).first(), { pauseAfter: 400 })
  await waitText('选中模型', 12000)
  await pause(1400)
  await scrollWindowTo(360, 600)
  await pause(900)
  await resetScroll()
  await pause(250)
  await moveClick(page.getByRole('tab', { name: '综合调度' }), { pauseAfter: 600 })
  await waitText('跨系统综合调度台', 12000)
  await page.waitForFunction(() => document.querySelectorAll('.dispatch-scenario').length === 6, null, { timeout: 10000 })
  await pause(1000)
  await moveClick(page.locator('.dispatch-scenario').filter({ hasText: 'M-101 振动异常综合调度' }).first(), { pauseAfter: 500 })
  await moveClick(page.locator('button', { hasText: '开始综合调度' }), { pauseAfter: 300 })
  await waitText('跨系统工具调用轨迹', 35000)
  await page.getByText('跨系统发现与风险').first().waitFor({ state: 'visible', timeout: 35000 })
  await waitText('综合结论与建议', 12000)
  await pause(1300)
  await page.locator('.wb-card').filter({ hasText: '跨系统发现与风险' }).first().scrollIntoViewIfNeeded()
  await pause(1400)
  await scrollWindowTo(await page.evaluate(() => window.scrollY + 500), 650)
  await pause(1400)
  await scrollWindowTo(await page.evaluate(() => window.scrollY + 560), 700)
  await pause(1400)
  const previewBtn = page.locator('button', { hasText: '预览调度报告' })
  if (await previewBtn.count()) {
    await previewBtn.first().scrollIntoViewIfNeeded()
    await moveClick(previewBtn.first(), { pauseAfter: 600 })
    await page.locator('.ant-modal-content').filter({ hasText: /综合调度报告|调度信息/ }).first().waitFor({ state: 'visible', timeout: 10000 })
    await pause(1500)
    await scrollElement('.ant-modal-body', 420, 650)
    await pause(1400)
    await moveClick(page.locator('.ant-modal-close').first(), { pauseAfter: 500 })
  }
})

// ================= 第 8 章 =================
await runChapter(8, 'AI 对话 · Codex 风格任务闭环', '自然语言 → 任务单 → 确定性分析 → 交付物 → 审批草案', async () => {
  await goMenu('AI 对话')
  await page.locator('.chat-layout').waitFor({ state: 'visible', timeout: 12000 })
  await moveClick(page.locator('.chat-sessions-head button', { hasText: '新对话' }), { pauseAfter: 500 })
  await waitText('有什么可以帮你？', 12000)
  await pause(1000)
  await moveClick(page.locator('.chat-suggest-card', { hasText: '诊断 M-101 振动升高并生成工单草案' }), { pauseAfter: 150 })
  await waitBody('已识别为「设备点检与检修」场景', 40000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 40000 })
  await settleChat(40000)
  await pause(1200)
  await chatBottom()
  await pause(1400)
  await moveClick(page.locator('.chat-step-toggle', { hasText: '执行步骤' }).first(), { pauseAfter: 800 })
  await scrollElement('.chat-scroll', 180, 450)
  await pause(1400)
  await moveClick(page.locator('.chat-step-toggle', { hasText: '执行步骤' }).first(), { pauseAfter: 500 })
  await chatBottom()
  await pause(700)
  await moveClick(page.locator('.chat-artifact-card').first(), { pauseAfter: 700 })
  await waitText(/交付物预览 · ART-/, 12000)
  await pause(1500)
  await scrollElement('.ant-modal-body', 300, 550)
  await pause(1200)
  await moveClick(page.locator('.ant-modal-close'), { pauseAfter: 450 })
  await chatBottom()
  await pause(600)
  await typeText(page.locator('.chat-composer textarea'), '再生成一份工单草案', { enter: true, pauseAfter: 200 })
  await page.waitForFunction(() => document.querySelectorAll('.chat-approval').length >= 2, null, { timeout: 40000 })
  await settleChat(40000)
  await chatBottom()
  await pause(1300)
  await moveClick(page.locator('.chat-sessions-head button', { hasText: '新对话' }), { pauseAfter: 450 })
  await waitText('有什么可以帮你？', 12000)
  await pause(400)
  await typeText(page.locator('.chat-composer textarea'), '我的待办审批有哪些？', { enter: true, pauseAfter: 200 })
  await waitBody('当前待审批', 25000)
  await settleChat(25000)
  await chatBottom()
  await pause(1300)
})

// ================= 第 9 章 =================
await runChapter(9, '任务与受控审批闭环', '五字段任务单 → 执行轨迹 → 人工审批 → CMMS 回执 → 审计', async () => {
  await goMenu('任务与对话')
  await waitText('任务与对话', 12000)
  await waitText('M-101 磨机振动升高诊断与检修方案', 12000)
  await pause(900)
  await scrollWindowTo(420, 600)
  await pause(900)
  await resetScroll()
  await pause(250)
  const taskCard = page.locator('.wb-card.wb-hover-card', { hasText: 'M-101' }).first()
  await moveClick(taskCard, { pauseAfter: 500 })
  await page.waitForURL(/\/tasks\/task_/, { timeout: 12000 }).catch(() => {})
  await waitText('任务单（五字段组）', 12000)
  await pause(1000)
  await scrollWindowTo(560, 700)
  await pause(1300)
  await scrollWindowTo(1120, 750)
  await pause(1300)
  await resetScroll()
  await pause(300)
  await goMenu('审批中心')
  await waitText('建议—仿真—审批—执行—回执', 12000)
  await pause(900)
  const card = page.locator('.wb-card').filter({ hasText: '工单下发 CMMS（综合调度）' }).first()
  await card.waitFor({ state: 'visible', timeout: 12000 })
  await card.scrollIntoViewIfNeeded()
  await pause(900)
  await moveClick(card.locator('button', { hasText: '核对并执行' }), { pauseAfter: 500 })
  await waitText('核对并执行：二次确认', 10000)
  await pause(900)
  await typeText(page.locator('.ant-modal textarea'), '核对无误，同意执行', { delay: 32, pauseAfter: 250 })
  await pause(500)
  await moveClick(page.locator('.ant-modal button', { hasText: '确认执行并取回执' }), { pauseAfter: 250 })
  await page.waitForFunction(() => {
    const text = document.body.innerText
    return text.includes('审批通过') || text.includes('CMMS-ACK-') || document.querySelectorAll('.ant-modal').length === 0
  }, null, { timeout: 15000 })
  await pause(700)
  await moveClick(page.locator('.ant-segmented-item', { hasText: '已完成' }), { pauseAfter: 700 })
  await waitText(/CMMS-ACK-/, 15000)
  await pause(1400)
  await scrollWindowTo(120, 500)
  await pause(900)
})

// ================= 第 10 章 =================
await runChapter(10, '能力全景 · 从应用到治理', '8 大场景应用 · 知识与数据 · 交付 · 运营 · 治理 · 场景工厂 · 设置', async () => {
  await goMenu('应用中心')
  await waitText('应用中心', 12000)
  await waitText('设备点检与检修', 12000)
  await pause(1500)
  await scrollWindowTo(380, 650)
  await pause(1200)
  await resetScroll()
  await pause(250)
  await goMenu('知识与数据')
  await waitText(/知识与数据/, 12000)
  await pause(1300)
  await scrollWindowTo(360, 600)
  await pause(1000)
  await resetScroll()
  await goMenu('交付中心')
  await waitText(/交付中心/, 12000)
  await pause(1200)
  await scrollWindowTo(320, 500)
  await pause(1000)
  await resetScroll()
  await goMenu('运营看板')
  await waitText('北极星指标', 12000)
  await pause(1200)
  await scrollWindowTo(420, 600)
  await pause(1000)
  await resetScroll()
  await goMenu('治理与审计')
  await waitText('哈希链审计', 12000)
  await pause(700)
  await moveClick(page.locator('button', { hasText: '校验审计链' }), { pauseAfter: 500 })
  await waitText(/链有效/, 12000)
  await pause(1400)
  await scrollWindowTo(380, 550)
  await pause(1000)
  await resetScroll()
  await goMenu('场景工厂')
  await waitText('场景优先级矩阵', 12000)
  await pause(1400)
  await scrollWindowTo(360, 600)
  await pause(1100)
  await resetScroll()
  await goMenu('设置')
  await waitText('租户与部署', 12000)
  await pause(1300)
  await scrollWindowTo(380, 600)
  await pause(1200)
  await resetScroll()
  await pause(250)
})

// ---------- 片尾卡 ----------
{
  const t0 = Date.now()
  await showCard({
    kicker: '数智江海·工业工作台 · V1.0',
    title: '全功能演示结束',
    subtitle: '让现场问题有据可依，让每一次任务都留下可复用的组织资产',
    items: ['后端单测 32/32', '端到端验收全部通过', '11 套企业系统 · 6 大调度场景', '一键启动器'],
    footer: './launcher/workbench-launcher.sh start · http://127.0.0.1:8787/'
  })
  chapters.push({ key: 'end', name: '片尾卡', start: Number((t0 / 1000).toFixed(2)), seconds: 0 })
  const hold = targetFor('end', 0.9) || 9.5
  if (DRY) await pause(hold * 1000)
  else await realWait(hold * 1000)
  chapters[chapters.length - 1].seconds = Number(((Date.now() - t0) / 1000).toFixed(1))
}

let videoFile = null
if (!DRY) {
  const video = page.video()
  if (video) videoFile = await video.path()
}
await context.close()
await browser.close()

const totalSeconds = chapters.reduce((s, c) => s + (c.seconds || 0), 0)
const summary = {
  time: new Date().toISOString(),
  dry: DRY,
  base: BASE,
  title: '数智江海·工业工作台 V1.0 全功能演示（v2 录屏原片）',
  chapters,
  totalSeconds: Number(totalSeconds.toFixed(1)),
  warnings,
  consoleErrors
}
console.log('\n录制结束：章节耗时')
chapters.forEach((c) => console.log(`  ${String(c.key).padEnd(6)} ${c.name} — ${c.seconds}s${c.targetSeconds ? `（目标≥${c.targetSeconds}s）` : ''}${c.ok === false ? ' ✖' : ''}`))
if (warnings.length) {
  console.log(`\n脚本告警（${warnings.length}）：`)
  warnings.forEach((w) => console.log(`  - [${w.chapter}] ${w.error}`))
}
if (consoleErrors.length) console.log(`\n浏览器 Console 报错（${consoleErrors.length}）：\n  - ` + consoleErrors.slice(0, 5).join('\n  - ').slice(0, 600))
if (DRY) {
  process.exit(warnings.length ? 1 : 0)
}
if (!videoFile || !fs.existsSync(videoFile)) {
  console.error('未生成录制文件')
  process.exit(1)
}
fs.copyFileSync(videoFile, VIDEO_BASENAME_WEB)
summary.rawWebm = VIDEO_BASENAME_WEB
summary.rawSizeMB = Number((fs.statSync(VIDEO_BASENAME_WEB).size / 1048576).toFixed(2))
fs.writeFileSync(path.join(__dirname, 'demo-video-v2-report.json'), JSON.stringify(summary, null, 2))
console.log(`\n✔ 录屏原片已保存：${VIDEO_BASENAME_WEB}（${summary.rawSizeMB} MB）；请运行 node e2e/demo-voice-v2.mjs 生成配音+专业字幕成片`)
process.exit(warnings.length ? 1 : 0)
