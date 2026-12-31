import { Router } from 'express'
import { getActor, asyncRoute, actorFromUser } from './helpers.js'
import {
  listPluginCatalog,
  listPendingHubDrafts,
  confirmHubDraft,
  discardHubDraft,
  appendHubFollowupMessage
} from '../services/pluginHubService.js'
import { appendAudit } from '../services/audit.js'

export function hubRouter(db) {
  const r = Router()

  // 插件目录：系统 / 工具 / 技能 / 智能体 / 应用 / 知识 / 模型 统一清单（万物皆插件）
  const catalogHandler = (req, res) => {
    const actor = getActor(req)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    res.json(listPluginCatalog(db, actor, { q: req.query.q || '', type: req.query.type || '' }))
  }
  r.get('/hub/plugins', catalogHandler)
  r.get('/plugins', catalogHandler)
  r.get('/plugins/catalog', catalogHandler)

  r.get('/hub/drafts', (req, res) => {
    const actor = getActor(req)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    res.json({ drafts: listPendingHubDrafts(db, { userId: actor.id, sessionId: req.query.sessionId || null }) })
  })

  r.post('/hub/drafts/:id/confirm', (req, res, next) => {
    try {
      const actor = getActor(req)
      if (!actor) return res.status(401).json({ error: '请先登录' })
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
      const action = ['publish', 'save', 'mount', 'confirm'].includes(body.action) ? body.action : 'publish'
      const draftRow = db.prepare('SELECT * FROM hub_drafts WHERE id = ?').get(req.params.id)
      if (!draftRow) return res.status(404).json({ error: '草稿不存在' })
      const out = confirmHubDraft(db, { draftId: req.params.id, action, actor })
      const result = out.result
      const meta = { intentType: 'hub', hubAction: 'confirmed', hubKind: result.kind, result, results: [result] }
      const content = result.message || out.message || '已确认草稿'
      let reply = null
      if (!out.already && draftRow.session_id) {
        reply = appendHubFollowupMessage(db, { sessionId: draftRow.session_id, content, meta })
      }
      if (actor && result?.kind === 'app') appendAudit(db, { actor: actorFromUser(actor), action: 'hub.draft.confirm.via_api', targetType: 'custom_app', targetId: result.key, detail: { draftId: req.params.id, mounted: Boolean(result.mounted) } })
      res.json({ ok: true, already: Boolean(out.already), appended: Boolean(reply), result, reply: reply ? { content: reply.content, meta } : { content, meta }, draft: out.draft })
    } catch (e) {
      if (e?.status) return res.status(e.status).json({ error: e.message || '操作失败' })
      next(e)
    }
  })

  r.post('/hub/drafts/:id/discard', (req, res, next) => {
    try {
      const actor = getActor(req)
      if (!actor) return res.status(401).json({ error: '请先登录' })
      const draftRow = db.prepare('SELECT * FROM hub_drafts WHERE id = ?').get(req.params.id)
      if (!draftRow) return res.status(404).json({ error: '草稿不存在' })
      const out = discardHubDraft(db, { draftId: req.params.id, actor })
      let reply = null
      if (draftRow.session_id) {
        reply = appendHubFollowupMessage(db, { sessionId: draftRow.session_id, content: out.message, meta: { intentType: 'hub', hubAction: 'discarded', hubKind: draftRow.kind, discarded: true } })
      }
      res.json({ ok: true, appended: Boolean(reply), draft: out.draft, message: out.message, reply: reply ? { content: reply.content, meta: reply.meta } : null })
    } catch (e) {
      if (e?.status) return res.status(e.status).json({ error: e.message || '操作失败' })
      next(e)
    }
  })

  return r
}
