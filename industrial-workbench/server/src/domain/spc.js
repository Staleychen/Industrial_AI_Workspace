import { round } from './kpi.js'

export function spcLimits(values) {
  const n = values.length
  if (!n) return { mean: 0, sigma: 0, ucl: 0, lcl: 0 }
  const mean = values.reduce((s, v) => s + v, 0) / n
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1)
  const sigma = Math.sqrt(variance)
  return {
    mean: round(mean, 3),
    sigma: round(sigma, 3),
    ucl: round(mean + 3 * sigma, 3),
    lcl: round(mean - 3 * sigma, 3),
    centerline: round(mean, 3)
  }
}

// 常见判异规则（Nelson / Western Electric 简化版）
export function detectSpcAnomalies(values) {
  const limits = spcLimits(values)
  const { mean, sigma, ucl, lcl } = limits
  const anomalies = []

  values.forEach((v, i) => {
    if (sigma > 0 && v > ucl) {
      anomalies.push({ rule: 'R1', index: i, value: v, ruleText: `第 ${i + 1} 点超出控制上限 UCL=${ucl}`, severity: 'high' })
    }
    if (sigma > 0 && v < lcl) {
      anomalies.push({ rule: 'R1', index: i, value: v, ruleText: `第 ${i + 1} 点低于控制下限 LCL=${lcl}`, severity: 'high' })
    }
    if (sigma > 0) {
      const z = (v - mean) / sigma
      if (Math.abs(z) > 2) {
        anomalies.push({ rule: 'R2', index: i, value: v, ruleText: `第 ${i + 1} 点位于 2σ 之外（|z|=${round(Math.abs(z), 2)}）`, severity: 'medium' })
      }
    }
  })

  // R3：连续 7 点位于中心线同一侧
  let runUp = 0
  let runDown = 0
  for (let i = 0; i < values.length; i++) {
    if (values[i] > mean) {
      runUp++
      runDown = 0
    } else if (values[i] < mean) {
      runDown++
      runUp = 0
    } else {
      runUp = 0
      runDown = 0
    }
    if (runUp === 7) anomalies.push({ rule: 'R3', index: i, value: values[i], ruleText: `连续 7 点位于中心线上方（末端第 ${i + 1} 点）`, severity: 'medium' })
    if (runDown === 7) anomalies.push({ rule: 'R3', index: i, value: values[i], ruleText: `连续 7 点位于中心线下方（末端第 ${i + 1} 点）`, severity: 'medium' })
  }

  // R4：连续 6 点单调上升或下降
  let inc = 0
  let dec = 0
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[i - 1]) {
      inc++
      dec = 0
    } else if (values[i] < values[i - 1]) {
      dec++
      inc = 0
    } else {
      inc = 0
      dec = 0
    }
    if (inc === 6 || dec === 6) {
      anomalies.push({
        rule: 'R4',
        index: i,
        value: values[i],
        ruleText: `连续 6 点${inc === 6 ? '上升' : '下降'}（末端第 ${i + 1} 点）`,
        severity: 'low'
      })
      inc = 0
      dec = 0
    }
  }

  return { limits, anomalies }
}
