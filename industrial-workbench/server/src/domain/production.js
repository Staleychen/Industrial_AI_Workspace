import { round, summarizeProduction } from './kpi.js'

// 生产报表与班前会：多源汇总（程序计算），异常识别，摘要生成
export function buildShiftReport({ shifts = [], kpiRows = [], alarms = [], defects = [], date = null }) {
  const day = date || (kpiRows[kpiRows.length - 1]?.date ?? shifts[0]?.date ?? new Date().toISOString().slice(0, 10))
  const kpi = kpiRows.filter((r) => r.date === day)
  const dayShifts = shifts.filter((s) => s.date === day)
  const dayAlarms = alarms.filter((a) => !a.occurred_at || String(a.occurred_at).slice(0, 10) === day)
  const dayDefects = defects.filter((d) => !d.found_at || String(d.found_at).slice(0, 10) === day)
  const hasKpi = kpi.length > 0
  const agg = hasKpi ? summarizeProduction(kpi) : null

  const anomalies = []
  dayShifts.forEach((s) => {
    if (s.output_qty < s.target_qty) {
      anomalies.push({
        kind: '产量',
        line: s.line,
        shift: s.shift,
        text: `${s.shift} ${s.line} 产量 ${s.output_qty} 件，低于目标 ${s.target_qty} 件（缺口 ${s.target_qty - s.output_qty} 件）`,
        severity: (s.target_qty - s.output_qty) / s.target_qty > 0.1 ? 'high' : 'medium'
      })
    }
  })
  ;(kpi || []).forEach((r) => {
    if (r.downtime_min > 45) {
      anomalies.push({ kind: '停机', line: '全厂', shift: '-', text: `${r.date} 停机 ${round(r.downtime_min, 0)} 分钟，可用率 ${round(r.availability * 100, 1)}%`, severity: 'high' })
    }
  })
  dayAlarms.slice(0, 2).forEach((a) => {
    anomalies.push({ kind: '设备报警', line: a.equipment_id || '-', shift: '-', text: `${a.code} [${a.level}] ${a.message}`, severity: a.level === '高' ? 'high' : 'medium' })
  })
  dayDefects.slice(0, 2).forEach((d) => {
    anomalies.push({ kind: '质量', line: d.station, shift: '-', text: `${d.batch_no} ${d.defect_type} ${d.qty} 件（${d.severity}）`, severity: d.severity === '高' ? 'high' : 'medium' })
  })

  const handover = {
    shift: '白班 → 夜班',
    date: day,
    mustKnow: [
      ...anomalies.slice(0, 4).map((a) => `[${a.kind}] ${a.text}`),
      '关键设备 M-101 振动趋势需持续关注（见设备诊断任务）'
    ],
    todo: [
      '夜班优先跟踪 P0 缺陷批次围堵措施执行情况',
      'M-101 振动与轴承温度每 2 小时复核一次，异常立即报告设备工程师'
    ],
    safety: '进入高炉区域作业须佩戴防护装备，动火作业提前办理许可。'
  }

  const summary = [
    `【班前会摘要 · ${day}】`,
    hasKpi
      ? `当日关键指标（${day}）：OEE ${round((agg.avgOee || 0) * 100, 1)}%，一次通过率 ${round((agg.avgFpy || 0) * 100, 1)}%，不良率 ${round((agg.avgDefectRate || 0) * 100, 2)}%，停机 ${agg.totalDownMinutes} 分钟，产量 ${agg.totalOutput} 件。`
      : `当日（${day}）无 KPI 日表数据，未使用其他日期数据替代；请核对数据采集范围。`,
    `识别异常 ${anomalies.length} 项：${anomalies.slice(0, 3).map((a) => `${a.kind} - ${a.text}`).join('；') || '无'}`,
    `交接重点：${handover.todo.slice(0, 2).join('；')}`
  ].join('\n')

  return {
    date: day,
    kpiSummary: agg,
    kpiRows: kpi,
    shifts: dayShifts,
    anomalies,
    handover,
    summary,
    citations: [],
    manualReview: ['数字由程序基于数据源计算，请核对数据采集完整性与口径', '交接班记录需班组长确认后归档'],
    confidence: 0.9,
    dataNote: '所有指标由确定性程序汇总计算，来源可追溯；不含生成式编造数据。'
  }
}
