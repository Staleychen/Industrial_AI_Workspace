import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Drawer, Input, Select, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ReloadOutlined, ExperimentOutlined, PlayCircleOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, LevelTag, StatusTag, fmtPct, renderValue, EmptyHint } from '../components/common'
import MarkdownView from '../components/MarkdownView'

const SCENARIO_BY_SKILL: Record<string, string> = {
  skill_equipment_diag: 'equipment',
  skill_quality_8d: 'quality',
  skill_sop: 'sop',
  skill_shift: 'shift',
  skill_safety: 'safety',
  skill_energy: 'energy',
  skill_kitting: 'kitting',
  skill_design: 'design'
}

const SKILL_TO_SCENARIO: Record<string, string> = {
  'equipment-diagnosis': 'equipment',
  'quality-8d': 'quality',
  'sop-assistant': 'sop',
  'shift-report': 'shift',
  'safety-training': 'safety',
  'energy-analysis': 'energy',
  kitting: 'kitting',
  'design-assist': 'design'
}

export default function SkillsPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useLoader('/skills')
  const [category, setCategory] = useState('')
  const [lifecycle, setLifecycle] = useState('')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [evaluating, setEvaluating] = useState(false)

  const skills: any[] = (data?.skills || []).filter(
    (s: any) => (!category || s.category === category) && (!lifecycle || s.lifecycle === lifecycle) && (!q || `${s.name} ${s.description} ${s.key}`.toLowerCase().includes(q.toLowerCase()))
  )
  const categories = [...new Set((data?.skills || []).map((s: any) => s.category))]
  const lifecycles = [...new Set((data?.skills || []).map((s: any) => s.lifecycle))]

  const openDetail = async (s: any) => {
    setDrawerOpen(true)
    try {
      const res = await api.get(`/skills/${s.id}`)
      setDetail(res)
    } catch (e: any) {
      message.error(e.message || '加载技能失败')
    }
  }

  const evaluate = async () => {
    if (!detail?.skill) return
    setEvaluating(true)
    try {
      const res = await api.post(`/skills/${detail.skill.id}/evaluate`, {})
      message.success(res.reused ? '已加载最新评测结果' : '已生成新的评测结果')
      const refreshed = await api.get(`/skills/${detail.skill.id}`)
      setDetail(refreshed)
      reload()
    } catch (e: any) {
      message.error(e.message || '评测失败')
    } finally {
      setEvaluating(false)
    }
  }

  if (loading && !data) return <Loading />

  return (
    <div className="page-wrap">
      <PageHeader
        title="技能中心"
        description="技能包是工业工作台的核心资产：不是一段提示词，而是可测试、可审计、可迁移的“数字作业包”——适用条件、输入输出契约、数据源、工具/脚本、验收规则、回滚方案、所有者与版本。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={reload}>
            刷新
          </Button>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="技能包" value={(data?.skills || []).length} suffix="个" hint="已发布 / 试运行 / 草稿" />
        <StatCard title="已发布" value={(data?.skills || []).filter((s: any) => s.lifecycle === '已发布').length} suffix="个" color="#3CAD87" />
        <StatCard title="累计运行" value={(data?.skills || []).reduce((sum: number, s: any) => sum + (s.stats?.runs || 0), 0)} suffix="次" color="#2A80E9" />
        <StatCard title="平均采纳率" value={fmtPct((data?.skills || []).reduce((sum: number, s: any, _i: number, arr: any[]) => sum + (s.stats?.acceptanceRate || 0), 0) / Math.max(1, (data?.skills || []).length), 0)} color="#7C5CFC" />
      </div>

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
        <Select style={{ width: 140 }} value={category || undefined} allowClear placeholder="全部分类" onChange={(v) => setCategory(v || '')} options={categories.map((c: any) => ({ value: c, label: c }))} />
        <Select style={{ width: 140 }} value={lifecycle || undefined} allowClear placeholder="全部生命周期" onChange={(v) => setLifecycle(v || '')} options={lifecycles.map((c: any) => ({ value: c, label: c }))} />
        <Input.Search allowClear placeholder="搜索技能名称 / 描述" style={{ width: 240 }} onSearch={(v) => setQ(v)} />
        <span className="wb-subtle">生命周期：草稿 → 测试（golden set）→ 评审（业务/数据/安全/OT）→ 发布（版本/灰度/回滚）→ 运营（使用数据/错误标签/复审）</span>
      </div>

      {skills.length ? (
        <div className="wb-grid wb-grid-2">
          {skills.map((s: any) => (
            <div key={s.id} className="wb-card wb-hover-card wb-clickable" onClick={() => openDetail(s)}>
              <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 15 }}>
                    {s.name} <span className="wb-subtle" style={{ fontWeight: 400 }}>{s.version}</span>
                  </div>
                  <div className="wb-subtle" style={{ marginTop: 2 }}>
                    {s.key} · {s.category} · Owner {s.owner}
                  </div>
                </div>
                <div className="wb-flex" style={{ flexShrink: 0 }}>
                  <LevelTag level={s.agentLevel} />
                  <StatusTag status={s.lifecycle} />
                </div>
              </div>
              <div className="wb-muted" style={{ fontSize: 13, marginTop: 8, minHeight: 38 }}>{s.description}</div>
              <div className="wb-grid wb-grid-4" style={{ gap: 8, marginTop: 8 }}>
                <div>
                  <div className="wb-subtle">运行</div>
                  <div style={{ fontWeight: 600 }}>{s.stats?.runs ?? 0}</div>
                </div>
                <div>
                  <div className="wb-subtle">采纳率</div>
                  <div style={{ fontWeight: 600 }}>{fmtPct(s.stats?.acceptanceRate, 0)}</div>
                </div>
                <div>
                  <div className="wb-subtle">单任务成本</div>
                  <div style={{ fontWeight: 600 }}>{s.stats?.costPerTask ?? '-'} 元</div>
                </div>
                <div>
                  <div className="wb-subtle">平均耗时</div>
                  <div style={{ fontWeight: 600 }}>{s.stats?.avgMinutes ?? '-'} 分钟</div>
                </div>
              </div>
              <div className="wb-flex" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                <Tag>输入 {s.inputs?.length || 0}</Tag>
                <Tag>输出 {s.outputs?.length || 0}</Tag>
                <Tag>工具 {s.tools?.length || 0}</Tag>
                <Tag>验收 {s.acceptance?.length || 0}</Tag>
                {s.evaluation ? <Tag color="green">评测 {s.evaluation.status}</Tag> : <Tag color="default">未评测</Tag>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="wb-card">
          <EmptyHint text="没有符合条件的技能包" />
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={820}
        title={detail?.skill ? `${detail.skill.name}（${detail.skill.version}）` : '技能详情'}
        extra={
          detail?.skill ? (
            <div className="wb-flex">
              <Button icon={<ExperimentOutlined />} loading={evaluating} onClick={evaluate}>
                运行评测
              </Button>
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={() => {
                  const sc = SKILL_TO_SCENARIO[detail.skill.key] || 'equipment'
                  setDrawerOpen(false)
                  navigate(sc === 'sop' || sc === 'safety' ? `/apps/${sc}` : `/tasks/new?scenario=${sc}`)
                }}
              >
                使用技能
              </Button>
            </div>
          ) : null
        }
      >
        {!detail ? (
          <Loading />
        ) : (
          <div className="wb-stack" style={{ gap: 14 }}>
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <LevelTag level={detail.skill.agentLevel} />
              <StatusTag status={detail.skill.lifecycle} />
              <Tag>{detail.skill.category}</Tag>
              <Tag>Owner: {detail.skill.owner}</Tag>
              <Tag>版本 {detail.skill.version}</Tag>
            </div>
            <div className="wb-muted">{detail.skill.description}</div>
            <div className="wb-card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>适用条件</div>
              <div className="wb-muted" style={{ fontSize: 13 }}>{detail.skill.applicable}</div>
              <div className="wb-divider" />
              <div className="wb-grid wb-grid-2">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>输入契约</div>
                  {(detail.skill.inputs || []).map((x: string, i: number) => (
                    <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                      · {x}
                    </div>
                  ))}
                  <div style={{ fontWeight: 600, fontSize: 13, margin: '8px 0 4px' }}>输出契约</div>
                  {(detail.skill.outputs || []).map((x: string, i: number) => (
                    <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                      · {x}
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>数据来源</div>
                  {(detail.skill.dataSources || []).map((x: string, i: number) => (
                    <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                      · {x}
                    </div>
                  ))}
                  <div style={{ fontWeight: 600, fontSize: 13, margin: '8px 0 4px' }}>工具 / 脚本</div>
                  <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                    {(detail.skill.tools || []).map((x: string) => (
                      <Tag key={x} style={{ marginInlineEnd: 0 }}>{x}</Tag>
                    ))}
                  </div>
                </div>
              </div>
              <div className="wb-divider" />
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>验收规则（可执行断言）</div>
              {(detail.skill.acceptance || []).map((x: string, i: number) => (
                <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
                  {i + 1}. {x}
                </div>
              ))}
              <div style={{ fontWeight: 600, fontSize: 13, margin: '8px 0 4px' }}>回滚方案</div>
              <div className="wb-muted" style={{ fontSize: 12.5 }}>{detail.skill.rollback}</div>
            </div>

            <div className="wb-card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>运行统计</div>
              <div className="wb-grid wb-grid-4" style={{ gap: 8 }}>
                {Object.entries(detail.skill.stats || {}).map(([k, v]) => (
                  <div key={k}>
                    <div className="wb-subtle">{k}</div>
                    <div style={{ fontWeight: 600 }}>{renderValue(v)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="wb-card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>评测结果</div>
              {detail.evaluations?.length ? (
                detail.evaluations.map((e: any) => (
                  <div key={e.id} style={{ marginBottom: 10 }}>
                    <div className="wb-flex-between">
                      <strong style={{ fontSize: 13 }}>{e.name}</strong>
                      <span>
                        <Tag color="blue">样本 {e.datasetSize}</Tag>
                        <StatusTag status={e.status} />
                      </span>
                    </div>
                    <div className="wb-grid wb-grid-4" style={{ gap: 8, marginTop: 6 }}>
                      {Object.entries(e.metrics || {}).map(([k, v]) => (
                        <div key={k}>
                          <div className="wb-subtle">{k}</div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{typeof v === 'number' && v <= 1 && k !== 'avgLatencyMs' && k !== 'avgCost' ? `${(v * 100).toFixed(1)}%` : String(v)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="wb-muted">暂无评测结果，可点击右上角“运行评测”。</div>
              )}
            </div>

            <div className="wb-card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>SKILL.md（技能包定义）</div>
              <MarkdownView content={detail.skill.skillMd || '暂无 SKILL.md'} />
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
