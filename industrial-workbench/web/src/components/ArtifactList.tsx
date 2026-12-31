import React, { useState } from 'react'
import { Button, Modal, Tag } from 'antd'
import { DownloadOutlined, FileTextOutlined } from '@ant-design/icons'
import ArtifactViewer, { ARTIFACT_TYPE_LABEL } from './ArtifactViewer'
import { StatusTag, formatDateTime } from './common'

export function downloadJson(a: any) {
  const name = `${a.code || 'artifact'}-${(a.title || 'deliverable').slice(0, 24)}.json`
  const blob = new Blob([JSON.stringify(a.content ?? {}, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ArtifactList({ artifacts, emptyText = '暂无交付物' }: { artifacts?: any[]; emptyText?: string }) {
  const [preview, setPreview] = useState<any>(null)
  if (!artifacts || !artifacts.length) return <div className="wb-muted">{emptyText}</div>
  return (
    <>
      <div className="wb-stack" style={{ gap: 8 }}>
        {artifacts.map((a: any) => (
          <div key={a.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' }} className="wb-hover-card">
            <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                  <FileTextOutlined style={{ color: '#2A80E9' }} />
                  <strong style={{ fontSize: 13.5 }}>{a.title}</strong>
                </div>
                <div className="wb-subtle" style={{ marginTop: 3 }}>
                  {a.code} · {ARTIFACT_TYPE_LABEL[a.type] || a.type} · v{a.version || 1} · {formatDateTime(a.createdAt)}
                  {a.signedBy ? ` · 已由 ${a.signedBy} 签署` : ''}
                </div>
              </div>
              <div className="wb-flex" style={{ flexShrink: 0 }}>
                <StatusTag status={a.status} />
              </div>
            </div>
            <div className="wb-flex" style={{ marginTop: 6 }}>
              <Button size="small" type="link" onClick={() => setPreview(a)} style={{ paddingInline: 0 }}>
                预览
              </Button>
              <Button size="small" type="link" icon={<DownloadOutlined />} onClick={() => downloadJson(a)} style={{ paddingInline: 0 }}>
                下载 JSON
              </Button>
              {a.taskCode ? <Tag style={{ marginInlineEnd: 0 }}>任务 {a.taskCode}</Tag> : null}
            </div>
          </div>
        ))}
      </div>
      <Modal open={!!preview} onCancel={() => setPreview(null)} width={900} footer={null} title={preview ? `交付物预览 · ${preview.code}` : ''}>
        {preview ? <ArtifactViewer artifact={preview} /> : null}
      </Modal>
    </>
  )
}
