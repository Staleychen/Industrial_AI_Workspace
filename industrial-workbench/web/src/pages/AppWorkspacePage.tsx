import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Tag } from 'antd'
import { ArrowLeftOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { useWorkspace } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, PriorityTag, EmptyHint } from '../components/common'
import AppIcon from '../components/AppIcon'
import EquipmentApp from './apps/EquipmentApp'
import QualityApp from './apps/QualityApp'
import SopApp from './apps/SopApp'
import ShiftApp from './apps/ShiftApp'
import SafetyApp from './apps/SafetyApp'
import EnergyApp from './apps/EnergyApp'
import KittingApp from './apps/KittingApp'
import DesignApp from './apps/DesignApp'
import DynamicCustomApp from './apps/DynamicCustomApp'

const APP_COMPONENTS: Record<string, React.ComponentType<any>> = {
  equipment: EquipmentApp,
  quality: QualityApp,
  sop: SopApp,
  shift: ShiftApp,
  safety: SafetyApp,
  energy: EnergyApp,
  kitting: KittingApp,
  design: DesignApp
}

export default function AppWorkspacePage() {
  const { key = 'equipment' } = useParams()
  const navigate = useNavigate()
  const { ws, loading, error, reload } = useWorkspace(key)
  const isCustom = Boolean(ws?.custom)
  const Comp: React.ComponentType<any> | undefined = isCustom ? DynamicCustomApp : APP_COMPONENTS[key]

  if (loading && !ws) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} /></div>
  if (!ws || !Comp || ws.scenario?.key !== key) return <div className="page-wrap"><EmptyHint text="应用不存在" /></div>

  const sc = ws.scenario
  return (
    <div className="page-wrap">
      <PageHeader
        title={
          <span className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <AppIcon name={ws.app?.icon || key} style={{ color: ws.app?.color || '#2A80E9' }} />
            {sc.name}
            <PriorityTag priority={sc.priority} />
            {isCustom ? <><Tag color="cyan" style={{ marginInlineEnd: 0 }}>AI 生成应用</Tag><Tag color={ws.app?.mounted ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>{ws.app?.mounted ? '已挂载' : '草稿预览'}</Tag></> : null}
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              {sc.stage}
            </Tag>
          </span>
        }
        description={sc.description}
        extra={
          <>
            {isCustom ? <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => navigate(`/hub?prompt=${encodeURIComponent(`基于应用「${sc.name}」继续分析，并给出下一步处置建议`)}`)}>在超级智能体中继续</Button> : null}
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/apps')}>
              返回应用中心
            </Button>
          </>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16 }} data-testid="app-scenario-context">
        <div className="wb-flex-between" style={{ flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontWeight: 650, fontSize: 13.5 }}>场景上下文 · {sc.name}</div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.8 }}>
              {isCustom
                ? `由超级智能体中枢根据自然语言描述生成 · 创建者：${sc.owner || '-'} · 聚合 ${(ws.views || []).length} 个跨系统只读数据视图（${(ws.views || []).map((v: any) => v.label).join('、') || '-'}）。应用内可继续用自然语言让中枢分析或生成任务/审批草案。`
                : `业务 Owner：${sc.owner || '-'} · 目标 KPI：${sc.targetKpi || '-'}。完整场景规划、四维评分、任务链、基线目标与复用场景包已统一归口到「场景工厂」，应用工作台专注任务运行与结果交付。`}
            </div>
          </div>
          {isCustom ? (
            <Button size="small" onClick={() => navigate('/hub')}>前往超级智能体中枢</Button>
          ) : (
            <Button size="small" onClick={() => navigate(`/scenarios?key=${key}`)}>
              查看场景规划详情
            </Button>
          )}
        </div>
        <div className="wb-divider" />
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>护栏与红线</div>
        <div className="wb-grid wb-grid-2" style={{ gap: 6 }}>
          {(sc.guardrails || []).map((g: string, i: number) => (
            <div key={i} className="wb-muted" style={{ fontSize: 12.5 }}>
              · {g}
            </div>
          ))}
        </div>
      </div>

      <div data-testid="app-workspace-body">
        <Comp ws={ws} loading={loading} reload={reload} />
      </div>

      <Alert
        style={{ marginBottom: 16 }}
        type="info"
        showIcon
        message={
          <span style={{ fontSize: 12.5 }}>
            {isCustom
              ? 'AI 生成应用 · 沙箱只读聚合：数据来自模拟企业系统资源（mock_resources），不执行任意脚本；写操作由超级智能体中枢规划并生成任务/审批草案，经人工审批后回写。'
              : '指标口径：OEE = 可用率 × 性能率 × 质量率（ISO 22400-2）；AI 只负责理解、编排与解释，阈值/统计/偏差/缺口等由确定性程序计算，结论附证据与人工复核点。'}
          </span>
        }
      />

    </div>
  )
}
