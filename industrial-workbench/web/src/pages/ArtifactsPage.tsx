import React, { useState } from 'react'
import { Button, Input, Modal, Select, Table, Tag } from 'antd'
import { message } from '../utils/feedback'
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import { useLoader } from '../api/hooks'
import { PageHeader, Loading, ErrorBox, StatCard, StatusTag, formatDateTime } from '../components/common'
import ArtifactViewer, { ARTIFACT_TYPE_LABEL } from '../components/ArtifactViewer'
import { downloadJson } from '../components/ArtifactList'

const TYPE_OPTIONS = Object.entries(ARTIFACT_TYPE_LABEL).map(([value, label]) => ({ value, label }))

export default function ArtifactsPage() {
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useLoader('/artifacts', { type: type || undefined, status: status || undefined, q: q || undefined })
  const [preview, setPreview] = useState<any>(null)

  const list: any[] = data?.artifacts || []
  const allCount = list.length

  if (loading && !data) return <Loading />

  const act = async (a: any, action: 'sign' | 'archive') => {
    try {
      await api.post(`/artifacts/${a.id}/${action}`, {})
      message.success(action === 'sign' ? '已签署' : '已归档')
      reload()
      if (preview?.id === a.id) {
        const res = await api.get(`/artifacts/${a.id}`)
        setPreview(res.artifact)
      }
    } catch (e: any) {
      message.error(e.message || '操作失败')
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="交付中心"
        description="交付物是工作台价值的“最后一厘米”：可直接进入业务流程的 8D 报告、诊断报告、点检/交接班记录、SOP 操作卡、质量看板、工单草案与考核结果。支持预览、签署、归档、下载与版本追踪。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={reload}>
            刷新
          </Button>
        }
      />

      <div className="wb-grid wb-grid-4" style={{ marginBottom: 16 }}>
        <StatCard title="交付物" value={allCount} suffix="份" hint="当前筛选结果" />
        <StatCard title="待签署 / 待确认" value={list.filter((a) => ['待签署', '待确认', '待审批'].includes(a.status)).length} suffix="份" color="#F3AD48" hint="必须人工确认" />
        <StatCard title="已签署 / 已下发" value={list.filter((a) => ['已签署', '已下发', '已通过'].includes(a.status)).length} suffix="份" color="#3CAD87" />
        <StatCard title="已归档" value={list.filter((a) => a.archived).length} suffix="份" color="#7C5CFC" />
      </div>

      <div className="wb-card" style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', padding: '12px 14px' }}>
        <Select style={{ width: 190 }} value={type || undefined} allowClear placeholder="全部交付物类型" onChange={(v) => setType(v || '')} options={TYPE_OPTIONS} />
        <Select
          style={{ width: 140 }}
          value={status || undefined}
          allowClear
          placeholder="全部状态"
          onChange={(v) => setStatus(v || '')}
          options={['已生成', '待签署', '待确认', '待审批', '已签署', '已下发', '已归档', '已通过'].map((s) => ({ value: s, label: s }))}
        />
        <Input.Search allowClear placeholder="搜索标题 / 编号" style={{ width: 240 }} onSearch={(v) => setQ(v)} />
        {data?.types?.length ? (
          <div className="wb-flex" style={{ marginLeft: 'auto', flexWrap: 'wrap' }}>
            {(data.types as any[]).slice(0, 6).map((t) => (
              <Tag key={t.type}>{ARTIFACT_TYPE_LABEL[t.type] || t.type} {t.count}</Tag>
            ))}
          </div>
        ) : null}
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : null}

      <div className="wb-card">
        <Table
          size="small"
          rowKey="id"
          dataSource={list}
          loading={loading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          columns={[
            { title: '交付物', render: (_: any, a: any) => <div><strong style={{ fontSize: 13 }}>{a.title}</strong><div className="wb-subtle">{a.code} · v{a.version || 1}</div></div> },
            { title: '类型', dataIndex: 'type', width: 130, render: (v: string) => <Tag color="blue" style={{ marginInlineEnd: 0 }}>{ARTIFACT_TYPE_LABEL[v] || v}</Tag> },
            { title: '状态', dataIndex: 'status', width: 90, render: (v: string) => <StatusTag status={v} /> },
            { title: '关联任务', dataIndex: 'taskCode', width: 130, render: (v: string) => v || '-' },
            { title: '签署人', dataIndex: 'signedBy', width: 86, render: (v: string) => v || '-' },
            { title: '创建时间', dataIndex: 'createdAt', width: 132, render: (v: string) => formatDateTime(v) },
            {
              title: '操作',
              width: 250,
              render: (_: any, a: any) => (
                <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                  <Button size="small" type="link" onClick={() => setPreview(a)} style={{ paddingInline: 4 }}>
                    预览
                  </Button>
                  <Button size="small" type="link" icon={<DownloadOutlined />} onClick={() => downloadJson(a)} style={{ paddingInline: 4 }}>
                    下载
                  </Button>
                  {['待签署', '待确认', '待审批', '已生成'].includes(a.status) && !a.signedBy ? (
                    <Button size="small" type="link" onClick={() => act(a, 'sign')} style={{ paddingInline: 4 }}>
                      签署
                    </Button>
                  ) : null}
                  {!a.archived ? (
                    <Button size="small" type="link" onClick={() => act(a, 'archive')} style={{ paddingInline: 4 }}>
                      归档
                    </Button>
                  ) : null}
                </div>
              )
            }
          ]}
        />
      </div>

      <Modal
        open={!!preview}
        onCancel={() => setPreview(null)}
        width={900}
        title={preview ? `交付物预览 · ${preview.code}` : ''}
        footer={
          preview
            ? [
                <Button key="download" icon={<DownloadOutlined />} onClick={() => downloadJson(preview)}>
                  下载 JSON
                </Button>,
                ['待签署', '待确认', '待审批', '已生成'].includes(preview.status) && !preview.signedBy ? (
                  <Button key="sign" type="primary" onClick={() => act(preview, 'sign')}>
                    签署
                  </Button>
                ) : null,
                !preview.archived ? (
                  <Button key="archive" onClick={() => act(preview, 'archive')}>
                    归档
                  </Button>
                ) : null,
                <Button key="close" onClick={() => setPreview(null)}>
                  关闭
                </Button>
              ].filter(Boolean)
            : null
        }
      >
        {preview ? <ArtifactViewer artifact={preview} /> : null}
      </Modal>
    </div>
  )
}
