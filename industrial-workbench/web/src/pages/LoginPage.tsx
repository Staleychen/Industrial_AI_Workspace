import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ArrowRightOutlined, SafetyCertificateOutlined, ThunderboltOutlined, ApiOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { api, setStoredUserId } from '../api/client'
import { useAppDispatch, useAppSelector, setUser } from '../store'

export default function LoginPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const currentUser = useAppSelector((s) => s.session.user)
  const [loadingId, setLoadingId] = useState('')

  const enter = async (u: any) => {
    setLoadingId(u.id)
    try {
      setStoredUserId(u.id)
      dispatch(setUser(u))
      await api.post('/session/switch', { userId: u.id })
      message.success(`欢迎，${u.name}（${u.roleName}）`)
      navigate('/')
    } catch (e: any) {
      message.error(e.message || '登录失败')
    } finally {
      setLoadingId('')
    }
  }

  if (!bootstrap) return null
  const users = bootstrap.users || []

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
              <h3 style={{ margin: 0 }}>选择岗位身份进入工作台</h3>
              <div className="wb-muted" style={{ marginTop: 4 }}>
                工作台按“我的岗位、我的任务、我的待办”组织入口；审批与写操作按角色权限隔离。支持七类核心用户与超级管理员账号；演示环境免密选择身份。
              </div>
            </div>
            {currentUser ? (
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
                style={{ padding: 16, borderColor: currentUser?.id === u.id ? '#aac6ec' : undefined }}
                onClick={() => enter(u)}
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
                <Button size="small" type="link" loading={loadingId === u.id} style={{ paddingLeft: 0 }}>
                  以该身份进入 <ArrowRightOutlined />
                </Button>
              </div>
            ))}
          </div>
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
