# AI教育工作台 1.3.0 参考产品分析

**分析范围**：安装包 `AI教育工作台-Setup-1.3.0.exe` 的解包产物（`reference/asar_full`、`reference/app/resources`），覆盖前端、主进程、Runner、14 个技能包与 Python。未执行安装包与脚本；结论以构建物中的路由、字符串、接口和文件为证据。“推断”指结构推导但未端到端验证。

**核心判断**：这是一个“对话为入口、应用为业务页面、技能为专业作业包、服务连接为数据通道、本地 Runner 为执行底座”的桌面工作台。其最值得复用的不是具体教育功能，而是把模型的不确定输出组织成**可选上下文、可观测执行、可确认动作、可预览交付物**的产品骨架。

## 1. 信息架构与产品形态

### 1.1 AI 工作区

前端路由前缀 `/ai`（E2），侧栏提供对话列表、搜索、置顶、重命名、删除与“打开工作区文件夹”（E4）。主要页面如下：

| 模块 | 关键事实 |
| --- | --- |
| 新对话 / 对话 | `/ai/new` 预下载教学技能并展示进度，失败时普通聊天仍可用；`/ai/chat/:id` 承载流式回答、步骤和审批卡（E2、E7）。 |
| 应用中心 | `/ai/apps`，标题“应用中心”，按后端菜单分组、可搜索；目录含 23 个唯一应用，元数据带 `audience`（teacher/principal/both）（E3）。 |
| 教学资源 | `/ai/drive`，副标题“管理教学文件，随时带入 AI 对话”；文件域分教师空间、班级空间、校本资源，可在输入框按文件夹多选（E11）。 |
| 技能 | `/ai/skills`，分类为智慧教学、智能办公、智慧政务、提效工具；支持搜索、收藏、查看详情和“使用技能”（E9）。 |
| 服务连接 | `/ai/connections`，标题“服务管理”，按校本能力、沟通协作等分类；内置服务默认接入，MCP 连接可配置 Token（E10）。 |
| 产出物 | `/ai/artifacts/:artifactId`；对话内展开产物预览，支持 HTML、Office、图片，并保存到网盘（E6、E12）。 |
| 校务与其他 | `/ai/notice-center` 承载通知与审批；另有课表、教师看板、教学看板、教研、班级数据等业务路由（E2）。 |

应用中心不是空白聊天入口，而是具体业务系统：智能组卷、考勤总览、校园安全、班级课表、教师看板、教学看板、教学研究、教研活动、我的课表、考试管理、五育画像、体育教学与体测、劳动与艺术台账、课后延时登记、请假调课等（E3）。应用详情页内嵌查询、录入、导入导出、撤回和审批逻辑。

### 1.2 本地运行与接入

Electron 38 + Vue 3/Vite 构建（E1）。打包后的 `main.js` 从 `resources/ai-agent-runner` 启动 Runner，由 Electron 进程（`ELECTRON_RUN_AS_NODE`）运行，另内置 Python 3.12，服务在 `127.0.0.1:3920`，使用 Runner Token；数据在 `userData/ai-runner-data`，每对话有独立 `workspaces/<conversationId>`，产物在其 `artifacts` 子目录（E13、E18）。前端另在 `127.0.0.1:3921` 建立本地事件桥，接收后台任务完成通知（E13）。

执行链路是：前端调用后端 `/api/blackboard/ai/*` 创建会话和 run，再由本机 Runner 执行；事件通过 SSE/NDJSON 从 `/runs/{id}/events?after=seq` 回放，前端也监听 Electron 的本地 run 事件（E5）。Runner 内含 bash/PowerShell、文件读写、联网搜索、网页解析、生图等工具；技能通过 `/v1/skills/sync` 按 `skillKey + version + packageUrl` 同步（E7、E14）。

模型侧由 `/api/blackboard/ai/models` 下发可选模型，输入框默认 `auto`；Runner 的模型来源有两条：配置了 OpenAI 兼容网关时直连，否则经后端模型代理（E8、E14）。模型清单与凭证可由管理端控制（推断）。

## 2. 平台级能力清单

| # | 能力 | 用户价值 | 证据 | 工业场景迁移方向 |
| --- | --- | --- | --- | --- |
| 1 | 统一任务入口 | 把文字、附件、资源、技能、服务、模型收束到一次提交，减少跨系统搬运 | E6、E8 | 按工单/设备/批次带入图纸、SOP、时序数据和维修记录 |
| 2 | 角色化应用中心 | 按岗位提供业务入口，AI 与确定性页面共存 | E3 | 操作工、工艺工程师、设备工程师、质检、班组长、厂长的角色工作台 |
| 3 | 技能包体系 | 专业流程可选中、收藏、版本化、预下载 | E7、E9、E15 | 把点检、根因分析、参数寻优、质量追溯写成“SOP + 脚本 + 模板 + 验收”技能包 |
| 4 | 服务连接中心 | 内置数据服务与外部 MCP 并存，按需开关并用 Token 接入 | E10 | 连接 MES、ERP、LIMS、CMMS、时序库、文件系统；先只读，再受控写入 |
| 5 | 本地执行 Runner | 数据文件本地留存，Runner 与 Python 本机运行，工作区按对话隔离 | E13、E18 | 工厂边缘节点部署，断网可用，数据不出厂，任务可审计 |
| 6 | 工作区文件夹 | 每会话可打开本地文件夹，产物可追溯 | E4、E13 | 设备档案、检测报告、分析脚本和证物按任务归档 |
| 7 | 执行过程时间线 | 思考过程、工具步骤、调用状态、耗时与阶段可见 | E5、E6 | 明确查了哪个测点/模型/参数，支持复核复盘 |
| 8 | 来源引用 | `citation.added` 生成编号来源，可预览文件，回答附“N 条参考来源” | E5、E6 | 结论绑定文档版本、测点快照、数据时间窗 |
| 9 | 业务动作确认卡 | “校务待确认操作”展示预览，含待确认/处理中/完成/过期状态；执行前二次确认，失败提示“勿重复提交” | E6、E16 | 工单创建、参数下发、停机申请采用“建议—影响预览—审批—执行—回执”状态机 |
| 10 | 上下文与缓存观测 | 显示上下文占用/窗口、缓存命中与读取量；接近上限时摘要压缩 | E6 | 让工程师知道“模型看到了多少现场数据”，并按任务配置上下文预算 |
| 11 | 多格式产物预览 | HTML/Office/图片预览、全屏、下载、存网盘；资源另支持 PDF、音视频、ZIP | E12 | 报告、图表、Excel、PPT、看板、工单的统一直出与预览 |
| 12 | 任务恢复与容错 | 事件编号可续传；断线按会话缓存恢复，后台完成回填；取消有回执 | E5 | 长时分析、夜间批量任务的可恢复执行与结果归档 |
| 13 | 模型选择与路由 | 多模型列表、`auto` 默认、按 run 记录 `modelCode`，本机/后端两种来源 | E8、E14 | 私有模型、通用大模型、视觉模型按任务路由，满足厂内合规与成本 |
| 14 | 身份与隔离 | 请求带 `tenant-id` 和 `X-Blackboard-Token`，401 触发重新登录；Runner 以 Token 鉴权 | E5、E13 | 租户、车间、班组、人员四级隔离 |

技能清单来自 `skills/*/SKILL.md`（E15）：Word 排版 `moways-docx`、Excel `excel-xlsx`、PPT `ppt-generator`、HTML 幻灯片 `html-slides`、WPS 办公套件 `wps-office-suite`、HTML 报告 `html-report`、智能图表 `smart-charts`、学情看板 `learning-report`、问卷分析 `survey-report`、教学互动页 `teaching-html`、联网搜索 `web-search`/`iqs-search`、网页解析 `webpage-parse`、浏览器自动化 `browser-use`。技能不是提示词，包含脚本、输入 JSON 协议、资料来源和验收约束。

## 3. 设计亮点

1. **“选择上下文”而不是“把所有东西塞给模型”**。输入框把资源、技能、服务、模型做成显式选择器；一次可选多个技能，选择状态随任务传递并展示为“本轮选用的技能与服务”（E6、E8）。
2. **把确定性交给程序**。学情/问卷技能用 Python 统计并核对有效数、缺失数、分段合计；HTML 报告禁止编造数据；图表只处理真实表格（E15）。形成“模型组织流程、程序计算与校验”的分工。
3. **过程透明与来源可核对**。执行区不只显示最终文本，还呈现思考、工具步骤、来源、产物和运行统计；来源文件可直接预览（E5、E6）。这降低了“看起来合理但无依据”的风险。
4. **人机协同动作有明确契约**。待确认按钮不是简单“同意/拒绝”，而是“取消操作/核对并执行”，执行前再确认，执行中可查看结果，失败时提示核实而非重试（E6、E16）。这是把 AI 从“建议者”提升为可受控执行者的关键。
5. **本地优先、可恢复**。技能预下载、本机 Python 与 Electron 运行时、本地工作区和事件桥，使重文件处理和长任务不必经过云端；事件序号续传、IndexedDB 会话缓存、草稿持久化和后台完成通知，覆盖离开页面、网络抖动、应用重开等场景（E5、E7、E13）。

## 4. 局限与改造空间

1. **教育业务绑定较强**：23 个应用、页面文案、角色和资源域均围绕学校；Agent 骨架可复用，但应用层几乎要重做。
2. **没有工业数据/OT 连接证据**：可确认的数据通道是教学资源、校本数据、校务审批和腾讯文档/会议/问卷 MCP；构建物未发现 OPC UA、Modbus、PLC、SCADA、时序库、设备台账等工业连接或语义。工业版需要新增数据网关和资产模型。
3. **权限与审计只完成了一半**：有租户头、登录 Token、Runner Token 和业务动作确认，但未见工具权限策略、命令白名单、审计日志查询/导出、保留策略界面。Runner 运行时确有通用 `confirmation gating` 代码，但前端只暴露业务动作确认，尚未形成治理闭环（推断）。
4. **工程验证闭环较弱**：现有校验集中在“文件是否生成、统计口径是否正确、内容是否完整、页面是否可预览”，缺少工业任务的约束满足、单位/量纲校验、控制策略仿真、变更影响分析、验收签字与回滚确认。
5. **通用知识库能力未见**：教学资源按文件/文件夹选择，未发现向量库、语义检索、跨会话记忆或明确的知识库管理入口；复杂任务依赖单次上下文和技能脚本。
6. **成本与桌面治理不足**：有 Token 与缓存统计，但未见预算、告警、配额和成本归集；打包携带 Python、技能与依赖，Windows 特征明显，升级、签名、灰度、回滚成本高。
7. **动作执行边界仍偏“表单业务”**：确认卡覆盖请假、公文等校务动作，但看不到设备控制类高风险动作的模拟、互锁、二次验证与回滚机制。

## 5. 对工业 AI 工作台的 12 条设计启示（按优先级）

1. **以“任务单”而不是“聊天框”为核心对象**。任务单固定携带工厂/产线/设备/批次、时间窗、目标、约束和责任人；聊天只是界面，任务单才是可执行、可审计的载体。
2. **先做角色化应用中心，再做 Agent**。首期做设备点检、报警根因、质量追溯、参数分析、能耗、维修工单、交接班等入口，内嵌 AI；避免把所有能力藏进万能对话框。
3. **建设工业连接与语义层**。以 MCP/连接器接入 MES、ERP、LIMS、CMMS、时序库和文档库，统一设备编码、位号、单位、采样周期、质量码与时间对齐；读写分权，写入必须审批。
4. **所有写动作采用“建议—仿真—审批—执行—回执”**。AI 只生成结构化草案，系统做约束校验与影响预览，人确认后执行并回读校验；操作幂等，失败先核实。
5. **把 SOP 做成可版本化技能包**。每个技能含适用条件、脚本、输入输出契约、数据来源、验收规则、回滚脚本和所有者；支持签名、灰度、预下载、离线缓存与回滚。
6. **执行可视化必须覆盖“数据与参数”**。除工具名与步骤数，还要展示位号、时间范围、查询语句、参数变更、模型版本、计算结果和置信度；结论有来源与快照。
7. **用确定性程序锁住计算与验收**。单位换算、统计、阈值、守恒校验、报表生成由 Python/SQL 完成；LLM 只做理解、编排与解释；验收规则写成可执行断言，并在交付前强制通过。
8. **在工厂侧部署边缘 Runner**。Runner 本地封装数据访问、工具、技能和产物；断网降级，恢复补传；对 Runner 做签名、最小权限和出站白名单。
9. **建立“资产上下文”与证据链**。把设备树、工艺流程图、报警码表、SOP、维修记录、批次谱系与实时快照组装成上下文；结论能回到设备、时间、原始信号和文档版本。
10. **交付物面向可用与可验收**。同时支持分析报告、带公式的 Excel、汇报 PPT、看板、CMMS 工单等格式；提供预览、下载、归档、回写；对人工复核点和未验证项显式标注。
11. **模型路由与成本控制内建**。按敏感度、任务类型和时延选择厂内/私有/公有模型；按任务设置 Token、费用和时长预算，展示缓存与上下文占用，超限降级或转人工。
12. **治理先于自治**。按工厂/车间/角色做 RBAC，按工具、数据域和动作级别做最小权限；所有输入、工具调用、数据版本、审批人、执行结果形成不可篡改审计链；支持脱敏、保留期、导出和复盘。

## 6. 证据索引

| 编号 | 路径 | 证据要点 |
| --- | --- | --- |
| E1 | `reference/asar_full/package.json`、`dist/index.html` | 产品名、1.3.0 版本、Vue/Electron 依赖、前端入口 |
| E2 | `reference/asar_full/dist/assets/index-DAJbkeFe.js` | `/ai` 路由、各页面组件映射、应用/资源/连接/技能/产物路由 |
| E3 | `reference/asar_full/dist/assets/aiAppsCatalog-DDQdyxFt.js`、`AiAppsView-qOD7nF8s.js` | 23 个唯一应用及描述、`audience`、菜单分组、应用中心 |
| E4 | `reference/asar_full/dist/assets/AiLayout--TutDgPR.js` | 对话列表、搜索/置顶/删除、打开工作区文件夹、个人空间与更新 |
| E5 | `reference/asar_full/dist/assets/aiConversations-BkN3MPQK.js` | SSE/NDJSON 事件、`after=seq`、17 类事件、取消/恢复、IndexedDB 缓存 |
| E6 | `reference/asar_full/dist/assets/ConversationView-Dkev207m.js`、`AiConfirmDialog-D3JDI9YJ.js` | 思考/执行步骤、来源、运行统计、审批卡与二次确认 |
| E7 | `reference/asar_full/dist/assets/NewConversationView-C1RbdIuD.js` | 技能预下载、进度、失败降级 |
| E8 | `reference/asar_full/dist/assets/ChatComposer-BacuIplT.js`、`aiResources-DmKYF0kV.js` | 附件/资源/技能/服务/模型选择，`modelCode=auto`，模型列表接口 |
| E9 | `reference/asar_full/dist/assets/PreparationView-B1sKdaGe.js`、`aiSkills-CVqVNRwr.js` | 技能分类、收藏、详情、使用；技能显示名映射 |
| E10 | `reference/asar_full/dist/assets/aiConnections-D6S11VXR.js`、`AiConnectionsView-CnnFBvy9.js` | 3 个内置服务 + 3 个 MCP 服务、分类与 Token 配置 |
| E11 | `reference/asar_full/dist/assets/AiDriveView-CakL2Sa3.js`、`aiFilePreview-DFkZq6il.js` | 教学资源入口、教师/班级/校本空间、文件选择器 |
| E12 | `reference/asar_full/dist/assets/ArtifactPreviewPanel-DSrSF4kI.js`、`DriveFilePreview-Cwj-vF6H.js` | HTML/Office/图片预览、保存网盘、PDF/音视频/ZIP 预览 |
| E13 | `reference/asar_full/dist-electron/main.js` | Runner 启动、端口 3920/3921、Token、工作区目录、内置 Python、事件桥 |
| E14 | `reference/app/resources/ai-agent-runner/dist/index.js` | `/v1/runs`、`/v1/skills/sync`、网关/后端模型代理、工具与上下文窗口 |
| E15 | `reference/app/resources/ai-agent-runner/skills/*/SKILL.md` | 14 个技能的用途、脚本、输入协议、数据真实性与验收约束 |
| E16 | `reference/asar_full/dist/assets/AiConfirmDialog-D3JDI9YJ.js` | 通用确认弹窗、危险提示、取消/确认与忙碌态 |
| E17 | `reference/asar_full/dist/assets/composerDraftCache-4TGewKnT.js` | 草稿与技能/模型选择持久化 |
| E18 | `reference/app/resources/python/edu-python.json`、`reference/app/resources/python/python.exe` | 客户端内置 Python 3.12 运行时 |

**给决策层的三句话**：产品骨架值得复用——“对话 + 应用 + 技能 + 连接 + 本地 Runner + 审批 + 产物”；应用层必须重做——把 23 个教育应用替换为工业角色应用；治理和验证要前置——工业版必须在权限、审计、仿真、互锁、验收和回滚上比参考产品更严格。
