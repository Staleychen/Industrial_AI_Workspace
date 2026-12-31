import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Tag } from 'antd'
import {
  AppstoreAddOutlined, CheckCircleOutlined, NodeIndexOutlined, RobotOutlined, SafetyCertificateOutlined,
  ThunderboltOutlined, DeleteOutlined, ArrowRightOutlined, RocketOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { message } from '../utils/feedback'
import { useAppDispatch, useAppSelector, bumpRefresh } from '../store'

const KIND_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  skill: { label: '技能', color: '#7C5CFC', icon: <NodeIndexOutlined /> },
  agent: { label: '智能体', color: '#2A80E9', icon: <RobotOutlined /> },
  app: { label: '应用', color: '#13A8A8', icon: <AppstoreAddOutlined /> }
}

function ResultCard({ r, onOpen, onMounted }: { r: any; onOpen: (url: string) => void; onMounted: (key: string) => void }) {
  const navigate = useNavigate()
  const [mounting, setMounting] = useState(false)
  const meta = KIND_META[r.kind] || { label: '插件', color: '#2A80E9', icon: <RocketOutlined /> }
  const mounted = r.kind === 'app' ? Boolean(r.mounted || r.__mounted) : undefined
  const mount = async () => {
    setMounting(true)
    try {
      await api.post(`/apps/${encodeURIComponent(r.key)}/mount`, {})
      message.success(`应用「${r.name}」已挂载到应用中心与工作台快捷应用`)
      onMounted(r.key)
    } catch (e: any) {
      message.error(e.message || '挂载失败')
    } finally { setMounting(false) }
  }
  return (
    <div className="hub-result-card" style={{ borderColor: `${meta.color}55` }}>
      <div className="wb-flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="hub-kind-icon" style={{ background: `${meta.color}16`, color: meta.color }}>{meta.icon}</span>
          <strong style={{ fontSize: 13.5 }}>{r.name || r.title}</strong>
          <Tag color="green" style={{ marginInlineEnd: 0 }}><CheckCircleOutlined /> {r.status || '已处理'}</Tag>
          {r.pendingApproval ? <Tag color="orange" style={{ marginInlineEnd: 0 }}>待管理员上架/上线</Tag> : null}
          {r.kind === 'app' ? <Tag color={mounted ? 'cyan' : 'default'} style={{ marginInlineEnd: 0 }}>{mounted ? '已挂载' : '未挂载草稿'}</Tag> : null}
        </div>
        <div className="wb-flex" style={{ flexWrap: 'wrap', gap: 6 }}>
          {r.kind === 'skill' ? (
            <>
              <Button size="small" icon={<RobotOutlined />} onClick={() => navigate(`/hub?prompt=${encodeURIComponent(`用技能「${r.name}」创建一个智能体`)}`)}>用它生成智能体</Button>
              <Button size="small" onClick={() => navigate('/skills')}>技能中心</Button>
            </>
          ) : null}
          {r.kind === 'agent' ? (
            <>
              <Button size="small" type="primary" icon={<RobotOutlined />} onClick={() => onOpen(r.url || `/chat?agent=${r.id}`)}>使用该智能体</Button>
              <Button size="small" onClick={() => navigate('/agents')}>智能体中心</Button>
            </>
          ) : null}
          {r.kind === 'app' ? (
            <>
              {!mounted ? <Button size="small" type="primary" loading={mounting} onClick={mount}>挂载到工作台</Button> : null}
              <Button size="small" type={mounted ? 'primary' : 'default'} icon={<ArrowRightOutlined />} onClick={() => onOpen(r.url || `/apps/${r.key}`)}>打开应用</Button>
              <Button size="small" onClick={() => navigate('/apps')}>应用中心</Button>
            </>
          ) : null}
          {!['skill', 'agent', 'app'].includes(r.kind) ? <Button size="small" onClick={() => navigate('/hub')}>返回中枢</Button> : null}
        </div>
      </div>
      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 7 }}>{r.message || '已完成处理'}</div>
      {r.key || r.code ? <div className="wb-subtle wb-mono" style={{ fontSize: 11.5, marginTop: 4 }}>{r.kind === 'app' ? '应用 Key' : r.kind === 'skill' ? '技能 Key' : '智能体编码'}：{r.key || r.code}</div> : null}
    </div>
  )
}

function DraftCard({ d, onConfirm, busy }: { d: any; onConfirm: (action: string) => void; busy: string }) {
  const user = useAppSelector((s) => s.session.user)
  const elevated = ['admin', 'itot'].includes(user?.role || '')
  const kind = d.kind
  const meta = KIND_META[kind] || { label: '插件', color: '#2A80E9', icon: <RocketOutlined /> }
  const draft = d.draft || {}
  const ds = draft.dataSources || []
  const primaryAction = kind === 'app' ? 'mount' : elevated ? 'publish' : 'save'
  const primaryLabel = kind === 'app' ? '生成并挂载' : elevated ? (kind === 'skill' ? '保存并上架' : '创建并上线') : '保存为草稿（待管理员上架/上线）'
  const secondaryAction = kind === 'app' || elevated ? 'save' : null
  const secondaryLabel = kind === 'app' ? '仅保存草稿' : '仅保存草稿'
  return (
    <div className="hub-draft-card" style={{ borderColor: `${meta.color}66` }}>
      <div className="wb-flex-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
        <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="hub-kind-icon" style={{ background: `${meta.color}16`, color: meta.color }}>{meta.icon}</span>
          <div>
            <div className="wb-flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14 }}>{d.title || draft.name}</strong>
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>{meta.label}草稿</Tag>
              {d.provider === 'local' || d.provider === 'local-rules' ? <Tag style={{ marginInlineEnd: 0 }}>本地模板/规则生成</Tag> : d.provider ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>模型生成</Tag> : null}
            </div>
            <div className="wb-subtle" style={{ fontSize: 12, marginTop: 2 }}>确认后沉淀为底座插件；可继续补充描述重新生成草稿</div>
          </div>
        </div>
      </div>
      <div className="hub-draft-summary">
        {kind === 'app' ? (
          <>
            <div><b>应用描述：</b>{draft.description}</div>
            <div><b>聚合系统：</b>{[...new Set(ds.map((x: any) => x.systemName || x.systemId))].join('、') || '—'}</div>
            <div><b>数据视图（{ds.length}）：</b>{ds.map((x: any) => `${x.label || x.resource}（${x.systemCode}）`).join('、')}</div>
            <div><b>KPI：</b>{(draft.metrics || []).map((m: any) => m.label).join('、')}{draft.chart?.enabled ? ` · 趋势图（${draft.chart.mode === 'energy' ? '能耗' : '测点'}）` : ''}</div>
            <div><b>安全护栏：</b>{(draft.guardrails || []).slice(0, 2).join('；')}</div>
          </>
        ) : kind === 'skill' ? (
          <>
            <div><b>定位：</b>{draft.category || '通用'} · {draft.agentLevel || 'L2'} · {draft.version || 'v1.0.0'}</div>
            <div><b>作用：</b>{String(draft.description || '').slice(0, 220)}</div>
            <div><b>数据来源：</b>{(draft.dataSources || []).join('、') || '—'}</div>
            <div><b>验收规则：</b>{(draft.acceptance || []).slice(0, 3).join('；') || '—'}</div>
            <div><b>工具步骤：</b>{(draft.tools || []).slice(0, 4).join('、') || '—'}</div>
          </>
        ) : (
          <>
            <div><b>定位：</b>{draft.tagline || '企业智能体'} · {draft.level || 'L2'}</div>
            <div><b>描述：</b>{String(draft.description || '').slice(0, 220)}</div>
            <div><b>关联技能：</b>{(draft.skills || []).length ? draft.skills.join('、') : '按场景默认技能'}</div>
            <div><b>建议问题：</b>{(draft.suggestions || []).slice(0, 2).join('；') || '—'}</div>
          </>
        )}
      </div>
      {!elevated && (kind === 'skill' || kind === 'agent') ? (
        <div className="hub-draft-note"><SafetyCertificateOutlined /> 普通岗位可自然语言创建草稿；正式上架/上线需 IT/OT 或超级管理员确认，确保底座插件质量与权限治理。</div>
      ) : null}
      <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <Button type="primary" icon={<ThunderboltOutlined />} loading={busy === `${d.id}:${primaryAction}`} disabled={Boolean(busy)} onClick={() => onConfirm(primaryAction)}>{primaryLabel}</Button>
        {secondaryAction ? <Button loading={busy === `${d.id}:${secondaryAction}`} disabled={Boolean(busy)} onClick={() => onConfirm(secondaryAction)}>{secondaryLabel}</Button> : null}
        <Button icon={<DeleteOutlined />} loading={busy === `${d.id}:discard`} disabled={Boolean(busy)} onClick={() => onConfirm('discard')}>取消</Button>
      </div>
    </div>
  )
}

export default function HubCards({ hub, onChanged }: { hub: any; onChanged?: () => void }) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [busy, setBusy] = useState('')
  const [local, setLocal] = useState<Record<string, { status: string; result?: any }>>({})
  const [mountedKeys, setMountedKeys] = useState<Record<string, boolean>>({})
  if (!hub || typeof hub !== 'object') return null
  const drafts = Array.isArray(hub.drafts) ? hub.drafts : []
  const rawResults = Array.isArray(hub.results) ? hub.results : hub.result ? [hub.result] : []
  const resultKeys = new Set(rawResults.map((r: any) => `${r.kind}:${r.id || r.key || r.name}`))

  const confirm = async (draft: any, action: string) => {
    setBusy(`${draft.id}:${action}`)
    try {
      if (action === 'discard') {
        const res = await api.post(`/hub/drafts/${encodeURIComponent(draft.id)}/discard`, {})
        if (!res.appended) setLocal((p) => ({ ...p, [draft.id]: { status: 'discarded' } }))
        message.success(res.message || '已取消草稿')
      } else {
        const res = await api.post(`/hub/drafts/${encodeURIComponent(draft.id)}/confirm`, { action })
        if (res.already || !res.appended) setLocal((p) => ({ ...p, [draft.id]: { status: 'confirmed', result: res.result } }))
        message.success(res.result?.message || '已确认')
      }
      dispatch(bumpRefresh())
      await onChanged?.()
    } catch (e: any) {
      message.error(e.message || '操作失败')
    } finally { setBusy('') }
  }
  const markMounted = (key: string) => {
    setMountedKeys((p) => ({ ...p, [key]: true }))
    dispatch(bumpRefresh())
    onChanged?.()
  }
  const openUrl = (url: string) => {
    if (!url) return
    onChanged?.()
    navigate(url)
  }
  const errors = Array.isArray(hub.errors) ? hub.errors.filter(Boolean) : []

  return (
    <div className="hub-cards">
      {drafts.map((d: any) => {
        const loc = local[d.id]
        const result = loc?.result || d.result
        const status = loc?.status || d.status
        if (result || status === 'confirmed') return result ? <ResultCard key={d.id} r={{ ...result, __mounted: mountedKeys[result.key] }} onOpen={openUrl} onMounted={markMounted} /> : null
        if (status === 'discarded') return <div key={d.id} className="hub-discard-note">已取消{d.kindLabel || ''}草稿「{d.title}」</div>
        if (resultKeys.has(`${d.kind}:${d.result?.id || d.result?.key || d.title}`)) return null
        return <DraftCard key={d.id} d={d} busy={busy} onConfirm={(action) => confirm(d, action)} />
      })}
      {rawResults.map((r: any, i: number) => {
        // 若同一消息的 drafts 已渲染同一结果，则跳过重复
        const dup = drafts.some((d: any) => {
          const lr = local[d.id]?.result || d.result
          return lr && (lr.id === r.id && lr.key === r.key && lr.kind === r.kind)
        })
        if (dup && !drafts.some((d: any) => local[d.id]?.result)) return null
        return <ResultCard key={`${r.kind || 'r'}-${r.id || r.key || i}`} r={{ ...r, __mounted: mountedKeys[r.key] }} onOpen={openUrl} onMounted={markMounted} />
      })}
      {errors.length ? <div className="hub-draft-note" style={{ color: '#a8071a' }}>处理提示：{errors.join('；')}</div> : null}
      {hub.hubAction === 'discarded' && !drafts.some((d: any) => local[d.id] || d.status === 'discarded') ? <div className="hub-discard-note">草稿已取消</div> : null}
    </div>
  )
}
