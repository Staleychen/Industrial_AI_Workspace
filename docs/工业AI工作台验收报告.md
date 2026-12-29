# 工业 AI 工作台 V1.0 · 开发验收报告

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

代码规模：后端 `server/src` 约 5,040 行（JS）；前端 `web/src` 约 7,860 行（TSX/TS）；测试与端到端脚本约 720 行；技能包 `SKILL.md` 8 个；种子知识资产 11 份 / 条款 48 条；数据库 40 张表。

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
- `industrial-workbench/e2e/screenshots/`（35 张关键界面截图）
- `industrial-workbench/e2e/prod-workbench.png`（生产静态托管冒烟截图）
