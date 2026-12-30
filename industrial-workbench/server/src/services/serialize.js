import { parseJson } from '../db.js'

export function hydrateTask(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    scenarioKey: row.scenario_key,
    userId: row.user_id,
    role: row.role,
    siteId: row.site_id,
    object: parseJson(row.object_json, {}),
    goal: row.goal,
    priority: row.priority,
    constraints: parseJson(row.constraints_json, []),
    resources: parseJson(row.resources_json, {}),
    responsibility: parseJson(row.responsibility_json, {}),
    status: row.status,
    stage: row.stage,
    agentLevel: row.agent_level,
    acceptanceCriteria: row.acceptance_criteria,
    resultSummary: row.result_summary,
    artifactIds: parseJson(row.artifact_ids_json, []),
    modelCode: row.model_code,
    dueAt: row.due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function hydrateMessage(row) {
  if (!row) return null
  return {
    id: row.id,
    taskId: row.task_id,
    role: row.role,
    content: row.content,
    steps: parseJson(row.steps_json, []),
    citations: parseJson(row.citations_json, []),
    artifactIds: parseJson(row.artifact_ids_json, []),
    meta: parseJson(row.meta_json, {}),
    createdAt: row.created_at
  }
}

export function hydrateRun(row) {
  if (!row) return null
  return {
    id: row.id,
    taskId: row.task_id,
    status: row.status,
    modelCode: row.model_code,
    provider: row.provider,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    events: parseJson(row.events_json, []),
    metrics: parseJson(row.metrics_json, {}),
    summary: row.summary
  }
}

export function hydrateApproval(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    taskId: row.task_id,
    title: row.title,
    actionType: row.action_type,
    riskLevel: row.risk_level,
    status: row.status,
    preview: parseJson(row.preview_json, {}),
    impact: parseJson(row.impact_json, {}),
    requestedBy: row.requested_by,
    approverRole: row.approver_role,
    decidedBy: row.decided_by,
    decisionNote: row.decision_note,
    idempotencyKey: row.idempotency_key,
    receipt: parseJson(row.receipt_json, null),
    timeline: parseJson(row.timeline_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function hydrateArtifact(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    taskId: row.task_id,
    type: row.type,
    title: row.title,
    format: row.format,
    content: parseJson(row.content_json, {}),
    status: row.status,
    version: row.version,
    signedBy: row.signed_by,
    signedAt: row.signed_at,
    archived: Boolean(row.archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function hydrateKnowledgeAsset(row) {
  if (!row) return null
  const expired = row.expiry_date && new Date(row.expiry_date).getTime() < Date.now()
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    owner: row.owner,
    version: row.version,
    effectiveDate: row.effective_date,
    expiryDate: row.expiry_date,
    scope: parseJson(row.scope_json, []),
    permission: row.permission,
    status: row.status,
    tags: parseJson(row.tags_json, []),
    fileRef: row.file_ref,
    summary: row.summary,
    createdAt: row.created_at,
    expired: Boolean(expired) || /过期/.test(row.status || ''),
    degraded: /过期/.test(row.status || '')
  }
}

export function hydrateTerm(row) {
  if (!row) return null
  return {
    id: row.id,
    assetId: row.asset_id,
    clause: row.clause,
    section: row.section,
    content: row.content,
    keywords: parseJson(row.keywords_json, []),
    title: `${row.section}`,
    keywords_json: parseJson(row.keywords_json, []),
    applies_to_json: parseJson(row.applies_to_json, [])
  }
}

export function hydrateSkill(row) {
  if (!row) return null
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    category: row.category,
    icon: row.icon,
    description: row.description,
    version: row.version,
    owner: row.owner,
    agentLevel: row.agent_level,
    lifecycle: row.lifecycle,
    applicable: row.applicable,
    inputs: parseJson(row.inputs_json, []),
    outputs: parseJson(row.outputs_json, []),
    dataSources: parseJson(row.data_sources_json, []),
    tools: parseJson(row.tools_json, []),
    acceptance: parseJson(row.acceptance_json, []),
    rollback: row.rollback,
    stats: parseJson(row.stats_json, {}),
    skillMd: row.skill_md,
    status: row.status || (row.lifecycle === '已发布' ? '已上架' : '未上架'),
    source: row.source || '内置',
    tags: parseJson(row.tags_json, []),
    authorId: row.author_id || null,
    publishedAt: row.published_at || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null
  }
}

export function hydrateAgent(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    level: row.level,
    scenarioKey: row.scenario_key,
    modelCode: row.model_code,
    skills: parseJson(row.skills_json, []),
    description: row.description,
    status: row.status,
    metrics: parseJson(row.metrics_json, {}),
    workflow: parseJson(row.workflow_json, []),
    tagline: row.tagline || row.description || '',
    avatarColor: row.avatar_color || '#2A80E9',
    systemPrompt: row.system_prompt || '',
    openingMessage: row.opening_message || '',
    suggestions: parseJson(row.suggestions_json, []),
    creatorId: row.creator_id || null,
    creatorName: row.creator_name || '数智江海·工业工作台',
    source: row.source || '内置',
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    publishedAt: row.published_at || null
  }
}

export function hydrateConnector(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    system: row.system,
    protocol: row.protocol,
    accessLevel: row.access_level,
    status: row.status,
    endpoint: row.endpoint,
    latencyMs: row.latency_ms,
    lastHealth: row.last_health,
    description: row.description,
    schema: parseJson(row.schema_json, []),
    samples: parseJson(row.samples_json, []),
    owner: row.owner
  }
}

export function hydrateModel(row) {
  if (!row) return null
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    provider: row.provider,
    modelType: row.model_type,
    contextWindow: row.context_window,
    inputPrice: row.input_price,
    outputPrice: row.output_price,
    dataLevel: row.data_level,
    enabled: Boolean(row.enabled),
    latencyMs: row.latency_ms,
    qualityScore: row.quality_score,
    description: row.description,
    quotaTokens: row.quota_tokens,
    usedTokens: row.used_tokens
  }
}

export function hydrateScenario(row) {
  if (!row) return null
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    priority: row.priority,
    stage: row.stage,
    icon: row.icon,
    valueScore: row.value_score,
    feasibilityScore: row.feasibility_score,
    replicabilityScore: row.replicability_score,
    strategicScore: row.strategic_score,
    owner: row.owner,
    baseline: row.baseline,
    targetKpi: row.target_kpi,
    description: row.description,
    guardrails: parseJson(row.guardrails_json, []),
    outputs: parseJson(row.outputs_json, []),
    workflow: parseJson(row.workflow_json, []),
    successCriteria: row.success_criteria
  }
}

export function hydrateEvaluation(row) {
  if (!row) return null
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    name: row.name,
    datasetSize: row.dataset_size,
    metrics: parseJson(row.metrics_json, {}),
    status: row.status,
    createdAt: row.created_at
  }
}
