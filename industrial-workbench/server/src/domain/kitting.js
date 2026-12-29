// 供应链齐套跟单：缺口计算、风险分级
export function analyzeKitting({ items = [] }) {
  const rows = items.map((it) => {
    const kits = (it.kits_json || []).map((k) => {
      const shortage = Math.max(0, (k.required || 0) - (k.available || 0))
      const coverage = k.required ? Math.min(1, (k.available || 0) / k.required) : 1
      let eta = k.eta || null
      let delayDays = 0
      if (eta && it.required_date) {
        delayDays = Math.max(0, Math.ceil((new Date(eta).getTime() - new Date(it.required_date).getTime()) / 86400000))
      }
      return {
        ...k,
        shortage,
        coverage: Number(coverage.toFixed(2)),
        eta,
        delayDays,
        risk: shortage > 0 && delayDays > 0 ? 'high' : shortage > 0 ? 'medium' : 'low'
      }
    })
    const shortages = kits.filter((k) => k.shortage > 0)
    const worst = kits.reduce((m, k) => Math.max(m, k.delayDays), 0)
    const status = shortages.length ? '缺料' : '齐套'
    const risk = worst >= 3 ? '高' : shortages.length ? '中' : '低'
    return { ...it, kits, shortages, status, risk, worstDelayDays: worst }
  })

  const risky = rows.filter((r) => r.status === '缺料').sort((a, b) => b.worstDelayDays - a.worstDelayDays)
  const summary = `共跟踪 ${rows.length} 个订单，齐套 ${rows.length - risky.length} 个，缺料 ${risky.length} 个；${
    risky.length
      ? `高风险订单 ${risky.filter((r) => r.risk === '高').length} 个（如 ${risky[0].order_no} 物料 ${risky[0].shortages[0].material} 缺口 ${risky[0].shortages[0].shortage}${risky[0].shortages[0].unit || '件'}，预计延迟 ${risky[0].worstDelayDays} 天）`
      : '当前无缺料风险'
  }。`

  const followUps = risky.flatMap((r) =>
    r.shortages.map((s) => ({
      orderNo: r.order_no,
      material: s.material,
      shortage: s.shortage,
      supplier: s.supplier,
      eta: s.eta,
      delayDays: s.delayDays,
      action: s.delayDays > 0 ? `联系供应商 ${s.supplier} 确认加急发货，或评估替代料/调整排产` : `跟踪到货 ${s.eta}，提前预约检验`
    }))
  )

  return {
    rows,
    risky,
    followUps,
    summary,
    metrics: {
      total: rows.length,
      kitted: rows.length - risky.length,
      shortage: risky.length,
      highRisk: risky.filter((r) => r.risk === '高').length
    },
    manualReview: ['交期调整与替代料使用须计划/采购人工确认', '到货日期以采购系统回执为准'],
    confidence: 0.88
  }
}
