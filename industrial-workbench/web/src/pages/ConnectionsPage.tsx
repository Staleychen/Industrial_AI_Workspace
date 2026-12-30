import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Modal, Progress, Select, Table, Tabs, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ApiOutlined, ArrowRightOutlined, ReloadOutlined, SafetyOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, StatusTag, formatDateTime, timeAgo } from '../components/common'
import SystemsCluster from './SystemsCluster'
import DispatchConsole from '../components/DispatchConsole'

const ACCESS_LABEL: Record<string, { label: string; color: string }> = {
  read: { label: '只读', color: 'blue' },
  write_suggest: { label: '建议型写', color: 'gold' },
  write_controlled: { label: '受控写（需审批）', color: 'orange' }
}

export default function ConnectionsPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('connectors')
  const connectors = useLoader('/connectors')
  const models = useLoader('/models')
  const quotas = useLoader('/quotas')
  const systemsOverview = useLoader('/systems/overview')
  const systemCount = systemsOverview.data?.systems?.length || 11
  const [checking, setChecking] = useState('')
  const [checkResult, setCheckResult] = useState<any>(null)
  const [sampleConn, setSampleConn] = useState<any>(null)
  const [routeForm, setRouteForm] = useState({ scenarioKey: 'equipment', requestedCode: 'auto' })
  const [routeResult, setRouteResult] = useState<any>(null)
  const [routing, setRouting] = useState(false)

  if (connectors.loading && !connectors.data) return <Loading />

  const list: any[] = connectors.data?.connectors || []
  const categories = [...new Set(list.map((c) => c.category))]
  const modelList: any[] = models.data?.models || []
  const quotaList: any[] = quotas.data?.quotas || []

  const runHealth = async (c: any) => {
    setChecking(c.id)
    try {
      const res = await api.post(`/connectors/${c.id}/test`, {})
      setCheckResult({ connector: c, result: res })
      connectors.reload()
    } catch (e: any) {
      message.error(e.message || '健康检查失败')
    } finally {
      setChecking('')
    }
  }

  const routePreview = async () => {
    setRouting(true)
    try {
      const res = await api.post('/models/route-preview', routeForm)
      setRouteResult(res)
    } catch (e: any) {
      message.error(e.message || '路由预览失败')
    } finally {
      setRouting(false)
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="连接与模型中心"
        description="连接层解决“数据从哪里来、动作回到哪里去”，模型层解决“用什么能力理解、分析、生成与解释”。内置 11 套企业系统实例（MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS）与综合调度台：模型配置后即可跨系统取数、关联分析与受控写回。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => { connectors.reload(); models.reload(); quotas.reload(); systemsOverview.reload() }}>
            刷新
          </Button>
        }
      />

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'connectors',
            label: `连接器（${list.length}）`,
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-grid wb-grid-4">
                  <StatCard title="已接入连接器" value={list.length} suffix="个" icon={<ApiOutlined />} hint="业务系统 / 数据平台 / 现场设备" />
                  <StatCard title="正常" value={list.filter((c) => c.status === '正常').length} suffix="个" color="#3CAD87" />
                  <StatCard title="降级" value={list.filter((c) => c.status !== '正常').length} suffix="个" color="#F3AD48" hint="按降级策略运行" />
                  <StatCard title="只读 / 受控写" value={`${list.filter((c) => c.accessLevel === 'read').length} / ${list.filter((c) => c.accessLevel !== 'read').length}`} color="#7C5CFC" hint="先只读后写入；写操作审批+幂等+回执" />
                </div>

                <Alert
                  type="info"
                  showIcon
                  message={
                    <span style={{ fontSize: 12.5 }}>
                      接入层级：业务系统层（PLM/ERP/MES/QMS/EAM/WMS/LIMS）· 数据平台层（时序库/数仓）· 现场与设备层（SCADA/PLC/OPC UA/MQTT+Sparkplug B）。按 IEC 62443 区域/管道隔离；OT 区只读，禁止工作台直接写控制层。
                    </span>
                  }
                />

                {categories.map((cat) => (
                  <div key={cat}>
                    <div style={{ fontWeight: 650, fontSize: 14, margin: '4px 0 10px' }}>{cat}</div>
                    <div className="wb-grid wb-grid-2">
                      {list
                        .filter((c) => c.category === cat)
                        .map((c) => {
                          const acc = ACCESS_LABEL[c.accessLevel] || { label: c.accessLevel, color: 'default' }
                          return (
                            <div key={c.id} className="wb-card">
                              <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                                <div>
                                  <div style={{ fontWeight: 650, fontSize: 14.5 }}>{c.name}</div>
                                  <div className="wb-subtle" style={{ marginTop: 2 }}>
                                    {c.code} · {c.protocol} · Owner {c.owner}
                                  </div>
                                </div>
                                <div className="wb-flex" style={{ flexShrink: 0 }}>
                                  <Tag color={acc.color} style={{ marginInlineEnd: 0 }}>{acc.label}</Tag>
                                  <StatusTag status={c.status} />
                                </div>
                              </div>
                              <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8 }}>{c.description}</div>
                              <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                                <Tag>端点 {c.endpoint}</Tag>
                                <Tag>延迟 {c.latencyMs} ms</Tag>
                                <Tag>最近检查 {timeAgo(c.lastHealth)}</Tag>
                              </div>
                              <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                                <Button size="small" type="primary" icon={<ArrowRightOutlined />} onClick={() => navigate(`/systems/${c.id}`)}>
                                  进入系统
                                </Button>
                                <Button size="small" loading={checking === c.id} onClick={() => runHealth(c)}>
                                  健康检查
                                </Button>
                                <Button size="small" onClick={() => setSampleConn(c)}>
                                  查看数据样例 / 契约
                                </Button>
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  </div>
                ))}

                <Alert
                  type="warning"
                  showIcon
                  message={<span style={{ fontSize: 12.5 }}>写入分级：read（只读）→ write_suggest（建议型写，仅生成草案）→ write_controlled（执行型写，须人类审批 + 幂等键 + 回执，失败先核实）。任何连接器均不得写安全联锁或关键设备控制参数。</span>}
                />
              </div>
            )
          },
          {
            key: 'systems',
            label: `企业系统（${systemCount}）`,
            children: <SystemsCluster />
          },
          {
            key: 'dispatch',
            label: '综合调度',
            children: <DispatchConsole />
          },
          {
            key: 'models',
            label: `模型网关（${modelList.length}）`,
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>路由预览</span>
                    <span className="wb-subtle">按数据敏感度 / 任务类型 / 时延 / 成本选择模型；模型可替换，业务逻辑不锁死单一模型</span>
                  </div>
                  <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                    <Select
                      style={{ width: 260 }}
                      value={routeForm.scenarioKey}
                      onChange={(v) => setRouteForm((f) => ({ ...f, scenarioKey: v }))}
                      options={[
                        { value: 'equipment', label: '设备点检与检修（敏感数据）' },
                        { value: 'quality', label: '质量分析与 8D' },
                        { value: 'sop', label: '工艺 SOP 助手' },
                        { value: 'shift', label: '生产报表与班前会（高频低时延）' },
                        { value: 'safety', label: '安全培训与合规' },
                        { value: 'energy', label: '能耗优化' },
                        { value: 'kitting', label: '供应链齐套跟单' },
                        { value: 'design', label: '研发设计辅助' }
                      ]}
                    />
                    <Select
                      style={{ width: 300 }}
                      value={routeForm.requestedCode}
                      onChange={(v) => setRouteForm((f) => ({ ...f, requestedCode: v }))}
                      options={[{ value: 'auto', label: 'auto（自动路由）' }, ...modelList.map((m: any) => ({ value: m.code, label: `${m.name}（${m.dataLevel}）` }))]}
                    />
                    <Button type="primary" loading={routing} onClick={routePreview}>
                      路由预览
                    </Button>
                  </div>
                  {routeResult ? (
                    <div style={{ marginTop: 12 }}>
                      <Alert
                        type="success"
                        showIcon
                        message={
                          <span style={{ fontSize: 13 }}>
                            选中模型：<strong>{routeResult.selected?.name}</strong>（{routeResult.selected?.code}，{routeResult.selected?.provider}）— {routeResult.reason}
                          </span>
                        }
                      />
                      <Table
                        style={{ marginTop: 8 }}
                        size="small"
                        pagination={false}
                        rowKey="code"
                        dataSource={routeResult.candidates || []}
                        columns={[
                          { title: '模型', render: (_: any, m: any) => <div><strong>{m.name}</strong><div className="wb-subtle">{m.code}</div></div> },
                          { title: '数据等级', dataIndex: 'dataLevel', width: 80 },
                          { title: '时延', dataIndex: 'latencyMs', width: 80, render: (v: number) => `${v} ms` },
                          { title: '质量分', dataIndex: 'qualityScore', width: 70 },
                          { title: '输入/输出价', width: 120, render: (_: any, m: any) => `${m.inputPrice} / ${m.outputPrice}` },
                          { title: '选择', dataIndex: 'selected', width: 70, render: (v: boolean) => (v ? <Tag color="green" style={{ marginInlineEnd: 0 }}>已选中</Tag> : '-') }
                        ]}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>模型注册表（大小模型协同）</span>
                    <span className="wb-subtle">通用大模型负责理解/规划/生成；行业模型与小模型负责视觉/时序/预测；规则引擎负责约束校验</span>
                  </div>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={modelList}
                    columns={[
                      { title: '模型', render: (_: any, m: any) => <div><strong>{m.name}</strong><div className="wb-subtle">{m.code} · {m.provider}</div></div> },
                      { title: '类型', dataIndex: 'modelType', width: 92 },
                      { title: '数据等级', dataIndex: 'dataLevel', width: 78, render: (v: string) => <Tag color={v === '机密' ? 'red' : v === '敏感' ? 'orange' : 'blue'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                      { title: '时延', dataIndex: 'latencyMs', width: 76, render: (v: number) => `${v} ms` },
                      { title: '质量分', dataIndex: 'qualityScore', width: 70 },
                      {
                        title: '配额用量',
                        width: 160,
                        render: (_: any, m: any) =>
                          m.quotaTokens ? (
                            <div>
                              <Progress percent={Math.min(100, Math.round((m.usedTokens / m.quotaTokens) * 100))} size="small" showInfo={false} />
                              <span className="wb-subtle">
                                {(m.usedTokens / 1000).toFixed(0)}k / {(m.quotaTokens / 1000).toFixed(0)}k tokens
                              </span>
                            </div>
                          ) : (
                            <span className="wb-subtle">按次计费/自建</span>
                          )
                      },
                      { title: '启用', dataIndex: 'enabled', width: 60, render: (v: boolean) => (v ? <Tag color="green" style={{ marginInlineEnd: 0 }}>启用</Tag> : <Tag style={{ marginInlineEnd: 0 }}>停用</Tag>) }
                    ]}
                  />
                </div>

                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>租户 / 工厂配额（本月）</span>
                    <span className="wb-subtle">按任务 / 场景 / 客户核算成本，超限前告警与降级</span>
                  </div>
                  <div className="wb-grid wb-grid-3">
                    {quotaList.map((q: any) => (
                      <div key={q.id} className="wb-card" style={{ padding: 12 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{q.scope}</div>
                        <div className="wb-subtle" style={{ marginBottom: 6 }}>周期 {q.period}</div>
                        <div className="wb-subtle">Tokens：{q.token_used} / {q.token_limit}</div>
                        <Progress percent={Math.min(100, Math.round((q.token_used / q.token_limit) * 100))} size="small" />
                        <div className="wb-subtle">成本：{q.cost_used} / {q.cost_limit} 元</div>
                        <Progress percent={Math.min(100, Math.round((q.cost_used / q.cost_limit) * 100))} size="small" strokeColor="#3CAD87" />
                        <div className="wb-subtle">任务：{q.task_used} / {q.task_limit}</div>
                        <Progress percent={Math.min(100, Math.round((q.task_used / q.task_limit) * 100))} size="small" strokeColor="#F3AD48" />
                      </div>
                    ))}
                  </div>
                </div>

                <Alert
                  type="warning"
                  showIcon
                  icon={<SafetyOutlined />}
                  message={<span style={{ fontSize: 12.5 }}>模型策略：高敏感数据走厂内私有化或边缘模型（数据不出厂）；复杂推理与报告生成使用通用大模型；视觉/时序预测使用小模型；模型评测覆盖准确性、引用正确率、幻觉率、时延、成本、鲁棒性与安全。</span>}
                />
              </div>
            )
          }
        ]}
      />

      <Modal open={!!checkResult} onCancel={() => setCheckResult(null)} footer={null} width={640} title={checkResult ? `健康检查 · ${checkResult.connector.name}` : ''}>
        {checkResult ? (
          <>
            <Alert
              type={checkResult.result.status === '正常' ? 'success' : 'warning'}
              showIcon
              message={
                <span style={{ fontSize: 13 }}>
                  状态：{checkResult.result.status} · 延迟 {checkResult.result.latencyMs} ms · 权限 {ACCESS_LABEL[checkResult.result.accessLevel]?.label || checkResult.result.accessLevel}
                </span>
              }
            />
            <div style={{ marginTop: 10 }}>
              {checkResult.result.checks.map((c: any) => (
                <div key={c.name} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                  <Tag color={c.passed ? 'green' : 'orange'} style={{ marginInlineEnd: 0 }}>
                    {c.passed ? '通过' : '关注'}
                  </Tag>
                  <div>
                    <strong>{c.name}</strong>
                    <div className="wb-muted" style={{ fontSize: 12.5 }}>{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
            {checkResult.result.sample ? (
              <div style={{ marginTop: 10 }}>
                <div className="wb-subtle" style={{ marginBottom: 4 }}>数据样例</div>
                <pre className="wb-mono" style={{ background: '#f7f9fc', padding: 10, borderRadius: 8, overflow: 'auto', margin: 0 }}>
                  {JSON.stringify(checkResult.result.sample, null, 2)}
                </pre>
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <Modal open={!!sampleConn} onCancel={() => setSampleConn(null)} footer={null} width={680} title={sampleConn ? `数据契约与样例 · ${sampleConn.name}` : ''}>
        {sampleConn ? (
          <>
            <div className="wb-flex" style={{ marginBottom: 8 }}>
              <Tag color="blue">{sampleConn.protocol}</Tag>
              <Tag>{sampleConn.category}</Tag>
              <StatusTag status={sampleConn.status} />
            </div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Schema</div>
            <Table
              size="small"
              pagination={false}
              rowKey={(r: any) => r.table || r.node || r.topic || JSON.stringify(r)}
              dataSource={sampleConn.schema || []}
              columns={[
                { title: '对象', render: (_: any, r: any) => r.table || r.node || r.topic || '-' },
                { title: '字段 / 属性', render: (_: any, r: any) => (r.fields ? r.fields.join(', ') : r.type ? `${r.type} · ${r.access}` : '-') }
              ]}
            />
            <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 4px' }}>数据样例</div>
            <pre className="wb-mono" style={{ background: '#f7f9fc', padding: 10, borderRadius: 8, overflow: 'auto', margin: 0 }}>
              {JSON.stringify(sampleConn.samples || [], null, 2)}
            </pre>
          </>
        ) : null}
      </Modal>
    </div>
  )
}
