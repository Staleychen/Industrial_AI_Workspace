# 数智江海·工业工作台（原名：工业 AI 工作台）· 开发方案与交付说明

> 平台更名说明：原「工业 AI 工作台」更名为「数智江海·工业工作台」；本文档中历史规划与文档文件名保留原名。
>
> 基于《工业 AI 工作台》系列规划（三册 + 行业研究底稿）与“晓伴源码”平台骨架，完成 V1.0 全量开发交付。

## 1. 产品定位

工业智能体与场景的工程化工作台。以**任务单**为核心对象，围绕“任务单—上下文—技能—工具—审批—回执—复盘”的完整闭环，落实 **1+1+5+N** 架构：

- **一个统一入口**：角色化工作空间（七类核心用户），首页呈现“我的任务 / 我的待办 / 我的应用 / 我的指标”。
- **一套可信底座**：模型网关、知识与数据（语义模型/指标字典/条款级知识）、连接器（只读→受控写）、治理（RBAC、审计链、配额、数据分级）。
- **五类能力中心**：任务与对话中心、知识与数据中心、智能体与技能中心、应用中心、交付与运营中心。
- **N 个场景与任务单**：设备点检与检修、质量分析与 8D、工艺 SOP 助手、生产报表与班前会、安全培训与合规（P0）；能耗优化、供应链齐套跟单（P1）。

## 2. 设计原则与红线落地

| 原则/红线 | 实现位置 |
|---|---|
| 任务单优先 | `tasks` 表与任务单向导（对象/目标/约束/资源/责任与验收五字段组）；对话与任务单解耦，消息挂在任务单下 |
| 先只读后写入 | 连接器标注 `accessLevel=read / write_suggest / write_controlled`；写动作只能生成审批单，审批后同步回执 |
| 确定性优先 | `server/src/domain/*` 程序计算 KPI/SPC/异常检测/根因匹配；LLM 仅用于理解、编排与解释；输出均带证据与复核点 |
| Codex 风格统一对话 | `/chat` AI 对话：自然语言意图路由到场景技能/查询/知识库，多轮上下文继承，复用任务单执行与审批闭环；`chat_sessions`/`chat_messages` 持久化并按用户隔离 |
| 知识可运营 | 知识资产含 Owner、版本、生效/失效日期、适用范围、权限、条款级引用；过期知识自动标记降级 |
| 复用优先 | 技能包（输入输出契约、验收规则、回滚、Owner、生命周期）、场景卡、连接器与评测集统一注册复用 |
| 治理内建 | 所有写操作写入哈希链审计日志；RBAC 权限矩阵；按任务/模型核算成本与配额 |
| 三条红线 | 无“直接写安全联锁/关键设备参数”的接口；写操作必须进入“建议—仿真—审批—执行—回执”状态机（`approvals`）；无未授权数据训练入口 |

## 3. 技术架构

```
industrial-workbench/
├── server/                 Node.js 24 + Express + 内置 node:sqlite
│   └── src/
│       ├── index.js        HTTP 服务（/api，端口 8787）
│       ├── db.js           SQLite 连接与 schema
│       ├── seed/           种子数据（工厂/设备/知识/技能/连接器/模型/场景/评测/指标）
│       ├── domain/         确定性引擎（kpi / spc / diagnostic / eightD / retrieval / safety / energy / production / sop / workflow）
│       ├── routes/         各能力中心 REST 接口
│       └── services/       审计链、任务执行器、模型网关、审批状态机
├── web/                    React 18 + TypeScript + Vite 5 + Ant Design 5 + Redux Toolkit + ECharts
│   └── src/
│       ├── app/            路由与应用壳（参照晓伴 plugin-platform 的 Host 模式）
│       ├── layouts/        统一入口布局
│       ├── pages/          任务/应用/知识/技能/连接/交付/运营/治理/场景工厂
│       ├── components/     任务卡、执行轨迹、产物预览、审批卡、图表
│       ├── store/          Redux Toolkit（会话、任务、应用状态）
│       └── styles/         设计变量（复用晓伴 tokens.css 配色体系，品牌色 #2A80E9）
├── skills/                 工业技能包源文件（与晓伴 SKILL.md / 预置技能同构）
└── tests/                  后端确定性引擎单元测试（node:test）
```

### 3.1 对“晓伴源码”的复用

- **技术栈对齐**：React 18 + TypeScript + Vite + Ant Design 5 + Redux Toolkit + axios 风格请求封装（见 `xiaoban-client/apps/plugin-platform` 与 `ai-studio-fronted`）。
- **设计变量复用**：`web/src/styles/tokens.css` 沿用晓伴 `packages/runtime/src/theme/tokens.css` 的设计语义与主色，`antdTheme.ts` 沿用 `createAntdTheme` 思路。
- **技能包格式复用**：`skills/*/SKILL.md` 采用晓伴技能包的 front-matter（`name/description/author`）+ 能力范围 + 输入/输出契约 + 验收约束结构。
- **工作台骨架迁移**：将晓伴“对话为入口、应用为业务页面、技能为作业包、连接为数据通道、本地执行为底座”的骨架映射为工业版“任务单 + 角色应用 + 工业技能包 + 工业连接器 + 确定性执行引擎 + 审批回执”。
- **应用层重做**：按规划将教育类应用全部替换为工业角色应用；新增 OT/IT 连接器、语义模型、指标字典、工程验证、治理审计、ROI 运营等工业专属能力。

### 3.2 关键实现

1. **任务执行链路**：`任务创建 → 上下文装配 → 计划与技能选择 → 工具执行 → 结果校验 → 交付与审批 → 回执与复盘`，每一步以事件流写入 `task_runs.events`，前端可回放。
2. **确定性计算**：OEE（ISO 22400：可用率×性能率×质量率）、一次通过率、不良率、MTBF、SPC 控制图判异、振动趋势与阈值、根因规则匹配、能耗对比、齐套缺口。
3. **知识与检索**：条款级知识条目 + 倒排关键词检索 + 设备/工序/批次过滤 + 引用快照（版本/生效日期），结论必带来源。
4. **受控执行与审批**：`建议 → 仿真（影响预览） → 审批 → 执行 → 回执`；高风险动作（如安全联锁/关键参数下发）默认禁止自动执行，仅可生成建议；所有审批具备幂等键与失败核实提示。
5. **模型网关**：多模型注册、按敏感度/任务类型/成本路由、配额与用量统计；配置 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL` 时接入真实 OpenAI 兼容模型，否则使用本地确定性模板并在执行轨迹中标注 `provider=local`。
6. **治理**：哈希链审计日志（prev_hash + payload → sha256）、RBAC 权限矩阵、数据分级、成本归集、过期知识降级、评测集回归结果。

## 4. 启动方式

### 4.1 一键启动器（推荐）

`industrial-workbench/launcher/` 提供零依赖启动器（Node ≥ 22），自动检查环境、补装依赖、按需构建前端、后台托管单口服务并打开浏览器：

```bash
cd industrial-workbench
./launcher/workbench-launcher.sh start            # 构建（如需）→ 启动 http://127.0.0.1:8787/ → 打开浏览器
./launcher/workbench-launcher.sh status|stop|restart|open|logs|reset
./launcher/workbench-launcher.sh start --dev      # 开发模式：Vite 5173 + 后端 8787
./launcher/workbench-launcher.sh install-desktop  # 安装 Linux 桌面/应用菜单“数智江海·工业工作台”入口
```

详见 `industrial-workbench/launcher/README.md`；npm scripts 提供 `npm run launch` / `launch:dev` / `launch:status` / `launch:stop`。

### 4.2 手动方式

```bash
# 1) 后端
cd industrial-workbench/server && npm install && npm run dev   # http://127.0.0.1:8787

# 2) 前端
cd industrial-workbench/web && npm install && npm run dev     # http://127.0.0.1:5173

# 3) 测试
cd industrial-workbench && node --test tests/*.test.mjs
```

首次启动自动建表并写入种子数据（可删除 `server/data/workbench.db` 或执行 `workbench-launcher.sh reset` 重置）。

## 5. 与规划的对应清单

- 任务单最小字段集（表 3-1）→ `POST /api/tasks` 与新建任务向导 ✅
- 七类核心用户 → 登录/角色切换、角色工作台首页 ✅
- 五类工业知识资产 → 知识资产（规范手册/图纸工艺/经验案例/运行数据/评测反馈）✅
- 智能体分级 L1/L2/L3 → 智能体注册表与审批边界 ✅
- 五类 P0 场景卡 → 应用中心 + 各场景工作区与确定性分析 ✅
- 连接与模型四层级 → 连接器（MES/ERP/LIMS/QMS/CMMS/SCADA/OPC UA/MQTT/时序库）+ 模型网关 ✅
- 交付物 → 诊断报告、8D 报告、SOP 操作卡、班前会摘要、交接班记录、质量看板、工单草案等统一交付中心 ✅
- 治理与审计 → 权限矩阵、审计链、配额、数据分级、模型/技能注册、评测 ✅
- 场景工厂与阶段门 → 场景优先级矩阵、场景卡、阶段门检查表 ✅
- 运营北极星与四层指标（表 8-2）→ 运营看板（闭环率、采纳率、复用率、成本等）✅

## 6. 开发与验收结果

全量代码位于本工作区 `industrial-workbench/`（README 见该目录）。自动化验收结果：

- 后端确定性引擎单元测试 **13/13 通过**（`node --test tests/*.test.mjs`）
- 前端 TypeScript 严格类型检查 + Vite 生产构建 **通过**（`web/dist` 2.4 MB）
- Playwright 端到端验收 **29/29 通过**（Chromium headless 1440×1000，约 78 秒），**0 Console Errors / 0 Page Errors**，35 张关键界面截图
- 生产模式冒烟（8787 单口托管 `web/dist` + `/api`）通过

详细验收范围、对照表、缺陷修复记录与复现命令见：[工业AI工作台验收报告.md](./工业AI工作台验收报告.md)。
