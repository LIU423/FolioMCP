---
id: exp-01
type: experience
date: 2024-06 to 2024-12
tags:
- SQL
- Python
- GitHub Actions
- Data Quality
claims:
- id: claim-01
  subject: self
  text: 在 checks/activity_quality.sql 中面向 4 张核心表编写 18 条命名 SQL 断言，覆盖唯一性、非空、时间戳单调性与外键参照完整性，逐条绑定显式报错信息并沉淀双语交接清单。
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 1
- id: claim-02
  subject: self
  text: 在 GitHub Actions 新增 PR 级 CI 校验任务：安装 pytest 依赖、按变更表触发回归断言、失败时阻断合并并输出按表分组摘要。
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 2
- id: claim-03
  subject: team
  text: 团队采纳四字段数据故障复盘模板（owner、affected tables、detection signal、next action）用于异常评审。
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 3
- id: my-role
  subject: self
  text: 起草四字段故障复盘模板，并在两次跨时区数据异常复盘评审中实际落地。
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 3
raw_refs:
- raw/records.pdf
---

# 数据分析质量实习生 — Harborview Metrics Lab

在 Boston 实习期间负责客户行为表 SQL 数据质量断言与 GitHub Actions PR 质量门禁建设。

_虚构档案 · 周明远。_
