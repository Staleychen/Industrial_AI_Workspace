// 制造运营 KPI 确定性计算（口径参考 ISO 22400-2）
export function round(n, digits = 2) {
  if (typeof n !== 'number' || Number.isNaN(n)) return 0
  const f = 10 ** digits
  return Math.round(n * f) / f
}

export function clamp01(n) {
  if (Number.isNaN(n)) return 0
  return Math.max(0, Math.min(1, n))
}

export function calcOee({ plannedMinutes, runMinutes, idealCycleSec, totalCount, goodCount }) {
  const availability = plannedMinutes > 0 ? clamp01(runMinutes / plannedMinutes) : 0
  const performance = runMinutes > 0 ? clamp01((idealCycleSec * totalCount) / (runMinutes * 60)) : 0
  const quality = totalCount > 0 ? clamp01(goodCount / totalCount) : 0
  const oee = availability * performance * quality
  return {
    availability: round(availability, 4),
    performance: round(performance, 4),
    quality: round(quality, 4),
    oee: round(oee, 4),
    formula: 'OEE = 可用率 × 性能率 × 质量率（ISO 22400-2）',
    components: {
      availability: `${round(runMinutes, 0)} / ${round(plannedMinutes, 0)} 分钟 = ${round(availability * 100, 1)}%`,
      performance: `(${idealCycleSec}s × ${totalCount}) / (${round(runMinutes, 0)}min × 60) = ${round(performance * 100, 1)}%`,
      quality: `${goodCount} / ${totalCount} = ${round(quality * 100, 1)}%`
    }
  }
}

export function calcFpy(total, passed) {
  if (!total) return 0
  return round(clamp01(passed / total), 4)
}

export function calcDefectRate(defectQty, totalQty) {
  if (!totalQty) return 0
  return round(defectQty / totalQty, 4)
}

export function calcMtbf(totalRunHours, failureCount) {
  if (!failureCount) return null
  return round(totalRunHours / failureCount, 2)
}

export function calcMttr(totalRepairHours, repairCount) {
  if (!repairCount) return null
  return round(totalRepairHours / repairCount, 2)
}

export function calcTaskCost({
  tokensIn = 0,
  tokensOut = 0,
  inputPricePerK = 0,
  outputPricePerK = 0,
  toolCost = 0,
  humanReviewCost = 0,
  amortization = 0
}) {
  const modelCost = (tokensIn / 1000) * inputPricePerK + (tokensOut / 1000) * outputPricePerK
  const total = modelCost + toolCost + humanReviewCost + amortization
  return {
    modelCost: round(modelCost, 4),
    toolCost: round(toolCost, 4),
    humanReviewCost: round(humanReviewCost, 4),
    amortization: round(amortization, 4),
    total: round(total, 4),
    formula: '单任务成本 = 模型调用 + 工具/检索 + 存储/计算 + 人工复核 + 运维摊销'
  }
}

export function summarizeProduction(rows) {
  if (!rows.length) return null
  const avg = (key) => rows.reduce((s, r) => s + Number(r[key] || 0), 0) / rows.length
  const sum = (key) => rows.reduce((s, r) => s + Number(r[key] || 0), 0)
  return {
    days: rows.length,
    avgOee: round(avg('oee'), 4),
    avgFpy: round(avg('fpy'), 4),
    avgDefectRate: round(avg('defect_rate'), 4),
    totalDownMinutes: round(sum('downtime_min'), 1),
    totalOutput: Math.round(sum('output_qty')),
    totalEnergyKwh: round(sum('energy_kwh'), 1),
    totalCost: round(sum('cost'), 1)
  }
}
