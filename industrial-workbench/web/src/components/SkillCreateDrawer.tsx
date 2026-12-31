import React, { useEffect, useRef, useState } from 'react'
import { Alert, Button, Drawer, Input, Select, Spin, Tag } from 'antd'
import { message } from '../utils/feedback'
import { AppstoreAddOutlined, RobotOutlined, SendOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { api } from '../api/client'
import MarkdownView from './MarkdownView'

const GREETING =
  '你好！我是技能创建助手。描述你想要的技能包（用途、适用对象、输入输出、依赖哪些系统或知识、验收要求、Owner 等），我会生成符合晓伴技能包规范的 SKILL.md 草稿（YAML front-matter + 能力范围 / 输入契约 / 输出契约 / 验收规则 / 回滚），并实时显示在右侧。你可以多轮调整，确认后保存为草稿或直接上架。'

const STARTERS = [
  '创建一个设备润滑管理技能：检查 M-101 等设备的油位、油脂牌号与补加周期，读取油液化验与备件库存，输出润滑检查清单与补加建议，验收要求引用 LIMS 与 CMMS 数据',
  '创建一个能耗异常排查技能：读取 TSDB 分区域能耗、SCADA 设备、MES 产量与 ERP 成本，识别异常用电并给出节能措施',
  '创建一个来料检验放行辅助技能：读取 QMS 检验单、LIMS 检测与 WMS 待检库存，给出放行 / 复检建议，质量放行仍需人工签署'
]

const CATEGORIES = ['设备', '质量', '工艺', '生产', '安全', '能耗', '供应链', '研发', '通用']
const LEVELS = [
  { value: 'L1', label: 'L1 辅助' },
  { value: 'L2', label: 'L2 分析' },
  { value: 'L3', label: 'L3 闭环（受控）' }
]

export default function SkillCreateDrawer({
  open,
  onClose,
  onCreated
}: {
  open: boolean
  onClose: () => void
  onCreated?: (skill: any) => void
}) {
  const [messages, setMessages] = useState<any[]>([{ id: 'greeting', role: 'assistant', content: GREETING, greeting: true }])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState<any>(null)
  const [providerInfo, setProviderInfo] = useState('')
  const [saving, setSaving] = useState<'draft' | 'publish' | ''>('')
  const [preview, setPreview] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const sessionTokenRef = useRef(0)

  useEffect(() => {
    sessionTokenRef.current += 1
    if (!open) return
    setSending(false)
    setSaving('')
    setMessages([{ id: 'greeting', role: 'assistant', content: GREETING, greeting: true }])
    setInput('')
    setDraft(null)
    setProviderInfo('')
    setPreview(false)
  }, [open])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, sending])

  const send = async (textOverride?: string) => {
    const text = String(textOverride ?? input).trim()
    if (!text || sending) return
    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text }
    const nextMessages = [...messages, userMsg]
    setMessages(nextMessages)
    setInput('')
    setSending(true)
    const token = sessionTokenRef.current
    try {
      const payloadMessages = nextMessages.filter((m) => !m.greeting && !m.error).map((m) => ({ role: m.role, content: m.content }))
      const res = await api.post('/skills/draft', { messages: payloadMessages, current: draft })
      if (token !== sessionTokenRef.current) return
      setDraft(res.draft)
      setProviderInfo(`${res.provider === 'local' ? '本地模板' : 'DeepSeek'}${res.usedFallback ? '（模型不可用，已本地生成）' : ''} · ${res.model || '-'}`)
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: res.reply || '已更新技能包草稿。' }])
    } catch (e: any) {
      if (token !== sessionTokenRef.current) return
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: `生成草稿失败：${e?.message || e}`, error: true }])
      message.error(e?.message || '生成技能草稿失败')
    } finally {
      if (token === sessionTokenRef.current) setSending(false)
    }
  }

  const setField = (key: string, value: any) => setDraft((d: any) => ({ ...d, [key]: value }))

  const save = async (publish: boolean) => {
    if (!draft || saving) return
    if (!String(draft.name || '').trim()) {
      message.warning('请先填写技能名称')
      return
    }
    const token = sessionTokenRef.current
    setSaving(publish ? 'publish' : 'draft')
    try {
      const res = await api.post('/skills', { ...draft, status: publish ? '已上架' : '未上架', source: '对话创建' })
      if (token !== sessionTokenRef.current) return
      message.success(publish ? `技能「${res.skill.name}」已保存并上架` : `技能「${res.skill.name}」已保存为草稿，可在技能中心点击「上架」`)
      onCreated?.(res.skill)
      onClose()
    } catch (e: any) {
      if (token === sessionTokenRef.current) message.error(e?.message || '保存技能失败')
    } finally {
      if (token === sessionTokenRef.current) setSaving('')
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={1120}
      title={
        <span className="wb-flex" style={{ gap: 8 }}>
          <AppstoreAddOutlined style={{ color: '#7C5CFC' }} />
          <span>对话创建技能（生成 SKILL.md 技能包）</span>
        </span>
      }
    >
      <div className="studio-grid">
        <div className="wb-card studio-col" style={{ padding: 12 }}>
          <div className="wb-flex-between" style={{ marginBottom: 8 }}>
            <b style={{ fontSize: 13.5 }}><RobotOutlined style={{ color: '#7C5CFC' }} /> 对话设计技能包</b>
            <span className="wb-subtle">与晓伴 SKILL.md 技能包格式同构</span>
          </div>
          <div className="studio-chat" ref={scrollRef}>
            {messages.map((m) => (
              <div key={m.id} className={`studio-msg ${m.role === 'user' ? 'user' : 'assistant'}`}>
                {m.role === 'assistant' ? <div className="studio-msg-avatar" style={{ background: '#7C5CFC' }}><RobotOutlined /></div> : null}
                <div className={`studio-bubble ${m.error ? 'error' : ''}`}>
                  {m.role === 'assistant' ? <MarkdownView content={m.content} /> : m.content}
                </div>
              </div>
            ))}
            {sending ? (
              <div className="studio-msg assistant">
                <div className="studio-msg-avatar" style={{ background: '#7C5CFC' }}><RobotOutlined /></div>
                <div className="studio-bubble"><Spin size="small" /> 正在理解你的需求并生成 SKILL.md 草稿…</div>
              </div>
            ) : null}
          </div>
          <div className="wb-flex" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {STARTERS.map((s, i) => (
              <button key={i} type="button" className="qa-prompt-chip" disabled={sending} onClick={() => setInput(s)}>
                <ThunderboltOutlined /> 示例 {i + 1}
              </button>
            ))}
          </div>
          <Input.TextArea
            style={{ marginTop: 8 }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoSize={{ minRows: 3, maxRows: 6 }}
            placeholder="描述你想要的技能，例如：创建一个设备润滑管理技能，检查油位/油脂牌号/补加周期，输出检查清单与补加建议…"
            disabled={sending}
            onPressEnter={(e) => {
              if ((e.nativeEvent as any).isComposing || (e.nativeEvent as any).keyCode === 229) return
              if (!e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div className="wb-flex-between" style={{ marginTop: 8 }}>
            <span className="wb-subtle">{providerInfo ? `草稿生成：${providerInfo}` : '支持多轮修改，例如“再增加验收规则：必须引用现行规程条款”'}</span>
            <Button type="primary" icon={<SendOutlined />} loading={sending} disabled={!input.trim()} onClick={() => send()}>
              发送
            </Button>
          </div>
        </div>

        <div className="wb-card studio-col" style={{ padding: 12 }}>
          <div className="wb-flex-between" style={{ marginBottom: 8 }}>
            <b style={{ fontSize: 13.5 }}>技能包草稿（可编辑）</b>
            {draft ? (
              <span className="wb-flex">
                <Tag color="purple" style={{ marginInlineEnd: 0 }}>{draft.category}</Tag>
                <Tag style={{ marginInlineEnd: 0 }}>{draft.agentLevel}</Tag>
                <span className="wb-subtle">保存后可上架到技能中心</span>
              </span>
            ) : null}
          </div>
          {!draft ? (
            <div className="studio-empty">
              <div style={{ fontSize: 30, color: '#c5b3ff' }}><AppstoreAddOutlined /></div>
              <div style={{ fontWeight: 600, marginTop: 6 }}>还没有技能草稿</div>
              <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.8 }}>
                在左侧描述你想要的技能并点击「发送」，DeepSeek 会生成技能标识、分类、描述、输入输出契约、数据源/工具、验收规则、回滚方案与完整 SKILL.md；右侧可直接编辑，确认后保存为草稿或直接上架。
              </div>
            </div>
          ) : (
            <div className="wb-stack" style={{ gap: 10 }}>
              <div className="wb-grid wb-grid-2" style={{ gap: 8 }}>
                <div>
                  <div className="wb-subtle">技能名称</div>
                  <Input value={draft.name} maxLength={24} onChange={(e) => setField('name', e.target.value)} />
                </div>
                <div>
                  <div className="wb-subtle">技能标识（key）</div>
                  <Input value={draft.key} onChange={(e) => setField('key', e.target.value)} placeholder="如 lubrication-management" />
                </div>
              </div>
              <div className="wb-grid wb-grid-4" style={{ gap: 8 }}>
                <div>
                  <div className="wb-subtle">分类</div>
                  <Select style={{ width: '100%' }} value={draft.category} onChange={(v) => setField('category', v)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
                </div>
                <div>
                  <div className="wb-subtle">授权等级</div>
                  <Select style={{ width: '100%' }} value={draft.agentLevel} onChange={(v) => setField('agentLevel', v)} options={LEVELS} />
                </div>
                <div>
                  <div className="wb-subtle">版本</div>
                  <Input value={draft.version} onChange={(e) => setField('version', e.target.value)} />
                </div>
                <div>
                  <div className="wb-subtle">Owner</div>
                  <Input value={draft.owner} onChange={(e) => setField('owner', e.target.value)} />
                </div>
              </div>
              <div>
                <div className="wb-subtle">技能描述</div>
                <Input.TextArea value={draft.description} autoSize={{ minRows: 2, maxRows: 4 }} onChange={(e) => setField('description', e.target.value)} />
              </div>
              <div>
                <div className="wb-subtle">适用条件</div>
                <Input.TextArea value={draft.applicable} autoSize={{ minRows: 2, maxRows: 3 }} onChange={(e) => setField('applicable', e.target.value)} />
              </div>
              <div className="wb-grid wb-grid-2" style={{ gap: 8 }}>
                <div>
                  <div className="wb-subtle">输入契约</div>
                  <Select mode="tags" style={{ width: '100%' }} value={draft.inputs || []} onChange={(v) => setField('inputs', v)} tokenSeparators={[',', '，']} />
                </div>
                <div>
                  <div className="wb-subtle">输出契约</div>
                  <Select mode="tags" style={{ width: '100%' }} value={draft.outputs || []} onChange={(v) => setField('outputs', v)} tokenSeparators={[',', '，']} />
                </div>
                <div>
                  <div className="wb-subtle">数据源</div>
                  <Select mode="tags" style={{ width: '100%' }} value={draft.dataSources || []} onChange={(v) => setField('dataSources', v)} tokenSeparators={[',', '，']} />
                </div>
                <div>
                  <div className="wb-subtle">工具 / 步骤</div>
                  <Select mode="tags" style={{ width: '100%' }} value={draft.tools || []} onChange={(v) => setField('tools', v)} tokenSeparators={[',', '，']} />
                </div>
              </div>
              <div>
                <div className="wb-subtle">验收规则（可执行断言）</div>
                <Select mode="tags" style={{ width: '100%' }} value={draft.acceptance || []} onChange={(v) => setField('acceptance', v)} tokenSeparators={[',', '，']} />
              </div>
              <div className="wb-grid wb-grid-2" style={{ gap: 8 }}>
                <div>
                  <div className="wb-subtle">回滚方案</div>
                  <Input value={draft.rollback} onChange={(e) => setField('rollback', e.target.value)} />
                </div>
                <div>
                  <div className="wb-subtle">标签</div>
                  <Select mode="tags" style={{ width: '100%' }} value={draft.tags || []} onChange={(v) => setField('tags', v)} tokenSeparators={[',', '，']} />
                </div>
              </div>
              <div>
                <div className="wb-flex-between" style={{ marginBottom: 4 }}>
                  <span className="wb-subtle">SKILL.md 全文（可编辑）</span>
                  <Button size="small" type="link" onClick={() => setPreview((v) => !v)}>{preview ? '隐藏预览' : '预览渲染'}</Button>
                </div>
                <Input.TextArea value={draft.skillMd} autoSize={{ minRows: 6, maxRows: 14 }} onChange={(e) => setField('skillMd', e.target.value)} style={{ fontFamily: 'monospace', fontSize: 12 }} />
                {preview ? (
                  <div className="wb-card" style={{ marginTop: 8, padding: 10, background: '#fbfdff' }}>
                    <MarkdownView content={draft.skillMd || ''} />
                  </div>
                ) : null}
              </div>
              <Alert
                type="info"
                showIcon
                message={<span style={{ fontSize: 12 }}>保存为草稿（未上架）后可在技能中心预览、运行评测并点击「上架」；「保存并上架」将立即标记为已上架并写入发布记录与审计链。</span>}
              />
              <div className="wb-flex" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <Button onClick={() => save(false)} loading={saving === 'draft'} disabled={!!saving}>保存为草稿</Button>
                <Button type="primary" icon={<AppstoreAddOutlined />} onClick={() => save(true)} loading={saving === 'publish'} disabled={!!saving}>保存并上架</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}
