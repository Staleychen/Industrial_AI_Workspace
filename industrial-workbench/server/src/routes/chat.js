import { Router } from 'express'
import { getActor, actorFromUser, asyncRoute } from './helpers.js'
import { appendAudit } from '../services/audit.js'
import {
  listChatSessions,
  createChatSession,
  getChatSession,
  renameChatSession,
  deleteChatSession,
  handleChatMessage,
  CHAT_SUGGESTIONS
} from '../services/chatService.js'

export function chatRouter(db) {
  const r = Router()

  r.get('/chat/suggestions', (req, res) => {
    res.json({ suggestions: CHAT_SUGGESTIONS })
  })

  r.get('/chat/sessions', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    res.json({ sessions: listChatSessions(db, actor.id) })
  })

  r.post('/chat/sessions', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
    const session = createChatSession(db, {
      userId: actor.id,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 100) : '新对话',
      scenarioHint: typeof body.scenarioHint === 'string' && body.scenarioHint.trim() ? body.scenarioHint.trim().slice(0, 60) : null,
      agentId: typeof body.agentId === 'string' && body.agentId.trim() ? body.agentId.trim().slice(0, 64) : null
    })
    appendAudit(db, { actor: actorFromUser(actor), action: 'chat.session.create', targetType: 'chat_session', targetId: session.id, detail: { title: session.title, agentId: session.agentId || null } })
    res.status(201).json({ session })
  })

  r.get('/chat/sessions/:id', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    res.json(getChatSession(db, req.params.id, actor.id))
  })

  r.patch('/chat/sessions/:id', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    const session = renameChatSession(db, req.params.id, actor.id, req.body?.title)
    res.json({ session })
  })

  r.delete('/chat/sessions/:id', (req, res) => {
    const actor = getActor(req, db)
    if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
    deleteChatSession(db, req.params.id, actor.id)
    appendAudit(db, { actor: actorFromUser(actor), action: 'chat.session.delete', targetType: 'chat_session', targetId: req.params.id, detail: {} })
    res.json({ ok: true })
  })

  r.post(
    '/chat/sessions/:id/messages',
    asyncRoute(async (req, res) => {
      const actor = getActor(req, db)
      if (!actor) return res.status(401).json({ error: '请先登录（选择用户）' })
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
      const content = typeof body.content === 'string' ? body.content.trim() : ''
      if (!content) return res.status(400).json({ error: '消息内容不能为空' })
      const forcedScenario = typeof body.scenarioKey === 'string' && body.scenarioKey.trim() ? body.scenarioKey.trim().slice(0, 40) : 'auto'
      const modelCode = typeof body.modelCode === 'string' && body.modelCode.trim() ? body.modelCode.trim().slice(0, 80) : 'auto'
      const result = await handleChatMessage(db, {
        sessionId: req.params.id,
        userId: actor.id,
        content,
        forcedScenario,
        modelCode
      })
      res.status(201).json(result)
    })
  )

  return r
}
