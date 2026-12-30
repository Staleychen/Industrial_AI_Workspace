// 工业 AI 工作台 · 1080P 全功能演示视频录制脚本
// 用法：node e2e/demo-video.mjs               正式录制 + 转码 MP4
//       DEMO_DRY=1 DEMO_SPEED=0.06 node e2e/demo-video.mjs   快速走查（不录制）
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
const RAW_DIR = process.env.DEMO_RAW_DIR || '/tmp/zhanlu/demo-raw'
const OUT_DIR = process.env.DEMO_OUT_DIR || path.resolve(__dirname, '../../demo')
const VIDEO_BASENAME = '工业AI工作台-功能演示-1080P'

fs.mkdirSync(OUT_DIR, { recursive: true })
fs.rmSync(RAW_DIR, { recursive: true, force: true })
fs.mkdirSync(RAW_DIR, { recursive: true })

const warnings = []
const chapters = []
let chapterStart = 0
let currentChapterName = ''

function log(msg) {
  console.log(msg)
}

const resetRes = await fetch(`${API}/api/dev/reset`, { method: 'POST', headers: { 'X-User-Id': 'u_itot' } })
if (!resetRes.ok) throw new Error(`重置演示数据失败：HTTP ${resetRes.status}`)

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
page.setDefaultTimeout(9000)
const consoleErrors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))

function pause(ms) {
  return page.waitForTimeout(Math.max(30, Math.round(ms * SPEED)))
}

function installOverlay() {
  if (!document.getElementById('demo-style')) {
    const style = document.createElement('style')
    style.id = 'demo-style'
    style.textContent = `
      #demo-cursor { position: fixed; left: -100px; top: -100px; width: 30px; height: 30px; margin-left: -15px; margin-top: -15px; border-radius: 50%; border: 2px solid rgba(42,128,233,.95); background: rgba(42,128,233,.18); box-shadow: 0 0 0 2px rgba(255,255,255,.85), 0 4px 16px rgba(0,0,0,.25); z-index: 2147483647; pointer-events: none; box-sizing: border-box; }
      #demo-cursor::after { content: ''; position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: #2A80E9; }
      .demo-ripple { position: fixed; width: 20px; height: 20px; margin-left: -10px; margin-top: -10px; border-radius: 50%; border: 3px solid rgba(42,128,233,.8); pointer-events: none; z-index: 2147483646; animation: demoRipple .55s ease-out forwards; box-sizing: border-box; }
      @keyframes demoRipple { from { transform: scale(.6); opacity: .95; } to { transform: scale(3.2); opacity: 0; } }
      #demo-caption { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); max-width: 1560px; min-width: 640px; background: rgba(8, 20, 42, .92); color: #fff; padding: 14px 30px 16px; border-radius: 16px; z-index: 2147483645; pointer-events: none; text-align: center; box-shadow: 0 18px 50px rgba(0,0,0,.38); border: 1px solid rgba(124,196,255,.28); transition: opacity .25s ease; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'WenQuanYi Micro Hei', sans-serif; }
      #demo-caption .demo-chapter { font-size: 16px; letter-spacing: .14em; color: #7cc4ff; margin-bottom: 5px; font-weight: 600; }
      #demo-caption .demo-text { font-size: 26px; line-height: 1.5; font-weight: 500; white-space: normal; }
      #demo-titlecard { position: fixed; inset: 0; z-index: 2147483646; display: flex; align-items: center; justify-content: center; padding: 80px; box-sizing: border-box; color: #fff; background: radial-gradient(1100px 620px at 18% 18%, rgba(77,156,255,.38), transparent 62%), radial-gradient(900px 520px at 85% 82%, rgba(29,211,176,.18), transparent 60%), linear-gradient(135deg, #061226 0%, #0b2350 52%, #103d8c 100%); opacity: 1; transition: opacity .42s ease; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'WenQuanYi Micro Hei', sans-serif; animation: demoCardIn .5s ease both; }
      @keyframes demoCardIn { from { opacity: 0; } to { opacity: 1; } }
      #demo-titlecard .demo-card-inner { max-width: 1400px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 22px; }
      #demo-titlecard .demo-logo { width: 84px; height: 84px; border-radius: 24px; background: linear-gradient(135deg, #2A80E9, #4d9cff); display: flex; align-items: center; justify-content: center; font-size: 40px; font-weight: 800; box-shadow: 0 18px 46px rgba(42,128,233,.45); }
      #demo-titlecard .demo-kicker { font-size: 22px; letter-spacing: .32em; color: #7cc4ff; font-weight: 600; }
      #demo-titlecard .demo-title { font-size: 76px; font-weight: 800; letter-spacing: .02em; line-height: 1.18; text-shadow: 0 6px 30px rgba(0,0,0,.35); }
      #demo-titlecard .demo-subtitle { font-size: 28px; color: rgba(255,255,255,.86); line-height: 1.5; }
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
  if (!document.getElementById('demo-caption')) {
    const cap = document.createElement('div')
    cap.id = 'demo-caption'
    cap.style.opacity = '0'
    const ch = document.createElement('div')
    ch.className = 'demo-chapter'
    const tx = document.createElement('div')
    tx.className = 'demo-text'
    cap.appendChild(ch)
    cap.appendChild(tx)
    document.body.appendChild(cap)
  }
  if (!window.__demoListeners) {
    window.__demoListeners = true
    document.addEventListener(
      'mousemove',
      (e) => {
        const cur = document.getElementById('demo-cursor')
        if (cur) {
          cur.style.left = `${e.clientX}px`
          cur.style.top = `${e.clientY}px`
        }
      },
      true
    )
    document.addEventListener(
      'mousedown',
      (e) => {
        const ripple = document.createElement('div')
        ripple.className = 'demo-ripple'
        ripple.style.left = `${e.clientX}px`
        ripple.style.top = `${e.clientY}px`
        document.body.appendChild(ripple)
        setTimeout(() => ripple.remove(), 650)
      },
      true
    )
  }
}

async function ensureOverlay() {
  await page.evaluate(installOverlay)
}

async function setCaption(chapter, text) {
  await page.evaluate(installOverlay)
  await page.evaluate(
    ({ chapter, text }) => {
      const cap = document.getElementById('demo-caption')
      if (!cap) return
      cap.querySelector('.demo-chapter').textContent = chapter
      cap.querySelector('.demo-text').textContent = text
      cap.style.bottom = document.querySelector('.chat-layout') ? '158px' : '28px'
      cap.style.opacity = '1'
    },
    { chapter, text }
  )
  await pause(160)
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
  logo.textContent = '工'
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
  await pause(500)
}

async function titleCard(data, holdMs = 4600) {
  await page.evaluate(showCardFn, data)
  await pause(holdMs)
  await hideCard()
}

async function chapterCard(num, title, desc) {
  currentChapterName = `${String(num).padStart(2, '0')} · ${title}`
  chapterStart = Date.now()
  await page.evaluate(showCardFn, { kicker: `第 ${num} 章`, title, subtitle: desc })
  await pause(1550)
  await hideCard()
}

function endChapter() {
  if (currentChapterName) chapters.push({ name: currentChapterName, seconds: Number(((Date.now() - chapterStart) / 1000).toFixed(1)) })
  currentChapterName = ''
}

async function waitText(re, timeout = 15000) {
  await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}

async function waitBody(text, timeout = 25000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout })
}

async function settleChat(timeout = 30000) {
  await page.waitForFunction(() => !document.querySelector('.chat-caret'), null, { timeout })
  await pause(220)
}

async function moveClick(locator, { pauseAfter = 200, timeout = 9000 } = {}) {
  const l = locator.first()
  await l.waitFor({ state: 'visible', timeout })
  await l.scrollIntoViewIfNeeded()
  await pause(240)
  const box = await l.boundingBox()
  if (box) {
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y, { steps: 16 })
    await pause(170)
    await page.mouse.down()
    await pause(70)
    await page.mouse.up()
  } else {
    await l.click()
  }
  if (pauseAfter) await pause(pauseAfter)
}

async function typeText(locator, text, { delay = 26, enter = false, pauseAfter = 200 } = {}) {
  await moveClick(locator, { pauseAfter: 140 })
  await page.keyboard.type(text, { delay: Math.max(5, Math.round(delay * Math.min(1, SPEED + 0.2))) })
  await pause(260)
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

async function chatTop() {
  await page.evaluate(() => {
    const el = document.querySelector('.chat-scroll')
    if (el) el.scrollTop = 0
  })
  await pause(160)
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

async function runChapter(name, fn) {
  log(`▶ ${name}`)
  try {
    await fn()
    endChapter()
    log(`  ✔ ${name}`)
  } catch (e) {
    endChapter()
    const msg = String(e?.message || e).split('\n')[0]
    warnings.push({ chapter: name, error: msg })
    log(`  ✖ ${name}: ${msg}`)
    await cleanupAfterError()
    try {
      await hideCard()
    } catch {
      // ignore
    }
  }
}

let chapterLabel = ''

await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' })
await waitText('选择岗位身份进入工作台', 15000)
await page.evaluate(() => localStorage.removeItem('wb_user_id'))
await page.reload({ waitUntil: 'domcontentloaded' })
await waitText('选择岗位身份进入工作台', 15000)
await ensureOverlay()

await titleCard(
  {
    kicker: '工业 AI 工作台 · V1.0',
    title: '工业 AI 工作台',
    subtitle: '任务单驱动的工业智能体工程化工作台 · 1 + 1 + 5 + N',
    items: ['1 个统一入口', '1 套可信底座', '5 类能力中心', '8 个场景应用'],
    footer: '全功能演示 · 1080P · 演示身份：七类核心用户'
  },
  5200
)

chapterLabel = '01 · 统一入口与角色工作台'
await runChapter('统一入口与角色工作台', async () => {
  await setCaption(chapterLabel, '七类核心用户统一入口：一线操作工 / 工艺 / 设备 / 质量 / 计划 / 厂长 / IT-OT，按岗位身份登录（演示环境免密）')
  await pause(2800)
  await setCaption(chapterLabel, '三条红线：不直控安全联锁与关键设备参数 · 无审批不写入生产系统 · 不用未授权数据训练模型；任务单是核心对象')
  await pause(2800)
  await setCaption(chapterLabel, '以设备工程师「张明远」进入工作台：我的任务、待办审批、快捷应用、北极星指标与经营指标一屏总览')
  await moveClick(page.locator('.wb-card.wb-hover-card', { hasText: '张明远' }).first(), { pauseAfter: 300 })
  await waitText(/你好，张明远/, 15000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(600, 700)
  await pause(1500)
  await scrollWindowTo(1220, 800)
  await pause(1800)
  await scrollWindowTo(0, 700)
  await pause(400)
  await setCaption(chapterLabel, '角色化入口：切换为质量工程师「陈思雨」，工作台聚合内容随岗位变化')
  await moveClick(page.locator('header.wb-topbar').getByText('张明远', { exact: true }), { pauseAfter: 600 })
  await moveClick(page.locator('.ant-dropdown-menu-item', { hasText: '切换为 陈思雨' }), { pauseAfter: 450 })
  await waitText(/你好，陈思雨/, 12000)
  await pause(1700)
  await moveClick(page.locator('header.wb-topbar').getByText('陈思雨', { exact: true }), { pauseAfter: 600 })
  await moveClick(page.locator('.ant-dropdown-menu-item', { hasText: '切换为 张明远' }), { pauseAfter: 450 })
  await waitText(/你好，张明远/, 12000)
  await pause(900)
})

chapterLabel = '02 · AI 对话 · Codex 风格'
await runChapter('AI 对话（Codex 风格）', async () => {
  await chapterCard(2, 'AI 对话 · Codex 风格', '自然语言驱动任务闭环：意图路由 → 任务单 → 确定性分析 → 交付物 → 审批')
  await setCaption(chapterLabel, '顶栏「AI 对话」：左侧会话历史，右侧对话流，像 Codex 一样直接描述现场问题')
  await moveClick(page.locator('header.wb-topbar button', { hasText: 'AI 对话' }), { pauseAfter: 500 })
  await waitText('有什么可以帮你？', 12000)
  await pause(2200)
  await setCaption(chapterLabel, '10 个快捷提示覆盖 8 大场景与查询；Enter 发送、Shift+Enter 换行，可指定场景与模型')
  await moveClick(page.locator('.chat-suggest-card', { hasText: '诊断 M-101 振动升高并生成工单草案' }), { pauseAfter: 120 })
  await setCaption(chapterLabel, '执行中：理解问题 → 识别场景与技能 → 装配上下文 → 确定性分析 → 生成交付物与审批草案')
  await waitBody('已识别为「设备点检与检修」场景', 30000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 30000 })
  await settleChat()
  await pause(1400)
  await setCaption(chapterLabel, '回复包含根因假设（轴承磨损/润滑不良 82%）、处理建议与人工复核点；写操作只生成草案并进入审批')
  await pause(2600)
  await setCaption(chapterLabel, 'Codex 风格执行步骤：展开查看 6 个工具调用与中间结果（阈值/趋势/检索/校验）')
  await moveClick(page.locator('.chat-step-toggle', { hasText: '执行步骤' }), { pauseAfter: 900 })
  await scrollElement('.chat-scroll', 200, 500)
  await pause(1400)
  await moveClick(page.locator('.chat-step-toggle', { hasText: '执行步骤' }), { pauseAfter: 500 })
  await setCaption(chapterLabel, '参考来源：现行手册条款与历史案例，绑定版本与生效日期')
  await moveClick(page.locator('.chat-step-toggle', { hasText: '参考来源' }), { pauseAfter: 900 })
  await pause(1400)
  await moveClick(page.locator('.chat-step-toggle', { hasText: '参考来源' }), { pauseAfter: 500 })
  await chatBottom()
  await setCaption(chapterLabel, '产物卡片：点击预览结构化诊断报告（根因、测点评测、建议与复核点）')
  await moveClick(page.locator('.chat-artifact-card').first(), { pauseAfter: 800 })
  await waitText(/交付物预览 · ART-/, 12000)
  await pause(1700)
  await moveClick(page.locator('.ant-modal-close'), { pauseAfter: 450 })
  await setCaption(chapterLabel, '审批提示联动审批中心：人工确认前不会写回 CMMS；可跳转关联任务查看完整执行轨迹')
  await chatBottom()
  await pause(1400)
  await setCaption(chapterLabel, '多轮上下文：输入「再生成一份工单草案」，自动继承 M-101 设备与设备场景')
  await typeText(page.locator('.chat-composer textarea'), '再生成一份工单草案', { enter: true, pauseAfter: 200 })
  await page.waitForFunction(() => document.querySelectorAll('.chat-approval').length >= 2, null, { timeout: 30000 })
  await settleChat()
  await chatBottom()
  await pause(1500)
  await setCaption(chapterLabel, '新对话 → 质量 8D：分析批次 B20261218 烧结裂纹并生成 8D 报告')
  await moveClick(page.getByRole('button', { name: /新对话/ }), { pauseAfter: 450 })
  await waitText('有什么可以帮你？', 12000)
  await pause(600)
  await moveClick(page.locator('.chat-suggest-card', { hasText: '分析批次 B20261218 烧结裂纹并生成 8D 报告' }), { pauseAfter: 120 })
  await waitBody('已识别为「质量分析与 8D」场景', 30000)
  await page.locator('.chat-artifact-card').first().waitFor({ state: 'visible', timeout: 30000 })
  await settleChat()
  await chatBottom()
  await pause(1500)
  await setCaption(chapterLabel, '查询意图：直接问「我的待办审批有哪些？」即可列出待审批写操作')
  await moveClick(page.getByRole('button', { name: /新对话/ }), { pauseAfter: 450 })
  await waitText('有什么可以帮你？', 12000)
  await pause(500)
  await typeText(page.locator('.chat-composer textarea'), '我的待办审批有哪些？', { enter: true, pauseAfter: 200 })
  await waitBody('当前待审批', 25000)
  await settleChat()
  await chatBottom()
  await pause(1500)
  await setCaption(chapterLabel, '会话自动标题、持久化与切换：点击左侧历史会话即可恢复完整上下文')
  await moveClick(page.locator('.chat-session-item', { hasText: '诊断 M-101' }).first(), { pauseAfter: 900 })
  await waitBody('轴承磨损 / 润滑不良', 15000)
  await settleChat()
  await chatTop()
  await pause(1200)
})

chapterLabel = '03 · 任务与对话中心 · 受控审批闭环'
await runChapter('任务单与受控审批闭环', async () => {
  await chapterCard(3, '任务与对话中心 · 受控审批闭环', '任务单五字段组 → 执行链路 → 人工审批 → 回执闭环')
  await setCaption(chapterLabel, '任务列表：任务状态机（待执行 / 待审批 / 已完成 / 已取消），支持状态、场景与关键字筛选')
  await goMenu('任务与对话')
  await waitText('任务与对话', 12000)
  await waitText('M-101 磨机振动升高诊断与检修方案', 12000)
  await pause(1700)
  await scrollWindowTo(430, 600)
  await pause(1100)
  await resetScroll()
  await setCaption(chapterLabel, '新建任务单：五字段组——对象 / 目标 / 约束 / 资源 / 责任与验收')
  await moveClick(page.locator('.page-actions button', { hasText: '新建任务单' }), { pauseAfter: 450 })
  await waitText('新建任务单', 12000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(480, 700)
  await pause(1300)
  await scrollWindowTo(900, 700)
  await pause(1300)
  await resetScroll()
  await pause(300)
  await setCaption(chapterLabel, '确认后「保存并立即执行」：创建任务单 → 上下文装配 → 分析 → 结果校验 → 交付与审批')
  await moveClick(page.locator('button', { hasText: '保存并立即执行' }), { pauseAfter: 250 })
  await page.waitForURL(/\/tasks\/task_/, { timeout: 15000 })
  await waitText(/已生成工单草案并提交审批/, 25000)
  await resetScroll()
  await pause(1500)
  await setCaption(chapterLabel, '任务详情：五字段任务单、对话与执行步骤、参考来源、执行轨迹事件与交付物')
  await scrollWindowTo(520, 700)
  await pause(1400)
  await scrollWindowTo(1050, 800)
  await pause(1500)
  await scrollWindowTo(1520, 800)
  await pause(1500)
  await resetScroll()
  await pause(300)
  await setCaption(chapterLabel, '人工审批中心：核对动作预览、影响范围与审批时间线，再做二次确认')
  await goMenu('审批中心')
  await waitText('建议—仿真—审批—执行—回执', 12000)
  await pause(1400)
  await scrollWindowTo(430, 650)
  await pause(1300)
  await scrollWindowTo(820, 700)
  await pause(1300)
  await setCaption(chapterLabel, '二次确认：核对目标系统、设备与影响预览后「确认执行并取回执」')
  await moveClick(page.locator('button', { hasText: '核对并执行' }).first(), { pauseAfter: 550 })
  await waitText('核对并执行：二次确认', 10000)
  await pause(1000)
  await typeText(page.locator('.ant-modal textarea'), '核对无误，同意执行', { delay: 34, pauseAfter: 200 })
  await pause(600)
  const confirmBtn = page.locator('.ant-modal button', { hasText: '确认执行并取回执' })
  await moveClick(confirmBtn, { pauseAfter: 200 })
  await page.waitForFunction(
    () => {
      const text = document.body.innerText
      return text.includes('审批通过') || text.includes('CMMS-ACK-') || document.querySelectorAll('.ant-modal').length === 0
    },
    null,
    { timeout: 12000 }
  )
  await pause(650)
  await setCaption(chapterLabel, '审批通过：待审批列表自动移除该单；切换到「已完成」查看 CMMS 回执')
  await moveClick(page.locator('.ant-segmented-item', { hasText: '已完成' }), { pauseAfter: 750 })
  await waitText(/CMMS-ACK-/, 15000)
  await pause(1400)
  await setCaption(chapterLabel, '审批通过 → 受控写入 CMMS → 读取回执 → 任务闭环；幂等键防重复提交，全程写入审计链')
  await pause(2400)
  await scrollWindowTo(120, 500)
  await pause(900)
})

chapterLabel = '04 · 应用中心 · 8 个工业场景'
await runChapter('应用中心与 8 个工业场景', async () => {
  await chapterCard(4, '应用中心 · 8 个工业场景', '5 个 P0 场景 + 2 个 P1 场景 + 1 个 P2 场景，先窄后宽')
  const backToApps = async () => {
    await goMenu('应用中心')
    await waitText('应用中心', 12000)
    await resetScroll()
    await pause(550)
  }
  await setCaption(chapterLabel, '应用中心：P0 灯塔/快速见效、P1 重点培育、P2 观察储备，共 8 个工业应用')
  await goMenu('应用中心')
  await waitText('应用中心', 12000)
  await waitText('设备点检与检修', 12000)
  await pause(1700)
  await scrollWindowTo(400, 650)
  await pause(1200)
  await resetScroll()

  await setCaption(chapterLabel, '设备点检与检修：设备档案、测点时序（阈值线/趋势）、报警与 CMMS 工单')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '设备点检与检修' }).first(), { pauseAfter: 700 })
  await waitText('测点时序（近 24 小时', 15000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(430, 700)
  await pause(1400)
  await setCaption(chapterLabel, '时序阈值判定：切换测点查看轴承温度趋势（预警 75℃ / 报警 85℃）')
  await moveClick(page.locator('.ant-segmented-item', { hasText: '轴承温度' }).first(), { pauseAfter: 1000 })
  await scrollWindowTo(930, 700)
  await pause(1400)
  await setCaption(chapterLabel, '一键 AI 诊断：自动生成诊断报告与工单草案并进入审批')
  await moveClick(page.locator('button', { hasText: 'AI 诊断并生成工单草案' }), { pauseAfter: 250 })
  await page.waitForURL(/\/tasks\/task_/, { timeout: 20000 })
  await waitText(/已生成工单草案并提交审批/, 25000)
  await resetScroll()
  await pause(1400)
  await backToApps()

  await setCaption(chapterLabel, '质量分析与 8D：缺陷/客诉、过程参数偏差（程序计算）与 8D 交付物')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '质量分析与 8D' }).first(), { pauseAfter: 700 })
  await waitText('过程参数偏差', 15000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(440, 700)
  await pause(1300)
  await setCaption(chapterLabel, 'AI 分析并生成 8D 草案：D1–D8、证据链与纠正措施，质量放行由人签署')
  await moveClick(page.locator('button', { hasText: 'AI 分析并生成 8D 草案' }), { pauseAfter: 250 })
  await page.waitForURL(/\/tasks\/task_/, { timeout: 20000 })
  await waitText(/完成 8D 草案/, 25000)
  await scrollWindowTo(540, 700)
  await pause(1400)
  await scrollWindowTo(1000, 700)
  await pause(1300)
  await backToApps()

  await setCaption(chapterLabel, '工艺 SOP 助手：现行版本工步与参数窗口，问答检索与参数核对')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '工艺 SOP 助手' }).first(), { pauseAfter: 700 })
  await waitText('工艺知识检索与参数核对', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(450, 700)
  await pause(1300)
  await resetScroll()
  await setCaption(chapterLabel, '检索并核对：命中现行条款 + 超窗口判定 + 变更评估草稿（变更须走审批）')
  await moveClick(page.locator('button', { hasText: '检索并核对' }).first(), { pauseAfter: 300 })
  await waitText('检索结果', 20000)
  await pause(1100)
  await scrollWindowTo(380, 700)
  await pause(1400)
  await scrollWindowTo(760, 700)
  await pause(1300)
  await backToApps()

  await setCaption(chapterLabel, '生产报表与班前会：OEE/FPY/停机由程序汇总计算，一键生成班前会摘要')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '生产报表与班前会' }).first(), { pauseAfter: 700 })
  await waitText('近 14 天 KPI 趋势', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(390, 700)
  await pause(1300)
  await setCaption(chapterLabel, '生成班前会摘要与交接班记录：作为交付物归档，异常清单可跟踪闭环')
  await moveClick(page.locator('button', { hasText: '生成班前会摘要与交接班记录' }), { pauseAfter: 250 })
  await page.waitForURL(/\/tasks\/task_/, { timeout: 20000 })
  await waitText('班前会摘要', 25000)
  await resetScroll()
  await pause(1500)
  await backToApps()

  await setCaption(chapterLabel, '安全培训与合规：规程问答带条款引用、随机组卷考核与隐患整改')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '安全培训与合规' }).first(), { pauseAfter: 700 })
  await waitText('规程问答', 15000)
  await resetScroll()
  await pause(1500)
  await moveClick(page.getByRole('button', { name: '进入高炉煤气区域作业有什么要求？' }), { pauseAfter: 350 })
  await waitText('回答（附现行规程条款引用）', 20000)
  await waitText('两人以上同行', 20000)
  await pause(1400)
  await scrollWindowTo(400, 700)
  await pause(1300)
  await setCaption(chapterLabel, '安全考核：随机组卷（不下发答案）→ 作答 → 后端评分与条款依据')
  await resetScroll()
  await moveClick(page.getByRole('tab', { name: '安全考核' }), { pauseAfter: 500 })
  await moveClick(page.locator('button', { hasText: '生成安全考核试卷' }), { pauseAfter: 250 })
  await waitText(/安全考核试卷（\d+ 题）/, 20000)
  await pause(900)
  const groups = page.locator('.ant-radio-group')
  const groupCount = await groups.count()
  for (let i = 0; i < groupCount; i++) {
    await moveClick(groups.nth(i).locator('label').first(), { pauseAfter: 160 })
  }
  await moveClick(page.locator('button', { hasText: '提交答卷并评分' }), { pauseAfter: 250 })
  await waitText('考核结果', 20000)
  await pause(1400)
  await scrollWindowTo(420, 700)
  await pause(1300)
  await setCaption(chapterLabel, '隐患与整改：分级统计、逾期识别与优先整改动作')
  await resetScroll()
  await moveClick(page.getByRole('tab', { name: '隐患与整改' }), { pauseAfter: 500 })
  await waitText('隐患分级与整改建议', 15000)
  await pause(1300)
  await scrollWindowTo(420, 700)
  await pause(1300)
  await backToApps()

  await setCaption(chapterLabel, '能耗优化（P1）：基线对比、异常解释与节能措施建议')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '能耗优化' }).first(), { pauseAfter: 700 })
  await waitText('日用电 vs 基线', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(440, 700)
  await pause(1400)
  await scrollWindowTo(880, 700)
  await pause(1200)
  await backToApps()

  await setCaption(chapterLabel, '供应链齐套跟单（P1）：缺口、覆盖率、延误天数与跟单动作')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '供应链齐套跟单' }).first(), { pauseAfter: 700 })
  await waitText('订单齐套明细', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(430, 700)
  await pause(1300)
  await backToApps()

  await setCaption(chapterLabel, '研发设计辅助（P2 观察储备）：图纸/标准检索与设计变更影响分析草稿')
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '研发设计辅助' }).first(), { pauseAfter: 700 })
  await waitText('研发设计辅助为 P2 观察储备场景', 15000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(350, 650)
  await pause(1200)
})

chapterLabel = '05 · 可信底座 · 知识与数据 / 技能 / 智能体'
await runChapter('可信底座：知识与数据、技能、智能体', async () => {
  await chapterCard(5, '可信底座 · 知识与数据 / 技能 / 智能体', '知识可运营 · 技能可复用 · 智能体有边界')
  await setCaption(chapterLabel, '知识与数据中心：五类知识资产、条款级引用、语义模型、指标字典与数据质量')
  await goMenu('知识与数据')
  await waitText('知识资产清单', 15000)
  await resetScroll()
  await pause(1500)
  await setCaption(chapterLabel, '条款级检索：输入「M-101 振动 7.1 报警阈值」，命中《M-101 操作与维护手册 v3.2》5.2 条款')
  await typeText(page.getByPlaceholder(/例如：M-101 振动 7.1 报警阈值/), 'M-101 振动 7.1 报警阈值', { delay: 24 })
  await moveClick(page.getByRole('button', { name: /检索$/ }), { pauseAfter: 350 })
  await waitText('振动监测与报警阈值', 15000)
  await pause(1400)
  await scrollWindowTo(460, 700)
  await pause(1400)
  await resetScroll()
  await pause(300)
  await setCaption(chapterLabel, '语义模型与指标字典：设备 / 测点 / 位号对象模型，OEE 等 ISO 22400 指标口径')
  await moveClick(page.getByRole('tab', { name: '语义模型与指标字典' }), { pauseAfter: 700 })
  await waitText('设备对象模型', 15000)
  await pause(1400)
  await scrollWindowTo(440, 700)
  await pause(1400)
  await setCaption(chapterLabel, '数据质量：92.2 分——语义模型覆盖、知识时效（过期自动降级）、连接器可用率、审计链完整性')
  await resetScroll()
  await moveClick(page.getByRole('tab', { name: '数据质量' }), { pauseAfter: 700 })
  await waitText('数据质量评分', 15000)
  await pause(1300)
  await scrollWindowTo(400, 700)
  await pause(1400)

  await setCaption(chapterLabel, '技能中心：技能包 = 契约 + 验收 + 回滚 + Owner + 生命周期 + SKILL.md')
  await goMenu('技能中心')
  await waitText('技能包', 15000)
  await resetScroll()
  await pause(1400)
  await moveClick(page.locator('div.wb-card.wb-hover-card', { hasText: '设备点检与检修' }).first(), { pauseAfter: 800 })
  await waitText('适用条件', 15000)
  await pause(1500)
  await scrollElement('.ant-drawer-body', 420, 600)
  await pause(1300)
  await setCaption(chapterLabel, '运行评测：查看评测结果与 SKILL.md 技能包定义，可复用为场景包资产')
  await moveClick(page.locator('button', { hasText: '运行评测' }), { pauseAfter: 1300 })
  await pause(700)
  await scrollElement('.ant-drawer-body', 500, 600)
  await pause(1100)
  await page.keyboard.press('Escape')
  await pause(550)

  await setCaption(chapterLabel, '智能体中心：L1 辅助 / L2 分析 / L3 闭环（受控），红线与授权边界清晰')
  await goMenu('智能体')
  await waitText('工单回写代理（受控）', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(440, 700)
  await pause(1300)
})

chapterLabel = '06 · 连接与模型 · 交付中心'
await runChapter('连接与模型、交付中心', async () => {
  await chapterCard(6, '连接与模型 · 交付中心', '模型可替换、数据不出厂、交付可追溯')
  await setCaption(chapterLabel, '连接与模型中心：11 个连接器（只读 / 受控写）、健康检查、数据契约与样例')
  await goMenu('连接与模型')
  await waitText('MES 制造执行系统', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(400, 700)
  await pause(1300)
  await resetScroll()
  await setCaption(chapterLabel, '健康检查：连通性、鉴权与权限边界、数据样例、延迟检查')
  await moveClick(page.locator('button', { hasText: '健康检查' }).first(), { pauseAfter: 350 })
  await waitText(/健康检查 · MES 制造执行系统/, 12000)
  await pause(1800)
  await moveClick(page.locator('.ant-modal-close'), { pauseAfter: 500 })
  await setCaption(chapterLabel, '模型网关：按数据敏感度 / 任务 / 时延 / 成本路由，配额与用量可视')
  await moveClick(page.getByRole('tab', { name: /模型网关/ }), { pauseAfter: 700 })
  await waitText('路由预览', 12000)
  await pause(800)
  await moveClick(page.locator('button', { hasText: '路由预览' }).first(), { pauseAfter: 400 })
  await waitText('选中模型', 12000)
  await pause(1500)
  await scrollWindowTo(420, 700)
  await pause(1400)
  await scrollWindowTo(920, 700)
  await pause(1200)

  await setCaption(chapterLabel, '交付中心：报告 / 操作卡 / 工单 / 记录统一预览、签署、归档与下载')
  await goMenu('交付中心')
  await waitText('B20261218 烧结裂纹 8D 报告（草案）', 15000)
  await resetScroll()
  await pause(1400)
  await setCaption(chapterLabel, '交付物预览：8D 报告 D1–D8、参数偏差、证据链与结构化 JSON')
  const row8d = page.locator('tr', { hasText: 'B20261218 烧结裂纹 8D 报告（草案）' }).first()
  await moveClick(row8d.getByRole('button', { name: '预览' }), { pauseAfter: 700 })
  await waitText(/交付物预览 · ART-/, 12000)
  await pause(1800)
  await scrollElement('.ant-modal-body', 320, 600)
  await pause(1300)
  await moveClick(page.locator('.ant-modal-close'), { pauseAfter: 450 })
})

chapterLabel = '07 · 运营看板 · 治理与审计'
await runChapter('运营看板与治理审计', async () => {
  await chapterCard(7, '运营看板 · 治理与审计', '价值可核算 · 过程可审计 · 风险可拦截')
  await setCaption(chapterLabel, '运营看板：北极星指标（形成回执的闭环任务数）、闭环率、采纳率与模型成本')
  await goMenu('运营看板')
  await waitText('北极星指标', 15000)
  await resetScroll()
  await pause(1600)
  await scrollWindowTo(440, 700)
  await pause(1400)
  await scrollWindowTo(920, 700)
  await pause(1400)
  await setCaption(chapterLabel, '治理与审计：哈希链审计日志一键校验；权限矩阵、配额与成本、数据分类分级')
  await goMenu('治理与审计')
  await waitText('哈希链审计（不可篡改）', 15000)
  await resetScroll()
  await pause(1300)
  await moveClick(page.locator('button', { hasText: '校验审计链' }), { pauseAfter: 500 })
  await waitText(/链有效 · 共 \d+ 条/, 12000)
  await pause(1900)
  await scrollWindowTo(440, 700)
  await pause(1300)
  await setCaption(chapterLabel, '权限矩阵与动作分级：最小权限、职责分离，明确高风险写操作禁止')
  await resetScroll()
  await moveClick(page.getByRole('tab', { name: '权限矩阵' }), { pauseAfter: 700 })
  await waitText('动作分级与审批角色', 12000)
  await pause(1400)
  await scrollWindowTo(380, 650)
  await pause(1100)
  await moveClick(page.getByRole('tab', { name: /配额与成本/ }), { pauseAfter: 700 })
  await waitText('模型用量明细', 12000)
  await resetScroll()
  await pause(1400)
  await moveClick(page.getByRole('tab', { name: '数据分类分级' }), { pauseAfter: 700 })
  await waitText('数据分级与处理边界', 12000)
  await pause(1400)
})

chapterLabel = '08 · 场景工厂 · 设置'
await runChapter('场景工厂与设置', async () => {
  await chapterCard(8, '场景工厂 · 设置', '四维筛选与阶段门；从单点验证到规模化复制')
  await setCaption(chapterLabel, '场景工厂：四维评分（价值/可行性/可复制/战略）、编号气泡矩阵与场景清单映射')
  await goMenu('场景工厂')
  await waitText('场景优先级矩阵', 15000)
  await resetScroll()
  await pause(2000)
  await scrollWindowTo(320, 700)
  await pause(1100)
  await setCaption(chapterLabel, '点击场景卡切换详情：任务链、基线目标、输出护栏、场景包与阶段门检查清单')
  await moveClick(page.locator('.wb-hover-card.wb-clickable', { hasText: '质量分析与 8D' }).first(), { pauseAfter: 800 })
  await pause(1300)
  await scrollWindowTo(640, 700)
  await pause(1400)
  await scrollWindowTo(1150, 800)
  await pause(1500)
  await resetScroll()
  await setCaption(chapterLabel, '设置：租户与混合/边缘部署、工厂与产线、七类用户与角色、平台参数与模型接入')
  await goMenu('设置')
  await waitText('租户与部署', 15000)
  await resetScroll()
  await pause(1500)
  await scrollWindowTo(420, 700)
  await pause(1400)

  await page.evaluate(showCardFn, {
    kicker: '工业 AI 工作台 · V1.0',
    title: '全功能演示结束',
    subtitle: '任务单驱动 · 1 个统一入口 · 1 套可信底座 · 5 类能力中心 · 8 个场景应用',
    items: ['后端单测 18/18', '全量端到端 29/29', '对话与场景矩阵 10/10', '一键启动器'],
    footer: './launcher/workbench-launcher.sh start · http://127.0.0.1:8787/'
  })
  await pause(5200)
  await hideCard()
  await pause(600)
})

let videoFile = null
if (!DRY) {
  const video = page.video()
  if (video) videoFile = await video.path()
}
await context.close()
await browser.close()

const summary = {
  time: new Date().toISOString(),
  dry: DRY,
  base: BASE,
  chapters,
  warnings,
  consoleErrors
}
console.log('\n录制结束：章节耗时')
chapters.forEach((c) => console.log(`  ${c.name} — ${c.seconds}s`))
if (warnings.length) {
  console.log(`\n脚本告警（${warnings.length}）：`)
  warnings.forEach((w) => console.log(`  - [${w.chapter}] ${w.error}`))
}
if (consoleErrors.length) {
  console.log(`\n浏览器 Console 报错（${consoleErrors.length}）：`)
  consoleErrors.slice(0, 5).forEach((e) => console.log('  -', e.slice(0, 200)))
}
if (DRY) {
  process.exit(warnings.length ? 1 : 0)
}

if (!videoFile || !fs.existsSync(videoFile)) {
  console.error('未生成录制文件')
  process.exit(1)
}
fs.copyFileSync(videoFile, path.join(RAW_DIR, 'raw.webm'))
const rawStat = fs.statSync(videoFile)
console.log(`\n原始录制：${videoFile}（${(rawStat.size / 1048576).toFixed(1)} MB）`)

const mp4Path = path.join(OUT_DIR, `${VIDEO_BASENAME}.mp4`)
console.log('正在转码 H.264 MP4（1080p）…')
const ff = spawnSync(
  'ffmpeg',
  [
    '-y',
    '-i',
    videoFile,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '25',
    '-movflags',
    '+faststart',
    '-an',
    '-metadata',
    'title=工业 AI 工作台 V1.0 功能演示',
    mp4Path
  ],
  { encoding: 'utf8', maxBuffer: 1024 * 1024 * 32 }
)
if (ff.status !== 0) {
  console.error('ffmpeg 转码失败：', (ff.stderr || '').slice(-1200))
  process.exit(1)
}
const probe = spawnSync(
  'ffprobe',
  ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,codec_name,r_frame_rate,duration', '-show_entries', 'format=duration,size', '-of', 'json', mp4Path],
  { encoding: 'utf8' }
)
let mediaInfo = null
try {
  mediaInfo = JSON.parse(probe.stdout || '{}')
} catch {
  mediaInfo = null
}
const mp4Size = fs.statSync(mp4Path).size
summary.output = {
  mp4Path,
  mp4SizeMB: Number((mp4Size / 1024 / 1024).toFixed(2)),
  rawPath: videoFile,
  rawSizeMB: Number((rawStat.size / 1024 / 1024).toFixed(2)),
  mediaInfo,
  ffmpegExit: ff.status
}
fs.writeFileSync(path.join(__dirname, 'demo-video-report.json'), JSON.stringify(summary, null, 2))
console.log(`\n✔ 已输出：${mp4Path}（${summary.output.mp4SizeMB} MB）`)
if (mediaInfo?.streams?.[0]) {
  const s = mediaInfo.streams[0]
  console.log(`  规格：${s.codec_name} ${s.width}x${s.height} @ ${s.r_frame_rate}，时长 ${Number(mediaInfo.format?.duration || s.duration || 0).toFixed(1)}s`)
}
process.exit(0)
