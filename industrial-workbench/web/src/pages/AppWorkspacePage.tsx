import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Button, Steps, Tag } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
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
  const { ws, loading, error } = useWorkspace(key)
  const Comp = APP_COMPONENTS[key]

  if (loading && !ws) return <Loading />
  if (error) return <div className="page-wrap"><ErrorBox message={error} /></div>
  if (!ws || !Comp) return <div className="page-wrap"><EmptyHint text="应用不存在" /></div>

  const sc = ws.scenario
  return (
    <div className="page-wrap">
      <PageHeader
        title={
          <span className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <AppIcon name={key} style={{ color: ws.app?.color || '#2A80E9' }} />
            {sc.name}
            <PriorityTag priority={sc.priority} />
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              {sc.stage}
            </Tag>
          </span>
        }
        description={sc.description}
        extra={
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/apps')}>
            返回应用中心
          </Button>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16 }}>
        <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>场景卡 · 任务链（工作流）</div>
            <Steps
              size="small"
              direction="vertical"
              current={-1}
              items={(sc.workflow || []).map((w: string, i: number) => ({
                title: <span style={{ fontSize: 12.5 }}>{w}</span>,
                status: 'process' as const,
                key: i
              }))}
              style={{ fontSize: 12.5 }}
            />
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>基线 / 目标 / 验收</div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
              <strong>业务 Owner：</strong>
              {sc.owner}
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
              <strong>现状基线：</strong>
              {sc.baseline}
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
              <strong>目标 KPI：</strong>
              {sc.targetKpi}
            </div>
            <div className="wb-muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
              <strong>成功标准：</strong>
              {sc.successCriteria}
            </div>
            <div className="wb-flex" style={{ flexWrap: 'wrap', marginTop: 8 }}>
              <span className="wb-subtle">关键输出：</span>
              {(sc.outputs || []).map((o: string) => (
                <Tag key={o} color="blue" style={{ marginInlineEnd: 0 }}>
                  {o}
                </Tag>
              ))}
            </div>
          </div>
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

      <Alert
        style={{ marginBottom: 16 }}
        type="info"
        showIcon
        message={
          <span style={{ fontSize: 12.5 }}>
            指标口径：OEE = 可用率 × 性能率 × 质量率（ISO 22400-2）；AI 只负责理解、编排与解释，阈值/统计/偏差/缺口等由确定性程序计算，结论附证据与人工复核点。
          </span>
        }
      />

      <Comp ws={ws} />
    </div>
  )
}
