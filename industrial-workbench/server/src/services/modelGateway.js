import { one, rows, parseJson } from '../db.js'

const SCENARIO_ROUTE = {
  equipment: { code: 'industrial-private-32b', dataLevel: '敏感', reason: '设备时序与工艺参数为敏感数据，路由至厂内私有行业模型，满足数据不出厂' },
  quality: { code: 'industrial-private-72b', dataLevel: '敏感', reason: '质量 8D 需较强推理能力，使用厂内私有 72B 模型' },
  sop: { code: 'industrial-private-32b', dataLevel: '内部', reason: 'SOP 问答为内部工艺知识，使用厂内行业模型' },
  shift: { code: 'edge-llm-7b', dataLevel: '内部', reason: '班前会摘要高频低时延，路由至工厂边缘轻量模型' },
  safety: { code: 'industrial-private-72b', dataLevel: '内部', reason: '安全规程问答要求准确，使用厂内私有 72b 模型' },
  energy: { code: 'industrial-private-32b', dataLevel: '内部', reason: '能耗分析为内部数据，使用厂内行业模型' },
  kitting: { code: 'industrial-private-32b', dataLevel: '内部', reason: '供应链跟单为内部数据，使用厂内行业模型' },
  design: { code: 'industrial-private-72b', dataLevel: '敏感', reason: '研发设计数据敏感，使用厂内私有模型' }
}

export function routeModel(db, { scenarioKey, requestedCode }) {
  let model = null
  let reason = ''
  if (requestedCode && requestedCode !== 'auto') {
    model = one(db, 'SELECT * FROM models WHERE code = ?', requestedCode)
    reason = `任务指定模型 ${requestedCode}`
  }
  if (!model) {
    const route = SCENARIO_ROUTE[scenarioKey] || SCENARIO_ROUTE.equipment
    model = one(db, 'SELECT * FROM models WHERE code = ?', route.code)
    reason = route.reason
  }
  if (!model || !model.enabled) {
    model = one(db, 'SELECT * FROM models WHERE enabled = 1 ORDER BY latency_ms ASC LIMIT 1')
    reason = '目标模型不可用，自动降级至可用模型'
  }
  return { model, reason, routeReason: reason }
}

export function externalLlmConfig() {
  const baseUrl = process.env.LLM_BASE_URL
  const apiKey = process.env.LLM_API_KEY
  const model = process.env.LLM_MODEL
  if (!baseUrl || !model) return null
  return { baseUrl, apiKey, model }
}

// 可选：当配置了 OpenAI 兼容网关时，用真实模型生成额外解释；否则返回 null 由本地确定性模板接管
export async function tryLlmEnhance({ system, prompt }) {
  const cfg = externalLlmConfig()
  if (!cfg) return null
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt }
        ],
        temperature: 0.2
      }),
      signal: controller.signal
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = await res.json()
    return data?.choices?.[0]?.message?.content || null
  } catch {
    return null
  }
}

export function estimateTokens(text) {
  return Math.max(20, Math.ceil(String(text || '').length / 1.8))
}

export function recordModelUsage(db, modelRow, tokensIn, tokensOut) {
  const totalTokens = tokensIn + tokensOut
  if (modelRow?.id) {
    db.prepare('UPDATE models SET used_tokens = COALESCE(used_tokens, 0) + ? WHERE id = ?').run(totalTokens, modelRow.id)
  }
  const quotas = rows(db, 'SELECT * FROM quotas')
  quotas.forEach((q) => {
    db.prepare('UPDATE quotas SET token_used = COALESCE(token_used, 0) + ?, task_used = COALESCE(task_used, 0) + 1, cost_used = COALESCE(cost_used, 0) + ? WHERE id = ?').run(
      totalTokens,
      0,
      q.id
    )
  })
  return totalTokens
}

export function modelList(db) {
  return rows(db, 'SELECT * FROM models ORDER BY quality_score DESC').map((m) => ({ ...m }))
}

export function getModelCost(db, modelCode) {
  const m = one(db, 'SELECT * FROM models WHERE code = ?', modelCode)
  if (!m) return { inputPrice: 0, outputPrice: 0 }
  return { inputPrice: m.input_price, outputPrice: m.output_price }
}

export function parseMeta(row) {
  return parseJson(row?.meta_json, {})
}
