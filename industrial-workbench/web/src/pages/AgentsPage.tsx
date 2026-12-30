import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Collapse, Input, Tag, Alert } from 'antd'
import { message } from '../utils/feedback'
import { MessageOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, LevelTag, StatusTag, fmtPct } from '../components/common'
import AgentCreateDrawer from '../components/AgentCreateDrawer'

const LEVEL_DESC: Record<string, string> = {
  L1: 'L1 辅助：检索、解释、生成草稿、提供建议；不改变业务系统状态。用户阅读与复制，默认可用。',
  L2: 'L2 分析：调用工具完成统计/诊断/对比，给出结论与证据；生成可执行草案。用户确认后采纳；写操作必须进入审批。',
  L3: 'L3 闭环：在限定边界内执行多步任务，调用受控写接口，读取回执并处理异常。人工授权 + 权限边界 + 互锁/校验 + 可回滚；高风险任务禁止。'
}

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

function statusColor(status: string): string {
  if (status === '已上线' || status === '已注册') return 'green'
  if (status === '灰度中') return 'orange'
  if (status === '已下线') return 'default'
  if (status === '草稿') return 'blue'
  return 'blue'
}

export default function AgentsPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useLoader('/agents')
  const [level, setLevel] = useState('')
  const [q, setQ] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [actioning, setActioning] = useState('')

  if (loading && !data) return <Loading />
  const allAgents: any[] = data?.agents || []
  const agents: any[] = allAgents.filter((a: any) => (!level || a.level === level) && (!q || `${a.name} ${a.code} ${a.description} ${a.tagline || ''}`.toLowerCase().includes(q.toLowerCase())))
  const onlineCount = allAgents.filter((a: any) => !['已下线', '草稿'].includes(a.status)).length
  const customCount = allAgents.filter((a: any) => a.source && a.source !== '内置').length

  const toggleStatus = async (agent: any, status: string) => {
    setActioning(agent.id)
    try {
      await api.patch(`/agents/${agent.id}`, { status })
      message.success(status === '已下线' ? `智能体「${agent.name}」已下线` : `智能体「${agent.name}」已上线`)
      reload()
    } catch (e: any) {
      message.error(e?.message || '操作失败')
    } finally {
      setActioning('')
    }
  }

  const goUse = (agent: any) => {
    navigate(`/chat?agent=${encodeURIComponent(agent.id)}`)
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="智能体中心"
        description="智能体编排坚持“模型规划、程序执行、规则校验、人做决定”。已上线智能体可直接点击「去使用」进入专属对话框；也可通过对话方式创建自定义专家（类似 WorkBuddy 专家）：描述角色、擅长的领域、语气与关联技能，DeepSeek 生成配置并实时可编辑。"
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              创建智能体
            </Button>
            <Button icon={<ReloadOutlined />} onClick={reload}>
              刷新
            </Button>
          </div>
        }
      />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="已注册智能体" value={allAgents.length} suffix="个" hint={`其中已上线可用 ${onlineCount} 个 · 自定义 ${customCount} 个`} />
        <StatCard title="L1 辅助" value={allAgents.filter((a: any) => a.level === 'L1').length} suffix="个" color="#2A80E9" />
        <StatCard title="L2 分析" value={allAgents.filter((a: any) => a.level === 'L2').length} suffix="个" color="#7C5CFC" />
        <StatCard title="L3 闭环（受控）" value={allAgents.filter((a: any) => a.level === 'L3').length} suffix="个" color="#E45757" hint="仅限低风险系统，写操作须审批" />
      </div>

      <Alert
        style={{ marginBottom: 16 }}
        type="warning"
        showIcon
        message={<span style={{ fontSize: 13 }}>三条红线：不让模型直接控制安全联锁、关键设备或危险工艺参数；不在没有审批与回执的情况下向生产系统写入；不用未经授权的数据训练或微调模型。</span>}
      />

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
        <div className="wb-flex">
          {['', 'L1', 'L2', 'L3'].map((l) => (
            <Button key={l} size="small" type={level === l ? 'primary' : 'default'} onClick={() => setLevel(l)}>
              {l || '全部'}
            </Button>
          ))}
        </div>
        <Input.Search allowClear placeholder="搜索智能体名称 / 描述" style={{ width: 240 }} onSearch={(v) => setQ(v)} />
        <span className="wb-subtle">{LEVEL_DESC[level] || '点击等级筛选查看该等级的授权方式与典型场景；已上线智能体点击「去使用」进入对话'}</span>
      </div>

      <div className="wb-grid wb-grid-2">
        {agents.map((a: any) => {
          const usable = !['已下线', '草稿'].includes(a.status)
          const isCustom = a.source && a.source !== '内置'
          return (
            <div key={a.id} className="wb-card agent-card">
              <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                <div className="wb-flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                  <div className="agent-avatar" style={{ background: a.avatarColor || '#2A80E9' }}>{String(a.name || 'AI').slice(0, 1)}</div>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: 15 }}>{a.name}</div>
                    <div className="wb-subtle" style={{ marginTop: 2 }}>
                      {a.code} · {a.tagline || SCENARIO_LABEL[a.scenarioKey] || a.description?.slice(0, 24)}
                    </div>
                    <div className="wb-subtle" style={{ marginTop: 2 }}>
                      场景 {a.scenarioKey ? (SCENARIO_LABEL[a.scenarioKey] || a.scenarioKey) : '通用'} · 模型 {a.modelCode || 'auto'}
                      {isCustom ? ` · 创建者 ${a.creatorName || '我'}（${a.source || '对话创建'}）` : ' · 内置专家'}
                    </div>
                  </div>
                </div>
                <div className="wb-flex" style={{ flexShrink: 0 }}>
                  <LevelTag level={a.level} />
                  <Tag color={statusColor(a.status)} style={{ marginInlineEnd: 0 }}>{a.status}</Tag>
                </div>
              </div>
              <div className="wb-muted" style={{ fontSize: 13, marginTop: 8 }}>{a.description}</div>
              <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                <span className="wb-subtle">技能：</span>
                {(a.skillNames || []).length ? (
                  (a.skillNames || []).map((sn: string) => (
                    <Tag key={sn} color="blue" style={{ marginInlineEnd: 0 }}>{sn}</Tag>
                  ))
                ) : (
                  <span className="wb-subtle">未关联技能包（可使用通用系统工具与知识库）</span>
                )}
              </div>
              <div className="wb-grid wb-grid-4" style={{ gap: 8, marginTop: 10 }}>
                {Object.entries(a.metrics || {}).map(([k, v]) => (
                  <div key={k}>
                    <div className="wb-subtle">{k}</div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{typeof v === 'number' && v <= 1 && /rate|accuracy|precision/i.test(k) ? fmtPct(v, 0) : String(v)}</div>
                  </div>
                ))}
              </div>
              <Collapse
                ghost
                size="small"
                style={{ marginTop: 6 }}
                items={[
                  {
                    key: 'wf',
                    label: <span className="wb-subtle">编排流程（{a.workflow?.length || 0} 步）</span>,
                    children: (
                      <ol style={{ margin: 0, paddingLeft: 18 }}>
                        {(a.workflow || []).map((w: string, i: number) => (
                          <li key={i} style={{ fontSize: 12.5, color: 'var(--color-text-2)', padding: '1px 0' }}>
                            {w}
                          </li>
                        ))}
                      </ol>
                    )
                  }
                ]}
              />
              <div className="wb-flex-between" style={{ marginTop: 8, paddingTop: 10, borderTop: '1px dashed var(--border)' }}>
                <span className="wb-subtle">
                  {usable ? '可用于对话：读取企业系统 / 知识库并回答' : a.status === '草稿' ? '草稿：上线后可用' : '已下线：重新上线后可用'}
                </span>
                <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                  {isCustom && usable ? (
                    <Button size="small" loading={actioning === a.id} onClick={() => toggleStatus(a, '已下线')}>下线</Button>
                  ) : null}
                  {!usable ? (
                    <Button size="small" loading={actioning === a.id} onClick={() => toggleStatus(a, '已上线')}>上线</Button>
                  ) : null}
                  {usable ? (
                    <Button type="primary" size="small" icon={<MessageOutlined />} onClick={() => goUse(a)}>
                      去使用
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <AgentCreateDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => reload()}
      />
    </div>
  )
}
