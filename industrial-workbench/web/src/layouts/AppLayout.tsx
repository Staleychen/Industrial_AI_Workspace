import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Badge, Button, Dropdown, Input, Menu, Modal, Select, Tag, Tooltip } from 'antd'
import { message } from '../utils/feedback'
import {
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  BookOutlined,
  CheckSquareOutlined,
  ClusterOutlined,
  DashboardOutlined,
  FileDoneOutlined,
  FundProjectionScreenOutlined,
  NodeIndexOutlined,
  PlusOutlined,
  MessageOutlined,
  RobotOutlined,
  SettingOutlined,
  LockOutlined,
  LogoutOutlined,
  ThunderboltOutlined,
  ApartmentOutlined,
  DatabaseOutlined,
  TeamOutlined,
  DeploymentUnitOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { useAppDispatch, useAppSelector, setUser, setBootstrap } from '../store'

const NAV = [
  { key: '/', label: '工作台', icon: <DashboardOutlined /> },
  { key: '/hub', label: '超级智能体中枢', icon: <RobotOutlined /> },
  { key: '/twin', label: '数字孪生厂区', icon: <DeploymentUnitOutlined /> },
  { key: '/chat', label: 'AI 对话', icon: <MessageOutlined /> },
  { key: '/tasks', label: '任务与对话', icon: <ThunderboltOutlined /> },
  { key: '/apps', label: '应用中心', icon: <AppstoreOutlined /> },
  { key: '/knowledge', label: '知识与数据', icon: <BookOutlined /> },
  { key: '/skills', label: '技能中心', icon: <NodeIndexOutlined /> },
  { key: '/agents', label: '智能体', icon: <RobotOutlined /> },
  { key: '/connections', label: '连接与模型', icon: <ClusterOutlined /> },
  { key: '/systems', label: '企业系统', icon: <DatabaseOutlined /> },
  { key: '/artifacts', label: '交付中心', icon: <FileDoneOutlined /> },
  { key: '/approvals', label: '审批中心', icon: <CheckSquareOutlined /> },
  { key: '/operations', label: '运营看板', icon: <FundProjectionScreenOutlined /> },
  { key: '/governance', label: '治理与审计', icon: <AuditOutlined /> },
  { key: '/scenarios', label: '场景工厂', icon: <ApartmentOutlined /> },
  { key: '/accounts', label: '账号管理', icon: <TeamOutlined />, adminOnly: true },
  { key: '/settings', label: '设置', icon: <SettingOutlined /> }
]

export default function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.session.user)
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const refreshTick = useAppSelector((s) => s.session.refreshTick)
  const siteId = user?.siteId || 'site-1'
  const counts = bootstrap?.counts || {}
  const lastTickRef = useRef(refreshTick)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [changingPwd, setChangingPwd] = useState(false)
  const NAV_PERMS: Record<string, string[]> = {
    '/': ['workbench'],
    '/tasks': ['tasks'],
    '/apps': ['apps'],
    '/knowledge': ['knowledge'],
    '/skills': ['skills'],
    '/agents': ['agents'],
    '/connections': ['connections'],
    '/artifacts': ['artifacts'],
    '/operations': ['operations'],
    '/governance': ['governance', 'governance:view'],
    '/settings': ['settings']
  }
  const userPerms: string[] = Array.isArray(user?.permissions) ? user.permissions : []
  const hasPerm = (p: string) => userPerms.includes('*') || userPerms.includes(p)
  const visibleNav = (NAV as any[]).filter((n) => {
    if (n.adminOnly && user?.role !== 'admin') return false
    const reqs = NAV_PERMS[n.key]
    return !reqs || reqs.some((r) => hasPerm(r))
  })

  useEffect(() => {
    if (refreshTick === lastTickRef.current) return
    lastTickRef.current = refreshTick
    api
      .get('/bootstrap')
      .then((b) => dispatch(setBootstrap(b)))
      .catch(() => undefined)
  }, [dispatch, refreshTick])

  const selectedKey = useMemo(() => {
    const p = location.pathname
    if (p === '/') return '/'
    const seg = '/' + p.split('/').filter(Boolean)[0]
    return NAV.some((n) => n.key === seg) ? seg : p.startsWith('/tasks') ? '/tasks' : '/'
  }, [location.pathname])

  const logout = async () => {
    try {
      await api.post('/auth/logout', {})
    } catch {
      // ignore network error; clear local session anyway
    }
    try {
      sessionStorage.setItem('wb_logging_out', '1')
      sessionStorage.removeItem('wb_login_redirect')
    } catch {
      // ignore
    }
    dispatch(setUser(null))
    navigate('/login', { replace: true })
  }

  const submitPassword = async () => {
    if (!pwdForm.currentPassword || !pwdForm.newPassword) {
      message.warning('请填写当前密码与新密码')
      return
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      message.warning('两次输入的新密码不一致')
      return
    }
    if (pwdForm.newPassword === pwdForm.currentPassword) {
      message.warning('新密码不能与当前密码相同')
      return
    }
    setChangingPwd(true)
    try {
      await api.post('/auth/change-password', { currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword })
      message.success('密码已修改，其他设备上的会话已退出')
      setPwdOpen(false)
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (e: any) {
      message.error(e?.message || '修改密码失败')
    } finally {
      setChangingPwd(false)
    }
  }

  const userMenuItems: any[] = [
    {
      key: 'header',
      label: (
        <div style={{ padding: '4px 0' }}>
          <div style={{ fontWeight: 600 }}>{user?.name}</div>
          <div style={{ fontSize: 12, color: '#8fa4c2' }}>{user?.roleName} · {user?.dept}</div>
        </div>
      ),
      disabled: true
    },
    { type: 'divider' },
    {
      key: 'change-password',
      icon: <LockOutlined />,
      label: '修改密码',
      onClick: () => {
        setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
        setPwdOpen(true)
      }
    },
    { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: logout }
  ]

  return (
    <div className="wb-app-shell">
      <header className="wb-topbar">
        <div className="wb-brand wb-clickable" onClick={() => navigate('/')}>
          <div className="wb-brand-logo">数</div>
          <div>
            <div className="wb-brand-name">数智江海·工业工作台</div>
            <div className="wb-brand-sub">任务单驱动 · 1+1+5+N</div>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            {bootstrap?.tenant?.name || '租户'} · {bootstrap?.tenant?.deploy_mode === 'hybrid' ? '混合边缘部署' : bootstrap?.tenant?.deploy_mode}
          </Tag>
          <Tooltip title="当前版本按账号所属工厂展示；多工厂切换待接入">
            <Select
              size="small"
              value={siteId}
              disabled
              style={{ width: 150 }}
              options={(bootstrap?.sites || [])
                .filter((s: any) => s.type !== '产线')
                .map((s: any) => ({ label: s.name, value: s.id }))}
            />
          </Tooltip>
          <Tooltip title="超级智能体中枢 · 万物皆插件：自然语言创建技能/智能体/应用并挂载、跨系统完成任务">
            <Button size="small" type="primary" icon={<RobotOutlined />} onClick={() => navigate('/hub')}>
              中枢
            </Button>
          </Tooltip>
          <Tooltip title="像 Codex 一样对话：自动识别场景、创建任务单、执行并给出带证据的结论">
            <Button size="small" type="primary" ghost icon={<MessageOutlined />} onClick={() => navigate('/chat')}>
              AI 对话
            </Button>
          </Tooltip>
          <Tooltip title="创建任务单：对象 / 目标 / 约束 / 资源 / 责任与验收">
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => navigate('/tasks/new')}>
              新建任务单
            </Button>
          </Tooltip>
          <Badge count={counts?.approvalsPending || 0} size="small" offset={[-4, 4]}>
            <Button size="small" icon={<CheckSquareOutlined />} onClick={() => navigate('/approvals')}>
              待审批
            </Button>
          </Badge>
          <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
            <div className="wb-flex wb-clickable" style={{ padding: '2px 6px', borderRadius: 8 }}>
              <Avatar size={28} style={{ background: user?.color || '#2A80E9', fontSize: 13 }}>
                {user?.name?.slice(0, 1) || '用'}
              </Avatar>
              <div style={{ lineHeight: 1.2 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.name}</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-3)' }}>{user?.roleName}</div>
              </div>
            </div>
          </Dropdown>
        </div>
      </header>
      <div className="wb-layout">
        <aside className="wb-sider">
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            style={{ background: 'transparent', borderInlineEnd: 'none' }}
            onClick={({ key }) => navigate(key)}
            items={visibleNav.map((n) => ({ key: n.key, icon: n.icon, label: n.label }))}
          />
          <div style={{ marginTop: 16, padding: '10px 10px 4px', borderTop: '1px solid var(--sidebar-border)' }}>
            <div className="wb-subtle" style={{ lineHeight: 1.7 }}>
              模型网关：{bootstrap?.modelProvider === 'openai-compatible' ? 'OpenAI 兼容（外部）' : '本地确定性引擎'}
              <br />
              三条红线：不直控安全联锁 · 无审批不写入 · 不用未授权数据训练
            </div>
          </div>
        </aside>
        <main className="wb-main">
          <Outlet />
        </main>
      </div>
      <Modal
        open={pwdOpen}
        onCancel={() => setPwdOpen(false)}
        onOk={submitPassword}
        confirmLoading={changingPwd}
        okText="确认修改"
        cancelText="取消"
        title="修改登录密码"
        destroyOnClose
      >
        <div className="wb-stack" style={{ gap: 10 }}>
          <div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>当前密码</div>
            <Input.Password value={pwdForm.currentPassword} onChange={(e) => setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))} autoComplete="current-password" />
          </div>
          <div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>新密码（8-128 位，含字母与数字；建议同时包含大小写与特殊字符）</div>
            <Input.Password value={pwdForm.newPassword} onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))} autoComplete="new-password" />
          </div>
          <div>
            <div className="wb-subtle" style={{ marginBottom: 4 }}>确认新密码</div>
            <Input.Password value={pwdForm.confirmPassword} onChange={(e) => setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))} autoComplete="new-password" />
          </div>
        </div>
      </Modal>
    </div>
  )
}
