# Nora Lind · PhD in Multimodal Environmental AI

**虚构案例 · Demo**　10 cards · 2 pages

**两份输入 · Inputs**　[完整档案 · Profile](profile.md) · [Read the brief](target/vacancy.md) · [HTML source](target/vacancy.html)

这份预制稿展示 AI 助手如何从档案中选材、按岗位改写和控制篇幅。你提供材料与目标，最后审阅文字和版式，决定是否导出。

This prepared example illustrates the assistant’s work between your brief and your final review.

[试写 · Ask AI](#try-ai) · [试排 · Studio](#studio) · [PDF](preview/resume.pdf)

## 01　助手选了哪些课？ · Course selection

**[Delta Coast University](vault/cards/exp-msc.md)** · MSc in Data Science · 2022–2024 · Award unverified

**写入 · Keep**　Statistical Learning · Scientific Data Management · Information Retrieval

**省略 · Omit**　Optimization for Learning · Product Analytics · Technology Policy

**[Alder River University](vault/cards/exp-bsc.md)** · BSc in Applied Mathematics · 2018–2022

**写入 · Keep**　Probability · Numerical Methods

**省略 · Omit**　Optimization · Programming · Financial Mathematics · History of Mathematics

博士项目重视公平评估。助手从两段教育中选出与实验设计和数据处理相关的课程，略去金融数学和产品分析。项目要求入职前取得硕士学位，授位情况待核。

The assistant selects courses in evaluation and data handling from both programmes. Financial mathematics and product analytics stay off the CV. The required MSc award needs verification.

## 02　同一项目，助手怎么改写？ · Rewrite

**通用稿 · Before**

> Compared image-text models for coastal habitat descriptions.

**目标稿 · After**

> Designed a shared split for 4,800 image-caption pairs across 12 sites to compare six baselines under the same conditions.

助手把“比较模型”改写为 Nora 如何设计数据划分、让六个基线在同一条件下比较。模型训练归合作者。

The assistant describes Nora’s split and the common evaluation conditions. It credits her collaborator for training.

[经历卡 · exp-coastal-eval](vault/cards/exp-coastal-eval.md) · [原件 · p. 1](vault/raw/records.pdf#page=1) · [分工 · p. 4](vault/raw/records.pdf#page=4)

## 03　助手如何取舍篇幅？ · Page fit

助手把学术 CV 排成两页。第一页保留教育、研究与预印本，第二页展示实地经验与复现方法。科普辅导和待核周报职责未写入，硕士授位情况标为待核。

The assistant uses two pages for education, research, the preprint and methods. It omits tutoring and unconfirmed lab duties. Graduate attendance is documented. The MSc award remains unverified.

[完整教育原件](vault/raw/education.pdf) · [All cards](vault/cards/) · [Target text](vault/variants/environmental-ai/content.yaml) · [Layout](vault/variants/environmental-ai/layout.yaml)

<a name="try-ai"></a>

## 04　让助手试写 · Try with AI

[复制本例并连接助手](../README.md#agent-copy)。把[岗位正文](target/vacancy.md)和下方第一段发给助手。这里的范围只适用于本例的虚构材料。在线助手可能收到岗位和查询结果。

Use the [connected copy](../README.md#agent-copy). Send the job text and the first request. Only the named fictional cards are in scope.

**助手先读档案 · Review the records**

> 仅用 `folio_inspect` 搜索这些卡片：exp-msc.md, exp-bsc.md, exp-coastal-eval.md, exp-wetland-vlm.md, exp-model-training.md, exp-preprint.md, exp-marine-lab.md, exp-fieldwork.md, exp-python.md, exp-teaching.md。每页保持相同名单，检查 `selected_cards_only`，有后续时按 `next_offset` 继续。为两段教育分别选课。把公平比较写成一句，区分评估设计与模型训练，核查预印本和授位状态。指出哪些经历值得占用第二页。给出岗位要求、事实编号、归属、证据页和缺口。只在对话中给候选句，不读原件、不写文件、不导出。

> Use `folio_inspect` only on exp-msc.md, exp-bsc.md, exp-coastal-eval.md, exp-wetland-vlm.md, exp-model-training.md, exp-preprint.md, exp-marine-lab.md, exp-fieldwork.md, exp-python.md, exp-teaching.md. Require `selected_cards_only` and follow `next_offset` with the same cards until done. Choose courses from both programmes. Rewrite the comparison protocol, separate evaluation from training, check publication and degree status, and justify what belongs on page two. Cite requirements, claims, attribution, pages and gaps. Offer candidate wording in chat only. No originals, writes or export.

**再核对 · Verify**

`claim-shared-split` 能支持共同评估方案。4,800 对样本与 12 个站点要从 [records.pdf 第 1 页](vault/raw/records.pdf#page=1)核对。未读原件就不加这两个数字。模型训练归合作者，硕士授位和实验室周报职责待核。

The card supports a shared protocol. Verify 4,800 pairs and 12 sites on records p. 1 or omit the figures. Credit the co-author for training. The MSc award and weekly summary responsibility remain unverified.

仅当你同意查看这些合成原件时，再发送下一段。Only if you approve the specified pages, send the following request.

> 只允许补读 raw/education.pdf 第 1–2 页、raw/records.pdf 第 1、4、5 页。核实后按岗位写出完整初稿，解释取舍。未证实的细节不写进正文，另列给我审阅。暂不保存。
>
> Read only raw/education.pdf pp. 1–2 and raw/records.pdf pp. 1, 4 and 5 for verification. Draft the full text for this role and explain your choices. List uncertain details separately for review. Do not save yet.

[授权助手另存与试排 · Save and render a new draft](../README.md#save-draft)

<a name="studio"></a>

## 05　在 Studio 审阅定稿 · Review in Studio

在源码根目录[创建独立副本](../README.md#run-case)，选 `academic`。保留同一 PowerShell 会话中的 `$copy`。在此范围内检查全部分页，再打开预置版本。

[Copy the case](../README.md#run-case) with `$case = 'academic'`. Use that PowerShell session. The first command searches the selected cards. If `more` is true, [continue from `next_offset`](../README.md#all-pages).

```powershell
$cards = @('exp-msc.md', 'exp-bsc.md', 'exp-coastal-eval.md', 'exp-wetland-vlm.md', 'exp-model-training.md', 'exp-preprint.md', 'exp-marine-lab.md', 'exp-fieldwork.md', 'exp-python.md', 'exp-teaching.md')
$filters = foreach ($card in $cards) { '--card'; $card }
node dist/index.js search $copy @filters --limit 10
```

[逐页读取 · Read every page](../README.md#all-pages) · [核对证据页 · Source p. 1](vault/raw/records.pdf#page=1)

```powershell
node dist/index.js studio $copy environmental-ai
```

保留两段教育和预印本。在第二页把实验室经历与实地观察换序再恢复，确认个人贡献和学位状态仍清楚。

Keep both education entries and the preprint. Swap the lab and field entries, then restore them. Check that individual credit and degree status remain clear.

打开终端中的本机链接。试改前可[另存版本](../README.md#save-draft)，结束按 Ctrl+C。预置稿用于复现，真实助手的措辞可能不同。

Use the local link. [Fork before editing](../README.md#save-draft) to preserve the sample. Stop with Ctrl+C. These are prepared examples, not transcripts of a live model session.
