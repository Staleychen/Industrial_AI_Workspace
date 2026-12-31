import React from 'react'
import { Tag, Table, Collapse, Steps, Alert, Descriptions, List } from 'antd'
import { CheckCircleFilled, ExclamationCircleFilled } from '@ant-design/icons'
import MarkdownView from './MarkdownView'
import CitationList from './CitationList'
import { StatusTag, KeyValue, renderValue } from './common'

export const ARTIFACT_TYPE_LABEL: Record<string, string> = {
  '8d_report': '8D 报告',
  diagnosis_report: '设备诊断报告',
  work_order_draft: '工单草案',
  sop_card: 'SOP 操作卡',
  shift_summary: '班前会 / 交接班记录',
  training_qa: '安全问答记录',
  training_quiz: '安全考核试卷',
  quiz_result: '安全考核结果',
  energy_report: '能耗分析报告',
  kitting_report: '齐套跟单报告',
  design_review_draft: '设计变更影响分析草稿',
  dispatch_report: '跨系统综合调度报告'
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6, color: 'var(--openwork-heading-color)' }}>{title}</div>
      {children}
    </div>
  )
}

function CitationBlock({ citations }: { citations?: any[] }) {
  if (!citations || !citations.length) return null
  const isString = typeof citations[0] === 'string'
  if (isString) {
    return (
      <Section title="引用依据">
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {citations.map((c: string, i: number) => (
            <li key={i} style={{ fontSize: 13 }}>
              {c}
            </li>
          ))}
        </ul>
      </Section>
    )
  }
  return (
    <Section title={`引用来源（${citations.length}）`}>
      <CitationList citations={citations} />
    </Section>
  )
}

function ReviewPoints({ points }: { points?: string[] }) {
  if (!points || !points.length) return null
  return (
    <Section title="人工复核点">
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {points.map((p: string, i: number) => (
          <li key={i} style={{ fontSize: 13 }}>
            {p}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function DeviationsTable({ deviations }: { deviations?: any[] }) {
  if (!deviations || !deviations.length) return null
  return (
    <Table
      size="small"
      pagination={false}
      rowKey={(r: any) => r.param}
      dataSource={deviations}
      columns={[
        { title: '过程参数', dataIndex: 'param' },
        { title: '实际值', dataIndex: 'actual' },
        { title: '标准', dataIndex: 'target', render: (v: any, r: any) => (r.range ? `${r.range[0]} ~ ${r.range[1]}` : v) },
        { title: '偏差', dataIndex: 'deviationPct', render: (v: number) => `${v > 0 ? '+' : ''}${v}%` },
        {
          title: '判定',
          dataIndex: 'outOfRange',
          render: (v: boolean) =>
            v ? (
              <Tag color="red" icon={<ExclamationCircleFilled />} style={{ marginInlineEnd: 0 }}>
                超出标准范围
              </Tag>
            ) : (
              <Tag color="green" icon={<CheckCircleFilled />} style={{ marginInlineEnd: 0 }}>
                范围内
              </Tag>
            )
        }
      ]}
    />
  )
}

function EightDView({ data }: { data: Record<string, any> }) {
  return (
    <div className="wb-grid wb-grid-2">
      {Object.entries(data).map(([k, v]: [string, any]) => (
        <div key={k} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', background: '#fbfcfe' }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{v?.title || k.toUpperCase()}</div>
          <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4, whiteSpace: 'pre-wrap' }}>
            {Array.isArray(v?.content) ? v.content.map((c: string, i: number) => <div key={i}>· {c}</div>) : v?.content}
          </div>
          {v?.verification ? <div className="wb-subtle" style={{ marginTop: 4 }}>验证：{v.verification}</div> : null}
          {v?.owner ? <div className="wb-subtle" style={{ marginTop: 2 }}>责任：{v.owner}</div> : null}
          {typeof v?.confidence === 'number' ? <div className="wb-subtle" style={{ marginTop: 2 }}>置信度：{Math.round(v.confidence * 100)}%</div> : null}
        </div>
      ))}
    </div>
  )
}

function DispatchReportView({ data }: { data: Record<string, any> }) {
  const steps: any[] = data.steps || []
  const insights: any[] = data.insights || []
  const meta = data.metrics || {}
  const levelTag: Record<string, { color: string; label: string }> = {
    risk: { color: 'red', label: '风险' },
    warn: { color: 'orange', label: '关注' },
    ok: { color: 'green', label: '有利' },
    info: { color: 'blue', label: '信息' }
  }
  return (
    <>
      {data.summary ? <MarkdownView content={data.summary} /> : null}
      <Section title="调度信息">
        <Descriptions size="small" column={2} bordered>
          <Descriptions.Item label="调度编号">{data.dispatchCode || '-'}</Descriptions.Item>
          <Descriptions.Item label="场景">{data.scenarioTitle || data.scenarioKey || '-'}</Descriptions.Item>
          <Descriptions.Item label="模型">{data.model?.name || '-'}{data.provider ? ` · ${data.provider}` : ''}</Descriptions.Item>
          <Descriptions.Item label="路由依据">{data.model?.routeReason || '-'}</Descriptions.Item>
          <Descriptions.Item label="协同系统" span={2}>
            {(data.systems || []).map((s: any) => (
              <Tag key={s.id} style={{ marginBottom: 2 }}>{s.code} · {s.protocol}</Tag>
            ))}
          </Descriptions.Item>
          <Descriptions.Item label="调用统计" span={2}>
            {steps.length} 步工具调用 · {meta.recordCount ?? '-'} 条业务记录 · {meta.totalTokens ?? '-'} tokens · 用时 {((meta.durationMs || 0) / 1000).toFixed(2)} s
          </Descriptions.Item>
        </Descriptions>
      </Section>
      {insights.length ? (
        <Section title={`跨系统发现与风险（${insights.length}）`}>
          {insights.map((ins: any, i: number) => {
            const t = levelTag[ins.level] || levelTag.info
            return (
              <div key={i} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  <Tag color={t.color} style={{ marginInlineEnd: 6 }}>{t.label}</Tag>
                  {ins.title}
                </div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 3 }}>{ins.text}</div>
              </div>
            )
          })}
        </Section>
      ) : null}
      {steps.length ? (
        <Section title={`跨系统工具调用轨迹（${steps.length} 步）`}>
          <Collapse
            size="small"
            items={steps.map((s: any) => {
              const records = s.records || []
              const keys = records[0] ? Object.keys(records[0]).filter((k) => !k.startsWith('__')).slice(0, 8) : []
              return {
                key: String(s.seq),
                label: (
                  <span style={{ fontSize: 13 }}>
                    <Tag style={{ marginInlineEnd: 6 }}>{s.systemCode}</Tag>
                    <strong>{s.action}</strong>
                    <span className="wb-subtle" style={{ marginLeft: 8 }}>{s.total} 条 · {s.durationMs} ms</span>
                  </span>
                ),
                children: (
                  <div>
                    <div className="wb-mono" style={{ color: 'var(--color-text-3)', marginBottom: 6 }}>{s.query}</div>
                    <div style={{ fontSize: 13, marginBottom: 4 }}><b>关键发现：</b>{s.highlight}</div>
                    <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: keys.length ? 8 : 0 }}>{s.summary}</div>
                    {keys.length ? (
                      <Table
                        size="small"
                        pagination={false}
                        rowKey={(_, i) => String(i)}
                        dataSource={records}
                        scroll={{ x: 'max-content' }}
                        columns={keys.map((k) => ({
                          title: k,
                          dataIndex: k,
                          render: (v: any) => (v === null || v === undefined ? '-' : typeof v === 'object' ? JSON.stringify(v) : String(v))
                        }))}
                      />
                    ) : null}
                  </div>
                )
              }
            })}
          />
        </Section>
      ) : null}
      {data.recommendations?.length ? (
        <Section title="建议动作">
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            {data.recommendations.map((r: string, i: number) => (
              <li key={i} style={{ fontSize: 13, marginBottom: 3 }}>{r}</li>
            ))}
          </ol>
        </Section>
      ) : null}
      <ReviewPoints points={data.manualReview} />
    </>
  )
}

export function ArtifactBody({ artifact }: { artifact: any }) {
  const c = artifact?.content || artifact || {}
  switch (artifact?.type) {
    case 'dispatch_report':
      return <DispatchReportView data={c} />
    case '8d_report':
      return (
        <>
          {c.summary ? <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{c.summary}</span>} /> : null}
          {c.defect ? (
            <Section title="问题描述（D2）">
              <Descriptions size="small" column={2} bordered>
                <Descriptions.Item label="缺陷编号">{c.defect.code}</Descriptions.Item>
                <Descriptions.Item label="批次">{c.defect.batchNo}</Descriptions.Item>
                <Descriptions.Item label="产品">{c.defect.product}</Descriptions.Item>
                <Descriptions.Item label="缺陷类型">{c.defect.defectType}</Descriptions.Item>
                <Descriptions.Item label="数量">{c.defect.qty}</Descriptions.Item>
                <Descriptions.Item label="严重度">{c.defect.severity}</Descriptions.Item>
                <Descriptions.Item label="发生工位" span={2}>
                  {c.defect.station}
                </Descriptions.Item>
                <Descriptions.Item label="详细描述" span={2}>
                  {c.defect.description}
                </Descriptions.Item>
              </Descriptions>
            </Section>
          ) : null}
          {c.complaint ? (
            <Section title="关联客诉">
              <div className="wb-muted" style={{ fontSize: 13 }}>
                {c.complaint.code} · {c.complaint.customer}：{c.complaint.symptom}
              </div>
            </Section>
          ) : null}
          {c.deviations ? (
            <Section title="过程参数偏差（程序计算）">
              <DeviationsTable deviations={c.deviations} />
            </Section>
          ) : null}
          {c.evidence ? (
            <Section title="证据链">
              {c.evidence.map((e: any, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                  · {e.text || e}
                </div>
              ))}
            </Section>
          ) : null}
          {c.eightD ? (
            <Section title="8D 报告（D1–D8）">
              <EightDView data={c.eightD} />
            </Section>
          ) : null}
          {c.correctiveActions ? (
            <Section title="纠正措施清单">
              <Table
                size="small"
                pagination={false}
                rowKey={(r: any) => `${r.action}-${r.owner || ''}`}
                dataSource={c.correctiveActions}
                columns={[
                  { title: '措施', dataIndex: 'action' },
                  { title: '责任人', dataIndex: 'owner', width: 110 },
                  { title: '时限', dataIndex: 'due', width: 90 },
                  { title: '验证方式', dataIndex: 'verification' }
                ]}
              />
            </Section>
          ) : null}
          <CitationBlock citations={c.citations} />
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'diagnosis_report':
      return (
        <>
          {c.summary ? <Alert type="warning" showIcon message={<span style={{ fontSize: 13 }}>{c.summary}</span>} /> : null}
          {c.equipment ? (
            <Section title="诊断对象">
              <KeyValue label="设备" value={`${c.equipment.code} ${c.equipment.name}`} />
              <KeyValue label="产线" value={c.equipment.line} />
              <KeyValue label="时间窗" value={c.window || '-'} />
            </Section>
          ) : null}
          {c.hypotheses ? (
            <Section title="根因假设">
              {c.hypotheses.map((h: any, i: number) => (
                <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: '#fbfcfe' }}>
                  <div className="wb-flex-between">
                    <strong style={{ fontSize: 13 }}>{h.cause}</strong>
                    <Tag color={h.confidence >= 0.75 ? 'red' : 'orange'} style={{ marginInlineEnd: 0 }}>
                      置信度 {Math.round(h.confidence * 100)}%
                    </Tag>
                  </div>
                  <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 2 }}>{h.basis}</div>
                </div>
              ))}
            </Section>
          ) : null}
          {c.evidence ? (
            <Section title="证据（测点快照 / 报警 / 数据）">
              {c.evidence.map((e: any, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                  · {e.text || e}
                </div>
              ))}
            </Section>
          ) : null}
          {c.sensorEvaluations ? (
            <Section title="测点评测（确定性计算）">
              <Table
                size="small"
                pagination={false}
                rowKey={(r: any) => r.sensorId || r.tag}
                dataSource={c.sensorEvaluations}
                columns={[
                  { title: '测点', dataIndex: 'sensorName' },
                  { title: '位号', dataIndex: 'tag' },
                  { title: '最新值', render: (_: any, r: any) => `${r.lastValue} ${r.unit}` },
                  { title: '均值 / 阈值', render: (_: any, r: any) => `${r.stats?.mean} / ${r.warnHigh ?? '-'}~${r.alarmHigh ?? '-'}` },
                  { title: '趋势', render: (_: any, r: any) => { const slope = Number(r.trend?.slopePerStep ?? r.trend?.slope ?? 0); return r.trend?.rising || slope > 0 ? '上升' : slope < 0 ? '下降' : '平稳' } },
                  { title: '状态', dataIndex: 'status', render: (v: string) => <StatusTag status={v === 'alarm' ? '报警' : v === 'warning' ? '预警' : '正常'} /> }
                ]}
              />
            </Section>
          ) : null}
          {c.recommendations ? (
            <Section title="处理建议 / 维修方案">
              {c.recommendations.map((r: any, i: number) => (
                <div key={i} style={{ fontSize: 13, display: 'flex', gap: 8, padding: '3px 0' }}>
                  <Tag color={r.priority === 'P1' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>
                    {r.priority}
                  </Tag>
                  <span>
                    {r.action} <span className="wb-subtle">（{r.owner} · {r.timing}）</span>
                  </span>
                </div>
              ))}
            </Section>
          ) : null}
          {c.relatedCases?.length ? (
            <Section title="相似历史案例">
              {c.relatedCases.map((rc: any, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                  · <strong>{rc.title}</strong>：{rc.summary}
                </div>
              ))}
            </Section>
          ) : null}
          <CitationBlock citations={c.citations} />
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'work_order_draft': {
      const { tasks, parts, ...rest } = c
      const entries = Object.entries(rest).filter(([k, v]) => v !== undefined && v !== null && v !== '' && !['tasks', 'parts', 'receipt', 'summary'].includes(k))
      return (
        <>
          {entries.length ? (
            <Descriptions size="small" column={2} bordered>
              {entries.map(([k, v]) => (
                <Descriptions.Item key={k} label={k} span={typeof v === 'object' ? 2 : 1}>
                  {renderValue(v)}
                </Descriptions.Item>
              ))}
            </Descriptions>
          ) : null}
          {tasks?.length ? (
            <Section title="工单作业步骤">
              <ol style={{ margin: 0, paddingLeft: 18 }}>
                {tasks.map((t: string, i: number) => (
                  <li key={i} style={{ fontSize: 13 }}>
                    {t}
                  </li>
                ))}
              </ol>
            </Section>
          ) : null}
          {parts?.length ? (
            <Section title="备件建议">
              <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                {parts.map((p: string, i: number) => (
                  <Tag key={i}>{p}</Tag>
                ))}
              </div>
            </Section>
          ) : null}
          {c.safetyNotes ? <Alert style={{ marginTop: 12 }} type="warning" showIcon message={<span style={{ fontSize: 13 }}>{c.safetyNotes}</span>} /> : null}
          {c.receipt ? (
            <Section title="执行回执">
              <Alert
                type="success"
                showIcon
                message={<span style={{ fontSize: 13 }}>{c.receipt.system} 回执：{c.receipt.receiptNo} · {c.receipt.message || '已受理'}</span>}
                description={c.receipt.readBack ? <span className="wb-muted">回读：{JSON.stringify(c.receipt.readBack)}</span> : null}
              />
            </Section>
          ) : null}
        </>
      )
    }
    case 'sop_card':
      return (
        <>
          {c.answer ? <MarkdownView content={c.answer} /> : null}
          {c.comparisons?.length ? (
            <Section title="实际参数 vs 标准窗口（程序比对）">
              <Table
                size="small"
                pagination={false}
                rowKey={(r: any) => r.name || r.param}
                dataSource={c.comparisons}
                columns={[
                  { title: '参数', render: (_: any, r: any) => r.name || r.param },
                  { title: '实际值', render: (_: any, r: any) => `${r.value}${r.unit || ''}` },
                  { title: '标准窗口', render: (_: any, r: any) => (r.min !== undefined ? `${r.min} ~ ${r.max}${r.unit || ''}` : '-') },
                  { title: '偏差', render: (_: any, r: any) => (r.deviationPct !== null && r.deviationPct !== undefined ? `${r.deviationPct > 0 ? '+' : ''}${r.deviationPct}%` : '-') },
                  { title: '判定', render: (_: any, r: any) => (r.outOfRange ? <Tag color="red">超出标准范围</Tag> : <Tag color="green">{r.status || '范围内'}</Tag>) }
                ]}
              />
            </Section>
          ) : null}
          {c.steps?.length ? (
            <Section title="工步要点">
              {(Array.isArray(c.steps) && typeof c.steps[0] === 'string' ? c.steps.map((s: string, i: number) => ({ stepNo: i + 1, title: s })) : c.steps).map((s: any) => (
                <div key={s.stepNo} style={{ fontSize: 13, padding: '4px 0', borderBottom: '1px dashed var(--border)' }}>
                  <strong>
                    步骤 {s.stepNo}：{s.title}
                  </strong>
                  {s.params?.length ? (
                    <div className="wb-muted" style={{ fontSize: 12.5 }}>
                      {s.params.map((p: any) => `${p.name} ${p.min ?? ''}~${p.max ?? ''}${p.unit || ''}`).join('，')}
                    </div>
                  ) : null}
                  {s.cautions ? <div className="wb-subtle">{s.cautions}</div> : null}
                </div>
              ))}
            </Section>
          ) : null}
          {c.changeAssessmentDraft ? (
            <Section title="变更评估草稿">
              <div className="wb-info-strip">
                <strong>{c.changeAssessmentDraft.title || '变更评估'}</strong>
                <div style={{ marginTop: 4 }}>{c.changeAssessmentDraft.summary}</div>
                {c.changeAssessmentDraft.approvalPath ? <div style={{ marginTop: 4 }}>审批路径：{c.changeAssessmentDraft.approvalPath}</div> : null}
                {c.changeAssessmentDraft.rollback ? <div style={{ marginTop: 2 }}>回退方案：{c.changeAssessmentDraft.rollback}</div> : null}
                {c.changeAssessmentDraft.impacts?.length ? (
                  <div style={{ marginTop: 4 }}>
                    {c.changeAssessmentDraft.impacts.map((i: any, idx: number) => (
                      <span key={idx} style={{ marginRight: 12 }}>
                        {i.dimension}：{i.level}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </Section>
          ) : null}
          <CitationBlock citations={c.citations} />
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'shift_summary':
      return (
        <>
          {c.summary ? <MarkdownView content={c.summary} /> : null}
          {c.kpiSummary ? (
            <Section title="关键指标（程序计算）">
              <div className="wb-grid wb-grid-4">
                <div className="wb-card" style={{ padding: 10 }}>
                  <div className="wb-subtle">OEE</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{((c.kpiSummary.avgOee || 0) * 100).toFixed(1)}%</div>
                </div>
                <div className="wb-card" style={{ padding: 10 }}>
                  <div className="wb-subtle">一次通过率</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{((c.kpiSummary.avgFpy || 0) * 100).toFixed(1)}%</div>
                </div>
                <div className="wb-card" style={{ padding: 10 }}>
                  <div className="wb-subtle">停机</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{c.kpiSummary.totalDownMinutes} 分钟</div>
                </div>
                <div className="wb-card" style={{ padding: 10 }}>
                  <div className="wb-subtle">产量</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{c.kpiSummary.totalOutput} 件</div>
                </div>
              </div>
            </Section>
          ) : null}
          {c.anomalies?.length ? (
            <Section title={`异常清单（${c.anomalies.length}）`}>
              {c.anomalies.map((a: any, i: number) => (
                <div key={i} style={{ fontSize: 13, padding: '4px 0' }}>
                  <Tag color={a.severity === 'high' ? 'red' : 'orange'} style={{ marginInlineEnd: 6 }}>
                    {a.kind}
                  </Tag>
                  {a.text}
                </div>
              ))}
            </Section>
          ) : null}
          {c.handover ? (
            <Section title="交接班记录">
              <KeyValue label="重点事项" value={(c.handover.mustKnow || []).join('；')} />
              <KeyValue label="接班待办" value={(c.handover.todo || []).join('；')} />
              {c.handover.safety ? <KeyValue label="安全提示" value={c.handover.safety} /> : null}
            </Section>
          ) : null}
          <CitationBlock citations={c.citations} />
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'training_qa':
      return (
        <>
          {c.question ? <KeyValue label="问题" value={c.question} /> : null}
          {c.answer ? <MarkdownView content={c.answer} /> : null}
          {c.hazards?.length ? (
            <Section title="相关隐患提示">
              {c.hazards.map((h: any, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                  · {h.title}（{h.level}）— {h.suggestion}
                </div>
              ))}
            </Section>
          ) : null}
          <CitationBlock citations={c.citations} />
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'training_quiz':
      return (
        <>
          <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{c.note || '答案由后端评分，80 分及格。'}</span>} />
          {(c.questions || []).map((q: any, idx: number) => (
            <div key={q.id} style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {idx + 1}. [{q.category}] {q.question}
              </div>
              <div style={{ marginTop: 4, paddingLeft: 12 }}>
                {(q.options || []).map((o: string, oi: number) => (
                  <div key={oi} className="wb-muted" style={{ fontSize: 13 }}>
                    {o}
                  </div>
                ))}
              </div>
              <div className="wb-subtle" style={{ marginTop: 2 }}>
                难度：{q.difficulty} ｜ 依据：{q.refClause}
              </div>
            </div>
          ))}
        </>
      )
    case 'quiz_result':
      return (
        <>
          <div className="wb-flex" style={{ gap: 16 }}>
            <div style={{ fontSize: 40, fontWeight: 700, color: c.passed ? '#3CAD87' : '#E45757' }}>{c.score} 分</div>
            <div>
              <div>
                <StatusTag status={c.passed ? '已通过' : '未通过'} />
                <span className="wb-muted" style={{ marginLeft: 8 }}>
                  答对 {c.correct}/{c.total}
                </span>
              </div>
              <div className="wb-muted" style={{ fontSize: 13, marginTop: 2 }}>
                考核人：{c.examinee} · {c.suggestion}
              </div>
            </div>
          </div>
          <Section title="答题详情">
            {(c.details || []).map((d: any, i: number) => (
              <div key={i} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                <div className="wb-flex">
                  {d.isCorrect ? <CheckCircleFilled style={{ color: '#3CAD87' }} /> : <ExclamationCircleFilled style={{ color: '#E45757' }} />}
                  <span>
                    {i + 1}. {d.question}
                  </span>
                </div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginLeft: 20 }}>
                  作答：{d.userAnswer || '未作答'} ｜ 正确答案：{d.correctAnswer} ｜ {d.explanation}（{d.refClause}）
                </div>
              </div>
            ))}
          </Section>
        </>
      )
    case 'energy_report':
      return (
        <>
          {c.summary ? <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{c.summary}</span>} /> : null}
          {c.lineSummary?.length ? (
            <Section title="分线能耗对比">
              <Table
                size="small"
                pagination={false}
                rowKey={(r: any) => r.line}
                dataSource={c.lineSummary}
                columns={[
                  { title: '产线', dataIndex: 'line' },
                  { title: '用电 (kWh)', dataIndex: 'kwh' },
                  { title: '基线 (kWh)', dataIndex: 'baseline' },
                  { title: '偏差', dataIndex: 'deviationPct', render: (v: number) => `${v > 0 ? '+' : ''}${v}%` }
                ]}
              />
            </Section>
          ) : null}
          {c.explanations?.length ? (
            <Section title="异常解释">
              {c.explanations.map((e: any, i: number) => (
                <div key={i} style={{ fontSize: 13, padding: '5px 0' }}>
                  <Tag color={e.deviationPct > 10 ? 'red' : 'orange'} style={{ marginInlineEnd: 6 }}>
                    {e.date} · {e.line} {e.area} +{e.deviationPct}%
                  </Tag>
                  {e.explanation}
                  <div className="wb-subtle">核实：{e.verify}</div>
                </div>
              ))}
            </Section>
          ) : null}
          {c.actions?.length ? (
            <Section title="节能措施建议">
              {c.actions.map((a: any, i: number) => (
                <div key={i} style={{ fontSize: 13, padding: '4px 0' }}>
                  · {a.action} <span className="wb-subtle">（预计节电 {a.expectedSavingKwh} kWh，{a.owner}）</span>
                </div>
              ))}
            </Section>
          ) : null}
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'kitting_report':
      return (
        <>
          {c.summary ? <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{c.summary}</span>} /> : null}
          {c.risky?.length ? (
            <Section title="缺料风险订单">
              {c.risky.map((r: any) => (
                <div key={r.order_no} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                  <div className="wb-flex-between">
                    <strong>{r.order_no}</strong>
                    <span>
                      <Tag color={r.risk === '高' ? 'red' : 'orange'}>{r.risk}风险</Tag>
                      <span className="wb-subtle">需求 {r.required_date}</span>
                    </span>
                  </div>
                  {(r.kits || []).filter((k: any) => k.shortage > 0).map((k: any) => (
                    <div key={k.material} className="wb-muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                      {k.material}：需求 {k.required}，可用 {k.available}，缺口 {k.shortage} {k.unit || ''}；供应商 {k.supplier}，预计到货 {k.eta || '未确认'}{k.delayDays ? `，延迟 ${k.delayDays} 天` : ''}
                    </div>
                  ))}
                </div>
              ))}
            </Section>
          ) : null}
          {c.followUps?.length ? (
            <Section title="跟单动作">
              {c.followUps.map((f: any, i: number) => (
                <div key={i} style={{ fontSize: 13, padding: '3px 0' }}>
                  · {f.orderNo} · {f.material}（缺口 {f.shortage}）：{f.action}
                </div>
              ))}
            </Section>
          ) : null}
          <ReviewPoints points={c.manualReview} />
        </>
      )
    case 'design_review_draft':
      return (
        <>
          <Alert type="warning" showIcon message={<span style={{ fontSize: 13 }}>研发设计辅助为 P2 观察储备场景，结果仅用于可行性试点，不替代正式设计校核与变更审批。</span>} />
          {c.question ? <KeyValue label="检索主题" value={c.question} /> : null}
          <CitationBlock citations={c.citations} />
        </>
      )
    default:
      return <pre className="wb-mono" style={{ whiteSpace: 'pre-wrap', background: '#f7f9fc', padding: 12, borderRadius: 8 }}>{JSON.stringify(c, null, 2)}</pre>
  }
}

export default function ArtifactViewer({ artifact, showMeta = true }: { artifact: any; showMeta?: boolean }) {
  const c = artifact?.content || {}
  return (
    <div>
      {showMeta ? (
        <div className="wb-flex-between" style={{ marginBottom: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontWeight: 650, fontSize: 15 }}>{artifact.title}</div>
            <div className="wb-subtle" style={{ marginTop: 2 }}>
              {artifact.code} · {ARTIFACT_TYPE_LABEL[artifact.type] || artifact.type} · v{artifact.version || 1}
              {artifact.signedBy ? ` · 已由 ${artifact.signedBy} 签署` : ''}
            </div>
          </div>
          <div className="wb-flex">
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              {ARTIFACT_TYPE_LABEL[artifact.type] || artifact.type}
            </Tag>
            <StatusTag status={artifact.status} />
          </div>
        </div>
      ) : null}
      <ArtifactBody artifact={artifact} />
      <Collapse
        ghost
        size="small"
        style={{ marginTop: 12 }}
        items={[
          {
            key: 'json',
            label: <span className="wb-subtle">查看结构化数据（JSON）</span>,
            children: (
              <pre className="wb-mono" style={{ whiteSpace: 'pre-wrap', background: '#f7f9fc', padding: 12, borderRadius: 8, maxHeight: 320, overflow: 'auto' }}>
                {JSON.stringify(c, null, 2)}
              </pre>
            )
          }
        ]}
      />
    </div>
  )
}
