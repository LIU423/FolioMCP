# Maya Chen · Curatorial Assistant

**虚构案例 · Demo**　9 cards · 1 page

**两份输入 · Inputs**　[完整档案 · Profile](profile.md) · [Read the brief](target/vacancy.md) · [HTML source](target/vacancy.html)

这份预制稿展示 AI 助手如何从档案中选材、按岗位改写和控制篇幅。你提供材料与目标，最后审阅文字和版式，决定是否导出。

This prepared example illustrates the assistant’s work between your brief and your final review.

[试写 · Ask AI](#try-ai) · [试排 · Studio](#studio) · [PDF](preview/resume.pdf)

## 01　助手选了哪些课？ · Course selection

**[West Bay College of Arts](vault/cards/edu-art-history.md)** · B.A. in Art History · 2018–2022

**写入 · Keep**　Museum Documentation · Exhibition Writing

**省略 · Omit**　History of Photography · Visual Research Methods · Introduction to Data Visualization · Introduction to Economics

博物馆需要核对档案、编写展签。助手因此选出博物馆编目和展览写作，把经济学导论留在档案里。

The assistant picks Museum Documentation and Exhibition Writing for the museum’s record checks and labels. Economics stays in the library.

## 02　同一项目，助手怎么改写？ · Rewrite

**通用稿 · Before**

> Helped maintain collection files and supported the curatorial team.

**目标稿 · After**

> Cross-checked 32 object files against exhibition checklists and registrar records, then flagged discrepancies for curatorial review.

助手对照原件，把“协助整理档案”展开成 Maya 核对了什么、核对了多少份、如何交接。最终判断仍归策展人。

The assistant spells out what Maya checked and what she passed on for review. The final decision belonged to the curator.

[经历卡 · exp-collection](vault/cards/exp-collection.md) · [原件 · p. 1](vault/raw/records.pdf#page=1)

## 03　助手如何取舍篇幅？ · Page fit

助手省去书店兼职、图表课和团队表格的状态说明，给毕业论文与展览书目留位置。待核的论文奖项未写入简历。

The assistant leaves out the bookshop job, visualization class and tracker details to make room for the thesis and exhibition bibliography. The thesis award remains unverified.

[完整教育原件](vault/raw/education.pdf) · [All cards](vault/cards/) · [Target text](vault/variants/curatorial-assistant/content.yaml) · [Layout](vault/variants/curatorial-assistant/layout.yaml)

<a name="try-ai"></a>

## 04　让助手试写 · Try with AI

[复制本例并连接助手](../README.md#agent-copy)。把[岗位正文](target/vacancy.md)和下方第一段发给助手。这里的范围只适用于本例的虚构材料。在线助手可能收到岗位和查询结果。

Use the [connected copy](../README.md#agent-copy). Send the job text and the first request. Only the named fictional cards are in scope.

**助手先读档案 · Review the records**

> 仅用 `folio_inspect` 搜索这些卡片：edu-art-history.md, exp-collection.md, exp-labels.md, exp-program.md, exp-digital.md, exp-language.md, exp-thesis.md, exp-bookshop.md, exp-data.md。每页保持相同名单，检查 `selected_cards_only`，有后续时按 `next_offset` 继续。从六门课里挑两门。把藏品核查写成一句，对比书店经历和图表课的相关性。分清 Maya、三人小组和策展人各自做了什么。给出岗位要求、事实编号、归属、证据页和缺口。只在对话中给候选句，不读原件、不写文件、不导出。

> Use `folio_inspect` only on edu-art-history.md, exp-collection.md, exp-labels.md, exp-program.md, exp-digital.md, exp-language.md, exp-thesis.md, exp-bookshop.md, exp-data.md. Require `selected_cards_only` and follow `next_offset` with the same cards until done. Pick two of six courses. Rewrite the object-file work in one sentence and weigh it against the bookshop job and visualization class. Separate Maya’s role from the team’s and curator’s. Cite requirements, claims, attribution, pages and gaps. Offer candidate wording in chat only. No originals, writes or export.

**再核对 · Verify**

核查 32 份档案的依据是 `exp-collection / c1`。团队表格不能写成个人独立设计，论文奖项仍待核。

Check `exp-collection / c1` for 32 files. The tracker was shared and the thesis award is unverified.

仅当你同意查看这些合成原件时，再发送下一段。Only if you approve the specified pages, send the following request.

> 只允许补读 raw/education.pdf 第 1 页、raw/records.pdf 第 1–3 页。核实后按岗位写出完整初稿，解释取舍。未证实的细节不写进正文，另列给我审阅。暂不保存。
>
> Read only raw/education.pdf p. 1 and raw/records.pdf pp. 1–3 for verification. Draft the full text for this role and explain your choices. List uncertain details separately for review. Do not save yet.

[授权助手另存与试排 · Save and render a new draft](../README.md#save-draft)

<a name="studio"></a>

## 05　在 Studio 审阅定稿 · Review in Studio

在源码根目录[创建独立副本](../README.md#run-case)，选 `arts`。保留同一 PowerShell 会话中的 `$copy`。在此范围内检查全部分页，再打开预置版本。

[Copy the case](../README.md#run-case) with `$case = 'arts'`. Use that PowerShell session. The first command searches the selected cards. If `more` is true, [continue from `next_offset`](../README.md#all-pages).

```powershell
$cards = @('edu-art-history.md', 'exp-collection.md', 'exp-labels.md', 'exp-program.md', 'exp-digital.md', 'exp-language.md', 'exp-thesis.md', 'exp-bookshop.md', 'exp-data.md')
$filters = foreach ($card in $cards) { '--card'; $card }
node dist/index.js search $copy @filters --limit 10
```

[逐页读取 · Read every page](../README.md#all-pages) · [核对证据页 · Source p. 1](vault/raw/records.pdf#page=1)

```powershell
node dist/index.js studio $copy curatorial-assistant
```

隐藏书目整理这一条，再恢复。比较它与公共活动记录，哪一项更直接回应展签和引文核对要求？

Hide and restore the bibliography bullet. Compare its relevance to label research with the public events entry.

打开终端中的本机链接。试改前可[另存版本](../README.md#save-draft)，结束按 Ctrl+C。预置稿用于复现，真实助手的措辞可能不同。

Use the local link. [Fork before editing](../README.md#save-draft) to preserve the sample. Stop with Ctrl+C. These are prepared examples, not transcripts of a live model session.
