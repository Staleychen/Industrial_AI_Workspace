# 数智江海·工业工作台（原名：工业 AI 工作台 / Industrial AI Workbench）V1.0

> **平台更名说明**：平台已更名为「数智江海·工业工作台」。下文除历史规划引用与更名前录制的演示视频文件名外，统一使用新名称。
>
> 基于《工业 AI 工作台》系列规划（三册 + 行业研究底稿）与晓伴源码平台骨架的全量实现。
> 以**任务单**为核心对象，围绕“任务单—上下文—技能—工具—审批—回执—复盘”的完整闭环，实现 **1+1+5+N** 架构：一个统一入口、一套可信底座、五类能力中心、N 个工业场景。

---

## 0. 一键启动器（推荐）

无需记多条命令：`launcher/` 提供零第三方依赖的启动器（Node 22+），自动检查环境/端口/依赖/前端构建，后台启动服务并打开浏览器。

```bash
cd industrial-workbench
./launcher/workbench-launcher.sh start            # 一键启动：构建（如有需要）→ 启动 8787 单口服务 → 打开浏览器
./launcher/workbench-launcher.sh status           # 查看运行状态（PID / 端口 / 健康检查 / 运行时长）
./launcher/workbench-launcher.sh stop             # 停止
./launcher/workbench-launcher.sh restart          # 重启
./launcher/workbench-launcher.sh logs -f          # 查看/跟踪后端日志
./launcher/workbench-launcher.sh open             # 在浏览器中打开
./launcher/workbench-launcher.sh reset            # 重置演示数据（默认需要确认，-y 跳过）
./launcher/workbench-launcher.sh start --dev      # 开发模式：Vite 热更新（5173）+ 后端（8787）
./launcher/workbench-launcher.sh install-desktop  # 安装 Linux 桌面/应用菜单入口（双击即可启动）
./launcher/workbench-launcher.sh uninstall-desktop
```

也可通过 npm scripts 启动：`npm run launch`、`npm run launch:dev`、`npm run launch:status`、`npm run launch:stop`、`npm run launch:restart`。

- **单口生产模式（默认）**：检测并构建 `web/dist`（源码有更新或缺失时自动 `npm run build`），启动后端 `http://127.0.0.1:8787/`，同时托管前端与 `/api`；一个进程、一个端口。
- **常用选项**：`--port <端口>`（默认 8787）、`--web-port <端口>`（开发模式 Vite 端口）、`--no-browser`（不自动打开浏览器）、`--no-build` / `--force-build`（跳过 / 强制前端构建）。
- **幂等与防呆**：检测到端口上已有工作台（无论是否由启动器启动）会直接复用并打开，不重复启动；端口被其他程序占用时提示换端口；Node 版本不足、依赖缺失、构建失败都会给出明确提示。
- **状态与日志**：保存在 `industrial-workbench/.launcher/`（`state.json` / `server.log` / `web.log`，已加入 `.gitignore`）。
- **Windows**：使用 `launcher\workbench-launcher.bat start`；**macOS / Linux**：使用 `launcher/workbench-launcher.sh start`。
- 桌面启动入口（`install-desktop`）会在 `~/.local/share/applications/` 与已有桌面目录生成 `industrial-ai-workbench.desktop`，Exec 指向 `launcher/workbench-launcher.sh start`，图标使用 `launcher/icon.svg`（Linux 麒麟 / 统信 / Ubuntu 等桌面环境适用）。

---

## 1. 快速开始（手动方式）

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
# 后端确定性引擎 + AI 对话引擎 + 企业系统 / 综合调度 / 跨系统问答 / 智能体与技能创建 / 超级管理员与账号管理单元测试（32 项）
node --test tests/*.test.mjs

# 前端类型检查 + 生产构建
cd web && npm run typecheck && npm run build

# 端到端验收（需先启动服务；自动重置演示数据并跑通全部关键路径）
cd .. && npm run test:e2e
# 场景优先级矩阵 + Codex 风格 AI 对话端到端验收
npm run test:chat
# 企业系统集群 / 系统工作台 / 受控写 / 跨系统综合调度端到端验收
npm run test:systems
# 真实 DeepSeek 跨系统 AI 问答端到端验收（需先配置 .env.local，联网调用 DeepSeek 官方 API；问答入口位于 AI 对话界面）
npm run test:qa
# 智能体「去使用」/ 对话创建专家 / 技能对话创建 + 导入 + 上架 / 跨系统问答迁移到问答界面端到端验收（真实 DeepSeek）
npm run test:studio
# 平台更名（数智江海·工业工作台）与超级管理员账号 / 账号管理 / 全权限端到端验收
npm run test:admin
# 录制 1080P 全功能演示视频（Playwright 录屏 + ffmpeg 转 H.264 MP4，约 8–10 分钟）
npm run demo:video
```

端到端验收结果写入 `e2e/acceptance-report.json` / `e2e/chat-acceptance-report.json` / `e2e/systems-acceptance-report.json` / `e2e/system-qa-acceptance-report.json` / `e2e/agents-skills-acceptance-report.json` / `e2e/brand-admin-acceptance-report.json`，关键截图保存在 `e2e/screenshots/`。

**演示视频（1080P）**：输出到 `../demo/`：
- `工业AI工作台-功能演示-1080P.mp4`：1920×1080 / H.264 / 25fps / 6 分 52 秒，内置章节标题卡、字幕讲解与鼠标光圈（无配音原版）；
- `工业AI工作台-功能演示-1080P-配音版.mp4`：在原版上增加神经网络中文解说（`zh-CN-YunyangNeural`，45 句，按章节时间窗逐句对齐）与原创轻配乐，AAC 192k / 48k 立体声，响度约 -16.24 LUFS / 峰值 -0.86 dBTP；同目录附 `工业AI工作台-功能演示-配音字幕.srt`、封面与章节速览图。
- 复现：`npm run demo:video` 录制原版；`npm run demo:voice` 生成配音版（配音由 `e2e/demo-narration.json` 定义，依赖 `edge-tts` 命令，可用 `EDGE_TTS=/path/to/edge-tts` 指定）；`DEMO_DRY=1 DEMO_SPEED=0.05 npm run demo:video` 做快速走查（不录制）。录像依赖系统 `ffmpeg`（Playwright 通过 `~/.cache/ms-playwright/ffmpeg-1013/ffmpeg-linux` 调用）。

---

## 2. 功能地图

| 模块 | 路由 | 已实现能力 |
| --- | --- | --- |
| 登录 / 身份 | `/login` | 七类核心用户 + 超级管理员选择身份（超级管理员账号 `u_admin` 排首位）、三条红线与运行口径说明 |
| 角色工作台 | `/` | 角色化“我的任务 / 待办审批 / 快捷应用 / 北极星指标 / 最新经营指标 / 未关闭报警 / 风险隐患 / 最近交付物” |
| AI 对话（Codex 风格） | `/chat` | 全局对话工作台：左侧会话列表（新建/切换/删除/自动标题）、欢迎页快捷提示；自然语言自动识别 8 个场景 + 查询意图（待办/任务/报警/交付物）+ 知识库条款兜底；多轮上下文继承；执行阶段动画 + 打字机式输出；可折叠步骤/引用、产物卡片预览、审批提示与关联任务联动；可指定场景与模型；会话按用户隔离并持久化（`chat_sessions` / `chat_messages`）。**跨系统数据问答统一在问答界面**：顶栏与欢迎页提供「跨系统数据问答」入口（`/chat?qa=1`）；从智能体中心「去使用」进入的会话绑定 `agent_id`，按智能体人设 + 关联技能 + 只读系统工具/知识库对话（多轮历史） |
| 任务与对话 | `/tasks`、`/tasks/new`、`/tasks/:id` | 任务状态机、五字段任务单向导、对话与执行轨迹（事件回放）、步骤/工具/中间结果、引用来源、交付物、审批卡、重新执行、取消 |
| 应用中心 | `/apps`、`/apps/:key` | 8 个场景应用：设备点检与检修、质量分析与 8D、工艺 SOP 助手、生产报表与班前会、安全培训与合规（P0）；能耗优化、供应链齐套跟单（P1）；研发设计辅助（P2） |
| 知识与数据 | `/knowledge` | 五类知识资产、条款级检索、语义模型（设备/测点/位号）、指标字典（ISO 22400）、数据质量报告、过期知识自动降级 |
| 技能中心 | `/skills` | 8 个内置技能包（全部「已上架」，契约/验收/回滚/Owner/生命周期/SKILL.md 与运行评测）；**对话创建技能**（DeepSeek 多轮生成 SKILL.md 草稿并可在右侧编辑后保存为草稿/保存并上架）、**导入技能**（上传本地 SKILL.md 文件或粘贴 SKILL.md / JSON，解析 front-matter 与输入/输出/验收规则）、**上架 / 下架**、导出 SKILL.md；卡片展示上架状态（已上架/未上架/已下架）、来源（内置/对话创建/导入）并支持筛选与统计 |
| 智能体中心 | `/agents` | 8 个内置智能体（L1/L2/L3、已注册/灰度，全部具备开场白、系统提示词与建议问题）；**「去使用」按钮**一键进入专属对话框（`/chat?agent=…`）；**对话创建智能体（类似 WorkBuddy 专家）**：多轮描述角色/擅长领域/语气/关联技能，DeepSeek 生成配置草稿（可编辑）→「创建并上线 / 保存为草稿」，自定义智能体支持上线/下线；可在创建时关联技能中心已上架技能 |
| 连接与模型 | `/connections` | 连接器（健康检查与数据契约）/ 企业系统 / 综合调度 / 模型网关四个页签；11 个连接器卡片可直接「进入系统」；7 个模型路由预览、配额与用量；**综合调度台**内置 6 个跨系统调度场景 |
| 企业系统 | `/systems`、`/systems/:id` | 11 套内置业务系统实例：MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT+Sparkplug B / TSDB / WMS；55 类资源、460 条业务记录；按系统浏览资源、搜索、详情抽屉、SCADA/TSDB 时序图与健康检查；QMS / CMMS 支持受控写草案 → 审批 → 回执写入资源 |
| 跨系统 AI 问答 | `/chat`（跨系统数据问答模式；顶栏/欢迎页入口，`/chat?qa=1`） | 已配置的 DeepSeek / OpenAI 兼容大模型通过 8 个只读工具（list_systems / read_all_systems / system_overview / query_resource / get_series / list_dispatch_scenarios / run_dispatch_scenario / search_knowledge）读取 11 套企业系统与知识库；展示回答、已读取系统覆盖（11/11）、可展开工具轨迹、tokens 与历史记录；AI 对话内也自动识别「读取全部系统 / 各系统概况」等意图。**系统集成界面（`/systems`、连接与模型 企业系统页签）不再展示问答面板**，仅保留「前往 AI 对话 · 跨系统问答」跳转按钮 |
| 交付中心 | `/artifacts` | 交付物列表、结构化预览（8D/诊断/工单/操作卡/班前会/安全问答/考核/能耗/齐套/设计）、签署、归档、下载 |
| 审批中心 | `/approvals` | “建议—仿真—审批—执行—回执”状态机、影响预览、二次确认、幂等键、审批时间线与回执 |
| 运营看板 | `/operations` | 北极星指标、闭环率/采纳率/成功率/人工介入率、KPI 趋势、价值核算、技能使用、模型成本归集、场景包与阶段门 |
| 治理与审计 | `/governance` | 哈希链审计日志（sha256 链）与校验、权限矩阵、动作分级、配额与成本、数据分类分级 |
| 场景工厂 | `/scenarios` | 四维评分与优先级矩阵、P0/P1/P2 场景卡、场景包、阶段门 M1–M4 检查清单（可勾选） |
| 账号管理 | `/accounts`（仅超级管理员可见/可访问） | 新增账号、编辑姓名/角色/部门/职务/头像色/说明、启用/停用、角色调整（默认权限随之切换）；保护规则：不能停用当前登录账号、至少保留一个启用的超级管理员；账号变更即时生效并写审计（`account.create` / `account.update`） |
| 设置 | `/settings` | 租户/部署模式、工厂与产线、七类核心用户 + 超级管理员账号列表、平台参数（IT/OT 与超级管理员可编辑）、模型接入说明 |

### 2.1 关键设计落地

- **AI 对话（Codex 风格）**：像 Codex 一样以对话方式完成闭环——消息先写入会话 → 意图路由（查询 / 场景技能 / 知识库兜底）→ 复用确定性任务执行器（创建任务单 → 执行 → 产物 / 审批）→ 返回带步骤、引用、产物卡片和审批提示的回复。写操作仅在生成草案后进入审批，审批状态在对话中实时回显；多轮对话自动继承上一轮同场景对象（如“再生成一份工单草案”仍针对 M-101）。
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

### 2.2 企业系统集群与跨系统综合调度（2026-12-29 增补）

> 目标：把连接器从“契约空壳”建设为**可查询、可追溯、可受控写回的模拟业务系统**，让模型配置后能真正进行跨系统综合调度，演示与交付更可信。

- **11 套系统实例（`mock_resources` 表，共 55 类资源 / 460 条业务记录，按系统自动建索引）**
  - **MES**：生产工单 13、工序报工 15、批次记录 6、产线与工位 5、停机事件 8、日产出与 OEE 14；
  - **ERP**：物料主数据 12、库存 12、采购订单 8、供应商 8、销售订单 8、生产 BOM 6、月度经营 6；
  - **PLM**：图纸与工艺文件 9、零部件 8、EBOM 10、工程变更 ECO 6、标准规范 5、设计工艺参数 8；
  - **QMS**：检验单 10、缺陷记录 5、客诉 2、8D 报告 5、CAPA 6、SPC 控制计划 5；
  - **CMMS / EAM**：设备台账 7、维修工单（与既有工单/审批回执同步）、点检记录 12、维保计划 6、备件库存 8、故障记录 8、作业许可 5、隐患台账 6；
  - **LIMS**：样品登记 8、油液化验 6、材料检测 4、检测仪器 5；
  - **SCADA**：实时测点 15（基于确定性传感器序列实时值 + 煤气安全测点）、报警记录、控制器节点 6；
  - **OPC UA**：地址空间节点 19、会话 3、订阅 4；**MQTT**：主题 9、最近消息 12、边缘节点 4；
  - **TSDB**：测点表 13、24h 统计 13、分区域能耗序列 40、查询模板 4；
  - **WMS**：仓库 3、批次库存 12、入库单 6、出库单 6、库存流水 8。
- **系统工作台**：`/systems` 集群总览（资源 / 记录 / 协议统计）；`/systems/:id` 展示系统元数据、资源卡片、可搜索表格、行详情抽屉、健康检查；SCADA / TSDB 内置**时序数据浏览器**（EChart 趋势 + 预警/报警阈值线）；QMS / CMMS 提供**受控写草案**（工单 / CAPA）。
- **受控写闭环**：草案 → `createApproval`（预览、影响评估、幂等键）→ 人工审批（按角色）→ `decideApproval` 写回 `work_orders` / `mock_resources` → 回执（`CMMS-ACK-*` / `QMS-ACK-*`）→ 系统工作台资源列表即时可见，全流程写审计链。
- **综合调度台（连接与模型 → 综合调度）**：选择 6 个跨系统场景之一（M-101 振动异常、B20261218 质量追溯、订单齐套与交付风险、高能耗异常、ECO-2026-004 变更影响、M-101 检修安全合规），选择 `auto` 自动路由或指定任一已配置模型，点击「开始综合调度」：
  1. 模型路由（按数据敏感度 / 任务类型）并计入模型用量、tokens、成本；
  2. 按场景编排 **5–9 步跨系统只读工具调用**（SCADA / TSDB / OPC UA / LIMS / CMMS / ERP / WMS / MES / QMS / PLM），每步展示系统、协议、查询、返回记录（可展开数据表）、关键发现、摘要与耗时；
  3. 生成**洞察与风险**（风险 / 关注 / 有利 / 信息分级）与 Markdown **综合结论**、建议动作；
  4. 自动保存**跨系统综合调度报告**交付物（`dispatch_report`，交付中心可检索、预览、签署、归档、下载），写入 `dispatch_runs` 调度历史；
  5. 设备诊断与质量追溯场景自动生成**受控写审批草案**（CMMS 工单 / QMS CAPA），审批通过后写入对应模拟系统并返回回执。
- **模型配置真实参与**：未配置外部 LLM 时使用厂内模型路由 + 确定性工具/模板（`provider=local`）；配置 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL` 后 `tryLlmEnhance` 会追加「模型解读」，模型用量与配额同步累加。

### 2.3 DeepSeek 大模型接入与跨系统 AI 问答（2026-12-30 增补）

- **本地配置**：`industrial-workbench/.env.local`（已被 `.gitignore` 的 `.env.*` 忽略，不进入版本库、不随代码提交）：
  ```bash
  LLM_BASE_URL=https://api.deepseek.com
  LLM_API_KEY=<DeepSeek 官方 API Key，仅保存在本地>
  LLM_MODEL=deepseek-chat
  ```
  服务启动时 `loadLocalEnv()` 加载（已存在的环境变量优先，不覆盖部署环境显式注入的值）；也可用同名环境变量直接注入。
- **系统问答服务**（`server/src/services/systemQaService.js`）：以 OpenAI 兼容 Chat Completions（DeepSeek 官方支持 tools / function calling）让模型通过 **8 个只读工具**按需读取 11 套企业系统与知识库：
  `list_systems`（系统目录）· `read_all_systems`（一次读取全部 11 套系统资源与样例）· `system_overview`（指定系统资源与样例）· `query_resource`（按关键词查询任意系统资源）· `get_series`（SCADA / TSDB 测点 24h 统计）· `list_dispatch_scenarios` · `run_dispatch_scenario`（只读预览综合调度，不写审批/交付物）· `search_knowledge`（检索工业知识库现行条款、版本与生效日期）。
  工具结果回传模型继续推理（多轮循环），最终回答必须基于工具返回的真实数据；服务端记录工具调用轨迹、实际读取的系统集合、tokens 用量（含 DeepSeek `usage`）、轮次与耗时，写入 `system_qa_runs` 表与审计 `systems.qa`，并累计到模型用量统计。支持输出被 max_tokens 截断时自动续写，保证长回答完整覆盖 11 套系统。
- **API**：`GET /api/systems/qa/status`（配置状态 / 模型 / 系统与资源统计，不返回密钥）、`POST /api/systems/qa`（`{ question, modelCode? }`，返回 answer / trace / systemsRead / systemsAll / usage）、`GET /api/systems/qa/runs`、`GET /api/systems/qa/runs/:id`。
- **前端**：`web/src/components/SystemQaPanel.tsx`，**统一放在 AI 对话界面**（`/chat` 顶栏「跨系统数据问答」按钮与欢迎页「跨系统数据问答（读取全部企业系统）」入口，URL `/chat?qa=1`）：模型状态（DeepSeek · deepseek-chat 已连接）、5 个示例问题、提问框、回答 Markdown（已增强标题 / 表格 / 分隔线渲染）、`已读取系统 11/11` 覆盖标记、可展开工具调用轨迹、最近问答历史。系统集成界面不再展示问答面板：`/systems` 仅保留「前往 AI 对话 · 跨系统问答」按钮，连接与模型 →「企业系统」页签只展示系统集群。AI 对话内同时保留跨系统系统数据问答意图（"读取全部系统 / 各系统概况 / 企业系统数据"等），自动走同一 DeepSeek 工具调用并渲染工具步骤与「已读取系统 11/11 套」。综合调度与任务执行的 `tryLlmEnhance` 随外部模型配置启用「模型解读」（`provider=openai-compatible+local`）。
- **真实 DeepSeek 验证（2026-12-30，`npm run test:qa` 6/6 通过）**：`deepseek-chat`（API 响应 `deepseek-flash`）
  - 「读取全部 11 个企业系统」：2 轮 / 2 次工具调用（`list_systems` → `read_all_systems`）→ **已读取系统 11/11**、13,558 tokens、5.7 s；回答逐一覆盖 MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT / TSDB / WMS，并引用真实数据（如 MES 工单 `MO-20261228-PM01`、QMS 缺陷 `QF-20261218-03`、SCADA `M101-VIB-X = 7.611 mm/s`、LIMS 水分 0.16% 等）；
  - 「M-101 振动报警涉及哪些系统」：7 轮 / 18 次工具调用（`run_dispatch_scenario` + 多次 `query_resource` / `get_series`）→ 读取 8 套相关系统、57,259 tokens、13.2 s，给出故障判断、备件与生产影响；
  - AI 对话入口同一问题：已读取系统 11/11、18 次工具调用、13,918 tokens；综合调度 `energy_ops` 由 DeepSeek 生成「模型解读」（`provider=openai-compatible+local`）。
  - 报告：`e2e/system-qa-acceptance-report.json`；截图：`e2e/screenshots/qa-01-panel.png` ~ `qa-05-dispatch-model.png`。

### 2.4 智能体专家与技能资产：去使用、对话创建、导入与上架（2026-12-30 增补）

参考 **WorkBuddy 专家**的自定义专家体验与 **晓伴源码**技能中心（`plugins/skills` 的 `SkillCreate` / `SkillInstall` / `SkillPublish`：创建专属技能、文件上传/在线编辑、上架到商店/下架；`plugins/consultant` 的员工/专家管理），完成以下能力：

- **智能体「去使用」对话**
  - 内置 8 个智能体补齐对话人设（`seed/agentProfiles.js`）：`tagline`、`openingMessage`、`systemPrompt`、`suggestions`（3-4 个建议问题）、`avatarColor`、来源/创建者；既有数据库在 `migrate()` 中自动补齐（不覆盖用户配置）。
  - 智能体卡片新增「去使用」按钮 → 进入 `/chat?agent=<id>`：展示智能体欢迎页（头像、名称、授权等级、关联场景、关联技能、开场白、建议问题）；发消息后 `chat_sessions.agent_id` 绑定智能体，`askAgent` 将智能体人设 + 系统提示词 + 关联技能（名称/适用/验收规则）+ 多轮历史注入 DeepSeek 工具调用循环（可读取 11 套企业系统与知识库条款），回复展示智能体名称/头像、工具步骤、「已读取系统 x/11」、tokens 与耗时；会话列表标注「智能体 xxx」；侧栏/顶栏显示智能体标识与关联技能。
  - 支持自定义智能体上线/下线（`PATCH /api/agents/:id`），下线后不可对话；支持列表/详情返回 `skillNames` 与 `skillDetails`。
- **对话创建智能体（类似 WorkBuddy 专家）**
  - `POST /api/agents/draft`（`{ messages, current? }`）：DeepSeek 基于多轮对话与当前草稿生成/修改结构化配置：`name / tagline / description / level / scenarioKey / modelCode / skills（从技能中心已上架/全部技能中选择并映射 id）/ systemPrompt / openingMessage / suggestions / workflow / avatarColor` + `reply`；服务端做字段校验与修正（非法模型→auto、无效技能过滤、颜色/等级/场景兜底）；外部模型不可用时自动回退本地模板（标记 `usedFallback`），仍可完成创建。
  - `POST /api/agents` 创建并上线/保存草稿（自动编码 `AG-CUSTOM-NN`、写入审计 `agent.create`）；前端 `components/AgentCreateDrawer.tsx`：左侧多轮对话（含 3 个示例）、右侧可编辑草稿表单（名称/定位/简介/等级/场景/模型/关联技能/开场白/系统提示词/建议问题/编排流程/头像色）+「保存为草稿 / 创建并上线」，创建后卡片即时出现并可「去使用」。
- **技能创建（对话式）、导入、上架（参考晓伴技能包流程）**
  - 数据模型：`skills` 表增量字段 `status`（未上架/已上架/已下架）、`source`（内置/对话创建/导入）、`tags_json`、`author_id`、`published_at`、`created_at`、`updated_at`；8 个内置技能初始均为「已上架 / 内置」。
  - **对话创建**：`POST /api/skills/draft`（`{ messages, current? }`）由 DeepSeek 生成 SKILL.md 草稿（YAML front-matter：name / description / author / version + 标题/用法示例/能力范围/输入契约/输出契约/数据源与工具/确定性校验（验收规则）/回滚）及结构化字段；`POST /api/skills` 保存（未上架草稿 / 直接上架）；多轮对话可继续调整；不可用时本地模板回退。前端 `components/SkillCreateDrawer.tsx`：左侧对话 + 右侧全字段可编辑（含 SKILL.md 文本编辑与渲染预览）+「保存为草稿 / 保存并上架」。
  - **导入**：`POST /api/skills/import`（`{ content, filename?, publish? }`）支持 **SKILL.md**（YAML front-matter + Markdown，解析标题、输入/输出契约表格或列表、验收规则、回滚）与 **JSON 技能定义**；导入默认「未上架」（可勾选立即上架），来源标记「导入」并写审计 `skill.import`；前端 `components/SkillImportModal.tsx` 支持选择本地 `.md/.markdown/.txt/.json` 文件（FileReader）或粘贴内容、一键填入示例 SKILL.md。
  - **上架 / 下架**：`POST /api/skills/:id/publish`（status=已上架、lifecycle=已发布、published_at）与 `/unpublish`（status=已下架），写审计 `skill.publish` / `skill.unpublish`；技能卡片及详情抽屉均可上架/下架，显示上架状态、来源（内置/对话创建/导入）、作者与上架时间；支持按上架状态筛选、统计「已上架」数量、导出 SKILL.md、运行评测；导入/创建的技能可被智能体创建时关联，并在对话中注入技能验收规则。
- **验收（`npm run test:studio`，8 / 8 通过，真实 DeepSeek）**
  - 8 个种子智能体卡片均显示「去使用」；设备诊断智能体欢迎页（开场白/关联技能/3 个建议问题）→ 点击问题进入真实 DeepSeek 多轮工具调用对话（最近一次 16 次工具调用、读取 8 套相关系统、约 7.6 万 tokens；模型每次规划略有差异），回复带智能体名称/头像/步骤/模型信息，会话绑定 `agent_id`；安全培训助手「去使用」进入其专属欢迎页。
  - 对话创建智能体：输入「创建专注高炉喷煤能耗分析专家，叫能耗管家…」→ DeepSeek 生成草稿（可编辑）→「创建并上线」→ 新卡片 `AG-CUSTOM-01 能耗管家`（来源 对话创建、已上线、关联技能 1 个、建议问题 4 个）→「去使用」→ 以「能耗管家」身份真实对话成功。
  - 对话创建技能：示例「设备润滑管理技能」→ DeepSeek 生成完整 SKILL.md 草稿 →「保存并上架」→ 列表出现「设备润滑管理」（key 由模型生成，如 `lubrication-management`；设备 · L2 · v1.0.0 · 已上架 · 对话创建）。
  - 导入技能：上传 `SKILL.md` 文件（`bearing-lubrication-check` 轴承润滑检查）→ 解析 front-matter / 输入契约表格 / 验收规则 / 回滚 → 状态「未上架 · 导入」→ 点击「上架」→ API 返回「已上架」与上架时间。
  - 跨系统问答迁移：`/systems` 与 连接与模型 →「企业系统」页签不再展示跨系统问答面板；`/systems` 提供「前往 AI 对话 · 跨系统问答」按钮；`/chat` 顶栏与欢迎页入口进入跨系统数据问答模式（通用欢迎页 10 张快捷卡片不变），读取全部 11 套系统（11/11）并展示工具轨迹；审计链校验通过（`agent.create`、`skill.create`、`skill.import`、`skill.publish` 均有记录）。详细报告：`e2e/agents-skills-acceptance-report.json`；截图 `e2e/screenshots/as-01…as-13`。

### 2.5 平台更名与超级管理员账号（2026-12-30 增补）

- **平台更名**：平台名称由「工业 AI 工作台」更名为「**数智江海·工业工作台**」。
  - 界面：登录页标题与 logo（“数”）、顶栏品牌、`<title>`、设置页版本说明、AI 助手/助手消息名称、加载/错误提示、模型/智能体/技能创建与问答提示词、智能体创建者默认名等统一更新；技术标识（目录名、包名、DB 文件名、localStorage 键、服务名 `industrial-workbench-server`、旧规划文档与既有演示视频文件名）保持不变。
  - 启动器/桌面入口：`launcher/workbench-launcher.mjs` 文案与桌面入口 `Name` / `Comment` 更新为「数智江海·工业工作台」（`Name[en]=Shuzhi Jianghai Industrial Workbench`），`launcher/README.md`、`README.md`、`docs/` 标题与说明同步更新（旧演示视频为更名前录制，文件名保留；文档内注明更名说明）。
  - 后端 `/api/bootstrap` 返回 `platformName: "数智江海·工业工作台"`；启动日志与 404 提示使用新平台名。
- **超级管理员账号（`u_admin`）**：
  - 种子账号：`id=u_admin`、姓名「超级管理员」、角色 `admin`（`ROLES` 新增「超级管理员」）、岗位「平台超级管理员」、部门「数字化部」、权限 `['*']`、状态「启用」；权限矩阵新增 `p_admin`（平台全部模块 / 账号与角色管理 / 审批全部动作 / 系统参数配置 / 连接器与模型 / 技能与智能体 / 审计查看）。登录页账号列表超级管理员优先展示，共 7 类核心用户 + 超级管理员 = 8 个内置账号；既有数据库启动时由 `migrate()` 自动补齐账号、状态列与权限项（新建库由种子写入）。
  - **拥有所有权限**：审批 `canApprove` 对全部审批角色放行（后端 `approvalService` + 前端 `ApprovalCard`）；平台参数设置（`PATCH /settings/:key`）允许 IT/OT 与超级管理员；阶段门检查项允许厂长/ITOT/超级管理员；工作台快捷应用对超级管理员展示全部 8 个；审批/运营/治理/交付/系统/模型/账号等模块全部可见可用（仍遵守三条红线、审批回执与审计留痕，不提供绕过审计或直连控制层的写权限）。
  - **账号管理（仅超级管理员）**：侧边栏新增「账号管理」（仅 `role=admin` 可见，路由 `/accounts`，非超管访问显示无权限提示且不调用接口）；页面含账号统计（总数/启用/停用/启用超管数）、搜索、账号列表、新增账号（账号 ID 自动生成或自定义、姓名、角色、岗位、部门、说明、头像颜色）、编辑账号（改姓名/角色/部门/职务/说明/头像色/状态）、启用/停用（Popconfirm 二次确认）。角色变更自动切换默认模块权限（`ROLE_PERMISSIONS`）；新账号可在登录页选择登录，停用账号从登录页隐藏、`getActor` 拒绝其请求（接口 401）、`/session/switch` 返回 403。保护规则：不能停用当前登录账号；必须至少保留一个启用的超级管理员（不能停用/降级最后一个超管）。账号变更写审计 `account.create` / `account.update`。
  - **API**：`GET /api/admin/users`（列表+统计+角色，仅超级管理员）、`POST /api/admin/users`、`PATCH /api/admin/users/:id`（均仅超级管理员；其他角色 403）；`GET /api/bootstrap` 仅返回启用账号且超级管理员优先，并补充 `status/createdAt/isSuperAdmin/platformName`；`POST /api/session/switch` 拒绝停用账号。
  - **验收**：`npm run test:admin` **8 / 8 通过**（真实浏览器：登录页新品牌/8 账号/旧名消失 → 登录超级管理员 → 工作台品牌与「账号管理」菜单 → 新增账号 `u_planner2 李计划`（计划/供应链）→ 编辑为 `李质量 / 质量工程师`（权限随角色切换）→ 停用后登录页隐藏、`/session/switch` 403、接口 401 → 重新启用后可登录 → 非超管不可见/不可访问账号管理 → 超级管理员审批中心无“无权审批”提示、设置页参数可编辑 → 审计含 `account.create/account.update` 且哈希链有效）。单测 `tests/admin.test.mjs` 3 项（共 32 项）覆盖种子/迁移、全权限放行、账号 API 全流程与保护规则。报告：`e2e/brand-admin-acceptance-report.json`；截图：`e2e/screenshots/ad-01…ad-09`。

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
| AI 对话 | `GET /chat/suggestions`、`GET /chat/sessions`、`POST /chat/sessions`（可带 `agentId` 绑定智能体）、`GET/PATCH/DELETE /chat/sessions/:id`、`POST /chat/sessions/:id/messages`（请求体 `{ content, scenarioKey?: 'auto'|场景key, modelCode? }`；绑定智能体的会话由智能体人设 + 关联技能 + 只读系统/知识库工具回答） |
| 知识与语义 | `GET /knowledge`、`GET /knowledge/:id`、`GET /knowledge/search`、`GET /semantic/equipment`、`GET /equipment/:id/series`、`GET /semantic/metrics`、`GET /data-quality` |
| 技能/智能体/评测 | `GET /skills`（含 `status`/`source`）、`GET /skills/:id`、`POST /skills/:id/evaluate`、`POST /skills/draft`（对话创建草稿）、`POST /skills`、`POST /skills/import`、`POST /skills/:id/publish`、`POST /skills/:id/unpublish`、`GET /agents`、`GET /agents/:id`、`POST /agents/draft`（对话创建专家）、`POST /agents`、`PATCH /agents/:id`（编辑/上线/下线）、`GET /evaluations` |
| 连接与模型 | `GET /connectors`、`POST /connectors/:id/test`、`GET /models`、`POST /models/route-preview` |
| 企业系统 | `GET /systems/overview`、`GET /systems/:id/overview`、`GET /systems/:id/resources/:resource`（`?q=` 搜索）、`GET /systems/:id/resources/:resource/:key`、`GET /systems/:id/series?measurement=`、`POST /systems/:id/drafts`（受控写草案 → 审批） |
| 跨系统 AI 问答 | `GET /systems/qa/status`、`POST /systems/qa`（`{ question, modelCode? }`）、`GET /systems/qa/runs`、`GET /systems/qa/runs/:id` |
| 综合调度 | `GET /dispatch/scenarios`、`POST /dispatch/run`（`{ scenarioKey, modelCode, question }`）、`GET /dispatch/runs`、`GET /dispatch/runs/:id` |
| 运营/场景 | `GET /operations/overview`、`GET /scenarios`、`GET /scenarios/:key`、`POST /gates/:id/toggle` |
| 治理 | `GET /audit`、`GET /audit/verify`、`GET /permissions`、`GET /quotas`、`GET/PATCH /settings` |
| 账号管理（仅超级管理员） | `GET /admin/users`（账号列表 + 统计 + 角色）、`POST /admin/users`（新增账号）、`PATCH /admin/users/:id`（编辑 / 角色调整 / 启用 / 停用） |

---

## 4. 目录结构

```
industrial-workbench/
├── server/                     Node.js 24 + Express + 内置 node:sqlite
│   ├── src/
│   │   ├── index.js            应用装配、静态托管、错误处理
│   │   ├── db.js               schema（41 张表）与工具
│   │   ├── constants.js        角色、状态、动作等级等
│   │   ├── seed/               种子数据（base / knowledge / business / skills / agentProfiles 内置专家对话人设）
│   │   ├── domain/             确定性引擎（kpi / timeseries / spc / retrieval / diagnostic / eightd / sop / production / safety / energy / kitting）
│   │   ├── services/           任务执行器、对话服务（chatService，含智能体会话/跨系统问答意图）、审批状态机、模型网关、审计链、序列化；
│   │   │                       systemCatalog / systemSeed / systemHub（11 套企业系统实例与资源查询）、dispatchService（6 场景综合调度）；
│   │   │                       systemQaService（DeepSeek / OpenAI 兼容工具调用跨系统问答 + askAgent 智能体对话）；
│   │   │                       studioService（对话创建智能体/技能草稿、SKILL.md 导入解析、创建/上架/下架）
│   │   └── routes/             api.js（业务路由）、catalog.js（知识/技能/智能体/连接/模型/治理）、chat.js（AI 对话）、systems.js（企业系统与综合调度）、admin.js（超级管理员账号管理）
│   └── data/workbench.db       SQLite 演示数据库（首次启动自动生成）
├── web/                        React 18 + TypeScript + Vite 5 + Ant Design 5 + Redux Toolkit + ECharts
│   └── src/
│       ├── pages/              22 个页面（含 ChatPage / SystemsPage / SystemWorkspacePage / AccountsPage）+ pages/apps/ 8 个场景应用
│       ├── components/         任务卡、审批卡、交付物查看器、执行步骤、引用、通用组件、图表、DispatchConsole（综合调度台）、SystemQaPanel（在 AI 对话界面使用的 DeepSeek 跨系统问答）、AgentCreateDrawer / SkillCreateDrawer / SkillImportModal（对话创建与导入）
│       ├── api/  store/  theme/  styles/  utils/
├── skills/                     8 个工业技能包 SKILL.md（与晓伴技能包格式同构）
├── tests/                      单测（domain.test.mjs + chat.test.mjs + systems.test.mjs + systemQa.test.mjs + studio.test.mjs + admin.test.mjs，共 32 项，node:test）
├── e2e/                        端到端验收：acceptance.mjs（全量回归）+ chat-acceptance.mjs（场景矩阵与 AI 对话）+ systems-acceptance.mjs（企业系统与综合调度）+ system-qa-acceptance.mjs（真实 DeepSeek 跨系统问答）+ agents-skills-acceptance.mjs（智能体去使用/对话创建专家/技能创建导入上架/问答迁移）+ brand-admin-acceptance.mjs（平台更名 + 超级管理员 + 账号管理）+ demo-video.mjs（1080P 演示视频录制）
├── launcher/                   一键启动器（start/stop/status/logs/reset/install-desktop 等）
├── .env.local                  本地模型凭证（gitignore，不进入版本库；示例见 2.3 节）
└── package.json                根脚本（launch / test / test:e2e / test:chat / test:systems / test:qa / test:studio / test:admin / build）
```

---

## 5. 环境变量

| 变量 | 说明 |
| --- | --- |
| `PORT` | 后端端口，默认 `8787` |
| `WB_DB` | SQLite 数据库路径，默认 `server/data/workbench.db` |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 可选：OpenAI 兼容网关 / DeepSeek 官方 API（`https://api.deepseek.com` + `deepseek-chat`）；配置后任务执行与综合调度会调用外部模型做「模型解读」，跨系统 AI 问答通过工具调用读取 11 套企业系统，失败/未配置时任务自动回退本地结果（问答返回 503 提示）。也可写入本地 `industrial-workbench/.env.local`（gitignore，不提交），服务启动时自动加载；部署环境环境变量优先 |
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

- 演示数据为零外部依赖的本地确定性数据：11 套业务系统内置实例（55 类资源 / 460 条业务记录，含工单、库存、BOM、检验、台账、测点、时序等）与确定性时序；真实部署时仅需将连接器 endpoint 与凭证替换为现场 OPC UA / MQTT / MES / CMMS 等真实系统地址，调度编排、审批与审计逻辑保持不变。
- 模型调用默认使用本地确定性引擎（无需外网）；本机已通过 `.env.local` 接入 DeepSeek 官方 API（`deepseek-chat`）用于跨系统 AI 问答与模型解读增强；部署到客户现场时建议通过环境变量注入密钥（或改用厂内私有模型网关），`.env.local` 不进入版本库。
- 多租户隔离、边缘 Runner 远程纳管、应用/技能市场、伙伴认证与计费结算属于第 2–3 年能力（规划第 3 册阶段二/三），本版已完成数据模型与界面骨架预留（模型配额、权限矩阵、场景包、阶段门）。
- 生产部署建议按 IEC 62443 划分 IT/DMZ/OT 区域，将后端与连接器置于受控区，OT 仅经只读网关；审计日志持久化并接入集中日志平台。
