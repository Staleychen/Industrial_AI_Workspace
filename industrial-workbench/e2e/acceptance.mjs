// 工业 AI 工作台 · 端到端验收脚本（Playwright Core + 本机 Chromium）
// 运行前需先启动后端（8787）与前端（5173）。脚本会调用 POST /api/dev/reset 重置演示数据。
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:5173'
const API = process.env.E2E_API || 'http://127.0.0.1:8787'
const CHROME =
  process.env.CHROME_PATH || '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'
const SHOTS_DIR = path.join(__dirname, 'screenshots')
if (fs.existsSync(SHOTS_DIR)) fs.rmSync(SHOTS_DIR, { recursive: true, force: true })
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
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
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
      // ignore screenshot failure
    }
  }
}

async function waitText(re, timeout = 15000) {
  await page.getByText(re).filter({ visible: true }).first().waitFor({ state: 'visible', timeout })
}

async function waitUrl(re, timeout = 15000) {
  await page.waitForURL(re, { timeout })
}

async function openAs(userId, hash) {
  await page.goto(`${BASE}/?user=${userId}#${hash}`, { waitUntil: 'domcontentloaded' })
  await page.evaluate((uid) => localStorage.setItem('wb_user_id', uid), userId)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('header.wb-topbar', { timeout: 15000 })
  await page.waitForTimeout(350)
}

async function apiFetch(pathname, { method = 'GET', userId = 'u_itot', body } = {}) {
  const res = await fetch(`${API}/api${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(userId ? { 'X-User-Id': userId } : {}) },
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

console.log('0) 重置演示数据')
const reset = await apiFetch('/dev/reset', { method: 'POST', userId: 'u_itot' })
assert(reset.status === 200 && reset.data?.ok, '演示数据重置失败')

// ============ 1. 登录与工作台 ============
await step('登录页：七类核心用户可选身份进入', async () => {
  await context.clearCookies()
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitText('选择岗位身份进入工作台')
  for (const n of ['王建国', '李文博', '张明远', '陈思雨', '刘志强', '赵国栋', '周启航']) {
    assert((await page.getByText(n, { exact: false }).count()) > 0, `缺少用户：${n}`)
  }
  await waitText('三条红线')
  await waitText('任务单为核心对象')
  await shot('01-login')
})

await step('登录并进入角色工作台（设备工程师 张明远）', async () => {
  await page.getByText('张明远', { exact: false }).first().click()
  await waitText(/你好，张明远/)
  assert(await page.getByText('北极星指标').count(), '缺少北极星指标卡')
  assert(await page.getByText('待办审批').count(), '缺少待办审批')
  assert(await page.getByText('未关闭报警').count(), '缺少未关闭报警')
  assert(await page.getByText('最新经营指标').count(), '缺少最新经营指标')
  await shot('02-workbench')
})

// ============ 2. 任务与对话中心 ============
await step('任务列表：展示任务单状态机与种子任务', async () => {
  await page.locator('.ant-menu-item', { hasText: '任务与对话' }).click()
  await waitText('M-101 磨机振动升高诊断与检修方案')
  await waitText('B20261218 烧结裂纹质量分析与 8D')
  assert((await page.locator('.wb-card.wb-hover-card').count()) >= 5, '任务卡片数量不足')
  await shot('03-tasks')
})

await step('任务执行闭环：执行任务 → 生成诊断报告/工单草案 → 进入审批', async () => {
  await page.getByText('M-101 磨机振动升高诊断与检修方案', { exact: true }).first().click()
  await waitUrl(/\/tasks\/task-1/)
  await waitText('任务单（五字段组）')
  await page.getByRole('button', { name: /执行任务/ }).first().click()
  await waitText(/已生成工单草案并提交审批（AP-/, 20000)
  await waitText('执行步骤（6）')
  await waitText(/参考来源（4 条/)
  await waitText('根因假设')
  await waitText(/轴承磨损 \/ 润滑不良/)
  await waitText('人工复核点')
  assert(await page.getByRole('button', { name: /核对并执行/ }).count(), '缺少审批卡“核对并执行”')
  assert(await page.getByText('待审批').count(), '任务应进入待审批状态')
  await shot('04-task-executed')
})

await step('审批受控执行：二次确认 → 写入 CMMS 并返回回执 → 任务闭环', async () => {
  await page.getByRole('button', { name: /核对并执行/ }).first().click()
  await waitText('核对并执行：二次确认')
  await page.getByRole('button', { name: '确认执行并取回执' }).click()
  await waitText(/CMMS-ACK-/, 20000)
  await waitText('已完成')
  await waitText('已下发')
  const content = await page.locator('.wb-main').innerText()
  assert(content.includes('审批 AP-') && content.includes('已通过'), '未显示审批通过结果')
  await shot('05-task-approved')
})

await step('新建任务单：五字段组 → 保存并立即执行（质量 8D）', async () => {
  await openAs('u_quality', '/tasks/new?scenario=quality')
  await waitText('新建任务单')
  await waitText('对象：工厂 / 产线 / 设备或批次 / 时间窗')
  await waitText('五、责任与验收')
  await page.getByRole('button', { name: /保存并立即执行/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/完成 8D 草案/, 20000)
  await shot('06-task-created-quality')
})

// ============ 3. 应用中心与 P0/P1 场景应用 ============
await step('应用中心：8 个场景应用按 P0/P1/P2 分级展示', async () => {
  await openAs('u_equip', '/apps')
  await waitText('应用中心')
  for (const n of ['设备点检与检修', '质量分析与 8D', '工艺 SOP 助手', '生产报表与班前会', '安全培训与合规', '能耗优化', '供应链齐套跟单', '研发设计辅助']) {
    assert((await page.getByText(n, { exact: false }).count()) > 0, `缺少应用：${n}`)
  }
  await waitText('P0（5）')
  await shot('07-apps')
})

await step('设备点检与检修应用：设备档案 / 时序 / 报警 / 工单 / AI 诊断', async () => {
  await openAs('u_equip', '/apps/equipment')
  await waitText('测点时序（近 24 小时')
  await waitText('报警记录')
  await waitText('工单记录（CMMS）')
  await waitText('护栏与红线')
  await waitText('最近诊断交付物')
  assert((await page.locator('canvas').count()) > 0, 'ECharts 图表未渲染')
  await shot('08-app-equipment')
  await page.getByRole('button', { name: /AI 诊断并生成工单草案/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/已生成工单草案并提交审批/, 20000)
  await waitText('待审批')
  await shot('09-app-equipment-result')
})

await step('质量分析与 8D 应用：缺陷 / 偏差计算 / 8D 交付物 / AI 分析', async () => {
  await openAs('u_quality', '/apps/quality')
  await waitText('过程参数偏差（确定性程序计算）')
  await waitText('超出标准范围')
  await waitText('冷却速率')
  await waitText(/烧结温度（偏差 3%）/)
  await waitText('8D 交付物')
  await shot('10-app-quality')
  await page.getByRole('button', { name: /AI 分析并生成 8D 草案/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/完成 8D 草案/, 20000)
  await waitText('8D 报告（草案）')
  await waitText('待签署')
  await shot('11-app-quality-result')
})

await step('工艺 SOP 助手应用：现行工步 + 参数比对 + 引用条款', async () => {
  await openAs('u_process', '/apps/sop')
  await waitText('工艺知识检索与参数核对')
  await waitText('现行 SOP 工步')
  await waitText('烧结温度控制窗口')
  await page.getByRole('button', { name: /检索并核对/ }).first().click()
  await waitText('检索结果', 20000)
  await waitText('变更评估草稿', 20000)
  await waitText('引用来源（现行版本）')
  await waitText('4.3')
  await shot('12-app-sop')
})

await step('生产报表与班前会应用：KPI 趋势 + 班前会/交接班生成', async () => {
  await openAs('u_op', '/apps/shift')
  await waitText('近 14 天 KPI 趋势')
  await waitText('交接班重点')
  await waitText('班次记录（2026-12-28）')
  await shot('13-app-shift')
  await page.getByRole('button', { name: /生成班前会摘要与交接班记录/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/班前会摘要/, 20000)
  await waitText('异常清单', 20000)
  await shot('14-app-shift-result')
})

await step('安全培训与合规应用：规程问答（带引用）', async () => {
  await openAs('u_op', '/apps/safety')
  await waitText('规程问答')
  await waitText('未关闭隐患')
  await page.getByRole('button', { name: '进入高炉煤气区域作业有什么要求？' }).click()
  await waitText('回答（附现行规程条款引用）', 20000)
  await waitText('两人以上同行')
  await waitText('5.3')
  await shot('15-app-safety-qa')
})

await step('安全培训与合规应用：组卷 → 作答 → 后端评分（80 分及格）', async () => {
  await page.getByRole('tab', { name: '安全考核' }).click()
  await page.getByRole('button', { name: /生成安全考核试卷/ }).click()
  await waitText('安全考核试卷（5 题）', 20000)
  await page.waitForTimeout(400)
  const groups = page.locator('.ant-radio-group')
  const count = await groups.count()
  assert(count >= 5, `题目渲染数量不足：${count}`)
  for (let i = 0; i < count; i++) {
    await groups.nth(i).locator('label').first().click()
  }
  await page.getByRole('button', { name: /提交答卷并评分/ }).click()
  await waitText('考核结果', 20000)
  await waitText('分')
  await waitText(/答对 \d \/ 5/)
  await shot('16-app-safety-quiz')
})

await step('安全培训与合规应用：隐患分级与整改建议', async () => {
  await page.getByRole('tab', { name: '隐患与整改' }).click()
  await waitText('隐患分级与整改建议')
  await waitText('优先整改动作')
  await waitText('皮带机尾轮防护罩缺失')
  await waitText('未关闭隐患')
  await shot('17-app-safety-hazards')
})

await step('能耗优化应用（P1）：基线对比 / 异常解释 / 节能建议 / 生成报告', async () => {
  await openAs('u_process', '/apps/energy')
  await waitText('日用电 vs 基线')
  await waitText('异常用电记录与解释')
  await waitText('空压站')
  await waitText('节能措施建议')
  await shot('18-app-energy')
  await page.getByRole('button', { name: /AI 生成能耗分析报告/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/统计周期内总用电/, 20000)
  await shot('19-app-energy-result')
})

await step('供应链齐套跟单应用（P1）：缺口 / 风险 / 跟单 / 生成报告', async () => {
  await openAs('u_plan', '/apps/kitting')
  await waitText('订单齐套明细')
  await waitText('跟单动作建议')
  await waitText(/缺料/)
  await shot('20-app-kitting')
  await page.getByRole('button', { name: /AI 生成齐套跟单报告/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/共跟踪 5 个订单/, 20000)
  await shot('21-app-kitting-result')
})

await step('研发设计辅助应用（P2）：图纸/标准检索与影响分析草稿', async () => {
  await openAs('u_equip', '/apps/design')
  await waitText('研发设计辅助为 P2 观察储备场景')
  await waitText('图纸与工艺文件（PLM 只读）')
  await page.getByRole('button', { name: /检索并生成影响分析草稿/ }).click()
  await waitUrl(/\/tasks\/task_/, 20000)
  await waitText(/P2 观察储备/, 20000)
  await shot('22-app-design-result')
})

// ============ 4. 知识与数据 / 技能 / 智能体 / 连接与模型 ============
await step('知识与数据中心：条款检索 / 语义模型 / 指标字典 / 数据质量', async () => {
  await openAs('u_equip', '/knowledge')
  await waitText('知识资产清单')
  await waitText('条款级检索测试')
  const searchInput = page.getByPlaceholder(/例如：M-101 振动 7.1 报警阈值/)
  await searchInput.fill('M-101 振动 7.1 报警阈值')
  await page.getByRole('button', { name: /检索$/ }).click()
  await waitText('振动监测与报警阈值', 10000)
  await waitText('5.2')
  await shot('23-knowledge')
  await page.getByRole('tab', { name: '语义模型与指标字典' }).click()
  await waitText('设备对象模型（设备 / 测点 / 位号）', 10000)
  await waitText('指标字典（ISO 22400 / 企业口径）', 10000)
  await waitText('M-101', 10000)
  await page.getByRole('tab', { name: '数据质量' }).click()
  await waitText('数据质量评分', 15000)
  await waitText('审计链完整性', 15000)
  await waitText('数据质量评分')
  await shot('24-knowledge-quality')
})

await step('技能中心：技能包详情 + SKILL.md + 运行评测', async () => {
  await openAs('u_itot', '/skills')
  await waitText('技能包')
  await page.locator('.wb-card', { hasText: '设备点检与检修' }).first().click()
  await waitText('适用条件', 10000)
  await waitText('验收规则（可执行断言）')
  await waitText('SKILL.md（技能包定义）')
  await waitText('设备点检与检修')
  await page.getByRole('button', { name: /运行评测/ }).click()
  await waitText('通过', 10000)
  await shot('25-skills')
  await page.keyboard.press('Escape')
})

await step('智能体中心：L1/L2/L3 注册与授权边界', async () => {
  await openAs('u_itot', '/agents')
  await waitText('工单回写代理（受控）')
  await waitText('设备诊断智能体')
  await waitText('L1 辅助')
  await waitText('L3 闭环（受控）')
  await shot('26-agents')
})

await step('连接与模型中心：连接器健康检查 + 模型路由预览', async () => {
  await openAs('u_itot', '/connections')
  await waitText('MES 制造执行系统')
  await waitText('OPC UA 网关（边缘）')
  await page.getByRole('button', { name: '健康检查' }).first().click()
  await waitText(/健康检查 · MES 制造执行系统/, 10000)
  await waitText('只读凭证有效')
  await waitText('数据样例读取')
  await shot('27-connections-health')
  await page.locator('.ant-modal-close').click()
  await page.waitForTimeout(400)
  await page.getByRole('tab', { name: /模型网关/ }).click()
  await waitText('路由预览')
  await page.getByRole('button', { name: '路由预览' }).click()
  await waitText('选中模型', 10000)
  await waitText('数据不出厂')
  await shot('28-models-route')
})

// ============ 5. 交付 / 审批 / 运营 / 治理 / 场景工厂 / 设置 ============
await step('交付中心：交付物列表与结构化预览', async () => {
  await openAs('u_equip', '/artifacts')
  await waitText('交付物')
  await waitText('B20261218 烧结裂纹 8D 报告（草案）')
  const row = page.locator('tr', { hasText: 'B20261218 烧结裂纹 8D 报告（草案）' }).first()
  await row.getByRole('button', { name: '预览' }).click()
  await waitText(/交付物预览 · ART-/, 10000)
  await waitText('8D 报告（D1–D8）')
  await waitText('结构化数据（JSON）')
  await shot('29-artifact-preview')
  await page.keyboard.press('Escape')
})

await step('权限校验（API）：质量工程师无权审批设备工单（403）；厂长可驳回', async () => {
  const pending = await apiFetch('/approvals?status=pending', { userId: 'u_equip' })
  assert(pending.status === 200 && pending.data.approvals.length > 0, '应存在待审批工单')
  const ap = pending.data.approvals[0]
  const deny = await apiFetch(`/approvals/${ap.id}/decide`, { method: 'POST', userId: 'u_quality', body: { decision: 'approve', note: '越权尝试' } })
  assert(deny.status === 403, `越权审批应返回 403，实际 ${deny.status}`)
  const reject = await apiFetch(`/approvals/${ap.id}/decide`, { method: 'POST', userId: 'u_manager', body: { decision: 'reject', note: '验收测试：驳回' } })
  assert(reject.status === 200 && reject.data.approval.status === 'rejected', '厂长驳回失败')
  await openAs('u_manager', '/approvals')
  await waitText('审批中心')
  await waitText('建议—仿真—审批—执行—回执')
  await page.locator('.ant-segmented-item', { hasText: '已驳回' }).click()
  await page.waitForTimeout(800)
  await waitText('验收测试：驳回')
  await shot('30-approvals-rejected')
})

await step('运营看板：北极星指标、闭环率/采纳率、价值核算与模型成本', async () => {
  await openAs('u_manager', '/operations')
  await waitText('北极星指标')
  await waitText('交付物采纳率')
  await waitText('任务闭环率')
  await waitText('价值核算（试点口径）')
  await waitText('模型用量与成本归集')
  await waitText('场景包与阶段门')
  assert((await page.locator('canvas').count()) > 0, '运营看板图表未渲染')
  await shot('31-operations')
})

await step('治理与审计：审计链校验 / 权限矩阵 / 配额 / 数据分级', async () => {
  await openAs('u_itot', '/governance')
  await waitText('哈希链审计（不可篡改）')
  await page.getByRole('button', { name: /校验审计链/ }).click()
  await waitText(/链有效 · 共 \d+ 条/, 10000)
  await waitText('approval.reject')
  await shot('32-governance-audit')
  await page.getByRole('tab', { name: '权限矩阵' }).click()
  await waitText('动作分级与审批角色')
  await waitText('红线')
  await page.getByRole('tab', { name: /配额与成本/ }).click()
  await waitText('模型用量明细')
  await page.getByRole('tab', { name: '数据分类分级' }).click()
  await waitText('数据分级与处理边界')
  await waitText('IEC 62443')
})

await step('场景工厂：优先级矩阵 / 场景卡 / 场景包 / 阶段门检查表', async () => {
  await openAs('u_manager', '/scenarios')
  await waitText('场景优先级矩阵')
  await waitText('场景清单')
  await waitText('场景包（可复制资产）')
  await waitText('阶段门检查清单')
  await page.locator('.wb-hover-card', { hasText: '质量分析与 8D' }).first().click()
  await waitText('任务链（工作流）')
  await waitText('基线 / 目标 / 验收')
  const before = await page.locator('.ant-checkbox-checked').count()
  await page.locator('.ant-checkbox-input').first().click()
  await page.waitForTimeout(800)
  const after = await page.locator('.ant-checkbox-checked').count()
  assert(before !== after, '阶段门检查项切换后状态未变化')
  await shot('33-scenarios')
})

await step('设置：租户/部署模式/平台参数/用户与角色', async () => {
  await openAs('u_itot', '/settings')
  await waitText('租户与部署')
  await waitText('混合 / 边缘')
  await waitText('平台参数（IT/OT 与数据团队、超级管理员可修改）')
  await waitText('用户与角色（七类核心用户 + 超级管理员）')
  const val = await page.locator('input').filter({ hasText: '' }).evaluateAll((els) => els.map((e) => e.value))
  assert(val.includes('hybrid'), '未显示 deploy_mode=hybrid')
  assert(val.includes('180'), '未显示 audit_retention_days=180')
  await shot('34-settings')
})

await step('顶部切换身份：张明远 → 陈思雨（质量工程师），角色化入口随之变化', async () => {
  await openAs('u_equip', '/')
  await waitText(/你好，张明远/)
  await page.locator('header.wb-topbar').getByText('张明远', { exact: true }).click()
  await page.getByText(/切换为 陈思雨（质量工程师）/).click()
  await waitText(/你好，陈思雨/, 10000)
  await waitText(/质量工程师/)
  await shot('35-switch-user')
})

await step('API 回归：审计链有效、运营接口与数据质量接口可用', async () => {
  const verify = await apiFetch('/audit/verify', { userId: 'u_itot' })
  assert(verify.status === 200 && verify.data.valid === true, '审计链校验失败')
  const ops = await apiFetch('/operations/overview', { userId: 'u_manager' })
  assert(ops.status === 200 && ops.data.northStar, '运营接口异常')
  const dq = await apiFetch('/data-quality', { userId: 'u_itot' })
  assert(dq.status === 200 && dq.data.score > 0, '数据质量接口异常')
  const health = await fetch(`${API}/api/health`)
  assert(health.ok, '健康检查失败')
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
  screenshots: fs.readdirSync(SHOTS_DIR).filter((f) => f.endsWith('.png')).length
}
fs.writeFileSync(path.join(__dirname, 'acceptance-report.json'), JSON.stringify(summary, null, 2))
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
