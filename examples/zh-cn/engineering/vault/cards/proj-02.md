---
id: proj-02
type: project
date: 2025-01 to 2025-04
tags:
- Event Replay
- pytest
- Python
claims:
- id: portfolio
  subject: self
  text: 搭建确定性种子回放夹具 replay_lab 与一键回放命令行入口，比对 event_time 与 ingestion_time 偏差并显式记录合成数据假设。
  verification: source_supported
  evidence:
  - source: raw/portfolio.pdf
    page: 1
- id: claim-04
  subject: project
  text: 回归测试套件覆盖 late arrivals、duplicate IDs 与 ordering drift 三类异常，验证窗口聚合与去重断言一致性，明确限定为合成测试范围。
  verification: source_supported
  evidence:
  - source: raw/records.pdf
    page: 4
raw_refs:
- raw/portfolio.pdf
- raw/records.pdf
---

# Late-Arriving Events Replay Lab (replay_lab)

面向流批异常场景的确定性合成事件回放与 pytest 回归测试工具。

_虚构档案 · 周明远。_
