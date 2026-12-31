import crypto from 'node:crypto'
// 安全培训与合规：规程问答（带引用）、题库考核、隐患分析
export function answerSafetyQuestion(question, clauses = []) {
  if (!clauses.length) {
    return {
      answer: `未在现行安全规程中检索到与「${question}」直接相关的条款。请补充关键词，或联系 EHS 确认；涉及作业许可的，按正式作业许可流程办理。`,
      citations: [],
      confidence: 0.35,
      manualReview: ['回答不替代正式培训、作业许可与审批']
    }
  }
  const top = clauses.slice(0, 3)
  const answer = [
    `根据现行安全规程，关于「${question}」：`,
    ...top.map((c, i) => `${i + 1}. 【${c.assetTitle} ${c.clause}】${c.content || c.snippet || ''}`),
    '执行要求：上述条款为强制要求；若作业条件或现场情况与规程不符，先停止作业并上报 EHS 确认。'
  ].join('\n')
  return {
    answer,
    citations: top,
    confidence: Math.min(0.95, 0.68 + top.length * 0.08),
    manualReview: ['引用内容须核对规程版本与生效日期', '作业许可与高风险作业必须人工审批', '本回答不替代正式培训与考核']
  }
}

function normalizeOptions(q) {
  if (Array.isArray(q.options)) return q.options
  if (Array.isArray(q.options_json)) return q.options_json
  if (typeof q.options_json === 'string') {
    try {
      const parsed = JSON.parse(q.options_json)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

export function buildQuiz(questions = [], count = 5) {
  const pool = [...questions]
  // Fisher-Yates 加密随机洗牌，避免每次固定抽取前 N 题
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const picked = pool.slice(0, Math.max(1, Math.min(count, pool.length)))
  return picked.map((q) => ({
    id: q.id,
    category: q.category,
    question: q.question,
    options: normalizeOptions(q),
    difficulty: q.difficulty,
    refClause: q.ref_clause
    // 注意：不向前端暴露答案；评分由后端完成
  }))
}

export function gradeQuiz(questions = [], answers = {}) {
  let correct = 0
  const details = questions.map((q) => {
    const userAnswer = answers[q.id] ?? null
    const isCorrect = userAnswer === q.answer
    if (isCorrect) correct++
    return {
      id: q.id,
      question: q.question,
      userAnswer,
      correctAnswer: q.answer,
      isCorrect,
      explanation: q.explanation,
      refClause: q.ref_clause
    }
  })
  const score = questions.length ? Math.round((correct / questions.length) * 100) : 0
  return {
    total: questions.length,
    correct,
    score,
    passed: score >= 80,
    details,
    suggestion: score >= 80 ? '考核通过，可继续参加情景演练。' : '未达 80 分，建议学习引用条款后重新考核。'
  }
}

export function analyzeHazards(hazards = []) {
  const open = hazards.filter((h) => h.status !== '已关闭')
  const byLevel = { 高: [], 中: [], 低: [] }
  open.forEach((h) => {
    const key = h.level === '高' ? '高' : h.level === '低' ? '低' : '中'
    byLevel[key].push(h)
  })
  const sorted = [...open].sort((a, b) => {
    const w = { 高: 3, 中: 2, 低: 1 }
    return (w[b.level] || 0) - (w[a.level] || 0)
  })
  const overdue = open.filter((h) => h.rectify_deadline && new Date(h.rectify_deadline).getTime() < Date.now())
  const summary = `当前未关闭隐患 ${open.length} 项（高 ${byLevel.高.length} / 中 ${byLevel.中.length} / 低 ${byLevel.低.length}），其中逾期 ${overdue.length} 项。${byLevel.高.length ? '高风险隐患须立即制定整改方案并挂牌督办。' : '请按整改期限跟踪闭环。'}`
  return {
    totalOpen: open.length,
    byLevel: { 高: byLevel.高.length, 中: byLevel.中.length, 低: byLevel.低.length },
    overdue,
    hazards: sorted,
    summary,
    actions: sorted.slice(0, 5).map((h) => ({
      id: h.id,
      title: h.title,
      level: h.level,
      owner: h.owner,
      deadline: h.rectify_deadline,
      suggestion: h.suggestion
    })),
    manualReview: ['隐患等级与整改期限由 EHS 确认', '涉及停产/停用的决定须人工审批'],
    confidence: 0.92
  }
}
