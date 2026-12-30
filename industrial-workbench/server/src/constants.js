export const ROLES = [
  { key: 'admin', name: '超级管理员', short: '超管', icon: 'crown', description: '账号与角色管理；拥有平台全部模块权限（仍遵循审批、审计与三条红线）' },
  { key: 'operator', name: '一线操作工 / 班组长', short: '操作工', icon: 'tool', description: '按 SOP 作业、点检、异常上报、交接班、班前会' },
  { key: 'process', name: '工艺工程师', short: '工艺', icon: 'experiment', description: '工艺参数分析、异常处置、变更评估、SOP 维护' },
  { key: 'equipment', name: '设备工程师', short: '设备', icon: 'setting', description: '点检、预测性维护、故障诊断、备件与检修' },
  { key: 'quality', name: '质量工程师', short: '质量', icon: 'safety', description: '来料/过程/客诉分析、8D、SPC、审核' },
  { key: 'planning', name: '计划 / 供应链', short: '计划', icon: 'schedule', description: '排产、齐套、库存、交付跟单、供应商质量' },
  { key: 'manager', name: '厂长 / 经营层', short: '厂长', icon: 'crown', description: '经营分析、异常预警、投资与改进决策' },
  { key: 'itot', name: 'IT / OT / 数据团队', short: 'IT/OT', icon: 'code', description: '平台建设、系统集成、数据治理、安全与运维' }
]

// 新建账号时的默认模块权限（超级管理员为全部权限 *；实际访问仍受三条红线、审批与审计约束）
export const ROLE_PERMISSIONS = {
  admin: ['*'],
  operator: ['workbench', 'apps', 'tasks', 'approvals:view', 'knowledge', 'artifacts', 'safety'],
  process: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'sop', 'approvals:view'],
  equipment: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view', 'approvals:approve_work_order', 'connections'],
  quality: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view', 'approvals:approve_quality'],
  planning: ['workbench', 'apps', 'tasks', 'knowledge', 'artifacts', 'approvals:view'],
  manager: ['workbench', 'apps', 'tasks', 'approvals:view', 'approvals:approve_all', 'artifacts', 'operations', 'governance:view'],
  itot: ['workbench', 'apps', 'tasks', 'knowledge', 'skills', 'agents', 'connections', 'models', 'operations', 'governance', 'settings', 'artifacts']
}

export const TASK_STATUS = {
  draft: '草稿',
  pending: '待执行',
  running: '执行中',
  awaiting_approval: '待审批',
  completed: '已完成',
  cancelled: '已取消',
  failed: '执行失败'
}

export const APPROVAL_STATUS = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
  executing: '执行中',
  done: '已完成',
  expired: '已过期'
}

export const ACTION_LEVELS = {
  L1: { name: 'L1 辅助', desc: '检索、解释、生成草稿、提供建议；不改变业务系统状态' },
  L2: { name: 'L2 分析', desc: '调用工具完成统计/诊断/对比，给出结论与证据；写操作必须进入审批' },
  L3: { name: 'L3 闭环', desc: '限定边界内执行多步任务，调用受控写接口；人工授权 + 权限边界 + 可回滚' }
}

export const PRIORITIES = ['P0', 'P1', 'P2']

export const SCENARIO_APPS = [
  { key: 'equipment', name: '设备点检与检修', priority: 'P0', roles: ['equipment', 'operator'], icon: 'ToolOutlined', color: '#2A80E9' },
  { key: 'quality', name: '质量分析与 8D', priority: 'P0', roles: ['quality', 'process'], icon: 'SafetyCertificateOutlined', color: '#3CAD87' },
  { key: 'sop', name: '工艺 SOP 助手', priority: 'P0', roles: ['process', 'operator'], icon: 'ReadOutlined', color: '#7C5CFC' },
  { key: 'shift', name: '生产报表与班前会', priority: 'P0', roles: ['operator', 'manager'], icon: 'BarChartOutlined', color: '#F3AD48' },
  { key: 'safety', name: '安全培训与合规', priority: 'P0', roles: ['operator', 'manager', 'itot'], icon: 'AlertOutlined', color: '#E45757' },
  { key: 'energy', name: '能耗优化', priority: 'P1', roles: ['process', 'manager'], icon: 'ThunderboltOutlined', color: '#13A8A8' },
  { key: 'kitting', name: '供应链齐套跟单', priority: 'P1', roles: ['planning', 'manager'], icon: 'DeliverOutlined', color: '#8C6E4B' },
  { key: 'design', name: '研发设计辅助', priority: 'P2', roles: ['process', 'itot'], icon: 'BuildOutlined', color: '#8FA4C2' }
]

export const DATA_LEVELS = ['公开', '内部', '敏感', '机密']
