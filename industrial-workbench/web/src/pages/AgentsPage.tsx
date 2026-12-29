import React, { useState } from 'react'
import { Button, Input, Tag, Collapse, Alert } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, LevelTag, StatusTag, fmtPct } from '../components/common'

const LEVEL_DESC: Record<string, string> = {
  L1: 'L1 辅助：检索、解释、生成草稿、提供建议；不改变业务系统状态。用户阅读与复制，默认可用。',
  L2: 'L2 分析：调用工具完成统计/诊断/对比，给出结论与证据；生成可执行草案。用户确认后采纳；写操作必须进入审批。',
  L3: 'L3 闭环：在限定边界内执行多步任务，调用受控写接口，读取回执并处理异常。人工授权 + 权限边界 + 互锁/校验 + 可回滚；高风险任务禁止。'
}

export default function AgentsPage() {
  const { data, loading, error, reload } = useLoader('/agents')
  const [level, setLevel] = useState('')
  const [q, setQ] = useState('')

  if (loading && !data) return <Loading />
  const agents: any[] = (data?.agents || []).filter((a: any) => (!level || a.level === level) && (!q || `${a.name} ${a.code} ${a.description}`.toLowerCase().includes(q.toLowerCase())))

  return (
    <div className="page-wrap">
      <PageHeader
        title="智能体中心"
        description="智能体编排坚持“模型规划、程序执行、规则校验、人做决定”。按授权等级注册与灰度：L1 辅助、L2 分析（需确认）、L3 闭环（限定边界、可降级、可追溯）。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={reload}>
            刷新
          </Button>
        }
      />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="已注册智能体" value={(data?.agents || []).length} suffix="个" hint="与场景一一映射" />
        <StatCard title="L1 辅助" value={(data?.agents || []).filter((a: any) => a.level === 'L1').length} suffix="个" color="#2A80E9" />
        <StatCard title="L2 分析" value={(data?.agents || []).filter((a: any) => a.level === 'L2').length} suffix="个" color="#7C5CFC" />
        <StatCard title="L3 闭环（受控）" value={(data?.agents || []).filter((a: any) => a.level === 'L3').length} suffix="个" color="#E45757" hint="仅限低风险系统，写操作须审批" />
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
        <span className="wb-subtle">{LEVEL_DESC[level] || '点击等级筛选查看该等级的授权方式与典型场景'}</span>
      </div>

      <div className="wb-grid wb-grid-2">
        {agents.map((a: any) => (
          <div key={a.id} className="wb-card">
            <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 650, fontSize: 15 }}>{a.name}</div>
                <div className="wb-subtle" style={{ marginTop: 2 }}>
                  {a.code} · 场景 {a.scenarioKey} · 模型 {a.modelCode}
                </div>
              </div>
              <div className="wb-flex">
                <LevelTag level={a.level} />
                <StatusTag status={a.status} />
              </div>
            </div>
            <div className="wb-muted" style={{ fontSize: 13, marginTop: 8 }}>{a.description}</div>
            <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <span className="wb-subtle">技能：</span>
              {(a.skillNames || []).map((sn: string) => (
                <Tag key={sn} color="blue" style={{ marginInlineEnd: 0 }}>{sn}</Tag>
              ))}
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
          </div>
        ))}
      </div>
    </div>
  )
}
