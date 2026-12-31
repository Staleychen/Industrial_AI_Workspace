import { one, rows, nowIso, uid, toJson } from '../db.js'
import { hydrateTask, hydrateMessage } from '../services/serialize.js'
import { appendAudit } from '../services/audit.js'
import { ROLES } from '../constants.js'

// 生产认证：身份只能由服务端会话（Cookie/Bearer）中间件注入，禁止客户端通过 header/query/body 指定
export function getActor(req) {
  return req.actor || null
}

export function userView(u) {
  if (!u) return null
  const role = ROLES.find((r) => r.key === u.role)
  let permissions = u.permissions
  if (typeof permissions === 'string') {
    try {
      permissions = JSON.parse(permissions)
    } catch {
      permissions = []
    }
  }
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    roleName: role?.name || u.role_name || u.role,
    shortRole: role?.short || u.role,
    title: u.title || '',
    dept: u.dept || '',
    siteId: u.site_id || 'site-1',
    color: u.color,
    permissions: Array.isArray(permissions) ? permissions : [],
    description: u.description || '',
    status: u.status || '启用',
    createdAt: u.created_at || null,
    updatedAt: u.updated_at || null,
    isSuperAdmin: u.role === 'admin',
    mustChangePassword: Boolean(u.must_change_password)
  }
}

// 登录页公开视图：不含权限、账号状态以外的敏感字段
export function publicUserView(u) {
  if (!u) return null
  const role = ROLES.find((r) => r.key === u.role)
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    roleName: role?.name || u.role_name || u.role,
    shortRole: role?.short || u.role,
    title: u.title || '',
    dept: u.dept || '',
    color: u.color,
    description: u.description || ''
  }
}

export function actorFromUser(user) {
  if (!user) return { id: 'system', name: '系统', role: 'system', permissions: [] }
  let permissions = user.permissions
  if (typeof permissions === 'string') {
    try {
      permissions = JSON.parse(permissions)
    } catch {
      permissions = []
    }
  }
  return { id: user.id, name: user.name, role: user.role, role_name: user.role_name, permissions: Array.isArray(permissions) ? permissions : [] }
}

export function asyncRoute(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

const SCENARIO_DEFAULTS = {
  equipment: { title: '设备诊断与检修方案', priority: 'P1', level: 'L2', goal: '分析设备异常测点，给出根因假设、维修方案与工单草案。', acceptance: '根因准确率 ≥85%；引用正确率 ≥90%；结论附测点快照与人工复核点', skillKey: 'skill_equipment_diag', constraints: ['只读设备数据，禁止自动下发参数', '工单草案须审批后写回 CMMS', '结果附证据与人工复核点'], knowledge: ['M-101 设备手册 v3.2', 'M-101 振动案例'] },
  quality: { title: '质量分析与 8D', priority: 'P0', level: 'L2', goal: '分析缺陷根因，生成 8D 报告草案与纠正措施清单。', acceptance: '结论附参数偏差证据；质量放行由人签；报告采纳率 ≥75%', skillKey: 'skill_quality_8d', constraints: ['结论附证据', '质量放行由人签字', '不自动修改 QMS 记录'], knowledge: ['烧结工序工艺操作规程 v2.1', 'B20260912 8D 案例', '检验规范 v1.8'] },
  sop: { title: '工艺 SOP 问答与参数核对', priority: 'P1', level: 'L1', goal: '检索现行 SOP 条款，核对参数窗口并给出步骤建议。', acceptance: '引用现行版本条款；参数比较由程序完成', skillKey: 'skill_sop', constraints: ['版本与设备匹配', '超窗口须走变更审批'], knowledge: ['烧结工序工艺操作规程 v2.1'] },
  shift: { title: '生产报表与班前会摘要', priority: 'P0', level: 'L2', goal: '汇总生产指标与异常，生成班前会摘要与交接班重点。', acceptance: '数字由程序计算并注明口径；异常清单完整', skillKey: 'skill_shift', constraints: ['数字由程序计算', '来源可查', '班组长确认后归档'], knowledge: ['制造运营指标字典 v1.0'] },
  safety: { title: '安全规程问答与考核', priority: 'P0', level: 'L1', goal: '回答安全规程问题或生成安全考核，附现行条款引用。', acceptance: '引用现行规程；组卷不下发答案', skillKey: 'skill_safety', constraints: ['引用现行规程', '不替代正式培训与作业许可'], knowledge: ['高炉区域安全作业规程 v4.0'] },
  energy: { title: '能耗分析与节能建议', priority: 'P1', level: 'L2', goal: '对比能耗基线，识别异常并给出节能措施建议。', acceptance: '偏差/节电量由程序计算；异常需按产量折算核实', skillKey: 'skill_energy', constraints: ['节能措施须能源管理员评审', '不直接控制设备'], knowledge: ['制造运营指标字典 v1.0'] },
  kitting: { title: '供应链齐套跟单', priority: 'P1', level: 'L2', goal: '检查订单齐套情况，输出缺口、风险与跟单建议。', acceptance: '缺口/延误由程序计算；交期以采购回执为准', skillKey: 'skill_kitting', constraints: ['替代料与交期调整须人工确认'], knowledge: ['制造运营指标字典 v1.0'] },
  design: { title: '研发设计检索与变更影响分析', priority: 'P2', level: 'L1', goal: '检索图纸/标准并生成变更影响分析草稿（P2 观察储备）。', acceptance: '变更须按 PLM 流程审批', skillKey: 'skill_design', constraints: ['不替代设计校核与评审'], knowledge: ['M-101 磨机装配图 v3.2'] }
}

export function createTaskRecord(db, input = {}, actor) {
  const scenarioKey = input && typeof input === 'object' && typeof input.scenarioKey === 'string' && input.scenarioKey ? input.scenarioKey : 'equipment'
  if (!Object.prototype.hasOwnProperty.call(SCENARIO_DEFAULTS, scenarioKey)) {
    const err = new Error(`未知场景：${scenarioKey}`)
    err.status = 400
    throw err
  }
  const safeInput = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const def = SCENARIO_DEFAULTS[scenarioKey]
  const pickStr = (v, fallback, max = 400) => {
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, max)
    if (typeof v === 'number' && Number.isFinite(v)) return String(v).slice(0, max)
    return fallback
  }
  const title = pickStr(safeInput.title, def.title, 200)
  const normalizeList = (v, fallback) => {
    if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean)
    if (typeof v === 'string') return v.split(/[;；\n]/).map((x) => x.trim()).filter(Boolean)
    return fallback
  }
  const constraintsList = normalizeList(safeInput.constraints, def.constraints)
  const nowTs = nowIso()
  const id = uid('task')
  const dateStr = nowTs.slice(0, 10).replace(/-/g, '')
  const existingCodes = rows(db, 'SELECT code FROM tasks WHERE code LIKE ?', `T-${dateStr}-%`).map((x) => Number(String(x.code).split('-')[2]) || 0)
  const nextSeq = Math.max(0, ...existingCodes) + 1
  const code = `T-${dateStr}-${String(nextSeq).padStart(3, '0')}`
  const siteId = pickStr(safeInput.siteId, actor?.site_id || 'site-1', 64)
  const object = safeInput.object && typeof safeInput.object === 'object' && !Array.isArray(safeInput.object) ? safeInput.object : {}
  const row = {
    id,
    code,
    title,
    scenario_key: scenarioKey,
    user_id: actor?.id || 'u_itot',
    role: actor?.role || 'itot',
    site_id: siteId,
    object_json: toJson(object),
    goal: pickStr(safeInput.goal, def.goal, 1000),
    priority: ['P0', 'P1', 'P2'].includes(safeInput.priority) ? safeInput.priority : def.priority,
    constraints_json: toJson(constraintsList),
    resources_json: toJson(
      safeInput.resources && typeof safeInput.resources === 'object' && !Array.isArray(safeInput.resources)
        ? safeInput.resources
        : {
            知识范围: def.knowledge,
            技能: [one(db, 'SELECT name FROM skills WHERE id = ?', def.skillKey)?.name || scenarioKey],
            模型: pickStr(safeInput.modelCode, 'auto', 80),
            可调用系统: ['SCADA（只读）', '时序数据库（只读）']
          }
    ),
    responsibility_json: toJson(
      safeInput.responsibility && typeof safeInput.responsibility === 'object' && !Array.isArray(safeInput.responsibility)
        ? safeInput.responsibility
        : {
            发起人: actor?.name || '系统',
            审批人: { equipment: '设备主管', quality: '质量经理', sop: '工艺主管', safety: 'EHS', shift: '班组长', energy: '能源管理员', kitting: '计划主管', design: '技术中心' }[scenarioKey] || '部门主管',
            交付物: '报告 / 表单 / 看板',
            时限: pickStr(safeInput.dueAt, '48 小时内', 80)
          }
    ),
    status: 'pending',
    stage: '待执行',
    agent_level: ['L1', 'L2', 'L3'].includes(safeInput.agentLevel) ? safeInput.agentLevel : def.level,
    acceptance_criteria: pickStr(safeInput.acceptanceCriteria, def.acceptance, 600),
    result_summary: null,
    artifact_ids_json: '[]',
    model_code: typeof safeInput.modelCode === 'string' && safeInput.modelCode && safeInput.modelCode !== 'auto' ? safeInput.modelCode.slice(0, 80) : null,
    due_at: typeof safeInput.dueAt === 'string' && safeInput.dueAt ? safeInput.dueAt.slice(0, 40) : null,
    created_at: nowTs,
    updated_at: nowTs
  }
  const keys = Object.keys(row)
  db.prepare(`INSERT INTO tasks (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]))

  const firstQuestion = pickStr(safeInput.question, pickStr(safeInput.firstMessage, `请执行任务：${title}`, 1000), 1000)
  db.prepare(
    `INSERT INTO task_messages (id, task_id, role, content, steps_json, citations_json, artifact_ids_json, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(uid('msg'), id, 'user', firstQuestion, '[]', '[]', '[]', toJson({ source: 'task-create', object }), nowIso())
  db.prepare(
    `INSERT INTO task_messages (id, task_id, role, content, steps_json, citations_json, artifact_ids_json, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid('msg'), id, 'assistant',
    `任务单 ${code} 已创建。对象：${Object.entries(object).map(([k, v]) => `${k}=${v}`).join('，') || '-'}；约束：${(constraintsList.length ? constraintsList : def.constraints).join('；')}。点击“执行任务”开始执行链路：上下文装配 → 计划与技能选择 → 工具执行 → 结果校验 → 交付与审批 → 回执与复盘。`,
    '[]', '[]', '[]', toJson({ status: 'awaiting-run' }), nowIso()
  )
  appendAudit(db, { actor: actorFromUser(actor), action: 'task.create', targetType: 'task', targetId: id, detail: { code, title, scenarioKey, priority: row.priority } })
  return hydrateTask(one(db, 'SELECT * FROM tasks WHERE id = ?', id))
}

export function taskWithMeta(db, row) {
  const t = hydrateTask(row)
  const user = one(db, 'SELECT name, role_name FROM users WHERE id = ?', t.userId)
  const scenario = one(db, 'SELECT name, priority FROM scenarios WHERE key = ?', t.scenarioKey)
  return { ...t, userName: user?.name || t.userId, roleName: user?.role_name || t.role, scenarioName: scenario?.name || t.scenarioKey, scenarioPriority: scenario?.priority || 'P0' }
}

export { SCENARIO_DEFAULTS }
