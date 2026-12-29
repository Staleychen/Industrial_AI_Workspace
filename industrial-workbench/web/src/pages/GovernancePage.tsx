import React, { useState } from 'react'
import { Alert, Button, Input, Modal, Progress, Select, Table, Tabs, Tag } from 'antd'
import { message } from '../utils/feedback'
import { CheckCircleFilled, CloseCircleFilled, ReloadOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { useAppSelector } from '../store'
import { PageHeader, Loading, ErrorBox, StatCard, formatDateTime, renderValue } from '../components/common'

const ACTION_OPTIONS = [
  { value: '', label: '全部动作' },
  { value: 'task', label: '任务相关' },
  { value: 'approval', label: '审批相关' },
  { value: 'artifact', label: '交付物相关' },
  { value: 'connector', label: '连接器' },
  { value: 'settings', label: '配置变更' },
  { value: 'gate', label: '阶段门' }
]

const DATA_LEVELS = [
  { level: '公开', color: 'blue', desc: '脱敏后可用于云端通用大模型与对外报告', examples: '通用行业知识、脱敏后的指标趋势' },
  { level: '内部', color: 'green', desc: '仅限企业内部模型与员工访问；云端调用前需脱敏', examples: 'SOP、设备手册、班前会摘要、能耗数据' },
  { level: '敏感', color: 'orange', desc: '必须走厂内私有模型或边缘模型，禁止出企业边界', examples: '设备实时时序、质量批次参数、工艺配方' },
  { level: '机密', color: 'red', desc: '仅限边缘/离线模型处理，最小权限 + 双人复核', examples: '核心工艺机理参数、安全联锁配置' }
]

export default function GovernancePage() {
  const user = useAppSelector((s) => s.session.user)
  const [tab, setTab] = useState('audit')
  const [action, setAction] = useState('')
  const [q, setQ] = useState('')
  const audit = useLoader('/audit', { limit: 300, action: action || undefined, q: q || undefined })
  const perms = useLoader('/permissions')
  const quotas = useLoader('/quotas')
  const models = useLoader('/models')
  const [detail, setDetail] = useState<any>(null)
  const [verifyResult, setVerifyResult] = useState<any>(null)

  const verify = async () => {
    try {
      const res = await api.get('/audit/verify')
      setVerifyResult(res)
      message.success(res.valid ? '审计链校验通过' : `审计链在序号 ${res.brokenAt} 处断裂`)
      audit.reload()
    } catch (e: any) {
      message.error(e.message || '校验失败')
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="治理与审计"
        description="治理内建：RBAC/权限矩阵、数据分类分级、全链路不可篡改审计链、配额与成本归集。权限最小化、职责分离；所有输入、工具调用、数据版本、审批人、执行结果可追溯。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => { audit.reload(); perms.reload(); quotas.reload(); models.reload() }}>
            刷新
          </Button>
        }
      />

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'audit',
            label: '审计日志',
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-card">
                  <div className="wb-flex-between" style={{ flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 650, fontSize: 14 }}>哈希链审计（不可篡改）</div>
                      <div className="wb-subtle">每条日志 hash = sha256(prev_hash | 关键字段)；任何篡改都会导致链校验失败</div>
                    </div>
                    <div className="wb-flex">
                      <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={verify}>
                        校验审计链
                      </Button>
                      {(verifyResult || audit.data?.chain) ? (
                        <Tag color={(verifyResult || audit.data?.chain)?.valid ? 'green' : 'red'} style={{ marginInlineEnd: 0 }}>
                          {(() => {
                            const c = verifyResult || audit.data?.chain
                            return c.valid ? `链有效 · 共 ${c.total} 条` : `链断裂于 #${c.brokenAt}`
                          })()}
                        </Tag>
                      ) : null}
                    </div>
                  </div>
                  <div className="wb-subtle" style={{ marginTop: 6, wordBreak: 'break-all' }}>
                    链头哈希：{(verifyResult || audit.data?.chain)?.latestHash || '-'}
                  </div>
                </div>

                <div className="wb-card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
                  <Select style={{ width: 160 }} value={action} onChange={setAction} options={ACTION_OPTIONS} />
                  <Input.Search allowClear placeholder="搜索操作人 / 目标 / 详情" style={{ width: 280 }} onSearch={(v) => setQ(v)} />
                  <span className="wb-subtle">显示最近 {audit.data?.logs?.length || 0} 条</span>
                </div>

                {audit.loading && !audit.data ? (
                  <Loading />
                ) : audit.error ? (
                  <ErrorBox message={audit.error} onRetry={audit.reload} />
                ) : (
                  <div className="wb-card">
                    <Table
                      size="small"
                      rowKey="seq"
                      dataSource={audit.data?.logs || []}
                      pagination={{ pageSize: 15, showSizeChanger: false }}
                      onRow={(r: any) => ({ onClick: () => setDetail(r), style: { cursor: 'pointer' } })}
                      columns={[
                        { title: '#', dataIndex: 'seq', width: 50 },
                        { title: '时间', dataIndex: 'ts', width: 132, render: (v: string) => formatDateTime(v) },
                        { title: '操作人', width: 120, render: (_: any, r: any) => <span>{r.actorName}<div className="wb-subtle">{r.role}</div></span> },
                        { title: '动作', dataIndex: 'action', width: 180, render: (v: string) => <Tag color="blue" style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                        { title: '目标', width: 150, render: (_: any, r: any) => `${r.targetType}:${r.targetId}` },
                        { title: '详情摘要', render: (_: any, r: any) => <span className="wb-muted" style={{ fontSize: 12 }}>{JSON.stringify(r.detail).slice(0, 90)}</span> },
                        { title: '哈希', dataIndex: 'hash', width: 90, render: (v: string) => <span className="wb-mono">{String(v).slice(0, 10)}…</span> }
                      ]}
                    />
                  </div>
                )}
              </div>
            )
          },
          {
            key: 'perm',
            label: '权限矩阵',
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <Alert
                  type="info"
                  showIcon
                  message={<span style={{ fontSize: 12.5 }}>RBAC + ABAC：按工厂、车间、角色、数据域、工具与动作级别授权；最小权限、职责分离、临时授权可回收。高风险写操作需人工审批；平台不提供任何直接写安全联锁的权限。</span>}
                />
                <div className="wb-card">
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={perms.data?.permissions || []}
                    columns={[
                      { title: '角色', dataIndex: 'role', width: 100, render: (v: string) => <Tag color="blue" style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                      { title: '模块 / 对象', dataIndex: 'module', width: 180 },
                      { title: '允许动作', dataIndex: 'actions', render: (v: string[]) => (v?.length ? v.map((a) => <Tag key={a} color="green" style={{ marginInlineEnd: 0 }}>{a}</Tag>) : <Tag color="red" style={{ marginInlineEnd: 0 }}>无（红线）</Tag>) },
                      { title: '作用域', dataIndex: 'scope', width: 90 },
                      { title: '约束说明', dataIndex: 'note' }
                    ]}
                  />
                </div>
                <div className="wb-card">
                  <div className="wb-card-title">动作分级与审批角色</div>
                  <div className="wb-grid wb-grid-3">
                    {[
                      { level: 'L1 辅助', desc: '检索、解释、生成草稿、提供建议；不改变业务系统状态', approval: '无需审批（阅读/复制）' },
                      { level: 'L2 分析', desc: '调用工具完成统计/诊断/对比，给出结论与证据；生成可执行草案', approval: '用户确认后采纳；写操作进入审批' },
                      { level: 'L3 闭环', desc: '限定边界内多步任务，调用受控写接口，读取回执并处理异常', approval: '人工授权 + 权限边界 + 幂等/校验 + 可回滚；高风险禁止' }
                    ].map((x) => (
                      <div key={x.level} className="wb-card" style={{ padding: 12, background: '#fbfcfe' }}>
                        <strong>{x.level}</strong>
                        <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>{x.desc}</div>
                        <div className="wb-subtle" style={{ marginTop: 4 }}>审批：{x.approval}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          },
          {
            key: 'quota',
            label: '配额与成本',
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-grid wb-grid-3">
                  {(quotas.data?.quotas || []).map((q: any) => (
                    <div key={q.id} className="wb-card">
                      <div style={{ fontWeight: 600 }}>{q.scope}</div>
                      <div className="wb-subtle" style={{ marginBottom: 8 }}>周期 {q.period}</div>
                      <div className="wb-subtle">Tokens：{q.token_used} / {q.token_limit}</div>
                      <Progress percent={Math.min(100, Math.round((q.token_used / q.token_limit) * 100))} />
                      <div className="wb-subtle">成本：{q.cost_used} / {q.cost_limit} 元</div>
                      <Progress percent={Math.min(100, Math.round((q.cost_used / q.cost_limit) * 100))} strokeColor="#3CAD87" />
                      <div className="wb-subtle">任务：{q.task_used} / {q.task_limit}</div>
                      <Progress percent={Math.min(100, Math.round((q.task_used / q.task_limit) * 100))} strokeColor="#F3AD48" />
                    </div>
                  ))}
                </div>
                <div className="wb-card">
                  <div className="wb-card-title">模型用量明细</div>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="code"
                    dataSource={models.data?.models || []}
                    columns={[
                      { title: '模型', render: (_: any, m: any) => <div><strong>{m.name}</strong><div className="wb-subtle">{m.code} · {m.provider}</div></div> },
                      { title: '数据等级', dataIndex: 'dataLevel', width: 80 },
                      { title: '已用 Tokens', dataIndex: 'usedTokens', width: 110 },
                      { title: '配额 Tokens', dataIndex: 'quotaTokens', width: 120 },
                      { title: '单价（输入/输出 每千 tokens）', width: 190, render: (_: any, m: any) => `${m.inputPrice} / ${m.outputPrice}` }
                    ]}
                  />
                </div>
                <Alert type="info" showIcon message={<span style={{ fontSize: 12.5 }}>成本模型：单任务成本 = 模型调用 + 工具/检索 + 存储/计算 + 人工复核 + 运维摊销。高频低价值任务优先小模型/缓存/规则；低频高价值任务允许更强模型与更多人工复核；超限前告警与降级。</span>} />
              </div>
            )
          },
          {
            key: 'data',
            label: '数据分类分级',
            children: (
              <div className="wb-stack" style={{ gap: 16 }}>
                <div className="wb-card">
                  <div className="wb-card-title">数据分级与处理边界</div>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey="level"
                    dataSource={DATA_LEVELS}
                    columns={[
                      { title: '等级', dataIndex: 'level', width: 80, render: (v: string, r: any) => <Tag color={r.color} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                      { title: '处理边界', dataIndex: 'desc' },
                      { title: '示例', dataIndex: 'examples' }
                    ]}
                  />
                </div>
                <div className="wb-card">
                  <div className="wb-card-title">审计保留与合规基线</div>
                  <div className="wb-grid wb-grid-3">
                    <div className="wb-card" style={{ padding: 12, background: '#fbfcfe' }}>
                      <strong>IEC 62443</strong>
                      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>区域/管道：控制面与数据面部署 IT 区；连接器/边缘代理部署 DMZ 或受控边缘区；OT 区只读网关访问，禁止直接写控制层。</div>
                    </div>
                    <div className="wb-card" style={{ padding: 12, background: '#fbfcfe' }}>
                      <strong>ISO/IEC 42001</strong>
                      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>AI 管理体系：角色与责任、风险识别、数据与模型资产清单、评测与发布、事件响应与持续改进。</div>
                    </div>
                    <div className="wb-card" style={{ padding: 12, background: '#fbfcfe' }}>
                      <strong>指标与审计</strong>
                      <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4 }}>审计日志默认保留 180 天（可配置）；关键字段不可缺失；高风险写操作审批覆盖率 100%。</div>
                    </div>
                  </div>
                </div>
              </div>
            )
          }
        ]}
      />

      <Modal open={!!detail} onCancel={() => setDetail(null)} footer={null} width={720} title={detail ? `审计日志 #${detail.seq} · ${detail.action}` : ''}>
        {detail ? (
          <>
            <div className="wb-flex" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
              <Tag color="blue">{detail.action}</Tag>
              <Tag>{detail.actorName}（{detail.role}）</Tag>
              <Tag>目标 {detail.targetType}:{detail.targetId}</Tag>
              <Tag>{formatDateTime(detail.ts)}</Tag>
            </div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>详情（detail）</div>
            <pre className="wb-mono" style={{ background: '#f7f9fc', padding: 10, borderRadius: 8, overflow: 'auto' }}>
              {JSON.stringify(detail.detail, null, 2)}
            </pre>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>哈希链</div>
            <div className="wb-subtle" style={{ wordBreak: 'break-all' }}>
              prev_hash: {detail.prevHash}
              <br />
              hash: {detail.hash}
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  )
}
