---
id: proj-tidal
type: project
date: '2025-04 – 2026-07'
tags: [Python, reproducibility]
raw_refs: [raw/papers/tidal-notes.pdf]
relationships:
  - kind: publication
    target: pub-tidal-notes
claims:
  - id: replay-cases
    type: method
    subject: project
    text: The replay protocol tests packet loss and timestamp drift.
    verification: source_supported
    evidence:
      - source: raw/papers/tidal-notes.pdf
        page: 1
  - id: case-design
    type: contribution
    subject: self
    text: I designed the timestamp drift test case.
    verification: pending
---

# Tidal Sensor Replay Kit · 潮汐传感回放工具

- Built a deterministic replay kit using fully synthetic tide traces and missing-data cases.
- 使用合成潮位序列和缺失数据案例构建可复现的回放工具。
