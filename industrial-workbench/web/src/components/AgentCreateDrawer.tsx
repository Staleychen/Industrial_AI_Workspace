import React, { useEffect, useRef, useState } from 'react'
import { Alert, Button, Drawer, Input, Select, Spin, Tag } from 'antd'
import { message } from '../utils/feedback'
import { RobotOutlined, SendOutlined, ThunderboltOutlined, UserAddOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import MarkdownView from './MarkdownView'

const GREETING =
  '你好！我是智能体（专家）创建助手。告诉我你想要什么样的专家：名称或角色、擅长领域、回答风格、要关联哪些技能或系统，以及希望它能做什么。你可以一次说清楚，也可以分多轮补充调整，我会实时生成并更新右侧的智能体配置草稿。'

const STARTERS = [
  '帮我创建一位专注高炉喷煤能耗分析的专家，叫能耗管家，语气专业简洁，先给结论再列数据，关联能耗分析技能',
  '创建一位设备点检专家，擅长 M-101 振动、温度、油液异常诊断与检修方案，回答要列证据和备件清单，关联设备诊断技能',
  '创建一位质量 8D 专家，能跨 QMS / MES / LIMS 追溯批次裂纹，生成 8D 报告和 CAPA 建议，语气严谨'
]

const LEVELS = [
  { value: 'L1', label: 'L1 辅助（检索/解释/建议，不写系统）' },
  { value: 'L2', label: 'L2 分析（读取分析，写操作仅草案 + 审批）' },
  { value: 'L3', label: 'L3 闭环（受控写回，须审批与回执）' }
]

const SCENARIOS = [
  { value: '', label: '通用（不限定场景）' },
  { value: 'equipment', label: '设备点检与检修' },
  { value: 'quality', label: '质量分析与 8D' },
  { value: 'sop', label: '工艺 SOP 助手' },
  { value: 'shift', label: '生产报表与班前会' },
  { value: 'safety', label: '安全培训与合规' },
  { value: 'energy', label: '能耗优化' },
  { value: 'kitting', label: '供应链齐套跟单' },
  { value: 'design', label: '研发设计辅助' }
]

const COLORS = ['#2A80E9', '#7C5CFC', '#13A8A8', '#3CAD87', '#F3AD48', '#E45757', '#26A69A', '#8C6E4B']

export default function AgentCreateDrawer({
  open,
  onClose,
  onCreated
}: {
  open: boolean
  onClose: () => void
  onCreated?: (agent: any) => void
}) {
  const [messages, setMessages] = useState<any[]>([{ id: 'greeting', role: 'assistant', content: GREETING, greeting: true }])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState<any>(null)
  const [providerInfo, setProviderInfo] = useState('')
  const [skills, setSkills] = useState<any[]>([])
  const [models, setModels] = useState<any[]>([])
  const [creating, setCreating] = useState<'online' | 'draft' | ''>('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionTokenRef = useRef(0)

  useEffect(() => {
    sessionTokenRef.current += 1
    if (!open) return
    setSending(false)
    setCreating('')
    setMessages([{ id: 'greeting', role: 'assistant', content: GREETING, greeting: true }])
    setInput('')
    setDraft(null)
    setProviderInfo('')
    api.get('/skills').then((r) => setSkills(r.skills || [])).catch(() => undefined)
    api.get('/models').then((r) => setModels((r.models || []).filter((m: any) => m.enabled))).catch(() => undefined)
  }, [open])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, sending])

  const send = async (textOverride?: string) => {
    const text = String(textOverride ?? input).trim()
    if (!text || sending) return
    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text }
    const nextMessages = [...messages, userMsg]
    setMessages(nextMessages)
    setInput('')
    setSending(true)
    const token = sessionTokenRef.current
    try {
      const payloadMessages = nextMessages.filter((m) => !m.greeting && !m.error).map((m) => ({ role: m.role, content: m.content }))
      const res = await api.post('/agents/draft', { messages: payloadMessages, current: draft })
      if (token !== sessionTokenRef.current) return
      setDraft(res.draft)
      setProviderInfo(`${res.provider === 'local' ? '本地模板' : 'DeepSeek'}${res.usedFallback ? '（模型不可用，已本地生成）' : ''} · ${res.model || '-'}`)
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: res.reply || '已更新智能体草稿。' }])
    } catch (e: any) {
      if (token !== sessionTokenRef.current) return
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: `生成草稿失败：${e?.message || e}`, error: true }])
      message.error(e?.message || '生成智能体草稿失败')
    } finally {
      if (token === sessionTokenRef.current) setSending(false)
    }
  }

  const setField = (key: string, value: any) => setDraft((d: any) => ({ ...d, [key]: value }))

  const create = async (mode: 'online' | 'draft') => {
    if (!draft || creating) return
    if (!String(draft.name || '').trim()) {
      message.warning('请先填写智能体名称')
      return
    }
    const token = sessionTokenRef.current
    setCreating(mode)
    try {
      const res = await api.post('/agents', { ...draft, status: mode === 'online' ? '已上线' : '草稿' })
      if (token !== sessionTokenRef.current) return
      message.success(mode === 'online' ? `智能体「${res.agent.name}」已创建并上线` : `智能体「${res.agent.name}」已保存为草稿`)
      onCreated?.(res.agent)
      onClose()
    } catch (e: any) {
      if (token === sessionTokenRef.current) message.error(e?.message || '创建智能体失败')
    } finally {
      if (token === sessionTokenRef.current) setCreating('')
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={1120}
      title={
        <span className="wb-flex" style={{ gap: 8 }}>
          <UserAddOutlined style={{ color: '#2A80E9' }} />
          <span>创建智能体（对话式 · 类似 WorkBuddy 专家）</span>
        </span>
      }
    >
      <div className="studio-grid">
        <div className="wb-card studio-col" style={{ padding: 12 }}>
          <div className="wb-flex-between" style={{ marginBottom: 8 }}>
            <b style={{ fontSize: 13.5 }}><RobotOutlined style={{ color: '#2A80E9' }} /> 对话设计专家</b>
            <span className="wb-subtle">多轮描述 / 修改，模型实时生成配置</span>
          </div>
          <div className="studio-chat" ref={scrollRef}>
            {messages.map((m) => (
              <div key={m.id} className={`studio-msg ${m.role === 'user' ? 'user' : 'assistant'}`}>
                {m.role === 'assistant' ? <div className="studio-msg-avatar"><RobotOutlined /></div> : null}
                <div className={`studio-bubble ${m.error ? 'error' : ''}`}>
                  {m.role === 'assistant' ? <MarkdownView content={m.content} /> : m.content}
                </div>
              </div>
            ))}
            {sending ? (
              <div className="studio-msg assistant">
                <div className="studio-msg-avatar"><RobotOutlined /></div>
                <div className="studio-bubble"><Spin size="small" /> 正在理解你的需求并生成智能体配置…</div>
              </div>
            ) : null}
          </div>
          <div className="wb-flex" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {STARTERS.map((s, i) => (
              <button key={i} type="button" className="qa-prompt-chip" disabled={sending} onClick={() => setInput(s)}>
                <ThunderboltOutlined /> 示例 {i + 1}
              </button>
            ))}
          </div>
          <Input.TextArea
            style={{ marginTop: 8 }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoSize={{ minRows: 3, maxRows: 6 }}
            placeholder="描述你想要的专家，例如：帮我创建一位专注高炉喷煤能耗分析的专家，叫能耗管家，关联能耗分析技能…"
            disabled={sending}
            onPressEnter={(e) => {
              if ((e.nativeEvent as any).isComposing || (e.nativeEvent as any).keyCode === 229) return
              if (!e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div className="wb-flex-between" style={{ marginTop: 8 }}>
            <span className="wb-subtle">{providerInfo ? `草稿生成：${providerInfo}` : '支持多轮修改，例如“把语气改得更专业，增加安全培训技能”'}</span>
            <Button type="primary" icon={<SendOutlined />} loading={sending} disabled={!input.trim()} onClick={() => send()}>
              发送
            </Button>
          </div>
        </div>

        <div className="wb-card studio-col" style={{ padding: 12 }}>
          <div className="wb-flex-between" style={{ marginBottom: 8 }}>
            <b style={{ fontSize: 13.5 }}>智能体配置草稿</b>
            {draft ? (
              <span className="wb-flex">
                <Tag color="blue" style={{ marginInlineEnd: 0 }}>{draft.level}</Tag>
                <span className="wb-subtle">可继续对话调整，也可直接编辑</span>
              </span>
            ) : null}
          </div>
          {!draft ? (
            <div className="studio-empty">
              <div style={{ fontSize: 30, color: '#9cc3f5' }}><UserAddOutlined /></div>
              <div style={{ fontWeight: 600, marginTop: 6 }}>还没有草稿</div>
              <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.8 }}>
                在左侧描述你想要的专家并点击「发送」，DeepSeek 会生成智能体配置：名称、定位、人设提示词、开场白、推荐问题、关联技能与模型，并在这里可继续编辑确认。
              </div>
            </div>
          ) : (
            <div className="wb-stack" style={{ gap: 10 }}>
              <div className="studio-form-row">
                <div style={{ flex: 1 }}>
                  <div className="wb-subtle">智能体名称</div>
                  <Input value={draft.name} maxLength={20} onChange={(e) => setField('name', e.target.value)} />
                </div>
                <div style={{ width: 96 }}>
                  <div className="wb-subtle">头像颜色</div>
                  <div className="wb-flex" style={{ gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                    {COLORS.map((c) => (
                      <span
                        key={c}
                        onClick={() => setField('avatarColor', c)}
                        style={{ width: 18, height: 18, borderRadius: 5, background: c, cursor: 'pointer', outline: draft.avatarColor === c ? '2px solid #1f2a3d' : 'none', outlineOffset: 1 }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <div className="wb-subtle">一句话定位</div>
                <Input value={draft.tagline} maxLength={60} onChange={(e) => setField('tagline', e.target.value)} />
              </div>
              <div>
                <div className="wb-subtle">简介（面向谁 / 解决什么 / 怎么工作）</div>
                <Input.TextArea value={draft.description} autoSize={{ minRows: 2, maxRows: 4 }} onChange={(e) => setField('description', e.target.value)} />
              </div>
              <div className="wb-grid wb-grid-3" style={{ gap: 8 }}>
                <div>
                  <div className="wb-subtle">授权等级</div>
                  <Select style={{ width: '100%' }} value={draft.level} onChange={(v) => setField('level', v)} options={LEVELS} />
                </div>
                <div>
                  <div className="wb-subtle">关联场景</div>
                  <Select style={{ width: '100%' }} value={draft.scenarioKey || ''} onChange={(v) => setField('scenarioKey', v || '')} options={SCENARIOS} />
                </div>
                <div>
                  <div className="wb-subtle">模型</div>
                  <Select
                    style={{ width: '100%' }}
                    value={draft.modelCode || 'auto'}
                    onChange={(v) => setField('modelCode', v)}
                    options={[{ value: 'auto', label: 'auto 自动路由' }, ...models.map((m: any) => ({ value: m.code, label: `${m.name}` }))]}
                  />
                </div>
              </div>
              <div>
                <div className="wb-subtle">关联技能包（可多选，来自技能中心）</div>
                <Select
                  style={{ width: '100%' }}
                  mode="multiple"
                  value={draft.skills || []}
                  onChange={(v) => setField('skills', v)}
                  placeholder="选择关联技能包"
                  optionFilterProp="label"
                  options={skills.map((s: any) => ({ value: s.id, label: `${s.name}（${s.key || s.id} · ${s.status || '已上架'}）` }))}
                />
              </div>
              <div>
                <div className="wb-subtle">开场白（进入对话时展示）</div>
                <Input.TextArea value={draft.openingMessage} autoSize={{ minRows: 2, maxRows: 4 }} onChange={(e) => setField('openingMessage', e.target.value)} />
              </div>
              <div>
                <div className="wb-subtle">系统提示词（人设 / 专长 / 语气 / 回答结构 / 安全红线）</div>
                <Input.TextArea value={draft.systemPrompt} autoSize={{ minRows: 4, maxRows: 9 }} onChange={(e) => setField('systemPrompt', e.target.value)} />
              </div>
              <div>
                <div className="wb-subtle">推荐问题（回车添加）</div>
                <Select mode="tags" style={{ width: '100%' }} value={draft.suggestions || []} onChange={(v) => setField('suggestions', v)} tokenSeparators={[',', '，']} placeholder="输入问题后回车" />
              </div>
              <div>
                <div className="wb-subtle">编排流程（回车添加）</div>
                <Select mode="tags" style={{ width: '100%' }} value={draft.workflow || []} onChange={(v) => setField('workflow', v)} tokenSeparators={[',', '，']} placeholder="输入步骤后回车" />
              </div>
              <Alert
                type="info"
                showIcon
                message={<span style={{ fontSize: 12 }}>智能体上线后可在卡片上点击「去使用」进入对话框，由其独立人设 + 关联技能 + 企业系统只读工具 + 知识库回答；任何写操作仍须人工审批。</span>}
              />
              <div className="wb-flex" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <Button onClick={() => create('draft')} loading={creating === 'draft'} disabled={!!creating}>保存为草稿</Button>
                <Button type="primary" icon={<UserAddOutlined />} onClick={() => create('online')} loading={creating === 'online'} disabled={!!creating}>创建并上线</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}
