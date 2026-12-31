import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { verifyAuditChain } from '../server/src/services/audit.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import { hydrateSkill, hydrateAgent } from '../server/src/services/serialize.js'
import {
  draftAgent, draftSkill, parseSkillImport, createAgentRecord, updateAgentRecord,
  createSkillRecord, publishSkillRecord
} from '../server/src/services/studioService.js'
import { askAgent } from '../server/src/services/systemQaService.js'
import { createChatSession, listChatSessions, getChatSession } from '../server/src/services/chatService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

function mockResponse(message) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ model: 'deepseek-chat', choices: [{ message, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 } })
  }
}

async function withMockEnv(fn) {
  const saved = { base: process.env.LLM_BASE_URL, key: process.env.LLM_API_KEY, model: process.env.LLM_MODEL }
  process.env.LLM_BASE_URL = 'https://api.deepseek.com'
  process.env.LLM_API_KEY = 'sk-test-studio'
  process.env.LLM_MODEL = 'deepseek-chat'
  try {
    return await fn()
  } finally {
    if (saved.base === undefined) delete process.env.LLM_BASE_URL; else process.env.LLM_BASE_URL = saved.base
    if (saved.key === undefined) delete process.env.LLM_API_KEY; else process.env.LLM_API_KEY = saved.key
    if (saved.model === undefined) delete process.env.LLM_MODEL; else process.env.LLM_MODEL = saved.model
  }
}

test('种子与创建：智能体具备对话人设，技能全部已上架且可上架/下架', () => {
  const db = seededDb()
  const agents = rows(db, 'SELECT * FROM agents ORDER BY rowid ASC').map(hydrateAgent)
  assert.equal(agents.length, 8)
  for (const a of agents) {
    assert.ok(a.openingMessage && a.openingMessage.length > 10, `${a.name} 缺少开场白`)
    assert.ok(a.systemPrompt && a.systemPrompt.length > 20, `${a.name} 缺少系统提示词`)
    assert.ok(Array.isArray(a.suggestions) && a.suggestions.length >= 3, `${a.name} 缺少建议问题`)
    assert.equal(a.source, '内置')
    assert.ok(a.tagline)
  }
  const skills = rows(db, 'SELECT * FROM skills').map(hydrateSkill)
  assert.equal(skills.length, 8)
  for (const s of skills) {
    assert.equal(s.status, '已上架')
    assert.equal(s.source, '内置')
    assert.ok(s.publishedAt)
  }

  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const agent = createAgentRecord(db, { input: { name: '测试专家', tagline: '测试定位', description: '测试描述', level: 'L2', scenarioKey: 'energy', modelCode: 'industrial-private-32b', skills: ['skill_energy'], systemPrompt: '你是测试专家', openingMessage: '你好', suggestions: ['问题一', '问题二'], status: '已上线' }, actor })
  assert.ok(agent.id.startsWith('agc_'))
  assert.equal(agent.code, 'AG-CUSTOM-01')
  assert.equal(agent.status, '已上线')
  assert.equal(agent.source, '对话创建')
  assert.deepEqual(agent.skills, ['skill_energy'])
  assert.ok(agent.publishedAt)

  const off = updateAgentRecord(db, agent.id, { status: '已下线' }, actor)
  assert.equal(off.status, '已下线')
  const on = updateAgentRecord(db, agent.id, { status: '已上线' }, actor)
  assert.equal(on.status, '已上线')

  const created = createSkillRecord(db, { input: { name: '测试技能', key: 'test-skill', category: '设备', description: '描述', skillMd: '---\nname: test-skill\ndescription: x\n---\n# 测试技能\n', status: '未上架' }, actor, source: '对话创建' })
  assert.equal(created.status, '未上架')
  assert.equal(created.lifecycle, '草稿')
  assert.equal(created.source, '对话创建')
  const pub = publishSkillRecord(db, created.id, actor, true)
  assert.equal(pub.status, '已上架')
  assert.equal(pub.lifecycle, '已发布')
  assert.ok(pub.publishedAt)
  const un = publishSkillRecord(db, created.id, actor, false)
  assert.equal(un.status, '已下架')
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action IN ('agent.create','skill.create','skill.publish','skill.unpublish')").length >= 4)
  assert.equal(verifyAuditChain(db).valid, true)
})

test('对话创建：DeepSeek 生成智能体与技能草稿并做字段校验/修正', async () => {
  const db = seededDb()
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  await withMockEnv(async () => {
    const calls = []
    const fetchAgent = async (url, options) => {
      const body = JSON.parse(options.body)
      calls.push({ url, body })
      return mockResponse({
        role: 'assistant',
        content: JSON.stringify({
          reply: '已为你设计「能耗管家」智能体草稿。',
          agent: {
            name: '能耗管家', tagline: '高炉喷煤能耗优化专家', description: '面向能源与生产管理，识别异常用电并给出节能措施。',
            level: 'L2', scenarioKey: 'energy', modelCode: 'not-exist-model', skills: ['equipment-diagnosis', 'skill_energy', '不存在的技能'],
            systemPrompt: '你是能耗管家，先给结论再列数据。', openingMessage: '你好，我是能耗管家。', suggestions: ['分析近 10 天能耗异常', '空压站为何用电偏高？', '给出节能建议'],
            workflow: ['读取能耗与产量', '基线对比', '给出建议'], avatarColor: 'bad-color'
          }
        })
      })
    }
    const res = await draftAgent(db, { messages: [{ role: 'user', content: '帮我创建一位专注高炉喷煤能耗分析的专家，叫能耗管家' }], actor, fetchImpl: fetchAgent })
    assert.equal(res.provider, 'deepseek')
    assert.equal(res.usedFallback, false)
    assert.match(res.reply, /能耗管家/)
    assert.equal(res.draft.name, '能耗管家')
    assert.equal(res.draft.scenarioKey, 'energy')
    assert.equal(res.draft.modelCode, 'auto', '不存在的模型应回退 auto')
    assert.deepEqual(res.draft.skills, ['skill_equipment_diag', 'skill_energy'], '技能应按 key/id 映射并过滤无效项')
    assert.match(res.draft.avatarColor, /^#[0-9A-Fa-f]{6}$/)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions')
    assert.equal(calls[0].body.model, 'deepseek-chat')
    assert.ok(calls[0].body.messages[0].content.includes('可用技能'))
    assert.ok(calls[0].body.messages[0].content.includes('skill_equipment_diag'))
    assert.ok(calls[0].body.messages[0].content.includes('当前草稿'))

    // 多轮修改：带上 current，验证当前草稿进入提示词
    const fetchAgent2 = async (url, options) => {
      const body = JSON.parse(options.body)
      calls.push({ url, body })
      return mockResponse({ role: 'assistant', content: JSON.stringify({ reply: '已把语气改得更专业。', agent: { ...res.draft, systemPrompt: '你是能耗管家，语气专业严谨。' } }) })
    }
    const res2 = await draftAgent(db, { messages: [{ role: 'user', content: '把语气改得更专业' }], current: res.draft, actor, fetchImpl: fetchAgent2 })
    assert.match(res2.draft.systemPrompt, /语气专业严谨/)
    assert.ok(calls[1].body.messages[0].content.includes('能耗管家'))

    const fetchSkill = async (url, options) => {
      const body = JSON.parse(options.body)
      calls.push({ url, body })
      return mockResponse({
        role: 'assistant',
        content: JSON.stringify({
          reply: '已生成设备润滑管理技能草稿。',
          skill: {
            key: 'Lubrication Management', name: '设备润滑管理', category: '设备', description: '检查油位、油脂牌号与补加周期，输出润滑检查清单。',
            version: '1.2', owner: '张明远', agentLevel: 'L2', applicable: '设备润滑点检与补油',
            inputs: ['设备编码'], outputs: ['润滑检查清单', '补加建议'], dataSources: ['CMMS', 'LIMS'], tools: ['query_resource', 'get_series'],
            acceptance: ['必须引用 LIMS 油液水分与铁谱数据'], rollback: '审批前可撤回', tags: ['润滑', '设备'],
            skillMd: '---\nname: lubrication-management\ndescription: "设备润滑管理"\nauthor: 张明远\nversion: v1.2.0\n---\n\n# 设备润滑管理\n\n## 验收规则\n\n1. 必须引用 LIMS 数据\n'
          }
        })
      })
    }
    const sres = await draftSkill(db, { messages: [{ role: 'user', content: '创建一个设备润滑管理技能' }], actor, fetchImpl: fetchSkill })
    assert.equal(sres.provider, 'deepseek')
    assert.equal(sres.draft.key, 'lubrication-management')
    assert.equal(sres.draft.version, 'v1.2')
    assert.equal(sres.draft.category, '设备')
    assert.ok(sres.draft.skillMd.includes('# 设备润滑管理'))
    assert.ok(calls[2].body.messages[0].content.includes('SKILL.md'))

    // 无外部配置时自动回退本地模板（provider=local）
    delete process.env.LLM_BASE_URL
    const fb = await draftAgent(db, { messages: [{ role: 'user', content: '创建一位设备振动分析专家，叫振动管家' }], actor })
    assert.equal(fb.provider, 'local')
    assert.equal(fb.usedFallback, true)
    assert.equal(fb.draft.name, '振动管家')
    assert.equal(fb.draft.scenarioKey, 'equipment')
    const sfb = await draftSkill(db, { messages: [{ role: 'user', content: '创建一个来料检验放行辅助技能' }], actor })
    assert.equal(sfb.provider, 'local')
    assert.ok(sfb.draft.category === '质量')
    assert.ok(sfb.draft.skillMd.startsWith('---'))
  })
})

test('技能导入：解析 SKILL.md / JSON 并支持上架；过短内容报 400', () => {
  const actor = { id: 'u_equip', name: '张明远', role: 'equipment' }
  const md = `---
name: bearing-lubrication-check
description: "轴承润滑检查技能包：核对油位、油脂牌号、补加周期与油液化验。"
author: 设备动力部
version: v1.0.0
---

# 轴承润滑检查

> 用法示例：检查 M-101 主轴承润滑状态

## 输入契约

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| equipmentCode | 是 | 设备编码 |
| focus | 否 | 关注项 |

## 输出契约

- 润滑检查清单
- 补加建议与备件领用草案

## 验收规则

1. 油液水分与铁谱必须来自 LIMS 返回数据，不得编造。
2. 备件领用与工单写入必须经审批。

## 回滚

- 审批前可撤回；失败按幂等键核实。
`
  const parsed = parseSkillImport(md, { filename: 'bearing-lubrication-check.SKILL.md', actor })
  assert.equal(parsed.key, 'bearing-lubrication-check')
  assert.equal(parsed.name, '轴承润滑检查')
  assert.equal(parsed.category, '设备')
  assert.equal(parsed.owner, '设备动力部')
  assert.equal(parsed.version, 'v1.0.0')
  assert.ok(parsed.inputs.includes('equipmentCode'))
  assert.ok(parsed.inputs.includes('focus'))
  assert.ok(parsed.outputs.some((x) => x.includes('润滑检查清单')))
  assert.ok(parsed.acceptance.length >= 2)
  assert.ok(parsed.rollback.includes('审批前可撤回'))
  assert.ok(parsed.skillMd.includes('## 输入契约'))

  const db = seededDb()
  const created = createSkillRecord(db, { input: { ...parsed, status: '未上架' }, actor, source: '导入', auditAction: 'skill.import' })
  assert.equal(created.status, '未上架')
  assert.equal(created.source, '导入')
  assert.ok(created.id.startsWith('skill_bearing_lubrication_check'))
  const dup = createSkillRecord(db, { input: { ...parsed, status: '未上架' }, actor, source: '导入', auditAction: 'skill.import' })
  assert.equal(dup.key, 'bearing-lubrication-check-2')
  const pub = publishSkillRecord(db, created.id, actor, true)
  assert.equal(pub.status, '已上架')

  const json = JSON.stringify({ key: 'auto-skill', name: '自动技能', category: '通用', description: 'JSON 导入测试技能', inputs: ['question'], acceptance: ['必须引用工具真实数据'] })
  const parsedJson = parseSkillImport(json, { filename: 'auto-skill.json', actor })
  assert.equal(parsedJson.key, 'auto-skill')
  assert.deepEqual(parsedJson.inputs, ['question'])
  assert.ok(parsedJson.skillMd.includes('name: auto-skill'))

  assert.throws(() => parseSkillImport('太短', { filename: 'x.md', actor }), (e) => e.status === 400)
  assert.throws(() => parseSkillImport('{bad json', { filename: 'x.json', actor }), (e) => e.status === 400)
})

test('智能体对话：按人设与关联技能调用只读工具/知识库，带上多轮历史；下线不可用', async () => {
  const db = seededDb()
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const agent = one(db, "SELECT * FROM agents WHERE id = 'ag_equipment'")
  const calls = []
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push(body)
    if (calls.length === 1) {
      return mockResponse({
        role: 'assistant', content: '',
        tool_calls: [
          { id: 'c1', type: 'function', function: { name: 'search_knowledge', arguments: JSON.stringify({ query: '烧结 冷却速率', limit: 3 }) } },
          { id: 'c2', type: 'function', function: { name: 'query_resource', arguments: JSON.stringify({ system: 'CMMS', resource: 'spare_parts', q: 'SP-0101', limit: 3 }) } }
        ]
      })
    }
    return mockResponse({ role: 'assistant', content: '## 结论\n\nM-101 振动报警，建议检查主轴承并核对备件库存。' })
  }
  const res = await askAgent(db, {
    agent, question: 'M-101 振动升高，备件够吗？', actor,
    history: [{ role: 'user', content: '之前的问题' }, { role: 'assistant', content: '之前的回答' }],
    llmConfig: { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-test', model: 'deepseek-chat' }, fetchImpl
  })
  assert.equal(calls.length, 2)
  const sys = calls[0].messages[0].content
  assert.ok(sys.includes('设备诊断智能体'), '系统提示未注入智能体名称')
  assert.ok(sys.includes('设备诊断与检修专家'), '系统提示未注入智能体 systemPrompt')
  assert.ok(sys.includes('设备点检与检修'), '系统提示未注入关联技能')
  assert.ok(sys.includes('工具') && sys.includes('search_knowledge'), '系统提示缺少工具说明')
  const historyMsgs = calls[0].messages.filter((m) => m.role === 'user' || m.role === 'assistant')
  assert.ok(historyMsgs.some((m) => m.content === '之前的问题'), '未带多轮历史 user')
  assert.ok(historyMsgs.some((m) => m.content === '之前的回答'), '未带多轮历史 assistant')
  assert.equal(historyMsgs[historyMsgs.length - 1].content, 'M-101 振动升高，备件够吗？')
  assert.equal(res.agent.id, 'ag_equipment')
  assert.equal(res.agent.name, '设备诊断智能体')
  assert.equal(res.trace.length, 2)
  assert.equal(res.trace[0].tool, 'search_knowledge')
  assert.ok(res.trace[0].summary.includes('知识库检索'))
  assert.equal(res.trace[1].tool, 'query_resource')
  assert.ok(res.trace[1].systems.includes('conn_cmms'))
  assert.ok(res.systemsRead.includes('conn_cmms'))
  assert.match(res.answer, /M-101/)

  // 下线后不可对话（内置智能体由 IT/OT 管理员下线）
  const itot = one(db, "SELECT * FROM users WHERE id = 'u_itot'") || actor
  updateAgentRecord(db, 'ag_equipment', { status: '已下线' }, itot)
  await assert.rejects(
    () => askAgent(db, { agentId: 'ag_equipment', question: '你好', actor, llmConfig: { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-test', model: 'deepseek-chat' }, fetchImpl }),
    (e) => e.status === 409 && /已下线/.test(e.message)
  )
})

test('智能体会话：chat_sessions 绑定 agentId，会话列表带智能体信息；不存在则 404', () => {
  const db = seededDb()
  const s = createChatSession(db, { userId: 'u_equip', title: '设备诊断对话', agentId: 'ag_equipment' })
  assert.equal(s.agentId, 'ag_equipment')
  const list = listChatSessions(db, 'u_equip')
  assert.equal(list[0].agentName, '设备诊断智能体')
  assert.equal(list[0].agentId, 'ag_equipment')
  const detail = getChatSession(db, s.id, 'u_equip')
  assert.equal(detail.session.agentId, 'ag_equipment')
  assert.throws(() => createChatSession(db, { userId: 'u_equip', title: 'x', agentId: 'not-exist' }), (e) => e.status === 404)
})
