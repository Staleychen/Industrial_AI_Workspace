import React from 'react'
import {
  ToolOutlined,
  SafetyCertificateOutlined,
  ReadOutlined,
  BarChartOutlined,
  AlertOutlined,
  ThunderboltOutlined,
  TruckOutlined,
  BuildOutlined,
  ExperimentOutlined,
  CrownOutlined,
  CodeOutlined,
  ScheduleOutlined,
  RobotOutlined,
  ApiOutlined,
  DatabaseOutlined,
  AuditOutlined,
  FundProjectionScreenOutlined,
  AppstoreOutlined,
  SettingOutlined,
  FileDoneOutlined,
  CheckSquareOutlined,
  ClusterOutlined,
  RobotFilled
} from '@ant-design/icons'

const ICON_MAP: Record<string, React.ComponentType<any>> = {
  tool: ToolOutlined,
  experiment: ExperimentOutlined,
  setting: SettingOutlined,
  safety: SafetyCertificateOutlined,
  schedule: ScheduleOutlined,
  crown: CrownOutlined,
  code: CodeOutlined,
  equipment: ToolOutlined,
  quality: SafetyCertificateOutlined,
  sop: ReadOutlined,
  shift: BarChartOutlined,
  safetyApp: AlertOutlined,
  energy: ThunderboltOutlined,
  kitting: TruckOutlined,
  design: BuildOutlined,
  robot: RobotOutlined,
  robotFilled: RobotFilled,
  api: ApiOutlined,
  database: DatabaseOutlined,
  audit: AuditOutlined,
  operations: FundProjectionScreenOutlined,
  artifacts: FileDoneOutlined,
  approvals: CheckSquareOutlined,
  cluster: ClusterOutlined,
  apps: AppstoreOutlined
}

export default function AppIcon({ name, style, className }: { name?: string; style?: React.CSSProperties; className?: string }) {
  const Comp = (name && ICON_MAP[name]) || AppstoreOutlined
  return <Comp style={style} className={className} />
}
