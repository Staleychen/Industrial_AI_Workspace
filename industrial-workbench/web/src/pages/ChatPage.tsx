import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Input, Modal, Popconfirm, Select, Spin, Tag } from 'antd'
import {
  ArrowUpOutlined,
  BookOutlined,
  CheckCircleOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  FileTextOutlined,
  MessageOutlined,
  PlusOutlined,
  RobotOutlined,
  SafetyOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector } from '../store'
import { message } from '../utils/feedback'
import { formatDateTime, timeAgo, StatusTag, Loading } from '../components/common'
import AppIcon from '../components/AppIcon'
import MarkdownView from '../components/MarkdownView'
import { StepsList } from '../components/ExecutionSteps'
import CitationList from '../components/CitationList'
import ArtifactViewer, { ARTIFACT_TYPE_LABEL } from '../components/ArtifactViewer'
import SystemQaPanel from '../components/SystemQaPanel'
import HubCards from '../components/HubCards'

const SCENARIO_LABEL: Record<string, string> = {
  equipment: '设备点检与检修',
  quality: '质量分析与 8D',
  sop: '工艺 SOP 助手',
  shift: '生产报表与班前会',
  safety: '安全培训与合规',
  energy: '能耗优化',
  kitting: '供应链齐套跟单',
  design: '研发设计辅助'
}

const SCENARIO_OPTIONS = [
  { value: 'auto', label: '自动识别场景' },
  { value: 'equipment', label: '设备点检与检修' },
  { value: 'quality', label: '质量分析与 8D' },
  { value: 'sop', label: '工艺 SOP 助手' },
  { value: 'shift', label: '生产报表与班前会' },
  { value: 'safety', label: '安全培训与合规' },
  { value: 'energy', label: '能耗优化' },
  { value: 'kitting', label: '供应链齐套跟单' },
  { value: 'design', label: '研发设计辅助' }
]

const DEFAULT_SUGGESTIONS = [
  { icon: 'tool', category: '设备', text: '诊断 M-101 振动升高并生成工单草案' },
  { icon: 'safety', category: '质量', text: '分析批次 B20261218 烧结裂纹并生成 8D 报告' },
  { icon: 'sop', category: '工艺', text: '烧结冷却速率 38℃/min 是否超窗口？应该怎么处理？' },
  { icon: 'shift', category: '生产', text: '生成今天的班前会摘要和交接班重点' },
  { icon: 'safetyApp', category: '安全', text: '进入高炉煤气区域作业有什么安全要求？' },
  { icon: 'safetyApp', category: '安全', text: '出一套 5 题安全考核题' },
  { icon: 'energy', category: '能耗', text: '分析近 10 天能耗异常并给出节能建议' },
  { icon: 'kitting', category: '供应链', text: '检查本周订单齐套风险' },
  { icon: 'design', category: '研发', text: '检索 M-101 主轴承装配图纸并做变更影响分析' },
  { icon: 'robot', category: '帮助', text: '你能做什么？' }
]

const PHASES = [
  '正在理解问题…',
  '正在识别场景与技能…',
  '正在装配上下文…',
  '正在执行确定性分析…',
  '正在校验结果并生成交付物…'
]

const TASK_STATUS_LABEL: Record<string, string> = {
  pending: '待执行',
  running: '执行中',
  awaiting_approval: '待审批',
  completed: '已完成',
  cancelled: '已取消',
  failed: '执行失败'
}

function StepsBlock({ steps }: { steps?: any[] }) {
  const [open, setOpen] = useState(false)
  if (!steps || !steps.length) return null
  return (
    <div className="chat-step-box">
      <button type="button" className="chat-step-toggle" onClick={() => setOpen((v) => !v)}>
        <CheckCircleOutlined style={{ color: '#3CAD87' }} />
        <span>执行步骤（{steps.length} 步）· 工具调用与中间结果可追溯</span>
        <span className="wb-subtle">{open ? '收起' : '展开'}</span>
      </button>
      {open ? (
        <div style={{ padding: '0 12px 4px' }}>
          <StepsList steps={steps} />
        </div>
      ) : null}
    </div>
  )
}

function CitationsBlock({ citations }: { citations?: any[] }) {
  const [open, setOpen] = useState(false)
  if (!citations || !citations.length) return null
  return (
    <div className="chat-step-box chat-cite-box">
      <button type="button" className="chat-step-toggle" onClick={() => setOpen((v) => !v)}>
        <BookOutlined style={{ color: '#7C5CFC' }} />
        <span>参考来源（{citations.length} 条 · 已绑定版本与生效日期）</span>
        <span className="wb-subtle">{open ? '收起' : '展开'}</span>
      </button>
      {open ? (
        <div style={{ padding: '0 12px 10px' }}>
          <CitationList citations={citations} />
        </div>
      ) : null}
    </div>
  )
}

function ApprovalNotice({ approval, onGo }: { approval: any; onGo: () => void }) {
  const pending = approval.status === 'pending'
  const done = approval.status === 'done'
  const rejected = approval.status === 'rejected'
  const color = pending ? '#F3AD48' : done ? '#3CAD87' : rejected ? '#E45757' : '#8fa4c2'
  const label = pending
    ? '已生成写操作草案，等待人工审批'
    : done
      ? '审批已完成并取得回执'
      : rejected
        ? '审批已驳回'
        : `审批状态：${approval.status}`
  return (
    <div className="chat-approval" style={{ borderColor: `${color}66`, background: pending ? '#fff9ee' : done ? '#f0faf5' : rejected ? '#fff4f4' : '#f7f9fc' }}>
      <div className="wb-flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
          <SafetyOutlined style={{ color }} />
          <strong style={{ fontSize: 13 }}>{label}</strong>
          <Tag style={{ marginInlineEnd: 0 }}>{approval.code}</Tag>
          <Tag style={{ marginInlineEnd: 0 }}>风险 {approval.riskLevel}</Tag>
        </div>
        <Button size="small" type={pending ? 'primary' : 'default'} onClick={onGo}>
          {pending ? '去审批中心核对' : '查看审批'}
        </Button>
      </div>
      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 5 }}>
        {approval.title}
        {approval.receipt?.receiptNo ? ` · 回执 ${approval.receipt.receiptNo}` : ''}
      </div>
    </div>
  )
}

function AssistantMessageView({
  m,
  displayContent,
  typingActive,
  onPreview,
  onOpenTask,
  onOpenApprovals,
  onHubChanged
}: {
  m: any
  displayContent: string
  typingActive: boolean
  onPreview: (id: string) => void
  onOpenTask: (id: string) => void
  onOpenApprovals: () => void
  onHubChanged: () => void
}) {
  const scenarioName = m.meta?.scenarioName || (m.scenarioKey ? SCENARIO_LABEL[m.scenarioKey] : null)
  const showRich = !typingActive
  return (
    <div className="chat-msg assistant">
      <div className="chat-avatar" style={m.meta?.agentAvatarColor ? { background: m.meta.agentAvatarColor, color: '#fff' } : undefined}>
        {m.meta?.agentName ? String(m.meta.agentName).slice(0, 1) : 'AI'}
      </div>
      <div className="chat-msg-body">
        <div className="chat-msg-head">
          <strong style={{ fontSize: 13.5 }}>{m.meta?.agentName || '数智江海·工业工作台'}</strong>
          {scenarioName ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{scenarioName}</Tag> : null}
          {m.task ? <Tag style={{ marginInlineEnd: 0 }}>任务 {m.task.code}</Tag> : null}
          <span className="wb-subtle">{m.createdAt ? formatDateTime(m.createdAt) : ''}</span>
        </div>
        <div className="chat-answer">
          <MarkdownView content={displayContent} />
          {typingActive ? <span className="chat-caret" /> : null}
        </div>
        {showRich && m.meta?.intentType === 'hub' ? <HubCards hub={m.meta} onChanged={onHubChanged} /> : null}
        {showRich && m.steps?.length ? <StepsBlock steps={m.steps} /> : null}
        {showRich && m.citations?.length ? <CitationsBlock citations={m.citations} /> : null}
        {showRich && m.artifacts?.length ? (
          <div className="chat-artifacts">
            {m.artifacts.map((a: any) => (
              <div key={a.id} className="chat-artifact-card" onClick={() => onPreview(a.id)}>
                <div className="wb-flex-between">
                  <span className="wb-flex" style={{ gap: 6 }}>
                    <FileTextOutlined style={{ color: '#2A80E9' }} />
                    <strong style={{ fontSize: 12.5 }}>{ARTIFACT_TYPE_LABEL[a.type] || a.type}</strong>
                  </span>
                  <StatusTag status={a.status} />
                </div>
                <div className="chat-artifact-title">{a.title}</div>
                <div className="wb-subtle">{a.code} · 点击预览</div>
              </div>
            ))}
          </div>
        ) : null}
        {showRich && m.approval ? <ApprovalNotice approval={m.approval} onGo={onOpenApprovals} /> : null}
        {showRich && m.task ? (
          <div className="chat-task-row">
            <span className="wb-subtle">
              关联任务 {m.task.code} · {TASK_STATUS_LABEL[m.task.status] || m.task.status}
            </span>
            <Button size="small" type="link" onClick={() => onOpenTask(m.task.id)} style={{ paddingInline: 0 }}>
              查看任务与执行轨迹 →
            </Button>
          </div>
        ) : null}
        {showRich && ['scenario', 'system_qa', 'agent'].includes(m.meta?.intentType || '') && (m.meta?.modelCode || typeof m.meta?.cost === 'number') ? (
          <div className="wb-subtle chat-meta-foot">
            {m.meta.modelCode ? `模型 ${m.meta.model || m.meta.modelCode}` : ''}
            {m.meta.provider ? `（${m.meta.provider === 'local' ? '本地确定性引擎' : m.meta.provider}）` : ''}
            {['system_qa', 'agent'].includes(m.meta.intentType) && (m.meta.systemsRead || []).length > 0
              ? ` · 已读取系统 ${(m.meta.systemsRead || []).length}/${m.meta.totalSystems || 11} 套`
              : ''}
            {['system_qa', 'agent'].includes(m.meta.intentType) && m.meta.tokens ? ` · ${m.meta.tokens} tokens` : ''}
            {typeof m.meta.cost === 'number' ? ` · 成本 ${m.meta.cost.toFixed(3)} 元` : ''}
            {m.meta.durationMs ? ` · 耗时 ${m.meta.durationMs}ms` : ''}
            {typeof m.meta.confidence === 'number' ? ` · 置信度 ${Math.round(m.meta.confidence * 100)}%` : ''}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function ChatPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const user = useAppSelector((s) => s.session.user)
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [messages, setMessages] = useState<any[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [phaseIndex, setPhaseIndex] = useState(0)
  const [pendingUser, setPendingUser] = useState<any>(null)
  const [sendError, setSendError] = useState('')
  const [scenarioKey, setScenarioKey] = useState('auto')
  const [modelCode, setModelCode] = useState('auto')
  const [models, setModels] = useState<any[]>([])
  const [suggestions, setSuggestions] = useState<any[]>(DEFAULT_SUGGESTIONS)
  const [typing, setTyping] = useState<{ id: string; full: string; shown: number } | null>(null)
  const [previewArtifact, setPreviewArtifact] = useState<any>(null)
  const [qaMode, setQaMode] = useState(() => searchParams.get('qa') === '1')
  const [agentInfo, setAgentInfo] = useState<any>(null)
  const [pendingAgentId, setPendingAgentId] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const loadTokenRef = useRef(0)

  const setParams = (patch: Record<string, string | undefined>) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        Object.entries(patch).forEach(([k, v]) => {
          if (v === undefined || v === '') next.delete(k)
          else next.set(k, v)
        })
        return next
      },
      { replace: true }
    )
  }

  const refreshSessions = async () => {
    try {
      const res = await api.get('/chat/sessions')
      setSessions(res.sessions || [])
    } catch {
      // ignore
    }
  }

  const loadSession = async (id: string) => {
    const token = ++loadTokenRef.current
    setTyping(null)
    setSendError('')
    setDetailLoading(true)
    try {
      const res = await api.get(`/chat/sessions/${id}`)
      if (token !== loadTokenRef.current) return
      setSessionId(id)
      setMessages(res.messages || [])
      setPendingAgentId('')
      setScenarioKey('auto')
      setModelCode('auto')
      if (res.session?.agentId) {
        try {
          const a = await api.get(`/agents/${res.session.agentId}`)
          if (token === loadTokenRef.current) setAgentInfo(a.agent || null)
        } catch {
          if (token === loadTokenRef.current) setAgentInfo(null)
        }
      } else {
        setAgentInfo(null)
      }
      setParams({ session: id, agent: undefined })
    } catch (e: any) {
      if (token !== loadTokenRef.current) return
      setSessionId('')
      setMessages([])
      setAgentInfo(null)
      setParams({ session: undefined })
      message.error(e.message || '加载会话失败')
    } finally {
      if (token === loadTokenRef.current) setDetailLoading(false)
    }
  }

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    setTyping(null)
    setSendError('')
    setPendingUser(null)
    setSessionId('')
    setMessages([])
    setAgentInfo(null)
    setPendingAgentId('')
    setScenarioKey('auto')
    setModelCode('auto')
    setQaMode(searchParams.get('qa') === '1')
    const init = async () => {
      try {
        const res = await api.get('/chat/sessions')
        if (cancelled) return
        const list = res.sessions || []
        setSessions(list)
        const agentParam = searchParams.get('agent')
        if (agentParam && !searchParams.get('session')) {
          // 从智能体中心「去使用」进入：展示智能体专属欢迎页，不自动打开历史会话
          setPendingAgentId(agentParam)
          try {
            const a = await api.get(`/agents/${agentParam}`)
            if (cancelled) return
            if (a.agent?.status === '已下线') {
              setAgentInfo(null)
              setPendingAgentId('')
              message.warning('该智能体已下线，请先上线后再使用')
            } else {
              setAgentInfo(a.agent)
            }
          } catch {
            if (!cancelled) {
              setAgentInfo(null)
              setPendingAgentId('')
              message.error('智能体不存在或加载失败')
            }
          }
          return
        }
        if (searchParams.get('qa') === '1') return
        const wanted = searchParams.get('session') || list[0]?.id || ''
        if (!wanted) return
        const token = ++loadTokenRef.current
        setDetailLoading(true)
        try {
          const detail = await api.get(`/chat/sessions/${wanted}`)
          if (cancelled || token !== loadTokenRef.current) return
          setSessionId(wanted)
          setMessages(detail.messages || [])
          if (detail.session?.agentId) {
            try {
              const a = await api.get(`/agents/${detail.session.agentId}`)
              if (!cancelled && token === loadTokenRef.current) setAgentInfo(a.agent)
            } catch {
              // ignore
            }
          }
          setParams({ session: wanted, agent: undefined })
        } catch {
          if (!cancelled && token === loadTokenRef.current) setParams({ session: undefined })
        } finally {
          if (!cancelled && token === loadTokenRef.current) setDetailLoading(false)
        }
      } catch {
        // ignore
      }
    }
    init()
    api.get('/models').then((r) => setModels((r.models || []).filter((m: any) => m.enabled))).catch(() => {})
    api.get('/chat/suggestions').then((r) => setSuggestions(r.suggestions || DEFAULT_SUGGESTIONS)).catch(() => {})
    return () => {
      cancelled = true
      loadTokenRef.current += 1
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  // URL 作为 QA 模式的单一事实源（同一路由内导航也会同步）
  useEffect(() => {
    setQaMode(searchParams.get('qa') === '1')
  }, [searchParams])

  // 重新打开页面 / 切换会话时，如会话绑定智能体但智能体信息缺失则补加载
  useEffect(() => {
    if (qaMode || !sessionId) return
    const s = sessions.find((x) => x.id === sessionId)
    if (s?.agentId && agentInfo?.id !== s.agentId) {
      api.get(`/agents/${s.agentId}`).then((a) => setAgentInfo(a.agent)).catch(() => undefined)
    }
  }, [sessionId, sessions, agentInfo?.id, qaMode])

  useEffect(() => {
    if (!sending) {
      setPhaseIndex(0)
      return
    }
    const timer = window.setInterval(() => setPhaseIndex((i) => (i + 1) % PHASES.length), 650)
    return () => window.clearInterval(timer)
  }, [sending])

  useEffect(() => {
    if (!typing) return
    if (typing.shown >= typing.full.length) {
      setTyping(null)
      return
    }
    const chunk = Math.max(2, Math.ceil(typing.full.length / 110))
    const timer = window.setTimeout(() => {
      setTyping((prev) => (prev && prev.id === typing.id ? { ...prev, shown: Math.min(prev.full.length, prev.shown + chunk) } : prev))
    }, 16)
    return () => window.clearTimeout(timer)
  }, [typing])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, pendingUser, sending, phaseIndex, typing?.shown])

  const newChat = () => {
    if (sending) {
      message.warning('正在执行中，请稍候…')
      return
    }
    loadTokenRef.current += 1
    setDetailLoading(false)
    setSessionId('')
    setMessages([])
    setTyping(null)
    setSendError('')
    setPendingUser(null)
    setAgentInfo(null)
    setPendingAgentId('')
    setScenarioKey('auto')
    setModelCode('auto')
    setQaMode(false)
    setParams({ qa: undefined, session: undefined, agent: undefined })
  }

  const enterQa = () => {
    loadTokenRef.current += 1
    setDetailLoading(false)
    setQaMode(true)
    setTyping(null)
    setParams({ qa: '1', session: undefined, agent: undefined })
  }

  const exitQa = () => {
    setQaMode(false)
    setParams({ qa: undefined, session: sessionId || undefined, agent: undefined })
  }

  const selectSession = async (id: string) => {
    if (sending) {
      message.warning('正在执行中，请稍候…')
      return
    }
    if (id === sessionId && !detailLoading) return
    await loadSession(id)
  }

  const removeSession = async (id: string) => {
    try {
      await api.del(`/chat/sessions/${id}`)
      message.success('对话已删除')
      if (id === sessionId) {
        setSessionId('')
        setMessages([])
        setTyping(null)
        setParams({ session: undefined })
      }
      await refreshSessions()
    } catch (e: any) {
      message.error(e.message || '删除失败')
    }
  }

  const send = async (rawText?: string) => {
    const text = (rawText ?? input).trim()
    if (!text || sending || detailLoading) return
    if (!rawText) setInput('')
    setSendError('')
    setTyping(null)
    setPendingUser({ id: `local-${Date.now()}`, content: text, createdAt: new Date().toISOString() })
    setSending(true)
    try {
      let sid = sessionId
      if (!sid) {
        const created = await api.post('/chat/sessions', {
          title: text.replace(/\s+/g, ' ').slice(0, 26),
          agentId: pendingAgentId || agentInfo?.id || undefined
        })
        sid = created.session.id
        setSessionId(sid)
        setParams({ session: sid, agent: undefined })
        refreshSessions()
      }
      const res = await api.post(`/chat/sessions/${sid}/messages`, {
        content: text,
        scenarioKey: agentInfo ? 'auto' : scenarioKey,
        modelCode
      })
      setMessages(res.messages || [])
      setPendingUser(null)
      const target = (res.messages || []).find((m: any) => m.id === res.lastAssistantMessageId)
      if (target && target.content) setTyping({ id: target.id, full: target.content, shown: 0 })
      refreshSessions()
    } catch (e: any) {
      setPendingUser(null)
      setSendError(e.message || '发送失败，请稍后重试')
      if (!rawText) setInput(text)
      refreshSessions()
      message.error(e.message || '发送失败')
    } finally {
      setSending(false)
    }
  }

  const reloadCurrentSession = async () => {
    if (!sessionId) return
    try {
      const res = await api.get(`/chat/sessions/${sessionId}`)
      setMessages(res.messages || [])
    } catch { /* ignore */ }
    refreshSessions()
  }

  const openArtifact = async (artifactId: string) => {
    try {
      const res = await api.get(`/artifacts/${artifactId}`)
      setPreviewArtifact(res.artifact)
    } catch (e: any) {
      message.error(e.message || '交付物不存在')
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.nativeEvent as any).keyCode !== 229) {
      e.preventDefault()
      send()
    }
  }

  const activeSession = sessions.find((s) => s.id === sessionId)
  const modelOptions = [
    { value: 'auto', label: '自动模型路由' },
    ...models.map((m: any) => ({ value: m.code, label: `${m.name}（${m.dataLevel}）` }))
  ]
  const showWelcome = !detailLoading && messages.length === 0 && !pendingUser && !sending && !sendError
  const agentSkills: string[] = agentInfo?.skillNames || []

  if (qaMode) {
    return (
      <div className="chat-qa-page">
        <div className="chat-qa-head">
          <div className="wb-flex" style={{ gap: 10, alignItems: 'flex-start' }}>
            <div className="chat-qa-icon"><DatabaseOutlined /></div>
            <div>
              <div style={{ fontWeight: 650, fontSize: 17 }}>AI 对话 · 跨系统数据问答</div>
              <div className="wb-subtle">
                在问答界面使用已配置的 DeepSeek：通过只读工具调用读取 11 套企业系统（MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS）与知识库，并给出带读取轨迹的回答。
              </div>
            </div>
          </div>
          <Button icon={<MessageOutlined />} onClick={exitQa}>返回 AI 对话</Button>
        </div>
        <SystemQaPanel />
      </div>
    )
  }

  return (
    <div className="chat-layout">
      <aside className="chat-sessions">
        <div className="chat-sessions-head">
          <div className="wb-flex">
            <RobotOutlined style={{ color: '#2A80E9' }} />
            <strong>AI 对话</strong>
          </div>
          <Button type="primary" size="small" icon={<PlusOutlined />} onClick={newChat}>
            新对话
          </Button>
        </div>
        <div className="chat-sessions-list">
          {sessions.length === 0 ? (
            <div className="wb-subtle" style={{ padding: '12px 10px', lineHeight: 1.8 }}>
              还没有历史对话。
              <br />
              在右侧描述现场问题，自动识别场景并创建任务单。
            </div>
          ) : null}
          {sessions.map((s) => (
            <div key={s.id} className={`chat-session-item ${s.id === sessionId ? 'active' : ''}`} onClick={() => selectSession(s.id)}>
              <div className="chat-session-title">{s.title || '新对话'}</div>
              <div className="wb-subtle chat-session-meta">
                {s.messageCount} 条消息 · {timeAgo(s.lastMessageAt)}
                {s.agentName ? ` · 智能体 ${s.agentName}` : ''}
              </div>
              {s.preview ? <div className="chat-session-preview">{s.preview}</div> : null}
              <span className="chat-session-del" onClick={(e) => e.stopPropagation()}>
                <Popconfirm title="删除该对话？" description="删除后不可恢复" okText="删除" cancelText="取消" onConfirm={() => removeSession(s.id)}>
                  <Button size="small" type="text" icon={<DeleteOutlined />} />
                </Popconfirm>
              </span>
            </div>
          ))}
        </div>
        <div className="chat-sessions-foot">
          自动识别场景 · 任务单驱动
          <br />
          确定性计算 · 写操作进入审批 · 按当前身份隔离
        </div>
      </aside>

      <section className="chat-main">
        <div className="chat-topbar">
          <div className="wb-flex" style={{ minWidth: 0 }}>
            <span className="chat-topbar-title">{agentInfo && showWelcome ? agentInfo.name : activeSession?.title || (messages.length ? '对话' : '新对话')}</span>
            {agentInfo ? (
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>
                智能体：{agentInfo.name}
              </Tag>
            ) : null}
            {scenarioKey !== 'auto' && !agentInfo ? (
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>
                指定场景：{SCENARIO_LABEL[scenarioKey] || scenarioKey}
              </Tag>
            ) : null}
          </div>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <span className="wb-subtle">像 Codex 一样对话：描述问题即可自动执行任务闭环</span>
            <Button size="small" icon={<RobotOutlined />} onClick={() => navigate('/hub')}>超级智能体中枢</Button>
            <Button size="small" icon={<DatabaseOutlined />} onClick={enterQa}>跨系统数据问答</Button>
          </div>
        </div>

        <div className="chat-scroll" ref={scrollRef}>
          {detailLoading ? (
            <Loading text="加载对话…" />
          ) : showWelcome ? (
            agentInfo ? (
              <div className="chat-welcome agent-welcome">
                <div className="chat-agent-avatar-lg" style={{ background: agentInfo.avatarColor || '#2A80E9' }}>
                  {String(agentInfo.name || 'A').slice(0, 1)}
                </div>
                <h2>{agentInfo.name}</h2>
                <div className="wb-flex" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Tag color="purple" style={{ marginInlineEnd: 0 }}>{agentInfo.code}</Tag>
                  <Tag color={agentInfo.level === 'L1' ? 'blue' : agentInfo.level === 'L2' ? 'purple' : 'volcano'} style={{ marginInlineEnd: 0 }}>
                    {agentInfo.level === 'L1' ? 'L1 辅助' : agentInfo.level === 'L2' ? 'L2 分析' : 'L3 闭环（受控）'}
                  </Tag>
                  <Tag style={{ marginInlineEnd: 0 }}>场景：{agentInfo.scenarioKey ? SCENARIO_LABEL[agentInfo.scenarioKey] || agentInfo.scenarioKey : '通用'}</Tag>
                  {agentSkills.length ? <Tag style={{ marginInlineEnd: 0 }}>关联技能 {agentSkills.length} 个</Tag> : null}
                </div>
                {agentInfo.tagline ? <p style={{ marginTop: 8, fontWeight: 600 }}>{agentInfo.tagline}</p> : null}
                <p>{agentInfo.description}</p>
                <div className="chat-agent-opening">
                  <MarkdownView content={agentInfo.openingMessage || `你好，我是${agentInfo.name}，${agentInfo.tagline || ''}。`} />
                </div>
                {agentSkills.length ? (
                  <div className="wb-flex" style={{ justifyContent: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                    <span className="wb-subtle">关联技能：</span>
                    {agentSkills.map((sn: string) => (
                      <Tag key={sn} color="blue" style={{ marginInlineEnd: 0 }}>{sn}</Tag>
                    ))}
                  </div>
                ) : null}
                <div className="chat-suggest-grid">
                  {(agentInfo.suggestions?.length ? agentInfo.suggestions : ['你好，请介绍一下你能帮我做什么']).map((text: string, i: number) => (
                    <button key={i} type="button" className="chat-suggest-card" onClick={() => send(text)}>
                      <span className="wb-flex" style={{ gap: 6 }}>
                        <RobotOutlined style={{ color: '#2A80E9' }} />
                        <span className="chat-suggest-cat">猜你想问</span>
                      </span>
                      <span className="chat-suggest-text">{text}</span>
                    </button>
                  ))}
                </div>
                <div className="chat-welcome-tip">
                  你正在与智能体「{agentInfo.name}」对话：已绑定人设与关联技能，可调用只读工具读取企业系统与知识库；涉及写操作将生成审批草案。
                </div>
                <div className="wb-flex" style={{ justifyContent: 'center', marginTop: 10 }}>
                  <Button size="small" onClick={() => navigate('/agents')}>返回智能体中心</Button>
                </div>
              </div>
            ) : (
            <div className="chat-welcome">
              <div className="chat-welcome-badge">
                <RobotOutlined />
              </div>
              <h2>有什么可以帮你？</h2>
              <p>
                描述现场问题，我会自动识别场景技能、创建任务单、执行确定性分析，并给出带证据、引用条款与人工复核点的结论。
                写操作只生成草案并进入审批，由你在「审批中心」确认后才会写入业务系统。
              </p>
              <div className="chat-suggest-grid">
                {suggestions.map((s, i) => (
                  <button key={i} type="button" className="chat-suggest-card" onClick={() => send(s.text)}>
                    <span className="wb-flex" style={{ gap: 6 }}>
                      <AppIcon name={s.icon} style={{ color: '#2A80E9' }} />
                      <span className="chat-suggest-cat">{s.category}</span>
                    </span>
                    <span className="chat-suggest-text">{s.text}</span>
                  </button>
                ))}
              </div>
              <div className="chat-welcome-tip">点击示例直接提问，或在底部输入框输入；也可以指定场景与模型后发送。</div>
              <div className="wb-flex" style={{ justifyContent: 'center', marginTop: 10 }}>
                <Button icon={<DatabaseOutlined />} onClick={enterQa}>跨系统数据问答（读取全部企业系统）</Button>
              </div>
            </div>
            )
          ) : (
            <div className="chat-messages">
              {messages.map((m) => {
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="chat-msg user">
                      <div className="chat-user-bubble">{m.content}</div>
                      <div className="wb-subtle chat-time">{m.createdAt ? formatDateTime(m.createdAt) : ''}</div>
                    </div>
                  )
                }
                const typingActive = typing?.id === m.id
                const displayContent = typingActive ? typing!.full.slice(0, typing!.shown) : m.content
                return (
                  <AssistantMessageView
                    key={m.id}
                    m={m}
                    displayContent={displayContent}
                    typingActive={typingActive}
                    onPreview={openArtifact}
                    onOpenTask={(id) => navigate(`/tasks/${id}`)}
                    onOpenApprovals={() => navigate('/approvals')}
                    onHubChanged={reloadCurrentSession}
                  />
                )
              })}
              {pendingUser ? (
                <div key={pendingUser.id} className="chat-msg user">
                  <div className="chat-user-bubble">{pendingUser.content}</div>
                  <div className="wb-subtle chat-time">刚刚</div>
                </div>
              ) : null}
              {sending ? (
                <div className="chat-msg assistant">
                  <div className="chat-avatar" style={agentInfo ? { background: agentInfo.avatarColor || '#2A80E9', color: '#fff' } : undefined}>
                    {agentInfo ? String(agentInfo.name || 'A').slice(0, 1) : 'AI'}
                  </div>
                  <div className="chat-msg-body">
                    <div className="chat-msg-head">
                      <strong style={{ fontSize: 13.5 }}>{agentInfo?.name || '数智江海·工业工作台'}</strong>
                      <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                        {agentInfo ? '智能体思考中' : '执行中'}
                      </Tag>
                    </div>
                    <div className="chat-thinking">
                      <Spin size="small" />
                      <div>
                        <div className="chat-thinking-title">{agentInfo ? '正在读取企业系统与知识库并组织回答…' : PHASES[phaseIndex]}</div>
                        <div className="wb-subtle">
                          {agentInfo ? '按智能体人设与关联技能调用只读工具，不会未经审批写入业务系统…' : '正在调用工作台确定性技能与数据权限上下文，不会未经审批写入业务系统…'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              {sendError ? (
                <div className="wb-alert-strip" style={{ background: '#fff1f0', borderColor: '#ffccc7', color: '#a8071a' }}>
                  发送失败：{sendError}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="chat-composer-wrap">
          <div className="chat-composer">
            <div className="chat-composer-controls">
              {agentInfo ? (
                <>
                  <Tag color="purple" style={{ marginInlineEnd: 0 }}>智能体：{agentInfo.name}</Tag>
                  {agentSkills.slice(0, 3).map((sn: string) => (
                    <Tag key={sn} color="blue" style={{ marginInlineEnd: 0 }}>{sn}</Tag>
                  ))}
                  <span className="wb-subtle">已绑定人设与关联技能，自动调用只读系统工具与知识库；写操作仅生成审批草案</span>
                </>
              ) : (
                <>
                  <Select
                    size="small"
                    value={scenarioKey}
                    onChange={setScenarioKey}
                    options={SCENARIO_OPTIONS}
                    style={{ width: 170 }}
                    disabled={sending || detailLoading}
                  />
                  <Select
                    size="small"
                    value={modelCode}
                    onChange={setModelCode}
                    options={modelOptions}
                    style={{ width: 230 }}
                    disabled={sending || detailLoading}
                  />
                  <span className="wb-subtle">默认自动识别场景并路由模型</span>
                </>
              )}
            </div>
            <div className="chat-composer-inputrow">
              <Input.TextArea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                autoSize={{ minRows: 2, maxRows: 8 }}
                disabled={sending || detailLoading}
                placeholder={detailLoading ? '正在加载会话…' : '描述现场问题或输入指令，例如：诊断 M-101 振动升高并生成工单草案'}
                variant="borderless"
                style={{ padding: 0, fontSize: 14, lineHeight: 1.6, background: 'transparent' }}
              />
              <Button
                type="primary"
                shape="circle"
                size="large"
                icon={<ArrowUpOutlined />}
                loading={sending}
                disabled={!input.trim() || sending || detailLoading}
                onClick={() => send()}
              />
            </div>
          </div>
          <div className="chat-composer-hint">
          {agentInfo
            ? 'Enter 发送 · Shift+Enter 换行 · 智能体基于 DeepSeek 工具调用读取企业系统与知识库 · 写操作仅生成审批草案'
            : 'Enter 发送 · Shift+Enter 换行 · 写操作仅生成草案并进入审批 · 结论基于确定性计算与条款引用'}
        </div>
        </div>
      </section>

      <Modal
        open={!!previewArtifact}
        onCancel={() => setPreviewArtifact(null)}
        width={900}
        footer={null}
        title={previewArtifact ? `交付物预览 · ${previewArtifact.code}` : ''}
      >
        {previewArtifact ? <ArtifactViewer artifact={previewArtifact} /> : null}
      </Modal>
    </div>
  )
}
