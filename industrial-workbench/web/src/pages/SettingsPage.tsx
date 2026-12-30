import React, { useEffect, useState } from 'react'
import { Alert, Button, Input, Select, Table, Tag } from 'antd'
import { message } from '../utils/feedback'
import { ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useAppDispatch, useAppSelector, setBootstrap } from '../store'
import { PageHeader, KeyValue } from '../components/common'

export default function SettingsPage() {
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.session.user)
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const [settings, setSettings] = useState<any[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState('')

  const load = async () => {
    try {
      const [s, b] = await Promise.all([api.get('/settings'), api.get('/bootstrap')])
      setSettings(s.settings || [])
      dispatch(setBootstrap(b))
      const d: Record<string, string> = {}
      ;(s.settings || []).forEach((x: any) => (d[x.key] = x.value))
      setDrafts(d)
    } catch (e: any) {
      message.error(e.message || '加载失败')
    }
  }

  useEffect(() => {
    load()
  }, [])

  const canEdit = ['itot', 'admin'].includes(user?.role || '')
  const save = async (key: string) => {
    setSaving(key)
    try {
      await api.patch(`/settings/${key}`, { value: drafts[key] })
      message.success('配置已保存')
      await load()
    } catch (e: any) {
      message.error(e.message || '保存失败')
    } finally {
      setSaving('')
    }
  }

  const tenant = bootstrap?.tenant || {}
  const sites: any[] = bootstrap?.sites || []
  const users: any[] = bootstrap?.users || []

  return (
    <div className="page-wrap">
      <PageHeader
        title="设置"
        description="租户与部署模式、工厂/产线、用户与角色、平台参数。模型接入可通过环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL 配置 OpenAI 兼容网关；未配置时使用本地确定性引擎。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>
        }
      />

      <div className="wb-grid wb-grid-2" style={{ gap: 16, marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">租户与部署</div>
          <KeyValue label="租户" value={tenant.name} />
          <KeyValue label="版本" value="数智江海·工业工作台 V1.0.0（基于晓伴工作台骨架）" />
          <KeyValue
            label="部署模式"
            value={
              <span>
                {tenant.deploy_mode === 'hybrid' ? '混合 / 边缘' : tenant.deploy_mode}
                <span className="wb-subtle" style={{ marginLeft: 8 }}>
                  控制面与知识库部署企业内网；执行面部署工厂边缘；模型按敏感度选择私有化/受控云
                </span>
              </span>
            }
          />
          <KeyValue label="说明" value={tenant.description} />
          <div className="wb-divider" />
          <div className="wb-grid wb-grid-3" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">任务单</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{bootstrap?.counts?.tasks ?? 0}</div>
            </div>
            <div>
              <div className="wb-subtle">知识资产</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{bootstrap?.counts?.knowledge ?? 0}</div>
            </div>
            <div>
              <div className="wb-subtle">技能 / 智能体</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>
                {bootstrap?.counts?.skills ?? 0} / {bootstrap?.counts?.agents ?? 0}
              </div>
            </div>
            <div>
              <div className="wb-subtle">连接器</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{bootstrap?.counts?.connectors ?? 0}</div>
            </div>
            <div>
              <div className="wb-subtle">模型</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{bootstrap?.counts?.models ?? 0}</div>
            </div>
            <div>
              <div className="wb-subtle">模型调用</div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{bootstrap?.modelProvider === 'openai-compatible' ? '外部网关' : '本地引擎'}</div>
            </div>
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">平台参数（IT/OT 与数据团队、超级管理员可修改）</div>
          {!canEdit ? <Alert type="info" showIcon style={{ marginBottom: 10 }} message={<span style={{ fontSize: 12.5 }}>当前身份为 {user?.roleName}，参数为只读。切换为“周启航（IT/OT）”或“超级管理员”可编辑。</span>} /> : null}
          {settings.map((s) => (
            <div key={s.key} style={{ marginBottom: 10 }}>
              <div className="wb-flex-between">
                <strong style={{ fontSize: 13 }}>{s.key}</strong>
                <span className="wb-subtle">{s.description}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <Input value={drafts[s.key] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [s.key]: e.target.value }))} disabled={!canEdit} />
                <Button type="primary" size="small" loading={saving === s.key} disabled={!canEdit || drafts[s.key] === s.value} onClick={() => save(s.key)}>
                  保存
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16, marginBottom: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">工厂与产线</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={sites}
            columns={[
              { title: '名称', dataIndex: 'name' },
              { title: '类型', dataIndex: 'type', width: 90 },
              { title: '上级', dataIndex: 'parentId', width: 90, render: (v: string) => v || '-' },
              { title: '说明', dataIndex: 'description' }
            ]}
          />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">用户与角色（七类核心用户 + 超级管理员）</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={users}
            columns={[
              { title: '姓名', dataIndex: 'name', width: 76 },
              { title: '岗位角色', dataIndex: 'roleName', width: 160, render: (v: string) => <Tag color="blue" style={{ marginInlineEnd: 0 }}>{v}</Tag> },
              { title: '部门 / 职务', render: (_: any, u: any) => `${u.dept} · ${u.title}` },
              { title: '描述', dataIndex: 'description', render: (v: string) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{v}</span> }
            ]}
          />
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">模型接入与扩展</div>
        <div className="wb-muted" style={{ fontSize: 13, lineHeight: 1.9 }}>
          1. 本地默认：确定性与模板引擎完成计算、检索、编排与报告，模型面仅做解释层；执行轨迹标注 provider=local。
          <br />
          2. 外部模型：设置环境变量 <span className="wb-mono">LLM_BASE_URL</span>（OpenAI 兼容地址）、<span className="wb-mono">LLM_API_KEY</span>、<span className="wb-mono">LLM_MODEL</span> 后重启后端，任务执行将追加模型增强解释，执行轨迹标注 provider=openai-compatible。
          <br />
          3. 私有化/边缘：在模型网关中注册厂内私有模型（数据等级 敏感/机密），按场景与数据分级路由，保证机密数据不出厂。
          <br />
          4. 工业连接：连接器按 REST / OpenAPI / SQL / OPC UA / MQTT+Sparkplug B 接入；受控写仅在审批通过后执行并返回回执。
        </div>
      </div>
    </div>
  )
}
