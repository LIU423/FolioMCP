# 周明远 · 数据质量工程师（简体中文留学生示例）

**虚构案例**　9 张卡片 · 2 页溢出 → 用户反馈智能填充至饱满 1 页

**两份输入**　[完整档案](profile.md) · [岗位说明](target/vacancy.md) · [1 页 PDF](preview/resume.pdf)

## 01　两步整理：先删次要项，再按用户意见智能填充

1. **首轮对岗精简：** 从 7 门本科课中挑出 `Database Systems`、`Software Testing`、`Distributed Systems` 3 门核心课，删去 `Campus Writing Center` 兼职与离线 `Schema Drift` 原型，将两页溢出的通用稿收进一页。
2. **用户提意见、AI 依原件智能填充：** 用户发现初稿底部仍有留白后，要求助手依据已授权原件补实 SQL 断言覆盖规则、PR 门禁定向回归机制、`replay_lab` 异常场景与双语运维手册细节。助手逐条回查 `raw/records.pdf` 与 `raw/portfolio.pdf` 后生成有出处的新要点，在同一字号与页边距下自然填满一页，同时严格保留 `Airflow DAG` 部署归平台工程师的协作边界。

## 02　中英文混排与定制化排版

因为候选人具备海外求学与实习经历，简历中自然包含英文校名、海外机构、代码路径与技术术语。在 Studio 右侧面板中，可以分别调整中文与英文字体、中英独立字号、文档风格以及栏目色带，每一次调整都会实时重排并报告实测页数。

## 03　在本机复现与两版切换

```powershell
Copy-Item -LiteralPath "examples/zh-cn/engineering/vault" -Destination "../folio-zh-eng" -Recurse
folio-mcp check-cards ../folio-zh-eng
folio-mcp library ../folio-zh-eng
folio-mcp studio ../folio-zh-eng data-quality
```

在 Studio 顶部版本下拉框中可随时切换 `general-draft`（两页溢出）与 `data-quality`（饱满一页定稿）。
