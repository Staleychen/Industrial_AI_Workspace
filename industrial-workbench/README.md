# 工业 AI 工作台（Industrial AI Workbench）V1.0

> 基于《工业 AI 工作台》系列规划（三册 + 行业研究底稿）与晓伴源码平台骨架的全量实现。
> 以**任务单**为核心对象，围绕“任务单—上下文—技能—工具—审批—回执—复盘”的完整闭环，实现 **1+1+5+N** 架构：一个统一入口、一套可信底座、五类能力中心、N 个工业场景。

---

## 1. 快速开始

环境要求：Node.js ≥ 22（使用内置 `node:sqlite`），推荐 Node 24；无需 Java、无需外部数据库。

```bash
# 1) 后端（端口 8787，首次启动自动建库并写入演示种子数据）
cd server
npm install
npm run dev

# 2) 前端（端口 5173，Vite 代理 /api → 8787）
cd ../web
npm install
npm run dev
```

打开 http://127.0.0.1:5173/ ，选择任一岗位身份进入工作台（演示环境免密选择身份，对应七类核心用户）。

也可以在 URL 中携带用户自动登录（便于分享与验收）：

```
http://127.0.0.1:5173/?user=u_equip#/tasks/task-1
```

| 用户 ID | 姓名 | 岗位角色 |
| --- | --- | --- |
| `u_op` | 王建国 | 一线操作工 / 班组长 |
| `u_process` | 李文博 | 工艺工程师 |
| `u_equip` | 张明远 | 设备工程师 |
| `u_quality` | 陈思雨 | 质量工程师 |
| `u_plan` | 刘志强 | 计划 / 供应链 |
| `u_manager` | 赵国栋 | 厂长 / 经营层 |
| `u_itot` | 周启航 | IT / OT / 数据团队 |

演示数据重置：`curl -X POST http://127.0.0.1:8787/api/dev/reset`（或删除 `server/data/workbench.db` 后重启后端；设置 `ENABLE_DEMO_RESET=false` 可关闭该接口）。

### 生产构建

```bash
cd web && npm run build     # 输出 web/dist
cd ../server && npm start   # 若存在 web/dist，Express 会同时托管前端静态资源（单口 8787）
```

### 测试与验收

```bash
# 后端确定性引擎单元测试（13 项）
node --test tests/*.test.mjs

# 前端类型检查 + 生产构建
cd web && npm run typecheck && npm run build

# 端到端验收（需先启动前后端；自动重置演示数据并跑通全部关键路径）
cd .. && npm run test:e2e
```

端到端验收结果写入 `e2e/acceptance-report.json`，关键截图保存在 `e2e/screenshots/`。

---

## 2. 功能地图

| 模块 | 路由 | 已实现能力 |
| --- | --- | --- |
| 登录 / 身份 | `/login` | 七类核心用户选择身份、三条红线与运行口径说明 |
| 角色工作台 | `/` | 角色化“我的任务 / 待办审批 / 快捷应用 / 北极星指标 / 最新经营指标 / 未关闭报警 / 风险隐患 / 最近交付物” |
| 任务与对话 | `/tasks`、`/tasks/new`、`/tasks/:id` | 任务状态机、五字段任务单向导、对话与执行轨迹（事件回放）、步骤/工具/中间结果、引用来源、交付物、审批卡、重新执行、取消 |
| 应用中心 | `/apps`、`/apps/:key` | 8 个场景应用：设备点检与检修、质量分析与 8D、工艺 SOP 助手、生产报表与班前会、安全培训与合规（P0）；能耗优化、供应链齐套跟单（P1）；研发设计辅助（P2） |
| 知识与数据 | `/knowledge` | 五类知识资产、条款级检索、语义模型（设备/测点/位号）、指标字典（ISO 22400）、数据质量报告、过期知识自动降级 |
| 技能中心 | `/skills` | 8 个工业技能包（契约/验收/回滚/Owner/生命周期/SKILL.md）、运行统计、评测结果与运行评测 |
| 智能体中心 | `/agents` | 8 个智能体按 L1/L2/L3 注册，授权边界、编排流程、指标与状态 |
| 连接与模型 | `/connections` | 11 个连接器（MES/ERP/PLM/QMS/CMMS/LIMS/SCADA/OPC UA/MQTT+Sparkplug B/TSDB/WMS）健康检查与数据契约；7 个模型路由预览、配额与用量 |
| 交付中心 | `/artifacts` | 交付物列表、结构化预览（8D/诊断/工单/操作卡/班前会/安全问答/考核/能耗/齐套/设计）、签署、归档、下载 |
| 审批中心 | `/approvals` | “建议—仿真—审批—执行—回执”状态机、影响预览、二次确认、幂等键、审批时间线与回执 |
| 运营看板 | `/operations` | 北极星指标、闭环率/采纳率/成功率/人工介入率、KPI 趋势、价值核算、技能使用、模型成本归集、场景包与阶段门 |
| 治理与审计 | `/governance` | 哈希链审计日志（sha256 链）与校验、权限矩阵、动作分级、配额与成本、数据分类分级 |
| 场景工厂 | `/scenarios` | 四维评分与优先级矩阵、P0/P1/P2 场景卡、场景包、阶段门 M1–M4 检查清单（可勾选） |
| 设置 | `/settings` | 租户/部署模式、工厂与产线、七类用户与角色、平台参数（IT/OT 可编辑）、模型接入说明 |

### 2.1 关键设计落地

- **任务单五字段组**：对象 / 目标 / 约束 / 资源 / 责任与验收，创建后持久化并可审计、复用。
- **执行链路**：任务创建 → 上下文装配 → 计划与技能选择 → 工具执行 → 结果校验 → 交付与审批 → 回执与复盘；每步以事件流写入 `task_runs.events`，前端可回放。
- **确定性计算**：
  - OEE（ISO 22400-2：可用率 × 性能率 × 质量率）、FPY、不良率、MTBF、单任务成本；
  - 时序阈值/趋势/统计（均值、标准差、Z 分数、斜率）；
  - SPC 判异（超控制限、2σ、连续 7 点同侧、连续 6 点趋势）；
  - 质量参数偏差与 8D 草案、SOP 参数窗口比对、班前会 KPI 汇总、安全考核评分、能耗偏差、齐套缺口计算。
  - LLM 仅做理解/编排/解释；配置 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL` 时追加模型增强解释，否则使用本地确定性模板（`provider=local`）。
- **受控动作与审批**：写操作只生成结构化草案 → 约束校验与影响预览 → 人工审批（按角色）→ 受控写入（CMMS/QMS/...）→ 回读回执。幂等键防重复提交；重复审批幂等返回；所有步骤写入审批时间线与审计链。
- **红线**：不提供任何直接写安全联锁/关键设备参数的接口；无审批不写生产系统；无未授权数据训练入口。
- **治理**：所有写操作写入哈希链审计日志（`prev_hash + payload → sha256`），治理页可一键校验；权限矩阵显式标注“直接控制写”为无（红线）；按租户/工厂/模型统计配额与成本。
- **知识运营**：过期知识自动降级（不参与默认检索），结论绑定条款级引用（版本 + 生效日期）。
- **模型路由**：按场景/数据敏感度自动选择厂内私有模型/行业模型/边缘模型，支持指定模型与路由预览；模型用量与成本按模型归集。

---

## 3. 后端 API 摘要

基础前缀 `/api`。写操作通过请求头 `X-User-Id` 识别当前用户（或请求参数 `userId`）。

| 分组 | 接口 |
| --- | --- |
| 会话/启动 | `GET /health`、`GET /bootstrap`、`GET /users`、`POST /session/switch`、`POST /dev/reset` |
| 工作台 | `GET /workbench` |
| 任务 | `GET /tasks`、`POST /tasks`（支持 `runNow`）、`GET /tasks/:id`、`PATCH /tasks/:id`、`POST /tasks/:id/run`、`POST /tasks/:id/messages` |
| 审批 | `GET /approvals`、`GET /approvals/:id`、`POST /approvals/:id/decide` |
| 交付物 | `GET /artifacts`、`GET /artifacts/:id`、`POST /artifacts/:id/sign`、`POST /artifacts/:id/archive` |
| 应用 | `GET /apps`、`GET /apps/:key/workspace`、`POST /apps/:key/analyze`、`POST /safety/ask`、`POST /safety/quiz`、`POST /safety/grade` |
| 知识与语义 | `GET /knowledge`、`GET /knowledge/:id`、`GET /knowledge/search`、`GET /semantic/equipment`、`GET /equipment/:id/series`、`GET /semantic/metrics`、`GET /data-quality` |
| 技能/智能体/评测 | `GET /skills`、`GET /skills/:id`、`POST /skills/:id/evaluate`、`GET /agents`、`GET /agents/:id`、`GET /evaluations` |
| 连接与模型 | `GET /connectors`、`POST /connectors/:id/test`、`GET /models`、`POST /models/route-preview` |
| 运营/场景 | `GET /operations/overview`、`GET /scenarios`、`GET /scenarios/:key`、`POST /gates/:id/toggle` |
| 治理 | `GET /audit`、`GET /audit/verify`、`GET /permissions`、`GET /quotas`、`GET/PATCH /settings` |

---

## 4. 目录结构

```
industrial-workbench/
├── server/                     Node.js 24 + Express + 内置 node:sqlite
│   ├── src/
│   │   ├── index.js            应用装配、静态托管、错误处理
│   │   ├── db.js               schema（40 张表）与工具
│   │   ├── constants.js        角色、状态、动作等级等
│   │   ├── seed/               种子数据（base / knowledge / business / skills）
│   │   ├── domain/             确定性引擎（kpi / timeseries / spc / retrieval / diagnostic / eightd / sop / production / safety / energy / kitting）
│   │   ├── services/           任务执行器、审批状态机、模型网关、审计链、序列化
│   │   └── routes/             api.js（业务路由）与 catalog.js（知识/技能/连接/模型/治理）
│   └── data/workbench.db       SQLite 演示数据库（首次启动自动生成）
├── web/                        React 18 + TypeScript + Vite 5 + Ant Design 5 + Redux Toolkit + ECharts
│   └── src/
│       ├── app/ 由 App.tsx 路由装配     ├── layouts/AppLayout.tsx
│       ├── pages/              18 个页面 + pages/apps/ 8 个场景应用
│       ├── components/         任务卡、审批卡、交付物查看器、执行步骤、引用、通用组件、图表
│       ├── api/  store/  theme/  styles/  utils/
├── skills/                     8 个工业技能包 SKILL.md（与晓伴技能包格式同构）
├── tests/domain.test.mjs       确定性引擎与闭环单测（node:test）
├── e2e/acceptance.mjs          Playwright 端到端验收脚本 + 截图 + 报告
└── package.json                根脚本（test / test:e2e / build）
```

---

## 5. 环境变量

| 变量 | 说明 |
| --- | --- |
| `PORT` | 后端端口，默认 `8787` |
| `WB_DB` | SQLite 数据库路径，默认 `server/data/workbench.db` |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 可选：OpenAI 兼容网关；配置后任务执行会调用外部模型做解释增强，失败自动回退本地结果 |
| `ENABLE_DEMO_RESET` | 设置 `false` 可关闭 `POST /api/dev/reset` 演示数据重置接口 |

---

## 6. 与晓伴源码的复用关系

- 技术栈对齐晓伴 `xiaoban-client/apps/plugin-platform`（React 18 + TS + Vite + Ant Design 5 + Redux Toolkit + axios 风格请求封装）与 `ai-studio-fronted`（Vue 管理后台集成思路）。
- 设计变量与主题语义复用晓伴 `packages/runtime/src/theme/tokens.css` 与 `createAntdTheme`（主色 `#2A80E9`、状态色、圆角与阴影规范）。
- 技能包采用晓伴技能包同构格式：`SKILL.md` front-matter（name / description / author / version）+ 能力范围 + 输入输出契约 + 验收约束 + 回滚 + Owner。
- 工作台骨架迁移：晓伴的“对话入口 / 角色化应用 / 技能包 / 服务连接 / 本地执行 / 过程可观测 / 人工审批 / 多格式产物”映射为工业“任务单 / 角色应用 / 工业技能包 / 工业连接器 / 确定性执行引擎 / 事件轨迹 / 受控审批回执 / 交付物中心”，并按规划补齐工业专属能力（OT/IT 连接器、语义模型、指标字典、工程验证、治理审计、ROI 运营、场景工厂）。
- 应用层全部重做为工业场景，不复用教育业务数据与页面。

---

## 7. 当前边界与后续演进（对应规划路线）

- 演示数据为零外部依赖的本地确定性数据（时序为确定性生成，连接器为契约化模拟），真实部署时替换为现场 OPC UA / MQTT / MES / CMMS 等连接器实现。
- 模型调用默认为本地确定性引擎（无需外网）；可通过 `LLM_BASE_URL` 接入受控模型网关，私有化模型接入在模型网关中注册即可。
- 多租户隔离、边缘 Runner 远程纳管、应用/技能市场、伙伴认证与计费结算属于第 2–3 年能力（规划第 3 册阶段二/三），本版已完成数据模型与界面骨架预留（模型配额、权限矩阵、场景包、阶段门）。
- 生产部署建议按 IEC 62443 划分 IT/DMZ/OT 区域，将后端与连接器置于受控区，OT 仅经只读网关；审计日志持久化并接入集中日志平台。
