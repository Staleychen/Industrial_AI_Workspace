import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Select, Tabs, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { SearchOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { Loading } from '../../components/common'
import MarkdownView from '../../components/MarkdownView'
import CitationList from '../../components/CitationList'
import ArtifactViewer from '../../components/ArtifactViewer'
import ArtifactList from '../../components/ArtifactList'

export default function SopApp({ ws, loading = false, reload = () => undefined }: any = {}) {
  const navigate = useNavigate()
  const processes = ws?.processes || []
  const operations = ws?.operations || []
  const [processName, setProcessName] = useState('烧结')
  const [question, setQuestion] = useState('当前烧结冷却速率 38℃/min 是否超出 SOP 标准窗口？')
  const [actualText, setActualText] = useState('冷却速率=38')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<any>(null)

  if (loading && !ws) return <Loading />

  const parseActual = () =>
    actualText
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [name, ...rest] = s.split(/[=:：]/)
        const rawVal = rest.join('=').trim()
        if (!rawVal) return null
        const num = Number(rawVal)
        return { name: (name || '').trim(), value: Number.isFinite(num) && rawVal !== '' ? num : rawVal }
      })
      .filter((p): p is { name: string; value: string | number } => Boolean(p && p.name))

  const ask = async () => {
    if (!question.trim()) {
      message.warning('请输入问题')
      return
    }
    setRunning(true)
    try {
      const res = await api.post('/apps/sop/analyze', { process: processName, question, actualParams: parseActual() })
      setResult(res)
      message.success('已检索现行 SOP 条款并完成参数核对')
      reload()
    } catch (e: any) {
      message.error(e.message || '执行失败')
    } finally {
      setRunning(false)
    }
  }

  const artifact = result?.artifacts?.[0]

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-card">
        <div className="wb-card-title">
          <span>工艺知识检索与参数核对</span>
          <span className="wb-subtle">仅检索现行版本；过期版本自动降级不参与默认检索</span>
        </div>
        <div className="wb-grid wb-grid-2" style={{ gap: 12 }}>
          <div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>工序</div>
            <Select
              value={processName}
              onChange={setProcessName}
              style={{ width: '100%' }}
              options={processes.map((p: string) => ({ value: p, label: p }))}
            />
          </div>
          <div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>实际参数（名称=数值，可多个，用逗号分隔）</div>
            <Input value={actualText} onChange={(e) => setActualText(e.target.value)} placeholder="冷却速率=38" />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="wb-subtle" style={{ marginBottom: 4 }}>问题</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input.TextArea rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="例如：烧结温度控制窗口是多少？当前参数是否超窗口？" />
            <Button type="primary" icon={<SearchOutlined />} loading={running} onClick={ask} style={{ height: 'auto' }}>
              检索并核对
            </Button>
          </div>
        </div>
        <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <span className="wb-subtle">快捷问题：</span>
          {['烧结温度控制窗口是多少？', '冷却速率超窗口如何处置？', '保温时间不足会影响什么？', '喷煤喷吹压力标准是多少？'].map((q) => (
            <Button key={q} size="small" onClick={() => { setQuestion(q); setProcessName(q.includes('喷煤') ? '喷煤' : '烧结') }}>
              {q}
            </Button>
          ))}
        </div>
      </div>

      {result ? (
        <div className="wb-card">
          <div className="wb-card-title">
            <span>检索结果</span>
            <div className="wb-flex">
              <Tag color="blue">{result.task?.code}</Tag>
              <span className="wb-subtle">模型 {result.message?.meta?.modelCode || '-'}</span>
              <Button size="small" type="link" onClick={() => navigate(`/tasks/${result.task.id}`)}>
                查看完整任务与执行轨迹
              </Button>
            </div>
          </div>
          <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{result.task?.resultSummary}</span>} style={{ marginBottom: 10 }} />
          {artifact ? (
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
              <ArtifactViewer artifact={artifact} />
            </div>
          ) : (
            <MarkdownView content={result.message?.content} />
          )}
          <div style={{ marginTop: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>引用来源（现行版本）</div>
            <CitationList citations={result.message?.citations || []} />
          </div>
        </div>
      ) : null}

      <div className="wb-card">
        <div className="wb-card-title">
          <span>现行 SOP 工步</span>
          <span className="wb-subtle">参数窗口为标准值；实际值与窗口比对由程序完成</span>
        </div>
        <Tabs
          activeKey={processName}
          onChange={setProcessName}
          items={processes.map((p: string) => ({
            key: p,
            label: `${p}（${operations.filter((o: any) => o.process === p).length} 个工步）`,
            children: (
              <div className="wb-stack">
                {operations
                  .filter((o: any) => o.process === p)
                  .sort((a: any, b: any) => a.step_no - b.step_no)
                  .map((o: any) => (
                    <div key={o.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', background: '#fbfcfe' }}>
                      <div className="wb-flex-between">
                        <strong style={{ fontSize: 13.5 }}>
                          步骤 {o.step_no}：{o.title}
                        </strong>
                        <span className="wb-subtle">
                          版本 {o.version} · 设备 {o.equipment_code}
                        </span>
                      </div>
                      <div className="wb-flex" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                        {(o.params_json || []).map((pm: any) => (
                          <Tag key={pm.name} color="blue">
                            {pm.name}：标准 {pm.value}
                            {pm.unit}，窗口 {pm.min}~{pm.max}
                            {pm.unit}
                          </Tag>
                        ))}
                      </div>
                      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                        注意事项：{o.cautions}
                      </div>
                    </div>
                  ))}
              </div>
            )
          }))}
        />
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">相关规范与工艺文件</div>
          {(ws?.docs || []).map((d: any) => (
            <div key={d.id} style={{ padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
              <div className="wb-flex-between">
                <strong style={{ fontSize: 13 }}>{d.title}</strong>
                <span className="wb-flex">
                  <Tag color="blue" style={{ marginInlineEnd: 0 }}>{d.version}</Tag>
                  <span className="wb-subtle">生效 {d.effectiveDate}</span>
                </span>
              </div>
              <div className="wb-muted" style={{ fontSize: 12.5 }}>{d.summary}</div>
            </div>
          ))}
        </div>
        <div className="wb-card">
          <div className="wb-card-title">最近操作卡交付物</div>
          <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无操作卡" />
        </div>
      </div>
    </div>
  )
}
