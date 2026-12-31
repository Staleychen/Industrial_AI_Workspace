import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Input, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ArrowRightOutlined, SafetyCertificateOutlined, ThunderboltOutlined, ApiOutlined, CheckCircleOutlined, LockOutlined, UserOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppDispatch, useAppSelector, setUser, setBootstrap } from '../store'

export default function LoginPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const currentUser = useAppSelector((s) => s.session.user)
  const [selectedId, setSelectedId] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      sessionStorage.removeItem('wb_logging_out')
    } catch {
      // ignore
    }
    api
      .get('/bootstrap')
      .then((b) => dispatch(setBootstrap(b)))
      .catch(() => undefined)
  }, [dispatch])

  if (!bootstrap) return null
  const users = bootstrap.users || []
  const selected = users.find((u: any) => u.id === selectedId) || null

  const enter = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!selected) {
      setError('请先选择登录账号')
      return
    }
    if (!password) {
      setError('请输入登录密码')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await api.post('/auth/login', { userId: selected.id, password })
      dispatch(setUser(res.user))
      try {
        const b = await api.get('/bootstrap')
        dispatch(setBootstrap(b))
      } catch {
        // ignore bootstrap refresh failure; Protected will handle expiry
      }
      message.success(`欢迎，${res.user?.name || selected.name}（${res.user?.roleName || selected.roleName}）`)
      let target = '/'
      try {
        const saved = sessionStorage.getItem('wb_login_redirect')
        if (saved && saved.startsWith('/') && !saved.startsWith('/login')) target = saved
        sessionStorage.removeItem('wb_login_redirect')
      } catch {
        // ignore
      }
      navigate(target, { replace: true })
    } catch (err: any) {
      setPassword('')
      setError(err?.message || '登录失败')
      message.error(err?.message || '登录失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="wb-login-bg">
      <div style={{ maxWidth: 1120, margin: '0 auto' }}>
        <div className="wb-flex" style={{ gap: 12, marginBottom: 18 }}>
          <div className="wb-brand-logo" style={{ width: 44, height: 44, fontSize: 22, borderRadius: 10 }}>
            数
          </div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 750, color: 'var(--openwork-heading-color)' }}>数智江海·工业工作台</div>
            <div className="wb-muted">让每一位员工都有一个懂现场的 AI 助手；让每一次任务都留下可复用的组织资产。</div>
          </div>
        </div>

        <div className="wb-card" style={{ padding: 24 }}>
          <div className="wb-flex-between" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ margin: 0 }}>账号登录</h3>
              <div className="wb-muted" style={{ marginTop: 4 }}>
                工作台按“我的岗位、我的任务、我的待办”组织入口；审批与写操作按角色权限隔离。请选择账号并输入密码登录；登录会话由服务端安全 Cookie 维护。
              </div>
            </div>
            {currentUser && bootstrap?.authenticated ? (
              <Button type="primary" onClick={() => navigate('/')}>
                以 {currentUser.name} 继续 <ArrowRightOutlined />
              </Button>
            ) : null}
          </div>

          <div className="wb-grid wb-grid-4" style={{ marginTop: 16 }}>
            {users.map((u: any) => (
              <div
                key={u.id}
                className="wb-card wb-hover-card wb-clickable"
                style={{ padding: 16, borderColor: selectedId === u.id ? '#2A80E9' : undefined, boxShadow: selectedId === u.id ? '0 0 0 2px rgba(42,128,233,.16)' : undefined }}
                onClick={() => {
                  setSelectedId(u.id)
                  setPassword('')
                  setError('')
                }}
              >
                <div className="wb-flex" style={{ alignItems: 'flex-start' }}>
                  <Avatar size={38} style={{ background: u.color, fontSize: 16 }}>
                    {u.name.slice(0, 1)}
                  </Avatar>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 650 }}>{u.name}</div>
                    <div className="wb-subtle">{u.title} · {u.dept}</div>
                  </div>
                </div>
                <div style={{ marginTop: 10 }}>
                  <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                    {u.roleName}
                  </Tag>
                </div>
                <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8, minHeight: 36 }}>
                  {u.description}
                </div>
                <Button size="small" type={selectedId === u.id ? 'primary' : 'link'} ghost={selectedId === u.id} style={{ paddingLeft: 0 }}>
                  {selectedId === u.id ? '已选择' : '选择账号'} <ArrowRightOutlined />
                </Button>
              </div>
            ))}
          </div>

          <form onSubmit={enter} style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
              <div style={{ minWidth: 220 }}>
                <div className="wb-subtle" style={{ marginBottom: 4 }}>当前账号</div>
                <Input
                  readOnly
                  value={selected ? `${selected.name}（${selected.roleName}）` : ''}
                  placeholder="请在上方选择登录账号"
                  prefix={<UserOutlined />}
                  style={{ width: 280 }}
                />
              </div>
              <div>
                <div className="wb-subtle" style={{ marginBottom: 4 }}>登录密码</div>
                <Input.Password
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入登录密码"
                  prefix={<LockOutlined />}
                  autoComplete="current-password"
                  disabled={!selected || submitting}
                  style={{ width: 300 }}
                />
              </div>
              <Button type="primary" htmlType="submit" loading={submitting} disabled={!selected || !password} icon={<ArrowRightOutlined />}>
                登录工作台
              </Button>
            </div>
            {error ? (
              <div role="alert" style={{ marginTop: 10, color: '#cf1322', fontSize: 13 }}>
                {error}
              </div>
            ) : (
              <div className="wb-subtle" style={{ marginTop: 10, fontSize: 12.5 }}>
                登录失败次数过多将临时锁定；如忘记密码请联系超级管理员重置。
              </div>
            )}
          </form>
        </div>

        <div className="wb-grid wb-grid-3" style={{ marginTop: 16 }}>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>
                <SafetyCertificateOutlined style={{ color: '#2A80E9', marginRight: 6 }} />
                三条红线
              </span>
            </div>
            <div className="wb-stack" style={{ gap: 6 }}>
              {['不让模型直接控制安全联锁、关键设备或危险工艺参数', '不在没有审批与回执的情况下向生产系统写入', '不用未经授权的数据训练或微调模型'].map((t) => (
                <div key={t} className="wb-muted" style={{ fontSize: 13 }}>
                  <CheckCircleOutlined style={{ color: '#3CAD87', marginRight: 6 }} />
                  {t}
                </div>
              ))}
            </div>
          </div>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>
                <ThunderboltOutlined style={{ color: '#F3AD48', marginRight: 6 }} />
                任务单为核心对象
              </span>
            </div>
            <div className="wb-muted" style={{ fontSize: 13 }}>
              对象、目标、约束、资源、责任与验收五字段固定下来，任务才可执行、可审计、可复用；对话只是任务的一种交互形态。
            </div>
          </div>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>
                <ApiOutlined style={{ color: '#3CAD87', marginRight: 6 }} />
                当前运行口径
              </span>
            </div>
            <div className="wb-muted" style={{ fontSize: 13 }}>
              模型调用：{bootstrap.modelProvider === 'openai-compatible' ? 'OpenAI 兼容网关已配置' : '本地确定性引擎（可配置 LLM_BASE_URL 接入外部模型）'}
              <br />
              部署模式：{bootstrap.tenant?.deploy_mode === 'hybrid' ? '混合 / 边缘（控制面内网 + 执行面工厂边缘）' : bootstrap.tenant?.deploy_mode}
              <br />
              租户：{bootstrap.tenant?.name} · 工厂：{bootstrap.sites?.filter((s: any) => s.type !== '产线').map((s: any) => s.name).join(' / ')}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
