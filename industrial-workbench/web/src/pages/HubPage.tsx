import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Input, Popconfirm, Select, Spin, Tabs, Tag } from 'antd'
import {
  ApartmentOutlined, AppstoreAddOutlined, ArrowUpOutlined, CheckCircleOutlined, DeleteOutlined, LinkOutlined,
  NodeIndexOutlined, PlusOutlined, ReloadOutlined, RobotOutlined, SafetyCertificateOutlined, SendOutlined, ThunderboltOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector } from '../store'
import { message } from '../utils/feedback'
import { PageHeader, formatDateTime, timeAgo } from '../components/common'
import MarkdownView from '../components/MarkdownView'
import HubCards from '../components/HubCards'
import { StepsList } from '../components/ExecutionSteps'
import AppIcon from '../components/AppIcon'

const EXAMPLES: { icon: string; category: string; text: string }[] = [
  { icon: 'robot', category: '应用生成', text: '帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台' },
  { icon: 'sop', category: '技能创建', text: '帮我创建一个设备润滑管理技能并上架，沉淀 M-101 润滑判断与处置流程' },
  { icon: 'equipment', category: '智能体生成', text: '用该技能生成一个设备工程师智能体' },
  { icon: 'energy', category: '应用生成', text: '做一个能耗分析看板，查看近 10 天能耗趋势并挂载到工作台' },
  { icon: 'tool', category: '跨系统任务', text: '诊断 M-101 振动升高并生成工单草案' },
  { icon: 'operations', category: '综合看板', text: '做一个全厂运营驾驶舱，查看生产、质量、设备和销售订单' },
  { icon: 'database', category: '跨系统问答', text: '读取全部 11 套企业系统，概述当前关键数据' },
  { icon: 'approvals', category: '查询', text: '现在有哪些待审批？' }
]
const HUB_ACTION_LABEL: Record<string, string> = {
  draft: '插件草稿已生成', confirmed: '已确认', discarded: '已取消', confirm_failed: '确认失败', draft_failed: '生成失败', error: '处理失败'
}
const SCENARIO_LABEL: Record<string, string> = {
  equipment: '设备点检与检修', quality: '质量分析与 8D', sop: '工艺 SOP 助手', shift: '生产报表与班前会', safety: '安全培训与合规', energy: '能耗优化', kitting: '供应链齐套跟单', design: '研发设计辅助'
}

export default function HubPage() {
  const navigate = useNavigate()
  const user = useAppSelector((s) => s.session.user)
  const [searchParams, setSearchParams] = useSearchParams()
  const [catalog, setCatalog] = useState<any>(null)
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [messages, setMessages] = useState<any[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [pendingUser, setPendingUser] = useState<any>(null)
  const [error, setError] = useState('')
  const [panelTab, setPanelTab] = useState('apps')
  const [pq, setPQ] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const autoRef = useRef('')

  const setParams = (patch: Record<string, string | undefined>) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      Object.entries(patch).forEach(([k, v]) => { if (v === undefined || v === '') next.delete(k); else next.set(k, v) })
      return next
    }, { replace: true })
  }
  const refreshCatalog = async () => {
    try { const res = await api.get('/hub/plugins'); setCatalog(res) } catch { /* ignore */ }
  }
  const refreshSessions = async () => {
    try { const res = await api.get('/chat/sessions'); setSessions(res.sessions || []) } catch { /* ignore */ }
  }
  const loadSession = async (id: string) => {
    if (!id) return
    setDetailLoading(true)
    setError('')
    try {
      const res = await api.get(`/chat/sessions/${id}`)
      setSessionId(id)
      setMessages(res.messages || [])
      setParams({ session: id, prompt: undefined, q: undefined })
    } catch (e: any) {
      message.error(e.message || '加载对话失败')
      setSessionId('')
      setMessages([])
    } finally { setDetailLoading(false) }
  }
  const newChat = () => {
    if (sending) { message.warning('正在执行中，请稍候…'); return }
    setSessionId('')
    setMessages([])
    setInput('')
    setError('')
    setPendingUser(null)
    setParams({ session: undefined, prompt: undefined, q: undefined })
  }
  const send = async (rawText?: string) => {
    const text = (rawText ?? input).trim()
    if (!text || sending || detailLoading) return
    if (!rawText) setInput('')
    setError('')
    setPendingUser({ id: `local-${Date.now()}`, content: text })
    setSending(true)
    try {
      let sid = sessionId
      if (!sid) {
        const created = await api.post('/chat/sessions', { title: text.replace(/\s+/g, ' ').slice(0, 26), scenarioHint: 'hub' })
        sid = created.session.id
        setSessionId(sid)
        setParams({ session: sid, prompt: undefined, q: undefined })
        refreshSessions()
      }
      const res = await api.post(`/chat/sessions/${sid}/messages`, { content: text, scenarioKey: 'hub', modelCode: 'auto' })
      setMessages(res.messages || [])
      setPendingUser(null)
      setParams({ session: sid, prompt: undefined, q: undefined })
      refreshSessions()
      refreshCatalog()
    } catch (e: any) {
      setPendingUser(null)
      setError(e.message || '发送失败，请稍后重试')
      if (!rawText) setInput(text)
      message.error(e.message || '发送失败')
    } finally { setSending(false) }
  }
  const onHubChanged = async () => {
    if (!sessionId) return
    try { const res = await api.get(`/chat/sessions/${sessionId}`); setMessages(res.messages || []) } catch { /* ignore */ }
    refreshCatalog()
    refreshSessions()
  }
  const toggleMounted = async (key: string, mounted: boolean) => {
    try {
      await api.post(`/apps/${encodeURIComponent(key)}/${mounted ? 'unmount' : 'mount'}`, {})
      message.success(mounted ? `应用已下线：${key}` : `应用已挂载：${key}`)
      refreshCatalog()
    } catch (e: any) { message.error(e.message || '操作失败') }
  }
  const removeApp = async (key: string) => {
    try {
      await api.del(`/apps/${encodeURIComponent(key)}`)
      message.success('应用已删除')
      refreshCatalog()
    } catch (e: any) { message.error(e.message || '删除失败') }
  }

  useEffect(() => {
    if (!user?.id) return
    let alive = true
    ;(async () => {
      await Promise.all([refreshCatalog(), refreshSessions()])
      if (!alive) return
      const sid = searchParams.get('session')
      const prompt = searchParams.get('prompt')
      if (prompt) { setInput(prompt); setParams({ prompt: undefined }) }
      if (sid && !searchParams.get('q')) await loadSession(sid)
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  useEffect(() => {
    const prompt = searchParams.get('prompt')
    if (!prompt) return
    setInput(prompt)
    setSessionId('')
    setMessages([])
    setError('')
    setPendingUser(null)
    setParams({ prompt: undefined, session: undefined, q: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    const q = searchParams.get('q')
    if (!q || !user?.id) return
    if (autoRef.current === q) return
    autoRef.current = q
    void send(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user?.id])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, pendingUser, sending])

  const counts = catalog?.counts || {}
  const byType = catalog?.byType || {}
  const filterList = (list: any[], keys: string[]) => {
    const q = pq.trim().toLowerCase()
    if (!q) return list || []
    return (list || []).filter((it) => keys.some((k) => String(it[k] ?? '').toLowerCase().includes(q)))
  }
  const activeSession = sessions.find((s) => s.id === sessionId)
  const sessionOptions = useMemo(() => sessions.map((s) => ({ value: s.id, label: `${s.title || '新对话'}（${s.messageCount || 0} 条 · ${timeAgo(s.lastMessageAt)}）` })), [sessions])

  const renderRow = (p: any) => {
    if (p.type === 'app') {
      return (
        <div key={p.id} className="hub-plugin-row">
          <div className="wb-flex" style={{ gap: 8, alignItems: 'flex-start', minWidth: 0 }}>
            <span className="hub-kind-icon" style={{ background: `${p.color || '#2A80E9'}16`, color: p.color || '#2A80E9' }}><AppIcon name={p.icon || p.key} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="wb-flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13 }}>{p.name}</strong>
                {p.custom ? <Tag color="cyan" style={{ marginInlineEnd: 0 }}>AI 生成</Tag> : <Tag style={{ marginInlineEnd: 0 }}>内置</Tag>}
                {p.custom ? <Tag color={p.mounted ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{p.mounted ? '已挂载' : '草稿/已下线'}</Tag> : null}
              </div>
              <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{p.custom ? `${p.creatorName || '中枢'} · ${p.dataSourceCount || 0} 个数据视图 · ${p.systemCount || 0} 套系统` : `${p.priority} · 内置应用`}</div>
              <div className="wb-flex" style={{ gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => navigate(p.url)}>打开应用</Button>
                {p.custom ? <Button size="small" type="link" style={{ paddingInline: 4 }} onClick={() => toggleMounted(p.key, p.mounted)}>{p.mounted ? '下线' : '挂载'}</Button> : null}
                {p.custom ? (
                  <Popconfirm title={`删除应用「${p.name}」？`} okText="删除" cancelText="取消" onConfirm={() => removeApp(p.key)}>
                    <Button size="small" type="link" danger style={{ paddingInline: 4 }} icon={<DeleteOutlined />}>删除</Button>
                  </Popconfirm>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )
    }
    if (p.type === 'system') {
      return (
        <div key={p.id} className="hub-plugin-row">
          <div className="wb-flex" style={{ gap: 8, alignItems: 'flex-start', minWidth: 0 }}>
            <span className="hub-kind-icon" style={{ background: `${p.color || '#2A80E9'}16`, color: p.color || '#2A80E9' }}><AppIcon name={p.icon || 'database'} /></span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: 13 }}>{p.name}</strong>
              <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{p.protocol} · {p.resourceCount} 类资源 / {p.totalRecords} 条记录</div>
              <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => navigate(p.url)}>进入系统业务工作台 →</Button>
            </div>
          </div>
        </div>
      )
    }
    if (p.type === 'tool') {
      return (
        <div key={p.id} className="hub-plugin-row">
          <div style={{ minWidth: 0 }}>
            <div className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13 }}>{p.name}</strong>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>{p.category}</Tag>
              <Tag color={p.safety.includes('审批') || p.safety.includes('受控写') ? 'orange' : p.safety.includes('只读') ? 'green' : 'purple'} style={{ marginInlineEnd: 0 }}>{p.safety}</Tag>
            </div>
            <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{p.description}</div>
          </div>
        </div>
      )
    }
    if (p.type === 'skill') {
      return (
        <div key={p.id} className="hub-plugin-row">
          <div style={{ minWidth: 0 }}>
            <div className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13 }}>{p.name}</strong>
              <Tag style={{ marginInlineEnd: 0 }}>{p.category}</Tag>
              <Tag color={p.status === '已上架' ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{p.status}</Tag>
              {p.source === '超级智能体中枢' ? <Tag color="purple" style={{ marginInlineEnd: 0 }}>中枢生成</Tag> : null}
            </div>
            <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{String(p.description || '').slice(0, 70)}</div>
            <div className="wb-flex" style={{ gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
              <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => navigate('/skills')}>技能中心</Button>
              <Button size="small" type="link" style={{ paddingInline: 4 }} onClick={() => navigate(`/hub?prompt=${encodeURIComponent(`用技能「${p.name}」创建一个智能体`)}`)}>生成智能体</Button>
            </div>
          </div>
        </div>
      )
    }
    if (p.type === 'agent') {
      return (
        <div key={p.id} className="hub-plugin-row">
          <div style={{ minWidth: 0 }}>
            <div className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13 }}>{p.name}</strong>
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>{p.level}</Tag>
              <Tag color={p.status === '已上线' ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{p.status}</Tag>
              {p.source === '超级智能体中枢' ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>中枢生成</Tag> : null}
            </div>
            <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{p.code} · {p.tagline || p.description?.slice(0, 50)} · 技能 {p.skillNames?.length || 0} 个</div>
            <div className="wb-flex" style={{ gap: 4, marginTop: 4 }}>
              <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => navigate(p.url)}>打开对话</Button>
              <Button size="small" type="link" style={{ paddingInline: 4 }} onClick={() => navigate('/agents')}>智能体中心</Button>
            </div>
          </div>
        </div>
      )
    }
    return (
      <div key={p.id} className="hub-plugin-row">
        <div style={{ minWidth: 0 }}>
          <div className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13 }}>{p.name}</strong>
            <Tag style={{ marginInlineEnd: 0 }}>{p.category || p.provider || p.type}</Tag>
            {p.version ? <Tag style={{ marginInlineEnd: 0 }}>{p.version}</Tag> : null}
            {p.enabled !== undefined ? <Tag color={p.enabled ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{p.enabled ? '已启用' : '未启用'}</Tag> : null}
          </div>
          <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 2 }}>{p.code || p.key}{p.dataLevel ? ` · 数据级别 ${p.dataLevel}` : ''}{p.status ? ` · ${p.status}` : ''}</div>
          <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={() => navigate(p.url || '/knowledge')}>打开</Button>
        </div>
      </div>
    )
  }

  const tabs = [
    { key: 'systems', label: `系统(${counts.systems ?? 0})`, list: filterList(byType.system || [], ['name', 'code', 'description', 'protocol']) },
    { key: 'tools', label: `工具(${counts.tools ?? 0})`, list: filterList(byType.tool || [], ['name', 'key', 'description', 'category']) },
    { key: 'skills', label: `技能(${counts.skills ?? 0})`, list: filterList(byType.skill || [], ['name', 'key', 'category', 'description', 'status']) },
    { key: 'agents', label: `智能体(${counts.agents ?? 0})`, list: filterList(byType.agent || [], ['name', 'code', 'tagline', 'description', 'status']) },
    { key: 'apps', label: `应用(${counts.apps ?? 0})`, list: filterList(byType.app || [], ['name', 'key', 'description', 'status']) },
    { key: 'knowledge', label: `知识(${counts.knowledge ?? 0})`, list: filterList(byType.knowledge || [], ['name', 'code', 'category', 'owner']) },
    { key: 'models', label: `模型(${counts.models ?? 0})`, list: filterList(byType.model || [], ['name', 'code', 'provider', 'dataLevel']) }
  ]
  const activeTab = tabs.find((t) => t.key === panelTab) || tabs[0]

  return (
    <div className="page-wrap">
      <PageHeader
        title={<span className="wb-flex" style={{ gap: 10, flexWrap: 'wrap' }}><span className="hub-title-badge"><RobotOutlined /></span>超级智能体中枢<span className="hub-sub-badge">万物皆插件</span></span>}
        description="一个底座 · 自然语言对话完成技能创建、智能体生成、应用生成与挂载、跨多个企业系统完成任务；系统 / 工具 / 技能 / 智能体 / 应用 / 知识 / 模型统一为可挂载插件。"
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button icon={<AppstoreAddOutlined />} onClick={() => navigate('/apps')}>应用中心</Button>
            <Button icon={<NodeIndexOutlined />} onClick={() => navigate('/skills')}>技能中心</Button>
            <Button icon={<RobotOutlined />} onClick={() => navigate('/agents')}>智能体中心</Button>
            <Button icon={<ReloadOutlined />} onClick={refreshCatalog}>刷新插件</Button>
          </div>
        }
      />

      <div className="hub-kpis">
        {[
          ['系统', counts.systems ?? 0, '#2A80E9'], ['工具', counts.tools ?? 0, '#7C5CFC'], ['技能', counts.skills ?? 0, '#13A8A8'],
          ['智能体', counts.agents ?? 0, '#3BA776'], ['应用', counts.apps ?? 0, '#F3AD48'], ['AI生成应用', `${counts.mountedCustomApps ?? 0}/${counts.customApps ?? 0}`, '#E45757'],
          ['知识', counts.knowledge ?? 0, '#8C6E4B'], ['模型', counts.models ?? 0, '#2A80E9']
        ].map(([label, value, color]: any) => (
          <div key={label} className="wb-card hub-kpi" style={{ borderTop: `3px solid ${color}` }}>
            <div className="wb-subtle" style={{ fontSize: 11.5 }}>{label}</div>
            <div style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.35 }}>{value}</div>
          </div>
        ))}
      </div>

      <div className="hub-layout">
        <div className="wb-card hub-chat-card">
          <div className="hub-chat-head">
            <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
              <Select
                size="small"
                style={{ width: 260 }}
                placeholder="选择历史对话"
                value={sessionId || undefined}
                options={sessionOptions}
                onChange={(id) => loadSession(id)}
                allowClear
                onClear={newChat}
              />
              <Button size="small" icon={<PlusOutlined />} onClick={newChat} disabled={sending}>新对话</Button>
              {activeSession?.messageCount ? <span className="wb-subtle" style={{ fontSize: 12 }}>{activeSession.messageCount} 条消息 · {activeSession.title}</span> : null}
            </div>
            <div className="wb-flex" style={{ gap: 8 }}>
              <Button size="small" icon={<ReloadOutlined />} onClick={() => loadSession(sessionId)} disabled={!sessionId || sending}>刷新</Button>
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>中枢模式 · 自动编排</Tag>
            </div>
          </div>

          <div className="hub-chat-scroll" ref={scrollRef}>
            {detailLoading ? (
              <div style={{ padding: 36, textAlign: 'center' }}><Spin /><div className="wb-subtle" style={{ marginTop: 8 }}>正在加载对话…</div></div>
            ) : !messages.length && !pendingUser && !sending ? (
              <div className="hub-welcome">
                <div className="hub-welcome-badge"><RobotOutlined /></div>
                <h2>超级智能体中枢</h2>
                <p>直接描述你要完成的事情。中枢会自动判断意图：生成<strong>技能</strong>、<strong>智能体</strong>、<strong>应用</strong>草稿并确认沉淀/挂载，或调用场景任务引擎与跨系统工具完成跨多个系统的业务任务；写操作只生成审批草案，由人在审批中心确认后回写。</p>
                <div className="hub-example-grid">
                  {EXAMPLES.map((s, i) => (
                    <button key={i} type="button" className="hub-example-card" onClick={() => send(s.text)}>
                      <span className="wb-flex" style={{ gap: 6 }}>
                        <AppIcon name={s.icon} style={{ color: '#2A80E9' }} />
                        <span className="chat-suggest-cat">{s.category}</span>
                      </span>
                      <span className="chat-suggest-text">{s.text}</span>
                    </button>
                  ))}
                </div>
                <div className="hub-welcome-tip">
                  推荐路径：① 创建并上架技能 → ② “用该技能生成一个智能体” → ③ “做一个设备点检应用并挂载到工作台” → ④ “诊断 M-101 振动升高并生成工单草案”。全程自然语言，无需写代码。
                </div>
              </div>
            ) : (
              <div className="hub-messages">
                {messages.map((m) => m.role === 'user' ? (
                  <div key={m.id} className="hub-msg user">
                    <div className="hub-bubble-user">{m.content}</div>
                  </div>
                ) : (
                  <div key={m.id} className="hub-msg assistant">
                    <div className="hub-avatar">中</div>
                    <div className="hub-msg-body">
                      <div className="chat-msg-head" style={{ marginBottom: 4 }}>
                        <strong style={{ fontSize: 13.5 }}>超级智能体中枢</strong>
                        {m.meta?.hubAction ? <Tag color={m.meta.hubAction === 'confirmed' ? 'green' : m.meta.hubAction.includes('failed') || m.meta.hubAction === 'error' ? 'red' : 'purple'} style={{ marginInlineEnd: 0 }}>{HUB_ACTION_LABEL[m.meta.hubAction] || m.meta.hubAction}</Tag> : null}
                        {m.meta?.hubKind ? <Tag style={{ marginInlineEnd: 0 }}>{m.meta.hubKind === 'app' ? '应用' : m.meta.hubKind === 'skill' ? '技能' : m.meta.hubKind === 'agent' ? '智能体' : '插件'}</Tag> : null}
                        {m.meta?.scenarioName ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{m.meta.scenarioName}</Tag> : null}
                        {m.scenarioKey ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{SCENARIO_LABEL[m.scenarioKey] || m.scenarioKey}</Tag> : null}
                        {m.task ? <Tag style={{ marginInlineEnd: 0 }}>任务 {m.task.code}</Tag> : null}
                        <span className="wb-subtle" style={{ fontSize: 11.5 }}>{formatDateTime(m.createdAt)}</span>
                      </div>
                      <div className="chat-answer"><MarkdownView content={m.content || ''} /></div>
                      {m.meta?.intentType === 'hub' ? <HubCards hub={m.meta} onChanged={onHubChanged} /> : null}
                      {m.steps?.length ? (
                        <details className="hub-steps">
                          <summary>执行步骤（{m.steps.length} 步）· 工具调用与中间结果可追溯</summary>
                          <div style={{ marginTop: 6 }}><StepsList steps={m.steps} /></div>
                        </details>
                      ) : null}
                      <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                        {m.task ? <Button size="small" type="primary" onClick={() => navigate(`/tasks/${m.task.id}`)}>查看任务与执行轨迹</Button> : null}
                        {m.taskId && !m.task ? <Button size="small" type="primary" onClick={() => navigate(`/tasks/${m.taskId}`)}>查看任务</Button> : null}
                        {(m.approval || m.approvalId || m.meta?.approvalId) ? <Button size="small" onClick={() => navigate('/approvals')}>前往审批中心</Button> : null}
                        {m.approval?.receipt?.receiptNo ? <Tag color="green" style={{ marginInlineEnd: 0 }}>回执 {m.approval.receipt.receiptNo}</Tag> : null}
                      </div>
                      {m.meta && ['scenario', 'system_qa', 'agent', 'query'].includes(m.meta.intentType || '') ? (
                        <div className="wb-subtle" style={{ fontSize: 11.5, marginTop: 6 }}>
                          {m.meta.modelCode ? `模型 ${m.meta.model || m.meta.modelCode}` : ''}
                          {m.meta.provider ? `（${m.meta.provider === 'local' ? '本地确定性引擎' : m.meta.provider}）` : ''}
                          {['system_qa', 'agent'].includes(m.meta.intentType) && (m.meta.systemsRead || []).length ? ` · 已读取系统 ${m.meta.systemsRead.length}/${m.meta.totalSystems || 11} 套` : ''}
                          {m.meta.tokens ? ` · ${m.meta.tokens} tokens` : ''}
                          {m.meta.durationMs ? ` · 耗时 ${m.meta.durationMs}ms` : ''}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
                {pendingUser ? (
                  <div className="hub-msg user"><div className="hub-bubble-user">{pendingUser.content}</div></div>
                ) : null}
                {sending ? (
                  <div className="hub-msg assistant">
                    <div className="hub-avatar">中</div>
                    <div className="hub-msg-body">
                      <div className="wb-flex" style={{ gap: 8 }}><Spin size="small" /><strong style={{ fontSize: 13 }}>中枢正在理解意图并编排…</strong></div>
                      <div className="wb-subtle" style={{ fontSize: 12, marginTop: 4 }}>识别技能/智能体/应用创建意图 → 生成草稿；业务任务 → 场景任务引擎/跨系统只读工具；写操作仅生成审批草案。</div>
                    </div>
                  </div>
                ) : null}
                {error ? <div className="wb-alert-strip" style={{ background: '#fff1f0', borderColor: '#ffccc7', color: '#a8071a' }}>发送失败：{error}</div> : null}
              </div>
            )}
          </div>

          <div className="hub-composer">
            <div className="chat-composer">
              <div className="chat-composer-controls">
                <Tag color="purple" style={{ marginInlineEnd: 0 }}>超级智能体中枢</Tag>
                <span className="wb-subtle">自然语言创建技能/智能体/应用并挂载 · 跨系统任务自动编排 · 写操作进入审批 · 全链路审计</span>
              </div>
              <div className="chat-composer-inputrow">
                <Input.TextArea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.nativeEvent as any).keyCode !== 229) { e.preventDefault(); void send() } }}
                  autoSize={{ minRows: 2, maxRows: 7 }}
                  disabled={sending || detailLoading}
                  placeholder="用自然语言描述目标，例如：帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台"
                  variant="borderless"
                  style={{ padding: 0, fontSize: 14, lineHeight: 1.6, background: 'transparent' }}
                />
                <Button type="primary" shape="circle" size="large" icon={<ArrowUpOutlined />} loading={sending} disabled={!input.trim() || sending || detailLoading} onClick={() => send()} />
              </div>
            </div>
            <div className="chat-composer-hint">Enter 发送 · Shift+Enter 换行 · 草稿卡片可继续点击确认/取消 · 技能/智能体上架需 IT/OT 或管理员权限，应用生成挂载所有岗位可用</div>
          </div>
        </div>

        <aside className="wb-card hub-plugin-panel">
          <div className="wb-card-title" style={{ marginBottom: 8 }}>
            <span><ApartmentOutlined /> 插件目录（万物皆插件）</span>
            <span className="wb-subtle">{catalog?.counts?.total ?? 0} 个插件</span>
          </div>
          <Input allowClear size="small" value={pq} onChange={(e) => setPQ(e.target.value)} placeholder="搜索系统 / 工具 / 技能 / 智能体 / 应用 / 知识 / 模型" style={{ marginBottom: 8 }} />
          <Tabs
            className="hub-plugin-tabs"
            size="small"
            activeKey={activeTab.key}
            onChange={setPanelTab}
            items={tabs.map((t) => ({
              key: t.key,
              label: t.label.replace(/\(.*\)/, ''),
              children: (
                <div className="hub-plugin-list">
                  {t.list.length ? t.list.map(renderRow) : <div className="wb-subtle" style={{ padding: 14, textAlign: 'center' }}>暂无匹配插件</div>}
                </div>
              )
            }))}
          />
          <div className="hub-plugin-foot">
            <div><strong>挂载点</strong>：工作台快捷应用 · 应用中心 · 智能体/技能中心 · 中枢插件目录</div>
            <div style={{ marginTop: 4 }}>统一底座：{counts.systems ?? 0} 系统 · {counts.tools ?? 0} 工具 · {counts.skills ?? 0} 技能 · {counts.agents ?? 0} 智能体 · {counts.apps ?? 0} 应用 · {counts.knowledge ?? 0} 知识 · {counts.models ?? 0} 模型</div>
            <div style={{ marginTop: 4 }}>插件变更全部写审计（app.create / app.mount / skill.create / agent.create / hub.draft.confirm），原始系统访问仍遵循只读/受控写边界。</div>
          </div>
        </aside>
      </div>
    </div>
  )
}
