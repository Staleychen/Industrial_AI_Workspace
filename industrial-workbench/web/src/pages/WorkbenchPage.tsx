import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Progress, Tag } from 'antd'
import { message } from '../utils/feedback'
import {
  ArrowRightOutlined,
  CheckSquareOutlined,
  FileDoneOutlined,
  PlusOutlined,
  ThunderboltOutlined,
  WarningOutlined,
  RobotOutlined,
  RocketOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useAppSelector, useAppDispatch, bumpRefresh } from '../store'
import { PageHeader, StatCard, StatusTag, PriorityTag, Loading, ErrorBox, formatDateTime, timeAgo, fmtPct } from '../components/common'
import AppIcon from '../components/AppIcon'
import TaskCard from '../components/TaskCard'
import ApprovalCard from '../components/ApprovalCard'
import EChart from '../components/Charts'

export default function WorkbenchPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.session.user)
  const refreshTick = useAppSelector((s) => s.session.refreshTick)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [quickText, setQuickText] = useState('')

  const load = () => {
    if (!user) return
    setLoading(true)
    setError('')
    api
      .get('/workbench')
      .then((res) => setData(res))
      .catch((e) => setError(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [user?.id, refreshTick])

  if (loading && !data) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} onRetry={load} /></div>
  if (!data) return null

  const trend = data.kpi?.trend || []
  const current = data.kpi?.current || {}
  const kpiOption = {
    grid: { left: 36, right: 12, top: 28, bottom: 24 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 8, textStyle: { fontSize: 11 } },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: trend.map((r: any) => String(r.date).slice(5)), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%`, fontSize: 11 }, scale: true },
    series: [
      { name: 'OEE', type: 'line', smooth: true, showSymbol: false, data: trend.map((r: any) => r.oee) },
      { name: '一次通过率', type: 'line', smooth: true, showSymbol: false, data: trend.map((r: any) => r.fpy) }
    ]
  }

  const openQuickTask = () => {
    const q = quickText.trim()
    navigate(q ? `/tasks/new?title=${encodeURIComponent(q)}` : '/tasks/new')
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title={`你好，${user.name}`}
        description={`${user.roleName} · ${user.dept} · 当前工厂：${data.user.siteId === 'site-1' ? '苏州一号工厂' : data.user.siteId}。以任务单为核心对象，围绕“任务单—上下文—技能—工具—审批—回执—复盘”完成闭环。`}
        extra={
          <>
            <Button icon={<RobotOutlined />} type="primary" onClick={() => navigate('/hub')}>
              超级智能体中枢
            </Button>
            <Button icon={<PlusOutlined />} onClick={() => navigate('/tasks/new')}>
              新建任务单
            </Button>
            <Button icon={<ThunderboltOutlined />} onClick={() => navigate('/tasks')}>
              全部任务
            </Button>
          </>
        }
      />

      <div className="wb-card hub-entry-banner" style={{ marginBottom: 16 }}>
        <div className="wb-flex-between" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="hub-title-badge"><RobotOutlined /></span>
              <strong style={{ fontSize: 16 }}>超级智能体中枢 · 万物皆插件</strong>
              <Tag color="purple" style={{ marginInlineEnd: 0 }}>一个底座 · 自然语言完成一切</Tag>
            </div>
            <div className="wb-muted" style={{ fontSize: 12.8, marginTop: 6, lineHeight: 1.8 }}>
              用自然语言对话即可：<b>创建并上架技能 → 生成智能体 → 生成应用并挂载到应用中心/工作台 → 跨多个企业系统完成任务</b>。
              底座已注册 {(data.hubCounts?.systems ?? 11)} 套系统、{(data.hubCounts?.tools ?? 12)} 个工具、{(data.hubCounts?.skills ?? '—')} 个技能、{(data.hubCounts?.agents ?? '—')} 个智能体、{(data.hubCounts?.apps ?? '—')} 个应用（AI 生成 {(data.hubCounts?.customApps ?? 0)} 个 / 已挂载 {(data.hubCounts?.mountedCustomApps ?? 0)} 个）。
            </div>
          </div>
          <div className="wb-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Button type="primary" size="large" icon={<RobotOutlined />} onClick={() => navigate('/hub')}>进入超级智能体中枢</Button>
            <Button size="large" icon={<RocketOutlined />} onClick={() => navigate(`/hub?prompt=${encodeURIComponent('帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台')}`)}>试试：生成设备点检应用</Button>
          </div>
        </div>
      </div>

      <div className="wb-card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 600, fontSize: 13.5 }}>快速发起任务</div>
        <input
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !(e.nativeEvent as any).isComposing && (e.nativeEvent as any).keyCode !== 229) openQuickTask() }}
          placeholder="描述你要解决的问题，例如：M-101 振动升高诊断与检修方案"
          style={{
            flex: 1,
            minWidth: 260,
            height: 36,
            borderRadius: 8,
            border: '1px solid var(--input)',
            padding: '0 12px',
            fontSize: 13.5,
            outline: 'none',
            background: '#fff'
          }}
        />
        <Button type="primary" icon={<ArrowRightOutlined />} onClick={openQuickTask}>
          进入任务单
        </Button>
        <span className="wb-subtle">将自动带入五字段任务单，确认后执行</span>
      </div>

      <div className="wb-grid wb-grid-4">
        <StatCard title="我的任务" value={data.stats.myTasks} suffix="个" icon={<ThunderboltOutlined />} hint="按岗位与角色聚合" onClick={() => navigate('/tasks')} />
        <StatCard title="待办审批" value={data.stats.pendingApprovals} suffix="项" color="#F3AD48" icon={<CheckSquareOutlined />} hint="写操作须人工确认并回执" onClick={() => navigate('/approvals')} />
        <StatCard title="未关闭报警" value={data.stats.openAlarms} suffix="条" color="#E45757" icon={<WarningOutlined />} hint={`其中高风险隐患 ${data.stats.highHazards} 项`} onClick={() => navigate('/apps/equipment')} />
        <StatCard title="本周闭环任务" value={data.northStar.closedLoopTasks} suffix={`/ ${data.northStar.totalTasks}`} color="#3CAD87" icon={<FileDoneOutlined />} hint={`任务闭环率 ${fmtPct(data.northStar.closureRate, 0)}（北极星指标）`} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)', gap: 16, marginTop: 16, alignItems: 'start' }}>
        <div className="wb-stack" style={{ gap: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>我的任务</span>
              <Button type="link" size="small" onClick={() => navigate('/tasks')}>
                查看全部 <ArrowRightOutlined />
              </Button>
            </div>
            {data.myTasks?.length ? (
              <div className="wb-grid wb-grid-2">
                {data.myTasks.map((t: any) => (
                  <TaskCard key={t.id} task={t} />
                ))}
              </div>
            ) : (
              <div className="wb-muted">暂无任务，点击“新建任务单”开始。</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>快捷应用（按岗位推荐）</span>
              <Button type="link" size="small" onClick={() => navigate('/apps')}>
                应用中心 <ArrowRightOutlined />
              </Button>
            </div>
            <div className="wb-grid wb-grid-4" style={{ gap: 12 }}>
              {(data.quickApps || []).slice(0, 8).map((a: any) => (
                <div
                  key={a.key}
                  className="wb-card wb-hover-card wb-clickable"
                  style={{ padding: 12 }}
                  onClick={() => navigate(`/apps/${a.key}`)}
                >
                  <div className="wb-flex">
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        background: `${a.color}16`,
                        color: a.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 15
                      }}
                    >
                      <AppIcon name={a.icon || a.key} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{a.name}</span>
                  </div>
                  <div className="wb-flex" style={{ marginTop: 8 }}>
                    <PriorityTag priority={a.priority} />
                    <span className="wb-subtle">{a.stage}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>待办审批</span>
              <Button type="link" size="small" onClick={() => navigate('/approvals')}>
                审批中心 <ArrowRightOutlined />
              </Button>
            </div>
            {data.todoApprovals?.length ? (
              <div className="wb-stack">
                {data.todoApprovals.slice(0, 2).map((ap: any) => (
                  <ApprovalCard
                    key={ap.id}
                    approval={ap}
                    user={user}
                    onChanged={() => {
                      dispatch(bumpRefresh())
                      load()
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="wb-muted">当前没有待审批的写操作。所有写操作遵循“建议—仿真—审批—执行—回执”。</div>
            )}
          </div>
        </div>

        <div className="wb-stack" style={{ gap: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>北极星指标</span>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                已验收价值任务数
              </Tag>
            </div>
            <div className="wb-flex" style={{ alignItems: 'flex-end', gap: 6 }}>
              <span style={{ fontSize: 30, fontWeight: 750, lineHeight: 1 }}>{data.northStar.closedLoopTasks}</span>
              <span className="wb-muted" style={{ paddingBottom: 3 }}>
                个闭环任务 / 共 {data.northStar.totalTasks} 个
              </span>
            </div>
            <Progress percent={Math.round((data.northStar.closureRate || 0) * 100)} strokeColor="#2A80E9" style={{ marginTop: 10 }} />
            <div className="wb-subtle" style={{ marginTop: 4 }}>
              北极星 = 每周通过工作台完成并回到业务系统形成回执的闭环任务数；目标 ≥70% 闭环率。
            </div>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>最新经营指标</span>
              <span className="wb-subtle">{current.date || '-'}</span>
            </div>
            <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
              <div>
                <div className="wb-subtle">OEE</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{fmtPct(current.oee)}</div>
              </div>
              <div>
                <div className="wb-subtle">一次通过率</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{fmtPct(current.fpy)}</div>
              </div>
              <div>
                <div className="wb-subtle">不良率</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{fmtPct(current.defect_rate, 2)}</div>
              </div>
              <div>
                <div className="wb-subtle">停机</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{current.downtime_min ?? '-'} 分钟</div>
              </div>
            </div>
            <EChart option={kpiOption} height={170} />
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>未关闭报警</span>
              <Button type="link" size="small" onClick={() => navigate('/apps/equipment')}>
                设备应用 <ArrowRightOutlined />
              </Button>
            </div>
            {data.alarms?.length ? (
              <div className="wb-stack" style={{ gap: 8 }}>
                {data.alarms.slice(0, 4).map((a: any) => (
                  <div key={a.id} style={{ fontSize: 12.5, paddingBottom: 8, borderBottom: '1px dashed var(--border)' }}>
                    <div className="wb-flex-between">
                      <span>
                        <Tag color={a.level === '高' ? 'red' : a.level === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 6 }}>
                          {a.level}
                        </Tag>
                        <strong>{a.equipmentCode}</strong> · {a.code}
                      </span>
                      <StatusTag status={a.status === '未确认' ? '待执行' : a.status === '已关闭' ? '已完成' : '处理中'} />
                    </div>
                    <div className="wb-muted" style={{ marginTop: 2 }}>{a.message}</div>
                    <div className="wb-subtle">{timeAgo(a.occurred_at)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="wb-muted">无未关闭报警</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>风险隐患</span>
              <Button type="link" size="small" onClick={() => navigate('/apps/safety')}>
                安全应用 <ArrowRightOutlined />
              </Button>
            </div>
            {data.hazards?.length ? (
              data.hazards.map((h: any) => (
                <div key={h.id} style={{ fontSize: 12.5, padding: '4px 0' }}>
                  <Tag color={h.level === '高' ? 'red' : h.level === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 6 }}>
                    {h.level}
                  </Tag>
                  {h.title}
                  <div className="wb-subtle">整改期限 {h.rectify_deadline} · {h.owner}</div>
                </div>
              ))
            ) : (
              <div className="wb-muted">无未关闭隐患</div>
            )}
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <span>最近交付物</span>
              <Button type="link" size="small" onClick={() => navigate('/artifacts')}>
                交付中心 <ArrowRightOutlined />
              </Button>
            </div>
            {data.recentArtifacts?.length ? (
              data.recentArtifacts.map((a: any) => (
                <div
                  key={a.id}
                  className="wb-flex-between wb-clickable"
                  style={{ fontSize: 12.5, padding: '5px 0', borderBottom: '1px dashed var(--border)' }}
                  onClick={() => navigate('/artifacts')}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 190 }}>{a.title}</span>
                  <StatusTag status={a.status} />
                </div>
              ))
            ) : (
              <div className="wb-muted">暂无交付物</div>
            )}
          </div>
        </div>
      </div>

      {data.scenarios?.length ? (
        <Alert
          style={{ marginTop: 16 }}
          type="info"
          showIcon
          message={
            <span style={{ fontSize: 13 }}>
              首批场景组合：{data.scenarios.map((s: any) => `${s.name}（${s.priority}）`).join('、')} —— 先窄后宽、先闭环后复制。当前使用“{data.user.roleName}”视角。
            </span>
          }
        />
      ) : null}
    </div>
  )
}
