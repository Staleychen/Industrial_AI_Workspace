import React, { useRef, useState } from 'react'
import { Alert, Button, Input, Spin, Tag } from 'antd'
import { message } from '../utils/feedback'
import {
  ApiOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  ExperimentOutlined,
  MinusCircleOutlined,
  ReloadOutlined,
  RobotOutlined,
  SendOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { StatusTag, formatDateTime, timeAgo } from './common'
import MarkdownView from './MarkdownView'

const QUICK_PROMPTS = [
  {
    label: '读取全部 11 个系统并逐一汇总',
    question: '请读取全部 11 个企业系统（MES、ERP、PLM、QMS、CMMS、LIMS、SCADA、OPC UA、MQTT、TSDB、WMS），逐一说明每套系统的资源类别、记录数，并各举一个当前真实数据示例，最后确认读取覆盖 11/11。'
  },
  {
    label: 'M-101 振动报警涉及哪些系统？',
    question: 'M-101 振动报警涉及哪些系统的数据？请读取相关系统，说明故障判断、备件库存是否满足检修以及生产影响。'
  },
  {
    label: '批次 B20261218 质量追溯',
    question: '批次 B20261218 烧结裂纹质量问题需要追溯哪些系统数据？请读取相关系统并给出根因、库存与客户流向。'
  },
  {
    label: '本周订单齐套与交付风险',
    question: '本周订单齐套与交付风险如何？请读取 ERP、MES、WMS、QMS 等系统数据，列出缺料缺口、受影响订单与建议。'
  },
  {
    label: '高能耗异常分析',
    question: '近 10 天高能耗异常是什么原因？请读取 TSDB、SCADA、MES、ERP、CMMS 等系统数据进行分析并给出节能建议。'
  }
]

export default function SystemQaPanel() {
  const statusLoader = useLoader('/systems/qa/status')
  const runsLoader = useLoader('/systems/qa/runs', { limit: 6 })
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const [showTrace, setShowTrace] = useState(true)
  const [loadingRunId, setLoadingRunId] = useState('')
  const askTokenRef = useRef(0)
  const openTokenRef = useRef(0)

  const status = statusLoader.data
  const runs: any[] = runsLoader.data?.runs || []
  const configured = Boolean(status?.configured)

  const ask = async (q?: string) => {
    const text = String(q !== undefined ? q : question).trim()
    if (!text) {
      message.warning('请输入需要读取企业系统回答的问题')
      return
    }
    if (q !== undefined) setQuestion(q)
    const token = ++askTokenRef.current
    openTokenRef.current += 1
    setLoadingRunId('')
    setAsking(true)
    setError('')
    setResult(null)
    try {
      const res = await api.post('/systems/qa', { question: text })
      if (token !== askTokenRef.current) return
      setResult(res)
      runsLoader.reload()
    } catch (e: any) {
      if (token !== askTokenRef.current) return
      setError(e.message || '跨系统问答调用失败')
      message.error(e.message || '跨系统问答调用失败')
    } finally {
      if (token === askTokenRef.current) setAsking(false)
    }
  }

  const openRun = async (item: any) => {
    if (asking) {
      message.warning('正在等待模型回答，请稍候…')
      return
    }
    if (item.id === result?.id) return
    const token = ++openTokenRef.current
    setLoadingRunId(item.id)
    try {
      const res = await api.get(`/systems/qa/runs/${item.id}`)
      if (token !== openTokenRef.current) return
      setResult(res)
      setQuestion(res.question || '')
      setError('')
    } catch (e: any) {
      if (token === openTokenRef.current) message.error(e.message || '加载问答记录失败')
    } finally {
      if (token === openTokenRef.current) setLoadingRunId('')
    }
  }

  const allSystems = result?.systemsAll?.length
    ? result.systemsAll
    : (result?.systemsRead || []).map((id: string) => ({ id, code: id.replace('conn_', '').toUpperCase(), name: id, color: '#8fa4c2' }))
  const readSet = new Set<string>(result?.systemsRead || [])

  return (
    <div className="wb-card qa-panel" style={{ borderTop: '3px solid #2A80E9' }}>
      <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
        <div className="wb-flex" style={{ alignItems: 'flex-start', gap: 10 }}>
          <div className="qa-icon">
            <RobotOutlined />
          </div>
          <div>
            <div style={{ fontWeight: 650, fontSize: 15.5, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              跨系统 AI 问答 · 读取全部企业系统
              <Tag color={configured ? 'green' : 'orange'} style={{ marginInlineEnd: 0 }}>
                {configured ? `${status.providerName} · ${status.model} 已连接` : '未配置外部大模型'}
              </Tag>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>只读工具调用</Tag>
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4, maxWidth: 920 }}>
              使用已配置的 {configured ? status.providerName : '外部大模型'}，通过受控函数调用（工具调用）按需读取 11 套企业系统的真实演示数据并回答：MES · ERP · PLM · QMS · CMMS · LIMS · SCADA · OPC UA · MQTT · TSDB · WMS。每次回答都会展示读取轨迹、覆盖系统与实际引用数据；工具全部只读，不创建审批、不写业务数据。
            </div>
          </div>
        </div>
        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
          <Button size="small" icon={<ReloadOutlined />} onClick={() => { statusLoader.reload(); runsLoader.reload() }}>刷新状态</Button>
        </div>
      </div>

      {!configured ? (
        <Alert
          style={{ marginTop: 12 }}
          type="warning"
          showIcon
          message={<span style={{ fontSize: 12.5 }}>未检测到外部大模型配置。请在 <span className="wb-mono">industrial-workbench/.env.local</span> 配置 <span className="wb-mono">LLM_BASE_URL / LLM_API_KEY / LLM_MODEL</span> 后重启服务（该文件已在 .gitignore 中忽略，不会进入版本库）。</span>}
        />
      ) : null}

      <div className="wb-flex" style={{ marginTop: 12, flexWrap: 'wrap', gap: 8 }}>
        {QUICK_PROMPTS.map((p) => (
          <button key={p.label} type="button" className="qa-prompt-chip" disabled={asking || !configured} onClick={() => ask(p.question)}>
            <ThunderboltOutlined /> {p.label}
          </button>
        ))}
      </div>

      <div style={{ marginTop: 12 }}>
        <Input.TextArea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          autoSize={{ minRows: 2, maxRows: 5 }}
          placeholder="输入需要跨系统读取数据回答的问题，例如：请读取全部 11 个企业系统，逐一说明核心资源与关键数据"
          disabled={asking}
        />
        <div className="wb-flex-between" style={{ marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
          <span className="wb-subtle">
            模型按需调用工具：列出/读取/查询系统资源、读取测点时序、执行只读综合调度分析；全程写审计。
          </span>
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={asking}
            disabled={!configured || !question.trim() || asking}
            onClick={() => ask()}
          >
            {asking ? '模型正在读取企业系统…' : '让 DeepSeek 读取系统并回答'}
          </Button>
        </div>
      </div>

      {asking ? (
        <div className="qa-loading">
          <Spin />
          <div style={{ marginTop: 8, fontWeight: 600, fontSize: 13 }}>正在调用 {status?.providerName || '外部模型'} 与系统工具…</div>
          <div className="wb-subtle" style={{ marginTop: 4 }}>
            模型规划 → 调用 list_systems / read_all_systems / query_resource / get_series 等只读工具 → 汇总回答
          </div>
        </div>
      ) : null}

      {error ? <Alert style={{ marginTop: 12 }} type="error" showIcon message={<span style={{ fontSize: 13 }}>{error}</span>} /> : null}

      {result ? (
        <div className="qa-result">
          <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div className="wb-subtle">{result.code} · {formatDateTime(result.createdAt)}</div>
              <div style={{ fontWeight: 650, fontSize: 14.5, marginTop: 2 }}>{result.question}</div>
            </div>
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>{result.providerName || result.provider} · {result.modelReturned || result.model}</Tag>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>{result.trace?.length || 0} 次工具调用</Tag>
              <Tag style={{ marginInlineEnd: 0 }}>{result.rounds} 轮</Tag>
              <Tag style={{ marginInlineEnd: 0 }}>{result.usage?.total_tokens || 0} tokens</Tag>
              <Tag style={{ marginInlineEnd: 0 }}>{(Number(result.durationMs || 0) / 1000).toFixed(1)} s</Tag>
            </div>
          </div>

          <Alert
            style={{ marginTop: 10 }}
            type={(result.systemsRead || []).length >= (result.totalSystems || 11) ? 'success' : 'info'}
            showIcon
            icon={(result.systemsRead || []).length >= (result.totalSystems || 11) ? <CheckCircleFilled /> : <ApiOutlined />}
            message={
              <span style={{ fontSize: 13 }}>
                {(result.systemsRead || []).length >= (result.totalSystems || 11)
                  ? `${result.providerName || '模型'} 已读取全部 ${result.totalSystems || 11} 套企业系统数据`
                  : `已读取 ${(result.systemsRead || []).length}/${result.totalSystems || 11} 套企业系统`}
                {' '}· 工具调用 {result.trace?.length || 0} 次 · 只读查询
              </span>
            }
          />
          <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
            {allSystems.map((s: any) => {
              const read = readSet.has(s.id)
              return (
                <span
                  key={s.id}
                  className={`qa-system-chip ${read ? 'read' : 'unread'}`}
                  title={read ? `已读取：${s.name}` : `未读取：${s.name}`}
                >
                  {read ? <CheckCircleFilled /> : <MinusCircleOutlined />} {s.code}
                </span>
              )
            })}
          </div>

          <div className="wb-card" style={{ marginTop: 12, padding: '12px 14px', background: '#fbfdff' }}>
            <MarkdownView content={result.answer || ''} />
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="wb-flex-between" style={{ marginBottom: 6 }}>
              <div className="wb-flex" style={{ gap: 6 }}>
                <ExperimentOutlined style={{ color: '#2A80E9' }} />
                <b style={{ fontSize: 13.5 }}>模型读取轨迹（{result.trace?.length || 0} 次工具调用）</b>
              </div>
              <Button size="small" type="link" onClick={() => setShowTrace((v) => !v)}>
                {showTrace ? '收起读取轨迹' : '展开读取轨迹'}
              </Button>
            </div>
            {showTrace ? (
              <div className="qa-trace-list">
                {(result.trace || []).map((t: any, i: number) => (
                  <div key={i} className="qa-trace-item">
                    <div className="qa-trace-index">{i + 1}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
                        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13 }}>{t.toolLabel || t.tool}</strong>
                          <span className="wb-mono" style={{ color: 'var(--color-text-3)' }}>{t.tool}</span>
                          {t.args && Object.keys(t.args).length ? (
                            <span className="wb-mono" style={{ color: 'var(--color-text-2)', wordBreak: 'break-all' }}>
                              {JSON.stringify(t.args).slice(0, 160)}
                            </span>
                          ) : null}
                        </div>
                        <span className="wb-subtle" style={{ whiteSpace: 'nowrap' }}>
                          <ClockCircleOutlined /> {t.durationMs} ms
                        </span>
                      </div>
                      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 3 }}>{t.summary}</div>
                      {t.systems?.length ? (
                        <div className="wb-flex" style={{ marginTop: 5, flexWrap: 'wrap', gap: 4 }}>
                          {t.systems.map((sid: string) => {
                            const sys = allSystems.find((s: any) => s.id === sid)
                            return <Tag key={sid} color="blue" style={{ marginInlineEnd: 0, fontSize: 11 }}>{sys?.code || sid}</Tag>
                          })}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: 14, borderTop: '1px dashed var(--border)', paddingTop: 10 }}>
        <div className="wb-flex-between" style={{ marginBottom: 6 }}>
          <b style={{ fontSize: 13 }}>最近跨系统问答记录</b>
          <span className="wb-subtle">共 {runs.length} 条</span>
        </div>
        {runs.length ? (
          <div className="wb-stack" style={{ gap: 6 }}>
            {runs.map((r: any) => (
              <div key={r.id} className={`qa-history-item ${result?.id === r.id ? 'active' : ''}`} onClick={() => openRun(r)}>
                <div className="wb-flex-between" style={{ gap: 8 }}>
                  <span className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <span className="wb-mono" style={{ color: 'var(--primary)', fontWeight: 600 }}>{r.code}</span>
                    <span style={{ fontSize: 12.5 }}>{r.question.slice(0, 56)}{r.question.length > 56 ? '…' : ''}</span>
                  </span>
                  <span className="wb-subtle" style={{ whiteSpace: 'nowrap' }}>
                    {loadingRunId === r.id ? '加载中…' : timeAgo(r.createdAt)}
                  </span>
                </div>
                <div className="wb-subtle" style={{ marginTop: 2 }}>
                  {r.providerName} · {r.modelReturned || r.model} · 读取 {r.systemsRead}/{r.totalSystems} 套系统 · {r.toolCalls} 次工具调用 · {r.tokens} tokens
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="wb-subtle">暂无问答记录，点击上方示例问题或输入问题开始测试模型读取企业系统。</div>
        )}
      </div>
    </div>
  )
}
