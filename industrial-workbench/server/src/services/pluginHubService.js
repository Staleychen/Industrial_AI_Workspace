// 超级智能体中枢 · 万物皆插件底座
// 统一插件目录（系统/工具/技能/智能体/应用/知识/模型）+ 自然语言生成技能/智能体/应用 + 应用挂载 + 跨系统路由
import { rows, one, nowIso, uid, toJson, parseJson, withSavepoint, insertRow, updateRow } from '../db.js'
import { findConnector, getSystemCatalog, getSystemOverview, listResource, getSystemSeries } from './systemHub.js'
import { SYSTEM_WRITE_ROLES } from './systemAppService.js'
import { draftAgent, draftSkill, createAgentRecord, createSkillRecord } from './studioService.js'
import { appendAudit } from './audit.js'
import { SCENARIO_APPS, ROLES } from '../constants.js'

const ELEVATED = ['admin', 'itot']
const KIND_LABEL = { skill: '技能', agent: '智能体', app: '应用' }

export const HUB_TOOLS = [
  { key: 'query_system_resource', name: '查询企业系统资源', category: '数据读取', safety: '只读', desc: '按系统与资源 key 检索 11 套模拟企业系统的业务记录，支持关键词过滤' },
  { key: 'query_system_series', name: '读取测点时序', category: '数据读取', safety: '只读', desc: '读取 SCADA / TSDB 测点近 24h 统计与趋势序列' },
  { key: 'system_mock_action', name: '模拟系统业务操作', category: '业务执行', safety: '沙箱写', desc: '对 MES/ERP/PLM/QMS/CMMS/LIMS/SCADA/OPC UA/MQTT/WMS 沙箱执行新建/流转/确认，受角色权限与审计约束' },
  { key: 'run_scenario_task', name: '行业场景任务引擎', category: '跨系统编排', safety: '受控写（审批）', desc: '识别设备/质量/工艺/班前会/安全/能耗/齐套/研发 8 大场景并创建任务单，输出证据、条款、交付物与审批草案' },
  { key: 'cross_system_qa', name: '跨系统智能问答', category: '跨系统编排', safety: '只读', desc: 'DeepSeek 工具调用只读读取 11 套企业系统与知识库，带工具轨迹与系统覆盖统计' },
  { key: 'dispatch_scenario', name: '综合调度', category: '跨系统编排', safety: '只读分析 + 审批草案', desc: '6 个跨系统综合调度场景（设备检修/质量追溯/能耗/齐套/安全/班前会）' },
  { key: 'create_skill', name: '自然语言创建技能', category: '插件工厂', safety: '配置变更', desc: '对话生成 SKILL.md、输入输出契约、工具步骤与验收规则并保存/上架' },
  { key: 'create_agent', name: '自然语言生成智能体', category: '插件工厂', safety: '配置变更', desc: '对话生成智能体人设、关联技能、欢迎语与建议问题并上线' },
  { key: 'generate_app', name: '自然语言生成应用', category: '插件工厂', safety: '配置变更', desc: '从业务描述生成白名单构建块应用：多系统数据视图、KPI、时序图、AI 助手联动' },
  { key: 'mount_app', name: '应用挂载与卸载', category: '插件工厂', safety: '配置变更', desc: '一键挂载/下线到应用中心、工作台快捷应用与超级智能体中枢插件目录' },
  { key: 'submit_approval', name: '受控写审批', category: '治理', safety: '审批', desc: '所有真实业务写操作先生成审批草案，人工核对执行并返回幂等回执' },
  { key: 'audit_trail', name: '审计与追溯', category: '治理', safety: '合规', desc: '对话消息、插件变更、应用挂载、模拟业务操作统一写入 HMAC 审计链' }
]

const APP_ICON_KEYS = ['equipment', 'quality', 'sop', 'shift', 'safetyApp', 'energy', 'kitting', 'design', 'robot', 'api', 'database', 'audit', 'operations', 'artifacts', 'approvals', 'cluster', 'apps']
const COLOR_PALETTE = ['#2A80E9', '#7C5CFC', '#13A8A8', '#3CAD87', '#F3AD48', '#E45757', '#26A69A', '#8C6E4B']
const SYSTEM_ICON = {
  conn_cmms: 'equipment', conn_mes: 'shift', conn_erp: 'operations', conn_qms: 'quality', conn_wms: 'kitting',
  conn_plm: 'design', conn_lims: 'experiment', conn_scada: 'energy', conn_tsdb: 'database', conn_opcua: 'api', conn_mqtt: 'cluster'
}
SYSTEM_ICON.conn_lims = 'sop'
const SYSTEM_SHORT = {
  conn_mes: 'mes', conn_erp: 'erp', conn_plm: 'plm', conn_qms: 'qms', conn_cmms: 'cmms', conn_lims: 'lims',
  conn_scada: 'scada', conn_opcua: 'opcua', conn_mqtt: 'mqtt', conn_tsdb: 'tsdb', conn_wms: 'wms'
}
const SYSTEM_LABEL = {
  conn_mes: 'MES 制造执行', conn_erp: 'ERP 企业资源', conn_plm: 'PLM 产品生命周期', conn_qms: 'QMS 质量', conn_cmms: 'CMMS 设备',
  conn_lims: 'LIMS 实验室', conn_scada: 'SCADA 监控', conn_opcua: 'OPC UA 边缘接入', conn_mqtt: 'MQTT 消息总线', conn_tsdb: 'TSDB 时序', conn_wms: 'WMS 仓储'
}

// 自然语言 → 应用构建块（白名单系统/资源/指标/图表；不生成任意脚本）
const SYSTEM_APP_SPECS = {
  conn_mes: {
    match: /MES|制造执行|生产执行|生产|排产|派工|报工|批次|产线|OEE|产出/i,
    resources: [
      ['production_orders', /工单|排产|生产计划|计划/], ['work_reports', /报工|工序/], ['batches', /批次|追溯/],
      ['lines', /产线|工位/], ['daily_output', /产出|日产出|OEE|效率/i]
    ]
  },
  conn_erp: {
    match: /ERP|企业资源|销售|采购|供应商|客户订单|财务|经营|成本/i,
    resources: [
      ['sales_orders', /销售|客户订单/], ['purchase_orders', /采购|到货/], ['inventory', /库存|物料库存/],
      ['suppliers', /供应商/], ['materials', /物料|主数据/], ['bom_lines', /BOM|物料清单/i], ['finance_monthly', /财务|经营|成本|毛利/]
    ]
  },
  conn_wms: {
    match: /WMS|仓储|仓库|入库|出库|库位|库房|盘库|库存批次/i,
    resources: [
      ['stock', /库存|批次|台账|SKU/i], ['inbound_orders', /入库/], ['outbound_orders', /出库/],
      ['stock_movements', /流水|出入库/], ['warehouses', /仓库/]
    ]
  },
  conn_plm: {
    match: /PLM|图纸|工程变更|ECO|BOM|研发|设计|零件|标准/i,
    resources: [
      ['documents', /图纸|文档|设计文件/], ['ecos', /变更|ECO/i], ['parts', /零件|物料/],
      ['bom_structures', /BOM|结构/i], ['standards', /标准/]
    ]
  },
  conn_qms: {
    match: /QMS|质量|检验|缺陷|不合格|CAPA|8D|客诉|SPC/i,
    resources: [
      ['inspection_orders', /检验|抽检|质量/], ['defects', /缺陷|不合格/], ['capas', /CAPA|纠正/i],
      ['eight_d_reports', /8D/i], ['complaints', /客诉|投诉/], ['spc_controls', /SPC|控制图/i]
    ]
  },
  conn_cmms: {
    match: /CMMS|设备|点检|检修|维修|故障|备件|保养|润滑/i,
    resources: [
      ['work_orders', /工单|维修|检修/], ['fault_records', /故障/], ['equipment', /设备台账|设备清单|设备/],
      ['inspections', /点检/], ['spare_parts', /备件/], ['maintenance_plans', /保养|维保|计划/]
    ]
  },
  conn_lims: {
    match: /LIMS|实验室|化验|样品|油液|水分|铁谱|材质|光谱|仪器/i,
    resources: [
      ['samples', /样品|登记/], ['oil_tests', /油液|水分|铁谱|黏度/], ['material_tests', /材质|力学|硬度|抗拉/],
      ['instruments', /仪器|校准/]
    ]
  },
  conn_scada: {
    match: /SCADA|组态|实时|测点|监控|报警/i,
    resources: [['tags', /测点|实时|监控/], ['alarms', /报警/], ['nodes', /网关|节点/]]
  },
  conn_tsdb: {
    match: /TSDB|时序|趋势|历史数据|能耗|电耗|能源|统计/i,
    resources: [['series_stats', /统计|概览|趋势|异常/], ['energy_series', /能耗|电耗|能源/], ['measurements', /测点|时序表|目录/]]
  },
  conn_opcua: {
    match: /OPC\s*UA|OPCUA|节点浏览器|订阅/,
    resources: [['nodes', /节点|浏览/], ['subscriptions', /订阅/], ['sessions', /会话/]]
  },
  conn_mqtt: {
    match: /MQTT|Sparkplug|主题|消息总线|边缘节点/i,
    resources: [['topics', /主题/], ['messages', /消息记录|消息/], ['edge_nodes', /边缘节点/]]
  }
}
const GLOBAL_APP_RE = /全厂|全公司|综合|运营|驾驶舱|经营总览|管理驾驶舱/
const GLOBAL_SYSTEMS = ['conn_mes', 'conn_qms', 'conn_cmms', 'conn_erp']
const NUMERIC_FIELDS = {
  production_orders: 'plan_qty', work_reports: 'qty_ok', batches: 'qty', daily_output: 'output_qty', sales_orders: 'amount',
  purchase_orders: 'amount', inventory: 'qty', inspection_orders: 'sample_qty', defects: 'qty', stock: 'qty',
  inbound_orders: 'qty', outbound_orders: 'qty', energy_series: 'kwh', spare_parts: 'stock_qty', capas: 'due_date'
}
delete NUMERIC_FIELDS.capas
delete NUMERIC_FIELDS.work_orders

const clampStr = (v, fb = '', max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v).slice(0, max) : fb)
const validColor = (c, seed = '') => {
  if (/^#[0-9a-fA-F]{6}$/.test(String(c || ''))) return c
  let h = 0
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % COLOR_PALETTE.length
  return COLOR_PALETTE[Math.abs(h) % COLOR_PALETTE.length]
}
const parseObj = (v) => {
  if (v && typeof v === 'object') return v
  try { return parseJson(v, {}) || {} } catch { return {} }
}

// ==================== 插件目录 ====================
export function listPluginCatalog(db, actor = null, { q = '', type = '' } = {}) {
  const catalog = getSystemCatalog(db)
  const systems = catalog.map((s) => ({
    id: `system:${s.id}`, type: 'system', key: s.id, code: s.code, name: s.name, color: s.color, icon: SYSTEM_ICON[s.id] || 'database',
    protocol: s.protocol, accessLevel: s.accessLevel, status: s.status, resourceCount: s.resourceCount, totalRecords: s.totalRecords,
    description: s.description, url: `/systems/${s.id}`, mounted: true,
    capabilities: {
      query: true, series: ['conn_scada', 'conn_tsdb'].includes(s.id), mockWrite: s.id !== 'conn_tsdb',
      writeRoles: (SYSTEM_WRITE_ROLES[s.id] || []).map((role) => ROLES.find((r) => r.key === role)?.name || role),
      businessWorkbench: true, readonly: s.id === 'conn_tsdb'
    }
  }))
  const tools = HUB_TOOLS.map((t) => ({ id: `tool:${t.key}`, type: 'tool', key: t.key, name: t.name, category: t.category, safety: t.safety, description: t.desc, mounted: true, builtin: true }))
  const skills = rows(db, 'SELECT * FROM skills ORDER BY rowid ASC').map((s) => ({
    id: `skill:${s.id}`, type: 'skill', key: s.id, skillKey: s.key, name: s.name, category: s.category, description: s.description,
    version: s.version, status: s.status || '未上架', lifecycle: s.lifecycle, level: s.agent_level, source: s.source || '内置',
    owner: s.owner, tags: parseJson(s.tags_json, []), url: '/skills', mounted: (s.status || '') === '已上架', createdAt: s.created_at || null
  }))
  const skillsName = Object.fromEntries(skills.map((s) => [s.key, s]))
  const agents = rows(db, 'SELECT * FROM agents ORDER BY rowid ASC').map((a) => {
    const skillIds = parseJson(a.skills_json, [])
    return {
      id: `agent:${a.id}`, type: 'agent', key: a.id, code: a.code, name: a.name, level: a.level, scenarioKey: a.scenario_key,
      tagline: a.tagline, description: a.description, status: a.status || '已上线', source: a.source || '内置', creator: a.creator_name,
      skills: skillIds, skillNames: skillIds.map((sid) => skillsName[sid]?.name || sid), avatarColor: a.avatar_color,
      url: `/chat?agent=${a.id}`, mounted: (a.status || '') === '已上线', createdAt: a.created_at || null
    }
  })
  const builtinApps = SCENARIO_APPS.map((a) => ({
    id: `app:${a.key}`, type: 'app', key: a.key, name: a.name, priority: a.priority, icon: a.icon, color: a.color, custom: false,
    mounted: true, status: '内置应用', description: '', url: `/apps/${a.key}`
  }))
  const customApps = listCustomApps(db).filter((a) => a.mounted || !actor || ELEVATED.includes(actor.role) || a.createdBy === actor.id).map((a) => ({
    id: `app:${a.key}`, type: 'app', key: a.key, name: a.name, priority: 'P1', icon: a.icon, color: a.color, custom: true,
    mounted: a.mounted, status: a.status, description: a.description, sourcePrompt: a.sourcePrompt, creatorName: a.createdByName,
    systemCount: (a.manifest.dataSources || []).length ? new Set((a.manifest.dataSources || []).map((d) => d.systemId)).size : 0,
    dataSourceCount: (a.manifest.dataSources || []).length, url: `/apps/${a.key}`, createdAt: a.createdAt
  }))
  const apps = [...customApps, ...builtinApps]
  const knowledge = rows(db, 'SELECT id, title, type, version, status, owner FROM knowledge_assets ORDER BY rowid ASC').map((k) => ({
    id: `knowledge:${k.id}`, type: 'knowledge', key: k.id, code: k.id, name: k.title, category: k.type, version: k.version, status: k.status, owner: k.owner, url: '/knowledge', mounted: true
  }))
  const models = rows(db, 'SELECT * FROM models ORDER BY quality_score DESC').map((m) => ({
    id: `model:${m.code}`, type: 'model', key: m.code, code: m.code, name: m.name, provider: m.provider, dataLevel: m.data_level,
    modelType: m.model_type, enabled: Boolean(m.enabled), mounted: Boolean(m.enabled), url: '/connections'
  }))
  const all = [...systems, ...tools, ...skills, ...agents, ...apps, ...knowledge, ...models]
  const ql = String(q || '').trim().toLowerCase()
  const filtered = all.filter((it) => (!type || it.type === type) && (!ql || [it.name, it.key, it.code, it.description, it.category, it.skillKey].filter(Boolean).some((x) => String(x).toLowerCase().includes(ql))))
  const counts = {
    systems: systems.length, tools: tools.length, skills: skills.length, agents: agents.length,
    apps: apps.length, builtinApps: builtinApps.length, customApps: customApps.length, mountedCustomApps: customApps.filter((a) => a.mounted).length,
    knowledge: knowledge.length, models: models.length, total: all.length
  }
  return {
    plugins: filtered,
    counts,
    byType: { system: systems, tool: tools, skill: skills, agent: agents, app: apps, knowledge, model: models },
    mountPoints: [
      { key: 'workbench', label: '工作台快捷应用', desc: '已挂载的自定义应用优先出现在工作台快捷应用区' },
      { key: 'apps', label: '应用中心', desc: '已挂载应用进入应用中心，可打开 /apps/:key 运行动态应用' },
      { key: 'hub', label: '超级智能体中枢', desc: '插件目录统一呈现形态，可对话生成/挂载/卸载' },
      { key: 'agents', label: '智能体与技能商店', desc: '对话创建技能/智能体后保存为草稿或上架/上线' }
    ],
    actorRole: actor?.role || null,
    serverTime: nowIso()
  }
}

// ==================== 自然语言应用生成 ====================
function extractAppName(prompt, systemIds) {
  const t = String(prompt || '')
  let name = ''
  const q = t.match(/[“"「『]([^”"」』]{2,20})[”"」』]/)
  if (q) name = q[1]
  if (!name) {
    const m = t.match(/(?:叫做|名为|叫|命名为)\s*[“"「]?([^\s，。,;；]{2,18})/)
    if (m) name = m[1]
  }
  if (!name) {
    const m = t.match(/(?:做|搭|搭建|建|生成|创建|制作|设计|搞|来)(?:一个|个|一套|套)?\s*([^，。；,;]{0,18}?)(应用|小程序|看板|工具页|微应用|工作台|驾驶舱|大屏|门户|页面)/)
    if (m) {
      const base = m[1].replace(/(并|然后|再|用于|支持).*$/, '').replace(/^(一个|个|一套|套)/, '').replace(/的$/, '').trim()
      if (base && base.length >= 2 && !/^(一个|这个|该|工作|应用|小程序|看板)$/.test(base)) name = /(应用|小程序|看板|工具页|工作台|驾驶舱|大屏|门户|页面)$/.test(base) ? base : `${base}${m[2]}`
    }
  }
  if (!name) {
    const labels = systemIds.slice(0, 2).map((id) => SYSTEM_LABEL[id]?.split(' ')[0] || id)
    name = `${labels.join('与') || '智能业务'}助手`
  }
  name = name.replace(/[“”"「」『』]/g, '').replace(/\s+/g, ' ').trim()
  if (!name) name = '智能业务应用'
  return name.length > 20 ? name.slice(0, 20) : name
}
function nextCustomAppKey(db, systemIds) {
  const primary = SYSTEM_SHORT[systemIds[0]] || 'app'
  const existing = new Set([...rows(db, 'SELECT key FROM custom_apps').map((r) => r.key), ...SCENARIO_APPS.map((a) => a.key)])
  let seq = rows(db, 'SELECT id FROM custom_apps').length + 1
  let key = `custom-${primary}-${String(seq).padStart(2, '0')}`
  while (existing.has(key)) {
    seq += 1
    key = `custom-${primary}-${String(seq).padStart(2, '0')}`
  }
  return key
}
function extractFilter(prompt) {
  const m = String(prompt || '').match(/\b((?:M|K|C|F|P|S|H|GT|ACS|SPT)-\d{2,4}|B\d{8}|(?:WO|SO)-\d{4}-\d{3,4}|PO-\d{8}-\d{2}|IN-\d{8}-\d{2}|OUT-\d{8}-\d{2})\b/i)
  return m ? m[1] : ''
}
function buildDataSources(db, prompt, current = null) {
  const text = String(prompt || '')
  const matched = Object.keys(SYSTEM_APP_SPECS).filter((sid) => SYSTEM_APP_SPECS[sid].match.test(text))
  let systemIds = matched
  if (!systemIds.length && GLOBAL_APP_RE.test(text)) systemIds = GLOBAL_SYSTEMS
  if (!systemIds.length) systemIds = ['conn_cmms', 'conn_mes']
  if (current && Array.isArray(current.dataSources) && current.dataSources.length && /(再|增加|加上|补充|调整|修改)/.test(text)) {
    systemIds = [...new Set([...current.dataSources.map((d) => d.systemId), ...systemIds])]
  }
  systemIds = systemIds.slice(0, 4)
  const filter = extractFilter(text)
  const out = []
  for (const sid of systemIds) {
    const c = findConnector(db, sid)
    if (!c) continue
    const ov = getSystemOverview(db, c.id)
    const defs = Object.fromEntries((ov?.resources || []).map((r) => [r.key, r]))
    const spec = SYSTEM_APP_SPECS[c.id]
    const hits = []
    if (spec) {
      for (const [res, re] of spec.resources) if (re.test(text) && defs[res] && !hits.includes(res)) hits.push(res)
    }
    if (!hits.length && ov?.primaryResource && defs[ov.primaryResource]) hits.push(ov.primaryResource)
    for (const res of hits.slice(0, 4)) {
      const def = defs[res]
      if (!def) continue
      out.push({
        systemId: c.id, systemCode: (ov.system.code || c.id.replace('conn_', '')).toUpperCase(), systemName: ov.system.name,
        resource: res, label: def.label || res, filter: filter || undefined
      })
    }
  }
  return out.slice(0, 8)
}
function buildMetricDefs(dataSources) {
  if (!dataSources.length) return []
  const first = dataSources[0]
  const key = `${String(first.systemCode).toLowerCase().replace(/[^a-z0-9]/g, '')}_${first.resource}`
  const metrics = [{ key: 'total', label: `${first.label}总数`, type: 'count', view: key, color: '#2A80E9' }]
  const nf = NUMERIC_FIELDS[first.resource]
  if (nf) {
    const labelMap = { amount: '金额合计', plan_qty: '计划数量合计', qty_ok: '报工合格数合计', output_qty: '产出合计', sample_qty: '抽样数量合计', kwh: '能耗合计', qty: '数量合计', stock_qty: '库存合计' }
    metrics.push({ key: 'sum', label: labelMap[nf] || '数量合计', type: 'sum', view: key, field: nf, color: '#7C5CFC' })
  }
  metrics.push({ key: 'attention', label: '需关注记录', type: 'attention', view: key, color: '#F3AD48' })
  return metrics
}
export function generateAppDraft(db, { prompt = '', actor = null, current = null } = {}) {
  const text = String(prompt || '').trim()
  if (!text) {
    const err = new Error('请用自然语言描述要生成的应用（例如：帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存）')
    err.status = 400
    throw err
  }
  const dataSources = buildDataSources(db, text, current)
  if (!dataSources.length) {
    const err = new Error('无法从描述中匹配可用的企业系统资源，请说明要查询的系统或业务对象')
    err.status = 400
    throw err
  }
  const systemIds = [...new Set(dataSources.map((d) => d.systemId))]
  const name = clampStr(current?.name, '', 20) || extractAppName(text, systemIds)
  const primary = systemIds[0]
  const wantChart = /(趋势|曲线|走势|趋势图|监控图|图表|历史)/.test(text) || systemIds.includes('conn_tsdb') || systemIds.includes('conn_scada')
  const sensorMatch = text.match(/\b[A-Z]\d{3}-[A-Z0-9-]{2,16}\b/)
  const energyMode = /(能耗|电耗|能源|节能)/.test(text) && !sensorMatch
  const chart = { enabled: wantChart, systemId: 'conn_tsdb', measurement: sensorMatch ? sensorMatch[0] : '', mode: energyMode ? 'energy' : 'sensor' }
  const draft = {
    key: nextCustomAppKey(db, systemIds),
    name,
    description: `聚合 ${systemIds.map((sid) => SYSTEM_LABEL[sid] || sid).join(' / ')} 的 ${dataSources.length} 个数据视图（${dataSources.map((d) => d.label).join('、')}），由超级智能体中枢自然语言生成；只读聚合展示，支持筛选/导出与应用内 AI 助手联动。`,
    icon: SYSTEM_ICON[primary] || 'apps',
    color: validColor('', name),
    category: 'AI 生成应用',
    priority: 'P1',
    prompt: text,
    dataSources,
    chart,
    metrics: buildMetricDefs(dataSources),
    guardrails: ['仅查询已授权的企业系统模拟资源（只读聚合）', '不执行任意脚本/代码；写操作必须由中枢规划并进入审批', '生成应用的挂载/下线记录平台审计日志'],
    workflow: ['自然语言描述业务场景', '中枢识别系统与资源，生成应用清单', '确认后挂载到应用中心与工作台', '应用内继续用自然语言让中枢分析/执行'],
    source: 'super-agent-hub'
  }
  const sysLabels = [...new Set(dataSources.map((d) => SYSTEM_LABEL[d.systemId] || d.systemId))]
  const reply = `已生成应用草稿「${draft.name}」：聚合 ${sysLabels.join(' / ')} 共 ${dataSources.length} 个数据视图（${dataSources.map((d) => d.label).join('、')}）${wantChart ? '，并附带测点趋势图' : ''}。\n\n该应用将包含 KPI 看板、数据视图页签（筛选/详情/CSV 导出）以及应用内「让中枢继续处理」入口。回复“确认挂载”或点击下方按钮即可生成并挂载到应用中心与工作台快捷应用。`
  return { draft, reply, summary: { systems: systemIds.length, views: dataSources.length, metrics: draft.metrics.length, chart: wantChart } }
}

function normalizeDataSource(db, ds) {
  if (!ds || typeof ds !== 'object') return null
  const c = findConnector(db, clampStr(ds.systemId || ds.systemCode, '', 40))
  if (!c) return null
  const ov = getSystemOverview(db, c.id)
  const def = (ov?.resources || []).find((r) => r.key === ds.resource)
  if (!def) return null
  return {
    systemId: c.id, systemCode: String(ov.system.code || c.id.replace('conn_', '')).toUpperCase(), systemName: ov.system.name,
    resource: def.key, label: clampStr(ds.label, def.label || def.key, 40), filter: clampStr(ds.filter, '', 80) || undefined
  }
}
function normalizeAppManifest(db, raw = {}, { actor = null, prompt = '' } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const seen = new Set()
  const dataSources = []
  for (const ds of Array.isArray(src.dataSources) ? src.dataSources.slice(0, 12) : []) {
    const n = normalizeDataSource(db, ds)
    if (!n) continue
    const k = `${n.systemId}|${n.resource}`
    if (seen.has(k)) continue
    seen.add(k)
    dataSources.push(n)
    if (dataSources.length >= 8) break
  }
  if (!dataSources.length) {
    const fb = buildDataSources(db, clampStr(prompt || src.prompt, '', 500))
    dataSources.push(...fb)
  }
  const systemIds = [...new Set(dataSources.map((d) => d.systemId))]
  const first = dataSources[0]
  const name = clampStr(src.name, '', 24) || extractAppName(prompt || src.prompt, systemIds) || '智能业务应用'
  const metricViews = new Set(dataSources.map((d) => `${String(d.systemCode).toLowerCase().replace(/[^a-z0-9]/g, '')}_${d.resource}`))
  let metrics = Array.isArray(src.metrics) ? src.metrics.filter((m) => m && metricViews.has(m.view) && ['count', 'sum', 'attention'].includes(m.type)).slice(0, 5) : []
  if (!metrics.length) metrics = buildMetricDefs(dataSources)
  const chartSrc = src.chart && typeof src.chart === 'object' ? src.chart : {}
  const measurement = clampStr(chartSrc.measurement, '', 60)
  const hasTag = measurement ? rows(db, 'SELECT id FROM sensors WHERE UPPER(tag) = ?', measurement.toUpperCase()).length > 0 : false
  const chartMode = chartSrc.mode === 'energy' ? 'energy' : 'sensor'
  const wantChart = Boolean(chartSrc.enabled) && (chartMode === 'energy' || hasTag || !measurement)
  const rawIcon = clampStr(src.icon, '', 30)
  const manifest = {
    key: clampStr(src.key, '', 60),
    name,
    description: clampStr(src.description, '', 500) || `聚合 ${dataSources.map((d) => d.label).join('、')} 的智能应用`,
    icon: APP_ICON_KEYS.includes(rawIcon) ? rawIcon : SYSTEM_ICON[systemIds[0]] || 'apps',
    color: validColor(src.color, name),
    category: 'AI 生成应用',
    priority: 'P1',
    prompt: clampStr(src.prompt || prompt, '', 800),
    dataSources,
    chart: { enabled: wantChart, systemId: 'conn_tsdb', measurement: wantChart && chartMode !== 'energy' ? measurement : '', mode: chartMode },
    metrics,
    guardrails: (Array.isArray(src.guardrails) ? src.guardrails.map((g) => clampStr(g, '', 120)).filter(Boolean).slice(0, 5) : []).length
      ? src.guardrails.map((g) => clampStr(g, '', 120)).filter(Boolean).slice(0, 5)
      : ['仅查询已授权的企业系统模拟资源（只读聚合）', '不执行任意脚本/代码；写操作必须由中枢规划并进入审批', '应用挂载/下线记录平台审计日志'],
    workflow: Array.isArray(src.workflow) && src.workflow.length ? src.workflow.map((w) => clampStr(w, '', 100)).filter(Boolean).slice(0, 6) : ['自然语言描述业务场景', '中枢生成应用清单', '确认挂载到应用中心/工作台', '应用内继续用自然语言让中枢处理'],
    source: 'super-agent-hub'
  }
  return manifest
}

// ==================== 自定义应用 CRUD / 挂载 ====================
function customAppView(row) {
  if (!row) return null
  const manifest = parseObj(row.manifest_json)
  return {
    id: row.id, key: row.key, name: row.name || manifest.name || row.key, description: row.description || manifest.description || '',
    icon: APP_ICON_KEYS.includes(manifest.icon) ? manifest.icon : 'apps', color: manifest.color || '#2A80E9', manifest,
    status: row.status || '草稿', mounted: Boolean(row.mounted), sourcePrompt: row.source_prompt || '', createdBy: row.created_by || null,
    createdByName: row.created_by_name || '系统', createdAt: row.created_at || null, updatedAt: row.updated_at || null,
    mountedAt: row.mounted_at || null, custom: true
  }
}
export function listCustomApps(db, { mountedOnly = false } = {}) {
  const list = rows(db, `SELECT * FROM custom_apps ${mountedOnly ? 'WHERE mounted = 1' : ''} ORDER BY rowid DESC`).map(customAppView)
  return list
}
export function getCustomAppByKey(db, key) {
  if (!key) return null
  return customAppView(one(db, 'SELECT * FROM custom_apps WHERE key = ? OR id = ?', String(key), String(key)))
}
export function customAppCard(app) {
  if (!app) return null
  const ds = app.manifest?.dataSources || []
  return {
    key: app.key, name: app.name, priority: 'P1', roles: ROLES.map((r) => r.key), icon: app.icon, color: app.color,
    description: app.description, custom: true, mounted: app.mounted, status: app.status, source: '超级智能体中枢',
    stage: app.mounted ? '已挂载 · AI 生成应用' : '草稿 · 未挂载', owner: app.createdByName || '超级智能体中枢',
    outputs: [...new Set(ds.map((d) => d.label))].slice(0, 4), guardrails: app.manifest?.guardrails || [],
    workflow: app.manifest?.workflow || [], targetKpi: '', baseline: '', valueScore: 0, feasibilityScore: 0, replicabilityScore: 0, strategicScore: 0,
    taskCount: 0, successCriteria: '', systemCount: new Set(ds.map((d) => d.systemId)).size, dataSourceCount: ds.length,
    createdAt: app.createdAt
  }
}
export function createCustomApp(db, { input = {}, actor = null, status = null, sourcePrompt = '' } = {}) {
  const manifest = normalizeAppManifest(db, input, { actor, prompt: sourcePrompt || input.prompt || '' })
  const wantMounted = input.mounted === true || status === '已挂载' || input.status === '已挂载'
  const key = clampStr(input.key, '', 60) || nextCustomAppKey(db, [...new Set(manifest.dataSources.map((d) => d.systemId))])
  if (one(db, 'SELECT id FROM custom_apps WHERE key = ?', key) || SCENARIO_APPS.some((a) => a.key === key)) {
    const err = new Error(`应用 key 已存在：${key}`)
    err.status = 409
    throw err
  }
  manifest.key = key
  manifest.name = clampStr(input.name, '', 24) || manifest.name
  manifest.description = clampStr(input.description, '', 500) || manifest.description
  const now = nowIso()
  const id = uid('capp')
  const ts = now
  withSavepoint(db, () => {
    insertRow(db, 'custom_apps', {
      id, key, name: manifest.name, description: manifest.description, manifest_json: toJson(manifest), status: wantMounted ? '已挂载' : '草稿',
      mounted: wantMounted ? 1 : 0, source_prompt: clampStr(sourcePrompt || manifest.prompt, '', 1000),
      created_by: actor?.id || null, created_by_name: actor?.name || '系统', created_at: ts, updated_at: ts, mounted_at: wantMounted ? ts : null
    })
    const auditActor = actor || { id: 'system', name: '系统', role: 'system' }
    appendAudit(db, { actor: auditActor, action: 'app.create', targetType: 'custom_app', targetId: id, detail: { key, name: manifest.name, mounted: wantMounted, systems: [...new Set(manifest.dataSources.map((d) => d.systemId))], views: manifest.dataSources.length } })
    if (wantMounted) appendAudit(db, { actor: auditActor, action: 'app.mount', targetType: 'custom_app', targetId: id, detail: { key, name: manifest.name, mounted: true } })
  }, 'custom_app_create')
  return customAppView(one(db, 'SELECT * FROM custom_apps WHERE id = ?', id))
}
function assertAppManage(db, app, actor) {
  if (!actor) { const e = new Error('请先登录'); e.status = 401; throw e }
  if (!ELEVATED.includes(actor.role) && app.createdBy && app.createdBy !== actor.id) {
    const e = new Error('仅应用创建者、IT/OT 或超级管理员可管理该应用')
    e.status = 403
    throw e
  }
}
export function setCustomAppMounted(db, key, actor, mounted = true) {
  const app = getCustomAppByKey(db, key)
  if (!app) { const e = new Error('应用不存在'); e.status = 404; throw e }
  assertAppManage(db, app, actor)
  if (app.mounted === mounted) return app
  const now = nowIso()
  withSavepoint(db, () => {
    updateRow(db, 'custom_apps', app.id, { mounted: mounted ? 1 : 0, status: mounted ? '已挂载' : '已下线', mounted_at: mounted ? now : app.mountedAt || null, updated_at: now })
    appendAudit(db, { actor, action: mounted ? 'app.mount' : 'app.unmount', targetType: 'custom_app', targetId: app.id, detail: { key: app.key, name: app.name, mounted } })
  }, 'custom_app_mount')
  return customAppView(one(db, 'SELECT * FROM custom_apps WHERE id = ?', app.id))
}
export function deleteCustomApp(db, key, actor) {
  const app = getCustomAppByKey(db, key)
  if (!app) { const e = new Error('应用不存在'); e.status = 404; throw e }
  assertAppManage(db, app, actor)
  withSavepoint(db, () => {
    db.prepare('DELETE FROM custom_apps WHERE id = ?').run(app.id)
    appendAudit(db, { actor, action: 'app.delete', targetType: 'custom_app', targetId: app.id, detail: { key: app.key, name: app.name } })
  }, 'custom_app_delete')
  return { ok: true, key: app.key }
}

// ==================== 自定义应用工作台数据 ====================
const ATTENTION_RE = /(待|未确认|未关闭|异常|报警|预警|进行中|处理中|生产中|不合格|冻结|缺货|待检|待审核|执行中|草稿|待评审|已驳回|故障|停用|离线|逾期|延期)/
const STATUS_KEYS = ['status', 'result', 'alarm_state', 'quality_status', 'quality', 'verify_result']
function attentionCount(rowsList) {
  return rowsList.filter((r) => STATUS_KEYS.some((k) => typeof r[k] === 'string' && ATTENTION_RE.test(r[k]))).length
}
export function getCustomAppWorkspace(db, { key, actor = null } = {}) {
  const app = getCustomAppByKey(db, key)
  if (!app) return null
  assertAppManageOrMounted(app, actor)
  const manifest = app.manifest || {}
  const views = []
  for (const ds of manifest.dataSources || []) {
    let list = listResource(db, ds.systemId, ds.resource, { q: ds.filter || undefined })
    if (!list) continue
    if (ds.filter && list.total === 0) list = listResource(db, ds.systemId, ds.resource)
    if (!list) continue
    const fields = (list.resource.fields || []).filter((f) => f && f.k && !String(f.k).startsWith('__')).map((f) => ({ key: f.k, label: f.label || f.k, type: f.type || 'text' }))
    const keys = fields.map((f) => f.key)
    const rowsList = (list.rows || []).slice(0, 80).map((r) => {
      const o = { __key: r.__key }
      for (const k of keys) o[k] = r[k]
      return o
    })
    const vkey = `${String(ds.systemCode).toLowerCase().replace(/[^a-z0-9]/g, '')}_${ds.resource}`
    views.push({
      key: vkey, label: ds.label || list.resource.label, systemId: ds.systemId, systemName: ds.systemName, systemCode: ds.systemCode,
      resource: ds.resource, desc: list.resource.desc || '', fields, rows: rowsList, total: list.total, filter: ds.filter || '', filterApplied: Boolean(ds.filter) && list.total !== 0 ? true : false
    })
  }
  const viewMap = Object.fromEntries(views.map((v) => [v.key, v]))
  const metrics = (manifest.metrics || []).map((m) => {
    const v = viewMap[m.view] || views[0]
    if (!v) return { key: m.key, label: m.label, value: 0, sub: '暂无数据', color: m.color || '#2A80E9' }
    let value = 0
    let sub = v.label
    if (m.type === 'count') { value = v.total; sub = `${v.systemName} · ${v.resource}` }
    else if (m.type === 'sum') { value = Math.round(v.rows.reduce((s, r) => s + (Number(r[m.field]) || 0), 0) * 100) / 100; sub = v.label }
    else if (m.type === 'attention') { value = attentionCount(v.rows); sub = '状态/结果中含待处理、异常、报警等' }
    return { key: m.key, label: m.label, value, sub, color: m.color || '#2A80E9' }
  })
  let chart = null
  if (manifest.chart?.enabled && manifest.chart.mode === 'energy') {
    const rowsList = listResource(db, 'conn_tsdb', 'energy_series')?.rows || []
    const byDate = {}
    for (const r of rowsList) {
      const d = String(r.date || '')
      if (!d) continue
      if (!byDate[d]) byDate[d] = { kwh: 0, baseline: 0 }
      byDate[d].kwh += Number(r.kwh) || 0
      byDate[d].baseline += Number(r.baseline_kwh) || 0
    }
    const dates = Object.keys(byDate).sort().slice(-10)
    const points = dates.map((d) => ({ t: d, value: Math.round(byDate[d].kwh * 10) / 10 }))
    const values = points.map((p) => p.value)
    const latest = values[values.length - 1] ?? 0
    const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
    chart = {
      name: '近 10 天综合能耗', tag: 'energy_series', unit: 'kWh', mode: 'energy', status: 'normal', latest,
      stats: { mean: Math.round(avg * 10) / 10, min: values.length ? Math.min(...values) : 0, max: values.length ? Math.max(...values) : 0 },
      trend: values.length > 1 ? (values[values.length - 1] >= values[0] ? '较期初上升' : '较期初下降') : '平稳',
      warnHigh: null, alarmHigh: null, points
    }
  } else if (manifest.chart?.enabled) {
    let measurement = manifest.chart.measurement || ''
    if (!measurement) {
      if (/^conn_(scada|tsdb)$/.test(manifest.chart.systemId || '')) {
        const ov = getSystemOverview(db, manifest.chart.systemId || 'conn_tsdb')
        measurement = ov?.timeseries?.measurements?.[0]?.value || ''
      }
    }
    if (measurement) {
      try {
        const s = getSystemSeries(db, 'conn_tsdb', measurement)
        if (s && s.series) {
          chart = {
            name: s.name, tag: s.measurement, unit: s.unit, status: s.status, latest: s.latest, stats: s.stats, trend: s.trend,
            warnHigh: s.warnHigh, alarmHigh: s.alarmHigh, points: s.series.map((p) => ({ t: p.ts || p.t, value: p.value }))
          }
        }
      } catch { /* ignore chart errors */ }
    }
  }
  const card = customAppCard(app)
  return {
    custom: true,
    app: card,
    scenario: {
      key: app.key, name: app.name, priority: 'P1', stage: app.status, owner: app.createdByName || '超级智能体中枢', description: app.description,
      targetKpi: '', baseline: '', valueScore: 0, feasibilityScore: 0, replicabilityScore: 0, strategicScore: 0,
      outputs: card.outputs, guardrails: manifest.guardrails || [], workflow: manifest.workflow || [], successCriteria: '数据只读聚合准确、应用可挂载运行、写操作由中枢规划并进入审批'
    },
    manifest, metrics, views, chart, recentTasks: [], generatedBy: app.createdByName, createdAt: app.createdAt
  }
}
function assertAppManageOrMounted(app, actor) {
  if (app.mounted) return
  if (actor && (ELEVATED.includes(actor.role) || app.createdBy === actor.id)) return
  const e = new Error('应用尚未挂载，仅创建者或管理员可预览')
  e.status = 403
  throw e
}

// ==================== 中枢草稿（技能/智能体/应用统一确认） ====================
function hubDraftView(row) {
  if (!row) return null
  const draft = parseObj(row.draft_json)
  return {
    id: row.id, kind: row.kind, title: row.title, prompt: row.prompt, draft, status: row.status,
    result: row.result_json ? parseObj(row.result_json) : null, createdAt: row.created_at, updatedAt: row.updated_at,
    kindLabel: KIND_LABEL[row.kind] || row.kind
  }
}
function createHubDraft(db, { userId, sessionId = null, kind, title, prompt, draft }) {
  const id = uid('hdraft')
  const now = nowIso()
  insertRow(db, 'hub_drafts', { id, user_id: userId, session_id: sessionId, kind, title: clampStr(title, KIND_LABEL[kind] || kind, 80), prompt: clampStr(prompt, '', 1000), draft_json: toJson(draft || {}), status: 'pending', result_json: null, created_at: now, updated_at: now })
  return hubDraftView(one(db, 'SELECT * FROM hub_drafts WHERE id = ?', id))
}
function listPendingDrafts(db, userId, sessionId = null) {
  const list = rows(db, "SELECT * FROM hub_drafts WHERE user_id = ? AND status = 'pending' ORDER BY rowid DESC LIMIT 10", userId)
  return (sessionId ? list.filter((r) => !r.session_id || r.session_id === sessionId) : list).map(hubDraftView)
}
export function listPendingHubDrafts(db, { userId, sessionId = null }) {
  return listPendingDrafts(db, userId, sessionId)
}

function draftSummaryLines(kind, draft) {
  if (kind === 'app') {
    const ds = draft.dataSources || []
    return [
      `聚合系统：${[...new Set(ds.map((d) => d.systemName || d.systemId))].join('、')}`,
      `数据视图（${ds.length}）：${ds.map((d) => `${d.label || d.resource}（${d.systemCode}）`).join('、')}`,
      `KPI 指标：${(draft.metrics || []).map((m) => m.label).join('、')}${draft.chart?.enabled ? '；含测点趋势图' : ''}`
    ]
  }
  if (kind === 'skill') {
    return [
      `技能名称：${draft.name || '-'}（${draft.category || '通用'} · ${draft.agentLevel || 'L2'}）`,
      `作用：${String(draft.description || '').slice(0, 160)}`,
      `数据来源：${(draft.dataSources || []).join('、') || '-'}`,
      `验收规则：${(draft.acceptance || []).slice(0, 3).join('；') || '-'}`
    ]
  }
  const skills = Array.isArray(draft.skills) ? draft.skills : []
  return [
    `智能体名称：${draft.name || '-'}（${draft.level || 'L2'}）`,
    `定位：${draft.tagline || String(draft.description || '').slice(0, 100)}`,
    `关联技能：${skills.length ? skills.join('、') : '按场景默认技能'}`,
    `建议问题：${(draft.suggestions || []).slice(0, 2).join('；') || '-'}`
  ]
}

function archiveDraftInMessages(db, draftId) {
  const msgs = rows(db, 'SELECT id, meta_json FROM chat_messages WHERE role = ? AND meta_json LIKE ?', 'assistant', `%${draftId}%`)
  for (const m of msgs) {
    const meta = parseObj(m.meta_json)
    if (!Array.isArray(meta.drafts)) continue
    let changed = false
    const drafts = meta.drafts.map((d) => {
      if (!d || d.id !== draftId) return d
      changed = true
      const { result, ...rest } = d
      return { ...rest, status: 'archived' }
    })
    if (changed) {
      meta.drafts = drafts
      if (meta.draft && meta.draft.id === draftId) meta.draft = drafts.find((d) => d.id === draftId)
      updateRow(db, 'chat_messages', m.id, { meta_json: toJson(meta) })
    }
  }
}

export function confirmHubDraft(db, { draftId, action = 'publish', actor }) {
  const row = one(db, 'SELECT * FROM hub_drafts WHERE id = ?', draftId)
  if (!row) { const e = new Error('草稿不存在'); e.status = 404; throw e }
  if (!actor) { const e = new Error('请先登录'); e.status = 401; throw e }
  if (row.user_id !== actor.id && !ELEVATED.includes(actor.role)) { const e = new Error('仅草稿创建者或管理员可确认该草稿'); e.status = 403; throw e }
  if (row.status !== 'pending') {
    const existing = hubDraftView(row)
    return { already: true, result: existing.result, draft: existing, message: existing.result?.message || '该草稿已处理', replyText: existing.result?.replyText || '该草稿已处理' }
  }
  const act = ['publish', 'save', 'mount', 'confirm'].includes(action) ? action : 'publish'
  const publishWanted = act !== 'save'
  const kind = row.kind
  const input = parseObj(row.draft_json)
  const elevated = ELEVATED.includes(actor.role)
  const actorObj = { id: actor.id, name: actor.name || actor.id, role: actor.role || 'user' }
  let result
  withSavepoint(db, () => {
    if (kind === 'skill') {
      const allowPublish = publishWanted && elevated
      const skill = createSkillRecord(db, {
        input: { ...input, status: allowPublish ? '已上架' : '未上架', lifecycle: allowPublish ? '已发布' : '草稿', source: '超级智能体中枢' },
        actor: actorObj, source: '超级智能体中枢', auditAction: 'skill.create'
      })
      const needAdmin = !elevated
      result = {
        kind: 'skill', id: skill.id, key: skill.key, name: skill.name, status: skill.status || (allowPublish ? '已上架' : '未上架'),
        requestedPublish: publishWanted, pendingApproval: needAdmin, url: '/skills',
        message: needAdmin
          ? `技能「${skill.name}」已保存为草稿（未上架）；上架需 IT/OT 或超级管理员在技能中心确认。`
          : allowPublish ? `技能「${skill.name}」已保存并上架，可在技能中心查看并关联智能体。` : `技能「${skill.name}」已保存为草稿，可在技能中心点击上架。`
      }
    } else if (kind === 'agent') {
      const allowPublish = publishWanted && elevated
      const agent = createAgentRecord(db, {
        input: { ...input, status: allowPublish ? '已上线' : '草稿', source: '超级智能体中枢' }, actor: actorObj
      })
      const needAdmin = !elevated
      result = {
        kind: 'agent', id: agent.id, code: agent.code, name: agent.name, status: agent.status || (allowPublish ? '已上线' : '草稿'),
        requestedPublish: publishWanted, pendingApproval: needAdmin, url: `/chat?agent=${agent.id}`,
        message: needAdmin
          ? `智能体「${agent.name}」（${agent.code}）已保存为草稿；上线需 IT/OT 或超级管理员在智能体中心确认。`
          : allowPublish ? `智能体「${agent.name}」（${agent.code}）已创建并上线，可直接开始对话。` : `智能体「${agent.name}」（${agent.code}）已保存为草稿。`
      }
    } else if (kind === 'app') {
      const allowMount = publishWanted
      const app = createCustomApp(db, { input, actor: actorObj, status: allowMount ? '已挂载' : '草稿', sourcePrompt: row.prompt })
      result = {
        kind: 'app', id: app.id, key: app.key, name: app.name, status: app.status, mounted: app.mounted, requestedMount: allowMount,
        pendingApproval: false, url: `/apps/${app.key}`,
        message: allowMount ? `应用「${app.name}」已生成并挂载，可在应用中心与工作台快捷应用打开使用。` : `应用「${app.name}」已保存为草稿（未挂载），可稍后在应用中心或通过对话挂载。`
      }
    } else {
      const e = new Error(`不支持的草稿类型：${kind}`); e.status = 400; throw e
    }
    const replyText = `${result.message}`
    result.replyText = replyText
    updateRow(db, 'hub_drafts', row.id, { status: 'confirmed', result_json: toJson(result), updated_at: nowIso() })
    archiveDraftInMessages(db, row.id)
    appendAudit(db, { actor: actorObj, action: 'hub.draft.confirm', targetType: `hub_${kind}`, targetId: result.id || result.key, detail: { draftId: row.id, kind, action: act, result: { key: result.key, name: result.name, status: result.status, pendingApproval: result.pendingApproval } } })
  }, 'hub_draft_confirm')
  const updated = hubDraftView(one(db, 'SELECT * FROM hub_drafts WHERE id = ?', row.id))
  return { already: false, result, draft: updated, message: result.message, replyText: `${result.message}${result.pendingApproval ? '' : ''}` }
}
export function discardHubDraft(db, { draftId, actor }) {
  const row = one(db, 'SELECT * FROM hub_drafts WHERE id = ?', draftId)
  if (!row) { const e = new Error('草稿不存在'); e.status = 404; throw e }
  if (!actor) { const e = new Error('请先登录'); e.status = 401; throw e }
  if (row.user_id !== actor.id && !ELEVATED.includes(actor.role)) { const e = new Error('仅草稿创建者或管理员可取消该草稿'); e.status = 403; throw e }
  if (row.status === 'pending') {
    updateRow(db, 'hub_drafts', row.id, { status: 'discarded', result_json: toJson({ kind: row.kind, discarded: true }), updated_at: nowIso() })
    archiveDraftInMessages(db, row.id)
    appendAudit(db, { actor: { id: actor.id, name: actor.name || actor.id, role: actor.role || 'user' }, action: 'hub.draft.discard', targetType: `hub_${row.kind}`, targetId: row.id, detail: { kind: row.kind, title: row.title } })
  }
  return { ok: true, draft: hubDraftView(one(db, 'SELECT * FROM hub_drafts WHERE id = ?', row.id)), message: `已取消${KIND_LABEL[row.kind] || '草稿'}草稿「${row.title || row.id}」。` }
}
export function appendHubFollowupMessage(db, { sessionId, content, meta }) {
  if (!sessionId) return null
  const session = one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId)
  if (!session) return null
  const id = uid('cmsg')
  insertRow(db, 'chat_messages', { id, session_id: sessionId, role: 'assistant', content, scenario_key: null, task_id: null, approval_id: null, steps_json: '[]', citations_json: '[]', artifact_ids_json: '[]', meta_json: toJson(meta || {}), created_at: nowIso() })
  updateRow(db, 'chat_sessions', sessionId, { updated_at: nowIso() })
  return { id, role: 'assistant', content, meta: meta || {}, createdAt: nowIso() }
}

// ==================== 对话意图识别与中枢路由 ====================
function deriveSkillName(text) {
  let t = String(text || '').replace(/[“”"「」『』]/g, '')
  const colon = t.match(/技能(?:包)?\s*[：:]\s*([^，。；,;]{2,20})/)
  if (colon) return `${colon[1].replace(/(并|然后|再|用于|支持).*$/, '').trim()}技能`.slice(0, 20)
  const m = t.match(/(?:创建|新建|生成|做|写|沉淀|设计|整理)(?:一个|个|套|份)?\s*(?:叫做|名为|叫)?\s*([^，。；,;]{2,24})/)
  if (!m) return ''
  let base = m[1].replace(/(并|然后|再|用于|支持).*$/, '').replace(/(技能包|技能)$/, '').trim()
  if (base.includes('使用') || base.includes('智能体') || base.length < 2) return ''
  return `${base}技能`.slice(0, 20)
}
function deriveAgentName(text) {
  let t = String(text || '').replace(/[“”"「」『』]/g, '')
  const colon = t.match(/(?:智能体|专家|助手)(?:名称)?\s*[：:]\s*([^，。；,;]{2,16})/)
  if (colon) return colon[1].trim()
  t = t.replace(/(使用|基于|关联|绑定|调用|引用|用)[^，。；,;]{0,12}?技能(?:的)?/g, ' ')
  t = t.replace(/(使用|基于|关联|绑定|调用|引用|用)(它|这个|该)?(?:的)?/g, ' ')
  if (/技能/.test(t)) return ''
  const m = t.match(/(?:生成|创建|新建|做|搭|搭建|制作|设计|搞)(?:一个|个|位)?\s*([^，。；,;]{2,18}?)(智能体|专家|助手)/)
  if (!m) return ''
  const base = m[1].replace(/(使用|基于|该|这个|的)+$/g, '').trim()
  if (base.length < 2 || /技能|并|生成|创建|使用|的|一个|这个|该/.test(base)) return ''
  return `${base}${m[2]}`.slice(0, 20)
}
function detectHubIntents(text) {
  const raw = String(text || '')
  // 去掉“使用该技能/基于这个技能/关联技能”等修饰，避免把“用技能创建智能体”误判为创建技能
  const cleaned = raw.replace(/(使用|基于|关联|绑定|调用|用|引用)[^，。；,;]{0,12}?(技能|skill)(?:的)?/gi, ' ')
  const out = []
  const skill = /(创建|新建|生成|做|搭|搭建|制作|设计|写|沉淀|整理|搞)[^，。；,;]{0,16}(技能|skill)/i.test(cleaned) || /(技能|skill)[^，。；,;]{0,10}(创建|新建|生成|上架|沉淀)/i.test(cleaned)
  const agent = /(创建|新建|生成|做|搭|搭建|制作|设计|搞|来)(?:一个|个|位)?[^，。；,;]{0,26}(智能体|专家|助手)/.test(cleaned) || /(智能体|专家|助手)[^，。；,;]{0,10}(创建|生成|上线|搭建)/.test(cleaned)
  const app = /(创建|新建|生成|做|搭|搭建|制作|设计|挂载|搞|来)(?:一个|个|套)?[^，。；,;]{0,28}(应用|小程序|看板|工具页|微应用|驾驶舱|大屏|门户|页面)/.test(cleaned) || /(应用|看板|小程序|工具页|驾驶舱|大屏|门户|页面)[^，。；,;]{0,12}(生成|创建|搭建|挂载)/.test(cleaned) || /(把|将)[^，。；,;]{0,30}(做成|生成|搭成|变成)[^，。；,;]{0,10}(应用|看板|小程序|工具页|驾驶舱|大屏|门户|页面)/.test(cleaned)
  if (skill) out.push('skill')
  if (agent) out.push('agent')
  if (app) out.push('app')
  return out
}
function isConfirmText(text, pending) {
  if (!pending.length) return false
  const t = String(text || '').trim()
  if (!t || t.length > 34) return false
  if (/(取消|算了|不要了|放弃|作废|删掉|删除草稿)/.test(t)) return false
  if (/(创建|新建|生成|做|搭|搭建|制作|设计|写|沉淀)[^，。；,;]{0,16}(技能|智能体|专家|助手|应用|看板)/.test(t)) return false
  if (/^(确认|确定|好的?|可以|行|是|同意|就这样|没问题|直接|全部|都|一起|保存|挂载|上线|启用|发布|应用)/.test(t)) return true
  return /(保存并上架|保存并上线|保存草稿|仅保存|确认创建|确认生成|确认挂载|生成并挂载|挂载上线|直接上线|直接创建|确认上线|全部确认|都确认|全部挂载|确认并挂载)/.test(t)
}
function createReplyForDrafts(drafts, note = '') {
  const lines = []
  for (const d of drafts) {
    const s = draftSummaryLines(d.kind, d.draft)
    lines.push(`**${d.kindLabel}草稿 · ${d.title}**\n${s.map((x) => `- ${x}`).join('\n')}`)
  }
  const kinds = [...new Set(drafts.map((d) => KIND_LABEL[d.kind]))].join('、')
  const content = `已根据你的描述生成 ${kinds} 草稿：\n\n${lines.join('\n\n')}\n\n${note || ''}确认无误后点击卡片按钮，或直接对我说“确认${drafts.length > 1 ? '全部' : ''}${drafts[0].kind === 'app' ? '挂载' : '创建'}”；如需调整可继续补充要求，我会生成新的草稿版本。`
  return content
}

export async function routeHubIntent(db, { text, userId, sessionId = null, actor = null } = {}) {
  const raw = String(text || '').trim()
  if (!raw) return null
  const user = actor || one(db, 'SELECT * FROM users WHERE id = ?', userId)
  if (!user) return null
  const actorObj = { id: user.id, name: user.name || user.id, role: user.role || 'user', permissions: [] }
  const pending = listPendingDrafts(db, user.id, sessionId)

  // 1) 已有待确认草稿：自然语言确认 / 保存草稿 / 取消
  if (pending.length) {
    if (/(取消|算了|不要了|放弃|作废|删掉草稿)/.test(raw) && raw.length <= 30) {
      const all = /(全部|都|一起)/.test(raw)
      const targets = all ? pending : [pending[0]]
      const msgs = []
      for (const d of targets) {
        const r = discardHubDraft(db, { draftId: d.id, actor: actorObj })
        msgs.push(r.message)
      }
      return {
        content: msgs.join('\n'),
        scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [],
        meta: { intentType: 'hub', hubAction: 'discarded', hubKind: targets[0].kind, drafts: targets.map((d) => ({ ...d, status: 'discarded' })), discarded: true }
      }
    }
    if (isConfirmText(raw, pending)) {
      const all = /(全部|都|一起|所有)/.test(raw)
      const action = /(草稿|仅保存|先保存|暂不上架|不要上架|别上架)/.test(raw) ? 'save' : 'publish'
      const targets = (all ? pending : [pending[0]]).slice(0, 5)
      const results = []
      const errors = []
      for (const d of targets) {
        try {
          const r = confirmHubDraft(db, { draftId: d.id, action: d.kind === 'app' ? (action === 'save' ? 'save' : 'mount') : action, actor: user })
          results.push(r.result)
        } catch (e) { errors.push(`${KIND_LABEL[d.kind] || '草稿'}「${d.title}」：${e.message || e}`) }
      }
      if (!results.length) {
        return { content: `确认草稿失败：${errors.join('；') || '无可用草稿'}`, scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [], meta: { intentType: 'hub', hubAction: 'confirm_failed', errors } }
      }
      const lines = results.map((r) => `- ${r.message}`)
      const content = `已确认并处理 ${results.length} 项草稿：\n\n${lines.join('\n')}${errors.length ? `\n\n以下草稿未能处理：\n- ${errors.join('\n- ')}` : ''}\n\n你可以直接点击下方卡片打开，或继续对我说下一步（例如“用它生成一个智能体，并做一个应用挂载到工作台”）。`
      return {
        content, scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [],
        meta: { intentType: 'hub', hubAction: 'confirmed', hubKind: results[0].kind, results, result: results[0], drafts: targets.map((d) => hubDraftView(one(db, 'SELECT * FROM hub_drafts WHERE id = ?', d.id))) }
      }
    }
  }

  // 2) 新创建意图：技能 / 智能体 / 应用（支持一句话多意图，各自生成草稿）
  const kinds = detectHubIntents(raw)
  if (kinds.length) {
    const drafts = []
    const errors = []
    for (const kind of kinds) {
      try {
        if (kind === 'skill') {
          const hintName = deriveSkillName(raw)
          const res = await draftSkill(db, { messages: [{ role: 'user', content: raw }], current: hintName ? { name: hintName } : null, actor: user })
          const sd = hintName ? { ...(res.draft || {}), name: hintName } : (res.draft || {})
          const d = createHubDraft(db, { userId: user.id, sessionId, kind: 'skill', title: sd.name || '技能草稿', prompt: raw, draft: sd })
          drafts.push({ ...d, provider: res.provider || 'local', usedFallback: Boolean(res.usedFallback) })
        } else if (kind === 'agent') {
          const hintName = deriveAgentName(raw)
          const res = await draftAgent(db, { messages: [{ role: 'user', content: raw }], current: hintName ? { name: hintName } : null, actor: user })
          let d = res.draft || {}
          if (hintName) d = { ...d, name: hintName }
          // 若用户说“用该技能/这个技能/刚才的技能”，自动绑定最近一次由中枢确认的技能
          if (/(该|这个|刚才|刚创建|刚才创建|新建|上述|新)技能/.test(raw)) {
            const lastSkill = one(db, "SELECT result_json FROM hub_drafts WHERE user_id = ? AND kind = 'skill' AND status = 'confirmed' ORDER BY rowid DESC LIMIT 1", user.id)
            const sr = lastSkill ? parseObj(lastSkill.result_json) : null
            if (sr?.kind === 'skill' && sr.id && one(db, 'SELECT id FROM skills WHERE id = ?', sr.id)) d = { ...d, skills: [sr.id] }
          }
          const hub = createHubDraft(db, { userId: user.id, sessionId, kind: 'agent', title: d.name || '智能体草稿', prompt: raw, draft: d })
          drafts.push({ ...hub, provider: res.provider || 'local', usedFallback: Boolean(res.usedFallback) })
        } else if (kind === 'app') {
          const res = generateAppDraft(db, { prompt: raw, actor: user })
          const hub = createHubDraft(db, { userId: user.id, sessionId, kind: 'app', title: res.draft.name, prompt: raw, draft: res.draft })
          drafts.push({ ...hub, provider: 'local-rules', summary: res.summary })
        }
      } catch (e) {
        errors.push(`${KIND_LABEL[kind] || kind}生成失败：${e.message || e}`)
      }
    }
    if (!drafts.length) {
      return { content: `生成草稿失败：${errors.join('；') || '请补充更具体的业务描述'}`, scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [], meta: { intentType: 'hub', hubAction: 'draft_failed', errors } }
    }
    const content = createReplyForDrafts(drafts, drafts.some((d) => d.kind === 'skill' || d.kind === 'agent') ? '技能/智能体上架上线需 IT/OT 或超级管理员权限；普通岗位确认后会先保存为草稿。\n' : '')
    const primary = drafts[0]
    return {
      content, scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [],
      meta: { intentType: 'hub', hubAction: 'draft', hubKind: primary.kind, drafts, draft: primary, errors }
    }
  }
  return null
}
