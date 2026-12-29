import { evaluateSensorSeries, round } from './timeseries.js'

// 设备诊断：确定性阈值/趋势分析 + 规则化根因假设 + 知识条款引用
export function diagnoseEquipment({
  equipment,
  sensors = [],
  seriesBySensor = {},
  alarms = [],
  clauses = [],
  cases = [],
  windowLabel = '近 24 小时'
}) {
  const evaluations = sensors.map((s) => evaluateSensorSeries(seriesBySensor[s.id] || [], s))
  const abnormal = evaluations.filter((e) => e.status !== 'normal' || e.trend.rising)
  const alarmEvaluations = evaluations.filter((e) => e.status === 'alarm')
  const warningEvaluations = evaluations.filter((e) => e.status === 'warning')

  const byName = (re) => evaluations.filter((e) => re.test(e.sensorName + e.tag))
  const vibration = byName(/振动|vibration|VIB/i)
  const temperature = byName(/温度|temp/i)
  const current = byName(/电流|current|电流/i)
  const oil = byName(/油|oil|铁谱|水分/i)

  const evidence = []
  const hypotheses = []

  const maxVib = vibration.reduce((m, e) => Math.max(m, e.stats.latest), 0)
  const vibRising = vibration.some((e) => e.trend.rising || e.status !== 'normal')
  const tempHigh = temperature.some((e) => e.status !== 'normal' || (e.alarmHigh && e.stats.latest > e.alarmHigh * 0.88))
  const tempRising = temperature.some((e) => e.trend.rising)
  const currentHigh = current.some((e) => e.status !== 'normal')
  const oilAbnormal = oil.some((e) => e.status !== 'normal' || e.trend.rising)

  if (vibration.length) {
    const vMax = vibration.reduce((a, b) => (a.stats.latest > b.stats.latest ? a : b))
    evidence.push({
      kind: 'timeseries',
      sensor: vMax.sensorName,
      tag: vMax.tag,
      text: `${windowLabel}最大振动 ${vMax.stats.latest} ${vMax.unit}（均值为 ${vMax.stats.mean}，阈值 ${vMax.warnHigh ?? '-'}/${vMax.alarmHigh ?? '-'}），趋势斜率 ${vMax.trend.slopePerStep}/点`,
      value: vMax.stats.latest,
      unit: vMax.unit
    })
  }
  if (temperature.length) {
    const tMax = temperature.reduce((a, b) => (a.stats.latest > b.stats.latest ? a : b))
    evidence.push({
      kind: 'timeseries',
      sensor: tMax.sensorName,
      tag: tMax.tag,
      text: `${windowLabel}最高温度 ${tMax.stats.latest} ${tMax.unit}（均值 ${tMax.stats.mean}），状态：${tMax.status}`,
      value: tMax.stats.latest,
      unit: tMax.unit
    })
  }
  if (oil.length) {
    const o = oil[0]
    evidence.push({
      kind: 'timeseries',
      sensor: o.sensorName,
      tag: o.tag,
      text: `${o.sensorName} 最新值 ${o.stats.latest} ${o.unit}，状态：${o.status}`
    })
  }
  alarms.slice(0, 3).forEach((a) => {
    evidence.push({ kind: 'alarm', code: a.code, text: `报警 ${a.code} [${a.level}] ${a.message}（${a.occurred_at}）` })
  })

  if (vibRising && tempHigh) {
    hypotheses.push({
      cause: '轴承磨损 / 润滑不良',
      confidence: 0.82,
      basis: `振动升高（最大 ${maxVib} mm/s）伴随轴承温度升高，符合滚动轴承磨损或润滑不足的特征`
    })
  }
  if (oilAbnormal) {
    hypotheses.push({
      cause: '润滑失效 / 密封泄漏（油液污染）',
      confidence: 0.7,
      basis: '油液水分或铁谱指标异常，提示润滑劣化或密封泄漏'
    })
  }
  if (vibRising && currentHigh) {
    hypotheses.push({
      cause: '转子不平衡 / 联轴器对中不良',
      confidence: 0.58,
      basis: '振动与电流同步上升，需排查转子不平衡或对中偏差'
    })
  }
  if (tempHigh && currentHigh && !vibRising) {
    hypotheses.push({
      cause: '冷却不足或过载运行',
      confidence: 0.6,
      basis: '温度与电流升高而振动未见明显上升，优先排查冷却与负载'
    })
  }
  if (!hypotheses.length) {
    hypotheses.push({
      cause: '未发现明确故障模式',
      confidence: 0.35,
      basis: '关键测点未触发阈值或趋势告警，建议继续观察并核对人工点检记录'
    })
  }
  hypotheses.sort((a, b) => b.confidence - a.confidence)

  const top = hypotheses[0]
  const recommendations = []
  if (/轴承|润滑/.test(top.cause)) {
    recommendations.push(
      { priority: 'P1', action: '安排停机窗口检查轴承游隙与滚道磨损，取油样做铁谱分析', owner: '设备工程师', timing: '24 小时内' },
      { priority: 'P1', action: '按设备手册补加/更换指定牌号润滑脂，核对润滑周期', owner: '点检员', timing: '当班' },
      { priority: 'P2', action: '检查联轴器对中与地脚螺栓紧固状态', owner: '检修班组', timing: '本周内' }
    )
  } else if (/不平衡|对中/.test(top.cause)) {
    recommendations.push(
      { priority: 'P1', action: '做动平衡测试并复核联轴器对中数据', owner: '设备工程师', timing: '48 小时内' },
      { priority: 'P2', action: '检查叶轮/转子结垢与磨损情况', owner: '检修班组', timing: '下次停机' }
    )
  } else if (/冷却|过载/.test(top.cause)) {
    recommendations.push(
      { priority: 'P1', action: '检查冷却水流量与换热器结垢情况', owner: '设备工程师', timing: '当班' },
      { priority: 'P2', action: '核对当前负载与额定参数，评估降载运行', owner: '工艺工程师', timing: '24 小时内' }
    )
  } else {
    recommendations.push({ priority: 'P2', action: '保持监测频率，下一班复核测点数据与点检记录', owner: '点检员', timing: '每班' })
  }

  const relatedCases = cases.slice(0, 3).map((c) => ({
    id: c.id,
    title: c.title,
    summary: c.summary || c.content,
    similarity: c.score ?? null
  }))

  const manualReview = [
    '现场核对设备实际运行声音与振动手感，确认测点安装与采样有效',
    '核对检修记录与备件库存后再确认维修方案',
    '工单草案须经设备主管审批后下发 CMMS，禁止自动写回'
  ]

  return {
    equipment: equipment ? { id: equipment.id, code: equipment.code, name: equipment.name, line: equipment.line, criticality: equipment.criticality } : null,
    window: windowLabel,
    summary: abnormal.length
      ? `在${windowLabel}内发现 ${abnormal.length} 项异常测点，主要根因为「${top.cause}」（置信度 ${round(top.confidence * 100, 0)}%）。建议按方案核查并生成工单草案进入审批。`
      : `在${windowLabel}内未发现超过阈值的测点异常，设备运行平稳，建议维持常规点检频率。`,
    sensorEvaluations: evaluations,
    abnormalCount: abnormal.length,
    alarmCount: alarmEvaluations.length,
    warningCount: warningEvaluations.length,
    evidence,
    hypotheses,
    recommendations,
    relatedCases,
    citations: clauses,
    manualReview,
    confidence: top.confidence,
    workOrderDraft: {
      title: `【${equipment?.code || ''}】${top.cause}检查与处理`,
      type: /轴承|润滑/.test(top.cause) ? '维修工单' : '检查工单',
      priority: alarmEvaluations.length ? '高' : '中',
      assigneeRole: '设备工程师',
      targetSystem: 'CMMS',
      estimatedHours: 4,
      parts: /轴承|润滑/.test(top.cause) ? ['轴承润滑脂（按手册牌号）', '轴承（备件库核对）'] : [],
      safetyNotes: '执行检修前办理停机挂牌上锁（LOTO），确认能量隔离；禁止在运行状态下调整联轴器。'
    }
  }
}
