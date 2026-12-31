# 数智江海·工业工作台（原名：工业 AI 工作台 / Industrial AI Workbench）V1.0

> **平台更名说明**：平台已更名为「数智江海·工业工作台」。下文除历史规划引用与更名前录制的演示视频文件名外，统一使用新名称。
>
> 基于《工业 AI 工作台》系列规划（三册 + 行业研究底稿）与晓伴源码平台骨架的全量实现。
> 以**任务单**为核心对象，围绕“任务单—上下文—技能—工具—审批—回执—复盘”的完整闭环，实现 **1+1+5+N** 架构：一个统一入口、一套可信底座、五类能力中心、N 个工业场景。

---

## 0. 一键启动器（推荐）

无需记多条命令：`launcher/` 提供零第三方依赖的启动器（Node 22.13+），自动检查环境/端口/依赖/前端构建，后台启动服务并打开浏览器。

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
- **中文输入法（搜狗/fcitx）排障**：启动器在 Linux 打开浏览器时会自动注入 `GTK_IM_MODULE=fcitx`、`QT_IM_MODULE=fcitx`、`XMODIFIERS=@im=fcitx`、`INPUT_METHOD=fcitx` 等环境变量（已有值优先，也可用 `WB_BROWSER_BIN` 指定浏览器），避免浏览器由开机门户脚本等最小环境启动时搜狗输入法在整个浏览器进程中失效。若已打开的浏览器无法输入中文，请先关闭该浏览器全部窗口，再双击桌面快捷方式或执行 `./launcher/workbench-launcher.sh open` 重新打开；验证方法：浏览器窗口处于前台时右下角出现搜狗状态栏、输入拼音出现候选窗并可上屏。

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

打开 http://127.0.0.1:5173/ （或生产单口 http://127.0.0.1:8787/），在登录页选择账号并输入密码登录（七类核心用户 + 超级管理员共 8 个内置账号）。

**登录认证（生产标准）**
- 服务端会话认证：`POST /api/auth/login` 校验密码（scrypt 哈希）后签发随机令牌，写入 **HttpOnly + SameSite=Strict** Cookie；API 客户端也可使用响应中的 Bearer Token。后续请求只信任服务端会话，不再接受 `X-User-Id`/query/body 指定身份，旧的免密切换接口 `/api/session/switch` 已移除，`?user=` 自动登录已删除。
- 初始密码：由 `INITIAL_PASSWORD` 环境变量提供（当前本地部署已在 `.env.local` 中配置，并同步写入 `server/data/initial-admin-password.txt`，权限 0600）；非生产环境未设置时使用开发初始密码 `Workbench@2026!`；生产环境未设置时自动生成强随机密码。请登录后立即通过右上角菜单修改密码。
- 密码策略：8-128 位且包含字母与数字（生产初始密码强制满足策略，每个账号独立随机盐哈希）；支持用户自助修改密码与超级管理员在账号管理中设置初始密码/重置密码。登录失败限流（默认 5 次/锁定 900s）；停用账号、改角色、重置密码会立即撤销目标账号全部会话；登出吊销当前会话。
- 反向代理部署建议设置 `TRUST_PROXY=true` 与 `COOKIE_SECURE=true`；完整环境变量见 `.env.example`。

| 用户 ID | 姓名 | 岗位角色 |
| --- | --- | --- |
| `u_op` | 王建国 | 一线操作工 / 班组长 |
| `u_process` | 李文博 | 工艺工程师 |
| `u_equip` | 张明远 | 设备工程师 |
| `u_quality` | 陈思雨 | 质量工程师 |
| `u_plan` | 刘志强 | 计划 / 供应链 |
| `u_manager` | 赵国栋 | 厂长 / 经营层 |
| `u_itot` | 周启航 | IT / OT / 数据团队 |

数据重置：`POST /api/dev/reset` 仅作为测试/演示工具，生产（`NODE_ENV=production`）默认禁用；测试环境需显式 `ENABLE_DEMO_RESET=true`，且仅允许本机回环地址 + 超级管理员/ITOT 的有效会话调用（重置后保留当前操作者会话）。生产运维请停止服务后使用 `launcher/workbench-launcher.sh reset` 离线重建种子库，或按备份/恢复流程操作。

### 生产构建

```bash
cd web && npm run build     # 输出 web/dist
cd ../server && npm start   # 若存在 web/dist，Express 会同时托管前端静态资源（单口 8787）
```

### 测试与验收

> 全量代码审核结论、修复项见 `docs/数智江海工业工作台-全量审核修复报告.md`；生产化上线改造（真实登录认证、审批职责分离、HMAC 审计链、种子口径统一、事务/自愈、E2E 隔离等）见 `docs/数智江海工业工作台-生产化上线改造报告.md`。

```bash
# 后端确定性引擎 + AI 对话 + 企业系统/综合调度/跨系统问答 + 智能体与技能 + 账号管理 + 生产认证/审批/审计/种子口径单元测试（87 项）
npm test

# 前端类型检查 + 生产构建
npm --prefix web run typecheck
npm --prefix web run build

# 端到端验收：npm 脚本通过 e2e/run-isolated.mjs 自动拉起独立临时数据库+随机端口的隔离实例，不触碰正在运行/演示库
npm run test:e2e       # 全量业务回归（acceptance.mjs）
npm run test:chat      # 场景优先级矩阵 + Codex 风格 AI 对话
npm run test:systems   # 企业系统集群 / 系统工作台 / 受控写 / 跨系统综合调度
npm run test:apps      # 模拟企业系统业务工作台（11 套系统看板/新建/流转/联动操作）
npm run test:hub       # 超级智能体中枢：插件目录/自然语言生成应用挂载/技能→智能体→应用/普通岗位治理/跨系统任务
npm run test:twin      # 数字孪生厂区：导航/KPI/图层/分区/搜索/设备详情/趋势/报警/隐患/诊断联动
npm run test:full      # 全功能逐项点击：全部导航/页面/Tab/开关/弹窗/抽屉/去重后入口
npm run test:qa        # 真实 DeepSeek 跨系统 AI 问答（未配置外部模型时自动 SKIP；E2E_REQUIRE_LLM=true 可强制要求）
npm run test:studio    # 智能体「去使用」/ 对话创建专家 / 技能创建导入上架（真实 DeepSeek）
npm run test:admin     # 密码登录认证 / 改密 / 超级管理员与账号管理 / 审批职责分离
npm run test:all       # 顺序运行上述全部端到端脚本（含 apps / hub / twin / full）
# 录制 1080P 全功能演示视频（v1 历史脚本；新交付视频请使用下方 v2 流水线）
npm run demo:video

# 演示视频 v2（2026-12-30 重制：真实 DeepSeek 预置 + 1080P 录屏 → 配音/专业烧录字幕/配乐/母带 → 封面与章节速览）
npm run demo:plan:v2      # 预生成 TTS 并输出各章节旁白时长计划（录制脚本按此控制章节时长）
npm run demo:video:v2     # 预置真实 DeepSeek 演示数据并录制 1080P 原片（约 7 分钟；DEMO_DRY=1 DEMO_SPEED=0.03 可快速走查）
npm run demo:voice:v2     # 检测 12 个章节时间窗 → 逐句旁白装配（tempo 1.00）→ SRT/ASS → 原创轻配乐 → loudnorm 母带 → 烧录专业字幕成片
npm run demo:assets:v2    # 从成片抽帧生成封面与 12 格章节速览
```

> 说明：以上 `demo:*` 录制脚本为历史视频录制流程（录制时使用旧免密登录与 `X-User-Id`）；平台现已升级为账号密码 + 服务端会话认证，直接用当前代码重跑前需按新 `/api/auth/login` 与当前登录页适配（已交付的演示视频成片与配音/字幕资产不受影响）。

端到端验收结果写入 `e2e/acceptance-report.json` / `e2e/chat-acceptance-report.json` / `e2e/systems-acceptance-report.json` / `e2e/system-qa-acceptance-report.json` / `e2e/agents-skills-acceptance-report.json` / `e2e/brand-admin-acceptance-report.json` / `e2e/twin-acceptance-report.json` / `e2e/full-click-acceptance-report.json`，关键截图保存在 `e2e/screenshots/`。

> 端到端隔离说明：隔离运行器设置 `E2E_ALLOW_RESET=true`、`INITIAL_PASSWORD=Workbench@2026!` 并继承 `.env.local`/环境变量中的模型配置；直接运行 `node e2e/<script>.mjs` 必须显式提供 `E2E_BASE`/`E2E_API`/`E2E_ALLOW_RESET=true`/`E2E_PASSWORD`，否则脚本会拒绝执行以防误清共享数据库。浏览器优先使用 `CHROME_PATH`，未设置时自动探测常见 Chromium/Chrome 路径与 Playwright 默认路径。`acceptance.mjs` 不再删除共享截图目录。

**演示视频（1080P · v2 重制，2026-12-30）**：输出到 `../demo/`：
- **`数智江海·工业工作台-功能演示-1080P.mp4`**（主交付）：1920×1080 / H.264 High L4.0 / 25fps / **7 分 07 秒（426.96s）** / 94.76 MB；视频约 1.66 Mbps（CRF18），音频 AAC 192k · 48 kHz 立体声；整体响度 **-16.25 LUFS / TP -0.89 dBTP**（mean -20.7 dB / max -1.0 dB）。内容覆盖：片头（新品牌）、第 1 章统一入口与角色工作台、第 2 章超级管理员与账号管理、第 3 章 AI 对话·跨系统数据问答（真实 DeepSeek 读取 11/11 系统）、第 4 章智能体中心（去使用 + 对话创建专家）、第 5 章技能中心（对话创建 SKILL.md + 导入 + 上架 + 评测）、第 6 章企业系统集群（MES / SCADA / TSDB）、第 7 章连接与模型·综合调度（M-101 9 步跨 8 系统 + 报告预览）、第 8 章 AI 对话·Codex 闭环、第 9 章任务与受控审批闭环（CMMS 回执）、第 10 章能力全景（应用/知识/交付/运营/治理/场景工厂/设置）、片尾。
- **配音与字幕（v2 升级）**：`zh-CN-YunyangNeural`（+5%）**62 句**逐句对齐 12 个时间窗（全部 tempo 1.00，无加速），每章旁白自然收束于章节结束前 2–3 秒；**专业字幕直接烧录**——思源黑体 Medium 44px、白字深色描边 + 底部渐变遮罩、单行/两行自适应；与旧版相比去掉了录屏内低质底部字幕条，字幕内容与旁白逐句一致、时间码与语音精确同步（含静态标题卡/片尾卡，已通过 CFR 归一化中间片确保烧录）；另附外挂 `数智江海·工业工作台-功能演示-字幕.srt`（62 句）。
- 原创轻配乐（D–Bm–G–A 柔和 Pad + 低音 + 稀疏琶音，约 -33 LUFS，低于人声约 17 dB）；`loudnorm` 归一化 + 母带微调（-16.24 → 最终 -16.25 LUFS）；原始录屏为 99 MB VP9 VFR（保留在 `/tmp/zhanlu/demo-v2/raw.webm`，不随库提交）。
- 封面与章节速览：`数智江海·工业工作台-功能演示-封面.png`（1920×1080 新品牌标题卡）、`数智江海·工业工作台-功能演示-章节速览.png`（片头 + 10 章 + 片尾共 12 格，带章节标签）。
- 历史录制流程说明（脚本需适配新认证后重跑）：`npm run demo:plan:v2` → `npm run demo:video:v2` → `npm run demo:voice:v2` → `npm run demo:assets:v2`；配置文件：`e2e/demo-narration-v2.json`（62 句旁白/章节时间窗）、脚本 `e2e/demo-video-v2.mjs`、`e2e/demo-voice-v2.mjs`、`e2e/demo-assets-v2.mjs`；报告 `e2e/demo-video-v2-report.json`、`e2e/demo-voice-v2-report.json`、`e2e/demo-assets-v2-report.json`。录制脚本会真实调用 DeepSeek 预置“读取全部 11 套系统”的跨系统问答与设备诊断智能体会话（录制时再实时演示对话创建智能体/技能），依赖 `.env.local` 模型配置与 `edge-tts`（`EDGE_TTS` 可指定路径）。
- 旧版 `工业AI工作台-功能演示-1080P*.mp4`、旧 SRT/封面/速览为**更名前历史版本**，保留在 `../demo/`，不作为本次交付主文件。

---

## 2. 功能地图

| 模块 | 路由 | 已实现能力 |
| --- | --- | --- |
| 登录 / 身份 | `/login` | 七类核心用户 + 超级管理员选择账号并输入密码登录（HttpOnly 会话 Cookie、登录失败限流、密码策略、退出吊销、三条红线与运行口径说明） |
| 角色工作台 | `/` | 角色化“我的任务 / 待办审批 / 快捷应用 / 北极星指标 / 最新经营指标 / 未关闭报警 / 风险隐患 / 最近交付物”；顶部**超级智能体中枢入口横幅 + 插件统计 + 示例一键预填**；已挂载的 AI 生成应用优先出现在快捷应用 |
| 超级智能体中枢（万物皆插件） | `/hub` | **一个底座 · 自然语言完成一切**：8 类插件统一目录（11 系统 / 12 工具 / 8 内置技能 / 8 内置智能体 / 内置+AI 生成应用 / 知识 / 模型）、统一挂载点（工作台快捷应用、应用中心、技能/智能体中心、中枢插件目录）；对话识别**技能创建 / 智能体生成 / 应用生成挂载**意图并生成草稿卡片，确认后沉淀/上架/挂载（普通岗位可生成并挂载应用；技能/智能体保存草稿，上架/上线需 IT/OT 或管理员确认）；支持“用该技能生成智能体”自动绑定新技能、“全部确认”多意图一次性沉淀；跨系统任务自动路由场景任务引擎（任务单/交付物/审批）或 DeepSeek 跨系统只读问答；应用页签支持下线/重新挂载/删除；插件变更与应用操作全审计 |
| AI 对话（Codex 风格） | `/chat` | 全局对话工作台：左侧会话列表（新建/切换/删除/自动标题）、欢迎页快捷提示；自然语言自动识别 8 个场景 + 查询意图（待办/任务/报警/交付物）+ 知识库条款兜底；多轮上下文继承；执行阶段动画 + 打字机式输出；可折叠步骤/引用、产物卡片预览、审批提示与关联任务联动；可指定场景与模型；会话按用户隔离并持久化（`chat_sessions` / `chat_messages`）。**跨系统数据问答统一在问答界面**：顶栏与欢迎页提供「跨系统数据问答」入口（`/chat?qa=1`）；从智能体中心「去使用」进入的会话绑定 `agent_id`，按智能体人设 + 关联技能 + 只读系统工具/知识库对话（多轮历史）；**中枢生成的技能/智能体/应用草稿与结果卡片也可在普通 AI 对话中直接确认/打开**（与 `/hub` 共用同一会话与卡片组件） |
| 任务与对话 | `/tasks`、`/tasks/new`、`/tasks/:id` | 任务状态机、五字段任务单向导、对话与执行轨迹（事件回放）、步骤/工具/中间结果、引用来源、交付物、审批卡、重新执行、取消 |
| 应用中心 | `/apps`、`/apps/:key` | 8 个内置场景应用 + **AI 生成应用（自定义挂载应用）**：设备点检与检修、质量分析与 8D、工艺 SOP 助手、生产报表与班前会、安全培训与合规（P0）；能耗优化、供应链齐套跟单（P1）；研发设计辅助（P2）；支持「AI 生成」筛选与「对话生成应用」入口；AI 生成应用运行页（`DynamicCustomApp`）展示 KPI、趋势图、多系统数据视图、筛选/详情抽屉/CSV 导出、应用内 AI 助手联动中枢 |
| 知识与数据 | `/knowledge` | 五类知识资产、条款级检索、语义模型（设备/测点/位号）、指标字典（ISO 22400）、数据质量报告、过期知识自动降级 |
| 技能中心 | `/skills` | 8 个内置技能包（全部「已上架」，契约/验收/回滚/Owner/生命周期/SKILL.md 与运行评测）；**对话创建技能**（DeepSeek 多轮生成 SKILL.md 草稿并可在右侧编辑后保存为草稿/保存并上架）、**导入技能**（上传本地 SKILL.md 文件或粘贴 SKILL.md / JSON，解析 front-matter 与输入/输出/验收规则）、**上架 / 下架**、导出 SKILL.md；卡片展示上架状态（已上架/未上架/已下架）、来源（内置/对话创建/导入）并支持筛选与统计 |
| 智能体中心 | `/agents` | 8 个内置智能体（L1/L2/L3、已注册/灰度，全部具备开场白、系统提示词与建议问题）；**「去使用」按钮**一键进入专属对话框（`/chat?agent=…`）；**对话创建智能体（类似 WorkBuddy 专家）**：多轮描述角色/擅长领域/语气/关联技能，DeepSeek 生成配置草稿（可编辑）→「创建并上线 / 保存为草稿」，自定义智能体支持上线/下线；可在创建时关联技能中心已上架技能 |
| 连接与模型 | `/connections` | **连接器（健康检查与数据契约）/ 综合调度 / 模型网关**三个页签；11 个连接器卡片可直接「进入系统」；7 个模型路由预览与模型注册表；企业系统统一跳转 `/systems`，配额与成本统一跳转 `/governance`（不再重复企业系统页签与配额大卡） |
| 数字孪生厂区 | `/twin` | **3D 交互式厂区大屏**：6 大功能分区/22 栋精细 3D 建模建筑（高炉/回转窑/热电厂式烟囱/煤气柜/冷却塔/变电架构/现代办公楼等）/道路/管廊/门岗，支持旋转/俯仰/缩放/沉浸模式；6 台平台真实设备（同步台账/12 个平台测点/报警）+ 17 个模拟物联感知点（环境/能源/安全/物流/门禁/公辅）；6 项 KPI（在线率/报警/OEE/能耗/隐患/系统接入）；图层开关（建筑/道路/管廊/设备/物联感知/报警脉冲）、分区筛选、设备搜索、缩放/拖拽/重置、刷新/自动刷新/沉浸模式；设备详情抽屉（指标卡、ECharts 趋势、阈值线、关联报警/隐患/工单、发起 AI 设备诊断跳转 `/apps/equipment?equipment=…`）；报警点击定位设备、隐患点击弹窗并定位分区 |
| 企业系统 | `/systems`、`/systems/:id` | 11 套内置业务系统实例：MES / ERP / PLM / QMS / CMMS / LIMS / SCADA / OPC UA / MQTT+Sparkplug B / TSDB / WMS；**点击进入默认打开「业务工作台」（沙箱可操作：看板 KPI、页签、查询筛选、新建单据、状态流转、详情抽屉、CSV 导出），「数据资源浏览」保留原 55 类资源 / 460 条记录查询、搜索、时序图与健康检查**；QMS / CMMS 仍保留受控写草案 → 审批 → 回执写入资源路径 |
| 跨系统 AI 问答 | `/chat`（跨系统数据问答模式；顶栏/欢迎页入口，`/chat?qa=1`） | 已配置的 DeepSeek / OpenAI 兼容大模型通过 8 个只读工具（list_systems / read_all_systems / system_overview / query_resource / get_series / list_dispatch_scenarios / run_dispatch_scenario / search_knowledge）读取 11 套企业系统与知识库；展示回答、已读取系统覆盖（11/11）、可展开工具轨迹、tokens 与历史记录；AI 对话内也自动识别「读取全部系统 / 各系统概况」等意图。系统集成界面（`/systems`）仅保留「前往 AI 对话 · 跨系统问答」跳转按钮；连接与模型不再重复企业系统视图 |
| 交付中心 | `/artifacts` | 交付物列表、结构化预览（8D/诊断/工单/操作卡/班前会/安全问答/考核/能耗/齐套/设计）、签署、归档、下载 |
| 审批中心 | `/approvals` | “建议—仿真—审批—执行—回执”状态机、影响预览、二次确认、幂等键、审批时间线与回执 |
| 运营看板 | `/operations` | 北极星指标、闭环率/采纳率/成功率/人工介入率、KPI 趋势、价值核算、技能使用、模型成本归集、场景包与阶段门 |
| 治理与审计 | `/governance` | HMAC-SHA256 哈希链审计日志 + 锚点（`audit_chain_state` 与锚点文件，可检测篡改/尾部截断/整表清空）与校验、权限矩阵、动作分级、配额与成本、数据分类分级 |
| 场景工厂 | `/scenarios` | 场景规划与阶段门唯一维护入口：四维评分与优先级矩阵、P0/P1/P2 场景清单、场景详情（任务链/基线目标/护栏）、场景包、阶段门 M1–M4 检查清单（可勾选）、「进入应用运行」直达 `/apps/:key` |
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
- **受控动作与审批**：写操作只生成结构化草案 → 约束校验与影响预览 → 人工审批（职责分离：申请人不能审批本人申请；按 `permissions` 的 `approvals:approve_work_order` / `approvals:approve_quality` / `approvals:approve_all` 授权，`admin` 拥有 `*`；IT/OT 默认无审批权限）→ 受控写入（CMMS/QMS/...）→ 回读回执。幂等键防重复提交；重复审批幂等返回；所有步骤写入审批时间线与审计链。
- **红线**：不提供任何直接写安全联锁/关键设备参数的接口；无审批不写生产系统；无未授权数据训练入口。
- **治理**：所有写操作写入 HMAC-SHA256 哈希链审计日志（`HMAC(key, prev_hash + seq/id/payload)`，链头写入 `audit_chain_state` 与数据库同目录锚点文件，密钥来自 `AUDIT_HMAC_KEY` 或 0600 权限的 `audit-hmac.key`），治理页可一键校验并识别篡改/截断/清空；权限矩阵显式标注“直接控制写”为无（红线）；技能/智能体/连接器/模型等管理写接口按 `permissions` 校验，侧边栏按角色权限收敛（保留只读使用与个人工作台）；按租户/工厂/模型统计配额与成本。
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


### 2.3 模拟企业系统业务工作台（2026-12-31 增补）

- **入口与定位**：`/systems` 点击任意系统卡片或连接器「进入系统」→ `/systems/:id` **默认进入业务工作台**（页头提供「数据资源浏览」切换保留原资源浏览/时序图/健康检查）。业务工作台是**沙箱模拟系统**：所有新建/流转/确认/发布操作仅写入 `mock_resources` 并记录平台审计日志（`system.action.*`），不向真实 ERP/MES/SCADA 或关键设备下发控制指令；真实连接器访问级别在页头单独标注（如「真实连接器：只读」），与模拟业务沙箱区分。
- **权限**：按角色开放模拟系统写权限——MES（操作工/工艺/计划/厂长/IT-OT/超管）、ERP（计划/厂长/IT-OT/超管）、PLM（工艺/厂长/IT-OT/超管）、QMS（质量/厂长/IT-OT/超管）、CMMS（设备/操作工/厂长/IT-OT/超管）、LIMS（质量/工艺/厂长/IT-OT/超管）、SCADA（设备/操作工/工艺/IT-OT/超管，仅报警确认/关闭）、OPC UA（设备/IT-OT/超管，只读读取/订阅管理）、MQTT（设备/IT-OT/超管，仅业务遥测发布，控制命令主题 DCMD/NCMD 拒绝）、WMS（计划/操作工/厂长/IT-OT/超管）、TSDB（只读查询/导出）。无权限角色显示只读查看提示，仍可查询、筛选、导出。
- **各系统基础功能**：
  - **MES**：生产工单 KPI/新建 → 下达 → 开工 → 报工（合格/不良数量，自动生成报工单、更新批次 FPY/质量状态与产线当前工单，按计划数量自动完工）→ 关闭；生产报工、批次追溯、产线状态页签。
  - **ERP**：销售订单新建/确认；采购订单新建/收货入库（自动增加库存、计算可用量/状态）；库存余额（低库存标记）、物料主数据、供应商页签。
  - **PLM**：图纸/文档新建/发布生效；工程变更 ECO 草稿 → 提交评审 → 批准/驳回 → 实施（受影响文档自动升版本并发布、受影响标准转为现行）；零件物料、BOM 结构页签。
  - **QMS**：检验单新建（合格/不良数校验，不合格自动生成缺陷记录）；缺陷处置/关闭；CAPA 新建 → 提交验证 → 验证关闭/退回整改；8D 报告页签。
  - **CMMS**：维修工单新建 → 派工 → 开始维修 → 完工（工时/说明）→ 验收全流程；故障上报；设备台账、点检记录、备件库存页签。
  - **LIMS**：样品登记 → 油液/材质结果录入（按阈值自动判定正常/异常、合格/不合格并生成检验单）→ 审核通过/退回复检；油液检测、材质检测、仪器台账页签。
  - **SCADA**：实时测点监控、报警中心确认/关闭、采集网关页签；仅监视处置，不写控制参数。
  - **OPC UA**：节点浏览与只读读取（模拟值+质量）、创建/取消订阅、会话页签；不写设备控制节点。
  - **MQTT / Sparkplug B**：主题订阅列表、模拟业务消息发布（更新消息记录/主题计数）、消息记录、边缘节点；控制命令类主题（DCMD/NCMD）禁止发布。
  - **TSDB**：只读时序查询（默认加载测点趋势图、统计/阈值、切换测点、导出 CSV）、测点目录、24h 统计、查询模板、能耗序列页签。
  - **WMS**：入库单新建 → 确认收货上架（增库存/写流水/新建 SKU）；出库单新建 → 确认拣货出库（库存校验/冻结保护/扣减/写流水）；库存批次冻结/解冻；入库单、出库单、库存流水、仓库主数据页签。
- **通用交互**：每个页签表格均支持关键字筛选、点击行查看详情抽屉、导出当前筛选结果为 CSV；新增/流转操作弹窗表单校验并在操作后自动刷新数据与 KPI。后端接口 `GET /systems/:id/app` 与 `POST /systems/:id/app/action`，服务实现 `server/src/services/systemAppService.js`，前端 `web/src/pages/SystemBizWorkspace.tsx`。
- **验证**：新增单测 `tests/system-app.test.mjs` 10 项（共 87/87 通过）；新增隔离端到端 `e2e/system-apps-acceptance.mjs`（`npm run test:apps`）7/7 通过：11 套业务工作台逐页签加载 + MES/CMMS/ERP/LIMS/WMS 全流程真实点击 + SCADA/OPC UA/MQTT/PLM/TSDB 交互，0 Console/Page 错误；既有 `systems-acceptance` 8/0、`full-click-acceptance` 15/0 回归通过。

### 2.4 超级智能体中枢 · 万物皆插件（2026-12-31 增补）

- **目标**：工业工作台作为“超级智能体中枢 / 一个底座”，把企业系统、工具、技能、智能体、应用、知识、模型统一抽象为可发现、可组合、可挂载的**插件**；实际工作者只通过自然语言对话即可完成技能创建、智能体生成、应用生成挂载与跨多系统任务。
- **入口**：左侧导航新增「超级智能体中枢」（`/hub`，所有登录角色可见）；顶部栏「中枢」按钮；工作台首页顶部中枢横幅（插件统计 + 进入中枢 + 示例一键预填）；AI 对话页顶栏与结果卡片亦可联动。
- **统一插件目录**（`GET /api/hub/plugins`，别名 `/api/plugins`、`/api/plugins/catalog`）：返回 `systems(11) / tools(12) / skills / agents / apps(内置 8 + AI 生成) / knowledge / models` 统一清单与 `counts`、`mountPoints`；支持 `?type=`、`?q=` 搜索；草稿状态 AI 生成应用仅创建者/管理员可见，已挂载应用对所有岗位可见。
- **自然语言统一路由**（`server/src/services/pluginHubService.js` 的 `routeHubIntent`，在 `chatService.handleChatMessage` 中优先于场景/查询分支，`/hub` 会话以 `scenarioKey:'hub'` 发送）：
  - **技能创建**：`帮我创建一个设备润滑管理技能并上架…` → 调用现有 `draftSkill`（DeepSeek/本地模板）生成草稿并规范命名，落库 `hub_drafts(kind=skill)`，返回草稿卡片；确认后调用 `createSkillRecord`，管理员/IT-OT 直接上架；普通岗位保存为未上架草稿。
  - **智能体生成**：`用该技能生成一个设备工程师智能体` → `draftAgent` 生成人设/建议问题/关联技能；若语句包含“该/这个/刚才/新技能”，自动绑定最近一次由中枢确认的技能；管理员/IT-OT 确认后直接上线，普通岗位存草稿。
  - **应用生成并挂载**：`帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台` → 规则引擎从白名单系统/资源/指标/图表生成 manifest（系统匹配、资源关键词匹配、单号过滤 `M-101/B.../WO-...`、KPI 计数/求和/需关注、能耗/测点趋势图、CSV/详情/AI 助手入口）；确认后 `createCustomApp` 落库 `custom_apps` 并挂载应用中心 + 工作台快捷应用 + 中枢插件目录。
  - **多意图**：一句话包含技能+智能体+应用时分别生成三张草稿卡片；“全部确认/都确认”一次性沉淀全部；草稿确认幂等（重复点击不重复创建），原草稿消息自动归档，新结果卡片避免重复。
  - **普通岗位治理**：所有登录角色可自然语言生成并挂载 AI 应用（仅只读聚合模拟资源）；技能/智能体可生成并确认保存草稿，但正式上架/上线需 `itot/admin`（沿用并满足现有 `/skills`、`/agents` 写接口 403 权限测试）；创建者/管理员可下线、重新挂载、删除自定义应用。
  - **兜底与跨系统任务**：`scenarioKey:'hub'` 时，未命中创建的请求走既有 8 大场景任务引擎（任务单/交付物/审批草案，如“诊断 M-101 振动升高并生成工单草案”），未命中场景时走 DeepSeek 跨系统只读问答；外部模型不可用时返回本地插件底座概况，不报错。
- **AI 生成应用运行**：`GET /api/apps/:key/workspace` 对自定义应用返回 `{custom:true, app, scenario, manifest, metrics, views, chart}`；`web/src/pages/apps/DynamicCustomApp.tsx` 渲染 KPI、趋势图（能耗模式按 `energy_series` 按日聚合近 10 天 kWh；测点模式使用 TSDB 测点序列）、多视图页签（字段渲染/关键字筛选/点击行详情抽屉/CSV 导出/进入原系统）；内置「应用内 AI 助手」输入与快捷按钮，自动携带应用上下文跳转 `/hub?q=…` 继续跨系统分析/任务。`AppWorkspacePage` 按 `ws.custom` 自动切换动态组件；应用中心显示 AI 生成标记/挂载状态并支持「AI 生成」筛选。
- **挂载点**：工作台 `/api/workbench` 的 `quickApps` 将已挂载自定义应用排在最前（`/workbench` 同时返回 `hubCounts`）；应用中心 `GET /api/apps`；中枢插件目录应用页签（打开/下线/挂载/删除）；技能/智能体结果卡片提供“用该技能生成智能体”“使用该智能体”等下一步入口。
- **数据与审计**：新增表 `custom_apps`（manifest、挂载状态、创建者、来源 prompt）与 `hub_drafts`（kind、draft、status、result）；写操作/草稿确认/应用挂载审计动作：`app.create`、`app.mount`、`app.unmount`、`app.delete`、`skill.create`、`agent.create`、`hub.draft.confirm`、`hub.draft.discard`；插件仅允许白名单系统/资源/字段/指标构建块，不执行任意脚本。
- **验证**：单测新增 `tests/hub.test.mjs` 9 项（共 **87/87** 通过），覆盖插件目录、应用生成、工作区聚合、能耗趋势、NL 路由→确认挂载、技能→智能体绑定、多意图全部确认、普通岗位治理、hub 兜底；新增隔离端到端 `e2e/hub-acceptance.mjs`（`npm run test:hub`）**8/0 通过**：中枢入口/插件目录、自然语言生成应用并挂载、动态应用数据/抽屉/导出、工作台/应用中心挂载生效、插件目录下线/重新挂载、创建技能并上架、用它生成智能体并自动绑定/上线/打开对话、普通岗位应用挂载与技能草稿治理、跨系统 M-101 任务闭环，全部 0 Console/Page 错误。

### 2.5 DeepSeek 大模型接入与跨系统 AI 问答（2026-12-30 增补）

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

### 2.6 智能体专家与技能资产：去使用、对话创建、导入与上架（2026-12-30 增补）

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

### 2.7 平台更名与超级管理员账号（2026-12-30 增补）

- **平台更名**：平台名称由「工业 AI 工作台」更名为「**数智江海·工业工作台**」。
  - 界面：登录页标题与 logo（“数”）、顶栏品牌、`<title>`、设置页版本说明、AI 助手/助手消息名称、加载/错误提示、模型/智能体/技能创建与问答提示词、智能体创建者默认名等统一更新；技术标识（目录名、包名、DB 文件名、localStorage 键、服务名 `industrial-workbench-server`、旧规划文档与既有演示视频文件名）保持不变。
  - 启动器/桌面入口：`launcher/workbench-launcher.mjs` 文案与桌面入口 `Name` / `Comment` 更新为「数智江海·工业工作台」（`Name[en]=Shuzhi Jianghai Industrial Workbench`），`launcher/README.md`、`README.md`、`docs/` 标题与说明同步更新（旧演示视频为更名前录制，文件名保留；文档内注明更名说明）。
  - 后端 `/api/bootstrap` 返回 `platformName: "数智江海·工业工作台"`；启动日志与 404 提示使用新平台名。
- **超级管理员账号（`u_admin`）**：
  - 种子账号：`id=u_admin`、姓名「超级管理员」、角色 `admin`（`ROLES` 新增「超级管理员」）、岗位「平台超级管理员」、部门「数字化部」、权限 `['*']`、状态「启用」；权限矩阵新增 `p_admin`（平台全部模块 / 账号与角色管理 / 审批全部动作 / 系统参数配置 / 连接器与模型 / 技能与智能体 / 审计查看）。登录页账号列表超级管理员优先展示，共 7 类核心用户 + 超级管理员 = 8 个内置账号；既有数据库启动时由 `migrate()` 自动补齐账号、状态列与权限项（新建库由种子写入）。
  - **拥有所有权限**：`*` 权限允许审批全部角色（仍须遵守职责分离，不能审批本人提交的申请；后端 `approvalService` + 前端 `ApprovalCard` 一致）；平台参数设置（`PATCH /settings/:key`）允许 IT/OT 与超级管理员；阶段门检查项允许厂长/ITOT/超级管理员；工作台快捷应用对超级管理员展示全部 8 个；审批/运营/治理/交付/系统/模型/账号等模块全部可见可用（仍遵守三条红线、审批回执与审计留痕，不提供绕过审计或直连控制层的写权限）。
  - **账号管理（仅超级管理员）**：侧边栏新增「账号管理」（仅 `role=admin` 可见，路由 `/accounts`，非超管访问显示无权限提示且不调用接口）；页面含账号统计（总数/启用/停用/启用超管数）、搜索、账号列表、新增账号（账号 ID 自动生成或自定义、姓名、角色、岗位、部门、说明、头像颜色）、编辑账号（改姓名/角色/部门/职务/说明/头像色/状态）、启用/停用（Popconfirm 二次确认）。角色变更自动切换默认模块权限（`ROLE_PERMISSIONS`）；新账号使用管理员设置的初始密码登录（首次登录不强制要求修改密码）；停用账号从登录页隐藏、已有会话立即失效（接口 401）、登录接口返回 403。保护规则：不能停用当前登录账号；必须至少保留一个启用的超级管理员（不能停用/降级最后一个超管）。账号变更写审计 `account.create` / `account.update`。
  - **API**：`GET /api/admin/users`（列表+统计+角色，仅超级管理员）、`POST /api/admin/users`、`PATCH /api/admin/users/:id`（均仅超级管理员；其他角色 403）；`GET /api/bootstrap` 未登录仅返回最小公开信息（启用账号的姓名/岗位/角色，不含权限与业务统计）；已登录返回完整启动数据与 `me`；`POST /api/session/switch` 已移除。
  - **验收**：`npm run test:admin` **8 / 8 通过**（真实浏览器：登录页新品牌/8 账号/旧名消失 → 选择超级管理员+输入密码登录 → 工作台品牌与「账号管理」菜单 → 新增账号 `u_planner2 李计划`（计划/供应链，设置初始密码）→ 编辑为 `李质量 / 质量工程师`（权限随角色切换）→ 停用后登录页隐藏、登录接口 403、已有会话立即 401 失效 → 重新启用后可登录 → 非超管不可见/不可访问账号管理 → 超级管理员审批中心无“无权审批”提示、设置页参数可编辑 → 审计含 `account.create/account.update` 且 HMAC 哈希链有效）。单测 `tests/admin.test.mjs` 3 项（共 87 项，另含 `tests/audit-fixes.test.mjs` 10 项、`tests/seed-consistency.test.mjs` 8 项、`tests/production-hardening.test.mjs` 7 项回归，覆盖登录认证/限流/改密、审批职责分离、HMAC 审计链与截断检测、种子口径一致性、模型分级与 llm 开关等）覆盖种子/迁移、全权限放行、账号 API 全流程与保护规则。报告：`e2e/brand-admin-acceptance-report.json`；截图：`e2e/screenshots/ad-01…ad-09`。


### 2.8 数字孪生厂区（2026-12-30 增补；2026-12-31 升级 3D 建模与沉浸视角）

- **定位**：在现有设备/测点/报警/隐患/KPI/能耗数据之上构建可复现的 3D 数字孪生厂区（苏州一号工厂），借鉴 IBM/西门子/三一重工/宝武数字孪生钢厂等“物理资产—虚拟模型—物联数据—分析告警—可视化驾驶舱”案例，落地为不依赖外部 3D 库的轻量 3D 图元引擎（`web/src/pages/twin3d.ts`）与可旋转/俯仰/缩放的交互大屏，并统一与平台真实业务数据联动。
- **厂区内容（可复现模拟场景）**：6 大分区（原料与喷煤区、烧结与炼铁区、机加与轧钢区、公辅动力区、仓储物流区、中控与研发区）、22 栋建筑（厂房/仓库/高炉/回转窑/空压站/煤气柜/变电所/中控楼/研发中心/门岗）、4 条主干道路、4 条管廊（煤气/蒸汽/压缩空气/循环水）、2 个门岗与绿化带。
- **设备与物联感知点（23 个点位）**：6 台平台真实设备（M-101 立式磨机、F-101 喷煤风机、K-201 2# 回转窑、H-301 三号高炉、V-201 热风阀、C-201 空压机）绑定真实台账、12 个平台测点（最新值/阈值/状态由确定性时序计算，另 H-301 3 个、V-201 1 个孪生辅助模拟指标）与报警；17 个模拟物联感知点（VOCs/噪声/污水/气象、变电站电表/空压站流量/蒸汽计量、煤气柜/消防泵/危化品库、AGV×2/地磅/成品库、东门门禁、冷却塔、机加上下料机器人），覆盖运行/预警/待机/检修/离线状态。
- **交互功能（全部实际点击验证）**：侧栏导航进入；6 项 KPI 卡；分区卡筛选（当前视图联动）；设备搜索；6 个图层开关（建筑/道路/管廊/设备/物联感知/报警脉冲）；地图缩放/拖拽/重置；设备点位与左侧设备列表点击打开详情抽屉（状态/健康度/关键指标卡/趋势切换 ECharts 与阈值线/设备信息/关联报警/同分区隐患/最近工单）；报警点击定位设备；安全隐患 Tab 点击弹窗并定位所属分区；刷新数据/自动刷新（30 秒）/沉浸模式；“发起 AI 设备诊断”跳转 `/apps/equipment?equipment=M-101` 自动带入设备；模拟物联点提供“查看连接与模型”入口。
- **API**：`GET /api/twin/overview`、`GET /api/twin/layout`、`GET /api/twin/devices/:code`、`GET /api/twin/trend/:code?metric=&points=`、`GET /api/twin/alarms?level=&status=&zoneId=`（全部需登录会话，只读）。
- **测试**：后端 `tests/twin.test.mjs`（4 项：KPI 与台账/能耗口径、布局坐标/编码合法性、真实+无测点+模拟设备详情与趋势、报警筛选/趋势边界）；端到端 `e2e/twin-acceptance.mjs`（7 步：导航/KPI/地图、分区/搜索/图层/缩放拖拽、点位→详情→指标趋势、设备列表/报警联动/隐患定位、API 筛选/刷新/自动刷新、沉浸模式放大缩小/旋转/俯仰/自动环绕/拖拽旋转/滚轮缩放/重置视角、诊断联动到设备应用）；详细报告 `e2e/twin-acceptance-report.json`。

### 2.9 模块去重与职责边界（2026-12-30）

| 模块 | 保留职责 | 本次整合 |
| --- | --- | --- |
| 连接与模型 `/connections` | 连接器接入/健康检查/数据契约、综合调度、模型网关路由预览与模型注册表 | 删除与 `/systems` 重复的「企业系统」Tab（改为页头「前往企业系统（11）」按钮）；删除重复的租户/工厂配额大卡（改为「查看配额与成本」跳转 `/governance`）；不再重复请求 `/systems/overview`、`/quotas` |
| 设置 `/settings` | 租户/部署模式、工厂产线、平台参数、角色概览、模型接入说明 | 删除重复的用户明细表与重复 `/bootstrap` 请求；改为角色概览 +「前往账号管理」/「查看权限矩阵」入口 |
| 运营看板 `/operations` | 北极星深度指标、闭环率/采纳率、模型用量与成本归集 | 「场景包与阶段门」由完整列表/进度条精简为摘要 +「前往场景工厂维护」链接，唯一维护入口归口 `/scenarios` |
| 应用中心 `/apps` 与应用工作台 `/apps/:key` | 应用运行入口与运行界面 | 移除与场景工厂重复的三项评分标签；AppWorkspace 重复的完整场景卡/基线/目标/工作流改为紧凑「场景上下文 + 护栏与红线」并提供「查看场景规划详情」跳转 `/scenarios?key=…` |
| 场景工厂 `/scenarios` | 场景规划/优先级矩阵/场景包/阶段门唯一维护入口 | 支持 `?key=` 预选场景；详情增加「进入应用运行」直达 `/apps/:key` |
| 知识数据质量 | 知识/语义/编码/量纲维度检查 | 连接器可用率、审计链完整性不再重复渲染为检查项，改为归口说明与跳转链接（`/data-quality` API 与综合评分保持兼容） |
| 审批/任务详情 | 审批中心全局列表；任务内嵌入本任务审批 | 后端 `/approvals` 支持 `taskId` 参数，任务详情只拉取本任务审批，不再全量拉取后前端过滤 |
| 新建任务 `/tasks/new` | 五字段任务单表单 | 修复首屏/切换场景重复请求 `/apps/quality/workspace` 的问题，仅在质量场景按需加载并清理空 if 死代码 |
| 导航/bootstrap | 登录态与计数刷新 | AppLayout 不再随每次路由点击重复请求 `/bootstrap`，改由登录/操作后 `refreshTick` 驱动；公开用户视图与权限常量统一为单一来源 |
| 保留互补视图（不删） | Workbench 快捷入口/个人摘要、Artifacts/Approvals 全局中心、TaskDetail 内嵌上下文、跨系统问答专业模式、Knowledge 语义/指标字典、Scenarios 与 Apps 规划/运行分工 | 明确边界与交叉跳转，避免整页合并造成能力丢失 |

**登录体验**：首次登录不强制修改密码，也不弹出“初始密码请修改”提示；仍保留右上角「修改密码」与账号管理重置密码能力（`mustChangePassword` 恒为 false）。

---

## 3. 后端 API 摘要

基础前缀 `/api`。除公开接口（`GET /health`、`GET /bootstrap`、`GET /auth/session`、`POST /auth/login`、`POST /auth/logout`）外均需服务端会话认证：浏览器使用 HttpOnly Cookie，API 客户端使用 `Authorization: Bearer <token>`；`POST /auth/change-password` 支持用户自助改密。

| 分组 | 接口 |
| --- | --- |
| 会话/启动 | `GET /health`、`GET /bootstrap`、`GET /users`、`POST /auth/login`、`POST /auth/logout`、`GET /auth/session`、`POST /auth/change-password`、`POST /dev/reset`（生产默认禁用，需 `ENABLE_DEMO_RESET=true`+本机+管理员会话） |
| 数字孪生厂区 | `GET /twin/overview`、`GET /twin/layout`、`GET /twin/devices/:code`、`GET /twin/trend/:code`、`GET /twin/alarms` |
| 工作台 | `GET /workbench` |
| 任务 | `GET /tasks`、`POST /tasks`（支持 `runNow`）、`GET /tasks/:id`、`PATCH /tasks/:id`、`POST /tasks/:id/run`、`POST /tasks/:id/messages` |
| 审批 | `GET /approvals`、`GET /approvals/:id`、`POST /approvals/:id/decide` |
| 交付物 | `GET /artifacts`、`GET /artifacts/:id`、`POST /artifacts/:id/sign`、`POST /artifacts/:id/archive` |
| 应用 | `GET /apps`、`GET /apps/:key/workspace`、`POST /apps/:key/analyze`、`POST /safety/ask`、`POST /safety/quiz`、`POST /safety/grade` |
| AI 对话 | `GET /chat/suggestions`、`GET /chat/sessions`、`POST /chat/sessions`（可带 `agentId` 绑定智能体）、`GET/PATCH/DELETE /chat/sessions/:id`、`POST /chat/sessions/:id/messages`（请求体 `{ content, scenarioKey?: 'auto'|场景key, modelCode? }`；绑定智能体的会话由智能体人设 + 关联技能 + 只读系统/知识库工具回答） |
| 知识与语义 | `GET /knowledge`、`GET /knowledge/:id`、`GET /knowledge/search`、`GET /semantic/equipment`、`GET /equipment/:id/series`、`GET /semantic/metrics`、`GET /data-quality` |
| 技能/智能体/评测 | `GET /skills`（含 `status`/`source`）、`GET /skills/:id`、`POST /skills/:id/evaluate`、`POST /skills/draft`（对话创建草稿）、`POST /skills`、`POST /skills/import`、`POST /skills/:id/publish`、`POST /skills/:id/unpublish`、`GET /agents`、`GET /agents/:id`、`POST /agents/draft`（对话创建专家）、`POST /agents`、`PATCH /agents/:id`（编辑/上线/下线）、`GET /evaluations` |
| 连接与模型 | `GET /connectors`、`POST /connectors/:id/test`、`GET /models`、`POST /models/route-preview` |
| 企业系统 | `GET /systems/overview`、`GET /systems/:id/overview`、`GET /systems/:id/resources/:resource`（`?q=` 搜索）、`GET /systems/:id/resources/:resource/:key`、`GET /systems/:id/series?measurement=`、`POST /systems/:id/drafts`（受控写草案 → 审批）、`GET /systems/:id/app`（业务工作台聚合数据+角色可写标记）、`POST /systems/:id/app/action`（沙箱业务操作：新建/流转/确认/发布等，按角色校验并写审计） |
| 跨系统 AI 问答 | `GET /systems/qa/status`、`POST /systems/qa`（`{ question, modelCode? }`）、`GET /systems/qa/runs`、`GET /systems/qa/runs/:id` |
| 综合调度 | `GET /dispatch/scenarios`、`POST /dispatch/run`（`{ scenarioKey, modelCode, question }`）、`GET /dispatch/runs`、`GET /dispatch/runs/:id` |
| 运营/场景 | `GET /operations/overview`、`GET /scenarios`、`GET /scenarios/:key`、`POST /gates/:id/toggle` |
| 治理 | `GET /audit`、`GET /audit/verify`、`GET /permissions`、`GET /quotas`、`GET/PATCH /settings` |
| 超级智能体中枢 | `GET /hub/plugins`（别名 `/plugins`、`/plugins/catalog`，统一插件目录与统计）、`GET /hub/drafts`、`POST /hub/drafts/:id/confirm`（`publish`/`save`/`mount`）、`POST /hub/drafts/:id/discard`；对话入口复用 `POST /chat/sessions` + `POST /chat/sessions/:id/messages`（`scenarioKey:'hub'`），草稿确认结果写回会话消息 |
| AI 生成应用 | `POST /apps/generate`（自然语言 → 白名单 manifest 草稿）、`POST /apps`（创建/挂载自定义应用）、`POST /apps/:key/mount`、`POST /apps/:key/unmount`、`DELETE /apps/:key`、`GET /apps/:key/workspace`（自定义应用返回聚合 KPI/多系统只读数据视图/趋势图）；`GET /apps`、`GET /workbench` 自动包含已挂载 AI 生成应用 |
| 账号管理（仅超级管理员） | `GET /admin/users`（账号列表 + 统计 + 角色）、`POST /admin/users`（新增账号）、`PATCH /admin/users/:id`（编辑 / 角色调整 / 启用 / 停用） |

---

## 4. 目录结构

```
industrial-workbench/
├── server/                     Node.js 24 + Express + 内置 node:sqlite
│   ├── src/
│   │   ├── index.js            应用装配、静态托管、错误处理
│   │   ├── db.js               schema（43 张表，新增 custom_apps / hub_drafts）与工具
│   │   ├── constants.js        角色、状态、动作等级等
│   │   ├── seed/               种子数据（base / knowledge / business / skills / agentProfiles 内置专家对话人设）
│   │   ├── domain/             确定性引擎（kpi / timeseries / spc / retrieval / diagnostic / eightd / sop / production / safety / energy / kitting）
│   │   ├── services/           任务执行器、对话服务（chatService，含智能体会话/跨系统问答意图）、审批状态机、模型网关、审计链、序列化；
│   │   │                       systemCatalog / systemSeed / systemHub（11 套企业系统实例与资源查询）、dispatchService（6 场景综合调度）；
│   │   │                       systemQaService（DeepSeek / OpenAI 兼容工具调用跨系统问答 + askAgent 智能体对话）；
│   │   │                       studioService（对话创建智能体/技能草稿、SKILL.md 导入解析、创建/上架/下架）；pluginHubService（超级智能体中枢：插件目录、自然语言应用生成、自定义应用挂载/工作区聚合、草稿确认、意图路由与技能绑定）
│   │   └── routes/             api.js（业务路由）、catalog.js（知识/技能/智能体/连接/模型/治理）、chat.js（AI 对话）、systems.js（企业系统与综合调度）、hub.js（超级智能体中枢插件目录/草稿/应用挂载）、admin.js（超级管理员账号管理）
│   └── data/workbench.db       SQLite 演示数据库（首次启动自动生成）
├── web/                        React 18 + TypeScript + Vite 5 + Ant Design 5 + Redux Toolkit + ECharts
│   └── src/
│       ├── pages/              23 个页面（含 HubPage 超级智能体中枢 / ChatPage / SystemsPage / SystemWorkspacePage / AccountsPage）+ pages/apps/ 8 个场景应用与 DynamicCustomApp（AI 生成应用运行页）
│       ├── components/         任务卡、审批卡、交付物查看器、执行步骤、引用、通用组件、图表、DispatchConsole（综合调度台）、SystemQaPanel（在 AI 对话界面使用的 DeepSeek 跨系统问答）、AgentCreateDrawer / SkillCreateDrawer / SkillImportModal（对话创建与导入）、HubCards（中枢草稿/结果卡片）
│       ├── api/  store/  theme/  styles/  utils/
├── skills/                     8 个工业技能包 SKILL.md（与晓伴技能包格式同构）
├── tests/                      单测（domain/chat/systems/systemQa/studio/admin/audit-fixes/seed-consistency/production-hardening/twin/dedupe/system-app、hub，共 87 项，node:test）
├── e2e/                        端到端验收：run-isolated.mjs（独立临时库/端口隔离运行器）+ acceptance.mjs（全量回归）+ chat-acceptance.mjs（场景矩阵与 AI 对话）+ systems-acceptance.mjs（企业系统与综合调度）+ system-apps-acceptance.mjs（模拟企业系统业务工作台）+ hub-acceptance.mjs（超级智能体中枢：应用生成挂载/技能→智能体→应用/岗位治理/跨系统任务）+ twin-acceptance.mjs（数字孪生厂区）+ full-click-acceptance.mjs（全功能逐项点击）+ system-qa-acceptance.mjs（真实 DeepSeek 跨系统问答）+ agents-skills-acceptance.mjs（智能体去使用/对话创建专家/技能创建导入上架/问答迁移）+ brand-admin-acceptance.mjs（密码登录 + 超级管理员 + 账号管理）
│                               + demo-video-v2.mjs / demo-voice-v2.mjs / demo-assets-v2.mjs / demo-narration-v2.json（1080P v2 录制、配音、烧录专业字幕、封面与章节速览；旧 demo-video.mjs / demo-voice.mjs 为 v1 历史脚本；认证升级后旧录制脚本的免密登录逻辑需按新登录接口适配）
├── launcher/                   一键启动器（start/stop/status/logs/reset/install-desktop 等）
├── .env.local                  本地模型凭证（gitignore，不进入版本库；示例见 2.3 节）
└── package.json                根脚本（launch / test / test:e2e / test:chat / test:systems / test:apps / test:hub / test:twin / test:full / test:qa / test:studio / test:admin / test:all / build）
```

---

## 5. 环境变量

| 变量 | 说明 |
| --- | --- |
| `PORT` | 后端端口，默认 `8787` |
| `WB_DB` | SQLite 数据库路径，默认 `server/data/workbench.db` |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 可选：OpenAI 兼容网关 / DeepSeek 官方 API；仅当 `settings.llm_enabled=true`（默认 true）且配置齐全时启用；敏感/机密任务场景默认不外发摘要（`ALLOW_SENSITIVE_LLM_EXPORT=true` 例外）；未配置/失败时自动回退本地确定性结果（跨系统问答返回 503）。可写入 `.env.local`（gitignore），启动时自动加载；部署环境环境变量优先 |
| `ENABLE_DEMO_RESET` | 生产默认关闭 `POST /api/dev/reset`；测试/演示环境需显式设为 `true`（同时需本机+管理员会话） |
| `INITIAL_PASSWORD` | 初始账号密码（生产必须显式设置强密码；不设置则自动生成并写入 `server/data/initial-admin-password.txt`，权限 0600） |
| `SESSION_TTL_HOURS` / `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_SECONDS` | 会话有效期（默认 12h）与登录失败限流（默认 5 次/锁定 900s） |
| `COOKIE_SECURE` / `TRUST_PROXY` / `CORS_ORIGINS` | HTTPS 下 Secure Cookie、反向代理真实 IP、跨域白名单（同源与 localhost 默认允许） |
| `AUDIT_HMAC_KEY` | 审计链 HMAC 密钥（未设置自动生成 `server/data/audit-hmac.key`，权限 0600；生产建议显式注入并独立保管；锚点文件为 `<db>.audit-anchor`） |
| `ALLOW_SENSITIVE_LLM_EXPORT` | 敏感/机密场景默认禁止外发外部 LLM；合规评估后确需外发才设 `true` |

---

## 6. 与晓伴源码的复用关系

- 技术栈对齐晓伴 `xiaoban-client/apps/plugin-platform`（React 18 + TS + Vite + Ant Design 5 + Redux Toolkit + axios 风格请求封装）与 `ai-studio-fronted`（Vue 管理后台集成思路）。
- 设计变量与主题语义复用晓伴 `packages/runtime/src/theme/tokens.css` 与 `createAntdTheme`（主色 `#2A80E9`、状态色、圆角与阴影规范）。
- 技能包采用晓伴技能包同构格式：`SKILL.md` front-matter（name / description / author / version）+ 能力范围 + 输入输出契约 + 验收约束 + 回滚 + Owner。
- 工作台骨架迁移：晓伴的“对话入口 / 角色化应用 / 技能包 / 服务连接 / 本地执行 / 过程可观测 / 人工审批 / 多格式产物”映射为工业“任务单 / 角色应用 / 工业技能包 / 工业连接器 / 确定性执行引擎 / 事件轨迹 / 受控审批回执 / 交付物中心”，并按规划补齐工业专属能力（OT/IT 连接器、语义模型、指标字典、工程验证、治理审计、ROI 运营、场景工厂）。
- 应用层全部重做为工业场景，不复用教育业务数据与页面。

---

## 7. 当前边界与后续演进（对应规划路线）

- 演示数据为零外部依赖的本地确定性数据：11 套业务系统内置实例（55 类资源 / 460 条业务记录，含工单、库存、BOM、检验、台账、测点、时序等）与确定性时序；业务工作台中的新建/流转等操作写入模拟资源 `mock_resources`（带角色权限与审计），真实部署时仅需将连接器 endpoint 与凭证替换为现场 OPC UA / MQTT / MES / CMMS 等真实系统地址，调度编排、审批与审计逻辑保持不变；真实系统的受控写仍走审批流与受控写入适配器。
- 模型调用默认使用本地确定性引擎（无需外网）；本机已通过 `.env.local` 接入 DeepSeek 官方 API（`deepseek-chat`）用于跨系统 AI 问答与模型解读增强；部署到客户现场时建议通过环境变量注入密钥（或改用厂内私有模型网关），`.env.local` 不进入版本库。
- 多租户隔离、边缘 Runner 远程纳管、应用/技能市场、伙伴认证与计费结算属于第 2–3 年能力（规划第 3 册阶段二/三），本版已完成数据模型与界面骨架预留（模型配额、权限矩阵、场景包、阶段门）。
- 生产部署建议按 IEC 62443 划分 IT/DMZ/OT 区域，将后端与连接器置于受控区，OT 仅经只读网关；配置示例见 `.env.example`。上线后立即修改初始密码；`AUDIT_HMAC_KEY`、初始密码文件与数据库分开保管；审计日志接入集中日志平台/WORM 归档；定期备份数据库与锚点文件。
