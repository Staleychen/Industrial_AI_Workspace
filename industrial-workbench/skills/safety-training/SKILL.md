---
name: safety-training
description: "安全培训与合规技能包：检索现行安全规程条款做情景问答，生成题库并考核评分，汇总隐患清单与整改建议。不替代正式培训、作业许可与审批。"
author: EHS 安全部
version: v1.0.0
---

# 安全培训与合规

> 用法示例：进入高炉煤气区域有什么要求 | 组织一次安全考核 | 查看隐患清单与整改建议

## 能力范围

- 规程问答（带条款引用）→ 情景演练 → 考核评分 → 隐患清单与整改建议
- 不替代正式培训、作业许可与审批

## 输入契约

- `mode`: `qa` | `quiz` | `grade` | `hazards`
- `question` / `answers` / `count`

## 输出契约

- 问答：`answer`、`citations`、`manualReview`
- 考核：`questions` 或 `score`、`passed`、`details`
- 隐患：`totalOpen`、`byLevel`、`overdue`、`actions`、`summary`

## 确定性校验（验收规则）

1. 回答必须引用现行规程条款，过期规程不得引用。
2. 考核答案不得在组卷阶段下发；评分由后端程序完成（80 分及格）。
3. 隐患等级、逾期判定由程序计算。

## 回滚

- 考核记录与培训记录保留版本，不覆盖历史。

## 所有者与版本

- 所有者：EHS 安全部
