import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Tag } from 'antd'
import { ArrowRightOutlined, ReloadOutlined, RobotOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { PageHeader, Loading, ErrorBox, PriorityTag, EmptyHint } from '../components/common'
import AppIcon from '../components/AppIcon'

export default function AppsPage() {
  const navigate = useNavigate()
  const [apps, setApps] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('全部')

  const load = () => {
    setLoading(true)
    setError('')
    api
      .get('/apps')
      .then((res) => setApps(res.apps || []))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }
  useEffect(() => {
    load()
  }, [])

  const filters = ['全部', 'P0', 'P1', 'P2', 'AI']
  const shown = filter === '全部' ? apps : filter === 'AI' ? apps.filter((a) => a.custom) : apps.filter((a) => a.priority === filter)

  return (
    <div className="page-wrap">
      <PageHeader
        title="应用中心"
        description="角色化应用承载“固定页面 + 领域工作流 + 知识/技能 + 系统回写 + 权限与审计”。应用不是一句提示词；判断标准是“是否让用户在一个地方完成任务”。"
        extra={
          <>
            <Button icon={<RobotOutlined />} onClick={() => navigate('/hub')}>超级智能体中枢</Button>
            <Button type="primary" icon={<RobotOutlined />} onClick={() => navigate(`/hub?prompt=${encodeURIComponent('帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台')}`)}>对话生成应用</Button>
            <Button icon={<ReloadOutlined />} onClick={load}>
              刷新
            </Button>
          </>
        }
      />

      <div className="wb-flex" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        {filters.map((f) => (
          <Button key={f} type={filter === f ? 'primary' : 'default'} size="small" onClick={() => setFilter(f)}>
            {f === '全部' ? `全部（${apps.length}）` : f === 'AI' ? `AI 生成（${apps.filter((a) => a.custom).length}）` : `${f}（${apps.filter((a) => a.priority === f).length}）`}
          </Button>
        ))}
        <span className="wb-subtle" style={{ marginLeft: 8 }}>
          P0 立即启动 · P1 重点培育 · P2 观察储备 · AI 生成应用由超级智能体中枢自然语言生成并可挂载
        </span>
      </div>

      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : shown.length ? (
        <div className="wb-grid wb-grid-3">
          {shown.map((a: any) => (
            <div key={a.key} className="wb-card wb-hover-card wb-clickable" style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => navigate(`/apps/${a.key}`)}>
              <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
                <div className="wb-flex" style={{ alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: `${a.color}16`,
                      color: a.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0
                    }}
                  >
                    <AppIcon name={a.icon || a.key} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: 15.5 }}>{a.name}</div>
                    <div className="wb-subtle">
                      {a.stage} · {a.owner}
                    </div>
                  </div>
                </div>
                <div className="wb-flex" style={{ flexShrink: 0 }}>
                  <PriorityTag priority={a.priority} />
                </div>
              </div>
              <div className="wb-muted" style={{ fontSize: 13, minHeight: 40 }}>{a.description}</div>
              <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                <Tag color="blue">任务 {a.taskCount}</Tag>
                {a.custom ? <Tag color="cyan">AI 生成应用</Tag> : <Tag>四维评分与场景包见场景工厂</Tag>}
                {a.custom ? <Tag color={a.mounted ? 'green' : 'default'}>{a.mounted ? '已挂载' : '草稿/已下线'}</Tag> : null}
              </div>
              <div className="wb-subtle" style={{ fontSize: 12 }}>
                输出：{(a.outputs || []).join(' / ') || '-'}
              </div>
              <div className="wb-flex-between" style={{ marginTop: 'auto' }}>
                <span className="wb-subtle">{(a.custom ? `沙箱只读聚合 · ${a.dataSourceCount || 0} 视图 · ` : '护栏：') + ((a.guardrails || [])[0] || '-')}</span>
                <Button size="small" type="primary" icon={<ArrowRightOutlined />}>
                  进入应用
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="wb-card">
          <EmptyHint text="暂无该优先级应用" />
        </div>
      )}
    </div>
  )
}
