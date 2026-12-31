import React, { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Drawer, Input, Select, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ReloadOutlined, ExperimentOutlined, PlayCircleOutlined, RobotOutlined, UploadOutlined, DownloadOutlined, CloudUploadOutlined, CloudDownloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, LevelTag, StatusTag, fmtPct, renderValue, EmptyHint } from '../components/common'
import MarkdownView from '../components/MarkdownView'
import SkillCreateDrawer from '../components/SkillCreateDrawer'
import SkillImportModal from '../components/SkillImportModal'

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

const CATEGORY_TO_SCENARIO: Record<string, string> = { 设备: 'equipment', 质量: 'quality', 工艺: 'sop', 生产: 'shift', 安全: 'safety', 能耗: 'energy', 供应链: 'kitting', 研发: 'design' }
const SHELF_COLOR: Record<string, string> = { 已上架: 'green', 未上架: 'orange', 已下架: 'default' }
const SOURCE_COLOR: Record<string, string> = { 内置: 'default', 对话创建: 'purple', 导入: 'cyan' }

export default function SkillsPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useLoader('/skills')
  const [category, setCategory] = useState('')
  const [lifecycle, setLifecycle] = useState('')
  const [shelf, setShelf] = useState('')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [evaluating, setEvaluating] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [actioning, setActioning] = useState('')
  const detailTokenRef = useRef(0)
  const detailIdRef = useRef('')

  const allSkills: any[] = data?.skills || []
  const skills: any[] = allSkills.filter(
    (s: any) =>
      (!category || s.category === category) &&
      (!lifecycle || s.lifecycle === lifecycle) &&
      (!shelf || s.status === shelf) &&
      (!q || `${s.name} ${s.description} ${s.key} ${(s.tags || []).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  )
  const categories = [...new Set(allSkills.map((s: any) => s.category))]
  const lifecycles = [...new Set(allSkills.map((s: any) => s.lifecycle))]
  const shelfCounts = {
    已上架: allSkills.filter((s: any) => s.status === '已上架').length,
    未上架: allSkills.filter((s: any) => s.status === '未上架').length,
    已下架: allSkills.filter((s: any) => s.status === '已下架').length
  }

  const openDetail = async (s: any) => {
    const token = ++detailTokenRef.current
    detailIdRef.current = s.id
    setDetail(null)
    setDrawerOpen(true)
    try {
      const res = await api.get(`/skills/${s.id}`)
      if (token !== detailTokenRef.current) return
      setDetail(res)
    } catch (e: any) {
      if (token !== detailTokenRef.current) return
      setDetail(null)
      message.error(e.message || '加载技能失败')
    }
  }

  const refreshDetail = async (id: string) => {
    const token = ++detailTokenRef.current
    try {
      const res = await api.get(`/skills/${id}`)
      if (token !== detailTokenRef.current || detailIdRef.current !== id) return
      setDetail(res)
    } catch {
      // ignore
    }
  }

  const evaluate = async () => {
    if (!detail?.skill || evaluating) return
    const skillId = detail.skill.id
    setEvaluating(true)
    try {
      const res = await api.post(`/skills/${skillId}/evaluate`, {})
      message.success(res.reused ? '已加载最新评测结果' : '已生成新的评测结果')
      await refreshDetail(skillId)
      reload()
    } catch (e: any) {
      message.error(e.message || '评测失败')
    } finally {
      setEvaluating(false)
    }
  }

  const setShelfStatus = async (skill: any, publish: boolean) => {
    if (!skill?.id) return
    setActioning(skill.id)
    try {
      const res = await api.post(`/skills/${skill.id}/${publish ? 'publish' : 'unpublish'}`, {})
      message.success(publish ? `技能「${skill.name}」已上架` : `技能「${skill.name}」已下架`)
      reload()
      if (drawerOpen && detail?.skill?.id === skill.id) await refreshDetail(skill.id)
      return res.skill
    } catch (e: any) {
      message.error(e?.message || '操作失败')
    } finally {
      setActioning('')
    }
  }

  const downloadSkillMd = (skill: any) => {
    const content = skill?.skillMd || `# ${skill?.name || 'SKILL'}\n\n${skill?.description || ''}\n`
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${skill?.key || skill?.id || 'SKILL'}.SKILL.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (loading && !data) return <Loading />

  return (
    <div className="page-wrap">
      <PageHeader
        title="技能中心"
        description="技能包是工业工作台的核心资产：不是一段提示词，而是可测试、可审计、可迁移的“数字作业包”——适用条件、输入输出契约、数据源、工具/脚本、验收规则、回滚方案、所有者与版本。支持对话创建、导入 SKILL.md、上架/下架到技能中心（参考晓伴技能包创建、导入与上架流程）。"
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
              导入 Skill
            </Button>
            <Button type="primary" icon={<RobotOutlined />} onClick={() => setCreateOpen(true)}>
              对话创建技能
            </Button>
            <Button icon={<ReloadOutlined />} onClick={reload}>
              刷新
            </Button>
          </div>
        }
      />

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="技能包" value={allSkills.length} suffix="个" hint={`内置 / 对话创建 / 导入；未上架 ${shelfCounts.未上架} · 已下架 ${shelfCounts.已下架}`} />
        <StatCard title="已上架" value={shelfCounts.已上架} suffix="个" color="#3CAD87" hint="上架后在技能中心与智能体创建中可用" />
        <StatCard title="累计运行" value={allSkills.reduce((sum: number, s: any) => sum + (s.stats?.runs || 0), 0)} suffix="次" color="#2A80E9" />
        <StatCard title="平均采纳率" value={fmtPct(allSkills.reduce((sum: number, s: any) => sum + (s.stats?.acceptanceRate || 0), 0) / Math.max(1, allSkills.length), 0)} color="#7C5CFC" />
      </div>

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
        <Select style={{ width: 140 }} value={category || undefined} allowClear placeholder="全部分类" onChange={(v) => setCategory(v || '')} options={categories.map((c: any) => ({ value: c, label: c }))} />
        <Select style={{ width: 150 }} value={lifecycle || undefined} allowClear placeholder="全部生命周期" onChange={(v) => setLifecycle(v || '')} options={lifecycles.map((c: any) => ({ value: c, label: c }))} />
        <Select
          style={{ width: 140 }}
          value={shelf || undefined}
          allowClear
          placeholder="全部上架状态"
          onChange={(v) => setShelf(v || '')}
          options={[
            { value: '已上架', label: `已上架（${shelfCounts.已上架}）` },
            { value: '未上架', label: `未上架（${shelfCounts.未上架}）` },
            { value: '已下架', label: `已下架（${shelfCounts.已下架}）` }
          ]}
        />
        <Input.Search allowClear placeholder="搜索技能名称 / 描述" style={{ width: 220 }} onSearch={(v) => setQ(v)} />
        <span className="wb-subtle">生命周期：草稿 → 测试（golden set）→ 评审（业务/数据/安全/OT）→ 发布（版本/灰度/回滚）→ 运营；上架状态：未上架 → 已上架 / 已下架</span>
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
                    {s.key} · {s.category} · Owner {s.owner} · 来源 {s.source || '内置'}
                  </div>
                </div>
                <div className="wb-flex" style={{ flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <LevelTag level={s.agentLevel} />
                  <Tag color={SHELF_COLOR[s.status] || 'default'} style={{ marginInlineEnd: 0 }}>{s.status || '未上架'}</Tag>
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
                <Tag color={SOURCE_COLOR[s.source] || 'default'}>来源：{s.source || '内置'}</Tag>
                {s.evaluation ? <Tag color={s.evaluation.status === '通过' ? 'green' : s.evaluation.status === '未通过' ? 'red' : 'orange'}>评测 {s.evaluation.status}</Tag> : <Tag color="default">未评测</Tag>}
              </div>
              <div className="wb-flex-between" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
                <span className="wb-subtle">
                  {s.status === '已上架' ? '已上架：可在智能体创建时关联，或点击卡片查看 SKILL.md' : '未上架：点击「上架」后进入已上架技能清单'}
                </span>
                <div className="wb-flex">
                  {s.status === '已上架' ? (
                    <Button size="small" loading={actioning === s.id} icon={<CloudDownloadOutlined />} onClick={(e) => { e.stopPropagation(); setShelfStatus(s, false) }}>
                      下架
                    </Button>
                  ) : (
                    <Button size="small" type="primary" loading={actioning === s.id} icon={<CloudUploadOutlined />} onClick={(e) => { e.stopPropagation(); setShelfStatus(s, true) }}>
                      上架
                    </Button>
                  )}
                </div>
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
            <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
              <Button icon={<DownloadOutlined />} onClick={() => downloadSkillMd(detail.skill)}>导出 SKILL.md</Button>
              {detail.skill.status === '已上架' ? (
                <Button icon={<CloudDownloadOutlined />} loading={actioning === detail.skill.id} onClick={() => setShelfStatus(detail.skill, false)}>下架</Button>
              ) : (
                <Button type="primary" icon={<CloudUploadOutlined />} loading={actioning === detail.skill.id} onClick={() => setShelfStatus(detail.skill, true)}>上架</Button>
              )}
              <Button icon={<ExperimentOutlined />} loading={evaluating} onClick={evaluate}>运行评测</Button>
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={() => {
                  const sc = SKILL_TO_SCENARIO[detail.skill.key] || CATEGORY_TO_SCENARIO[detail.skill.category] || 'equipment'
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
              <Tag color={SHELF_COLOR[detail.skill.status] || 'default'} style={{ marginInlineEnd: 0 }}>{detail.skill.status || '未上架'}</Tag>
              <Tag color={SOURCE_COLOR[detail.skill.source] || 'default'}>来源：{detail.skill.source || '内置'}</Tag>
              <Tag>{detail.skill.category}</Tag>
              <Tag>Owner: {detail.skill.owner}</Tag>
              <Tag>版本 {detail.skill.version}</Tag>
              {detail.skill.publishedAt ? <Tag>上架时间 {String(detail.skill.publishedAt).slice(0, 10)}</Tag> : null}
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

      <SkillCreateDrawer open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => reload()} />
      <SkillImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={() => reload()} />
    </div>
  )
}
