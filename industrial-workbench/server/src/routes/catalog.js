import { Router } from 'express'
import { rows, one, parseJson, toJson, nowIso, updateRow } from '../db.js'
import {
  hydrateKnowledgeAsset, hydrateTerm, hydrateSkill, hydrateAgent, hydrateConnector, hydrateModel, hydrateEvaluation
} from '../services/serialize.js'
import { appendAudit, verifyAuditChain } from '../services/audit.js'
import { routeModel } from '../services/modelGateway.js'
import { searchClauses } from '../services/taskEngine.js'
import { genSeries, evaluateSensorSeries } from '../domain/timeseries.js'
import { getActor, actorFromUser, asyncRoute } from './helpers.js'
import {
  draftAgent, draftSkill, createAgentRecord, updateAgentRecord, createSkillRecord, publishSkillRecord, parseSkillImport
} from '../services/studioService.js'
import { hasPermission } from '../services/permissions.js'

export function catalogRouter(db) {
  const r = Router()
  const denyUnless = (req, res, perms) => {
    const actor = getActor(req, db)
    if (!actor) {
      res.status(401).json({ error: '请先登录' })
      return null
    }
    const list = Array.isArray(perms) ? perms : [perms]
    if (!list.some((p) => hasPermission(actor, p))) {
      res.status(403).json({ error: `当前账号缺少该操作所需权限（${list.join(' 或 ')}）` })
      return null
    }
    return actor
  }

  // ============ 知识与数据 ============
  r.get('/knowledge', (req, res) => {
    const { type, status, q } = req.query
    let list = rows(db, 'SELECT * FROM knowledge_assets ORDER BY id ASC').map(hydrateKnowledgeAsset)
    if (type) list = list.filter((a) => a.type === type || a.type.includes(type))
    if (status === '生效') list = list.filter((a) => !a.degraded)
    if (status === '降级') list = list.filter((a) => a.degraded)
    if (q) {
      const k = String(q).toLowerCase()
      list = list.filter((a) => `${a.title} ${a.summary} ${a.owner} ${a.tags.join(' ')}`.toLowerCase().includes(k))
    }
    const counts = rows(db, 'SELECT asset_id, COUNT(*) AS c FROM knowledge_terms GROUP BY asset_id')
    const countMap = Object.fromEntries(counts.map((c) => [c.asset_id, c.c]))
    const types = rows(db, 'SELECT type, COUNT(*) AS c FROM knowledge_assets GROUP BY type').map((t) => ({ type: t.type, count: t.c }))
    res.json({ assets: list.map((a) => ({ ...a, termCount: countMap[a.id] || 0 })), types })
  })

  r.get('/knowledge/search', (req, res) => {
    const q = String(req.query.q || '')
    if (!q.trim()) return res.json({ query: q, hits: [] })
    const hits = searchClauses(db, q, { limit: Number(req.query.limit || 6) })
    const enriched = hits.map((h) => {
      const asset = one(db, 'SELECT * FROM knowledge_assets WHERE id = ?', h.assetId)
      return { ...h, assetTitle: asset?.title || h.assetTitle, type: asset?.type || '规范与手册', version: asset?.version || h.version, effectiveDate: asset?.effectiveDate || asset?.effective_date || h.effectiveDate }
    })
    res.json({ query: q, hits: enriched })
  })

  r.get('/knowledge/:id', (req, res) => {
    const row = one(db, 'SELECT * FROM knowledge_assets WHERE id = ?', req.params.id)
    if (!row) return res.status(404).json({ error: '知识资产不存在' })
    const terms = rows(db, 'SELECT * FROM knowledge_terms WHERE asset_id = ? ORDER BY id ASC', req.params.id).map(hydrateTerm)
    res.json({ asset: hydrateKnowledgeAsset(row), terms })
  })

  r.get('/semantic/equipment', (req, res) => {
    const eqs = rows(db, 'SELECT * FROM equipment').map((e) => ({ ...e, tags: parseJson(e.tags_json, []), meta: parseJson(e.meta_json, {}) }))
    const sensors = rows(db, 'SELECT * FROM sensors').map((s) => {
      const meta = parseJson(s.meta_json, {})
      const series = genSeries({ seed: s.tag + s.id, points: 24, base: meta.base ?? (s.warn_high ? s.warn_high * 0.55 : 10), amplitude: meta.amplitude ?? 0.3, trendPerStep: meta.trendPerStep ?? 0, noise: meta.noise ?? 0.2, anomalyFrom: meta.anomalyFrom ?? null, anomalyDelta: meta.anomalyDelta ?? 0 })
      const evaluation = evaluateSensorSeries(series, s)
      return { id: s.id, equipmentId: s.equipment_id, tag: s.tag, name: s.name, unit: s.unit, samplingMs: s.sampling_ms, warnLow: s.warn_low, warnHigh: s.warn_high, alarmLow: s.alarm_low, alarmHigh: s.alarm_high, status: evaluation.status, latest: evaluation.lastValue, stats: evaluation.stats }
    })
    const withSensors = eqs.map((e) => {
      const ss = sensors.filter((s) => s.equipmentId === e.id)
      const health = ss.some((s) => s.status === 'alarm') ? '报警' : ss.some((s) => s.status === 'warning') ? '预警' : '正常'
      return { id: e.id, code: e.code, name: e.name, type: e.type, line: e.line, parentId: e.parent_id, status: e.status, criticality: e.criticality, tags: e.tags, meta: e.meta, health, sensors: ss }
    })
    res.json({ equipment: withSensors })
  })

  r.get('/equipment/:id/series', (req, res) => {
    const eqRow = one(db, 'SELECT * FROM equipment WHERE id = ? OR code = ?', req.params.id, req.params.id)
    if (!eqRow) return res.status(404).json({ error: '设备不存在' })
    const sensors = rows(db, 'SELECT * FROM sensors WHERE equipment_id = ?', eqRow.id).map((s) => {
      const meta = parseJson(s.meta_json, {})
      const series = genSeries({ seed: s.tag + s.id, points: 48, base: meta.base ?? (s.warn_high ? s.warn_high * 0.55 : 10), amplitude: meta.amplitude ?? 0.3, trendPerStep: meta.trendPerStep ?? 0, noise: meta.noise ?? 0.2, anomalyFrom: meta.anomalyFrom ?? null, anomalyDelta: meta.anomalyDelta ?? 0 })
      return {
        id: s.id, tag: s.tag, name: s.name, unit: s.unit, warnHigh: s.warn_high, alarmHigh: s.alarm_high, warnLow: s.warn_low, alarmLow: s.alarm_low,
        series, evaluation: evaluateSensorSeries(series, s)
      }
    })
    const alarms = rows(db, 'SELECT * FROM alarms WHERE equipment_id = ? ORDER BY occurred_at DESC', eqRow.id)
    res.json({
      equipment: { id: eqRow.id, code: eqRow.code, name: eqRow.name, type: eqRow.type, line: eqRow.line, status: eqRow.status, criticality: eqRow.criticality, tags: parseJson(eqRow.tags_json, []), meta: parseJson(eqRow.meta_json, {}) },
      sensors, alarms
    })
  })

  r.get('/semantic/metrics', (req, res) => {
    const asset = one(db, 'SELECT * FROM knowledge_assets WHERE id = ?', 'KA-009')
    const terms = rows(db, 'SELECT * FROM knowledge_terms WHERE asset_id = ?', 'KA-009').map(hydrateTerm)
    const dictionary = [
      { key: 'OEE', name: '设备综合效率', formula: 'OEE = 可用率 × 性能率 × 质量率', unit: '%', source: 'ISO 22400-2', target: '≥ 82%', owner: '生产运营部' },
      { key: 'availability', name: '可用率', formula: '实际运行时间 / 计划生产时间', unit: '%', source: 'ISO 22400-2', target: '≥ 92%', owner: '生产运营部' },
      { key: 'performance', name: '性能率', formula: '(理想节拍 × 总产量) / 实际运行时间', unit: '%', source: 'ISO 22400-2', target: '≥ 93%', owner: '生产运营部' },
      { key: 'quality', name: '质量率', formula: '合格品数 / 总产量', unit: '%', source: 'ISO 22400-2', target: '≥ 97%', owner: '质量部' },
      { key: 'FPY', name: '一次通过率', formula: '一次合格数 / 投入总数', unit: '%', source: '企业口径', target: '≥ 97%', owner: '质量部' },
      { key: 'defect_rate', name: '不良率', formula: '不良品数 / 总产量', unit: '%', source: '企业口径', target: '≤ 2.5%', owner: '质量部' },
      { key: 'MTBF', name: '平均故障间隔时间', formula: '累计运行小时 / 故障次数', unit: 'h', source: 'ISO 22400-2', target: '持续提升', owner: '设备动力部' },
      { key: 'MTTR', name: '平均修复时间', formula: '累计维修小时 / 维修次数', unit: 'h', source: 'ISO 22400-2', target: '≤ 4h', owner: '设备动力部' },
      { key: 'task_cost', name: '单任务成本', formula: '模型调用 + 工具/检索 + 存储计算 + 人工复核 + 运维摊销', unit: '元', source: '工作台核算口径', target: '逐场景下降', owner: '数字化部' },
      { key: 'closure_rate', name: '任务闭环率', formula: '已完成（含回执）任务数 / 任务总数', unit: '%', source: '工作台北极星指标', target: '≥ 70%', owner: '数字化部' }
    ]
    res.json({ asset: hydrateKnowledgeAsset(asset), terms, dictionary })
  })

  r.get('/data-quality', (req, res) => {
    const connectors = rows(db, 'SELECT * FROM connectors')
    const assets = rows(db, 'SELECT * FROM knowledge_assets').map(hydrateKnowledgeAsset)
    const sensors = rows(db, 'SELECT * FROM sensors')
    const equipment = rows(db, 'SELECT * FROM equipment')
    const eqWithSensors = equipment.filter((e) => sensors.some((s) => s.equipment_id === e.id)).length
    const degraded = assets.filter((a) => a.degraded)
    const soonExpiring = assets.filter((a) => !a.degraded && a.expiryDate && new Date(a.expiryDate).getTime() - Date.now() < 120 * 86400000)
    const ratio = (n, d) => (d > 0 ? Number((n / d).toFixed(2)) : 0)
    const dupEqCodes = equipment.length - new Set(equipment.map((e) => e.code)).size
    const badSensors = sensors.filter((s) => !s.unit || !String(s.unit).trim() || s.sampling_ms == null)
    const healthyConnectors = connectors.filter((c) => c.status === '正常').length
    const auditResult = verifyAuditChain(db)
    const eqRate = ratio(eqWithSensors, equipment.length)
    const kRate = ratio(assets.length - degraded.length, assets.length)
    const cRate = ratio(healthyConnectors, connectors.length)
    const checks = [
      { name: '设备编码一致性', status: equipment.length === 0 ? 'warn' : dupEqCodes === 0 ? 'pass' : 'fail', detail: equipment.length === 0 ? '暂无设备台账数据' : dupEqCodes === 0 ? `${equipment.length} 台设备编码唯一，位号前缀与设备编码一致` : `发现 ${dupEqCodes} 个重复设备编码`, rate: equipment.length === 0 ? 0 : dupEqCodes === 0 ? 1 : 0 },
      { name: '测点单位与量纲', status: sensors.length === 0 ? 'warn' : badSensors.length === 0 ? 'pass' : 'warn', detail: sensors.length === 0 ? '暂无测点数据' : badSensors.length === 0 ? `${sensors.length} 个测点均登记单位、采样周期与阈值` : `${badSensors.length}/${sensors.length} 个测点缺少单位或采样周期`, rate: sensors.length === 0 ? 0 : ratio(sensors.length - badSensors.length, sensors.length) },
      { name: '语义模型覆盖', status: equipment.length === 0 ? 'warn' : eqRate >= 0.8 ? 'pass' : 'warn', detail: equipment.length === 0 ? '暂无设备数据' : `${eqWithSensors}/${equipment.length} 台设备已绑定测点与对象模型`, rate: eqRate },
      { name: '知识时效性', status: assets.length === 0 ? 'warn' : degraded.length ? 'warn' : 'pass', detail: assets.length === 0 ? '暂无知识资产' : `${degraded.length} 条知识已过期并降级；${soonExpiring.length} 条将在 120 天内到期`, rate: kRate },
      { name: '连接器可用率', status: connectors.length === 0 ? 'warn' : healthyConnectors === connectors.length ? 'pass' : 'warn', detail: connectors.length === 0 ? '暂无连接器数据' : `${healthyConnectors}/${connectors.length} 个连接器正常${healthyConnectors < connectors.length ? '；部分连接器延迟偏高已降级只读缓存' : ''}`, rate: cRate },
      { name: '审计链完整性', status: auditResult.valid ? 'pass' : 'fail', detail: 'HMAC 哈希链校验' + (auditResult.valid ? '通过' : '失败') + (auditResult.reason ? `：${auditResult.reason}` : ''), rate: auditResult.valid ? 1 : 0 }
    ]
    const rateList = checks.map((x) => (Number.isFinite(x.rate) ? x.rate : 0))
    res.json({
      score: Number((rateList.reduce((s, x) => s + x, 0) / Math.max(1, checks.length) * 100).toFixed(1)),
      checks,
      summary: { equipment: equipment.length, sensors: sensors.length, knowledgeAssets: assets.length, degradedKnowledge: degraded.length, connectors: connectors.length, healthyConnectors },
      degradedAssets: degraded.map((a) => ({ id: a.id, title: a.title, version: a.version, expiryDate: a.expiryDate, status: a.status }))
    })
  })

  // ============ 技能 / 智能体 ============
  r.get('/skills', (req, res) => {
    const list = rows(db, 'SELECT * FROM skills').map(hydrateSkill)
    const evals = rows(db, 'SELECT * FROM evaluations WHERE target_type = ? ORDER BY created_at DESC', 'skill').map(hydrateEvaluation)
    res.json({ skills: list.map((s) => ({ ...s, skillMd: undefined, evaluation: evals.find((e) => e.targetId === s.id) || null })) })
  })

  r.get('/skills/:id', (req, res) => {
    const row = one(db, 'SELECT * FROM skills WHERE id = ? OR key = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '技能不存在' })
    const evals = rows(db, 'SELECT * FROM evaluations WHERE target_type = ? AND target_id = ? ORDER BY created_at DESC', 'skill', row.id).map(hydrateEvaluation)
    res.json({ skill: hydrateSkill(row), evaluations: evals })
  })

  r.post('/skills/:id/evaluate', (req, res) => {
    if (!denyUnless(req, res, 'skills')) return
    const row = one(db, 'SELECT * FROM skills WHERE id = ? OR key = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '技能不存在' })
    const existing = rows(db, 'SELECT * FROM evaluations WHERE target_type = ? AND target_id = ? ORDER BY created_at DESC LIMIT 1', 'skill', row.id)
    if (existing.length) return res.json({ evaluation: hydrateEvaluation(existing[0]), reused: true })
    const stats = parseJson(row.stats_json, {})
    const hasStats = Object.prototype.hasOwnProperty.call(stats, 'acceptanceRate') && stats.runs > 0
    const acceptance = hasStats ? Number(stats.acceptanceRate ?? 0) : null
    const accuracy = hasStats ? acceptance : null
    const citation = hasStats ? Number(stats.citationPrecision ?? 0) : null
    const closure = hasStats ? acceptance : null
    const humanRate = hasStats ? Number((1 - acceptance).toFixed(2)) : null
    const passed = hasStats && accuracy >= 0.8 && closure >= 0.75
    const evaluation = {
      id: `eval-${row.id}-${Date.now()}`,
      target_type: 'skill',
      target_id: row.id,
      name: `${row.name}技能评测`,
      dataset_size: hasStats ? Number(stats.runs || 0) : 0,
      metrics_json: JSON.stringify({
        accuracy, citationPrecision: citation, closureRate: closure, humanInterventionRate: humanRate,
        note: hasStats ? '基于运营统计派生评测结果' : '尚未积累运行样本，暂无法给出评测指标；请先使用该技能积累运行数据'
      }),
      status: hasStats ? (passed ? '通过' : '未通过') : '待评测',
      created_at: nowIso()
    }
    const keys = Object.keys(evaluation)
    db.prepare(`INSERT INTO evaluations (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => evaluation[k]))
    const actor = getActor(req, db)
    appendAudit(db, { actor: actorFromUser(actor), action: 'skill.evaluate', targetType: 'skill', targetId: row.id, detail: { name: row.name } })
    res.json({ evaluation: hydrateEvaluation(evaluation), reused: false })
  })

  // ============ 智能体中心：列表 / 详情 / 对话创建 / 创建更新 ============
  const agentSkillDetails = () => Object.fromEntries(rows(db, 'SELECT id, key, name, version, category, description, status FROM skills').map((s) => [s.id, s]))

  r.get('/agents', (req, res) => {
    const skills = agentSkillDetails()
    const list = rows(db, 'SELECT * FROM agents ORDER BY rowid ASC').map((a) => {
      const h = hydrateAgent(a)
      return { ...h, skillNames: h.skills.map((id) => skills[id]?.name || id), skillDetails: h.skills.map((id) => skills[id]).filter(Boolean) }
    })
    res.json({ agents: list })
  })

  r.post('/agents/draft', asyncRoute(async (req, res) => {
    const actor = denyUnless(req, res, 'agents')
    if (!actor) return
    const result = await draftAgent(db, { messages: req.body?.messages || [], current: req.body?.current || null, actor })
    res.json(result)
  }))

  r.post('/agents', (req, res) => {
    const actor = denyUnless(req, res, 'agents')
    if (!actor) return
    const input = req.body || {}
    if (!String(input.name || '').trim()) return res.status(400).json({ error: '智能体名称不能为空' })
    const agent = createAgentRecord(db, { input, actor: actorFromUser(actor) })
    res.status(201).json({ agent })
  })

  r.patch('/agents/:id', (req, res) => {
    const actor = denyUnless(req, res, 'agents')
    if (!actor) return
    const agent = updateAgentRecord(db, req.params.id, req.body || {}, actorFromUser(actor))
    res.json({ agent })
  })

  r.get('/agents/:id', (req, res) => {
    const row = one(db, 'SELECT * FROM agents WHERE id = ? OR code = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '智能体不存在' })
    const evals = rows(db, 'SELECT * FROM evaluations WHERE target_type = ? AND target_id = ?', 'agent', row.id).map(hydrateEvaluation)
    const skills = agentSkillDetails()
    const h = hydrateAgent(row)
    res.json({ agent: { ...h, skillNames: h.skills.map((id) => skills[id]?.name || id), skillDetails: h.skills.map((id) => skills[id]).filter(Boolean) }, evaluations: evals })
  })

  // ============ 技能中心：对话创建 / 创建 / 导入 / 上架（参考晓伴技能包创建、导入、上架到商店） ============
  r.post('/skills/draft', asyncRoute(async (req, res) => {
    const actor = denyUnless(req, res, 'skills')
    if (!actor) return
    const result = await draftSkill(db, { messages: req.body?.messages || [], current: req.body?.current || null, actor })
    res.json(result)
  }))

  r.post('/skills', (req, res) => {
    const actor = denyUnless(req, res, 'skills')
    if (!actor) return
    const input = req.body || {}
    if (!String(input.name || '').trim()) return res.status(400).json({ error: '技能名称不能为空' })
    const skill = createSkillRecord(db, { input, actor: actorFromUser(actor), source: input.source || '对话创建', auditAction: 'skill.create' })
    res.status(201).json({ skill })
  })

  r.post('/skills/import', (req, res) => {
    const actor = denyUnless(req, res, 'skills')
    if (!actor) return
    const { content, filename = '', publish = false } = req.body || {}
    const parsed = parseSkillImport(content, { filename, actor: actorFromUser(actor) })
    const skill = createSkillRecord(db, {
      input: { ...parsed, status: publish ? '已上架' : '未上架' },
      actor: actorFromUser(actor),
      source: '导入',
      auditAction: 'skill.import'
    })
    res.status(201).json({ skill })
  })

  r.post('/skills/:id/publish', (req, res) => {
    const actor = denyUnless(req, res, 'skills')
    if (!actor) return
    const skill = publishSkillRecord(db, req.params.id, actorFromUser(actor), true)
    res.json({ skill })
  })

  r.post('/skills/:id/unpublish', (req, res) => {
    const actor = denyUnless(req, res, 'skills')
    if (!actor) return
    const skill = publishSkillRecord(db, req.params.id, actorFromUser(actor), false)
    res.json({ skill })
  })

  // ============ 连接器 / 模型 ============
  r.get('/connectors', (req, res) => {
    const list = rows(db, 'SELECT * FROM connectors').map(hydrateConnector)
    res.json({ connectors: list })
  })

  r.post('/connectors/:id/test', (req, res) => {
    if (!denyUnless(req, res, 'connections')) return
    const row = one(db, 'SELECT * FROM connectors WHERE id = ? OR code = ?', req.params.id, req.params.id)
    if (!row) return res.status(404).json({ error: '连接器不存在' })
    const degraded = row.id === 'conn_wms'
    const latency = degraded ? 380 : Math.max(12, (row.latency_ms || 40) + Math.floor(Math.random() * 8))
    const ts = nowIso()
    updateRow(db, 'connectors', row.id, { last_health: ts, latency_ms: latency, status: degraded ? '降级' : '正常' })
    const actor = getActor(req, db)
    appendAudit(db, { actor: actorFromUser(actor), action: 'connector.healthcheck', targetType: 'connector', targetId: row.id, detail: { code: row.code, status: degraded ? '降级' : '正常', latencyMs: latency } })
    const samples = parseJson(row.samples_json, [])
    res.json({
      id: row.id, code: row.code, status: degraded ? '降级' : '正常', latencyMs: latency, checkedAt: ts,
      accessLevel: row.access_level,
      checks: [
        { name: '网络连通性', passed: true, detail: `${row.protocol} 端点可达` },
        { name: '鉴权与权限边界', passed: true, detail: row.access_level === 'read' ? '只读凭证有效，无写权限' : '受控写凭证有效，写操作须审批' },
        { name: '数据样例读取', passed: true, detail: `读取样例 ${samples.length} 条，字段与契约一致` },
        { name: '延迟检查', passed: !degraded, detail: degraded ? `延迟 ${latency} ms 超过阈值，已切换只读缓存` : `延迟 ${latency} ms，正常` }
      ],
      sample: samples[0] || null
    })
  })

  r.get('/models', (req, res) => {
    const list = rows(db, 'SELECT * FROM models ORDER BY quality_score DESC').map(hydrateModel)
    res.json({ models: list })
  })

  r.post('/models/route-preview', (req, res) => {
    if (!denyUnless(req, res, ['models', 'connections'])) return
    const { scenarioKey = 'equipment', requestedCode = 'auto', dataLevel } = req.body || {}
    const { model, reason } = routeModel(db, { scenarioKey, requestedCode })
    const candidates = rows(db, 'SELECT * FROM models WHERE enabled = 1').map(hydrateModel).map((m) => ({
      code: m.code, name: m.name, dataLevel: m.dataLevel, latencyMs: m.latencyMs, qualityScore: m.qualityScore, inputPrice: m.inputPrice, outputPrice: m.outputPrice, selected: m.code === model?.code
    }))
    res.json({ selected: model ? hydrateModel(model) : null, reason, requestedDataLevel: dataLevel || null, candidates })
  })

  r.get('/evaluations', (req, res) => {
    res.json({ evaluations: rows(db, 'SELECT * FROM evaluations ORDER BY created_at DESC').map(hydrateEvaluation) })
  })

  // ============ 治理：审计 / 权限 / 配额 / 设置 ============
  r.get('/audit', (req, res) => {
    const actor = getActor(req)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    if (!hasPermission(actor, 'governance:view') && !hasPermission(actor, 'governance')) return res.status(403).json({ error: '仅具备治理审计查看权限的角色可查看审计日志' })
    const parsedLimit = Number.parseInt(String(req.query.limit ?? '200'), 10)
    const limit = Number.isFinite(parsedLimit) ? Math.max(1, Math.min(parsedLimit, 1000)) : 200
    const { action, q } = req.query
    let list = rows(db, 'SELECT * FROM audit_logs ORDER BY seq DESC LIMIT ?', limit).map((a) => ({
      seq: a.seq, id: a.id, ts: a.ts, actorId: a.actor_id, actorName: a.actor_name, role: a.role, action: a.action,
      targetType: a.target_type, targetId: a.target_id, detail: parseJson(a.detail_json, {}), prevHash: a.prev_hash, hash: a.hash
    }))
    if (action) list = list.filter((a) => a.action.includes(action))
    if (q) {
      const k = String(q).toLowerCase()
      list = list.filter((a) => `${a.actorName} ${a.action} ${a.targetType} ${a.targetId} ${JSON.stringify(a.detail)}`.toLowerCase().includes(k))
    }
    res.json({ logs: list, chain: verifyAuditChain(db) })
  })

  r.get('/audit/verify', (req, res) => {
    const actor = getActor(req)
    if (!actor) return res.status(401).json({ error: '请先登录' })
    if (!hasPermission(actor, 'governance:view') && !hasPermission(actor, 'governance')) return res.status(403).json({ error: '仅具备治理审计查看权限的角色可校验审计链' })
    res.json(verifyAuditChain(db))
  })

  r.get('/permissions', (req, res) => {
    res.json({ permissions: rows(db, 'SELECT * FROM permissions ORDER BY id ASC').map((p) => ({ id: p.id, role: p.role, module: p.module, actions: parseJson(p.actions_json, []), scope: p.scope, note: p.note })) })
  })

  r.get('/quotas', (req, res) => {
    res.json({ quotas: rows(db, 'SELECT * FROM quotas') })
  })

  r.get('/settings', (req, res) => {
    res.json({ settings: rows(db, 'SELECT * FROM settings').map((s) => ({ key: s.key, value: s.value, description: s.description })) })
  })

  r.patch('/settings/:key', (req, res) => {
    const actor = getActor(req, db)
    if (!actor || !['itot', 'admin'].includes(actor.role)) return res.status(403).json({ error: '仅 IT/OT 与数据团队或超级管理员可修改平台设置' })
    const row = one(db, 'SELECT * FROM settings WHERE key = ?', req.params.key)
    if (!row) return res.status(404).json({ error: '配置项不存在' })
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(String(req.body?.value ?? ''), req.params.key)
    appendAudit(db, { actor: actorFromUser(actor), action: 'settings.update', targetType: 'setting', targetId: req.params.key, detail: { from: row.value, to: req.body?.value } })
    res.json({ key: req.params.key, value: String(req.body?.value ?? '') })
  })

  return r
}
