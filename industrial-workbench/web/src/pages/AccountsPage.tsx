import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, Button, Input, Modal, Popconfirm, Select, Table, Tag } from 'antd'
import { message } from '../utils/feedback'
import { CheckCircleOutlined, EditOutlined, PlusOutlined, ReloadOutlined, StopOutlined, TeamOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppDispatch, useAppSelector, setBootstrap } from '../store'
import { PageHeader, StatCard, formatDateTime, Loading } from '../components/common'

const FALLBACK_ROLES = [
  { key: 'admin', name: '超级管理员' },
  { key: 'operator', name: '一线操作工 / 班组长' },
  { key: 'process', name: '工艺工程师' },
  { key: 'equipment', name: '设备工程师' },
  { key: 'quality', name: '质量工程师' },
  { key: 'planning', name: '计划 / 供应链' },
  { key: 'manager', name: '厂长 / 经营层' },
  { key: 'itot', name: 'IT / OT / 数据团队' }
]

const COLORS = ['#2A80E9', '#7C5CFC', '#13A8A8', '#3CAD87', '#F3AD48', '#E45757', '#26A69A', '#8C6E4B', '#5C6370', '#111827']

function roleTagColor(role: string) {
  if (role === 'admin') return 'purple'
  if (role === 'manager') return 'gold'
  if (role === 'itot') return 'default'
  return 'blue'
}

export default function AccountsPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.session.user)
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const isAdmin = user?.role === 'admin'
  const roles = (bootstrap?.roles?.length ? bootstrap.roles : FALLBACK_ROLES) as any[]

  const [users, setUsers] = useState<any[]>([])
  const [stats, setStats] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [actioning, setActioning] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<any>({ id: '', name: '', role: 'operator', title: '', dept: '', description: '', color: '#2A80E9', status: '启用', password: '' })

  const refreshBootstrap = async () => {
    try {
      const b = await api.get('/bootstrap')
      dispatch(setBootstrap(b))
    } catch {
      // ignore
    }
  }

  const load = async () => {
    if (!isAdmin) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await api.get('/admin/users')
      setUsers(res.users || [])
      setStats(res.stats || {})
    } catch (e: any) {
      setError(e.message || '加载账号失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [isAdmin])

  if (!isAdmin) {
    return (
      <div className="page-wrap">
        <PageHeader title="账号管理" description="超级管理员用于账号与角色管理，并拥有平台全部权限。" />
        <Alert
          type="warning"
          showIcon
          message={
            <span style={{ fontSize: 13 }}>
              当前登录账号为「{user?.name || '-'}（{user?.roleName || '-'}）」，仅超级管理员可访问账号管理。请切换为“超级管理员”账号后使用。
            </span>
          }
          action={<Button type="primary" size="small" onClick={() => navigate('/')}>返回工作台</Button>}
        />
      </div>
    )
  }

  const filtered = users.filter((u) => !q || `${u.id} ${u.name} ${u.roleName} ${u.dept} ${u.title} ${u.description}`.toLowerCase().includes(q.toLowerCase()))

  const openCreate = () => {
    setEditing(null)
    setForm({ id: '', name: '', role: 'operator', title: '', dept: '', description: '', color: '#2A80E9', status: '启用', password: '' })
    setModalOpen(true)
  }

  const openEdit = (u: any) => {
    setEditing(u)
    setForm({ id: u.id, name: u.name, role: u.role, title: u.title || '', dept: u.dept || '', description: u.description || '', color: u.color || '#2A80E9', status: u.status || '启用', password: '' })
    setModalOpen(true)
  }

  const submit = async () => {
    if (!String(form.name || '').trim()) {
      message.warning('请填写姓名')
      return
    }
    if (!editing && !String(form.password || '')) {
      message.warning('请为新账号设置初始密码')
      return
    }
    if (form.password && !editing && form.id === '') {
      // 交给后端做完整密码策略校验
    }
    setSaving(true)
    try {
      if (editing) {
        const payload: any = {
          name: form.name, role: form.role, title: form.title, dept: form.dept, description: form.description, color: form.color, status: form.status
        }
        if (form.password && editing.id !== user?.id) payload.password = form.password
        await api.patch(`/admin/users/${editing.id}`, payload)
        message.success(form.password && editing.id !== user?.id ? `账号「${form.name}」已更新并重置密码` : `账号「${form.name}」已更新`)
      } else {
        const res = await api.post('/admin/users', {
          id: form.id || undefined, name: form.name, role: form.role, title: form.title, dept: form.dept, description: form.description, color: form.color, password: form.password
        })
        message.success(`账号「${res.user.name}」已创建，首次登录请使用设置的初始密码`)
      }
      setModalOpen(false)
      await load()
      await refreshBootstrap()
    } catch (e: any) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (u: any) => {
    const next = u.status === '停用' ? '启用' : '停用'
    setActioning(u.id)
    try {
      await api.patch(`/admin/users/${u.id}`, { status: next })
      message.success(next === '停用' ? `账号「${u.name}」已停用` : `账号「${u.name}」已启用`)
      await load()
      await refreshBootstrap()
    } catch (e: any) {
      message.error(e?.message || '操作失败')
    } finally {
      setActioning('')
    }
  }

  const activeAdminCount = users.filter((u) => u.role === 'admin' && u.status !== '停用').length

  return (
    <div className="page-wrap">
      <PageHeader
        title="账号管理"
        description="超级管理员专用：管理平台账号的新增、编辑、角色调整与启用/停用。账号变更即时生效并写入审计日志；超级管理员拥有平台全部权限（仍遵循审批、审计与三条红线）。"
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增账号</Button>
            <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
          </div>
        }
      />

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="账号总数" value={stats.total ?? users.length} suffix="个" icon={<TeamOutlined />} hint={`覆盖 ${stats.roleCount ?? '多'} 类角色`} />
        <StatCard title="启用中" value={stats.enabled ?? 0} suffix="个" color="#3CAD87" hint="可在登录页选择进入" />
        <StatCard title="已停用" value={stats.disabled ?? 0} suffix="个" color="#8fa4c2" hint="停用后不可登录、接口拒绝" />
        <StatCard title="启用超级管理员" value={stats.admins ?? 0} suffix="个" color="#7C5CFC" hint="至少保留 1 个；账号管理与全部权限" />
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          <span style={{ fontSize: 12.5 }}>
            超级管理员拥有全部模块与审批权限，并可管理账号；系统保护：不能停用当前登录账号、必须至少保留一个启用的超级管理员账号。所有账号变更写入哈希链审计（account.create / account.update）。
          </span>
        }
      />

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px' }}>
        <Input.Search allowClear placeholder="搜索账号 / 姓名 / 角色 / 部门" style={{ width: 300 }} onSearch={(v) => setQ(v)} onChange={(e) => { if (!e.target.value) setQ('') }} />
        <span className="wb-subtle">当前登录：{user?.name}（{user?.roleName}）· 共 {filtered.length} 个账号</span>
      </div>

      {error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} /> : null}
      {loading && !users.length ? (
        <Loading text="正在加载账号列表…" />
      ) : (
        <div className="wb-card" style={{ padding: 0 }}>
          <Table
            size="small"
            rowKey="id"
            loading={loading}
            dataSource={filtered}
            pagination={{ pageSize: 10, showSizeChanger: false, showTotal: (t) => `共 ${t} 个账号` }}
            scroll={{ x: 'max-content' }}
            columns={[
              { title: '账号 ID', dataIndex: 'id', width: 140, render: (v: string) => <span className="wb-mono" style={{ fontWeight: 600 }}>{v}</span> },
              {
                title: '姓名 / 岗位',
                width: 220,
                render: (_: any, u: any) => (
                  <div className="wb-flex" style={{ alignItems: 'flex-start' }}>
                    <Avatar size={32} style={{ background: u.color || '#2A80E9' }}>{String(u.name || '?').slice(0, 1)}</Avatar>
                    <div>
                      <div style={{ fontWeight: 600 }}>{u.name} {u.id === user?.id ? <Tag color="blue" style={{ marginInlineStart: 4, marginInlineEnd: 0 }}>当前登录</Tag> : null}</div>
                      <div className="wb-subtle">{u.title || '-'}{u.dept ? ` · ${u.dept}` : ''}</div>
                    </div>
                  </div>
                )
              },
              { title: '角色', dataIndex: 'roleName', width: 170, render: (v: string, u: any) => <Tag color={roleTagColor(u.role)} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
              {
                title: '权限范围',
                width: 150,
                render: (_: any, u: any) => (u.role === 'admin' ? <Tag color="purple" style={{ marginInlineEnd: 0 }}>全部权限 *</Tag> : <span className="wb-subtle">{(u.permissions || []).length} 项模块权限</span>)
              },
              { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => <Tag color={v === '停用' ? 'default' : 'green'} style={{ marginInlineEnd: 0 }}>{v === '停用' ? '已停用' : '启用中'}</Tag> },
              { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v: string) => <span className="wb-subtle">{formatDateTime(v)}</span> },
              {
                title: '操作',
                width: 170,
                fixed: 'right' as const,
                render: (_: any, u: any) => {
                  const isSelf = u.id === user?.id
                  const lastAdmin = u.role === 'admin' && u.status !== '停用' && activeAdminCount <= 1
                  return (
                    <div className="wb-flex">
                      <Button size="small" type="link" icon={<EditOutlined />} onClick={() => openEdit(u)}>编辑</Button>
                      {u.status === '停用' ? (
                        <Button size="small" type="link" icon={<CheckCircleOutlined />} loading={actioning === u.id} onClick={() => toggleStatus(u)}>启用</Button>
                      ) : (
                        <Popconfirm
                          title={`停用账号「${u.name}」？`}
                          description="停用后该账号将无法登录，API 请求将被拒绝；可随时重新启用。"
                          okText="停用"
                          cancelText="取消"
                          disabled={isSelf || lastAdmin}
                          onConfirm={() => toggleStatus(u)}
                        >
                          <Button
                            size="small"
                            type="link"
                            danger
                            icon={<StopOutlined />}
                            loading={actioning === u.id}
                            disabled={isSelf || lastAdmin}
                            title={isSelf ? '不能停用当前登录账号' : lastAdmin ? '至少保留一个启用的超级管理员' : undefined}
                          >
                            停用
                          </Button>
                        </Popconfirm>
                      )}
                    </div>
                  )
                }
              }
            ]}
          />
        </div>
      )}

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        title={editing ? `编辑账号 · ${editing.id}` : '新增账号'}
        okText={editing ? '保存修改' : '创建账号'}
        cancelText="取消"
        confirmLoading={saving}
        onOk={submit}
        width={600}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={<span style={{ fontSize: 12.5 }}>角色决定默认模块权限：超级管理员为全部权限（*），其他角色按默认权限集授予；密码需满足长度≥8且包含字母与数字。停用/改角色/重置密码后该账号现有会话立即失效。</span>}
        />
        <div className="wb-stack" style={{ gap: 10 }}>
          <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">账号 ID{editing ? '（不可修改）' : '（可选，留空自动生成）'}</div>
              <Input
                value={form.id}
                disabled={!!editing}
                placeholder="如 u_planner2（小写字母开头，3-30 位）"
                onChange={(e) => setForm((f: any) => ({ ...f, id: e.target.value }))}
              />
            </div>
            <div>
              <div className="wb-subtle">姓名</div>
              <Input value={form.name} placeholder="账号显示姓名" onChange={(e) => setForm((f: any) => ({ ...f, name: e.target.value }))} />
            </div>
          </div>
          {editing?.id === user?.id ? (
            <Alert type="info" showIcon message={<span style={{ fontSize: 12.5 }}>修改本人密码请使用右上角用户菜单中的「修改密码」，以校验当前密码并保留当前会话。</span>} />
          ) : (
            <div>
              <div className="wb-subtle">{editing ? '重置密码（可选，留空表示不修改；重置后该账号所有会话失效）' : '初始密码（必填，8-128 位且包含字母与数字）'}</div>
              <Input.Password
                value={form.password || ''}
                placeholder={editing ? '留空则不修改密码' : '设置初始登录密码'}
                autoComplete="new-password"
                onChange={(e) => setForm((f: any) => ({ ...f, password: e.target.value }))}
              />
            </div>
          )}
          <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">角色</div>
              <Select
                style={{ width: '100%' }}
                value={form.role}
                onChange={(v) => setForm((f: any) => ({ ...f, role: v }))}
                options={roles.map((r: any) => ({ value: r.key, label: r.name }))}
              />
            </div>
            {editing ? (
              <div>
                <div className="wb-subtle">账号状态</div>
                <Select
                  style={{ width: '100%' }}
                  value={form.status}
                  onChange={(v) => setForm((f: any) => ({ ...f, status: v }))}
                  options={[{ value: '启用', label: '启用' }, { value: '停用', label: '停用' }]}
                />
              </div>
            ) : (
              <div>
                <div className="wb-subtle">头像颜色</div>
                <div className="wb-flex" style={{ gap: 5, flexWrap: 'wrap', marginTop: 5 }}>
                  {COLORS.map((c) => (
                    <span
                      key={c}
                      onClick={() => setForm((f: any) => ({ ...f, color: c }))}
                      style={{ width: 20, height: 20, borderRadius: 6, background: c, cursor: 'pointer', outline: form.color === c ? '2px solid #1f2a3d' : 'none', outlineOffset: 1 }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="wb-grid wb-grid-2" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">岗位 / 职务</div>
              <Input value={form.title} placeholder="如 计划主管" onChange={(e) => setForm((f: any) => ({ ...f, title: e.target.value }))} />
            </div>
            <div>
              <div className="wb-subtle">部门</div>
              <Input value={form.dept} placeholder="如 计划物流部" onChange={(e) => setForm((f: any) => ({ ...f, dept: e.target.value }))} />
            </div>
          </div>
          <div>
            <div className="wb-subtle">账号说明</div>
            <Input.TextArea value={form.description} autoSize={{ minRows: 2, maxRows: 4 }} placeholder="职责说明（显示在登录页账号卡片中）" onChange={(e) => setForm((f: any) => ({ ...f, description: e.target.value }))} />
          </div>
        </div>
      </Modal>
    </div>
  )
}
