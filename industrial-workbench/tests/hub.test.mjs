import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import {
  listPluginCatalog, generateAppDraft, createCustomApp, getCustomAppWorkspace, setCustomAppMounted,
  deleteCustomApp, getCustomAppByKey, customAppCard, routeHubIntent, confirmHubDraft, discardHubDraft
} from '../server/src/services/pluginHubService.js'
import { createChatSession, handleChatMessage } from '../server/src/services/chatService.js'

process.env.INITIAL_PASSWORD = 'Workbench@2026!'
process.env.LLM_BASE_URL = ''
process.env.LLM_API_KEY = ''
process.env.LLM_MODEL = ''

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}
const user = (db, id) => one(db, 'SELECT * FROM users WHERE id = ?', id)
const rejects = (fn, status) => assert.rejects(async () => { await fn() }, (e) => e && e.status === status)

test('插件目录：11 套系统 + 12 个工具 + 技能/智能体/应用/知识/模型统一为可挂载插件', () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const cat = listPluginCatalog(db, admin)
  assert.equal(cat.counts.systems, 11)
  assert.equal(cat.counts.tools, 12)
  assert.equal(cat.counts.builtinApps, 8)
  assert.equal(cat.counts.customApps, 0)
  assert.equal(cat.counts.apps, 8)
  assert.ok(cat.counts.skills >= 8 && cat.counts.agents >= 8 && cat.counts.knowledge >= 10 && cat.counts.models >= 6)
  assert.equal(cat.plugins.filter((p) => p.type === 'system').length, 11)
  assert.ok(cat.byType.tool.some((t) => t.key === 'generate_app' && t.safety === '配置变更'))
  assert.ok(cat.byType.tool.some((t) => t.key === 'create_skill') && cat.byType.tool.some((t) => t.key === 'mount_app'))
  assert.equal(cat.byType.system.find((s) => s.key === 'conn_cmms').capabilities.businessWorkbench, true)
  assert.equal(cat.byType.system.find((s) => s.key === 'conn_tsdb').capabilities.readonly, true)
  assert.ok(cat.mountPoints.some((m) => m.key === 'workbench') && cat.mountPoints.some((m) => m.key === 'apps'))
  // 搜索与类型过滤
  const onlyTools = listPluginCatalog(db, admin, { type: 'tool' })
  assert.equal(onlyTools.plugins.length, 12)
  const q = listPluginCatalog(db, admin, { q: 'CMMS' })
  assert.ok(q.plugins.some((p) => p.key === 'conn_cmms'))
})

test('自然语言生成应用：根据业务描述识别系统/资源/指标/图表并生成白名单 manifest', () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const a = generateAppDraft(db, { prompt: '帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台', actor: admin })
  assert.equal(a.draft.name, '设备点检应用')
  assert.equal(a.draft.icon, 'equipment')
  assert.deepEqual([...new Set(a.draft.dataSources.map((d) => d.systemId))], ['conn_cmms'])
  assert.deepEqual(a.draft.dataSources.map((d) => d.resource), ['work_orders', 'equipment', 'inspections', 'spare_parts'])
  assert.ok(a.draft.metrics.some((m) => m.type === 'count') && a.draft.metrics.some((m) => m.type === 'attention'))
  assert.equal(a.draft.chart.enabled, false)
  assert.ok(a.draft.guardrails.length >= 2)
  assert.ok(a.reply.includes('已生成应用草稿') && a.reply.includes('确认挂载'))

  const b = generateAppDraft(db, { prompt: '帮我做一个生产与库存看板，查 MES 生产工单、批次和 WMS 库存、入库单', actor: admin })
  assert.equal(b.draft.name, '生产与库存看板')
  const sys = b.draft.dataSources.map((d) => d.systemId)
  assert.ok(sys.includes('conn_mes') && sys.includes('conn_wms') && !sys.includes('conn_erp'))
  assert.ok(b.draft.dataSources.some((d) => d.systemId === 'conn_mes' && d.resource === 'production_orders'))
  assert.ok(b.draft.dataSources.some((d) => d.systemId === 'conn_mes' && d.resource === 'batches'))
  assert.ok(b.draft.dataSources.some((d) => d.systemId === 'conn_wms' && d.resource === 'stock'))
  assert.ok(b.draft.dataSources.some((d) => d.systemId === 'conn_wms' && d.resource === 'inbound_orders'))

  const c = generateAppDraft(db, { prompt: '帮我做一个能耗分析看板，查看近10天能耗趋势', actor: admin })
  assert.equal(c.draft.name, '能耗分析看板')
  assert.equal(c.draft.chart.enabled, true)
  assert.equal(c.draft.chart.mode, 'energy')
  assert.ok(c.draft.dataSources.some((d) => d.systemId === 'conn_tsdb'))

  const d = generateAppDraft(db, { prompt: '做一个全厂运营驾驶舱，查看生产、质量、设备和销售订单', actor: admin })
  assert.equal(d.draft.name, '全厂运营驾驶舱')
  assert.ok(new Set(d.draft.dataSources.map((x) => x.systemId)).size >= 4)

  const e = generateAppDraft(db, { prompt: '查看 M-101 的工单和点检记录，做一个设备应用', actor: admin })
  assert.equal(e.draft.dataSources[0].filter, 'M-101')
  assert.throws(() => generateAppDraft(db, { prompt: '', actor: admin }), (err) => err.status === 400)
})

test('自定义应用：创建/挂载/工作区聚合/下线/删除与权限、可见性、审计', async () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const equip = user(db, 'u_equip')
  const draft = generateAppDraft(db, { prompt: '帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台', actor: admin }).draft
  const app = createCustomApp(db, { input: draft, actor: admin, status: '已挂载', sourcePrompt: draft.prompt })
  assert.equal(app.key, 'custom-cmms-01')
  assert.equal(app.mounted, true)
  assert.equal(app.status, '已挂载')
  const card = customAppCard(app)
  assert.equal(card.custom, true)
  assert.equal(card.mounted, true)
  assert.ok(card.outputs.includes('维修工单') && card.systemCount === 1 && card.dataSourceCount === 4)
  // 工作区真实聚合数据 + KPI + 视图
  const ws = getCustomAppWorkspace(db, { key: app.key, actor: equip })
  assert.equal(ws.custom, true)
  assert.equal(ws.app.key, app.key)
  assert.equal(ws.scenario.key, app.key)
  assert.equal(ws.views.length, 4)
  assert.equal(ws.views.find((v) => v.resource === 'work_orders').label, '维修工单')
  assert.ok(ws.views.find((v) => v.resource === 'work_orders').total >= 3)
  assert.ok(ws.views.every((v) => v.fields.length >= 4 && Array.isArray(v.rows)))
  const totalMetric = ws.metrics.find((m) => m.type === 'count' || m.key === 'total')
  assert.ok(totalMetric && totalMetric.value >= 3)
  assert.ok(ws.metrics.find((m) => m.key === 'attention').value >= 1)
  // 可见性：草稿仅创建者/管理员可见
  const draftApp = createCustomApp(db, { input: { ...draft, key: '', name: '未挂载草稿应用' }, actor: admin, status: '草稿' })
  assert.equal(draftApp.mounted, false)
  assert.ok(listPluginCatalog(db, admin).byType.app.some((a) => a.key === app.key))
  assert.ok(listPluginCatalog(db, equip).byType.app.some((a) => a.key === app.key), '已挂载应用对普通岗位可见')
  assert.ok(!listPluginCatalog(db, equip).byType.app.some((a) => a.key === draftApp.key), '他人草稿应用不可见')
  await rejects(() => getCustomAppWorkspace(db, { key: draftApp.key, actor: equip }), 403)
  assert.ok(getCustomAppWorkspace(db, { key: draftApp.key, actor: admin }))
  // 权限：他人不可下线/删除，创建者或管理员可
  await rejects(() => setCustomAppMounted(db, app.key, equip, false), 403)
  await rejects(() => deleteCustomApp(db, app.key, equip), 403)
  const off = setCustomAppMounted(db, app.key, admin, false)
  assert.equal(off.mounted, false)
  assert.equal(off.status, '已下线')
  const on = setCustomAppMounted(db, app.key, admin, true)
  assert.equal(on.mounted, true)
  assert.ok(listPluginCatalog(db, equip).byType.app.some((a) => a.key === app.key))
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'app.mount'").length >= 2)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'app.unmount'").length >= 1)
  await rejects(() => createCustomApp(db, { input: draft, actor: admin }), 409)
  deleteCustomApp(db, app.key, admin)
  assert.equal(getCustomAppByKey(db, app.key), null)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'app.delete'").length === 1)
})

test('应用工作区能耗趋势：能耗模式从 TSDB energy_series 按日期聚合，不误用振动测点', () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const draft = generateAppDraft(db, { prompt: '帮我做一个能耗分析看板，查看近10天能耗趋势', actor: admin }).draft
  const app = createCustomApp(db, { input: draft, actor: admin, status: '已挂载' })
  const ws = getCustomAppWorkspace(db, { key: app.key, actor: admin })
  assert.ok(ws.chart)
  assert.equal(ws.chart.mode, 'energy')
  assert.equal(ws.chart.unit, 'kWh')
  assert.equal(ws.chart.points.length, 10)
  assert.ok(ws.chart.latest > 0)
  assert.ok(ws.views.some((v) => v.resource === 'energy_series' && v.total > 0))
})

test('中枢自然语言路由：应用草稿 → 对话确认挂载（自动模式，不调用 LLM）→ 应用/对话/审计落库', async () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const session = createChatSession(db, { userId: admin.id, title: '中枢测试', scenarioHint: 'hub' })
  const r1 = await handleChatMessage(db, { sessionId: session.id, userId: admin.id, content: '帮我做一个设备点检应用，能查 CMMS 工单和点检记录，并挂载到工作台', forcedScenario: 'hub' })
  const a1 = r1.messages[r1.messages.length - 1]
  assert.equal(a1.role, 'assistant')
  assert.equal(a1.meta.intentType, 'hub')
  assert.equal(a1.meta.hubAction, 'draft')
  assert.equal(a1.meta.drafts.length, 1)
  const draft = a1.meta.drafts[0]
  assert.equal(draft.kind, 'app')
  assert.equal(draft.title, '设备点检应用')
  assert.equal(draft.status, 'pending')
  assert.ok(draft.draft.dataSources.some((d) => d.systemId === 'conn_cmms' && d.resource === 'work_orders') && draft.draft.dataSources.some((d) => d.resource === 'inspections'))
  assert.equal(rows(db, 'SELECT * FROM custom_apps').length, 0, '草稿阶段不应直接挂载应用')
  // 自然语言确认挂载
  const r2 = await handleChatMessage(db, { sessionId: session.id, userId: admin.id, content: '确认挂载', forcedScenario: 'hub' })
  const a2 = r2.messages[r2.messages.length - 1]
  assert.equal(a2.meta.intentType, 'hub')
  assert.equal(a2.meta.hubAction, 'confirmed')
  assert.equal(a2.meta.result.kind, 'app')
  assert.equal(a2.meta.result.mounted, true)
  assert.equal(a2.meta.result.key, 'custom-cmms-01')
  const appRow = one(db, 'SELECT * FROM custom_apps WHERE key = ?', 'custom-cmms-01')
  assert.ok(appRow && appRow.mounted === 1 && appRow.source_prompt.includes('设备点检应用'))
  // 普通岗位可见已挂载应用，应用工作区可打开
  assert.ok(listPluginCatalog(db, user(db, 'u_equip')).byType.app.some((a) => a.key === 'custom-cmms-01'))
  const ws = getCustomAppWorkspace(db, { key: 'custom-cmms-01', actor: user(db, 'u_equip') })
  assert.equal(ws.custom, true)
  assert.ok(ws.views.find((v) => v.resource === 'work_orders').total >= 3)
  // 对话消息与审计落库
  assert.equal(rows(db, 'SELECT * FROM chat_messages WHERE session_id = ?', session.id).length, 4)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'hub.draft.confirm'").length >= 1)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'app.mount'").length >= 1)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'app.create'").length >= 1)
  // 幂等：重复点击确认不会重复创建
  const idem = confirmHubDraft(db, { draftId: draft.id, action: 'mount', actor: admin })
  assert.equal(idem.already, true)
  assert.equal(rows(db, 'SELECT * FROM custom_apps').length, 1)
})

test('中枢插件工厂：技能上架 → “用该技能生成智能体”自动绑定 → 上线 → 取消草稿', async () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const sres = await routeHubIntent(db, { text: '创建一个设备润滑管理技能并上架', userId: admin.id })
  assert.equal(sres.meta.hubAction, 'draft')
  assert.equal(sres.meta.drafts[0].kind, 'skill')
  assert.equal(sres.meta.drafts[0].title, '设备润滑管理技能')
  const skillId = sres.meta.drafts[0].id
  const sc = confirmHubDraft(db, { draftId: skillId, action: 'publish', actor: admin })
  assert.equal(sc.result.kind, 'skill')
  assert.equal(sc.result.status, '已上架')
  assert.equal(sc.result.pendingApproval, false)
  const skillRow = one(db, 'SELECT * FROM skills WHERE id = ?', sc.result.id)
  assert.equal(skillRow.status, '已上架')
  assert.equal(skillRow.source, '超级智能体中枢')
  assert.equal(skillRow.name, '设备润滑管理技能')
  // 用该技能创建智能体，自动绑定最近确认的技能
  const ares = await routeHubIntent(db, { text: '用该技能生成一个设备工程师智能体', userId: admin.id })
  assert.equal(ares.meta.hubAction, 'draft')
  const ag = ares.meta.drafts[0]
  assert.equal(ag.kind, 'agent')
  assert.equal(ag.title, '设备工程师智能体')
  assert.deepEqual(ag.draft.skills, [sc.result.id])
  const ac = confirmHubDraft(db, { draftId: ag.id, action: 'publish', actor: admin })
  assert.equal(ac.result.kind, 'agent')
  assert.equal(ac.result.status, '已上线')
  const agentRow = one(db, 'SELECT * FROM agents WHERE id = ?', ac.result.id)
  assert.equal(agentRow.status, '已上线')
  assert.equal(agentRow.source, '超级智能体中枢')
  assert.deepEqual(JSON.parse(agentRow.skills_json), [sc.result.id])
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'skill.create'").length >= 1)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'agent.create'").length >= 1)
  // 取消草稿
  const c1 = await routeHubIntent(db, { text: '做一个安全培训看板，查看安全培训记录', userId: admin.id })
  assert.equal(c1.meta.hubAction, 'draft')
  const id = c1.meta.drafts[0].id
  const d = await routeHubIntent(db, { text: '取消', userId: admin.id })
  assert.equal(d.meta.hubAction, 'discarded')
  assert.equal(one(db, 'SELECT status FROM hub_drafts WHERE id = ?', id).status, 'discarded')
  assert.equal(rows(db, "SELECT * FROM custom_apps").length, 0)
})

test('自然语言一次多意图：技能 + 智能体 + 应用生成草稿，“全部确认”全部沉淀并挂载', async () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const res = await routeHubIntent(db, { text: '创建一个设备点检技能并生成使用它的智能体，再做一个应用挂载到工作台', userId: admin.id })
  assert.equal(res.meta.hubAction, 'draft')
  assert.deepEqual(res.meta.drafts.map((d) => d.kind).sort(), ['agent', 'app', 'skill'])
  const all = await routeHubIntent(db, { text: '全部确认', userId: admin.id })
  assert.equal(all.meta.hubAction, 'confirmed')
  assert.equal(all.meta.results.length, 3)
  const kinds = all.meta.results.map((r) => r.kind).sort()
  assert.deepEqual(kinds, ['agent', 'app', 'skill'])
  const skill = all.meta.results.find((r) => r.kind === 'skill')
  const agent = all.meta.results.find((r) => r.kind === 'agent')
  const app = all.meta.results.find((r) => r.kind === 'app')
  assert.equal(skill.status, '已上架')
  assert.equal(agent.status, '已上线')
  assert.equal(app.mounted, true)
  assert.ok(one(db, 'SELECT * FROM custom_apps WHERE key = ?', app.key))
  assert.ok(listPluginCatalog(db, admin).byType.app.some((a) => a.key === app.key && a.custom && a.mounted))
  assert.equal(rows(db, "SELECT * FROM hub_drafts WHERE status = 'confirmed'").length, 3)
})

test('普通岗位治理：可通过对话创建并挂载应用；技能/智能体保存草稿，上架/上线待管理员；越权 403', async () => {
  const db = seededDb()
  const equip = user(db, 'u_equip')
  const admin = user(db, 'u_admin')
  // 普通岗位生成并挂载应用
  const appDraft = await routeHubIntent(db, { text: '帮我做一个设备故障分析应用，查看 CMMS 故障记录和设备台账', userId: equip.id })
  const appPending = appDraft.meta.drafts[0]
  assert.equal(appPending.kind, 'app')
  const otherConfirm = confirmHubDraft(db, { draftId: appPending.id, action: 'mount', actor: admin }) // 管理员可代为确认
  assert.equal(otherConfirm.result.mounted, true)
  // 普通岗位创建技能：请求上架但降级为草稿，不产生重复
  const sk = await routeHubIntent(db, { text: '创建一个点检技能并上架', userId: equip.id })
  const skDraft = sk.meta.drafts[0]
  assert.equal(skDraft.kind, 'skill')
  const rc = confirmHubDraft(db, { draftId: skDraft.id, action: 'publish', actor: equip })
  assert.equal(rc.result.status, '未上架')
  assert.equal(rc.result.pendingApproval, true)
  const skillRow = one(db, 'SELECT * FROM skills WHERE id = ?', rc.result.id)
  assert.equal(skillRow.status, '未上架')
  assert.equal(skillRow.source, '超级智能体中枢')
  const again = confirmHubDraft(db, { draftId: skDraft.id, action: 'publish', actor: equip })
  assert.equal(again.already, true)
  assert.equal(rows(db, 'SELECT * FROM skills WHERE name = ?', skillRow.name).length, 1, '重复确认不重复创建')
  // 越权确认他人的草稿
  const adminDraft = await routeHubIntent(db, { text: '做一个质量看板，查看 QMS 检验单', userId: admin.id })
  const pendingId = adminDraft.meta.drafts[0].id
  await rejects(() => confirmHubDraft(db, { draftId: pendingId, action: 'mount', actor: equip }), 403)
  await rejects(() => discardHubDraft(db, { draftId: pendingId, actor: equip }), 403)
  // 普通岗位不能调用管理 API 的边界仍由路由层保证（直接调用这里仅验证服务层产出草稿）
  assert.equal(one(db, 'SELECT status FROM hub_drafts WHERE id = ?', pendingId).status, 'pending')
})

test('中枢兜底：未配置外部大模型时 hub 模式普通请求返回插件底座概况而非报错', async () => {
  const db = seededDb()
  const admin = user(db, 'u_admin')
  const session = createChatSession(db, { userId: admin.id, title: '兜底测试' })
  const res = await handleChatMessage(db, { sessionId: session.id, userId: admin.id, content: '当前工作台整体情况怎么样', forcedScenario: 'hub' })
  const a = res.messages[res.messages.length - 1]
  assert.equal(a.role, 'assistant')
  assert.ok(['hub_fallback', 'scenario', 'system_qa', 'knowledge', 'query', 'help'].includes(a.meta.intentType))
  assert.ok(a.content.length > 20)
})
