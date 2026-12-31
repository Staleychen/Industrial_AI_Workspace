import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Avatar, Button, Input, Modal, Popconfirm, Tag, Tooltip } from 'antd'
import { message } from '../utils/feedback'
import {
  ArrowLeftOutlined,
  DownloadOutlined,
  FileTextOutlined,
  PlayCircleOutlined,
  RedoOutlined,
  SafetyOutlined,
  SendOutlined,
  StopOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useAppDispatch, useAppSelector, bumpRefresh } from '../store'
import { PageHeader, Loading, ErrorBox, StatusTag, PriorityTag, LevelTag, formatDateTime, KeyValue, renderValue } from '../components/common'
import MarkdownView from '../components/MarkdownView'
import { StepsList, RunTimeline } from '../components/ExecutionSteps'
import CitationList from '../components/CitationList'
import ArtifactViewer, { ARTIFACT_TYPE_LABEL } from '../components/ArtifactViewer'
import ApprovalCard from '../components/ApprovalCard'

function downloadArtifact(a: any) {
  const name = `${a.code || 'artifact'}-${(a.title || 'deliverable').slice(0, 24)}.json`
  const blob = new Blob([JSON.stringify(a.content ?? {}, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.session.user)
  const [detail, setDetail] = useState<any>(null)
  const [approvals, setApprovals] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [input, setInput] = useState('')
  const [previewArtifact, setPreviewArtifact] = useState<any>(null)

  const load = async () => {
    setError('')
    try {
      const d = await api.get(`/tasks/${id}`)
      setDetail(d)
      const ap = await api.get(`/approvals?taskId=${encodeURIComponent(d.task.id)}`)
      setApprovals((ap.approvals || []).filter((x: any) => x.taskId === d.task.id))
    } catch (e: any) {
      setError(e.message || '加载任务失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    dispatch(bumpRefresh())
  }, [id, dispatch])

  useEffect(() => {
    setLoading(true)
    setDetail(null)
    load()
  }, [id])

  const execute = async (content?: string) => {
    if (!detail) return
    setRunning(true)
    try {
      if (content) {
        await api.post(`/tasks/${detail.task.id}/messages`, { content })
        setInput('')
      } else {
        await api.post(`/tasks/${detail.task.id}/run`, {})
      }
      message.success('执行完成，已生成执行轨迹与交付物')
      dispatch(bumpRefresh())
      await load()
    } catch (e: any) {
      message.error(e.message || '执行失败')
    } finally {
      setRunning(false)
    }
  }

  const cancelTask = async () => {
    try {
      await api.patch(`/tasks/${detail.task.id}`, { status: 'cancelled' })
      message.success('任务已取消')
      await load()
    } catch (e: any) {
      message.error(e.message || '取消失败')
    }
  }

  const openArtifact = async (artifactId: string) => {
    const local = (detail?.artifacts || []).find((a: any) => a.id === artifactId)
    if (local) {
      setPreviewArtifact(local)
      return
    }
    try {
      const res = await api.get(`/artifacts/${artifactId}`)
      setPreviewArtifact(res.artifact)
    } catch (e: any) {
      message.error(e.message || '交付物不存在')
    }
  }

  const signArtifact = async (a: any) => {
    try {
      await api.post(`/artifacts/${a.id}/sign`, {})
      message.success('已签署')
      await load()
      setPreviewArtifact(null)
    } catch (e: any) {
      message.error(e.message || '签署失败')
    }
  }

  const archiveArtifact = async (a: any) => {
    try {
      await api.post(`/artifacts/${a.id}/archive`, {})
      message.success('已归档')
      await load()
      setPreviewArtifact(null)
    } catch (e: any) {
      message.error(e.message || '归档失败')
    }
  }

  if (loading) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} onRetry={load} /></div>
  if (!detail) return null

  const task = detail.task
  const runs = detail.runs || []
  const latestRun = runs[0] || null
  const artifacts = detail.artifacts || []
  const messages = detail.messages || []
  const obj = task.object || {}
  const constraints = task.constraints || []
  const resources = task.resources || {}
  const resp = task.responsibility || {}
  const elevated = ['manager', 'itot', 'admin'].includes(user?.role || '')
  const isOwner = task.userId === user?.id
  const canManage = isOwner || elevated
  const canCancel = canManage && ['pending', 'awaiting_approval'].includes(task.status)
  const canRun = canManage && ['pending', 'failed'].includes(task.status)
  const canSign = (a: any) => {
    const byType = a.type === '8d_report' ? ['quality', 'manager', 'itot', 'admin'].includes(user?.role || '') : canManage
    return byType && !a.signedBy && !a.archived && ['待签署', '待确认', '待审批', '已生成'].includes(a.status)
  }
  const canArchive = (a: any) => canManage && !a.archived

  return (
    <div className="page-wrap">
      <PageHeader
        title={
          <span className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button type="text" size="small" icon={<ArrowLeftOutlined />} onClick={() => navigate('/tasks')} />
            {task.title}
          </span>
        }
        description={
          <span>
            {task.code} · {task.scenarioName} · 发起人 {task.userName}（{task.roleName}） · 创建于 {formatDateTime(task.createdAt)}
            {task.dueAt ? ` · 时限 ${formatDateTime(task.dueAt)}` : ''}
          </span>
        }
        extra={
          <>
            <PriorityTag priority={task.priority} />
            <LevelTag level={task.agentLevel} />
            <StatusTag status={task.status} />
            {canCancel ? (
              <Popconfirm title="确认取消该任务？" onConfirm={cancelTask}>
                <Button icon={<StopOutlined />}>取消任务</Button>
              </Popconfirm>
            ) : null}
            {canRun ? (
              <Button
                type="primary"
                icon={task.status === 'pending' ? <PlayCircleOutlined /> : <RedoOutlined />}
                loading={running}
                disabled={running}
                onClick={() => execute()}
              >
                {task.status === 'pending' ? '执行任务' : '重新执行'}
              </Button>
            ) : task.status === 'running' ? (
              <Button type="primary" loading disabled>
                执行中…
              </Button>
            ) : null}
          </>
        }
      />

      {task.resultSummary ? (
        <Alert
          style={{ marginBottom: 16 }}
          type={task.status === 'awaiting_approval' ? 'warning' : 'success'}
          showIcon
          message={<span style={{ fontSize: 13 }}>{task.resultSummary}</span>}
        />
      ) : (
        <Alert
          style={{ marginBottom: 16 }}
          type="info"
          showIcon
          message={
            <span style={{ fontSize: 13 }}>
              任务单已创建，等待执行。点击右上角“执行任务”将依次完成：上下文装配 → 计划与技能选择 → 工具执行 → 结果校验 → 交付与审批 → 回执与复盘。
            </span>
          }
        />
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(320px, 1fr)', gap: 16, alignItems: 'start' }}>
        <div className="wb-stack" style={{ gap: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>任务单（五字段组）</span>
              <span className="wb-subtle">可执行 · 可审计 · 可复用</span>
            </div>
            <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>① 对象</div>
                {Object.entries(obj).length ? (
                  Object.entries(obj).map(([k, v]) => <KeyValue key={k} label={k} value={renderValue(v)} />)
                ) : (
                  <span className="wb-muted">-</span>
                )}
                <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 6px' }}>② 目标</div>
                <div className="wb-muted" style={{ fontSize: 13 }}>{task.goal}</div>
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>③ 约束</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {constraints.map((c: string, i: number) => (
                    <li key={i} style={{ fontSize: 13 }}>
                      {c}
                    </li>
                  ))}
                </ul>
                <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 6px' }}>④ 资源</div>
                <KeyValue label="知识范围" value={renderValue(resources['知识范围'])} />
                <KeyValue label="技能" value={renderValue(resources['技能'])} />
                <KeyValue label="模型" value={renderValue(resources['模型'])} />
                <KeyValue label="可调用系统" value={renderValue(resources['可调用系统'])} />
              </div>
            </div>
            <div className="wb-divider" />
            <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>⑤ 责任与验收</div>
                <KeyValue label="发起人" value={resp['发起人']} />
                <KeyValue label="审批人" value={resp['审批人']} />
                <KeyValue label="交付物" value={resp['交付物']} />
                <KeyValue label="时限" value={resp['时限']} />
                <KeyValue label="验收标准" value={task.acceptanceCriteria} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>执行与模型</div>
                <KeyValue label="智能体等级" value={task.agentLevel} />
                <KeyValue label="模型" value={task.modelCode || 'auto（执行时路由）'} />
                <KeyValue label="工厂" value={task.siteId === 'site-1' ? '苏州一号工厂' : task.siteId} />
                <KeyValue label="更新时间" value={formatDateTime(task.updatedAt)} />
              </div>
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>对话与执行</span>
              <span className="wb-subtle">{messages.length} 条消息 · 对话是任务的一种交互形态</span>
            </div>
            <div className="wb-stack" style={{ gap: 12 }}>
              {messages.map((m: any) => {
                if (m.role === 'user') {
                  return (
                    <div key={m.id} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <div className="wb-chat-bubble user" style={{ maxWidth: '86%' }}>
                        <div className="wb-flex" style={{ justifyContent: 'flex-end', marginBottom: 4 }}>
                          <span className="wb-subtle">{m.createdAt ? formatDateTime(m.createdAt) : ''}</span>
                          <Avatar size={18} style={{ background: user?.color || '#2A80E9', fontSize: 11 }}>
                            {user?.name?.slice(0, 1)}
                          </Avatar>
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{m.content}</div>
                      </div>
                    </div>
                  )
                }
                const meta = m.meta || {}
                const steps = m.steps || []
                const citations = m.citations || []
                const artIds = m.artifactIds || []
                return (
                  <div key={m.id} className="wb-chat-bubble">
                    <div className="wb-flex-between" style={{ marginBottom: 6, flexWrap: 'wrap' }}>
                      <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                        <Avatar size={22} style={{ background: '#2A80E9', fontSize: 11 }}>
                          AI
                        </Avatar>
                        <strong style={{ fontSize: 13.5 }}>数智江海·工业工作台</strong>
                        {meta.modelCode ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{meta.modelCode}</Tag> : null}
                        {meta.provider ? <Tag style={{ marginInlineEnd: 0 }}>{meta.provider === 'local' ? '本地确定性引擎' : meta.provider}</Tag> : null}
                        {typeof meta.confidence === 'number' ? <Tag color="green" style={{ marginInlineEnd: 0 }}>置信度 {Math.round(meta.confidence * 100)}%</Tag> : null}
                        {meta.approvalCode ? <Tag color="orange" style={{ marginInlineEnd: 0 }}>审批 {meta.approvalCode}</Tag> : null}
                      </div>
                      <span className="wb-subtle">{m.createdAt ? formatDateTime(m.createdAt) : ''}</span>
                    </div>
                    <MarkdownView content={m.content} />
                    {steps.length ? (
                      <div style={{ marginTop: 10, background: '#f8fafd', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 10px' }}>
                        <div className="wb-subtle" style={{ padding: '4px 0 2px' }}>
                          执行步骤（{steps.length}）· 工具调用与中间结果可见
                        </div>
                        <StepsList steps={steps} />
                      </div>
                    ) : null}
                    {citations.length ? (
                      <div style={{ marginTop: 10 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>参考来源（{citations.length} 条，均绑定版本与生效日期）</div>
                        <CitationList citations={citations} />
                      </div>
                    ) : null}
                    {artIds.length ? (
                      <div style={{ marginTop: 10 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>本轮交付物</div>
                        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                          {artIds.map((aid: string) => {
                            const a = artifacts.find((x: any) => x.id === aid)
                            return (
                              <Button key={aid} size="small" icon={<FileTextOutlined />} onClick={() => openArtifact(aid)}>
                                {a ? `${ARTIFACT_TYPE_LABEL[a.type] || a.type}：${a.title}` : aid}
                              </Button>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}
                    {typeof meta.cost === 'number' || meta.totalTokens ? (
                      <div className="wb-subtle" style={{ marginTop: 8 }}>
                        运行统计：Tokens {meta.totalTokens ?? '-'} · 成本 {typeof meta.cost === 'number' ? meta.cost.toFixed(3) : '-'} 元
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>

            <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div className="wb-subtle" style={{ marginBottom: 6 }}>
                {canRun
                  ? '继续对话：输入补充指令或问题，将基于该任务单与指令重新执行任务链路（写操作仍需审批）'
                  : '当前任务状态不支持继续执行；待审批任务请先到审批中心处理，已完成/已取消任务不可再次执行。'}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Input.TextArea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={canRun ? '例如：请重点核对轴承温度趋势，并说明是否需要立即停机' : '当前状态不可继续执行'}
                  disabled={running || !canRun}
                />
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={running}
                  disabled={!canRun || !input.trim() || running}
                  onClick={() => execute(input.trim())}
                >
                  发送并执行
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="wb-stack" style={{ gap: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>最近执行轨迹</span>
              {latestRun ? (
                <Tag color={latestRun.status === 'succeeded' ? 'green' : latestRun.status === 'awaiting_approval' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>
                  {latestRun.status}
                </Tag>
              ) : null}
            </div>
            {latestRun ? (
              <>
                <div className="wb-flex" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                  <Tag>{latestRun.modelCode}</Tag>
                  <Tag>{latestRun.provider}</Tag>
                  <Tag>{latestRun.metrics?.durationMs ?? 0} ms</Tag>
                  <Tag>步数 {latestRun.metrics?.stepCount ?? latestRun.events?.length ?? 0}</Tag>
                  <Tag>Tokens {latestRun.metrics?.totalTokens ?? '-'}</Tag>
                  <Tag>成本 {latestRun.metrics?.totalCost ?? '-'} 元</Tag>
                </div>
                <RunTimeline events={latestRun.events} />
              </>
            ) : (
              <div className="wb-muted">尚未执行。执行后将生成事件回放（可恢复、可审计）。</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>人工审批（写操作）</span>
              <SafetyOutlined style={{ color: '#f3ad48' }} />
            </div>
            {approvals.length ? (
              <div className="wb-stack">
                {approvals.map((ap: any) => (
                  <ApprovalCard key={ap.id} approval={ap} user={user} onChanged={load} />
                ))}
              </div>
            ) : (
              <div className="wb-muted">本任务无需人工审批的写操作。若任务涉及写入生产系统，将在此生成审批单（建议—仿真—审批—执行—回执）。</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>交付物（{artifacts.length}）</span>
              <span className="wb-subtle">预览 / 下载 / 签署 / 归档</span>
            </div>
            {artifacts.length ? (
              <div className="wb-stack" style={{ gap: 10 }}>
                {artifacts.map((a: any) => (
                  <div key={a.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px' }}>
                    <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{a.title}</div>
                        <div className="wb-subtle">
                          {a.code} · {ARTIFACT_TYPE_LABEL[a.type] || a.type} · v{a.version || 1}
                          {a.signedBy ? ` · ${a.signedBy} 已签署` : ''}
                        </div>
                      </div>
                      <StatusTag status={a.status} />
                    </div>
                    <div className="wb-flex" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                      <Button size="small" type="link" onClick={() => openArtifact(a.id)} style={{ paddingInline: 4 }}>
                        预览
                      </Button>
                      <Button size="small" type="link" icon={<DownloadOutlined />} onClick={() => downloadArtifact(a)} style={{ paddingInline: 4 }}>
                        下载
                      </Button>
                      {canSign(a) ? (
                        <Button size="small" type="link" onClick={() => signArtifact(a)} style={{ paddingInline: 4 }}>
                          签署
                        </Button>
                      ) : null}
                      {canArchive(a) ? (
                        <Button size="small" type="link" onClick={() => archiveArtifact(a)} style={{ paddingInline: 4 }}>
                          归档
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="wb-muted">暂无交付物；执行任务后自动生成。</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">溯源</div>
            <KeyValue label="任务ID" value={<span className="wb-mono">{task.id}</span>} />
            <KeyValue label="任务编号" value={task.code} />
            <KeyValue label="创建时间" value={formatDateTime(task.createdAt)} />
            <KeyValue label="更新时间" value={formatDateTime(task.updatedAt)} />
            <KeyValue label="审计" value="全部写操作已写入哈希链审计日志（治理与审计页可校验）" />
          </div>
        </div>
      </div>

      <Modal
        open={!!previewArtifact}
        onCancel={() => setPreviewArtifact(null)}
        width={900}
        title={previewArtifact ? `交付物预览 · ${previewArtifact.code}` : ''}
        footer={
          previewArtifact
            ? [
                <Button key="download" icon={<DownloadOutlined />} onClick={() => downloadArtifact(previewArtifact)}>
                  下载 JSON
                </Button>,
                canSign(previewArtifact) ? (
                  <Button key="sign" type="primary" onClick={() => signArtifact(previewArtifact)}>
                    签署
                  </Button>
                ) : null,
                canArchive(previewArtifact) ? (
                  <Button key="archive" onClick={() => archiveArtifact(previewArtifact)}>
                    归档
                  </Button>
                ) : null,
                <Button key="close" onClick={() => setPreviewArtifact(null)}>
                  关闭
                </Button>
              ].filter(Boolean)
            : null
        }
      >
        {previewArtifact ? <ArtifactViewer artifact={previewArtifact} /> : null}
      </Modal>
    </div>
  )
}
