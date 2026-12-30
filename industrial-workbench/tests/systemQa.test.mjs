import test from 'node:test'
import assert from 'node:assert/strict'

import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { verifyAuditChain } from '../server/src/services/audit.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import { askSystems, getQaStatus, listQaRuns, getQaRun } from '../server/src/services/systemQaService.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

function mockResponse(message, usage = { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 }) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ model: 'deepseek-chat', choices: [{ message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }], usage })
  }
}

function mockFetchFactory(sequence) {
  const calls = []
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push({ url, headers: options.headers, body })
    const next = sequence[calls.length - 1]
    if (!next) throw new Error(`mock sequence exhausted at call ${calls.length}`)
    return typeof next === 'function' ? next(body) : next
  }
  return { calls, fetchImpl }
}

const CFG = { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-test-local-key', model: 'deepseek-chat' }

test('跨系统问答：模型调用 read_all_systems 读取全部 11 套系统并生成带轨迹回答', async () => {
  const db = seededDb()
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const beforeTokens = one(db, "SELECT used_tokens FROM models WHERE code = 'industrial-private-32b'").used_tokens || 0
  const { calls, fetchImpl } = mockFetchFactory([
    mockResponse({ role: 'assistant', content: '', tool_calls: [{ id: 'call_read_all', type: 'function', function: { name: 'read_all_systems', arguments: '{"sample_limit":1}' } }] }),
    mockResponse({ role: 'assistant', content: '# 结论摘要\n\n已读取全部 11 套企业系统：MES、ERP、PLM、QMS、CMMS、LIMS、SCADA、OPC UA、MQTT、TSDB、WMS。\n\n已读取系统：11/11' }, { prompt_tokens: 5200, completion_tokens: 420, total_tokens: 5620 })
  ])
  const res = await askSystems(db, { question: '请读取全部 11 个企业系统并逐一说明', modelCode: 'auto', actor, llmConfig: CFG, fetchImpl })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions')
  assert.equal(calls[0].headers.Authorization, 'Bearer sk-test-local-key')
  const toolNames = calls[0].body.tools.map((t) => t.function.name)
  for (const name of ['list_systems', 'read_all_systems', 'system_overview', 'query_resource', 'get_series', 'list_dispatch_scenarios', 'run_dispatch_scenario']) {
    assert.ok(toolNames.includes(name), `缺少工具 ${name}`)
  }
  assert.equal(calls[0].body.model, 'deepseek-chat')
  // 第二次请求包含 tool 结果，内容覆盖 11 套系统
  const toolMsg = calls[1].body.messages.find((m) => m.role === 'tool')
  assert.ok(toolMsg, '第二次请求缺少 tool 结果消息')
  const toolResult = JSON.parse(toolMsg.content)
  assert.equal(toolResult.systemCount, 11)
  assert.equal(toolResult.totalResources, 55)
  assert.equal(toolResult.totalRecords, 460)
  assert.ok(toolResult.systems.some((s) => s.code === 'MES' && s.resources.some((r) => r.key === 'production_orders' && r.count === 13)))
  assert.ok(toolResult.systems.some((s) => s.code === 'WMS' && s.resources.some((r) => r.key === 'stock' && r.sample.length === 1 && r.sample[0].material_code)))

  assert.equal(res.provider, 'deepseek')
  assert.equal(res.providerName, 'DeepSeek')
  assert.equal(res.model, 'deepseek-chat')
  assert.equal(res.modelReturned, 'deepseek-chat')
  assert.equal(res.systemsRead.length, 11)
  assert.equal(res.totalSystems, 11)
  assert.equal(res.missingSystems.length, 0)
  assert.equal(res.systemsAll.length, 11)
  assert.equal(res.trace.length, 1)
  assert.equal(res.trace[0].tool, 'read_all_systems')
  assert.equal(res.trace[0].systems.length, 11)
  assert.match(res.trace[0].summary, /读取全部 11 套系统/)
  assert.equal(res.rounds, 2)
  assert.equal(res.usage.total_tokens, 130 + 5620)
  assert.ok(res.answer.includes('11/11'))
  assert.ok(res.durationMs >= 0)

  const saved = one(db, 'SELECT * FROM system_qa_runs WHERE id = ?', res.id)
  assert.ok(saved && saved.code.startsWith('QA-'))
  assert.equal(getQaRun(db, saved.code).systemsRead.length, 11)
  assert.equal(listQaRuns(db).length, 1)
  assert.ok(listQaRuns(db)[0].toolCalls === 1)

  const afterTokens = one(db, "SELECT used_tokens FROM models WHERE code = 'industrial-private-32b'").used_tokens || 0
  assert.ok(afterTokens > beforeTokens)
  assert.ok(rows(db, "SELECT * FROM audit_logs WHERE action = 'systems.qa'").length === 1)
  assert.equal(verifyAuditChain(db).valid, true)
})

test('工具调用：query_resource 搜索 / run_dispatch_scenario 只读无副作用', async () => {
  const db = seededDb()
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const beforeArtifacts = one(db, 'SELECT COUNT(*) AS c FROM artifacts').c
  const beforeApprovals = one(db, 'SELECT COUNT(*) AS c FROM approvals').c
  const beforeRuns = one(db, 'SELECT COUNT(*) AS c FROM dispatch_runs').c
  const { calls, fetchImpl } = mockFetchFactory([
    mockResponse({
      role: 'assistant', content: '',
      tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'query_resource', arguments: '{"system":"ERP","resource":"purchase_orders","q":"延期","limit":3}' } },
        { id: 'c2', type: 'function', function: { name: 'run_dispatch_scenario', arguments: '{"scenario_key":"equipment_overhaul"}' } },
        { id: 'c3', type: 'function', function: { name: 'get_series', arguments: '{"system":"conn_scada","measurement":"M101-VIB-X"}' } }
      ]
    }),
    mockResponse({ role: 'assistant', content: 'ERP 采购延期 PO-20261220-02 合金钢棒料 300 件；M-101 振动报警，备件满足检修。' })
  ])
  const res = await askSystems(db, { question: '本周采购延期与 M-101 检修影响？', actor, llmConfig: CFG, fetchImpl })
  assert.equal(res.trace.length, 3)
  assert.equal(res.trace[0].tool, 'query_resource')
  assert.match(res.trace[0].summary, /命中 1 条/)
  assert.deepEqual(res.trace[0].systems, ['conn_erp'])
  assert.equal(res.trace[1].tool, 'run_dispatch_scenario')
  assert.equal(res.trace[1].systems.length, 8)
  assert.match(res.trace[1].summary, /9 步/)
  assert.equal(res.trace[2].tool, 'get_series')
  assert.match(res.trace[2].summary, /M101-VIB-X/)
  assert.ok(res.systemsRead.includes('conn_erp'))
  assert.ok(res.systemsRead.includes('conn_cmms'))
  assert.equal(res.systemsListed.length, 8)

  // 工具实际返回数据核对
  const toolMsgs = calls[1].body.messages.filter((m) => m.role === 'tool')
  assert.equal(toolMsgs.length, 3)
  const poResult = JSON.parse(toolMsgs[0].content)
  assert.equal(poResult.returned, 1)
  assert.equal(poResult.rows[0].po_no, 'PO-20261220-02')
  assert.equal(poResult.rows[0].status, '延期')
  const dispatchResult = JSON.parse(toolMsgs[1].content)
  assert.equal(dispatchResult.scenarioKey, 'equipment_overhaul')
  assert.ok(dispatchResult.steps.length === 9 && dispatchResult.insights.length >= 4)
  const seriesResult = JSON.parse(toolMsgs[2].content)
  assert.equal(seriesResult.measurement, 'M101-VIB-X')
  assert.equal(seriesResult.status, 'alarm')

  // 问答工具全程只读：不新增交付物 / 审批 / 调度记录
  assert.equal(one(db, 'SELECT COUNT(*) AS c FROM artifacts').c, beforeArtifacts)
  assert.equal(one(db, 'SELECT COUNT(*) AS c FROM approvals').c, beforeApprovals)
  assert.equal(one(db, 'SELECT COUNT(*) AS c FROM dispatch_runs').c, beforeRuns)
})

test('跨系统问答：未配置模型返回 503；外部模型失败返回 502 且不泄露密钥', async () => {
  const db = seededDb()
  const actor = one(db, 'SELECT * FROM users WHERE id = ?', 'u_equip')
  const saved = { base: process.env.LLM_BASE_URL, key: process.env.LLM_API_KEY, model: process.env.LLM_MODEL }
  delete process.env.LLM_BASE_URL
  delete process.env.LLM_API_KEY
  delete process.env.LLM_MODEL
  try {
    const status = getQaStatus(db)
    assert.equal(status.configured, false)
    assert.equal(status.systemCount, 11)
    assert.equal(status.resourceCount, 55)
    assert.equal(status.recordCount, 460)
    await assert.rejects(
      () => askSystems(db, { question: '读取全部系统', actor }),
      (e) => e.status === 503 && /尚未配置外部大模型/.test(e.message)
    )
  } finally {
    if (saved.base !== undefined) process.env.LLM_BASE_URL = saved.base
    if (saved.key !== undefined) process.env.LLM_API_KEY = saved.key
    if (saved.model !== undefined) process.env.LLM_MODEL = saved.model
  }

  const badFetch = async () => ({
    ok: false,
    status: 401,
    text: async () => JSON.stringify({ error: { message: 'Authentication Fails (invalid api key)', code: 'invalid_api_key' } })
  })
  await assert.rejects(
    () => askSystems(db, { question: '读取全部系统', actor, llmConfig: { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-secret-should-not-leak', model: 'deepseek-chat' }, fetchImpl: badFetch }),
    (e) => e.status === 502 && /外部模型调用失败（401）/.test(e.message) && !e.message.includes('sk-secret-should-not-leak')
  )
  assert.equal(one(db, 'SELECT COUNT(*) AS c FROM system_qa_runs').c, 0)
})
