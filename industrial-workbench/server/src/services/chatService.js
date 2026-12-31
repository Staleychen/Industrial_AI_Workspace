import { rows, one, nowIso, uid, parseJson, toJson, insertRow, updateRow } from '../db.js'
import { runTask, searchClauses } from './taskEngine.js'
import { createTaskRecord } from '../routes/helpers.js'
import { listApprovals } from './approvalService.js'
import { canApproveApproval } from './permissions.js'
import { appendAudit } from './audit.js'
import { askSystems, askAgent } from './systemQaService.js'
import { routeHubIntent, listPluginCatalog } from './pluginHubService.js'

function detectSystemQaIntent(text) {
  const t = String(text || '')
  if (/(读取|查看|汇总|列出|介绍|梳理|盘点|查询|展示).{0,8}(所有|全部|各|每个|11\s*个)(企业)?系统/.test(t)) return true
  if (/(读取|查看|汇总|列出|介绍|梳理|盘点|查询|展示).{0,6}企业系统/.test(t)) return true
  if (/(所有|全部|各|每个|11\s*个)(企业)?系统/.test(t)) return true
  if (/(企业)?系统(数据|概况|情况|全景|清单|问答)/.test(t)) return true
  if (/跨系统.{0,4}(数据|情况|概况|问答)/.test(t)) return true
  return false
}

export const SCENARIO_NAMES = {
  equipment: '设备点检与检修',
  quality: '质量分析与 8D',
  sop: '工艺 SOP 助手',
  shift: '生产报表与班前会',
  safety: '安全培训与合规',
  energy: '能耗优化',
  kitting: '供应链齐套跟单',
  design: '研发设计辅助'
}

const TASK_STATUS_LABEL = {
  pending: '待执行',
  running: '执行中',
  awaiting_approval: '待审批',
  completed: '已完成',
  cancelled: '已取消',
  failed: '执行失败'
}

const SCENARIO_KEYWORDS = {
  equipment: ['设备', '振动', '诊断', '点检', '检修', '工单', '轴承', '磨机', 'm-101', 'm101', '测点', '润滑', '主轴承', '故障'],
  quality: ['质量', '缺陷', '8d', '客诉', '裂纹', '偏差', 'spc', '不良', '批次', 'b2026', '质检', '不合格', '根因', '客户投诉'],
  sop: ['sop', '工艺', '规程', '冷却速率', '烧结温度', '保温时间', '配碳', '工步', '操作卡', '参数窗口', '喷吹压力', '点火温度', '混合料水分', '料层厚度', '窗口', '变更', '工序'],
  shift: ['班前会', '交接班', '生产报表', '报表', '日报', 'kpi', 'oee', '产量', '停机', '昨日生产', '班组', 'fpy'],
  safety: ['安全', '煤气', '受限空间', '动火', 'loto', '挂牌上锁', '防护', '隐患', '培训', '考核', '试卷', '出题', '题目', '劳保', 'co浓度', '作业许可', '事故'],
  energy: ['能耗', '用电', '节电', '节能', '电费', '电耗', '能效'],
  kitting: ['齐套', '缺料', '物料', '供应链', '库存', '订单', '交付风险', '跟单', '采购'],
  design: ['设计', '图纸', '装配图', '变更影响', '研发', 'bom', 'plm']
}

export const CHAT_SUGGESTIONS = [
  { icon: 'tool', category: '设备', text: '诊断 M-101 振动升高并生成工单草案' },
  { icon: 'safety', category: '质量', text: '分析批次 B20261218 烧结裂纹并生成 8D 报告' },
  { icon: 'sop', category: '工艺', text: '烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？' },
  { icon: 'shift', category: '生产', text: '生成今天的班前会摘要和交接班重点' },
  { icon: 'safetyApp', category: '安全', text: '进入高炉煤气区域作业有什么安全要求？' },
  { icon: 'safetyApp', category: '安全', text: '出一套 5 题安全考核题' },
  { icon: 'energy', category: '能耗', text: '分析近 10 天能耗异常并给出节能建议' },
  { icon: 'kitting', category: '供应链', text: '检查本周订单齐套风险' },
  { icon: 'design', category: '研发', text: '检索 M-101 主轴承装配图纸并做变更影响分析' },
  { icon: 'robot', category: '帮助', text: '你能做什么？' }
]

function hydrateSession(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    scenarioHint: row.scenario_hint,
    agentId: row.agent_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function hydrateChatMessage(db, row) {
  if (!row) return null
  const artifactIds = parseJson(row.artifact_ids_json, [])
  const artifacts = artifactIds
    .map((id) => one(db, 'SELECT id, code, title, type, status, version, format FROM artifacts WHERE id = ?', id))
    .filter(Boolean)
  const task = row.task_id ? one(db, 'SELECT id, code, title, status, stage, result_summary FROM tasks WHERE id = ?', row.task_id) : null
  const approval = row.approval_id ? one(db, 'SELECT id, code, title, status, action_type, risk_level, approver_role, receipt_json FROM approvals WHERE id = ?', row.approval_id) : null
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    scenarioKey: row.scenario_key || null,
    steps: parseJson(row.steps_json, []),
    citations: parseJson(row.citations_json, []),
    artifactIds,
    artifacts,
    taskId: row.task_id || null,
    approvalId: row.approval_id || null,
    meta: parseJson(row.meta_json, {}),
    createdAt: row.created_at,
    task: task
      ? { id: task.id, code: task.code, title: task.title, status: task.status, stage: task.stage, resultSummary: task.result_summary }
      : null,
    approval: approval
      ? {
          id: approval.id,
          code: approval.code,
          title: approval.title,
          status: approval.status,
          actionType: approval.action_type,
          riskLevel: approval.risk_level,
          approverRole: approval.approver_role,
          receipt: parseJson(approval.receipt_json, null)
        }
      : null
  }
}

export function listChatSessions(db, userId) {
  const sessions = rows(db, 'SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC, rowid DESC', userId)
  const agents = Object.fromEntries(rows(db, 'SELECT id, name, avatar_color, level FROM agents').map((a) => [a.id, a]))
  return sessions.map((s) => {
    const count = one(db, 'SELECT COUNT(*) AS c FROM chat_messages WHERE session_id = ?', s.id)?.c || 0
    const last = one(db, 'SELECT role, content, created_at FROM chat_messages WHERE session_id = ? ORDER BY rowid DESC LIMIT 1', s.id)
    const agent = s.agent_id ? agents[s.agent_id] : null
    return {
      ...hydrateSession(s),
      agentName: agent?.name || null,
      agentColor: agent?.avatar_color || null,
      agentLevel: agent?.level || null,
      messageCount: count,
      preview: last ? String(last.content).replace(/\s+/g, ' ').slice(0, 80) : '',
      lastMessageAt: last?.created_at || s.updated_at
    }
  })
}

export function createChatSession(db, { userId, title = '新对话', scenarioHint = null, agentId = null }) {
  const ts = nowIso()
  const id = uid('chat')
  let agentKey = null
  if (agentId) {
    const agent = one(db, 'SELECT id, name FROM agents WHERE id = ? OR code = ?', agentId, agentId)
    if (!agent) {
      const err = new Error('智能体不存在')
      err.status = 404
      throw err
    }
    agentKey = agent.id
  }
  const row = { id, user_id: userId, title: title || '新对话', scenario_hint: scenarioHint, agent_id: agentKey, created_at: ts, updated_at: ts }
  insertRow(db, 'chat_sessions', row)
  return hydrateSession(row)
}

export function getChatSession(db, sessionId, userId) {
  const row = one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId)
  if (!row) {
    const err = new Error('会话不存在')
    err.status = 404
    throw err
  }
  if (row.user_id !== userId) {
    const err = new Error('无权访问该会话')
    err.status = 403
    throw err
  }
  const messages = rows(db, 'SELECT * FROM chat_messages WHERE session_id = ? ORDER BY rowid ASC', sessionId).map((m) => hydrateChatMessage(db, m))
  return { session: hydrateSession(row), messages }
}

export function renameChatSession(db, sessionId, userId, title) {
  const row = one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId)
  if (!row) {
    const err = new Error('会话不存在')
    err.status = 404
    throw err
  }
  if (row.user_id !== userId) {
    const err = new Error('无权访问该会话')
    err.status = 403
    throw err
  }
  const clean = String(title || '').trim().slice(0, 60) || '新对话'
  updateRow(db, 'chat_sessions', sessionId, { title: clean, updated_at: nowIso() })
  return hydrateSession(one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId))
}

export function deleteChatSession(db, sessionId, userId) {
  const row = one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId)
  if (!row) {
    const err = new Error('会话不存在')
    err.status = 404
    throw err
  }
  if (row.user_id !== userId) {
    const err = new Error('无权访问该会话')
    err.status = 403
    throw err
  }
  db.prepare('DELETE FROM chat_messages WHERE session_id = ?').run(sessionId)
  db.prepare('DELETE FROM chat_sessions WHERE id = ?').run(sessionId)
  return { ok: true }
}

export function detectScenario(text, forced = 'auto') {
  if (forced && forced !== 'auto' && SCENARIO_NAMES[forced]) return { scenarioKey: forced, score: 99, reason: 'manual', matched: [] }
  const t = String(text || '').toLowerCase()
  if (/(设计|图纸|装配图|研发|变更影响|\bbom\b|\bplm\b)/i.test(t) && !/(设备诊断|检修工单|诊断.*设备)/i.test(t)) {
    return { scenarioKey: 'design', score: 5, reason: 'design-trigger', matched: ['设计/图纸/研发'] }
  }
  let best = null
  for (const [key, words] of Object.entries(SCENARIO_KEYWORDS)) {
    let score = 0
    const matched = []
    for (const w of words) {
      if (!t.includes(w)) continue
      score += w.length >= 4 ? 2 : w.length >= 3 ? 1.5 : 1
      matched.push(w)
    }
    if (score > 0 && (!best || score > best.score)) best = { scenarioKey: key, score, reason: 'keywords', matched }
  }
  return best
}

function detectQueryIntent(text) {
  const t = String(text || '').trim()
  if (
    /^(你好|您好|hi|hello|嗨|在吗)[！!。.?\s]*$/i.test(t) ||
    /(你能做什么|你会什么|你能干什么|怎么用你|怎么使用(你|这个工作台|工作台)|使用帮助|有什么功能|功能列表|^帮助$)/i.test(t)
  ) {
    return 'help'
  }
  if (/(我的待办|待办审批|待审批|审批列表|有哪些审批|审批进度|审批情况|审批中心|待办事项)/.test(t)) return 'approvals'
  if (/(我的任务|任务列表|最近的任务|最近任务|有哪些任务|查看所有任务|列出.*任务)/.test(t)) return 'tasks'
  if (/(未关闭报警|最近报警|报警列表|当前报警|有什么报警|设备报警)/.test(t)) return 'alarms'
  if (/(最近交付物|交付物列表|最新交付物|有哪些报告|最近报告)/.test(t)) return 'artifacts'
  return null
}

function helpReply() {
  return {
    content: [
      '我可以作为工业 AI 助手，直接理解你的现场问题并完成闭环：自动识别场景技能、创建任务单、执行确定性分析，给出带证据和引用条款的结论。',
      '',
      '可以这样问我：',
      '- **设备**：诊断 M-101 振动升高并生成工单草案',
      '- **质量**：分析批次 B20261218 烧结裂纹并生成 8D 报告',
      '- **工艺**：烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？',
      '- **生产**：生成今天的班前会摘要和交接班重点',
      '- **安全**：进入高炉煤气区域作业有什么安全要求？／出一套 5 题安全考核题',
      '- **能耗**：分析近 10 天能耗异常并给出节能建议',
      '- **供应链**：检查本周订单齐套风险',
      '- **研发**：检索 M-101 主轴承装配图纸并做变更影响分析',
      '- **查询**：我的待办 / 最近报警 / 我的任务 / 最近交付物',
      '',
      '写操作不会自动执行：我只生成结构化草案并提交审批，你在「审批中心」核对并确认后，系统才会写入业务系统并返回回执。',
      '',
      '**超级智能体中枢（万物皆插件）**：也可以直接说“帮我创建一个设备点检技能并上架”“用该技能生成一个设备工程师智能体”“做一个设备点检应用，查 CMMS 工单和点检记录并挂载到工作台”，我会生成草稿，确认后自动沉淀为技能/智能体/应用插件。'
    ].join('\n')
  }
}

function approvalsReply(db, userId) {
  const actor = userId ? one(db, 'SELECT * FROM users WHERE id = ?', userId) : null
  const allPending = listApprovals(db, { status: 'pending' })
  const pending = allPending.filter((a) => canApproveApproval(actor, a))
  if (!pending.length) {
    const otherCount = allPending.length
    return {
      content: otherCount
        ? `当前没有由你审批的待办事项（系统中另有 ${otherCount} 项待审批，由其他具备权限的人员复核；职责分离规则不允许审批本人提交的申请）。可在「审批中心」查看全部待审批进度。`
        : '当前没有待审批的写操作。所有写操作都会走“建议—仿真—审批—执行—回执”流程，审批通过前不会写入业务系统。'
    }
  }
  const lines = pending.map((a, i) => {
    const req = a.requestedBy ? one(db, 'SELECT name FROM users WHERE id = ?', a.requestedBy)?.name : null
    return `${i + 1}. **${a.code}** ${a.title}（动作 \`${a.actionType}\`，风险 ${a.riskLevel}，发起人 ${req || '-'}，审批角色 ${a.approverRole}）`
  })
  return {
    content: `你有权限审批的待办 ${pending.length} 项：\n\n${lines.join('\n')}\n\n请到「审批中心」查看影响预览后确认执行；通过后会写入业务系统并返回回执。`
  }
}

function tasksReply(db, userId) {
  const mine = rows(db, 'SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT 6', userId)
  const list = mine.length ? mine : rows(db, 'SELECT * FROM tasks ORDER BY created_at DESC LIMIT 6')
  if (!list.length) return { content: '还没有任务单。直接描述你遇到的问题，我会自动创建任务单并执行。' }
  const lines = list.map((t, i) => `${i + 1}. \`${t.code}\` ${t.title}（${TASK_STATUS_LABEL[t.status] || t.status}）${t.result_summary ? ` — ${String(t.result_summary).slice(0, 48)}` : ''}`)
  return { content: `最近的任务单：\n\n${lines.join('\n')}\n\n点击左侧「任务与对话」或在任务详情查看完整执行轨迹与交付物。` }
}

function alarmsReply(db) {
  const list = rows(db, "SELECT a.*, e.code AS equipment_code FROM alarms a LEFT JOIN equipment e ON e.id = a.equipment_id WHERE a.status != '已关闭' ORDER BY a.occurred_at DESC LIMIT 6")
  if (!list.length) return { content: '当前没有未关闭的报警。' }
  const lines = list.map((a, i) => `${i + 1}. [${a.level}] **${a.equipment_code || a.equipment_id}** \`${a.code}\` ${a.message}（${a.status}）`)
  return { content: `当前未关闭报警 ${list.length} 条：\n\n${lines.join('\n')}\n\n可以对我说“诊断 M-101 振动升高”来生成设备诊断与检修建议。` }
}

function artifactsReply(db) {
  const list = rows(db, 'SELECT * FROM artifacts ORDER BY created_at DESC LIMIT 6')
  if (!list.length) return { content: '还没有交付物。执行任意场景任务后，会自动生成报告、操作卡、工单草案等交付物。' }
  const lines = list.map((a, i) => `${i + 1}. \`${a.code}\` **${a.title}**（${a.status}）`)
  return { content: `最近的交付物：\n\n${lines.join('\n')}\n\n可在「交付中心」预览、签署、归档与下载。` }
}

function findEquipmentRow(db, text) {
  const t = String(text || '').toLowerCase()
  const all = rows(db, 'SELECT * FROM equipment')
  for (const e of all) if (e.code && t.includes(String(e.code).toLowerCase())) return e
  for (const e of all) if (e.name && t.includes(String(e.name).toLowerCase())) return e
  for (const e of all) if (e.type && t.includes(String(e.type).toLowerCase())) return e
  return null
}

function resolveEquipment(db, content, prevObject) {
  const direct = findEquipmentRow(db, content)
  if (direct) return direct
  if (prevObject) {
    const previous = prevObject['设备'] || prevObject['设备编码'] || ''
    if (previous) {
      const inherited = findEquipmentRow(db, String(previous))
      if (inherited) return inherited
    }
  }
  return one(db, 'SELECT * FROM equipment WHERE code = ?', 'M-101')
}

function pickDefect(db, content, prevObject) {
  const defects = rows(db, 'SELECT * FROM quality_defects')
  const t = content.toUpperCase()
  const codeMatch = t.match(/QF-\d{8}-\d+/)
  const batchMatch = t.match(/B\d{8}/)
  let defect = null
  if (codeMatch) defect = defects.find((d) => String(d.code).toUpperCase() === codeMatch[0])
  if (!defect && batchMatch) defect = defects.find((d) => String(d.batch_no).toUpperCase() === batchMatch[0])
  if (!defect && prevObject) {
    if (prevObject['缺陷编号']) defect = defects.find((d) => d.code === prevObject['缺陷编号'])
    if (!defect && prevObject['批次']) defect = defects.find((d) => d.batch_no === prevObject['批次'])
  }
  if (!defect) defect = defects[0]
  return defect
}

function extractSopParams(db, content) {
  const result = []
  const names = new Set()
  for (const o of rows(db, 'SELECT params_json FROM sop_operations')) {
    for (const p of parseJson(o.params_json, [])) if (p && p.name) names.add(p.name)
  }
  for (const name of names) {
    if (!content.includes(name)) continue
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m = content.match(new RegExp(`${escaped}\\s*(?:为|是|=|:|：)?\\s*(-?\\d+(?:\\.\\d+)?)`))
    if (m) result.push({ name, value: Number(m[1]) })
  }
  return result
}

function buildScenarioTask(db, scenarioKey, content, prevObject = {}) {
  const prev = prevObject || {}
  const compact = String(content).replace(/\s+/g, ' ').trim()
  if (scenarioKey === 'equipment') {
    const eq = resolveEquipment(db, content, prev)
    return {
      title: `对话任务：${eq.code} ${eq.name} 诊断与检修`,
      goal: `根据对话请求定位 ${eq.code} 异常原因并给出处理建议`,
      object: { 工厂: '苏州一号工厂', 产线: eq.line, 设备: `${eq.code} ${eq.name}`, 时间窗: '近 24 小时' }
    }
  }
  if (scenarioKey === 'quality') {
    const defect = pickDefect(db, content, prev)
    return {
      title: `对话任务：${defect.batch_no} ${defect.defect_type} 质量分析与 8D`,
      goal: `分析批次 ${defect.batch_no} 的${defect.defect_type}问题并给出 8D 草案`,
      object: { 工厂: '苏州一号工厂', 产线: '烧结线', 产品: defect.product, 批次: defect.batch_no, 缺陷编号: defect.code }
    }
  }
  if (scenarioKey === 'sop') {
    const processName = ['烧结', '喷煤', '机加'].find((p) => content.includes(p)) || prev['工序'] || '烧结'
    const params = extractSopParams(db, content)
    const object = {
      工厂: '苏州一号工厂',
      产线: processName === '烧结' ? '烧结线' : processName === '机加' ? '机加一线' : '一号喷煤线',
      工序: processName,
      问题: content
    }
    if (params.length) object['实际参数'] = params
    else if (Array.isArray(prev['实际参数']) && prev['实际参数'].length) object['实际参数'] = prev['实际参数']
    return { title: `对话任务：${compact.slice(0, 32)}`, goal: '检索现行 SOP 条款并核对工艺参数窗口', object }
  }
  if (scenarioKey === 'shift') {
    const dateMatch = content.match(/\d{4}-\d{2}-\d{2}/)
    const dateStr = dateMatch?.[0] || prev['日期'] || one(db, 'SELECT MAX(date) AS d FROM kpi_daily')?.d
    return {
      title: `对话任务：${dateStr} 班前会与交接班摘要`,
      goal: '汇总生产数据并生成班前会摘要',
      object: { 工厂: '苏州一号工厂', 日期: dateStr, 班次: '夜班 → 白班' }
    }
  }
  if (scenarioKey === 'safety') {
    const isQuiz = /(出.*题|组卷|试卷|测验|练习题|考核题|(\d+)\s*道?\s*题|出一套)/.test(content)
    if (isQuiz) {
      const numMatch = content.match(/(\d+)\s*道?\s*题/)
      const count = numMatch ? Math.max(1, Math.min(8, Number(numMatch[1]))) : 5
      return {
        title: `高炉区域安全考核（${count} 题）`,
        goal: '组卷并生成安全考核试卷',
        object: { 工厂: '苏州一号工厂', 题数: count, 类型: '考核' }
      }
    }
    return {
      title: `安全规程问答：${compact.slice(0, 40)}`,
      goal: '回答安全规程问题并附现行条款引用',
      object: { 工厂: '苏州一号工厂', 区域: '高炉区域', 问题: content }
    }
  }
  if (scenarioKey === 'energy') {
    return { title: '对话任务：能耗异常分析与节能建议', goal: '对比能耗基线并给出节能建议', object: { 工厂: '苏州一号工厂', 时间窗: '近 10 天' } }
  }
  if (scenarioKey === 'kitting') {
    return { title: '对话任务：订单齐套检查与交付风险', goal: '检查订单齐套并给出跟单建议', object: { 工厂: '苏州一号工厂', 时间窗: '本周' } }
  }
  if (scenarioKey === 'design') {
    return { title: `对话任务：${compact.slice(0, 32)}`, goal: '检索图纸/标准并生成变更影响分析草稿', object: { 工厂: '苏州一号工厂', 问题: content } }
  }
  return { title: `对话任务：${compact.slice(0, 32)}`, goal: content, object: {} }
}

function findPrevContext(db, sessionId, scenarioKey = null) {
  const row = scenarioKey
    ? one(db, "SELECT scenario_key, meta_json FROM chat_messages WHERE session_id = ? AND role = 'assistant' AND scenario_key = ? ORDER BY rowid DESC LIMIT 1", sessionId, scenarioKey)
    : one(db, "SELECT scenario_key, meta_json FROM chat_messages WHERE session_id = ? AND role = 'assistant' AND scenario_key IS NOT NULL ORDER BY rowid DESC LIMIT 1", sessionId)
  if (!row) return null
  const meta = parseJson(row.meta_json, {})
  return { scenarioKey: row.scenario_key, object: meta.object || {} }
}

function knowledgeFallback(db, content) {
  const clauses = searchClauses(db, content, { limit: 3 })
  if (clauses.length) {
    const citations = clauses.map((c) => ({
      index: c.index,
      assetId: c.assetId,
      assetTitle: c.assetTitle,
      clause: c.clause,
      section: c.section,
      snippet: c.content,
      version: c.version,
      effectiveDate: c.effectiveDate
    }))
    const body = clauses.map((c, i) => `${i + 1}. **${c.assetTitle} ${c.clause}（${c.section}）**：${c.content}`).join('\n\n')
    return {
      content: `没有匹配到具体的场景技能，已从工业知识库中检索到以下现行条款供参考：\n\n${body}\n\n你也可以直接说：“诊断 M-101 振动升高”、“生成今天的班前会摘要”，或问“你能做什么？”。`,
      citations,
      meta: { intentType: 'knowledge' }
    }
  }
  return { ...helpReply(), citations: [], meta: { intentType: 'help' } }
}

function buildSystemQaReply(qa) {
  const codeMap = Object.fromEntries((qa.systemsAll || []).map((s) => [s.id, s.code]))
  const codeOf = (sid) => codeMap[sid] || sid
  return {
    content: `已通过 **${qa.providerName} · ${qa.modelReturned || qa.model}** 读取 **${qa.systemsRead.length}/${qa.totalSystems}** 套企业系统（工具调用 ${qa.trace.length} 次，${qa.rounds} 轮）。\n\n${qa.answer}`,
    scenarioKey: null, taskId: null, approvalId: null,
    steps: qa.trace.map((t) => ({
      name: t.toolLabel || t.tool, tool: t.tool, output: `${t.summary}${t.systems?.length ? `（系统：${t.systems.map(codeOf).join(', ')}）` : ''}`, durationMs: t.durationMs
    })),
    citations: [], artifactIds: [],
    meta: {
      intentType: 'system_qa', scenarioName: '跨系统问答', provider: qa.provider, model: qa.modelReturned || qa.model, modelCode: qa.model,
      systemsRead: qa.systemsRead, totalSystems: qa.totalSystems, tokens: qa.usage?.total_tokens || 0, rounds: qa.rounds, trace: qa.trace,
      usage: qa.usage, durationMs: qa.durationMs, qaRunId: qa.id, qaCode: qa.code
    }
  }
}

async function hubCrossSystemReply(db, { text, modelCode, actor }) {
  try {
    const qa = await askSystems(db, { question: text, modelCode, actor })
    return buildSystemQaReply(qa)
  } catch (e) {
    const cat = listPluginCatalog(db, actor)
    const c = cat.counts
    return {
      content: `当前外部大模型暂不可用（${e?.message || e}），已为你返回底座插件概况：\n\n- 已接入 **${c.systems}** 套企业系统、**${c.tools}** 个中枢工具、**${c.skills}** 个技能、**${c.agents}** 个智能体、**${c.apps}** 个应用（其中 AI 生成应用 ${c.customApps} 个）。\n\n你可以用自然语言直接创建技能/智能体/应用，或描述具体场景任务（如“诊断 M-101 振动升高并生成工单草案”），中枢会调用确定性引擎执行并给出证据与审批草案。`,
      scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [],
      meta: { intentType: 'hub_fallback', scenarioName: '中枢本地兜底', error: true }
    }
  }
}

export async function handleChatMessage(db, { sessionId, userId, content, forcedScenario = 'auto', modelCode = 'auto' }) {
  const sessionRow = one(db, 'SELECT * FROM chat_sessions WHERE id = ?', sessionId)
  if (!sessionRow) {
    const err = new Error('会话不存在')
    err.status = 404
    throw err
  }
  if (sessionRow.user_id !== userId) {
    const err = new Error('无权访问该会话')
    err.status = 403
    throw err
  }
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', userId)
  if (!actor) {
    const err = new Error('用户不存在或未登录')
    err.status = 401
    throw err
  }
  const text = String(content || '').trim()
  if (!text) {
    const err = new Error('消息内容不能为空')
    err.status = 400
    throw err
  }

  const now = nowIso()
  // 智能体会话：取当前消息之前的对话历史（用于多轮上下文）
  const agentRow = sessionRow.agent_id ? one(db, 'SELECT * FROM agents WHERE id = ?', sessionRow.agent_id) : null
  const priorHistory = agentRow
    ? rows(db, 'SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY rowid ASC', sessionId)
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-8)
        .map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 1800) }))
    : []
  const userMsgId = uid('cmsg')
  insertRow(db, 'chat_messages', {
    id: userMsgId,
    session_id: sessionId,
    role: 'user',
    content: text,
    scenario_key: null,
    task_id: null,
    approval_id: null,
    steps_json: '[]',
    citations_json: '[]',
    artifact_ids_json: '[]',
    meta_json: toJson({ forcedScenario, modelCode }),
    created_at: now
  })
  const sessionPatch = { updated_at: nowIso() }
  if (!sessionRow.title || sessionRow.title === '新对话') {
    const compact = text.replace(/\s+/g, ' ')
    sessionPatch.title = compact.length > 26 ? `${compact.slice(0, 26)}…` : compact
  }
  updateRow(db, 'chat_sessions', sessionId, sessionPatch)

  let reply = null
  const queryIntent = detectQueryIntent(text)
  if (!agentRow && forcedScenario !== 'system_qa') {
    try {
      reply = await routeHubIntent(db, { text, userId, sessionId, actor })
    } catch (e) {
      reply = {
        content: `中枢处理失败：${e?.message || e}。请稍后重试，或改用具体业务描述。`,
        scenarioKey: null, taskId: null, approvalId: null, steps: [], citations: [], artifactIds: [],
        meta: { intentType: 'hub', hubAction: 'error', error: true }
      }
    }
  }
  if (!reply) {
  if (agentRow) {
    // ===== 智能体对话（按智能体人设 + 关联技能 + 只读系统工具 / 知识库） =====
    try {
      const qa = await askAgent(db, { agent: agentRow, question: text, history: priorHistory, actor, modelCode })
      const agent = qa.agent
      const codeMap = Object.fromEntries((qa.systemsAll || []).map((s) => [s.id, s.code]))
      const codeOf = (sid) => codeMap[sid] || sid
      reply = {
        content: qa.answer,
        scenarioKey: null,
        taskId: null,
        approvalId: null,
        steps: qa.trace.map((t) => ({
          name: t.toolLabel || t.tool,
          tool: t.tool,
          output: `${t.summary}${t.systems?.length ? `（系统：${t.systems.map(codeOf).join(', ')}）` : ''}`,
          durationMs: t.durationMs
        })),
        citations: [],
        artifactIds: [],
        meta: {
          intentType: 'agent',
          agentId: agent.id,
          agentCode: agent.code,
          agentName: agent.name,
          agentTagline: agent.tagline,
          agentAvatarColor: agent.avatarColor,
          scenarioName: agent.name,
          provider: qa.provider,
          model: qa.modelReturned || qa.model,
          modelCode: qa.model,
          systemsRead: qa.systemsRead,
          totalSystems: qa.totalSystems,
          tokens: qa.usage?.total_tokens || 0,
          rounds: qa.rounds,
          trace: qa.trace,
          usage: qa.usage,
          durationMs: qa.durationMs,
          qaRunId: qa.id,
          qaCode: qa.code
        }
      }
    } catch (e) {
      reply = {
        content: `智能体「${agentRow.name}」暂时无法回答：${e?.message || e}。请确认外部大模型配置（LLM_BASE_URL / LLM_API_KEY / LLM_MODEL）与网络后重试。`,
        citations: [],
        meta: { intentType: 'agent', agentId: agentRow.id, agentCode: agentRow.code, agentName: agentRow.name, scenarioName: agentRow.name, error: true }
      }
    }
  } else if (detectSystemQaIntent(text) && forcedScenario === 'auto') {
    try {
      const qa = await askSystems(db, { question: text, modelCode, actor })
      const codeMap = Object.fromEntries((qa.systemsAll || []).map((s) => [s.id, s.code]))
      const codeOf = (sid) => codeMap[sid] || sid
      reply = {
        content: `已通过 **${qa.providerName} · ${qa.modelReturned || qa.model}** 读取 **${qa.systemsRead.length}/${qa.totalSystems}** 套企业系统（工具调用 ${qa.trace.length} 次，${qa.rounds} 轮）。\n\n${qa.answer}`,
        scenarioKey: null,
        taskId: null,
        approvalId: null,
        steps: qa.trace.map((t) => ({
          name: t.toolLabel || t.tool,
          tool: t.tool,
          output: `${t.summary}${t.systems?.length ? `（系统：${t.systems.map(codeOf).join(', ')}）` : ''}`,
          durationMs: t.durationMs
        })),
        citations: [],
        artifactIds: [],
        meta: {
          intentType: 'system_qa',
          scenarioName: '跨系统问答',
          provider: qa.provider,
          model: qa.modelReturned || qa.model,
          modelCode: qa.model,
          systemsRead: qa.systemsRead,
          totalSystems: qa.totalSystems,
          tokens: qa.usage?.total_tokens || 0,
          rounds: qa.rounds,
          trace: qa.trace,
          usage: qa.usage,
          durationMs: qa.durationMs,
          qaRunId: qa.id,
          qaCode: qa.code
        }
      }
    } catch (e) {
      reply = {
        content: `跨系统系统问答调用失败：${e?.message || e}。请检查模型配置（LLM_BASE_URL / LLM_API_KEY / LLM_MODEL）或稍后重试。`,
        citations: [],
        meta: { intentType: 'system_qa', scenarioName: '跨系统问答', error: true }
      }
    }
  } else if (queryIntent) {
    if (queryIntent === 'approvals') reply = { ...approvalsReply(db, userId), citations: [], meta: { intentType: 'query', kind: 'approvals' } }
    else if (queryIntent === 'tasks') reply = { ...tasksReply(db, userId), citations: [], meta: { intentType: 'query', kind: 'tasks' } }
    else if (queryIntent === 'alarms') reply = { ...alarmsReply(db), citations: [], meta: { intentType: 'query', kind: 'alarms' } }
    else if (queryIntent === 'artifacts') reply = { ...artifactsReply(db), citations: [], meta: { intentType: 'query', kind: 'artifacts' } }
    else reply = { ...helpReply(), citations: [], meta: { intentType: 'help' } }
  } else {
    const detected = detectScenario(text, forcedScenario === 'hub' ? 'auto' : forcedScenario)
    let scenarioKey = detected?.scenarioKey || null
    let prevObject = {}
    if (scenarioKey) {
      prevObject = findPrevContext(db, sessionId, scenarioKey)?.object || {}
    } else {
      const followUp = /(继续|再|这个|它|该设备|上面|详细|展开|下一步|然后|同样|按刚才|那就)/.test(text)
      if (followUp) {
        const prevAny = findPrevContext(db, sessionId, null)
        if (prevAny) {
          scenarioKey = prevAny.scenarioKey
          prevObject = prevAny.object || {}
        }
      }
    }
    if (scenarioKey) {
      const built = buildScenarioTask(db, scenarioKey, text, prevObject)
      const task = createTaskRecord(
        db,
        {
          scenarioKey,
          title: built.title,
          goal: built.goal,
          object: built.object,
          modelCode: modelCode && modelCode !== 'auto' ? modelCode : undefined,
          firstMessage: text,
          question: text
        },
        actor
      )
      const scenarioName = SCENARIO_NAMES[scenarioKey] || scenarioKey
      try {
        const result = await runTask(db, task.id, { actor })
        const artifactIds = (result.artifacts || []).map((a) => a.id)
        const approval = result.approval || null
        reply = {
          content: `已识别为「${scenarioName}」场景，并创建任务单 \`${result.task.code}\`。\n\n${result.message.content}`,
          scenarioKey,
          taskId: result.task.id,
          approvalId: approval?.id || null,
          steps: result.message.steps || [],
          citations: result.message.citations || [],
          artifactIds,
          meta: {
            intentType: 'scenario',
            scenarioKey,
            scenarioName,
            taskId: result.task.id,
            taskCode: result.task.code,
            modelCode: result.run.modelCode,
            provider: result.run.provider,
            tokens: result.run.metrics.totalTokens,
            cost: result.cost?.total ?? null,
            durationMs: result.run.metrics.durationMs,
            confidence: result.run.metrics.confidence,
            artifactIds,
            approvalId: approval?.id || null,
            approvalCode: approval?.code || null,
            object: built.object,
            question: text
          }
        }
      } catch (e) {
        reply = {
          content: `已识别为「${scenarioName}」场景并创建任务单 \`${task.code}\`，但执行过程出现错误：${e?.message || e}。请稍后重试，或到任务详情查看执行日志。`,
          scenarioKey,
          taskId: task.id,
          approvalId: null,
          steps: [],
          citations: [],
          artifactIds: [],
          meta: { intentType: 'scenario', scenarioKey, scenarioName, taskId: task.id, taskCode: task.code, error: true, object: built.object }
        }
      }
    } else {
      if (forcedScenario === 'hub') {
        reply = await hubCrossSystemReply(db, { text, modelCode, actor })
      } else {
        reply = knowledgeFallback(db, text)
      }
    }
  }
  }

  const assistantId = uid('cmsg')
  insertRow(db, 'chat_messages', {
    id: assistantId,
    session_id: sessionId,
    role: 'assistant',
    content: reply.content,
    scenario_key: reply.scenarioKey || null,
    task_id: reply.taskId || null,
    approval_id: reply.approvalId || null,
    steps_json: toJson(reply.steps || []),
    citations_json: toJson(reply.citations || []),
    artifact_ids_json: toJson(reply.artifactIds || []),
    meta_json: toJson(reply.meta || {}),
    created_at: nowIso()
  })
  updateRow(db, 'chat_sessions', sessionId, { updated_at: nowIso() })
  appendAudit(db, {
    actor,
    action: 'chat.message',
    targetType: 'chat_session',
    targetId: sessionId,
    detail: {
      content: text.slice(0, 160),
      intentType: reply.meta?.intentType || null,
      scenarioKey: reply.scenarioKey || null,
      taskCode: reply.meta?.taskCode || null
    }
  })

  const detail = getChatSession(db, sessionId, userId)
  return { ...detail, lastUserMessageId: userMsgId, lastAssistantMessageId: assistantId }
}
