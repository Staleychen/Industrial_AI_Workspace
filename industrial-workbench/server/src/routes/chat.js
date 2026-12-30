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
    const session = createChatSession(db, {
      userId: actor.id,
      title: req.body?.title || '新对话',
      scenarioHint: req.body?.scenarioHint || null,
      agentId: req.body?.agentId || null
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
      const content = String(req.body?.content || '').trim()
      if (!content) return res.status(400).json({ error: '消息内容不能为空' })
      const result = await handleChatMessage(db, {
        sessionId: req.params.id,
        userId: actor.id,
        content,
        forcedScenario: req.body?.scenarioKey || 'auto',
        modelCode: req.body?.modelCode || 'auto'
      })
      res.status(201).json(result)
    })
  )

  return r
}
