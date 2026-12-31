import { round } from './kpi.js'

// 工艺 SOP 助手：检索条款 + 工步参数核对 + 变更影响草稿
export function analyzeSop({
  question = '',
  operations = [],
  process = '烧结',
  actualParams = [],
  clauses = []
}) {
  const ops = operations
    .filter((o) => !process || o.process === process)
    .sort((a, b) => a.step_no - b.step_no)

  const opSteps = ops.map((o) => ({
    stepNo: o.step_no,
    title: o.title,
    params: (o.params_json || []).map((p) => ({
      name: p.name,
      value: p.value,
      min: p.min,
      max: p.max,
      unit: p.unit,
      outOfRange: typeof p.value === 'number' && ((p.min != null && p.value < p.min) || (p.max != null && p.value > p.max))
    })),
    cautions: o.cautions,
    version: o.version
  }))

  const flatStd = {}
  opSteps.forEach((s) =>
    s.params.forEach((p) => {
      flatStd[p.name] = p
    })
  )

  const comparisons = actualParams.map((ap) => {
    const std = flatStd[ap.name]
    if (!std) return { ...ap, matched: false, status: '无对应标准参数' }
    const out = (std.min != null && ap.value < std.min) || (std.max != null && ap.value > std.max)
    return {
      ...ap,
      matched: true,
      standard: std.value,
      min: std.min,
      max: std.max,
      unit: std.unit || ap.unit,
      status: out ? '超出标准范围' : '在标准范围内',
      outOfRange: out,
      deviationPct: std.value ? round(((ap.value - std.value) / std.value) * 100, 1) : null
    }
  })

  const outOfRange = comparisons.filter((c) => c.outOfRange)
  const stepsText = opSteps
    .map((s) => `步骤 ${s.stepNo}：${s.title}${s.params.length ? `（${s.params.map((p) => `${p.name} ${p.min ?? ''}~${p.max ?? ''}${p.unit || ''}`).join('，')}）` : ''}`)
    .join('\n')

  const hasOps = ops.length > 0
  const hasActual = actualParams.length > 0
  const versionText = ops[0]?.version || '未标明'
  const answer = hasOps
    ? [
        `针对问题「${question || '当前工步参数与注意事项'}」，检索到「${process}」工艺现行版本 SOP（${versionText}）：`,
        stepsText,
        outOfRange.length
          ? `注意：当前实际参数中有 ${outOfRange.length} 项超出标准范围：${outOfRange.map((c) => `${c.name}=${c.value}${c.unit || ''}（标准 ${c.min}~${c.max}${c.unit || ''}）`).join('；')}。`
          : hasActual
            ? '当前实际参数均在标准范围内。'
            : '未提供实际参数，无法核对参数窗口；请补充实际参数后再做合格判定。',
        '高风险工艺参数调整须由工艺工程师确认并走变更审批，不得由 AI 自动下发。'
      ].join('\n')
    : [
        `未检索到「${process}」工艺的现行 SOP 工步定义，无法进行参数核对或生成变更评估；请确认工序名称或补充现行工艺卡。`,
        `针对问题「${question || '当前工步参数与注意事项'}」：未找到可引用条款，不对参数是否合格作出判断。`
      ].join('\n')

  const changeAssessmentDraft = hasOps
    ? {
        title: `${process} - ${question ? question.slice(0, 24) : '参数变更'} 影响评估草稿`,
        summary: outOfRange.length
          ? '拟对超出标准窗口的参数提交变更评估；需评估对质量、能耗与设备负荷的影响。'
          : hasActual
            ? '拟微调工艺参数；当前参数处于标准窗口内，变更影响预计为低。'
            : '尚未提供实际参数，暂不能生成变更必要性结论；请补充实际参数后再评估。',
        impacts: [
          { dimension: '质量', level: outOfRange.length ? '中' : '低', note: outOfRange.length ? '需验证一次通过率与 SPC 是否受扰' : hasActual ? '在标准窗口内，风险低' : '缺少实际参数，待核对' },
          { dimension: '设备', level: '低', note: '未超出设备额定能力' },
          { dimension: '能耗', level: outOfRange.length ? '中' : '低', note: '温度/压力调整可能影响单耗，需跟踪' }
        ],
        approvalPath: '工艺工程师发起 → 工艺主管审核 → 生产班组执行确认',
        rollback: `若连续 2 批次出现质量异常，回退至原参数版本 ${versionText}`
      }
    : null

  return {
    process,
    question,
    steps: opSteps,
    comparisons,
    outOfRange,
    answer,
    changeAssessmentDraft,
    citations: clauses,
    manualReview: ['确认适用工序与设备型号一致后方可引用', '参数变更须走变更审批并由工艺主管签字'],
    confidence: hasOps ? 0.86 : 0.4,
    summary: hasOps
      ? `已按「${process}」现行 SOP 给出 ${opSteps.length} 个工步要点，${outOfRange.length ? `发现 ${outOfRange.length} 项参数超出标准范围并生成变更评估草稿` : hasActual ? '当前参数均在标准范围内' : '未提供实际参数，无法核对参数窗口'}。`
      : `未找到「${process}」的工步定义，请确认工序名称或补充工艺卡。`
  }
}
