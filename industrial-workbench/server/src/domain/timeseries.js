// 确定性时序生成与统计分析（用于演示与单元测试；所有结果可复现）

export function hashSeed(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function round(n, digits = 2) {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

export function genSeries({
  seed = 'seed',
  points = 48,
  base = 10,
  amplitude = 0.6,
  trendPerStep = 0,
  noise = 0.25,
  anomalyFrom = null,
  anomalyDelta = 0,
  stepMs = 30 * 60 * 1000,
  endTs = Date.now()
}) {
  const rand = mulberry32(hashSeed(String(seed)))
  const out = []
  const start = endTs - (points - 1) * stepMs
  for (let i = 0; i < points; i++) {
    const noiseVal = (rand() - 0.5) * 2 * noise
    const wave = Math.sin(i / 4) * amplitude
    const anomaly = anomalyFrom !== null && i >= anomalyFrom ? anomalyDelta * Math.min(1, (i - anomalyFrom + 1) / 4) : 0
    const value = base + wave + trendPerStep * i + noiseVal + anomaly
    out.push({ ts: new Date(start + i * stepMs).toISOString(), value: round(Math.max(0, value), 3) })
  }
  return out
}

export function stats(values) {
  if (!values.length) return { count: 0, min: 0, max: 0, mean: 0, std: 0, latest: 0 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length
  return {
    count: values.length,
    min: round(min, 3),
    max: round(max, 3),
    mean: round(mean, 3),
    std: round(Math.sqrt(variance), 3),
    latest: round(values[values.length - 1], 3)
  }
}

export function linearTrend(values) {
  const n = values.length
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0 }
  const xs = values.map((_, i) => i)
  const mx = (n - 1) / 2
  const my = values.reduce((s, v) => s + v, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (values[i] - my)
    den += (xs[i] - mx) ** 2
  }
  const slope = den === 0 ? 0 : num / den
  return { slope: round(slope, 4), intercept: round(my - slope * mx, 4) }
}

export function evaluateSensorSeries(series, sensor) {
  const values = series.map((p) => p.value)
  const st = stats(values)
  const trend = linearTrend(values)
  const warnHigh = sensor?.warn_high ?? null
  const alarmHigh = sensor?.alarm_high ?? null
  const warnLow = sensor?.warn_low ?? null
  const alarmLow = sensor?.alarm_low ?? null

  const exceedWarn = []
  const exceedAlarm = []
  series.forEach((p, i) => {
    if (alarmHigh !== null && p.value >= alarmHigh) exceedAlarm.push({ index: i, ts: p.ts, value: p.value })
    else if (warnHigh !== null && p.value >= warnHigh) exceedWarn.push({ index: i, ts: p.ts, value: p.value })
    if (alarmLow !== null && p.value <= alarmLow) exceedAlarm.push({ index: i, ts: p.ts, value: p.value })
    else if (warnLow !== null && p.value <= warnLow) exceedWarn.push({ index: i, ts: p.ts, value: p.value })
  })

  const lastValue = values[values.length - 1] ?? 0
  const zscore = st.std > 0 ? round((lastValue - st.mean) / st.std, 2) : 0
  const trendRising = trend.slope > 0 && Math.abs(trend.slope) * values.length > st.std * 0.8
  const status = exceedAlarm.length ? 'alarm' : exceedWarn.length ? 'warning' : 'normal'

  return {
    sensorId: sensor?.id ?? null,
    sensorName: sensor?.name ?? sensor?.tag ?? '',
    tag: sensor?.tag ?? '',
    unit: sensor?.unit ?? '',
    stats: st,
    trend: { slopePerStep: trend.slope, rising: trendRising },
    zscore,
    lastValue,
    warnHigh,
    alarmHigh,
    exceedWarnCount: exceedWarn.length,
    exceedAlarmCount: exceedAlarm.length,
    firstExceedAt: exceedWarn.length ? exceedWarn[0].ts : exceedAlarm.length ? exceedAlarm[0].ts : null,
    status
  }
}
