import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, rows, one } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { verifyAuditChain } from '../server/src/services/audit.js'
import {
  detectScenario,
  createChatSession,
  listChatSessions,
  getChatSession,
  handleChatMessage,
  deleteChatSession
} from '../server/src/services/chatService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  return db
}

test('对话场景识别：自然语言路由到正确场景', () => {
  assert.equal(detectScenario('诊断 M-101 振动升高并生成工单草案').scenarioKey, 'equipment')
  assert.equal(detectScenario('分析批次 B20261218 烧结裂纹并生成 8D 报告').scenarioKey, 'quality')
  assert.equal(detectScenario('烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？').scenarioKey, 'sop')
  assert.equal(detectScenario('生成今天的班前会摘要和交接班重点').scenarioKey, 'shift')
  assert.equal(detectScenario('进入高炉煤气区域作业有什么安全要求？').scenarioKey, 'safety')
  assert.equal(detectScenario('出一套 5 题安全考核题').scenarioKey, 'safety')
  assert.equal(detectScenario('分析近 10 天能耗异常并给出节能建议').scenarioKey, 'energy')
  assert.equal(detectScenario('检查本周订单齐套风险').scenarioKey, 'kitting')
  assert.equal(detectScenario('检索 M-101 主轴承装配图纸并做变更影响分析').scenarioKey, 'design')
  assert.equal(detectScenario('随便聊聊', 'quality').scenarioKey, 'quality')
  assert.equal(detectScenario('今天天气怎么样'), null)
})

test('对话闭环：设备诊断 → 创建任务/交付物/待审批 + 多轮继承上下文', async () => {
  const db = seededDb()
  const user = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const session = createChatSession(db, { userId: user.id })
  assert.equal(session.title, '新对话')

  const first = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '诊断 M-101 振动升高并生成工单草案' })
  assert.equal(first.messages.length, 2)
  const [userMsg, assistant] = first.messages
  assert.equal(userMsg.role, 'user')
  assert.equal(assistant.role, 'assistant')
  assert.equal(assistant.scenarioKey, 'equipment')
  assert.match(assistant.content, /已识别为「设备点检与检修」场景/)
  assert.match(assistant.content, /轴承磨损 \/ 润滑不良/)
  assert.ok(assistant.steps.length >= 4)
  assert.ok(assistant.citations.length >= 1)
  assert.ok(assistant.artifacts.length >= 2)
  assert.equal(assistant.artifacts.some((a) => a.type === 'diagnosis_report'), true)
  assert.equal(assistant.artifacts.some((a) => a.type === 'work_order_draft'), true)
  assert.ok(assistant.approval && assistant.approval.status === 'pending')
  assert.ok(assistant.task && assistant.task.code.startsWith('T-'))
  assert.equal(assistant.meta.intentType, 'scenario')
  assert.equal(assistant.meta.approvalCode, assistant.approval.code)
  assert.match(first.session.title, /诊断/)
  const tasksAfterFirst = rows(db, 'SELECT * FROM tasks').length
  assert.equal(tasksAfterFirst, 7)

  const second = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '再生成一份工单草案' })
  const a2 = second.messages[second.messages.length - 1]
  assert.equal(a2.scenarioKey, 'equipment')
  assert.match(a2.meta.object['设备'], /M-101/)
  assert.equal(rows(db, 'SELECT * FROM tasks').length, 8)

  const list = listChatSessions(db, user.id)
  assert.equal(list.length, 1)
  assert.equal(list[0].messageCount, 4)
  const detail = getChatSession(db, session.id, user.id)
  assert.equal(detail.messages.length, 4)
})

test('对话查询意图：帮助、待办、任务、报警与知识库兜底', async () => {
  const db = seededDb()
  const user = one(db, 'SELECT * FROM users WHERE id = ?', 'u_itot')
  const session = createChatSession(db, { userId: user.id })
  const help = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '你能做什么？' })
  const helpMsg = help.messages[help.messages.length - 1]
  assert.equal(helpMsg.meta.intentType, 'help')
  assert.equal(helpMsg.taskId, null)
  assert.match(helpMsg.content, /设备点检与检修|设备/)

  const pending = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '我的待办审批有哪些？' })
  const pendingMsg = pending.messages[pending.messages.length - 1]
  assert.equal(pendingMsg.meta.kind, 'approvals')
  assert.match(pendingMsg.content, /没有由你审批的待办事项|职责分离/)
  // 具备审批权限的厂长可看到可审批待办
  const manager = one(db, "SELECT * FROM users WHERE id = 'u_manager'")
  const managerSession = createChatSession(db, { userId: manager.id })
  const pendingM = await handleChatMessage(db, { sessionId: managerSession.id, userId: manager.id, content: '我的待办审批有哪些？' })
  const pendingMMsg = pendingM.messages[pendingM.messages.length - 1]
  assert.equal(pendingMMsg.meta.kind, 'approvals')
  assert.match(pendingMMsg.content, /AP-20261227-001/)

  const tasks = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '我的任务列表' })
  const tasksMsg = tasks.messages[tasks.messages.length - 1]
  assert.equal(tasksMsg.meta.kind, 'tasks')
  assert.match(tasksMsg.content, /T-20261228-001/)

  const alarms = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '最近有哪些未关闭报警？' })
  assert.match(alarms.messages[alarms.messages.length - 1].content, /M101-HI-VIB-071/)

  const kb = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '一次通过率怎么计算？' })
  const kbMsg = kb.messages[kb.messages.length - 1]
  assert.equal(kbMsg.meta.intentType, 'knowledge')
  assert.ok(kbMsg.citations.length >= 1)

  const unknown = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: 'asdfghjkl zxcvbnm' })
  const unknownMsg = unknown.messages[unknown.messages.length - 1]
  assert.equal(['help', 'knowledge'].includes(unknownMsg.meta.intentType), true)
  assert.equal(rows(db, 'SELECT * FROM tasks').length, 6)
})

test('对话场景覆盖：质量 8D、SOP、安全考核、班前会、能耗、齐套、设计', async () => {
  const db = seededDb()
  const user = one(db, 'SELECT * FROM users WHERE id = ?', 'u_itot')
  const session = createChatSession(db, { userId: user.id })

  const q = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '分析批次 B20261218 烧结裂纹并生成 8D 报告' })
  const qMsg = q.messages[q.messages.length - 1]
  assert.equal(qMsg.scenarioKey, 'quality')
  assert.equal(qMsg.meta.object['批次'], 'B20261218')
  assert.equal(qMsg.artifacts.some((a) => a.type === '8d_report'), true)
  assert.match(qMsg.content, /冷却速率/)

  const sop = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？' })
  const sopMsg = sop.messages[sop.messages.length - 1]
  assert.equal(sopMsg.scenarioKey, 'sop')
  assert.equal(sopMsg.artifacts.some((a) => a.type === 'sop_card'), true)
  assert.match(sopMsg.content, /超出标准范围|超窗口|超出上限|超出标准窗口/)

  const quiz = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '出一套 5 题安全考核题' })
  const quizMsg = quiz.messages[quiz.messages.length - 1]
  assert.equal(quizMsg.scenarioKey, 'safety')
  assert.equal(quizMsg.artifacts.some((a) => a.type === 'training_quiz'), true)
  const art = one(db, 'SELECT * FROM artifacts WHERE id = ?', quizMsg.artifactIds[0])
  const content = JSON.parse(art.content_json)
  assert.equal(content.questions.length, 5)
  assert.ok(content.questions.every((x) => Array.isArray(x.options) && !('answer' in x)))

  const safety = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '进入高炉煤气区域作业有什么安全要求？' })
  const safetyMsg = safety.messages[safety.messages.length - 1]
  assert.equal(safetyMsg.scenarioKey, 'safety')
  assert.match(safetyMsg.content, /两人以上同行|空气呼吸器/)
  assert.ok(safetyMsg.citations.length >= 1)

  const shift = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '生成今天的班前会摘要和交接班重点' })
  const shiftMsg = shift.messages[shift.messages.length - 1]
  assert.equal(shiftMsg.scenarioKey, 'shift')
  assert.match(shiftMsg.content, /班前会摘要/)

  const energy = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '分析近 10 天能耗异常并给出节能建议' })
  assert.equal(energy.messages[energy.messages.length - 1].scenarioKey, 'energy')

  const kitting = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '检查本周订单齐套风险' })
  assert.equal(kitting.messages[kitting.messages.length - 1].scenarioKey, 'kitting')

  const design = await handleChatMessage(db, { sessionId: session.id, userId: user.id, content: '检索 M-101 主轴承装配图纸并做变更影响分析' })
  const designMsg = design.messages[design.messages.length - 1]
  assert.equal(designMsg.scenarioKey, 'design')
  assert.match(designMsg.content, /P2 观察储备/)

  assert.equal(verifyAuditChain(db).valid, true)
})

test('会话权限隔离与删除', async () => {
  const db = seededDb()
  const session = createChatSession(db, { userId: 'u_equip' })
  assert.throws(() => getChatSession(db, session.id, 'u_quality'), /无权访问/)
  assert.throws(() => deleteChatSession(db, session.id, 'u_quality'), /无权访问/)
  await handleChatMessage(db, { sessionId: session.id, userId: 'u_equip', content: '你好' })
  deleteChatSession(db, session.id, 'u_equip')
  assert.equal(one(db, 'SELECT COUNT(*) AS c FROM chat_messages WHERE session_id = ?', session.id).c, 0)
  assert.equal(listChatSessions(db, 'u_equip').length, 0)
})
