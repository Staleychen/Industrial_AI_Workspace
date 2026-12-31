import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Select, Table, Tabs, Tag } from 'antd'
import { message } from '../utils/feedback'
import { SearchOutlined, ReloadOutlined, FileTextOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatusTag, StatCard, formatDate, renderValue } from '../components/common'

export default function KnowledgePage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('assets')
  const know = useLoader('/knowledge')
  const semantic = useLoader('/semantic/equipment')
  const metrics = useLoader('/semantic/metrics')
  const quality = useLoader('/data-quality')

  const [typeFilter, setTypeFilter] = useState<string>('')
  const [q, setQ] = useState('')
  const [searchText, setSearchText] = useState('')
  const [hits, setHits] = useState<any[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [selectedId, setSelectedId] = useState<string>('KA-001')
  const [detail, setDetail] = useState<any>(null)

  useEffect(() => {
    if (!selectedId) return
    let cancelled = false
    api
      .get(`/knowledge/${selectedId}`)
      .then((res) => {
        if (!cancelled) setDetail(res)
      })
      .catch(() => {
        if (!cancelled) setDetail(null)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  const doSearch = async () => {
    if (!searchText.trim()) {
      message.warning('请输入检索关键词')
      return
    }
    setSearching(true)
    try {
      const res = await api.get('/knowledge/search', { q: searchText, limit: 6 })
      setHits(res.hits || [])
    } catch (e: any) {
      message.error(e.message || '检索失败')
    } finally {
      setSearching(false)
    }
  }

  if (know.loading && !know.data) return <Loading />

  const assets: any[] = (know.data?.assets || []).filter((a: any) => (!typeFilter || a.type === typeFilter) && (!q || `${a.title} ${a.summary} ${a.tags?.join(' ')}`.toLowerCase().includes(q.toLowerCase())))
  const types: any[] = know.data?.types || []
  const equipment: any[] = semantic.data?.equipment || []
  const dictionary: any[] = metrics.data?.dictionary || []
  const dq = quality.data

  return (
    <div className="page-wrap">
      <PageHeader
        title="知识与数据中心"
        description="工业知识不是把 PDF 放进文件夹，而是把“设备—工序—问题—处置—结果”结构化。五类知识资产均具备 Owner、版本、生效/失效日期、适用范围、权限与条款级引用；过期知识自动降级。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => { know.reload(); semantic.reload(); metrics.reload(); quality.reload() }}>
            刷新
          </Button>
        }
      />

      {know.error ? <ErrorBox message={know.error} onRetry={know.reload} /> : null}
      {semantic.error ? <ErrorBox message={`语义模型：${semantic.error}`} onRetry={semantic.reload} /> : null}
      {metrics.error ? <ErrorBox message={`指标口径：${metrics.error}`} onRetry={metrics.reload} /> : null}

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'assets',
            label: `知识资产（${know.data?.assets?.length || 0}）`,
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>条款级检索测试</span>
                    <span className="wb-subtle">关键词 + n-gram 打分；仅现行版本参与默认检索，过期版本自动降级</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      onPressEnter={(e) => {
                        if ((e.nativeEvent as any).isComposing || (e.nativeEvent as any).keyCode === 229) return
                        doSearch()
                      }}
                      placeholder="例如：M-101 振动 7.1 报警阈值 / 冷却速率 超窗口 / 煤气 两人同行"
                    />
                    <Button type="primary" icon={<SearchOutlined />} loading={searching} onClick={doSearch}>
                      检索
                    </Button>
                  </div>
                  {hits !== null ? (
                    <div style={{ marginTop: 12 }}>
                      {hits.length ? (
                        <Table
                          size="small"
                          pagination={false}
                          rowKey="id"
                          dataSource={hits}
                          columns={[
                            { title: '来源', width: 240, render: (_: any, h: any) => <div><strong>{h.assetTitle}</strong><div className="wb-subtle">{h.type} · {h.version} · 条款 {h.clause}</div></div> },
                            { title: '章节', dataIndex: 'section', width: 140 },
                            { title: '条款内容', dataIndex: 'content', render: (v: string) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{v}</span> },
                            { title: '相关性', dataIndex: 'score', width: 72, render: (v: number) => <Tag color="blue" style={{ marginInlineEnd: 0 }}>{v}</Tag> }
                          ]}
                        />
                      ) : (
                        <div className="wb-muted">未检索到相关条款。请更换关键词或确认该主题是否存在现行知识。</div>
                      )}
                    </div>
                  ) : null}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(320px, 1fr)', gap: 16, alignItems: 'start' }}>
                  <div className="wb-card">
                    <div className="wb-card-title">
                      <span>知识资产清单</span>
                      <div className="wb-flex">
                        <Select
                          style={{ width: 150 }}
                          value={typeFilter || undefined}
                          allowClear
                          placeholder="全部类型"
                          onChange={(v) => setTypeFilter(v || '')}
                          options={types.map((t: any) => ({ value: t.type, label: `${t.type}（${t.count}）` }))}
                        />
                        <Input.Search allowClear placeholder="搜索标题/标签" style={{ width: 170 }} onSearch={(v) => setQ(v)} />
                      </div>
                    </div>
                    <Table
                      size="small"
                      pagination={false}
                      rowKey="id"
                      dataSource={assets}
                      onRow={(r: any) => ({ onClick: () => setSelectedId(r.id), style: { cursor: 'pointer', background: r.id === selectedId ? '#f0f7ff' : undefined } })}
                      columns={[
                        { title: '标题', render: (_: any, a: any) => <div><strong style={{ fontSize: 13 }}>{a.title}</strong><div className="wb-subtle">{a.id} · {a.owner} · {a.version}</div></div> },
                        { title: '类型', dataIndex: 'type', width: 108 },
                        { title: '条款', dataIndex: 'termCount', width: 54 },
                        { title: '生效', dataIndex: 'effectiveDate', width: 92, render: (v: string) => formatDate(v) },
                        { title: '到期', dataIndex: 'expiryDate', width: 92, render: (v: string) => formatDate(v) },
                        { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => <StatusTag status={/过期/.test(v) ? '已过期（降级）' : '生效'} /> }
                      ]}
                    />
                  </div>

                  <div className="wb-card" style={{ position: 'sticky', top: 76 }}>
                    {detail ? (
                      <>
                        <div className="wb-card-title" style={{ alignItems: 'flex-start' }}>
                          <span>
                            <FileTextOutlined style={{ color: '#2A80E9', marginRight: 6 }} />
                            {detail.asset.title}
                          </span>
                          <StatusTag status={detail.asset.degraded ? '已过期（降级）' : '生效'} />
                        </div>
                        {detail.asset.degraded ? (
                          <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={<span style={{ fontSize: 12.5 }}>该知识已过期并自动降级：不参与默认检索，仅在历史追溯时可见。</span>} />
                        ) : null}
                        <div className="wb-muted" style={{ fontSize: 13, marginBottom: 8 }}>{detail.asset.summary}</div>
                        <div style={{ fontSize: 12.5 }}>
                          <div className="wb-flex" style={{ flexWrap: 'wrap', marginBottom: 6 }}>
                            <Tag>{detail.asset.type}</Tag>
                            <Tag>版本 {detail.asset.version}</Tag>
                            <Tag>Owner {detail.asset.owner}</Tag>
                            <Tag>权限 {detail.asset.permission}</Tag>
                          </div>
                          <div className="wb-subtle" style={{ marginBottom: 6 }}>
                            生效 {formatDate(detail.asset.effectiveDate)} ~ 失效 {formatDate(detail.asset.expiryDate)} · 适用范围：{(detail.asset.scope || []).join('、')}
                          </div>
                        </div>
                        <div className="wb-divider" />
                        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>条款（{detail.terms.length}）</div>
                        {detail.terms.map((t: any) => (
                          <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: '#fbfcfe' }}>
                            <div className="wb-flex-between">
                              <strong style={{ fontSize: 12.5 }}>条款 {t.clause} · {t.section}</strong>
                            </div>
                            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>{t.content}</div>
                            <div className="wb-subtle" style={{ marginTop: 4 }}>关键词：{(t.keywords || []).join(' / ')}</div>
                          </div>
                        ))}
                      </>
                    ) : (
                      <div className="wb-muted">选择左侧知识资产查看条款</div>
                    )}
                  </div>
                </div>
              </div>
            )
          },
          {
            key: 'semantic',
            label: '语义模型与指标字典',
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>设备对象模型（设备 / 测点 / 位号）</span>
                    <span className="wb-subtle">ISA-95 边界：企业—制造运营—控制；OPC UA / Sparkplug B 接入</span>
                  </div>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={equipment}
                    expandable={{
                      expandedRowRender: (e: any) => (
                        <Table
                          size="small"
                          pagination={false}
                          rowKey="id"
                          dataSource={e.sensors || []}
                          columns={[
                            { title: '位号', dataIndex: 'tag' },
                            { title: '测点', dataIndex: 'name' },
                            { title: '最新值', render: (_: any, s: any) => `${s.latest} ${s.unit}` },
                            { title: '预警 / 报警上限', render: (_: any, s: any) => `${s.warnHigh ?? '-'} / ${s.alarmHigh ?? '-'}` },
                            { title: '状态', dataIndex: 'status', render: (v: string) => <StatusTag status={v === 'alarm' ? '报警' : v === 'warning' ? '预警' : '正常'} color={v === 'alarm' ? 'red' : v === 'warning' ? 'orange' : 'green'} /> }
                          ]}
                        />
                      )
                    }}
                    columns={[
                      { title: '编码', dataIndex: 'code', width: 80 },
                      { title: '设备名称', dataIndex: 'name', width: 150 },
                      { title: '类型', dataIndex: 'type', width: 90 },
                      { title: '产线', dataIndex: 'line', width: 90 },
                      { title: '关键度', dataIndex: 'criticality', width: 60 },
                      { title: '测点', render: (_: any, e: any) => `${(e.sensors || []).length} 个` },
                      { title: '健康度', dataIndex: 'health', width: 70, render: (v: string) => <Tag color={v === '正常' ? 'green' : v === '预警' ? 'orange' : 'red'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                      { title: '标签', render: (_: any, e: any) => (e.tags || []).map((t: string) => <Tag key={t}>{t}</Tag>) }
                    ]}
                  />
                </div>

                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>指标字典（ISO 22400 / 企业口径）</span>
                    <span className="wb-subtle">统一收益度量语言：OEE / FPY / 不良率 / MTBF / 单任务成本</span>
                  </div>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="key"
                    dataSource={dictionary}
                    columns={[
                      { title: '指标', render: (_: any, d: any) => <div><strong>{d.name}</strong><div className="wb-subtle">{d.key}</div></div> },
                      { title: '公式 / 口径', dataIndex: 'formula' },
                      { title: '单位', dataIndex: 'unit', width: 60 },
                      { title: '来源', dataIndex: 'source', width: 130 },
                      { title: '目标', dataIndex: 'target', width: 100 },
                      { title: 'Owner', dataIndex: 'owner', width: 100 }
                    ]}
                  />
                </div>

                <div className="wb-card">
                  <div className="wb-card-title">指标口径知识条款（KA-009）</div>
                  <div className="wb-grid wb-grid-3" style={{ gap: 10 }}>
                    {(metrics.data?.terms || []).map((t: any) => (
                      <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', background: '#fbfcfe' }}>
                        <strong style={{ fontSize: 13 }}>{t.clause} · {t.section}</strong>
                        <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>{t.content}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          },
          {
            key: 'quality',
            label: '数据质量',
            children: quality.error || (!dq && !quality.loading) ? (
              <ErrorBox message={quality.error || '数据质量加载失败'} onRetry={quality.reload} />
            ) : dq ? (
              <div className="wb-stack" style={{ gap: 16 }}>
                {(() => {
                  const platformNames = ['连接器可用率', '审计链完整性']
                  const knowledgeChecks = (dq.checks || []).filter((c: any) => !platformNames.includes(c.name))
                  const passedCount = knowledgeChecks.filter((c: any) => c.status === 'pass').length
                  return (
                    <>
                <div className="wb-grid wb-grid-4">
                  <StatCard title="数据质量评分" value={dq.score} suffix="分" color={dq.score >= 90 ? '#3CAD87' : '#F3AD48'} hint="全平台综合评分（含知识/语义/连接器/审计）" />
                  <StatCard title="知识资产" value={dq.summary.knowledgeAssets} suffix="份" hint={`过期降级 ${dq.summary.degradedKnowledge} 份`} />
                  <StatCard title="设备 / 测点" value={`${dq.summary.equipment} / ${dq.summary.sensors}`} hint="语义模型覆盖" />
                  <StatCard title="知识维度检查" value={`${passedCount} / ${knowledgeChecks.length}`} suffix="通过" color="#2A80E9" hint="知识/语义/编码/量纲（连接器与审计归口其他模块）" />
                </div>
                <Alert
                  type="info"
                  showIcon
                  message={
                    <span style={{ fontSize: 12.5 }}>
                      平台级健康检查（连接器可用率、审计链完整性）已归口：连接器健康请在「连接与模型」查看，审计链完整性请到「治理与审计」校验，避免多处重复展示。
                      <Button type="link" size="small" style={{ paddingInline: 6 }} onClick={() => navigate('/connections')}>前往连接与模型</Button>
                      <Button type="link" size="small" style={{ paddingInline: 6 }} onClick={() => navigate('/governance')}>前往治理与审计</Button>
                    </span>
                  }
                />
                <div className="wb-card">
                  <div className="wb-card-title">知识与语义质量检查项</div>
                  {knowledgeChecks.map((c: any) => (
                    <div key={c.name} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: '1px dashed var(--border)', alignItems: 'flex-start' }}>
                      <Tag color={c.status === 'pass' ? 'green' : c.status === 'warn' ? 'orange' : 'red'} style={{ marginInlineEnd: 0, minWidth: 48, textAlign: 'center' }}>
                        {c.status === 'pass' ? '通过' : c.status === 'warn' ? '关注' : '失败'}
                      </Tag>
                      <div>
                        <strong style={{ fontSize: 13 }}>{c.name}</strong>
                        <div className="wb-muted" style={{ fontSize: 12.5 }}>{c.detail}</div>
                      </div>
                      <div style={{ marginLeft: 'auto' }} className="wb-subtle">
                        覆盖率 {Math.round((c.rate || 0) * 100)}%
                      </div>
                    </div>
                  ))}
                </div>
                    </>
                  )
                })()}
                <div className="wb-card">
                  <div className="wb-card-title">过期降级知识</div>
                  {dq.degradedAssets?.length ? (
                    dq.degradedAssets.map((a: any) => (
                      <div key={a.id} style={{ fontSize: 13, padding: '4px 0' }}>
                        <Tag color="default" style={{ marginInlineEnd: 6 }}>降级</Tag>
                        {a.title}（{a.version}，失效日期 {a.expiryDate}）— {a.status}
                      </div>
                    ))
                  ) : (
                    <div className="wb-muted">无过期降级知识</div>
                  )}
                </div>
              </div>
            ) : (
              <Loading />
            )
          }
        ]}
      />
    </div>
  )
}
