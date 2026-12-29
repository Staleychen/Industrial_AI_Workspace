import { round } from './kpi.js'

// 能耗优化：基线对比、异常解释、节能量测算
export function analyzeEnergy({ records = [], thresholdPct = 8 }) {
  const rows = records.map((r) => {
    const deviationPct = r.baseline_kwh ? round(((r.kwh - r.baseline_kwh) / r.baseline_kwh) * 100, 1) : 0
    const abnormal = deviationPct > thresholdPct
    return {
      ...r,
      deviationPct,
      abnormal,
      saving: round(r.baseline_kwh - r.kwh, 1)
    }
  })

  const totalKwh = round(rows.reduce((s, r) => s + r.kwh, 0), 1)
  const totalBaseline = round(rows.reduce((s, r) => s + r.baseline_kwh, 0), 1)
  const totalSaving = round(totalBaseline - totalKwh, 1)
  const abnormalRows = rows.filter((r) => r.abnormal).sort((a, b) => b.deviationPct - a.deviationPct)

  const byLine = {}
  rows.forEach((r) => {
    if (!byLine[r.line]) byLine[r.line] = { line: r.line, kwh: 0, baseline: 0, days: 0 }
    byLine[r.line].kwh = round(byLine[r.line].kwh + r.kwh, 1)
    byLine[r.line].baseline = round(byLine[r.line].baseline + r.baseline_kwh, 1)
    byLine[r.line].days++
  })
  const lineSummary = Object.values(byLine).map((l) => ({
    ...l,
    deviationPct: l.baseline ? round(((l.kwh - l.baseline) / l.baseline) * 100, 1) : 0
  }))

  const explanations = abnormalRows.slice(0, 5).map((r) => ({
    date: r.date,
    line: r.line,
    area: r.area,
    deviationPct: r.deviationPct,
    explanation: r.remark || `较基线偏高 ${r.deviationPct}%，建议核对班次排产、设备启停与环境温度，排查空压/循环水系统`,
    verify: '核对当日产量与运行时长，折算单位产品能耗后确认是否为真实异常'
  }))

  const actions = abnormalRows.slice(0, 3).map((r) => ({
    action: `核查 ${r.line} ${r.area} 在 ${r.date} 的峰谷用电与设备启停记录，评估错峰运行`,
    expectedSavingKwh: round(r.kwh - r.baseline_kwh, 1),
    owner: '能源管理员'
  }))
  actions.push({
    action: '对空压系统进行泄漏排查并评估变频改造',
    expectedSavingKwh: round(totalKwh * 0.03, 1),
    owner: '设备工程师'
  })

  return {
    totalKwh,
    totalBaseline,
    totalSaving,
    savingRatePct: totalBaseline ? round((totalSaving / totalBaseline) * 100, 2) : 0,
    abnormalCount: abnormalRows.length,
    abnormalRows,
    lineSummary,
    explanations,
    actions,
    rows,
    summary: `统计周期内总用电 ${totalKwh} kWh，基线 ${totalBaseline} kWh，累计节电 ${totalSaving} kWh（${totalBaseline ? round((totalSaving / totalBaseline) * 100, 1) : 0}%）。发现 ${abnormalRows.length} 条异常用电记录，主要为${abnormalRows[0] ? ` ${abnormalRows[0].line} ${abnormalRows[0].area}（偏高 ${abnormalRows[0].deviationPct}%）` : '无'}。`,
    manualReview: ['节能措施与改造方案须经能源管理员与设备部门评审', '异常解释需结合产量折算单位能耗核实'],
    confidence: 0.85
  }
}
