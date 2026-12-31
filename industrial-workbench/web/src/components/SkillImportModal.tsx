import React, { useEffect, useRef, useState } from 'react'
import { Alert, Button, Checkbox, Modal, Tag } from 'antd'
import { message } from '../utils/feedback'
import { FileTextOutlined, InboxOutlined, UploadOutlined } from '@ant-design/icons'
import { api } from '../api/client'

const SAMPLE = `---
name: bearing-lubrication-check
description: "轴承润滑检查技能包：核对油位、油脂牌号、补加周期与油液化验，生成润滑检查清单与补加建议。"
author: 设备动力部
version: v1.0.0
---

# 轴承润滑检查

> 用法示例：检查 M-101 主轴承润滑状态 | 核对润滑脂牌号与补加周期

## 能力范围

- 读取设备档案、点检记录、备件库存、油液化验与维保计划
- 核对油脂牌号、补加周期与库存是否满足要求
- 输出润滑检查清单与补加建议（涉及领料走审批）

## 输入契约

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| equipmentCode | 是 | 设备编码，如 M-101 |
| focus | 否 | 关注项（油位/油脂牌号/周期/水分） |

## 输出契约

- 润滑检查清单（油位、油脂牌号、补加周期、油液化验水分与铁谱）
- 补加建议与备件领用草案（进入审批）

## 确定性校验（验收规则）

1. 油液水分、铁谱、库存与周期必须来自 LIMS / CMMS / ERP 工具返回数据，不得编造。
2. 每条建议标注设备、数据来源与人工复核点。
3. 备件领用与工单写入必须经审批后执行。

## 回滚

- 审批前可撤回；领料/工单失败按幂等键核实，不重复提交。
`

export default function SkillImportModal({
  open,
  onClose,
  onImported
}: {
  open: boolean
  onClose: () => void
  onImported?: (skill: any) => void
}) {
  const [content, setContent] = useState('')
  const [filename, setFilename] = useState('')
  const [publish, setPublish] = useState(false)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const fileSeqRef = useRef(0)

  useEffect(() => {
    if (!open) return
    fileSeqRef.current += 1
    setContent('')
    setFilename('')
    setPublish(false)
    setLoading(false)
  }, [open])

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const input = e.target
    if (!file) return
    input.value = ''
    const seq = ++fileSeqRef.current
    if (!/\.(md|markdown|txt|json)$/i.test(file.name)) {
      setContent('')
      setFilename('')
      message.warning('仅支持 .md / .markdown / .txt / .json 文本技能文件')
      return
    }
    if (file.size > 512 * 1024) {
      setContent('')
      setFilename('')
      message.warning('文件过大（>512KB），请精简后再导入')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (seq !== fileSeqRef.current) return
      setContent(String(reader.result || ''))
      setFilename(file.name)
      message.success(`已读取 ${file.name}，请确认内容后点击「导入技能」`)
    }
    reader.onerror = () => {
      if (seq === fileSeqRef.current) message.error('文件读取失败')
    }
    reader.readAsText(file, 'utf-8')
  }

  const submit = async () => {
    if (loading) return
    if (!content.trim()) {
      message.warning('请粘贴 SKILL.md 内容或选择技能文件')
      return
    }
    setLoading(true)
    try {
      const res = await api.post('/skills/import', { content, filename: filename || 'SKILL.md', publish })
      message.success(publish ? `已导入并上架「${res.skill.name}」` : `已导入「${res.skill.name}」，当前为未上架状态，可在技能卡片上点击「上架」`)
      onImported?.(res.skill)
      onClose()
    } catch (e: any) {
      message.error(e?.message || '导入技能失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={820}
      title={<span className="wb-flex" style={{ gap: 8 }}><InboxOutlined style={{ color: '#2A80E9' }} /> 导入技能包（SKILL.md / JSON）</span>}
      footer={[
        <Button key="sample" onClick={() => { setContent(SAMPLE); setFilename('bearing-lubrication-check.SKILL.md') }} style={{ float: 'left' }}>填入示例 SKILL.md</Button>,
        <Button key="cancel" onClick={onClose}>取消</Button>,
        <Button key="ok" type="primary" icon={<UploadOutlined />} loading={loading} disabled={loading} onClick={submit}>导入技能</Button>
      ]}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 10 }}
        message={<span style={{ fontSize: 12.5 }}>支持两种格式：<b>SKILL.md</b>（YAML front-matter：name / description / author / version + Markdown 正文，与晓伴技能包同构）或 <b>JSON</b> 技能定义。导入后默认为「未上架」，可在技能中心核对后点击「上架」；也可勾选“导入后立即上架”。</span>}
      />
      <div className="wb-flex" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
        <input ref={fileRef} type="file" accept=".md,.markdown,.txt,.json" style={{ display: 'none' }} onChange={onFile} />
        <Button icon={<FileTextOutlined />} onClick={() => fileRef.current?.click()}>选择本地 SKILL.md 文件</Button>
        <span className="wb-subtle">{filename ? `已选择：${filename}` : '或直接在下方粘贴 SKILL.md / JSON 内容'}</span>
        {filename ? <Tag color="blue" style={{ marginInlineEnd: 0 }}>{filename}</Tag> : null}
      </div>
      <textarea
        className="wb-mono"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="粘贴 SKILL.md（含 --- front-matter ---）或 JSON 技能定义…"
        style={{ width: '100%', minHeight: 320, maxHeight: 460, padding: 10, borderRadius: 8, border: '1px solid var(--border)', background: '#fbfdff', fontSize: 12, lineHeight: 1.6, resize: 'vertical', outline: 'none' }}
      />
      <div className="wb-flex-between" style={{ marginTop: 8 }}>
        <Checkbox checked={publish} onChange={(e) => setPublish(e.target.checked)}>导入后立即上架</Checkbox>
        <span className="wb-subtle">导入技能将记录来源「导入」与审计（skill.import）</span>
      </div>
    </Modal>
  )
}
