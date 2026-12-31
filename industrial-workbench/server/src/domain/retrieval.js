// 关键词 / n-gram 检索（可离线、确定性；生产环境可切换向量/图谱检索）

export function tokenize(text) {
  const s = String(text || '').toLowerCase()
  const tokens = new Set()
  const words = s.match(/[a-z0-9][a-z0-9._-]*/g) || []
  words.forEach((w) => {
    tokens.add(w)
    if (w.includes('-') || w.includes('_') || w.includes('.')) {
      w.split(/[-_.]/).forEach((part) => part && tokens.add(part))
    }
  })
  const cjk = s.replace(/[^\u4e00-\u9fff]/g, '')
  for (let i = 0; i < cjk.length; i++) {
    tokens.add(cjk[i])
    if (i + 1 < cjk.length) tokens.add(cjk.slice(i, i + 2))
  }
  return tokens
}

export function keywordOverlap(query, keywords) {
  const q = String(query || '').toLowerCase()
  let score = 0
  const matched = []
  ;(keywords || []).forEach((kw) => {
    const k = String(kw || '').toLowerCase()
    if (k && q.includes(k)) {
      score += 4 + Math.min(3, k.length / 2)
      matched.push(kw)
    }
  })
  return { score, matched }
}

export function searchTerms(terms, query, options = {}) {
  const { appliesTo = null, limit = 6, typeOf = () => null, assetOf = () => null } = options
  const qTokens = tokenize(query)
  const scored = []
  for (const term of terms) {
    if (appliesTo && term.applies_to_json) {
      const applies = Array.isArray(term.applies_to_json) ? term.applies_to_json : []
      if (applies.length) {
        const ctx = String(appliesTo)
        const matchedScope = applies.some((s) => ['all', '全厂', '通用'].includes(String(s)) || ctx.includes(String(s)))
        if (!matchedScope) continue
      }
    }
    const { score: kwScore, matched } = keywordOverlap(query, term.keywords_json || [])
    const hay = `${term.title || ''} ${term.section || ''} ${term.content || ''} ${(term.keywords_json || []).join(' ')}`
    const tTokens = tokenize(hay)
    let overlap = 0
    for (const t of qTokens) if (tTokens.has(t)) overlap++
    const density = qTokens.size ? overlap / qTokens.size : 0
    const score = kwScore + density * 10 + Math.min(4, (term.content || '').length / 400)
    if (score > 0.8) {
      scored.push({
        id: term.id,
        assetId: term.asset_id,
        title: term.title,
        assetTitle: assetOf(term.asset_id)?.title ?? term.title,
        type: typeOf(term.asset_id),
        clause: term.clause,
        section: term.section,
        content: term.content,
        score: Number(score.toFixed(2)),
        matchedKeywords: matched
      })
    }
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit)
}

export function citationsFromHits(hits) {
  return hits.map((h, idx) => ({
    index: idx + 1,
    assetId: h.assetId,
    assetTitle: h.assetTitle,
    type: h.type,
    clause: h.clause,
    section: h.section,
    snippet: h.content,
    score: h.score,
    version: h.version ?? null,
    effectiveDate: h.effectiveDate ?? null
  }))
}
