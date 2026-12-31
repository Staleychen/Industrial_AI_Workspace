# 数智江海·工业工作台（原名：工业 AI 工作台）V1.0 · 开发验收报告

> **平台更名说明**：平台已更名为「数智江海·工业工作台」；本报告中的历史验收记录、既有演示视频文件名与规划引用保留原名，新功能与新增验收见第十二章。

**验收日期**：2026-12-28  
**代码位置**：`industrial-workbench/`（`server/` 后端 + `web/` 前端 + `skills/` 技能包 + `tests/` 单测 + `e2e/` 验收脚本与截图）  
**开发基础**：晓伴源码平台骨架（`xiaoban-client/apps/plugin-platform` 的技术栈与设计变量、`ai-studio-fronted` 的管理后台集成思路、晓伴 `SKILL.md` 技能包格式）+ 工作区三册规划与研究底稿。

---

## 一、验收结论

**通过。** 全量开发完成，全部自动化验收通过：

| 验收项 | 结果 |
| --- | --- |
| 后端确定性引擎单元测试（`node --test tests/*.test.mjs`） | **13 / 13 通过** |
| 前端 TypeScript 类型检查（`tsc --noEmit`，strict） | **通过（0 错误）** |
| 前端生产构建（`vite build`） | **通过**（`web/dist` 2.4 MB，主包约 2.3 MB） |
| 端到端验收（Playwright 1.66 + Chromium headless 1440×1000） | **29 / 29 通过**，约 78 秒 |
| 浏览器 Console Errors | **0** |
| 浏览器 Page Errors（未捕获异常） | **0** |
| 验收截图 | **35 张**（`e2e/screenshots/`） |
| 生产模式冒烟（后端 8787 单口同时托管 `web/dist` + `/api`） | **通过**，0 console/page errors |
| 端到端报告 | `industrial-workbench/e2e/acceptance-report.json` |

代码规模：后端 `server/src` 约 5,040 行（JS）；前端 `web/src` 约 7,860 行（TSX/TS）；测试与端到端脚本约 720 行；技能包 `SKILL.md` 8 个；种子知识资产 11 份 / 条款 48 条；数据库 41 张表。

---

## 二、端到端验收场景（29 项，全部通过）

> 由 `e2e/acceptance.mjs` 自动执行：脚本先调用 `POST /api/dev/reset` 重置演示数据，真实浏览器操作 UI 并断言关键内容，同时收集 Console / Page 错误。截图随步骤保存。

### 1. 登录与角色化统一入口（2 项）
1. 登录页：七类核心用户（王建国、李文博、张明远、陈思雨、刘志强、赵国栋、周启航）+ 三条红线 + 任务单为核心对象。
2. 选择张明远（设备工程师）进入工作台：北极星指标、待办审批、未关闭报警、最新经营指标均展示。

### 2. 任务与对话中心（4 项）
3. 任务列表：种子任务、状态机与卡片展示（`03-tasks.png`）。
4. **任务执行闭环**：执行 `T-20261228-001`（M-101 振动升高诊断）→ 5 项异常测点 → 根因「轴承磨损 / 润滑不良」置信度 82% → 6 个执行步骤 → 4 条知识引用（绑定版本/生效日期）→ 生成诊断报告 + 工单草案 → 自动进入待审批（`04-task-executed.png`）。
5. **审批受控执行**：核对并执行 → 二次确认弹窗 → 写入 CMMS 并返回回执 `CMMS-ACK-*` → 工单草案「已下发」→ 任务「已完成」（`05-task-approved.png`）。
6. 新建任务单：五字段组向导（对象/目标/约束/资源/责任与验收）→ 保存并立即执行（质量 8D），生成 8D 草案（`06-task-created-quality.png`）。

### 3. 应用中心与 8 个场景应用（11 项）
7. 应用中心：8 个应用，P0（5）/ P1（2）/ P2（1）筛选、四维评分、输出与护栏（`07-apps.png`）。
8. **设备点检与检修（P0 灯塔）**：设备档案、测点时序图（阈值线/趋势）、报警表、CMMS 工单、ECharts 渲染、AI 诊断入口（`08-app-equipment.png` / `09-app-equipment-result.png`）。
9. **质量分析与 8D（P0 灯塔）**：缺陷列表、过程参数偏差（烧结温度 1185 超 1130~1165，偏差 +3%；冷却速率 38 超 20~30，偏差 +52%）、客诉、8D 交付物、AI 分析生成 8D 草案（`10-app-quality.png` / `11-app-quality-result.png`）。
10. **工艺 SOP 助手**：现行 SOP 工步、参数窗口、检索问答、参数超窗口判定、变更评估草稿、引用条款 4.3（`12-app-sop.png`）。
11. **生产报表与班前会**：近 14 天 OEE/FPY/停机趋势、班次记录、交接班重点、生成班前会摘要（`13-app-shift.png` / `14-app-shift-result.png`）。
12. **安全培训与合规 · 规程问答**：高炉煤气区域问题 → 带条款引用回答（5.3 两人以上同行、空气呼吸器）（`15-app-safety-qa.png`）。
13. **安全培训与合规 · 安全考核**：生成 5 题试卷（不下发答案）→ 作答 → 后端评分与详情（80 分及格）（`16-app-safety-quiz.png`）。
14. **安全培训与合规 · 隐患与整改**：隐患分级统计、逾期、整改建议（`17-app-safety-hazards.png`）。
15. **能耗优化（P1）**：总用电/基线/节电、日用电 vs 基线、分线偏差、异常记录（空压站 +12%）、节能措施、生成报告（`18-app-energy.png` / `19-app-energy-result.png`）。
16. **供应链齐套跟单（P1）**：订单齐套明细、物料缺口展开、风险与跟单动作、生成报告（`20-app-kitting.png` / `21-app-kitting-result.png`）。
17. **研发设计辅助（P2）**：P2 提示、图纸/标准文档、检索生成影响分析草稿（`22-app-design-result.png`）。

### 4. 底座与能力中心（4 项）
18. **知识与数据**：条款检索命中 5.2「振动监测与报警阈值」；语义模型设备/测点/位号；ISO 22400 指标字典；数据质量 92.2 分（含「审计链完整性」、过期知识降级）（`23-knowledge.png` / `24-knowledge-quality.png`）。
19. **技能中心**：技能包详情（适用条件、输入输出契约、数据来源、工具/验收规则、回滚、SKILL.md）、运行评测（`25-skills.png`）。
20. **智能体中心**：8 个智能体，L1/L2/L3 分级授权与编排流程（`26-agents.png`）。
21. **连接与模型中心**：11 个连接器健康检查（MES 只读凭证/数据样例/延迟）+ 模型路由预览（设备场景 → 厂内私有 32b，数据不出厂）+ 配额（`27-connections-health.png` / `28-models-route.png`）。

### 5. 交付、审批、运营与治理（8 项）
22. **交付中心**：交付物列表与结构化预览（8D 报告 D1–D8、JSON 数据）（`29-artifact-preview.png`）。
23. **权限与审批**：质量工程师审批设备工单被拒 **403**；厂长（`u_manager`）驳回成功，状态「已驳回」并显示驳回意见（`30-approvals-rejected.png`）。
24. **运营看板**：北极星指标、任务闭环率、交付物采纳率、价值核算（基线 vs 当前）、模型用量与成本归集、场景包与阶段门（`31-operations.png`）。
25. **治理与审计**：哈希链审计链校验「链有效」、权限矩阵、动作分级、配额与成本、数据分类分级（IEC 62443 / ISO 42001）（`32-governance-audit.png`）。
26. **场景工厂**：四维优先级矩阵（散点图）、场景卡详情、场景包列表、阶段门检查清单（厂长可勾选并持久化）（`33-scenarios.png`）。
27. **设置**：租户/混合边缘部署模式、工厂/产线、七类用户与角色、平台参数（`deploy_mode=hybrid`、`audit_retention_days=180` 等）（`34-settings.png`）。
28. **顶部切换身份**：张明远 → 陈思雨（质量工程师），工作台标题与角色化入口随身份变化（`35-switch-user.png`）。
29. **API 回归**：`/api/audit/verify` 审计链有效、`/api/operations/overview` 正常、`/api/data-quality` 正常、`/api/health` 正常。

---

## 三、规划要点的落地对照

| 规划要点（来源） | 实现位置 | 验收证据 |
| --- | --- | --- |
| 1+1+5+N 总体架构（第 2 册 §3） | 统一入口 `AppLayout` + 五类中心页面 + 8 个场景应用 | 导航结构、步骤 2/7/18–27 |
| 任务单最小字段集（表 3-1） | `POST /api/tasks`、`TaskNewPage` 五字段组、任务详情展示 | 步骤 6、`06-task-created-quality.png` |
| 七步执行链路（§3.4） | `services/taskEngine.js`：上下文装配 → 模型路由 → 工具 → 校验 → 交付 → 审批 → 复盘 | 步骤 4 执行步骤 6 步 + 执行轨迹事件 |
| 确定性优先（设计原则） | `server/src/domain/*`：OEE/SPC/时序/偏差/8D/SOP/班前会/安全/能耗/齐套 | 13 项单测；步骤 4/9/10/11/13/15/16 |
| 智能体分级 L1/L2/L3（表 4-2） | `seed/skills.js` agents + `/agents` 页面 + 审批权限校验 | 步骤 20、23；`Access` 403 |
| 受控写“建议—仿真—审批—执行—回执” | `approvalService.js`：影响预览、二次确认、幂等键、回执、时间线 | 步骤 5、23、`05-task-approved.png`、单测 |
| 三条红线 | 无直接写安全联锁/关键参数接口；权限矩阵显式标注“无（红线）”；无训练/微调入口 | 治理页、单测、代码审查 |
| 五类工业知识资产 + 条款引用 + 过期降级（表 4-1） | `knowledge_assets`/`knowledge_terms`；`KA-011` 过期降级；`searchClauses` 只取现行版本 | 步骤 18、知识页、检索测试 |
| 技能包八要素 + 生命周期 | `skills/*/SKILL.md` + `skills` 表 + `/skills` 详情 Drawer | 步骤 19；`skills/` 目录 |
| 五类 P0 场景 + 能耗/齐套 P1 + 研发 P2（场景卡） | `/apps/:key` 8 个应用工作区 + 确定性引擎 | 步骤 8–17 |
| 连接与模型四层级（表 4-4） | 11 个连接器（read / write_controlled）与 7 个模型；路由预览与配额 | 步骤 21、`28-models-route.png` |
| 治理：RBAC、审计链、配额、数据分级 | `/governance` 4 个 tab；`audit_logs` 哈希链；`audit/verify` | 步骤 25、29、`32-governance-audit.png` |
| 运营北极星与四层指标（表 8-2） | `/operations` 北极星 + 闭环/采纳/成功率/人工介入/引用率/成本/价值 | 步骤 24、`31-operations.png` |
| 场景工厂、阶段门（第 3 册附录 B） | `/scenarios` 矩阵、场景包、M1–M4 检查清单可勾选 | 步骤 26、`33-scenarios.png` |

---

## 四、验收过程中发现并修复的问题（回归留痕）

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| 后端进程崩溃（`ERR_HTTP_HEADERS_SENT`） | `server/src/index.js` 在 `res.on('finish')` 中调用 `res.setHeader` | 移除该中间件 |
| 设备应用白屏 + React hooks 顺序告警 | `EquipmentApp` 在条件 `return` 后调用 `useMemo` | 将 `useMemo` 移至条件返回前 |
| 安全考核生成后渲染异常 | `buildQuiz` 直接返回 `options_json` 字符串 | 归一化 `options` 为数组（`domain/safety.js`） |
| 场景工厂勾选阶段门 500 | `gates` 表无 `updated_at` 列 | 仅更新 `checklist_json` |
| 知识检索文本匹配超时（自动化） | 隐藏 Tab 的文本先被匹配 | `waitText` 过滤可见元素；修正断言文案 |
| Console 告警：antd `message` 静态方法、Router future flags、Table rowKey index、favicon 404 | 框架版本行为 | 新增 `FeedbackBridge` 上下文 message；`HashRouter future`；修正 rowKey；新增 `favicon.svg` |
| 设备名称/工单标题重复（“M-101 立式磨机 M-101”“【M-101】【M-101】”） | 种子数据与拼接逻辑 | 规范设备名与工单标题拼接 |
| 任务编号/审批编号同日重复 | 计数逻辑未取最大序号 | 改为当天最大序号 + 1 |

---

## 五、已知边界（与规划阶段说明一致）

- **数据与连接**：演示环境使用本地确定性时序与契约化连接器样例；接真实工厂时替换为 OPC UA / MQTT+Sparkplug B / MES / CMMS 等适配器即可（接口已抽象）。
- **模型调用**：默认本地确定性模板引擎（无需外网、无敏感数据出域）；配置 `LLM_BASE_URL / LLM_API_KEY / LLM_MODEL` 后启用 OpenAI 兼容解释增强；私有化模型可在模型注册表中登记后路由。
- **规划第 2–3 年能力**（多租户隔离、边缘 Runner 远程纳管、应用/技能市场、伙伴认证、订阅计费）：本版已完成数据模型与界面骨架预留（租户/权限矩阵/配额/场景包/阶段门/审计链），未做完整多租户运行时隔离。
- 演示登录为“选择岗位身份”（免密）用于展示七类角色；接入企业统一身份认证（SSO/OIDC）为部署集成项。

---

## 六、复现方式

```bash
# 依赖已安装（server/node_modules、web/node_modules、根 node_modules/playwright-core）
cd industrial-workbench/server && npm run dev          # 8787
cd ../web && npm run dev                                # 5173（/api 代理至 8787）

# 自动化测试
node --test tests/*.test.mjs                            # 13/13
cd web && npx tsc --noEmit && npm run build             # 类型 + 构建
cd .. && npm run test:e2e                               # 29/29（自动重置演示数据）

# 生产单口模式
cd server && npm start                                  # 访问 http://127.0.0.1:8787
```

**验收产物**：
- `industrial-workbench/e2e/acceptance-report.json`（逐项结果与耗时）
- `industrial-workbench/e2e/run.log`（可读日志）
- `industrial-workbench/e2e/screenshots/`（关键界面截图）
- `industrial-workbench/e2e/prod-workbench.png`（生产静态托管冒烟截图）

---

## 七、增量更新（2026-12-29）

### 7.1 场景优先级矩阵文字重叠修复

- **问题**：散点图直接在气泡上方显示场景全名，右上区域场景密集（尤其“供应链齐套跟单”与“能耗优化”四维得分完全相同）导致文字互相覆盖。
- **方案**：
  - 气泡内改为显示**编号**（1–8），右侧「场景清单」每项增加同款彩色编号徽标，形成编号映射；
  - 同分/同位场景采用对称散点错开显示（tooltip 标注原始四维得分，并提示为避免重叠已错开）；
  - 补充 P0/P1/P2 图例；点击气泡与右侧场景卡均可加载对应场景详情（`EChart` 支持 `onEvents`）。
- **验证**：`e2e/chat-acceptance.mjs` 步骤 1 断言编号映射与点击联动，截图 `e2e/screenshots/36-scenarios-matrix.png`、`37-scenarios-detail.png` 无文字重叠。

### 7.2 Codex 风格 AI 对话（`/chat`）

- **后端**：新增 `chat_sessions` / `chat_messages` 表、`services/chatService.js`、`routes/chat.js`；提供 `GET /api/chat/suggestions`、会话 CRUD 与 `POST /api/chat/sessions/:id/messages`。
  - 意图路由：查询意图（帮助 / 我的待办审批 / 任务列表 / 未关闭报警 / 最近交付物）优先；否则按关键词（+“设计/图纸/研发”触发规则）路由到 8 个场景技能；支持手动指定场景与模型；
  - 场景执行复用既有确定性任务执行器（创建任务单 → 执行 → 交付物/审批），回复携带步骤、引用、产物、审批与任务关联；写操作仍进入审批；
  - 多轮上下文：继承同场景上一轮回的 `object`（如“再生成一份工单草案”继续针对 M-101）；
  - 知识库兜底：未匹配场景时检索现行知识条款作答；会话归属校验（越权 403）与审计 `chat.message`。
- **前端**：新增 `pages/ChatPage.tsx`，左侧会话列表（新建/切换/删除/自动标题/最近消息预览）、欢迎页 10 张快捷提示卡片、消息流（用户气泡 / AI 消息：场景与任务标签、Markdown 回答、打字机效果与阶段执行动画、可展开的执行步骤与参考来源、产物卡片点击预览 `ArtifactViewer`、审批提示卡、关联任务跳转）、底部 Codex 风格输入框（Enter 发送 / Shift+Enter 换行、场景与模型选择）；侧边栏与顶栏新增「AI 对话」入口。
- **修复的既有缺陷**：安全规程问答的条款正文取值（`content||snippet`）与检索词偏置导致回答出现 `undefined` 且“煤气防护 5.3”未优先命中；调整后回答改为直接引用条款正文且 5.3 优先。

### 7.3 增量验收结果

| 验收项 | 结果 |
| --- | --- |
| 后端单元测试（`tests/*.test.mjs`，含 5 项对话测试） | **18 / 18 通过** |
| 前端严格类型检查 + 生产构建 | **通过**（启动器自动重建） |
| 全量回归端到端（`e2e/acceptance.mjs`，单口 8787） | **29 / 29 通过**（0 Console/Page Errors） |
| 场景矩阵 + AI 对话端到端（`npm run test:chat`） | **10 / 10 通过**（0 Console/Page Errors） |

对话验收覆盖：欢迎页与导航入口、设备诊断首轮（场景识别/根因/6 步执行/4 条引用/2 个产物/待审批/任务关联）、执行步骤展开、产物预览、多轮上下文继承、质量 8D、SOP 参数核对、待办查询与帮助、会话刷新持久化与切换、多用户隔离（403）、后端任务/审批/审计链核对。截图：`36-scenarios-matrix.png` ~ `48-chat-isolation.png`，报告：`e2e/chat-acceptance-report.json`。

---

## 八、演示视频（1080P，2026-12-29）

**交付文件**

| 文件 | 说明 |
| --- | --- |
| `demo/工业AI工作台-功能演示-1080P.mp4` | 主视频：1920×1080、H.264 High、25 fps、yuv420p、6 分 52 秒（411.7 s）、46.37 MB；章节标题卡 + 底部字幕条 + 鼠标光圈/点击涟漪；无配音（字幕讲解） |
| `demo/工业AI工作台-功能演示-封面.png` | 1080P 视频封面（标题卡） |
| `demo/工业AI工作台-功能演示-章节速览.png` | 全片 25 格章节速览图（内容验收用） |
| `industrial-workbench/e2e/demo-video.mjs` | 录制脚本（Playwright 1920×1080 录屏 + 系统 ffmpeg 转 H.264）；`npm run demo:video` 可复现；`DEMO_DRY=1 DEMO_SPEED=0.05` 可快速走查 |
| `industrial-workbench/e2e/demo-video-report.json` | 章节耗时、输出规格、告警与 Console 报错记录 |

**视频结构（8 章全功能，章节耗时来自录制报告）**

| 章节 | 内容 | 耗时 |
| --- | --- | --- |
| 开场 | 标题卡：工业 AI 工作台 V1.0 · 1+1+5+N | ~6 s |
| 01 统一入口与角色工作台 | 登录页七类角色与三条红线 → 张明远登录角色工作台（我的任务/待办/快捷应用/北极星/经营指标/报警与隐患/交付物）→ 切换为陈思雨验证角色化再切回 | ~33 s |
| 02 AI 对话 · Codex 风格 | 欢迎页快捷提示 → 设备诊断对话（执行阶段动画/打字机/6 步执行/4 条引用/产物预览/审批提示）→ 多轮上下文“再生成一份工单草案” → 质量 8D 新对话 → 我的待办查询 → 历史会话切换 | 64.9 s |
| 03 任务与受控审批闭环 | 任务列表 → 新建任务单五字段组 → 保存并立即执行 → 任务详情（五字段/执行步骤/引用/执行轨迹/交付物）→ 审批中心影响预览 → 二次确认 → CMMS 回执 → 切换「已完成」查看回执 | 49.6 s |
| 04 应用中心 · 8 个工业场景 | 设备点检与检修（测点切换/AI 诊断）、质量分析与 8D（偏差表/AI 生成 8D）、工艺 SOP 助手（检索核对/变更评估草稿）、生产报表与班前会、安全培训与合规（问答/组卷作答评分/隐患整改）、能耗优化、供应链齐套跟单、研发设计辅助 | 123.5 s |
| 05 可信底座 | 知识与数据（条款检索/语义模型/指标字典/数据质量）、技能中心（技能包抽屉/SKILL.md/运行评测）、智能体中心（L1/L2/L3） | 45.5 s |
| 06 连接与模型 · 交付中心 | 连接器健康检查 → 模型路由预览与配额 → 交付物 8D 报告结构化预览 | 34.4 s |
| 07 运营看板 · 治理与审计 | 北极星/KPI 趋势/价值核算/模型成本 → 审计链一键校验 → 权限矩阵/配额与成本/数据分类分级 | 31.2 s |
| 08 场景工厂 · 设置 · 结尾 | 编号气泡优先级矩阵与场景详情 → 设置（租户/部署/工厂/用户角色/平台参数）→ 结束卡（测试成果与启动器） | 28.9 s |

**验收方式**：`ffprobe` 校验分辨率/编码/帧率/时长；`ffmpeg` 按秒抽帧检查无异常空白（仅正常加载态与章节过场），抽查封面、Chat 对话、场景矩阵、结束卡等关键帧；录制报告 `warnings=0`、`consoleErrors=0`，8 个章节全部通过。

### 8.1 配音版（参考政务汇报片风格增补，2026-12-29）

参考《环境应急监测智能辅助系统建设与应用情况汇报》等政务汇报片做法（神经网络中文解说 + 逐句字幕 + 章节化结构 + 轻微配乐），在 1080P 原版基础上新增神经网络配音版：

| 项目 | 说明 |
| --- | --- |
| 成片 | `demo/工业AI工作台-功能演示-1080P-配音版.mp4`（1920×1080 / H.264 High / 25fps / 6 分 52 秒 / 55.94 MB；视频流直接复制原版，无二次压缩损失） |
| 音频 | AAC 192kbps · 48 kHz 立体声；整体响度 **-16.24 LUFS**、真峰值 **-0.86 dBTP**、LRA 4.3 LU（与参考汇报片 -16.01 LUFS / -1.37 dBTP 对齐） |
| 解说 | `zh-CN-YunyangNeural`（新闻播报风格男声，语气专业），语速 +5%；共 **45 句 / 约 3900 字**，覆盖开场、8 大章节与结束卡 |
| 时间轴对齐 | 通过帧亮度分析自动识别 9 段标题/章节/结尾标题卡，切分 10 个时间窗（title、ch1–ch8、end）；逐句对齐装配，各章旁白在章节结束前 1–5 s 收束（例如 ch4 118.5 s / 123.6 s、ch2 61.0 s / 64.8 s） |
| 配乐 | 程序化合成的原创轻配乐（D–Bm–G–A 柔和 Pad + 低音 + 稀疏琶音），平均比人声低约 17 LU（-33 LUFS 左右），不干扰解说 |
| 字幕 | `demo/工业AI工作台-功能演示-配音字幕.srt`（45 句，时间码与解说逐句对应，可外挂或二次编辑） |
| 脚本/配置 | `e2e/demo-voice.mjs`（自动检测时间窗 → TTS → 装配 → 合成配乐 → loudnorm 响度归一化 → 混音 → 封装，输出封面外全部产物与 `e2e/demo-voice-report.json`）；`e2e/demo-narration.json`（旁白文案与时间窗参数） |
| 复现 | `npm run demo:voice`（需 `edge-tts` CLI，可用 `EDGE_TTS` 指定路径；已验证 `edge-tts 7.4.3`） |

**配音版验收**：`ffprobe` 确认 1920×1080 H.264 + AAC 48k 立体声、时长 411.72s；`loudnorm` 检测整体响度 -16.24 LUFS / TP -0.86 dBTP / LRA 4.3 LU；`volumedetect` 母带 mean -20.4 dB / max -1.0 dB；抽查各章节起止（标题 1.6–5.15s、ch1 7.6–31.6s、ch2 34.1–93.8s、ch3 98.6–144.6s、ch4 148.2–265.7s、ch5 271.8–313.9s、ch6 317.2–348.9s、ch7 351.6–379.8s、ch8 382.8–401.9s、结束 404.7–411.15s）与画面章节边界一致；SRT 45 句完整。

---

## 九、企业系统集群与跨系统综合调度（2026-12-29 增补）

**背景**：连接与模型中心原有 11 个连接器仅有契约与样例（空壳），模型配置后缺少真实可查、可关联、可受控写回的业务系统支撑。本次将 11 套企业系统建设为**内置业务实例**（模拟数据 + 可查询 API + 系统工作台 + 受控写），并新增**综合调度台**，让已配置模型真实参与跨系统调度、报告生成与审批下发。

### 9.1 系统实例与资源（55 类资源 / 460 条业务记录）

新增 `mock_resources`（系统 / 资源 / 记录键 / JSON 数据）与 `dispatch_runs` 表；`ensureSystemData` 在首次启动与每次演示数据重置时自动写入种子（事务批量写入）。按系统自动注册资源目录、字段定义（中文列名 / 数值 / 状态 / 进度类型）、搜索、详情与受控写。

| 系统 | 资源（记录数） | 合计 |
| --- | --- | --- |
| MES 制造执行系统 | 生产工单 13、工序报工 15、批次记录 6、产线与工位 5、停机事件 8、日产出与 OEE 14 | 61 |
| ERP 企业资源计划 | 物料主数据 12、库存 12、采购订单 8、供应商 8、销售订单 8、生产 BOM 6、月度经营 6 | 60 |
| PLM 产品生命周期管理 | 图纸与工艺文件 9、零部件 8、EBOM 10、工程变更 ECO 6、标准规范 5、设计工艺参数 8 | 46 |
| QMS 质量管理系统 | 检验单 10、缺陷记录 5、客诉 2、8D 报告 5、CAPA 6、SPC 控制计划 5 | 33 |
| CMMS / EAM 设备管理 | 设备台账 7、维修工单（与审批回执同步）、点检记录 12、维保计划 6、备件库存 8、故障记录 8、作业许可 5、隐患台账 6 | 55 |
| LIMS 实验室管理 | 样品登记 8、油液化验 6、材料检测 4、检测仪器 5 | 23 |
| SCADA 监控组态 | 实时测点 15（13 个确定性传感器测点 + 煤气区域 CO / 管网压力）、报警记录 5、控制器与通信节点 6 | 26 |
| OPC UA 网关 | 地址空间节点 19（M101.* / K201.* / H301.* 等）、会话 3、订阅 4 | 26 |
| MQTT / Sparkplug B | 主题 9、最近消息 12、边缘节点 4 | 25 |
| 时序数据库（TDengine） | 测点表 13、24h 统计 13、分区域能耗序列 40、查询模板 4 | 70 |
| WMS 仓储管理 | 仓库 3、批次库存 12、入库单 6、出库单 6、库存流水 8 | 35 |
| **合计** | **55 类资源** | **460 条** |

数据之间保持跨系统一致：例如 M-101 振动报警（SCADA / TSDB / OPC UA / MQTT）↔ 油液水分 0.16%、铁谱 92 ppm（LIMS）↔ 主轴承库存 3 套（CMMS 备件 / ERP 库存 / WMS 库位）↔ 在制煤粉工单 MO-20261228-PM01（MES）↔ 采购在途 PO-20261215-04（ERP）；批次 B20261218 裂纹（QMS）↔ 烧结温度 1185℃ / 冷却速率 38℃/min（MES 批次与报工）↔ 工艺窗口 1130~1165℃ / 20~30℃/min（PLM）↔ 成品库存 86 件冻结与已发货 12 件（WMS / ERP）。

### 9.2 系统工作台与受控写

- **前端**：新增 `/systems` 企业系统集群页（11 套系统卡片、资源与记录统计、协议分布）与 `/systems/:id` 系统工作台（系统元数据、资源卡片、可搜索表格、行详情抽屉、健康检查）；侧边栏新增「企业系统」，连接与模型中心新增「企业系统」页签与每个连接器卡片的「进入系统」入口。
- **时序浏览器**：SCADA / TSDB 系统内置 EChart 时序浏览器（测点选择、最新/均值/范围、预警/报警阈值线）。
- **受控写闭环**：QMS / CMMS 系统工作台提供「新建维修工单草案」「新建 CAPA 草案」→ `POST /api/systems/:id/drafts` 调用 `createApproval`（动作预览、影响评估、幂等键）→ 审批中心按角色二次确认 → 受控写入适配器写回 `work_orders` / `mock_resources` → 返回回执（`CMMS-ACK-*` / `QMS-ACK-*`），新记录即时出现在对应系统资源列表（CMMS 维修工单 / QMS CAPA）并写入哈希链审计。
- **演示重置**：`POST /api/dev/reset` 在重建表与基础种子后同步重建企业系统实例数据（460 条）。

### 9.3 跨系统综合调度（6 个场景）

入口：连接与模型中心 →「综合调度」页签（或 `/connections` 内调度台）。选择场景、调度模型（`auto` 自动路由或指定任一模型）与调度目标后执行，全程展示工具调用轨迹、关键发现、返回数据、洞察与结论。

| 场景 | 协同系统 | 工具调用步数 | 自动路由模型 | 交付物 / 审批 |
| --- | --- | --- | --- | --- |
| M-101 振动异常综合调度 | SCADA / TSDB / OPC UA / LIMS / CMMS / ERP / WMS / MES（8） | 9 | 行业微调模型 Industrial-32B | 调度报告 + CMMS 维修工单审批草案 |
| B20261218 质量追溯 | QMS / MES / LIMS / PLM / WMS / ERP（6） | 8 | 厂内私有通用大模型 Qwen2.5-72B | 调度报告 + QMS CAPA 审批草案 |
| 订单齐套与交付风险 | ERP / MES / WMS / QMS（4） | 7 | 行业微调模型 Industrial-32B | 调度报告 |
| 高能耗异常综合调度 | TSDB / SCADA / MES / ERP / CMMS（5） | 5 | 行业微调模型 Industrial-32B | 调度报告 |
| ECO-2026-004 变更影响评估 | PLM / ERP / CMMS / MES / WMS（5） | 8 | 厂内私有通用大模型 Qwen2.5-72B | 调度报告 |
| M-101 检修作业安全合规 | CMMS / SCADA / MES / PLM（4） | 6 | 厂内私有通用大模型 Qwen2.5-72B | 调度报告 |

**运行机制**：
1. 模型网关 `routeModel` 按数据敏感度 / 任务类型自动路由或使用指定模型；记录模型用量（tokens）与任务成本；配置外部 LLM 时 `tryLlmEnhance` 追加「模型解读」，否则为本地确定性引擎（`provider=local`）。
2. 每种场景编排 5–9 步只读工具调用，每步包含系统（名称 / 编码 / 协议 / 颜色）、动作、查询语句、返回记录（可展开数据表）、关键发现、摘要与工具耗时；页面逐步回放展示。
3. 生成分级洞察（风险 / 关注 / 有利 / 信息）与 Markdown 综合结论、建议动作；实测单次调度约 0.4–0.7 s（确定性规则计算）。
4. 保存 `dispatch_report` 类型交付物（交付中心可检索、预览、签署、归档、下载），记录 `dispatch_runs` 历史，并写入审计 `dispatch.run`。
5. 设备诊断与质量追溯场景自动生成审批草案；审批通过后：`equipment_overhaul` 写入 CMMS 维修工单（状态「待派工」），`quality_trace` 写入 QMS CAPA（`CAPA-2026-021`，状态「执行中」）。

### 9.4 新增接口与代码清单

- 后端：`services/systemCatalog.js`（系统 UI 元数据与 55 类资源字段定义）、`services/systemSeed.js`（460 条跨系统一致的业务数据种子）、`services/systemHub.js`（规模化种子事务写入、资源查询 / 搜索 / 详情、时序序列、受控写校验）、`services/dispatchService.js`（6 个场景编排器、报告生成、审批草案、历史记录）、`routes/systems.js`（企业系统与调度 API）；`approvalService.js` 审批通过后同步写入模拟资源（CMMS 工单 / QMS CAPA）；`routes/api.js` 重置时重建系统数据。
- API：`GET /api/systems/overview`、`GET /api/systems/:id/overview`、`GET /api/systems/:id/resources/:resource?q=`、`GET /api/systems/:id/resources/:resource/:key`、`GET /api/systems/:id/series?measurement=`、`POST /api/systems/:id/drafts`；`GET /api/dispatch/scenarios`、`POST /api/dispatch/run`、`GET /api/dispatch/runs`、`GET /api/dispatch/runs/:id`。
- 前端：`pages/SystemsPage.tsx`、`pages/SystemsCluster.tsx`、`pages/SystemWorkspacePage.tsx`、`components/DispatchConsole.tsx`；`ConnectionsPage.tsx` 新增「企业系统」「综合调度」页签与连接器「进入系统」按钮；`ArtifactViewer.tsx` 新增 `dispatch_report` 结构化渲染；`AppLayout` 新增侧边栏「企业系统」；`ArtifactViewer` / 交付中心识别 `dispatch_report`。

### 9.5 增量验收结果

| 验收项 | 结果 |
| --- | --- |
| 后端单元测试（`tests/*.test.mjs`，新增 `systems.test.mjs` 3 项） | **21 / 21 通过** |
| 前端严格类型检查（`tsc --noEmit`）与生产构建（`vite build`） | **通过** |
| 企业系统 + 综合调度端到端（`npm run test:systems`，`e2e/systems-acceptance.mjs`） | **8 / 8 通过**（0 Console / Page Errors，0 失败请求） |
| 全量回归端到端（`e2e/acceptance.mjs`，生产单口 8787） | **29 / 29 通过**（0 Console / Page Errors） |
| 场景矩阵 + AI 对话回归（`npm run test:chat`） | **10 / 10 通过**（0 Console / Page Errors） |
| 调度记录 / 交付物 / 模型用量核对 | 2 次调度 → 2 份 `dispatch_report` 交付物、2 条调度记录、模型 `industrial-private-32b` 与 `industrial-private-72b` 用量均增加 |

**端到端覆盖（8 项）**：
1. 连接与模型中心：企业系统 / 综合调度 / 连接器 / 模型网关页签与 11 个连接器「进入系统」入口；
2. 企业系统集群：11 套系统实例、资源标签、460 条业务记录统计；
3. MES 系统工作台：6 类资源、生产工单表格、搜索 `PM01` 过滤为 1 条、详情抽屉（计划量 3600 / 一号喷煤线）、健康检查；
4. 侧边栏「企业系统」→ ERP 系统（库存低于安全库存、采购订单延期）；SCADA 时序浏览器（canvas、M101-VIB-X 报警）；TSDB 24h 统计（m101_vib_x 上升 / 异常）；
5. CMMS 受控写：草案提交 → 审批中心二次确认 → `CMMS-ACK-*` 回执 → CMMS 资源出现新工单「待派工 / M-101」；
6. 综合调度 M-101：9 步跨 8 系统调用、返回数据展开、洞察、调度报告预览（`跨系统工具调用轨迹（9 步）` / 调度信息 / 业务记录数）、审批通过 → CMMS 资源出现「主轴承检查与润滑处置（综合调度）」工单；
7. 综合调度质量追溯 + 指定模型 `Qwen2.5-72B-Instruct`：8 步跨 6 系统调用、CAPA-2026-021 建议、切换质量工程师审批 → `QMS-ACK-*` → QMS CAPA 资源出现 `CAPA-2026-021`（执行中 / 李文博）；
8. 交付中心检索调度报告（类型标签「跨系统综合调度报告」）、模型用量与调度历史核对。

**新增截图（13 张，`e2e/screenshots/`）**：`sys-01-connections.png`、`sys-02-systems-cluster.png`、`sys-03-mes-workspace.png`、`sys-04-scada.png`、`sys-05-tsdb.png`、`sys-06-cmms-draft.png`、`sys-07-cmms-work-orders.png`、`sys-08-dispatch-result.png`、`sys-09-dispatch-records.png`、`sys-10-dispatch-report.png`、`sys-11-dispatch-quality.png`、`sys-12-qms-capas.png`、`sys-13-artifacts.png`。

**验收结论**：企业系统集群（11 套 / 55 类资源 / 460 条记录）、系统工作台、受控写闭环与跨系统综合调度全部建设完成并通过单元测试、类型构建、新场景端到端与全量回归验收；原有功能无回归。演示数据库在验收结束后重置为干净种子状态（含 460 条企业系统记录）。

---

## 十、DeepSeek 模型接入与跨系统 AI 问答（2026-12-30 增补）

**目的**：将 DeepSeek 官方 API 配置进工作台，并验证智能问答能否真正读取全部 11 套企业系统数据（而非只回答通用内容）。

### 10.1 配置方式

- 本地凭证文件 `industrial-workbench/.env.local`（权限 600，已被 `.gitignore` 的 `.env.*` 规则忽略，不进入版本库、不写入文档/日志/代码）：
  - `LLM_BASE_URL=https://api.deepseek.com`
  - `LLM_API_KEY=<DeepSeek 官方 API Key，仅本地保存>`
  - `LLM_MODEL=deepseek-chat`
- `server/src/index.js` 新增 `loadLocalEnv()`：服务启动时加载 `.env.local`，已存在的环境变量优先（不覆盖部署环境显式注入的值）；启动日志仅输出 `external LLM configured: model=deepseek-chat base=https://api.deepseek.com`（不输出 Key）。
- 验证：直接调用 DeepSeek `/chat/completions`（简单问答 + tools 工具调用）均 HTTP 200，模型可正确发起 `tool_calls` 并在收到 tool 结果后生成中文回答。
- 配置生效后：`GET /api/systems/qa/status` 返回 `configured=true, provider=deepseek, model=deepseek-chat, systemCount=11, resourceCount=55, recordCount=460`；工作台模型网关 `modelProvider` 变为 `openai-compatible`。

### 10.2 实现内容

- **后端 `services/systemQaService.js`**（OpenAI 兼容 Chat Completions + tools/function calling 多轮循环）：
  - 每个问题最多 8 轮模型调用；每轮模型可并行发起多个工具调用，服务端执行后以 `role: tool` 回传结果继续推理；最终无工具调用时输出回答。
  - 输出被 `max_tokens` 截断（`finish_reason=length`）时自动续写最多 2 次，保证长回答完整；`max_tokens=6000`。
  - 累计 DeepSeek `usage`（prompt / completion / total tokens），写入模型用量统计（`recordModelUsage`）；保存 `system_qa_runs`（问题、回答、provider/model、返回模型、工具轨迹、systemsRead、usage、轮次、耗时、发起人）；写入审计 `systems.qa`。
  - 工具全部只读（`run_dispatch_scenario` 使用 `previewDispatch`，不创建审批/交付物/调度记录）。
- **工具清单（7 个）**：

| 工具 | 作用 |
| --- | --- |
| `list_systems` | 列出 11 套系统（ID / 编码 / 协议 / 资源类数与记录数） |
| `read_all_systems` | 一次读取全部 11 套系统的资源目录与样例记录（每类资源 0–2 条样例） |
| `system_overview` | 读取指定系统的资源目录、记录数与样例 |
| `query_resource` | 按系统 + 资源 key 查询记录，支持关键词 `q` 与 `limit`（1–20 条） |
| `get_series` | 读取 SCADA / TSDB 测点 24h 统计（最新/均值/极值/趋势/状态/最近点） |
| `list_dispatch_scenarios` | 列出 6 个综合调度场景 |
| `run_dispatch_scenario` | 只读预览指定综合调度场景（步骤、洞察、结论、建议） |

- **提示词约束**：必须调用工具取数后再回答、不得编造；要求"读取所有系统"时必须覆盖全部 11 套并逐一使用系统编码作小标题、给出资源类别/记录数与至少一个真实数据示例、结尾注明"已读取系统 11/11"；支持系统向导定位 + 综合调度场景工具。
- **API**：`GET /api/systems/qa/status`、`POST /api/systems/qa`（`{ question, modelCode? }`，201 返回 `answer / trace / systemsRead / systemsAll / missingSystems / usage / rounds / durationMs`）、`GET /api/systems/qa/runs`、`GET /api/systems/qa/runs/:id`。
- **前端**：
  - 新增 `components/SystemQaPanel.tsx`：展示 DeepSeek 连接状态（DeepSeek · deepseek-chat 已连接）、5 个示例问题、提问框、回答 Markdown、已读取系统覆盖标签（11/11 全绿）、可展开的模型读取轨迹（工具/参数/摘要/系统标签/耗时）、最近问答记录（可回看）；同时挂载于 `/systems` 页面顶部与 连接与模型 →「企业系统」页签顶部。
  - AI 对话（`/chat`）新增跨系统系统数据问答意图（"读取全部系统 / 各系统概况 / 企业系统数据 / 跨系统数据"等）：调用同一 `askSystems`，回复展示 DeepSeek 模型与「已读取系统 11/11 套」、工具调用步骤；普通场景对话意图不受影响。
  - 增强 `MarkdownView`：支持 `#`~`####` 标题、表格（`|...|` + 分隔行）、水平分隔线，DeepSeek 输出的表格/标题在回答与对话中均正确渲染。
  - 综合调度（`runDispatch`）与任务执行（`taskEngine`）的 `tryLlmEnhance` 随外部模型配置自动启用：调度结论追加「### 模型解读」，`metrics.provider=openai-compatible+local`。

### 10.3 真实 DeepSeek 验收结果（`npm run test:qa`，6 / 6 通过）

| 验收项 | 结果 |
| --- | --- |
| 单测（含新增 `tests/systemQa.test.mjs` 3 项：mock LLM 读取全部 11 套系统 / 工具查询与综合调度只读无副作用 / 未配置 503 与失败 502 不泄露密钥） | **24 / 24 通过** |
| 前端 `tsc --noEmit` + `vite build` | **通过** |
| 真实 DeepSeek 端到端（`e2e/system-qa-acceptance.mjs`） | **6 / 6 通过**，0 Console / Page Errors，0 失败请求 |
| 回归：全量验收（带 DeepSeek 模型解读） | **29 / 29 通过**（0 Console / Page Errors） |
| 回归：场景矩阵 + AI 对话 | **10 / 10 通过**（0 Console / Page Errors） |
| 回归：企业系统 + 综合调度 | **8 / 8 通过**（0 Console / Page Errors） |

**真实模型调用记录（2026-12-30 运行，配置模型 `deepseek-chat`，API 返回 `deepseek-flash`）**：

| 序号 | 请求 | 工具调用 | 读取系统 | tokens | 耗时 |
| --- | --- | --- | --- | --- | --- |
| QA-20261230-001 | 读取全部 11 个企业系统并逐一说明 | 2 轮 / 2 次：`list_systems` → `read_all_systems` | **11 / 11** | 13,558 | 5.7 s |
| QA-20261230-002 | M-101 振动报警涉及哪些系统、备件是否满足检修与生产影响 | 7 轮 / 18 次：`run_dispatch_scenario` + 多次 `query_resource` / `get_series` / `system_overview` | 8 / 11（相关系统） | 57,259 | 13.2 s |
| QA-20261230-003（AI 对话入口） | 请读取全部企业系统，逐一说明各系统核心资源与实际数据 | 2 次（`list_systems` → `read_all_systems`） | **11 / 11** | 13,918 | 7.1 s |
| 综合调度 `DP-20261230-001`（energy_ops） | 自动路由 + DeepSeek 模型解读 | 确定性 5 步调度 + 模型解读 | 5 套协同系统 | 525 | — |

- **QA-20261230-001 回答内容核对**：覆盖全部 11 套系统并逐节列出资源类别与记录数（MES 6 类 / 61 条、ERP 7 类 / 60 条、PLM 6 类 / 46 条、QMS 6 类 / 33 条、CMMS 8 类 / 55 条、LIMS 4 类 / 23 条、SCADA 3 类 / 26 条、OPC UA 3 类 / 26 条、MQTT 3 类 / 25 条、TSDB 4 类 / 70 条、WMS 5 类 / 35 条，合计 55 类 / 460 条）与真实数据示例（如 MES 工单 `MO-20261228-PM01`、ERP 采购单 `PO-20261226-01`、PLM 图纸 `DWG-M101-00`、QMS 缺陷 `QF-20261218-03`、CMMS 点检 `INS-20261228-01`（7.18 mm/s 异常）、LIMS 油液水分 0.16% / 铁谱 92 ppm、SCADA `M101-VIB-X=7.611 mm/s` 报警、OPC UA 节点同值、MQTT 消息 `MSG-20261229-001`、TSDB `m101_vib_x` 均值 4.802 / 趋势上升、WMS 出库单 `OUT-20261228-01` 等），并给出 M-101 跨系统一致性观察，结尾确认「已读取系统：11/11」。
- **只读与安全核对**：工具调用全程只读——验证问答不新增交付物 / 审批 / 调度记录；`/api/systems/qa/status` 不返回密钥；模拟 401 错误信息不包含 API Key；密钥仅存在于本地 `.env.local`（git 忽略）与运行进程环境变量中。
- **AI 对话入口**：消息 meta `intentType=system_qa`，展示「跨系统问答」标签、DeepSeek 模型、「已读取系统 11/11 套」、tokens/耗时与「执行步骤（2 步）」；回答 Markdown 表格渲染正常（截图 `qa-04-chat.png`）。
- **综合调度模型增强**：`energy_ops` 调度结论追加「### 模型解读」并经 `metrics.provider=openai-compatible+local` 记录；语义由 DeepSeek 基于确定性结论概括生成。

**新增截图（5 张，`e2e/screenshots/`）**：`qa-01-panel.png`（问答面板与模型状态）、`qa-02-all-systems.png`（读取全部 11 套系统回答 + 轨迹 + 11/11 覆盖）、`qa-03-m101.png`（M-101 跨系统问答）、`qa-04-chat.png`（AI 对话入口跨系统问答与表格渲染）、`qa-05-dispatch-model.png`。

**验收结论**：DeepSeek 官方 API 已配置并生效；跨系统 AI 问答可通过受控工具调用读取全部 11 套企业系统（11/11 覆盖，55 类资源 / 460 条业务记录），回答基于真实数据并给出工具轨迹、覆盖系统与用量统计；AI 对话与综合调度模型增强同步接入，单元测试与全部端到端回归通过，0 Console / Page Errors。密钥仅保存在本地 gitignore 文件中，未进入版本库或文档。演示数据库保留 3 条真实问答记录（QA-20261230-001 ~ 003）供查看。

---

## 十一、智能体「去使用」、对话式创建专家与技能资产（2026-12-30 增补）

**需求**：① 智能体中心已上线的智能体可以点击「去使用」进入对话框对话；② 支持智能体创建（类似 WorkBuddy 的专家）；③ 支持技能创建、导入、上架（参考晓伴源码技能中心），创建应可通过对话方式完成；④ 跨系统问答放在问答界面，不应放在系统集成界面。

### 11.1 智能体「去使用」与对话模式

- **内置专家人设**：新增 `server/src/seed/agentProfiles.js`，为 8 个内置智能体补齐 `tagline / opening_message / system_prompt / suggestions（3 个建议问题）/ avatar_color / source=内置 / creator_name`；种子写入与 `migrate()`（针对既有数据库，仅补齐空字段、不覆盖用户配置）均生效。
- **卡片「去使用」**：智能体中心卡片新增「去使用」主按钮（可用状态=非草稿/非已下线）→ 跳转 `/chat?agent=<id>`；自定义智能体支持「下线 / 上线」（`PATCH /api/agents/:id`），下线后 `askAgent` 返回 409。
- **专属欢迎页**：ChatPage 读取 `agent` 查询参数加载 `/api/agents/:id`，无消息时展示智能体欢迎页：彩色头像（首字）、名称、编码、授权等级、关联场景、开场白（Markdown）、关联技能标签、建议问题卡片、返回智能体中心按钮；顶栏/侧栏标注「智能体：xxx」。
- **智能体会话**：`chat_sessions` 新增 `agent_id`（`migrate()` 自动加列）；`POST /chat/sessions` 支持 `agentId`；会话列表返回 `agentName/agentColor/agentLevel` 并显示「智能体 xxx」；页面刷新/切换会话时按 `session.agentId` 恢复智能体信息。
- **对话执行（`askAgent`）**：在 `systemQaService` 中复用 DeepSeek 多轮工具调用循环，注入「智能体名称 + 定位/简介 + 授权等级说明 + 场景 + 完整系统提示词 + 关联技能（名称/分类/适用条件/验收规则）+ 编排流程 + 工具与知识库说明」作为 persona；携带当前会话最近 8 条历史消息（user/assistant，各截断 1800 字）；使用智能体配置的模型（`modelCode` 进入用量统计）；工具新增第 8 个只读工具 `search_knowledge`（检索工业知识库现行条款、版本与生效日期）。回复作为普通聊天消息保存：`meta.intentType='agent'`、`agentId/agentName/agentAvatarColor`、provider/model、tokens、trace、steps（执行步骤折叠块）、`已读取系统 x/11 套`；助手消息头部显示智能体名称与首字头像；发送中沿用智能体头像与名称。

### 11.2 智能体创建（对话式，类似 WorkBuddy 专家）

- **后端 `services/studioService.js`**：
  - `POST /api/agents/draft`（`{ messages, current? }`）：把现有技能（id/key/name/分类/状态）、模型清单、场景清单、当前草稿注入创建助手提示词，DeepSeek 输出 `{ reply, agent }` JSON；`sanitizeAgentDraft` 做服务端校验/修正（名称/定位/简介/等级/场景/模型/技能映射与过滤/系统提示词/开场白/建议问题/工作流/头像颜色；无效模型→auto、无效技能过滤、无技能但有场景时自动关联对应技能）。
  - 多轮修改：前端每次携带历史对话与当前草稿；模型可局部调整并有 `reply` 说明；外部模型不可用时 `fallbackAgentDraft` 基于关键词本地生成草稿并标记 `usedFallback`。
  - `POST /api/agents` 创建（自动编码 `AG-CUSTOM-NN`、id `agc_*`、默认状态「已上线」或「草稿」，写审计 `agent.create`）；`PATCH /api/agents/:id` 编辑/上下线（审计 `agent.update`）；`GET /api/agents` 与 `/agents/:id` 返回 `skillNames`、`skillDetails` 与新字段。
- **前端 `components/AgentCreateDrawer.tsx`**：从「创建智能体」按钮打开抽屉；左侧多轮对话（初始欢迎语、3 个示例问题、输入框 + 发送、状态提示），右侧实时显示可编辑的「智能体配置草稿」：名称、定位、简介、等级、场景、模型、关联技能（多选，来自 `/api/skills`，显示名称/key/上架状态）、开场白、系统提示词、建议问题（tags）、编排流程（tags）、头像颜色（8 色板）；底部「保存为草稿」与「创建并上线」；创建成功后列表刷新、新卡片可见并出现「去使用」。

### 11.3 技能创建、导入、上架（参考晓伴技能中心）

- **参考实现**：对照晓伴源码 `xiaoban-client/apps/plugin-platform/plugins/skills` 的 `SkillCreate`（文件上传 / 在线编辑 / 上架到商店 / 下架）、`SkillInstall`（上传安装技能包）、`SkillPublish`（上架表单）及 `plugins/consultant` 的专家/员工管理流程，落地为适配工业技能包的创建、导入、上架与对话式创建。
- **数据模型**：`skills` 表增量字段 `status`（未上架、已上架、已下架）、`source`（内置、对话创建、导入）、`tags_json`、`author_id`、`published_at`、`created_at`、`updated_at`；`migrate()` 为既有数据库加列并回填（已发布→已上架、source=内置）；8 个种子技能均为「已上架 / 内置」。
- **对话创建技能**：`POST /api/skills/draft` → DeepSeek 生成 `{ reply, skill }`，含 `key/name/category/icon/description/version/owner/agentLevel/applicable/inputs/outputs/dataSources/tools/acceptance/rollback/tags/skillMd`（SKILL.md 含 YAML front-matter + 能力范围/输入输出契约/数据源与工具/确定性校验（验收规则）/回滚）；`sanitizeSkillDraft` 规范化 key/version/数组与 SKILL.md；`fallbackSkillDraft` 本地回退。`POST /api/skills` 创建（`source=对话创建`、status 未上架/已上架、lifecycle 草稿/已发布、key/id 去重、审计 `skill.create`）。前端 `components/SkillCreateDrawer.tsx`：左侧多轮对话 + 右侧全字段可编辑预览（含 SKILL.md 文本编辑、渲染预览）+「保存为草稿 / 保存并上架」。
- **导入 SKILL.md / JSON**：`parseSkillImport` 支持 YAML front-matter + Markdown（解析标题、`>` 用法说明、front-matter 的 name/description/author/version、Markdown 表格或列表形式的输入/输出契约、验收规则、回滚）及 JSON 技能定义；`POST /api/skills/import` 创建（`source=导入`，默认未上架，可传 publish）；写审计 `skill.import`。前端 `components/SkillImportModal.tsx`：选择本地 `.md/.markdown/.txt/.json` 文件（FileReader）或粘贴文本、一键填入示例 SKILL.md、勾选「导入后立即上架」。
- **上架 / 下架**：`POST /api/skills/:id/publish`（status=已上架、lifecycle=已发布、published_at=now）与 `POST /api/skills/:id/unpublish`（status=已下架），写审计 `skill.publish`/`skill.unpublish`。SkillsPage：卡片与详情抽屉均提供上架/下架按钮；卡片/详情展示上架状态、来源、上架时间；支持按上架状态下拉筛选、统计「已上架」数量、导出 SKILL.md（Blob 下载）、继续保留运行评测/使用技能/详情抽屉。
- **智能体关联技能**：Agent 创建草稿可选技能中心中的技能（多选），`sanitizeAgentDraft` 映射为技能 id 并过滤无效项；`askAgent` 在系统提示中注入关联技能的名称、分类、适用条件与验收规则，确保智能体对话遵循技能规范。

### 11.4 跨系统问答迁移到问答界面

- **移除**：`/systems`（SystemsPage）与 连接与模型 →「企业系统」页签（ConnectionsPage）不再挂载 `SystemQaPanel`；仅 `/systems` 页头保留「前往 AI 对话 · 跨系统问答」按钮。
- **迁入 `/chat`**：ChatPage 顶栏新增「跨系统数据问答」按钮、通用欢迎页新增「跨系统数据问答（读取全部企业系统）」入口；点击进入问答模式（URL `/chat?qa=1`）：页头（返回 AI 对话按钮）+ `SystemQaPanel`（模型状态、5 个示例问题、提问框、回答 Markdown、11/11 覆盖、工具轨迹、历史记录）；退出返回原 AI 对话。AI 对话原有的「读取全部系统 / 各系统概况」意图保持不变；通用欢迎页 10 张 `.chat-suggest-card` 数量保持不变（回归验证）。
- **API 不变**：`/api/systems/qa/status`、`POST /api/systems/qa`、`/api/systems/qa/runs`、`/api/systems/qa/runs/:id`（服务仍位于 systemQaService；前端组件改在问答界面使用）。

### 11.5 关键接口与代码清单

- 后端新增/修改：`db.js`（增量列 + 迁移回填）、`seed/agentProfiles.js`、`seed/index.js`、`services/studioService.js`、`services/systemQaService.js`（`search_knowledge`、`askAgent`、persona/history）、`services/chatService.js`（会话 agentId、历史、agent 分支）、`services/serialize.js`、`routes/catalog.js`、`routes/chat.js`。
- 新 API：`POST /api/agents/draft`、`POST /api/agents`、`PATCH /api/agents/:id`；`POST /api/skills/draft`、`POST /api/skills`、`POST /api/skills/import`、`POST /api/skills/:id/publish`、`POST /api/skills/:id/unpublish`；`POST /api/chat/sessions` 新增 `agentId`。
- 前端新增：`components/AgentCreateDrawer.tsx`、`components/SkillCreateDrawer.tsx`、`components/SkillImportModal.tsx`；修改：`pages/AgentsPage.tsx`、`pages/SkillsPage.tsx`、`pages/ChatPage.tsx`、`pages/SystemsPage.tsx`、`pages/ConnectionsPage.tsx`、`styles/global.css`。

### 11.6 验收结果

| 验收项 | 结果 |
| --- | --- |
| 后端单元测试（`tests/*.test.mjs`，新增 `studio.test.mjs` 5 项：种子人设与创建/上下架、DeepSeek 对话创建草稿校验与回退、技能导入解析与上架、`askAgent` 人设/历史/工具/下线、智能体会话绑定） | **29 / 29 通过** |
| 前端 `tsc --noEmit` + `vite build` | **通过** |
| 智能体/技能/问答整合端到端（`npm run test:studio`，`e2e/agents-skills-acceptance.mjs`，真实 DeepSeek） | **8 / 8 通过**，0 Console / Page Errors，0 失败请求 |
| 跨系统问答端到端（`npm run test:qa`，问答入口已迁至 AI 对话） | **6 / 6 通过**（0 Console / Page Errors） |
| 企业系统 + 综合调度回归（`npm run test:systems`） | **8 / 8 通过**（0 Console / Page Errors） |
| 全量回归（`e2e/acceptance.mjs`） | **29 / 29 通过**（0 Console / Page Errors） |
| 场景矩阵 + AI 对话回归（`npm run test:chat`） | **10 / 10 通过**（0 Console / Page Errors） |

**端到端 8 项覆盖（真实 DeepSeek）**：
1. 智能体中心 8 个已上线智能体均有「去使用」按钮，点击「设备诊断智能体」进入 `/chat?agent=ag_equipment` 专属欢迎页（开场白、关联技能「设备点检与检修」、3 个建议问题、顶栏智能体标识）；
2. 点击建议问题「诊断 M-101 振动升高原因，并确认备件是否满足检修」→ 真实 DeepSeek 以智能体人设 + 关联技能执行工具调用（本次 16 次工具调用、读取 8/11 套相关系统、约 7.6 万 tokens），回复含结论/证据/步骤折叠块/模型信息；会话绑定 `agentId=ag_equipment`、`agentName=设备诊断智能体`，回复 `meta.intentType=agent`、`provider=deepseek`；
3. 「安全培训助手」去使用 → 专属欢迎页（高炉煤气区域安全相关开场白与建议问题）；
4. 对话创建智能体：示例「专注高炉喷煤能耗分析的专家，叫能耗管家」→ DeepSeek 生成可编辑草稿 →「创建并上线」→ 新卡片 `AG-CUSTOM-01 能耗管家`（L2 · 关联技能 1 个 · 建议问题 4 个 · 来源 对话创建 · 已上线）→「去使用」→ 以「能耗管家」身份真实对话成功（`meta.agentName=能耗管家`、`provider=deepseek`）；
5. 对话创建技能：示例「设备润滑管理技能」→ DeepSeek 生成完整 SKILL.md 草稿（front-matter + 多章节）→「保存并上架」→ 列表出现「设备润滑管理」（设备 · L2 · v1.0.0 · 已上架 · 对话创建，key 由模型生成，如 `lubrication-management`）；
6. 导入技能：`setInputFiles` 上传 `SKILL.md` 文件（`bearing-lubrication-check` 轴承润滑检查）→ 解析 front-matter（author=设备动力部、version=v1.0.0）、输入契约表格（`equipmentCode`、`focus`）、输出契约、验收规则 2 条、回滚 → 状态「未上架 · 导入」→ 点击「上架」→ 详情确认「已上架」并有上架时间；
7. 跨系统问答迁移：`/systems` 无 `.qa-panel`、无跨系统问答标题、有「前往 AI 对话 · 跨系统问答」按钮；连接与模型 →「企业系统」无 `.qa-panel`；`/chat` 顶栏「跨系统数据问答」与欢迎页入口可用，通用欢迎页 10 张快捷卡片保持不变；点击欢迎页入口进入 `.chat-qa-page`（显示 DeepSeek · deepseek-chat 已连接、5 个示例问题），点击「读取全部 11 个系统并逐一汇总」→ 11/11 覆盖、工具轨迹含 `read_all_systems`、问答历史记录 `systemsRead=11`；点击「返回 AI 对话」恢复对话界面；
8. 审计核对：哈希链有效；存在 `agent.create`、`skill.create`、`skill.import`、`skill.publish` 审计记录。

**新增截图（13 张，`e2e/screenshots/`）**：`as-01-agent-welcome.png`、`as-02-agent-chat.png`、`as-03-agent-safety-welcome.png`、`as-04-agent-create.png`、`as-05-created-agent-welcome.png`、`as-06-created-agent-chat.png`、`as-07-skill-create.png`、`as-08-skill-created.png`、`as-09-skill-import.png`、`as-10-skill-imported.png`、`as-11-skill-published.png`、`as-12-chat-qa-page.png`、`as-13-chat-qa-result.png`。报告：`e2e/agents-skills-acceptance-report.json`。

**验收结论**：已上线智能体「去使用」进入专属对话、对话式创建智能体（类 WorkBuddy 专家）、技能对话创建 / 导入 / 上架、跨系统问答迁移至 AI 对话界面全部完成；单元测试 29/29、新端到端 8/8 与全部旧回归（29/29、10/10、8/8、6/6）通过，0 Console / Page Errors。演示库保留本次验收创建的示例：智能体「能耗管家」、技能「设备润滑管理」「轴承润滑检查」及一次跨系统问答记录，可直接查看或通过「重置演示数据」恢复种子状态。

---

## 十二、平台更名与超级管理员账号（2026-12-30 增补）

**需求**：① 平台更名为「数智江海·工业工作台」；② 新增一个超级管理员账号，用于账号管理并拥有所有权限。

### 12.1 平台更名（数智江海·工业工作台）

| 范围 | 更新内容 |
| --- | --- |
| 前端界面 | 登录页标题/logo（“数”）、顶栏品牌与 logo、`web/index.html` `<title>`、设置页版本说明、AI 助手默认名称与任务详情助手名、加载/错误提示、智能体/技能创建抽屉与问答界面提示 |
| 后端文案 | `/api/bootstrap` 新增 `platformName="数智江海·工业工作台"`；启动日志/404 提示、DeepSeek 系统提示与解释层（系统问答/智能体对话/智能体与技能创建助手/综合调度/任务解释）、内置智能体创建者默认名、OPC UA 会话客户端名 |
| 启动器与桌面入口 | `launcher/workbench-launcher.mjs` 全部提示文案改为新平台名；桌面入口 `Name=数智江海·工业工作台`、`Name[en]=Shuzhi Jianghai Industrial Workbench`、`Comment` 更新；`launcher/README.md` 同步更新；已重新执行 `install-desktop` 刷新本机桌面入口 |
| 文档 | `README.md` 标题与更名说明、`docs/工业AI工作台验收报告.md`（本报告标题与更名说明）、`docs/工业AI工作台开发方案.md`、`docs/00_交付说明.md` 增加更名说明与新名称；`package.json` / `web/package.json` 描述更新 |
| 保持不变（技术标识） | 目录名 `industrial-workbench/`、包名、数据库文件、localStorage 键、健康检查 `service=industrial-workbench-server`、旧规划文档与更名前录制的演示视频文件名（在 README/报告注明历史文件名）；`migrate()` 将既有库中内置智能体创建者的旧平台名更新为新名 |

### 12.2 超级管理员账号与账号管理

- **账号**：新增 `u_admin`（姓名：超级管理员；角色：`admin`；岗位：平台超级管理员；部门：数字化部；权限 `['*']`；状态：启用；头像色 `#111827`），登录页账号列表按超级管理员优先排序（七类核心用户 + 超级管理员 = 8 个内置账号）。
- **角色与权限**：`ROLES` 新增 `admin`（超级管理员）；`ROLE_PERMISSIONS` 定义各角色默认模块权限（admin 为 `*`）；权限矩阵新增 `p_admin`（平台全部模块 / 账号与角色管理 / 审批全部动作 / 系统参数配置 / 连接器与模型管理 / 技能与智能体管理 / 审计查看，范围全平台）。`users` 表新增 `status`、`created_at`、`updated_at` 列（`migrate()` 增量加列并回填「启用」；既有数据库自动补齐 `u_admin` 与 `p_admin`，不破坏已有数据）。
- **拥有所有权限**（仍遵循三条红线、审批回执与审计）：
  - 审批：后端 `canApprove` 与前端 `ApprovalCard` 对 `admin` 放行所有审批角色（设备/质量/工艺等）；审批中心不显示“无权审批”提示；
  - 平台参数：`PATCH /api/settings/:key` 允许 `itot` 与 `admin`；前端设置页参数可编辑；
  - 阶段门检查项：`POST /api/gates/:id/toggle` 允许厂长/ITOT/超级管理员；前端场景工厂可操作；
  - 工作台快捷应用：超级管理员返回全部 8 个场景应用；
  - 所有页面/模块（工作台、对话、任务、应用、知识、技能、智能体、连接与模型、企业系统、交付、审批、运营、治理、场景工厂、账号管理、设置）均可访问。
- **账号管理（仅超级管理员）**：
  - 侧边栏「账号管理」菜单仅 `role=admin` 可见；路由 `/accounts`（`AccountsPage.tsx`）：统计卡（账号总数/启用中/已停用/启用超级管理员）、搜索、账号表格（账号 ID、姓名/岗位、角色、权限范围、状态、创建时间、操作）；新增账号模态（账号 ID 可自定义或自动生成、姓名、角色、岗位、部门、说明、头像颜色）；编辑模态（姓名、角色、部门/职务、说明、头像色、账号状态）；停用/启用（Popconfirm 二次确认）。
  - API：`GET /api/admin/users`（列表 + `stats{total,enabled,disabled,admins,roleCount}` + roles）、`POST /api/admin/users`、`PATCH /api/admin/users/:id`；非超级管理员访问返回 403「仅超级管理员可管理账号」，未登录 401；账号 ID 校验（小写字母开头 3-30 位）/ 重复 409 / 无效角色与空姓名 400。
  - 角色变更自动切换默认模块权限（`ROLE_PERMISSIONS`）；停用账号从登录页列表隐藏、`getActor` 拒绝其 API 请求（返回 null，需要登录的接口 401）、`POST /api/session/switch` 返回 403「账号已停用，请联系超级管理员」；重新启用后恢复。
  - 保护规则：不能停用当前登录账号（400）；必须至少保留一个启用的超级管理员（不能停用/降级最后一个启用超管）；账号变更写审计 `account.create` / `account.update` 并纳入哈希链。
  - `GET /api/bootstrap`：只返回启用账号并超级管理员优先；`userView` 增加 `status/createdAt/updatedAt/isSuperAdmin`，新增 `platformName`。

### 12.3 增量验收结果

| 验收项 | 结果 |
| --- | --- |
| 后端单元测试（`tests/*.test.mjs`，新增 `admin.test.mjs` 3 项：种子/迁移与品牌、超级管理员全权限放行、账号管理 API 全流程+保护规则+审计） | **32 / 32 通过** |
| 前端严格类型检查（`tsc --noEmit`）+ 生产构建（`vite build`） | **通过** |
| 平台更名 + 超级管理员/账号管理端到端（`npm run test:admin`，`e2e/brand-admin-acceptance.mjs`） | **8 / 8 通过**，0 Console / Page Errors |
| 回归：全量验收（`e2e/acceptance.mjs`，设置页文案断言已更新） | **29 / 29 通过**（0 Console / Page Errors） |
| 回归：AI 对话（`npm run test:chat`） | **10 / 10 通过**（0 Console / Page Errors） |
| 回归：企业系统 + 综合调度（`npm run test:systems`） | **8 / 8 通过**（0 Console / Page Errors） |
| 回归：跨系统问答（`npm run test:qa`，真实 DeepSeek） | **6 / 6 通过**（0 Console / Page Errors） |
| 回归：智能体/技能/问答界面整合（`npm run test:studio`，真实 DeepSeek） | **8 / 8 通过**（0 Console / Page Errors） |

**端到端 8 项覆盖（`e2e/brand-admin-acceptance.mjs`）**：
1. 登录页：新品牌「数智江海·工业工作台」、`<title>` 更新、旧名称不再出现、8 个账号（超级管理员优先）+ 七类核心用户说明；API `bootstrap.platformName` 与 `roles` 含超级管理员；
2. 登录超级管理员 → 顶栏品牌/logo（“数”）正确、侧边栏出现「账号管理」菜单；
3. 账号管理列表 8 个账号（含超级管理员 `*` 全部权限标签）→「新增账号」创建 `u_planner2 李计划`（计划/供应链 · 启用 · 默认模块权限），立即出现在 `/api/bootstrap` 登录列表；
4. 编辑账号：改名「李质量」+ 角色改「质量工程师」，权限自动切换（含 `approvals:approve_quality`）；
5. 停用账号：Popconfirm 二次确认 → 列表显示「已停用」→ 登录页隐藏、`/session/switch` 403、`/api/admin/users`（停用账号身份）401 → 重新启用后可登录，并以新账号 `openAs` 成功进入工作台（你好，李质量）；
6. 非超级管理员（IT/OT）访问 `/accounts` 显示「仅超级管理员可访问账号管理」、无「新增账号」按钮、侧栏无「账号管理」、API 403；
7. 超级管理员全部权限：审批中心存在「核对并执行」且无“无权审批此动作”提示；设置页平台参数可编辑、用户与角色表含超级管理员；API `PATCH /settings/audit_retention_days` 200、阶段门接口放行；
8. 审计核对：存在 `account.create` / `account.update`，哈希链校验有效；账号统计 9 个（含新建测试账号）。`npm run test:admin` 报告：`e2e/brand-admin-acceptance-report.json`；截图：`e2e/screenshots/ad-01-login.png`、`ad-02-admin-workbench.png`、`ad-03-accounts.png`、`ad-04-account-create.png`、`ad-05-account-disabled.png`、`ad-06-new-account-workbench.png`、`ad-07-accounts-forbidden.png`、`ad-08-admin-approvals.png`、`ad-09-admin-settings.png`。

**验收结论**：平台已更名为「数智江海·工业工作台」；超级管理员账号 `u_admin` 已上线，拥有全部权限（审批、平台参数、阶段门、全部模块），并提供完整的账号管理（新增/编辑/角色调整/启用停用、保护规则、审计）。单元测试 32/32、新端到端 8/8 与全部旧回归（29/29、10/10、8/8、6/6、8/8）全部通过，0 Console / Page Errors。重置演示数据后内置账号为 8 个（超级管理员 + 七类核心用户）；最终验收库保留测试新增账号 `u_planner2`（李质量 / 质量工程师 / 启用）供查看，可通过「重置演示数据」恢复种子账号。

---

## 十三、演示视频 v2 重制（2026-12-30）

**背景**：旧版演示视频（2026-12-29 录制，工业AI工作台-功能演示-1080P*.mp4）存在①品牌为更名前的「工业 AI 工作台」；②未覆盖后续新增的企业系统集群、综合调度、DeepSeek 跨系统问答、智能体/技能工坊、超级管理员与账号管理；③字幕观感与配音匹配度不足（录屏内嵌讲解字幕条与旁白不是同一套文案，配音旁白仅外挂 SRT 未进入画面）。本次**从脚本到成片整体重制**。

### 13.1 重制方案与质量改进

| 维度 | 旧版 v1 | 新版 v2 |
| --- | --- | --- |
| 品牌与内容 | 旧品牌；8 章旧功能 | 新品牌「数智江海·工业工作台」；片头 + 10 章 + 片尾，覆盖全部当前功能（含新功能演示） |
| 字幕 | 录屏内 CSS 底部讲解字幕条（与旁白不同文案）+ 外挂 SRT | **去掉录屏内字幕条**；旁白逐句专业字幕直接烧录：思源黑体 Medium 44px、白字深色描边（Outline 2.4/Shadow 1.2）+ 底部渐变遮罩；与口播逐句一致，62 句、时间码精确同步；外挂 SRT 同步输出；静态标题卡/片尾卡亦完整显示字幕（先归一化 CFR 25fps 中间片再烧录，解决 Playwright VFR 静态段无帧导致字幕丢失） |
| 配音 | `zh-CN-YunyangNeural` +5%，45 句，含 2 处 1.02 加速 | `zh-CN-YunyangNeural` +5%，**62 句**，新增 5 句补齐长章节；全部 tempo **1.00**，各章旁白在结束前约 2–3s 自然收束（如 ch2 +37.4/39.4s、ch8 +50.7/54.2s） |
| 画面 | 1920×1080 H.264 25fps ≈0.94 Mbps | 1920×1080 H.264 High L4.0 25fps **CRF18 / 1.66 Mbps**；CRF15 CFR 中间片 + CRF18 最终编码，画面文字更清晰 |
| 内容深度 | 静态/确定性流程为主 | 真实 DeepSeek 内容：预置「读取全部 11 套系统（11/11）」跨系统问答记录（13,687 tokens）与设备诊断智能体会话（真实工具调用记录）；录制中实时演示对话创建智能体（能耗管家）与对话创建技能（设备润滑管理）；综合调度 M-101 场景真实运行并生成报告 |
| 音质 | 旁白 + 轻配乐；-16.24 LUFS / TP -0.86 dBTP | 原创轻配乐（约 -33 LUFS，低于人声约 17 dB）；成片实测 **-16.25 LUFS / TP -0.89 dBTP**（mean -20.7 dB / max -1.0 dB） |
| 附属物料 | 封面/速览旧品牌 | 新封面（新品牌标题卡）与 12 格章节速览（片头 + 10 章 + 片尾，带标签） |

**章节设计（12 个检测时间窗）**：

| 章节 | 时间窗（s） | 时长 | 旁白句数 | tempo | 旁白收束点 |
| --- | --- | --- | --- | --- | --- |
| 片头标题卡 | 2.20–10.60 | 8.40s | 1 | 1.00 | +6.0s |
| 第 1 章 统一入口与角色工作台 | 11.20–45.80 | 34.60s | 5 | 1.00 | +32.2s |
| 第 2 章 超级管理员与账号管理 | 45.80–85.20 | 39.40s | 6 | 1.00 | +37.4s |
| 第 3 章 AI 对话 · 跨系统数据问答 | 85.20–122.60 | 37.40s | 6 | 1.00 | +35.0s |
| 第 4 章 智能体中心 · 去使用与对话创建 | 122.60–162.20 | 39.60s | 6 | 1.00 | +37.6s |
| 第 5 章 技能中心 · 创建、导入与上架 | 162.20–209.40 | 47.20s | 7 | 1.00 | +44.3s |
| 第 6 章 企业系统集群 · 11 套业务系统 | 209.40–245.60 | 36.20s | 5 | 1.00 | +33.9s |
| 第 7 章 连接与模型 · 综合调度 | 245.60–286.60 | 41.00s | 6 | 1.00 | +38.7s |
| 第 8 章 AI 对话 · Codex 风格任务闭环 | 286.60–340.80 | 54.20s | 8 | 1.00 | +50.7s |
| 第 9 章 任务与受控审批闭环 | 340.80–375.00 | 34.20s | 5 | 1.00 | +31.9s |
| 第 10 章 能力全景 · 从应用到治理 | 375.00–417.00 | 42.00s | 6 | 1.00 | +40.4s |
| 片尾卡 | 417.00–426.96 | 9.96s | 1 | 1.00 | +8.1s |
| **合计** | 2.20–426.96 | 424.76s | **62 句** | — | 视频总长 **426.96s（7:07）** |

### 13.2 交付物与制作流水线

| 文件（`demo/`） | 说明 |
| --- | --- |
| **`数智江海·工业工作台-功能演示-1080P.mp4`** | 主成片：1920×1080 / H.264 High@L4.0 / yuv420p / 25fps / 视频 1.66 Mbps + AAC 192k 48kHz 立体声 / 426.96s / 94.76 MB（99,358,064 bytes） |
| `数智江海·工业工作台-功能演示-字幕.srt` | 外挂字幕，62 句，时间码与烧录字幕/语音一致 |
| `数智江海·工业工作台-功能演示-封面.png` | 1920×1080 新品牌封面（取自片头标题卡） |
| `数智江海·工业工作台-功能演示-章节速览.png` | 1920×1088，12 格章节速览（片头 + 10 章 + 片尾，含标签） |
| `e2e/demo-narration-v2.json` | 62 句旁白脚本与 12 个时间窗的 lead/gap/tail 配置 |
| `e2e/demo-video-v2.mjs` / `demo-video-v2-report.json` | 录制脚本（重置 → 真实 DeepSeek 预置 QA 与智能体会话 → 12 卡片 + 10 章交互录制 → 保存 raw.webm）与报告（warnings=0 / consoleErrors=0；12 章节全部成功） |
| `e2e/demo-voice-v2.mjs` / `demo-voice-v2-report.json` | 配音与字幕流水线：`--plan` 预生成 TTS 计划 → 暗场检测 12 时间窗 → 逐句装配 → SRT + ASS → 原创轻配乐 → loudnorm 混音母带 → CFR 中间片 → 烧录专业字幕 + 底部渐变 + AAC 封装；报告含窗口统计、62 句时间码、响度与媒体信息 |
| `e2e/demo-assets-v2.mjs` / `demo-assets-v2-report.json` | 从成片抽帧生成封面与章节速览 |
| `..`/旧 v1 文件 | `工业AI工作台-功能演示-1080P*.mp4`、旧 SRT/PNG 为更名前历史版本，保留不删，不作主交付 |

**复现命令**（`industrial-workbench/` 下）：`npm run demo:plan:v2` → `npm run demo:video:v2`（约 7 分钟录制，需 `.env.local` DeepSeek 配置；`DEMO_DRY=1 DEMO_SPEED=0.03` 快速走查）→ `npm run demo:voice:v2`（约 15 分钟，含 CFR 归一化与 CRF18 烧录）→ `npm run demo:assets:v2`。TTS 缓存位于 `/tmp/zhanlu/demo-v2/raw`（`edge-tts` 7.4.3，`EDGE_TTS` 可指定路径）。

### 13.3 验收测量与结论

- **规格**：`ffprobe` 确认 H.264 High L4.0 1920×1080 25fps yuv420p（1.66 Mbps）+ AAC LC 48kHz 立体声（191 kbps），时长 426.96s，94.76 MB。
- **响度**：成片 `loudnorm` **I=-16.25 LUFS / TP=-0.89 dBTP / LRA=8.3 LU**；`volumedetect` mean -20.7 dB / max -1.0 dB（与政务汇报片参考 -16 LUFS 对齐，无削波）。
- **字幕**：`e2e/demo-voice-v2-report.json` 记录 62 条 SRT/ASS 字幕；ASS 头 `Source Han Sans SC Medium 44px`、底部渐变遮罩 `bottomBand=true`；静帧抽检（t=5s 片头、60s 账号管理、100s 跨系统问答覆盖表、305s AI 对话、420s 片尾）均显示烧录字幕且底带对比明显（片头/片尾 band std≈47–57，确认修复了 VFR 静态段字幕缺失）；旧版内嵌字幕条未再出现。
- **画面**：抽帧核对 12 个章节卡、新品牌、账号管理、QA 11/11 与工具轨迹、智能体/技能创建、企业系统、综合调度、AI 对话、审批回执、片尾卡，均为当前版本界面；录制 `warnings=0`、`consoleErrors=0`。
- **附带修复**：① `/api/skills/:id/evaluate` 对新建/导入技能首次评测时 `metrics_json` 序列化 500 已修复（`JSON.stringify`）；② `askAgent` 复用问答引擎时不再写入 `system_qa_runs`（`askSystems` 新增 `persistRun=false`），避免智能体会话污染「跨系统问答历史」；单元测试 32/32 通过。
- **结论**：演示视频 v2 成片、字幕、封面、章节速览全部产出并验收通过；主文件为 `demo/数智江海·工业工作台-功能演示-1080P.mp4`，旧 v1 保留为历史版本。

---

## 十四、生产化上线改造（2026-12-30）

按生产上线标准完成上一轮全量审核遗留项整改：真实账号密码+服务端会话认证（HttpOnly Cookie/Bearer、登录限流、密码策略、改密/登出/会话撤销，移除免密切换与 `X-User-Id`/`?user=`）；审批职责分离与基于权限矩阵的审批授权；HMAC-SHA256 审计链+数据库/文件锚点（检测篡改、尾部截断、清空）与旧链迁移；种子数据与 11 套模拟系统口径统一及一次性迁移；任务/审批/seed/自愈事务化；`llm_enabled` 接入与敏感场景禁外发；随机安全组卷；启动器进程身份校验/日志轮转/离线重置/生产默认禁用重置接口；E2E 改为独立临时库/随机端口隔离运行器并支持模型未配置 SKIP；前端登录/改密/角色权限与残留竞态问题修复。

验收结果：单元测试 **57/57** 通过（历史阶段）；前端 `tsc --noEmit && vite build` 通过；隔离端到端 `test:admin` 8/0、`test:studio` 8/0、`test:systems` 8/0、`test:chat` 10/0、`test:qa` 6/0、`test:e2e` 29/0（全部 0 Console/Page 错误）；生产 8787 重启后使用部署方配置的初始密码登录、旧默认密码拒绝、权限/审计/CSP 冒烟通过（API 16/16、UI 10/10）；后续按用户要求取消首次登录强制改密提示。详细改造内容、破坏性变更、配置与运维说明见 `docs/数智江海工业工作台-生产化上线改造报告.md`。

---

## 十五、数字孪生厂区与全功能逐项点击验收（2026-12-30）

**初始登录体验**：按用户要求取消首次登录强制修改密码/提示：`must_change_password` 全量置 0、登录接口 `mustChangePassword=false`，登录页/页面不再提示或阻断用户；仍保留右上角「修改密码」与管理员重置密码能力。

**数字孪生厂区模块（新增）**：
- 后端新增 `server/src/services/twinService.js` 与 `server/src/routes/twin.js`，提供只读接口 `GET /api/twin/overview`、`/layout`、`/devices/:code`、`/trend/:code`、`/alarms`；基于平台 6 台真实设备（台账/13 个测点/报警）、KPI、能耗、隐患，叠加可复现模拟厂区：6 大分区、22 栋建筑、4 条道路、4 条管廊、2 个门岗、17 个物联感知点（共 23 个点位）。
- 前端新增 `/twin` 页面 `web/src/pages/TwinCampusPage.tsx` 与 `web/src/styles/twin.css`：2.5D SVG 等距厂区大屏、6 项 KPI（在线率 95.7%、未关闭报警 4、OEE/产量、能耗/CO₂、待整改隐患 5、企业系统接入 11 套）、分区筛选、设备搜索、6 个图层开关、缩放/拖拽/重置、刷新/自动刷新/沉浸模式；点击设备点位/列表/报警打开详情抽屉（指标卡、ECharts 趋势与阈值线、关联报警/隐患/工单、健康度），支持指标切换、隐患弹窗定位分区、发起 AI 设备诊断跳转 `/apps/equipment?equipment=…`（自动选中设备）。
- 单测 `tests/twin.test.mjs` 4 项；端到端 `e2e/twin-acceptance.mjs` **7/0 通过**（0 Console/Page 错误；2026-12-31 升级 3D 建筑建模与沉浸模式旋转/俯仰/滚轮缩放/自动环绕/重置视角）。

**重复冗余模块整合**：
- 连接与模型移除重复「企业系统」Tab 与配额大卡（改跳转 `/systems`、`/governance`）；设置移除用户明细表与重复 bootstrap 请求（角色概览 + 跳转 `/accounts`、`/governance`）；运营看板场景包/阶段门精简为摘要 + 场景工厂跳转；应用中心移除重复评分标签、AppWorkspace 场景卡去重为上下文+护栏并链接场景工厂；场景工厂支持 `?key=` 并增加「进入应用运行」；知识页数据质量仅展示知识/语义维度（连接器/审计归口）；后端 `/approvals?taskId=` 精确查询、修复 `/tasks/new` 重复请求、清理死导入/重复公开用户视图、种子权限统一引用 `ROLE_PERMISSIONS`；保留 Workbench 快捷入口、Artifacts/TaskDetail、Approvals/TaskDetail、跨系统问答专业模式等互补视图。
- 单测 `tests/dedupe.test.mjs` 2 项；端到端 `e2e/full-click-acceptance.mjs` **15/0 通过**（逐项点击全部菜单/页面/Tab/开关/弹窗/抽屉/去重入口，0 Console/Page 错误、0 失败请求）。

**最终验证汇总**：单元测试 **87/87** 通过；前端 `tsc --noEmit && vite build` 通过；隔离端到端：`brand-admin` 8/0、`agents-skills` 8/0、`systems` 8/0、`twin` 6/0、`full-click` 15/0、`chat` 10/0、`system-qa` 6/0、`acceptance` 29/0（全部 0 Console/Page 错误）；生产 8787 更新部署并重启后用部署方配置的初始密码登录、不强制改密、数字孪生页面与去重入口核验通过；2026-12-31 孪生厂区升级为精细 3D 建筑建模（高炉/回转窑/煤气柜/冷却塔/变电架构/办公楼等）并支持沉浸模式旋转/俯仰/缩放/自动环绕/重置视角，`twin-acceptance` 7/0、`full-click-acceptance` 15/0、生产 UI 核验 11/11 通过。

---

## 十六、全量复核修复与最终验证（2026-12-31）

- 3 个只读子智能体并行复核（孪生后端/数据迁移、孪生 3D 前端/去重页面、全栈契约与工程一致性）+ 主线程单测/构建/HTTP 异常输入测试/全量端到端/生产验证。
- 本轮修复 12 类问题，重点包括：审计链启动洗白（P0）与锚点事务一致性/密钥文件 fail-fast；技能/智能体/连接器/模型管理接口按权限校验与侧边栏权限收敛；审批设备编码二次校验失败回滚、设备分析不存在返回 404；生产初始密码强制策略/独立盐/文档脱敏/单测与生产凭据隔离；`/api/dev/reset` 默认 fail-closed + socket 对端校验/保存点；旧库 `must_change_password` 迁移清零；任务/分析/对话异常类型输入不再 500；`/data-quality` 空库与真实检查；种子 V2 迁移保存点及运行期状态/审批溯源保留；孪生 CO 指标状态、台账状态优先、站点报警隔离、能耗与 `kpi_daily` 同源、3D `twinShadow` 滤镜/窗带/檩条/趋势竞态/刷新错误条/SVG 分区点击；应用工作台重复渲染/重复 workspace 请求/旧数据闪现、场景详情竞态/错误/`?key=`、任务详情 quality 可签 8D、知识竞态、设置刷新、bootstrap 双请求、TaskNew 优先级/占位、登录页初始密码提示；启动器 web-port 识别、隔离审计密钥、未配置模型 SKIP、E2E 断言收紧与 README/文档同步。
- **最终验证**：单元测试 **68/68** 通过；`tsc --noEmit && vite build` 通过；隔离端到端 `brand-admin` 8/0、`agents-skills` 8/0、`systems` 8/0、`twin` 7/0、`full-click` 15/0、`chat` 10/0、`system-qa` 6/0、`acceptance` 29/0（全部 0 Console/Page 错误，full-click 0 失败请求）；生产 8787 更新部署（PID 2300073，备份 `.launcher/backup-20261231-101952-fullverify/`）后 API 冒烟 10/10、无头浏览器 UI 冒烟 11/11 通过。
- **仍建议关注（非阻塞）**：按用户要求生产初始密码保持部署方指定值，文档/代码已不记录明文，建议首次登录后改为更强随机密码；认证/关键操作审计链建议接入外部 WORM/集中日志；`e2e/demo-video*.mjs` 为历史录制脚本，需按新认证适配后重跑；生产库存在历史演示残留账号 `u_demo_plan` 可按运维流程清理；H-301/V-201 孪生辅助指标为孪生专用模拟指标（不写入 sensors 台账，已在 README 说明）。

---

## 十七、模拟企业系统业务工作台（2026-12-31）

- 需求：11 套模拟企业系统进入后不再是静态数据列表，默认进入可操作业务工作台，提供看板/列表/详情/新建/状态流转/审核/发布/查询/CSV 导出等基础业务功能；原「数据资源浏览」保留切换。
- 后端：`server/src/services/systemAppService.js` + `routes/systems.js` 新增 `GET /systems/:id/app`、`POST /systems/:id/app/action`；动作白名单与按角色写权限（admin/itot 全量；操作工 → MES；工艺 → MES/PLM/LIMS/SCADA；计划 → MES/ERP/WMS；质量 → QMS/LIMS；设备 → CMMS/SCADA/OPC UA/MQTT；厂长 → 经营相关；TSDB 固定只读）；全部写操作在保存点事务内执行并写平台审计（`system.action.*`），仅修改模拟资源 `mock_resources`，不直接写入/控制真实系统；MQTT 控制命令主题拒绝，OPC UA/SCADA 禁止控制写。
- 前端：`web/src/pages/SystemBizWorkspace.tsx`（967 行）实现 11 套系统业务工作台；`SystemWorkspacePage.tsx` 默认渲染业务工作台并提供「数据资源浏览 / 进入业务工作台」切换。具体功能见 README「2.3 模拟企业系统业务工作台」与生产化报告第八章。
- **验证**：
  - 单测 **87/87 通过**（新增 `tests/system-app.test.mjs` 10 项）。
  - 前端类型检查 + 构建通过（`✓ built in 18.30s`）。
  - 隔离端到端：新增 `system-apps-acceptance.mjs`（`npm run test:apps`）**7/0 通过**，0 Console/Page 错误、0 失败请求；`systems-acceptance` **8/0**、`full-click-acceptance` **15/0** 回归通过（完整套件其余脚本未改动的部分此前已全绿）。
  - 生产 8787 更新部署（备份 `.launcher/backup-20261231-111259-bizapps/`，PID **2430271**，健康检查 ok）：无头浏览器 UI 冒烟 **22/22** 通过、生产 API 冒烟 7/7 通过；无 Console/Page 错误与失败请求。
  - 说明：旧「受控写草案 → 审批」流程仍保留在数据资源浏览；模拟业务工作台的写操作属于沙箱模拟业务（写入 mock_resources 并审计），与真实生产系统受控写适配器隔离；在生产/演示环境如需重置业务数据，可通过重启种子迁移或在隔离环境验证。

---

## 十八、超级智能体中枢 · 万物皆插件（2026-12-31）

- 目标落地：`/hub` 超级智能体中枢作为统一底座，将 11 套企业系统、12 个工具、技能、智能体、应用、知识、模型统一为插件目录；工作台/顶栏/侧栏均设中枢入口；对话可完成技能创建、智能体生成、应用生成挂载与跨系统任务。
- 自然语言工作流：说“帮我做一个设备点检应用，能查 CMMS 工单、点检记录、设备台账和备件库存，并挂载到工作台” → 生成应用草稿卡（系统/视图/KPI/护栏）→ 确认挂载 → 自动出现在应用中心、工作台快捷应用、中枢插件目录 → 打开为动态应用（KPI、4 个视图、真实数据、筛选/抽屉/CSV 导出、应用内 AI 助手联动中枢）；“创建一个设备润滑管理技能并上架” → 草稿卡 → 保存并上架；“用它生成智能体” → 预填并自动绑定新技能 → 创建并上线 → 打开发起对话；普通岗位可生成并挂载应用，技能/智能体保存草稿待管理员上架/上线；多意图一句话可生成多张草稿并“全部确认”；说“诊断 M-101 振动升高并生成工单草案” → 场景任务引擎创建任务单并生成交付物/审批草案。
- 后端：`pluginHubService.js`（插件目录、应用生成器、自定义应用 CRUD/挂载/工作区聚合、hub 草稿、NL 路由、技能绑定、兜底跨系统问答）、`routes/hub.js`、`api.js`（`/apps/generate`、`/apps` 自定义应用 CRUD/挂载/工作区、工作台 quickApps/hubCounts）、`chatService.js`（hub 意图优先路由 + `scenarioKey:'hub'` 场景/问答兜底）；新增 `custom_apps`、`hub_drafts` 表。
- 前端：`HubPage.tsx`、`HubCards.tsx`、`DynamicCustomApp.tsx`、`AppWorkspacePage.tsx`、`AppsPage.tsx`、`WorkbenchPage.tsx`、`ChatPage.tsx`、`AppLayout.tsx`、`App.tsx`、`system` 业务工作台与全局样式；全链路审计 `app.create/app.mount/app.unmount/app.delete/skill.create/agent.create/hub.draft.confirm/hub.draft.discard`。
- **验证结果**：单测 **87/87 通过**（新增 `tests/hub.test.mjs` 9 项）；`tsc --noEmit`、`vite build` 通过；新增 `hub-acceptance.mjs` **8/0**（0 Console/Page 错误/0 失败请求）；回归 `full-click` 15/0、`acceptance` 29/0、`chat` 10/0、`systems` 8/0、`system-apps` 7/0、`brand-admin` 8/0；生产更新部署（备份 `.launcher/backup-20261231-115948-hub/`，PID **2546016**，8787 健康检查 ok）后 UI 冒烟 **16/16** 通过；生产已通过对话生成并挂载演示应用 `custom-cmms-01 设备点检应用`，插件目录 69 个插件（11 系统 / 12 工具 / 10 技能 / 9 智能体 / 9 应用 / 11 知识 / 7 模型）。
- 产品决策：普通岗位（如设备工程师/质量工程师等）可通过自然语言完整生成并挂载只读聚合型 AI 应用；技能/智能体上架上线需 IT/OT 或超级管理员确认，以保持企业技能/智能体目录的质量与权限治理，同时不改变既有直接管理 API 的 403 权限边界。
