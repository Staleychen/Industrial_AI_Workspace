import { rows, one, nowIso, uid, toJson, parseJson } from '../db.js'
import { externalLlmConfig } from './modelGateway.js'
import { hydrateAgent, hydrateSkill } from './serialize.js'
import { appendAudit } from './audit.js'

export const SCENARIO_KEYS = ['equipment', 'quality', 'sop', 'shift', 'safety', 'energy', 'kitting', 'design']
const SCENARIO_LABEL = {
  equipment: '设备点检与检修', quality: '质量分析与 8D', sop: '工艺 SOP 助手', shift: '生产报表与班前会',
  safety: '安全培训与合规', energy: '能耗优化', kitting: '供应链齐套跟单', design: '研发设计辅助'
}
const SCENARIO_SKILL = {
  equipment: 'skill_equipment_diag', quality: 'skill_quality_8d', sop: 'skill_sop', shift: 'skill_shift',
  safety: 'skill_safety', energy: 'skill_energy', kitting: 'skill_kitting', design: 'skill_design'
}
const SCENARIO_MODEL = {
  equipment: 'industrial-private-32b', quality: 'industrial-private-72b', sop: 'industrial-private-32b', shift: 'edge-llm-7b',
  safety: 'industrial-private-72b', energy: 'industrial-private-32b', kitting: 'industrial-private-32b', design: 'industrial-private-72b'
}
const COLOR_PALETTE = ['#2A80E9', '#7C5CFC', '#13A8A8', '#3CAD87', '#F3AD48', '#E45757', '#26A69A', '#8C6E4B']

function extractJson(text) {
  let t = String(text || '').trim()
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start >= 0 && end > start) t = t.slice(start, end + 1)
  try {
    return JSON.parse(t)
  } catch {
    return null
  }
}

async function callDraftLlm({ system, messages, fetchImpl, maxTokens = 3200, db = null }) {
  const cfg = externalLlmConfig(db)
  if (!cfg || !cfg.baseUrl || !cfg.model) return null
  const impl = fetchImpl || globalThis.fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)
  try {
    const res = await impl(`${String(cfg.baseUrl).replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) },
      body: JSON.stringify({ model: cfg.model, messages, temperature: 0.3, max_tokens: maxTokens }),
      signal: controller.signal
    })
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = null }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${data?.error?.message || ''}`.trim())
    const content = data?.choices?.[0]?.message?.content || ''
    const parsed = extractJson(content)
    if (!parsed) throw new Error('模型未返回可解析的 JSON')
    return {
      parsed,
      provider: /deepseek\.com/i.test(cfg.baseUrl) ? 'deepseek' : 'openai-compatible',
      model: data?.model || cfg.model
    }
  } finally {
    clearTimeout(timer)
  }
}

function normalizeConv(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 3000) }))
}

function asArr(v, max = 10, itemMax = 200) {
  if (Array.isArray(v)) return v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, itemMax))
  if (typeof v === 'string' && v.trim()) return v.split(/\n|；|;/).map((x) => x.replace(/^[-*\d.、\s]+/, '').trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, itemMax))
  return []
}

function str(v, fallback = '', max = 500) {
  const s = String(v ?? '').trim()
  return s ? s.slice(0, max) : fallback
}

function validColor(c, name = '') {
  if (/^#[0-9a-fA-F]{6}$/.test(String(c || ''))) return c
  let h = 0
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % COLOR_PALETTE.length
  return COLOR_PALETTE[Math.abs(h) % COLOR_PALETTE.length]
}

function sanitizeAgentDraft(db, raw = {}, actor = null) {
  const skills = rows(db, 'SELECT id, key, name FROM skills')
  const models = rows(db, 'SELECT code FROM models')
  const name = str(raw.name, '自定义智能体', 30)
  const level = ['L1', 'L2', 'L3'].includes(raw.level) ? raw.level : 'L2'
  const scenarioKey = SCENARIO_KEYS.includes(raw.scenarioKey) ? raw.scenarioKey : ''
  let modelCode = str(raw.modelCode, 'auto', 60)
  if (modelCode !== 'auto' && !models.some((m) => m.code === modelCode)) modelCode = 'auto'
  const skillIds = []
  for (const s of asArr(raw.skills, 8, 120)) {
    const hit = skills.find((x) => x.id === s || x.key === s || x.name === s || x.key === s.toLowerCase().replace(/\s+/g, '-'))
    if (hit && !skillIds.includes(hit.id)) skillIds.push(hit.id)
  }
  if (!skillIds.length && scenarioKey && SCENARIO_SKILL[scenarioKey] && skills.some((s) => s.id === SCENARIO_SKILL[scenarioKey])) skillIds.push(SCENARIO_SKILL[scenarioKey])
  const tagline = str(raw.tagline, str(raw.description, '企业智能体专家', 60), 80)
  const suggestions = asArr(raw.suggestions, 4, 100)
  const workflow = asArr(raw.workflow, 8, 120)
  return {
    name,
    tagline,
    description: str(raw.description, `${name}：${tagline}`, 500),
    level,
    scenarioKey,
    modelCode,
    skills: skillIds,
    systemPrompt: str(raw.systemPrompt || raw.system_prompt, `你是「${name}」，一位${tagline}。请基于工作台企业系统的真实数据回答，先给结论摘要，再列证据、建议动作与人工复核点；涉及写入只生成审批草案。`, 2400),
    openingMessage: str(raw.openingMessage || raw.opening_message, `你好，我是${name}。${tagline}，我可以读取企业系统数据为你分析并给出建议。`, 400),
    suggestions: suggestions.length ? suggestions : ['读取全部企业系统，概述当前关键数据', '帮我分析一个跨系统业务问题', '你能为我做什么？'],
    workflow: workflow.length ? workflow : ['理解问题与目标', '调用只读工具读取企业系统与知识库', '关联分析并生成结论、建议与人工复核点', '涉及写操作进入人工审批'],
    avatarColor: validColor(raw.avatarColor || raw.avatar_color, name)
  }
}

const FALLBACK_AGENT_DESC = `你是「{name}」，一位专注「{scenarioLabel}」的企业智能体专家。你必须通过受控只读工具查询工作台 11 套企业系统（MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS）与工业知识库中的真实数据后再回答，不得编造数字。回答使用简体中文 Markdown：先给「结论摘要」，再按系统/主题列出证据（关键数值与单据号），再给建议动作与人工复核点；涉及写入只生成审批草案，由人工审批后执行。`

function fallbackAgentDraft(db, messages, current, actor) {
  const userText = (Array.isArray(messages) ? messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n') : '')
  let scenarioKey = ''
  const rules = [
    ['equipment', /设备|振动|检修|点检|故障|轴承|电机|泵/],
    ['quality', /质量|8D|缺陷|裂纹|客诉|检验|SPC|追溯/],
    ['sop', /工艺|SOP|规程|参数|冷却|烧结温度|工步/],
    ['shift', /班前会|交接班|生产报表|班报/],
    ['safety', /安全|煤气|动火|受限空间|许可|LOTO|培训|考核/],
    ['energy', /能耗|节能|用电|电耗|空压|能源/],
    ['kitting', /齐套|跟单|缺料|采购|供应链|交付/],
    ['design', /设计|图纸|BOM|研发|ECO|变更/]
  ]
  for (const [k, re] of rules) if (re.test(userText)) { scenarioKey = k; break }
  const label = SCENARIO_LABEL[scenarioKey] || '跨系统数据分析'
  let name = current?.name || ''
  const m = userText.match(/(?:叫|名为|名称(?:是|为)?|命名(?:为)?)[“"「]?([^\s，。,"”」]{2,16})/) 
  if (m && m[1]) name = m[1]
  if (!name) name = scenarioKey ? `${label.replace('助手', '').replace('分析', '')}专家` : '自定义企业智能体'
  if (name.length > 18) name = name.slice(0, 18)
  const skills = current?.skills?.length ? current.skills : scenarioKey && one(db, 'SELECT id FROM skills WHERE id = ?', SCENARIO_SKILL[scenarioKey]) ? [SCENARIO_SKILL[scenarioKey]] : []
  const base = {
    name,
    tagline: current?.tagline || `${label}专家`,
    description: current?.description || userText.slice(0, 300) || `${name}：${label}专家`,
    level: current?.level || 'L2',
    scenarioKey,
    modelCode: current?.modelCode || (scenarioKey ? SCENARIO_MODEL[scenarioKey] : 'auto'),
    skills,
    systemPrompt: current?.systemPrompt || FALLBACK_AGENT_DESC.replace('{name}', name).replace('{scenarioLabel}', label),
    openingMessage: `你好，我是${name}。${current?.tagline || `${label}专家`}，我可以读取企业系统数据为你分析并给出建议，请告诉我你的问题。`,
    suggestions: current?.suggestions?.length ? current.suggestions : scenarioKey === 'equipment' ? ['诊断 M-101 振动升高原因，并确认备件是否满足检修', '查看 M-101 当前测点、报警与油液化验结果'] : ['读取全部企业系统，概述当前关键数据', `围绕${label}帮我做一次跨系统分析`],
    workflow: current?.workflow?.length ? current.workflow : ['理解问题与目标', '调用只读工具读取企业系统与知识库', '关联分析并生成结论、建议与人工复核点', '涉及写操作进入人工审批'],
    avatarColor: current?.avatarColor || validColor('', name)
  }
  return {
    reply: `已根据你的描述生成智能体草稿「${name}」（${base.tagline}），你可以继续告诉我想调整的地方（例如语气、关注领域、关联技能），确认后点击「创建并上线」。`,
    draft: sanitizeAgentDraft(db, base, actor)
  }
}

export async function draftAgent(db, { messages = [], current = null, actor = null, fetchImpl = null } = {}) {
  const skills = rows(db, 'SELECT id, key, name, category, description, status FROM skills ORDER BY rowid ASC')
  const models = rows(db, 'SELECT code, name, provider, model_type, data_level FROM models ORDER BY quality_score DESC')
  const system = `你是「数智江海·工业工作台」的智能体（专家）创建助手，需要根据用户与你的多轮对话，帮用户设计或修改一个企业智能体配置。
工作台能力：智能体由已配置的 DeepSeek 大模型驱动，可调用只读工具读取 11 套企业系统（MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS）与工业知识库；涉及写入需人工审批。
可用场景（scenarioKey 必须为以下之一或空字符串 ''）：equipment 设备点检与检修、quality 质量分析与 8D、sop 工艺 SOP、shift 生产报表与班前会、safety 安全培训与合规、energy 能耗优化、kitting 供应链齐套跟单、design 研发设计辅助。
可用技能（skills 数组优先使用以下 id，最多 6 个）：
${skills.map((s) => `- ${s.id}｜${s.name}（${s.key}，${s.category}，${s.status}）：${String(s.description || '').slice(0, 90)}`).join('\n')}
可用模型（modelCode 从以下 code 选择，或填 auto）：
${models.map((m) => `- ${m.code}：${m.name}（${m.provider}，${m.model_type}，${m.data_level}）`).join('\n')}

当前草稿（JSON，请在此基础上结合对话修改；为空表示新建）：
${JSON.stringify(current || {})}

输出要求：只输出一个严格 JSON 对象（不要输出 Markdown 代码块以外的内容），结构如下：
{"reply":"给用户的中文简短回复（1-3 句，说明你设计/调整了什么，并提示可继续调整或点击创建）","agent":{"name":"2-12字中文名称","tagline":"一句话定位（≤30字）","description":"面向谁、解决什么、怎么工作（2-3句）","level":"L1|L2|L3","scenarioKey":"equipment|quality|sop|shift|safety|energy|kitting|design|''","modelCode":"auto 或模型 code","skills":["技能id"],"systemPrompt":"完整的人设与回答规范（角色/专长/语气/回答结构/数据使用/安全红线，150-400字）","openingMessage":"首次进入对话时的第一人称欢迎语（提示用户能问什么）","suggestions":["3-4个用户可直接点击的真实问题"],"workflow":["3-6步编排流程"],"avatarColor":"#RRGGBB"}}
如果用户只是要求调整，请尽量保留当前草稿中未被要求修改的字段。`
  const conv = normalizeConv(messages)
  const reqMessages = [{ role: 'system', content: system }, ...conv]
  if (!reqMessages.length || reqMessages[reqMessages.length - 1].role !== 'user') reqMessages.push({ role: 'user', content: '请根据以上对话输出智能体配置 JSON。' })
  try {
    const llm = await callDraftLlm({ system: reqMessages[0].content, messages: reqMessages, fetchImpl, db })
    if (llm?.parsed) {
      const draft = sanitizeAgentDraft(db, { ...(current || {}), ...(llm.parsed.agent || llm.parsed.draft || {}) }, actor)
      const reply = str(llm.parsed.reply, `已生成智能体草稿「${draft.name}」，你可以继续调整或点击「创建并上线」。`, 400)
      return { draft, reply, provider: llm.provider, model: llm.model, usedFallback: false }
    }
  } catch (e) {
    // 外部模型不可用时回退本地模板
    const fb = fallbackAgentDraft(db, messages, current, actor)
    return { ...fb, provider: 'local', model: null, usedFallback: true, fallbackReason: e?.message || String(e) }
  }
  const fb = fallbackAgentDraft(db, messages, current, actor)
  return { ...fb, provider: 'local', model: null, usedFallback: true }
}

// ================= 技能（SKILL.md） =================

function slugKey(v, fallback = 'custom-skill') {
  const s = String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return s || fallback
}

function buildSkillMd(f = {}) {
  const name = f.name || '自定义技能'
  const key = f.key || slugKey(name)
  const desc = f.description || `${name}技能包`
  const author = f.owner || '数智江海·工业工作台'
  const version = f.version || 'v1.0.0'
  const inputs = f.inputs?.length ? f.inputs.map((x) => `- ${x}`).join('\n') : '- 问题描述（自然语言）'
  const outputs = f.outputs?.length ? f.outputs.map((x) => `- ${x}`).join('\n') : '- 结构化分析结论与建议'
  const tools = f.tools?.length ? f.tools.map((x) => `- ${x}`).join('\n') : '- 企业系统只读查询（MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS）'
  const dataSources = f.dataSources?.length ? f.dataSources.map((x) => `- ${x}`).join('\n') : '- 工作台企业系统演示数据与工业知识库'
  const acceptance = f.acceptance?.length ? f.acceptance.map((x, i) => `${i + 1}. ${x}`).join('\n') : '1. 结论必须引用工具返回的真实数据，不得编造。\n2. 涉及写入必须生成审批草案，经人工审批后执行。\n3. 关键数字由程序/工具返回，并标注数据来源。'
  return `---
name: ${key}
description: "${String(desc).replace(/"/g, '\\"')}"
author: ${author}
version: ${version}
---

# ${name}

> ${f.applicable || desc}

## 能力范围

- ${desc}
- 基于工作台企业系统只读数据与工业知识库回答，不编造数据
- 涉及写入只生成审批草案，由人工审批后执行

## 适用条件

${f.applicable || desc}

## 输入契约

${inputs}

## 输出契约

${outputs}

## 数据源与工具

${dataSources}

${tools}

## 确定性校验（验收规则）

${acceptance}

## 回滚

${f.rollback || '审批前可撤回；写回失败按幂等键核实，不重复提交；所有操作保留审计链。'}
`
}

function sanitizeSkillDraft(db, raw = {}, actor = null) {
  const name = str(raw.name, '自定义技能', 30)
  const key = slugKey(raw.key || raw.slug || name, slugKey(`custom-skill-${Date.now().toString(36)}`))
  const category = str(raw.category, '通用', 12)
  const description = str(raw.description, `${name}：面向工业现场的可复用技能包`, 400)
  let version = str(raw.version, 'v1.0.0', 20)
  if (!/^v/i.test(version)) version = `v${version}`
  const agentLevel = ['L1', 'L2', 'L3'].includes(raw.agentLevel || raw.agent_level) ? raw.agentLevel || raw.agent_level : 'L2'
  const inputs = asArr(raw.inputs, 8, 160)
  const outputs = asArr(raw.outputs, 8, 160)
  const dataSources = asArr(raw.dataSources || raw.data_sources, 10, 160)
  const tools = asArr(raw.tools, 10, 160)
  const acceptance = asArr(raw.acceptance, 8, 220)
  const tags = asArr(raw.tags, 8, 24)
  const base = {
    name,
    key,
    category,
    icon: str(raw.icon, 'ExperimentOutlined', 40),
    description,
    version,
    owner: str(raw.owner, actor?.name || '数智江海·工业工作台', 30),
    agentLevel,
    applicable: str(raw.applicable, description, 300),
    inputs: inputs.length ? inputs : ['问题描述（必填）', '对象/设备/批次/订单（可选）'],
    outputs: outputs.length ? outputs : ['结构化分析结论', '证据与数据来源', '建议动作（写操作生成审批草案）'],
    dataSources: dataSources.length ? dataSources : ['工作台企业系统只读数据（MES / ERP / QMS / CMMS 等）', '工业知识库现行条款'],
    tools: tools.length ? tools : ['list_systems / read_all_systems', 'query_resource / get_series', 'search_knowledge'],
    acceptance: acceptance.length ? acceptance : ['结论必须引用工具返回的真实数据，不得编造', '关键数字由程序/工具计算并标注来源', '涉及写入须生成审批草案并经人工审批'],
    rollback: str(raw.rollback, '审批前可撤回；写回失败按幂等键核实，不重复提交；保留审计链。', 300),
    tags: tags.length ? tags : [category]
  }
  const mdRaw = String(raw.skillMd || raw.skill_md || '').trim()
  base.skillMd = mdRaw.length > 20 ? mdRaw.slice(0, 12000) : buildSkillMd(base)
  return base
}

function fallbackSkillDraft(db, messages, current, actor) {
  const userText = Array.isArray(messages) ? messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n') : ''
  let category = '通用'
  let level = 'L2'
  const rules = [
    ['设备', /设备|振动|检修|点检|润滑|轴承|故障/, 'L2'],
    ['质量', /质量|8D|缺陷|裂纹|SPC|检验|追溯/, 'L2'],
    ['工艺', /工艺|SOP|规程|参数|冷却|烧结温度/, 'L1'],
    ['安全', /安全|煤气|动火|受限空间|培训|考核/, 'L1'],
    ['能耗', /能耗|节能|用电|空压/, 'L2'],
    ['供应链', /齐套|跟单|缺料|采购|库存/, 'L2'],
    ['研发', /设计|图纸|BOM|ECO|变更/, 'L2']
  ]
  for (const [cat, re, lv] of rules) if (re.test(userText)) { category = cat; level = lv; break }
  let name = current?.name || ''
  const nm = userText.match(/(?:叫|名为|名称(?:是|为)?|创建(?:一个|一套)?)[“"「]?([^，。,\n]{2,18})/)?.[1]?.trim()
  if (nm && nm.length <= 16) name = nm.replace(/(技能包|技能|助手)$/, '') + (/技能/.test(nm) ? '' : '技能')
  if (!name) name = `${category === '通用' ? '跨系统分析' : category}作业技能`
  const base = {
    name,
    key: current?.key || slugKey(`${category === '通用' ? 'cross-system' : category}`, `custom-skill-${Date.now().toString(36)}`),
    category,
    description: current?.description || (userText.slice(0, 220) || `${name}：可复用的工业技能包`),
    version: current?.version || 'v1.0.0',
    owner: actor?.name || '数智江海·工业工作台',
    agentLevel: current?.agentLevel || level,
    applicable: current?.applicable || userText.slice(0, 180) || category,
    inputs: current?.inputs?.length ? current.inputs : ['问题描述（必填）', '对象/设备/批次/订单（可选）'],
    outputs: current?.outputs?.length ? current.outputs : ['结构化分析结论', '证据与数据来源', '建议动作（写操作生成审批草案）'],
    dataSources: current?.dataSources?.length ? current.dataSources : ['工作台企业系统只读数据', '工业知识库现行条款'],
    tools: current?.tools?.length ? current.tools : ['list_systems / read_all_systems', 'query_resource', 'search_knowledge'],
    acceptance: current?.acceptance?.length ? current.acceptance : ['结论必须引用工具返回的真实数据，不得编造', '关键数字由程序/工具计算并标注来源', '涉及写入须生成审批草案并经人工审批'],
    rollback: current?.rollback || '审批前可撤回；写回失败按幂等键核实，不重复提交；保留审计链。',
    tags: current?.tags?.length ? current.tags : [category]
  }
  base.skillMd = current?.skillMd || buildSkillMd(base)
  return { reply: `已根据你的描述生成技能包草稿「${base.name}」（${base.category} · ${base.agentLevel}），包含 SKILL.md、输入输出契约与验收规则；你可以继续调整，确认后点击「保存并上架」或「保存为草稿」。`, draft: sanitizeSkillDraft(db, base, actor) }
}

export async function draftSkill(db, { messages = [], current = null, actor = null, fetchImpl = null } = {}) {
  const skills = rows(db, 'SELECT key, name, category FROM skills ORDER BY rowid ASC')
  const system = `你是「数智江海·工业工作台」的技能（Skill）创建助手，需要根据多轮对话帮用户设计或修改一个工业技能包（SKILL.md）。
工作台技能包格式（与晓伴技能包同构）：YAML front-matter（name / description / author / version）+ Markdown 正文（# 名称、> 用法示例、## 能力范围、## 输入契约、## 输出契约、## 确定性校验（验收规则）、## 回滚）。
技能可使用的只读系统工具：list_systems、read_all_systems、system_overview、query_resource、get_series、list_dispatch_scenarios、run_dispatch_scenario、search_knowledge（可读取 11 套企业系统：MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS 与工业知识库）。
现有技能参考（避免重复，可在其基础上设计新技能）：${skills.map((s) => `${s.key}（${s.name}，${s.category}）`).join('；')}。
技能分类建议：设备 / 质量 / 工艺 / 生产 / 安全 / 能耗 / 供应链 / 研发 / 通用；agentLevel 为 L1（辅助）| L2（分析）| L3（受控闭环，写操作必须审批）。

当前草稿（JSON，请在此基础上修改；为空表示新建）：
${JSON.stringify(current || {})}

输出要求：只输出一个严格 JSON 对象：
{"reply":"给用户的中文简短回复（说明设计/修改要点，提示可继续调整或保存）","skill":{"key":"英文短横线唯一标识（如 bearing-lubrication）","name":"中文技能名（≤20字）","category":"设备|质量|工艺|生产|安全|能耗|供应链|研发|通用","icon":"AntDesign图标名或留空","description":"技能作用（1-2句）","version":"v1.0.0","owner":"Owner 姓名或部门","agentLevel":"L1|L2|L3","applicable":"适用条件与触发场景","inputs":["输入字段/说明"],"outputs":["输出契约"],"dataSources":["数据来源"],"tools":["使用工具/步骤"],"acceptance":["可执行验收规则"],"rollback":"回滚方案","tags":["标签"],"skillMd":"完整的 SKILL.md 文本（含 YAML front-matter 与各章节，使用中文）"}}
如果用户只是要求调整，请尽量保留当前草稿中未被要求修改的字段。`
  const conv = normalizeConv(messages)
  const reqMessages = [{ role: 'system', content: system }, ...conv]
  if (!reqMessages.length || reqMessages[reqMessages.length - 1].role !== 'user') reqMessages.push({ role: 'user', content: '请根据以上对话输出技能包 JSON。' })
  try {
    const llm = await callDraftLlm({ system: system, messages: reqMessages, fetchImpl, db })
    if (llm?.parsed) {
      const draft = sanitizeSkillDraft(db, { ...(current || {}), ...(llm.parsed.skill || llm.parsed.draft || {}) }, actor)
      const reply = str(llm.parsed.reply, `已生成技能包「${draft.name}」，你可以继续调整或点击保存/上架。`, 400)
      return { draft, reply, provider: llm.provider, model: llm.model, usedFallback: false }
    }
  } catch (e) {
    const fb = fallbackSkillDraft(db, messages, current, actor)
    return { ...fb, provider: 'local', model: null, usedFallback: true, fallbackReason: e?.message || String(e) }
  }
  const fb = fallbackSkillDraft(db, messages, current, actor)
  return { ...fb, provider: 'local', model: null, usedFallback: true }
}

function extractSection(body, names) {
  const lines = String(body || '').split('\n')
  for (const name of names) {
    for (let i = 0; i < lines.length; i++) {
      if (!/^##\s/.test(lines[i]) || !lines[i].includes(name)) continue
      const items = []
      let j = i + 1
      while (j < lines.length && !/^##\s/.test(lines[j])) {
        const l = lines[j].trim()
        if (l && !/^```/.test(l) && !/^>/.test(l)) {
          if (/^\|/.test(l)) {
            if (!/^\|[\s:|-]+\|?\s*$/.test(l)) {
              const first = l.replace(/^\|/, '').split('|')[0].replace(/`/g, '').trim()
              if (first && !/^(字段|参数|项目|名称|field)$/i.test(first)) items.push(first)
            }
          } else {
            const clean = l.replace(/^[-*]\s+/, '').replace(/^\d+[.、]\s+/, '').trim()
            if (clean && clean !== '---') items.push(clean)
          }
        }
        j++
      }
      if (items.length) return items.slice(0, 10)
    }
  }
  return []
}

function guessCategory(text) {
  const s = String(text || '')
  if (/设备|振动|检修|点检|润滑|轴承|故障/.test(s)) return '设备'
  if (/质量|8D|缺陷|裂纹|SPC|检验|追溯/.test(s)) return '质量'
  if (/工艺|SOP|规程|参数|冷却|烧结温度/.test(s)) return '工艺'
  if (/安全|煤气|动火|受限空间|培训|考核/.test(s)) return '安全'
  if (/能耗|节能|用电|空压/.test(s)) return '能耗'
  if (/齐套|跟单|缺料|采购|供应|库存/.test(s)) return '供应链'
  if (/设计|图纸|BOM|ECO|研发|变更/.test(s)) return '研发'
  return '通用'
}

// 解析导入的 SKILL.md / 技能 JSON（支持 YAML front-matter 或 JSON 定义）
export function parseSkillImport(content, { filename = '', actor = null } = {}) {
  const text = String(content || '').trim()
  if (text.length < 20) {
    const err = new Error('技能内容过短，请粘贴完整的 SKILL.md 或 JSON 技能定义')
    err.status = 400
    throw err
  }
  if (text.startsWith('{')) {
    let data = null
    try { data = JSON.parse(text) } catch { data = null }
    if (!data || typeof data !== 'object') {
      const err = new Error('JSON 技能定义解析失败，请检查格式')
      err.status = 400
      throw err
    }
    const raw = data.skill && typeof data.skill === 'object' ? data.skill : data
    const meta = {
      key: raw.key || raw.name,
      name: raw.name || raw.key || filename.replace(/\.[^.]+$/, '') || '导入技能',
      category: raw.category || '通用',
      icon: raw.icon || 'ExperimentOutlined',
      description: raw.description || '',
      version: raw.version || 'v1.0.0',
      owner: raw.owner || actor?.name || '导入',
      agentLevel: raw.agentLevel || raw.agent_level || 'L2',
      applicable: raw.applicable || raw.description || '',
      inputs: raw.inputs || [],
      outputs: raw.outputs || [],
      dataSources: raw.dataSources || raw.data_sources || [],
      tools: raw.tools || [],
      acceptance: raw.acceptance || [],
      rollback: raw.rollback || '',
      tags: raw.tags || [],
      skillMd: raw.skillMd || raw.skill_md || ''
    }
    return sanitizeSkillDraft(null, meta, actor)
  }
  let meta = {}
  let body = text
  const fm = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/)
  if (fm) {
    body = fm[2]
    for (const line of fm[1].split('\n')) {
      const idx = line.indexOf(':')
      if (idx <= 0) continue
      const k = line.slice(0, idx).trim()
      const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '')
      meta[k] = v
    }
  }
  const titleHit = body.match(/^#\s+(.+)$/m)
  const key = slugKey(meta.key || meta.name || filename.replace(/\.[^.]+$/, '') || titleHit?.[1] || 'imported-skill', 'imported-skill')
  const name = (titleHit?.[1] || meta.name || key).trim().slice(0, 30)
  const firstPara = (body.match(/^>\s*(.+)$/m)?.[1] || body.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#') && !l.startsWith('---') && !l.startsWith('>')) || '').slice(0, 220)
  const description = String(meta.description || firstPara || `${name}（导入技能）`).slice(0, 400)
  const category = meta.category || guessCategory(`${name} ${description} ${body}`)
  const tags = meta.tags ? String(meta.tags).split(/[,，]/).map((x) => x.trim()).filter(Boolean) : [category]
  const acceptance = extractSection(body, ['验收规则', '确定性校验', '验收'])
  const raw = {
    key,
    name,
    category,
    icon: meta.icon || 'ExperimentOutlined',
    description,
    version: meta.version || 'v1.0.0',
    owner: meta.author || meta.owner || actor?.name || '导入',
    agentLevel: meta.agent_level || meta.agentLevel || 'L2',
    applicable: meta.applicable || description,
    inputs: extractSection(body, ['输入契约', '输入']),
    outputs: extractSection(body, ['输出契约', '输出']),
    dataSources: extractSection(body, ['数据源', '数据来源']),
    tools: extractSection(body, ['工具', '脚本']),
    acceptance,
    rollback: extractSection(body, ['回滚', '回滚方案']).join('；'),
    tags,
    skillMd: text
  }
  return sanitizeSkillDraft(null, raw, actor)
}

// ================= 创建 / 更新 / 上架 =================

export function createAgentRecord(db, { input = {}, actor }) {
  const now = nowIso()
  const clean = sanitizeAgentDraft(db, input, actor)
  const name = clean.name
  const customRows = rows(db, "SELECT code FROM agents WHERE code LIKE 'AG-CUSTOM-%'").map((r) => Number(String(r.code).split('-').pop()) || 0)
  const code = `AG-CUSTOM-${String(Math.max(0, ...customRows) + 1).padStart(2, '0')}`
  const id = uid('agc')
  const status = ['草稿', '已上线', '已下线'].includes(input.status) ? input.status : '已上线'
  const ts = now
  db.prepare(
    `INSERT INTO agents (id, code, name, level, scenario_key, model_code, skills_json, description, status, metrics_json, workflow_json,
      tagline, avatar_color, system_prompt, opening_message, suggestions_json, creator_id, creator_name, source, created_at, updated_at, published_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id, code, name, clean.level, clean.scenarioKey || null, clean.modelCode, JSON.stringify(clean.skills), clean.description, status,
    JSON.stringify({ runs: 0, accuracy: 0, citationPrecision: 0 }), JSON.stringify(clean.workflow),
    clean.tagline, clean.avatarColor, clean.systemPrompt, clean.openingMessage, JSON.stringify(clean.suggestions),
    actor?.id || null, actor?.name || '数智江海·工业工作台', input.source || '对话创建', ts, ts, status === '已上线' ? ts : null
  )
  appendAudit(db, {
    actor: actor || { id: 'system', name: '系统', role: 'system' }, action: 'agent.create', targetType: 'agent', targetId: id,
    detail: { code, name, level: clean.level, scenarioKey: clean.scenarioKey || null, skills: clean.skills, status, source: input.source || '对话创建' }
  })
  return hydrateAgent(one(db, 'SELECT * FROM agents WHERE id = ?', id))
}

export function updateAgentRecord(db, id, patch = {}, actor) {
  const row = one(db, 'SELECT * FROM agents WHERE id = ? OR code = ?', id, id)
  if (!row) {
    const err = new Error('智能体不存在')
    err.status = 404
    throw err
  }
  const isElevated = Boolean(actor && ['itot', 'admin'].includes(actor.role))
  if (row.source === '内置' && !isElevated) {
    const err = new Error('内置智能体仅 IT/OT 或超级管理员可修改')
    err.status = 403
    throw err
  }
  if (row.source !== '内置' && !isElevated && row.creator_id && actor?.id !== row.creator_id) {
    const err = new Error('仅创建者或管理员可修改该智能体')
    err.status = 403
    throw err
  }
  if (patch.status !== undefined && !['草稿', '已上线', '已下线'].includes(String(patch.status))) {
    const err = new Error('智能体状态必须为 草稿 / 已上线 / 已下线')
    err.status = 400
    throw err
  }
  const base = hydrateAgent(row)
  const merged = {
    name: patch.name !== undefined ? patch.name : base.name,
    tagline: patch.tagline !== undefined ? patch.tagline : base.tagline,
    description: patch.description !== undefined ? patch.description : base.description,
    level: patch.level !== undefined ? patch.level : base.level,
    scenarioKey: patch.scenarioKey !== undefined ? patch.scenarioKey : base.scenarioKey,
    modelCode: patch.modelCode !== undefined ? patch.modelCode : base.modelCode,
    skills: patch.skills !== undefined ? patch.skills : base.skills,
    systemPrompt: patch.systemPrompt !== undefined ? patch.systemPrompt : base.systemPrompt,
    openingMessage: patch.openingMessage !== undefined ? patch.openingMessage : base.openingMessage,
    suggestions: patch.suggestions !== undefined ? patch.suggestions : base.suggestions,
    workflow: patch.workflow !== undefined ? patch.workflow : base.workflow,
    avatarColor: patch.avatarColor !== undefined ? patch.avatarColor : base.avatarColor
  }
  const clean = sanitizeAgentDraft(db, merged, actor)
  const status = patch.status !== undefined ? String(patch.status) : (base.status || '已上线')
  const now = nowIso()
  db.prepare(
    `UPDATE agents SET name = ?, level = ?, scenario_key = ?, model_code = ?, skills_json = ?, description = ?, status = ?,
      workflow_json = ?, tagline = ?, avatar_color = ?, system_prompt = ?, opening_message = ?, suggestions_json = ?,
      published_at = CASE WHEN ? = '已上线' THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?`
  ).run(
    clean.name, clean.level, clean.scenarioKey || null, clean.modelCode, JSON.stringify(clean.skills), clean.description, status,
    JSON.stringify(clean.workflow), clean.tagline, clean.avatarColor, clean.systemPrompt, clean.openingMessage, JSON.stringify(clean.suggestions),
    status, now, now, row.id
  )
  appendAudit(db, {
    actor: actor || { id: 'system', name: '系统', role: 'system' }, action: 'agent.update', targetType: 'agent', targetId: row.id,
    detail: { code: row.code, status, level: clean.level, scenarioKey: clean.scenarioKey || null }
  })
  return hydrateAgent(one(db, 'SELECT * FROM agents WHERE id = ?', row.id))
}

export function createSkillRecord(db, { input = {}, actor, source = '对话创建', auditAction = 'skill.create' }) {
  const clean = sanitizeSkillDraft(db, input, actor)
  let key = clean.key
  let suffix = 2
  while (one(db, 'SELECT id FROM skills WHERE key = ?', key)) {
    key = `${clean.key}-${suffix}`
    suffix++
  }
  let id = `skill_${key.replace(/[^a-z0-9]+/g, '_')}`
  let idSuffix = 2
  while (one(db, 'SELECT id FROM skills WHERE id = ?', id)) {
    id = `skill_${key.replace(/[^a-z0-9]+/g, '_')}_${idSuffix}`
    idSuffix++
  }
  const status = input.status === '已上架' ? '已上架' : '未上架'
  const lifecycle = status === '已上架' ? '已发布' : (input.lifecycle && ['草稿', '测试中', '已发布'].includes(input.lifecycle) ? input.lifecycle : '草稿')
  const now = nowIso()
  let skillMd = clean.skillMd && clean.skillMd.includes('name:') ? clean.skillMd : buildSkillMd(clean)
  if (key !== clean.key && /^---\s*\n[\s\S]*?\nname:\s*.*$/m.test(skillMd)) {
    skillMd = skillMd.replace(/^(---\s*\n[\s\S]*?\nname:\s*).*$/m, `$1${key}`)
  }
  db.prepare(
    `INSERT INTO skills (id, key, name, category, icon, description, version, owner, agent_level, lifecycle, applicable,
      inputs_json, outputs_json, data_sources_json, tools_json, acceptance_json, rollback, stats_json, skill_md,
      status, source, tags_json, author_id, published_at, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id, key, clean.name, clean.category, clean.icon, clean.description, clean.version, clean.owner, clean.agentLevel, lifecycle, clean.applicable,
    JSON.stringify(clean.inputs), JSON.stringify(clean.outputs), JSON.stringify(clean.dataSources), JSON.stringify(clean.tools), JSON.stringify(clean.acceptance),
    clean.rollback, JSON.stringify({ runs: 0, acceptanceRate: 0, avgMinutes: 0, costPerTask: 0 }), skillMd,
    status, source, JSON.stringify(clean.tags), actor?.id || null, status === '已上架' ? now : null, now, now
  )
  appendAudit(db, {
    actor: actor || { id: 'system', name: '系统', role: 'system' }, action: auditAction, targetType: 'skill', targetId: id,
    detail: { key, name: clean.name, category: clean.category, status, source, version: clean.version }
  })
  return hydrateSkill(one(db, 'SELECT * FROM skills WHERE id = ?', id))
}

export function publishSkillRecord(db, id, actor, publish = true) {
  const row = one(db, 'SELECT * FROM skills WHERE id = ? OR key = ?', id, id)
  if (!row) {
    const err = new Error('技能不存在')
    err.status = 404
    throw err
  }
  const isElevated = Boolean(actor && ['itot', 'admin'].includes(actor.role))
  if (row.source === '内置' && !isElevated) {
    const err = new Error('内置技能仅 IT/OT 或超级管理员可上架/下架')
    err.status = 403
    throw err
  }
  if (row.source !== '内置' && !isElevated && row.author_id && actor?.id !== row.author_id) {
    const err = new Error('仅创建者或管理员可上架/下架该技能')
    err.status = 403
    throw err
  }
  const now = nowIso()
  if (publish) {
    db.prepare("UPDATE skills SET status = '已上架', lifecycle = '已发布', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?").run(now, now, row.id)
  } else {
    db.prepare("UPDATE skills SET status = '已下架', updated_at = ? WHERE id = ?").run(now, row.id)
  }
  appendAudit(db, {
    actor: actor || { id: 'system', name: '系统', role: 'system' }, action: publish ? 'skill.publish' : 'skill.unpublish', targetType: 'skill', targetId: row.id,
    detail: { key: row.key, name: row.name, status: publish ? '已上架' : '已下架' }
  })
  return hydrateSkill(one(db, 'SELECT * FROM skills WHERE id = ?', row.id))
}

export function skillOptionsForCreation(db) {
  return rows(db, 'SELECT id, key, name, category, description, status FROM skills ORDER BY rowid ASC').map((s) => ({
    id: s.id, key: s.key, name: s.name, category: s.category, description: s.description, status: s.status || '已上架'
  }))
}
