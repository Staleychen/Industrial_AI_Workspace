import { round } from './kpi.js'

// 质量分析与 8D：批次参数偏差 + 同类缺陷/客诉匹配 + 确定性模板
export function analyzeQuality({
  defect,
  complaint = null,
  batches = [],
  similarDefects = [],
  clauses = [],
  spc = null
}) {
  const params = defect?.params || {}
  const actual = params.actual || {}
  const standard = params.standard || {}
  const deviations = Object.keys(actual).map((k) => {
    const a = Number(actual[k])
    const s = standard[k]
    const target = Number(s?.target ?? s?.value ?? s)
    const min = Number(s?.min ?? NaN)
    const max = Number(s?.max ?? NaN)
    const outOfRange = (Number.isFinite(min) && a < min) || (Number.isFinite(max) && a > max)
    let deviation = 0
    if (Number.isFinite(target) && target !== 0) {
      deviation = (a - target) / target
    } else if (outOfRange && Number.isFinite(max) && max > 0) {
      deviation = (a - max) / max
    } else if (outOfRange && Number.isFinite(min) && min !== 0) {
      deviation = (a - min) / Math.abs(min)
    }
    return {
      param: k,
      actual: a,
      target: Number.isFinite(target) ? target : null,
      range: Number.isFinite(min) && Number.isFinite(max) ? [min, max] : null,
      deviationPct: round(deviation * 100, 1),
      outOfRange: Boolean(outOfRange)
    }
  })
  const abnormalParams = deviations.filter((d) => d.outOfRange)

  const defectType = defect?.defect_type || '未知缺陷'
  const rootRuleMap = {
    烧结裂纹: { cause: '烧结温度偏高 / 冷却速率过快导致热应力开裂', verify: '核对烧结炉温曲线与冷却段速率，抽检同批次试样' },
    尺寸超差: { cause: '刀具磨损或夹具定位偏移', verify: '检查刀具寿命计数与夹具定位销磨损量' },
    划伤: { cause: '输送/装夹过程异物擦伤', verify: '检查输送带与工装表面异物、导轨毛刺' },
    气孔: { cause: '浇注温度偏低 / 孕育处理不足导致气体残留', verify: '复核浇注温度与孕育剂加入量记录' },
    漏检: { cause: '检验规程执行不到位或工装量具偏移', verify: '复检测量系统（MSA）与检验记录' }
  }
  const rule = rootRuleMap[defectType] || { cause: '多因素叠加，需按人机料法环测逐项排查', verify: '补充过程参数与现场记录核对' }

  const similarCount = similarDefects.length
  const sameBatch = defect?.batch_no ? batches.find((b) => b.batch_no === defect.batch_no) : null

  const evidence = []
  if (abnormalParams.length) {
    abnormalParams.forEach((p) => {
      evidence.push({
        kind: 'param',
        text: `过程参数「${p.param}」实际值 ${p.actual} 偏离标准 ${p.range ? `[${p.range[0]}, ${p.range[1]}]` : p.target}（偏差 ${p.deviationPct}%），样本来源：${defect.batch_no || '当前批次'}`
      })
    })
  }
  if (sameBatch) {
    evidence.push({ kind: 'batch', text: `批次 ${sameBatch.batch_no}：产品 ${sameBatch.product}，线别 ${sameBatch.line}，一次通过率 ${round((sameBatch.fpy || 0) * 100, 1)}%` })
  }
  if (complaint) {
    evidence.push({ kind: 'complaint', text: `客诉 ${complaint.code}：${complaint.customer} 反馈「${complaint.symptom}」，涉及批次 ${complaint.batch_no}` })
  }
  if (similarCount) {
    const refMs = defect?.found_at ? new Date(String(defect.found_at).replace(' ', 'T')).getTime() : Date.now()
    const recentCount = similarDefects.filter((d) => {
      if (d.code === defect?.code || !d.found_at) return false
      const t = new Date(String(d.found_at).replace(' ', 'T')).getTime()
      return Number.isFinite(t) && t <= refMs && refMs - t <= 30 * 24 * 3600 * 1000
    }).length
    evidence.push({ kind: 'history', text: `检索到 ${similarCount} 条同类历史缺陷记录，其中近 30 天 ${recentCount} 条` })
  }
  if (spc?.anomalies?.length) {
    evidence.push({ kind: 'spc', text: `SPC 判异：${spc.anomalies.slice(0, 2).map((a) => a.ruleText).join('；')}` })
  }

  const d = {
    d1: {
      title: 'D1 组建团队',
      content: '建议团队：质量工程师（组长）、工艺工程师、设备工程师、生产班组长、检验员；必要时邀请供应商质量代表。',
      owner: '质量工程师'
    },
    d2: {
      title: 'D2 问题描述',
      content: `批次 ${defect?.batch_no || '-'} 产品 ${defect?.product || '-'} 在 ${defect?.station || '-'} 发现「${defectType}」${defect?.qty || 0} 件（${defect?.description || '无补充描述'}）。${complaint ? `客户 ${complaint.customer} 反馈「${complaint.symptom}」。` : ''}`,
      isIsIsNot: `是：批次 ${defect?.batch_no || '-'}；否：其他批次暂未发现；发生位置：${defect?.station || '-'}`
    },
    d3: {
      title: 'D3 围堵措施',
      content: [
        `对在制品与库存同批次（${defect?.batch_no || '-'}）进行 100% 复检并隔离`,
        '追溯同时间段相邻批次，抽查关键过程参数',
        complaint ? '联系客户确认在途/已交付产品状态，必要时启动召回评估' : '通知仓储暂停该批次发运'
      ],
      containmentOwner: '质检班组长',
      effectiveDate: '立即执行（24 小时内完成排查）'
    },
    d4: {
      title: 'D4 根本原因',
      content: `${rule.cause}。${abnormalParams.length ? `关键偏差参数：${abnormalParams.map((p) => `${p.param}=${p.actual}（偏差 ${p.deviationPct}%）`).join('、')}。` : '过程参数未发现显著偏差，需进一步做现场验证。'}`,
      verification: rule.verify,
      confidence: abnormalParams.length ? 0.78 : similarCount > 2 ? 0.62 : 0.45
    },
    d5: {
      title: 'D5 永久纠正措施',
      content: abnormalParams.length
        ? abnormalParams.map((p) => `修订「${p.param}」控制限并纳入 SPC 在线监控，偏离时联动报警并锁定流转`).concat(['更新对应工序 SOP 并完成岗位培训考核'])
        : ['增加首件检验与巡检频次，更新检验指导书', '对相关岗位开展缺陷识别再培训'],
      owner: '工艺工程师 / 质量工程师'
    },
    d6: {
      title: 'D6 实施并验证',
      content: '连续跟踪 3 个批次的关键参数与一次通过率，确认缺陷率回归基线；验证记录附过程能力 Cpk。',
      validationPlan: '3 批次验证 + Cpk ≥ 1.33'
    },
    d7: {
      title: 'D7 预防再发',
      content: [
        '将本案纳入经验案例库，更新 FMEA 与检验规范',
        '横向展开至同类产线/设备，检查是否存在同样参数窗口风险',
        '在班前会宣贯并保留培训记录'
      ]
    },
    d8: {
      title: 'D8 表彰与结案',
      content: '团队复盘确认措施有效后关闭 8D；由质量经理审核签署，30 天后复查效果。'
    }
  }

  const correctiveActions = [
    ...abnormalParams.map((p) => ({
      action: `将「${p.param}」控制窗口收紧至标准范围并增加 SPC 监控`,
      owner: '工艺工程师',
      due: '7 天内',
      verification: '过程参数趋势图 + 首件检验记录'
    })),
    { action: '同批次 100% 复检与隔离', owner: '质检班组长', due: '立即', verification: '复检记录' },
    { action: '更新 SOP/检验规范并培训', owner: '质量工程师', due: '14 天内', verification: '培训签到与考核记录' }
  ]

  return {
    defect,
    complaint,
    deviations,
    abnormalParams,
    evidence,
    eightD: d,
    correctiveActions,
    citations: clauses,
    confidence: d.d4.confidence,
    manualReview: [
      '根因结论须由质量工程师现场确认并签字',
      '涉及客户放行/召回的决定必须由质量经理审批，不得自动执行',
      '质量放行与隔离解除必须人工签署'
    ],
    summary: `针对「${defectType}」缺陷（${defect?.qty || 0} 件）完成 8D 草案：${abnormalParams.length ? `发现 ${abnormalParams.length} 项过程参数超出标准范围，初步根因为「${rule.cause}」` : `未发现显著参数偏差，初步根因为「${rule.cause}」`}；已生成围堵措施与纠正措施清单，待质量工程师确认签字。`
  }
}
