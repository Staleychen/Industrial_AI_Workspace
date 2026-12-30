import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Tag } from 'antd'
import { ApartmentOutlined, ArrowRightOutlined, DatabaseOutlined, ReloadOutlined } from '@ant-design/icons'
import { useLoader } from '../api/hooks'
import { Loading, ErrorBox, StatCard, StatusTag } from '../components/common'

const ACCESS: Record<string, { label: string; color: string }> = {
  read: { label: '只读', color: 'blue' },
  write_suggest: { label: '建议型写', color: 'gold' },
  write_controlled: { label: '受控写（需审批）', color: 'orange' }
}

export default function SystemsCluster() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useLoader('/systems/overview')
  if (loading && !data) return <Loading text="正在加载企业系统集群…" />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  const systems: any[] = data?.systems || []
  const totalRows = systems.reduce((s, x) => s + (x.totalRecords || 0), 0)
  const totalResources = systems.reduce((s, x) => s + (x.resourceCount || 0), 0)
  const protocols = [...new Set(systems.map((s) => s.protocol))]
  const layers = [...new Set(systems.map((s) => s.category))]

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-grid wb-grid-4">
        <StatCard title="企业系统实例" value={systems.length} suffix="套" icon={<ApartmentOutlined />} hint="业务系统 / 数据平台 / 现场与设备 / 仓储" />
        <StatCard title="可查询资源" value={totalResources} suffix="类" icon={<DatabaseOutlined />} color="#7C5CFC" hint="工单 / 库存 / 图纸 / 检验 / 测点 / 时序…" />
        <StatCard title="业务记录" value={totalRows} suffix="条" color="#3CAD87" hint="内置演示数据集，可由连接器实时查询" />
        <StatCard title="接入协议" value={protocols.length} suffix="种" color="#13A8A8" hint={protocols.slice(0, 4).join(' / ')} />
      </div>

      <Alert
        type="info"
        showIcon
        message={
          <span style={{ fontSize: 12.5 }}>
            企业系统集群：工作台已为 11 套系统内置业务实例与可查询数据（工单、库存、BOM、检验、台账、测点、时序等），连接器逐一对接并支持跨系统联合查询。生产部署时仅需将 endpoint 与凭证替换为客户真实系统地址，调度、审批与审计逻辑保持不变。
          </span>
        }
      />

      {layers.map((layer) => (
        <div key={layer}>
          <div style={{ fontWeight: 650, fontSize: 14, margin: '4px 0 10px' }}>{layer}</div>
          <div className="wb-grid wb-grid-2">
            {systems
              .filter((s) => s.category === layer)
              .map((s) => {
                const acc = ACCESS[s.accessLevel] || { label: s.accessLevel, color: 'default' }
                return (
                  <div
                    key={s.id}
                    className="wb-card sys-card"
                    style={{ borderTop: `3px solid ${s.color}`, cursor: 'pointer' }}
                    onClick={() => navigate(`/systems/${s.id}`)}
                  >
                    <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                      <div className="wb-flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                        <div
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 10,
                            background: s.color,
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: s.code.length > 4 ? 11 : 13,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            letterSpacing: 0.2,
                            flexShrink: 0
                          }}
                        >
                          {s.code}
                        </div>
                        <div>
                          <div style={{ fontWeight: 650, fontSize: 14.5 }}>{s.name}</div>
                          <div className="wb-subtle" style={{ marginTop: 2 }}>{s.subtitle || s.description}</div>
                        </div>
                      </div>
                      <div className="wb-flex" style={{ flexShrink: 0 }}>
                        <Tag color={acc.color} style={{ marginInlineEnd: 0 }}>{acc.label}</Tag>
                        <StatusTag status={s.status} />
                      </div>
                    </div>

                    <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8 }}>{s.description}</div>

                    <div className="wb-flex" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                      <Tag color="geekblue">资源 {s.resourceCount} 类</Tag>
                      <Tag color="green">记录 {s.totalRecords} 条</Tag>
                      <Tag>{s.protocol}</Tag>
                      <Tag>Owner {s.owner}</Tag>
                    </div>

                    <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap', gap: 4 }}>
                      {s.resources.slice(0, 5).map((r: any) => (
                        <span key={r.key} className="sys-res-pill">
                          {r.label} <b>{r.count}</b>
                        </span>
                      ))}
                      {s.resources.length > 5 ? <span className="sys-res-pill">+{s.resources.length - 5}</span> : null}
                    </div>

                    <div className="wb-flex-between" style={{ marginTop: 12 }}>
                      <span className="wb-subtle wb-mono" style={{ fontSize: 11.5 }}>{s.endpoint}</span>
                      <Button
                        size="small"
                        type="primary"
                        icon={<ArrowRightOutlined />}
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/systems/${s.id}`)
                        }}
                      >
                        进入系统
                      </Button>
                    </div>
                  </div>
                )
              })}
          </div>
        </div>
      ))}

      <div className="wb-flex-between">
        <span className="wb-subtle">共 {systems.length} 套系统 · {totalResources} 类资源 · {totalRows} 条业务记录</span>
        <Button size="small" icon={<ReloadOutlined />} onClick={reload}>刷新系统数据</Button>
      </div>
    </div>
  )
}
