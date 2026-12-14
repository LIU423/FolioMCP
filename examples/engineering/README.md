# Elliot Park · Data Quality Engineer

**虚构案例 · Demo**　9 cards · 2 → 1 page

**两份输入 · Inputs**　[完整档案 · Profile](profile.md) · [Read the brief](target/vacancy.md) · [HTML source](target/vacancy.html)

这份预制稿展示 AI 助手如何从档案中选材、按岗位改写和控制篇幅。你提供材料与目标，最后审阅文字和版式，决定是否导出。

This prepared example illustrates the assistant’s work between your brief and your final review.

[试写 · Ask AI](#try-ai) · [试排 · Studio](#studio) · [PDF](preview/resume.pdf)

## 01　助手选了哪些课？ · Course selection

**[North Shore State University](vault/cards/edu-06.md)** · B.S. in Information Systems · 2021-09 to 2025-05

**写入 · Keep**　Database Systems · Software Testing · Distributed Systems

**省略 · Omit**　Applied Statistics · Managerial Accounting · Consumer Behavior · Business Communication

岗位要求验证数据管线。助手从七门课里挑出数据库、软件测试和分布式系统，其余四门留在档案里。

The assistant picks three of seven courses for a role testing data pipelines. The other four remain in the library.

## 02　同一项目，助手怎么改写？ · Rewrite

**通用稿 · Before**

> Built a test fixture and documented its inputs, expected outputs and assumptions.

**目标稿 · After**

> Built a deterministic seeded fixture (replay_lab) to replay late, duplicate and out-of-order events and compare event timestamps with ingestion timestamps.

助手从测试记录中找出迟到、重复、乱序三种输入，补入代码仓名 `replay_lab` 与两个对比时间字段，同时保留“仅限合成数据、不推断生产收益”的边界。

The assistant expands the bullet from the test report—naming `replay_lab`, the three failure cases and both timestamps—while keeping synthetic-data boundaries explicit.

[经历卡 · proj-02](vault/cards/proj-02.md) · [原件 · p. 1](vault/raw/portfolio.pdf#page=1) · [测试记录 · p. 4](vault/raw/records.pdf#page=4)

## 03　助手如何取舍篇幅？ · Page fit

助手删去写作中心兼职和模式漂移原型，腾出篇幅**针对性扩写**与岗位最相关的经历：补全 18 条 SQL 检查（`checks/activity_quality.sql`）、PR 门禁与四字段复盘模板，写清 Airflow 阈值与操作说明（部署归平台工程师），并将技能归类为验证测试与流程工具。

The assistant drops tutoring and the schema prototype so it can expand role-relevant evidence—detailing the 18 SQL assertions (`checks/activity_quality.sql`), PR quality gate, incident template, Airflow threshold vs. deployment split and structured technical skills.

**删减次要项，扩写重点项目。** 毕业项目首句从 12 个英文单词扩写到 21 个；全篇在同一字号与页边距下自然填满一页（约 93%），而不是留出大片空白。

| 同版式 · Same layout | 通用稿 | 目标稿 |
| --- | ---: | ---: |
| 课程 · Courses | 7 | 3 |
| 条目 · Entries | 8 | 6 |
| 正文要点 · Bullets | 16 | 13 |
| 页数 · Pages | 2 | 1 |

两版均为 10.6 pt、18.5 mm 页边距、单栏。本机 Typst 实测通用稿超出一页约 22 pt，导出禁用。目标稿恰好一页（填充约 93%），可导出。字体环境可能影响结果。

[通用稿 · General draft](vault/variants/general-draft/content.yaml) → [目标稿 · Data quality](vault/variants/data-quality/content.yaml) · [PDF](preview/resume.pdf)

The first capstone sentence expands from 12 to 21 words. With identical 10.6 pt type and 18.5 mm margins, the general draft overflowed onto a second page (+22 pt), while the tailored draft cuts low-priority items, expands grounded engineering evidence and fills ~93% of one exportable page.

[完整教育原件](vault/raw/education.pdf) · [All cards](vault/cards/) · [Target text](vault/variants/data-quality/content.yaml) · [Layout](vault/variants/data-quality/layout.yaml)

<a name="try-ai"></a>

## 04　让助手试写 · Try with AI

[复制本例并连接助手](../README.md#agent-copy)。把[岗位正文](target/vacancy.md)和下方第一段发给助手。这里的范围只适用于本例的虚构材料。在线助手可能收到岗位和查询结果。

Use the [connected copy](../README.md#agent-copy). Send the job text and the first request. Only the named fictional cards are in scope.

**助手先读档案 · Review the records**

> 仅用 `folio_inspect` 搜索这些卡片：edu-06.md, exp-01.md, exp-05.md, exp-08.md, proj-02.md, proj-03.md, proj-04.md, skill-07.md。每页保持相同名单，检查 `selected_cards_only`，有后续时按 `next_offset` 继续。从七门课里挑三门。重写毕业项目，说明如何测试延迟、重复和乱序。对比写作辅导、模式漂移原型、SQL 与 CI，指出哪些该删或短写。区分 Airflow 的阈值建议和实际部署。给出岗位要求、事实编号、归属、证据页和缺口。只在对话中给候选句，不读原件、不写文件、不导出。

> Use `folio_inspect` only on edu-06.md, exp-01.md, exp-05.md, exp-08.md, proj-02.md, proj-03.md, proj-04.md, skill-07.md. Require `selected_cards_only` and follow `next_offset` with the same cards until done. Pick three of seven courses. Rewrite the capstone around late, duplicate and out-of-order events. Weigh tutoring and the schema prototype against SQL and CI. Separate Airflow threshold proposals from deployment. Cite requirements, claims, attribution, pages and gaps. Offer candidate wording in chat only. No originals, writes or export.

**再核对 · Verify**

`proj-02 / portfolio` 记录本人搭建的测试数据，`claim-04` 记录测试范围。平台工程师部署了 Airflow。不得把合成测试写成生产指标提升。

Check `proj-02 / portfolio` and `claim-04`. A platform engineer deployed Airflow. Synthetic tests establish coverage, not a production gain.

仅当你同意查看这些合成原件时，再发送下一段。Only if you approve the specified pages, send the following request.

> 只允许补读 raw/education.pdf 第 1 页、raw/portfolio.pdf 第 1 页、raw/records.pdf 第 4–5 页。核实后按岗位写出完整初稿，解释取舍。未证实的细节不写进正文，另列给我审阅。暂不保存。
>
> Read only raw/education.pdf p. 1, raw/portfolio.pdf p. 1 and raw/records.pdf pp. 4–5 for verification. Draft the full text for this role and explain your choices. List uncertain details separately for review. Do not save yet.

[授权助手另存与试排 · Save and render a new draft](../README.md#save-draft)

<a name="studio"></a>

## 05　在 Studio 审阅定稿 · Review in Studio

在源码根目录[创建独立副本](../README.md#run-case)，选 `engineering`。保留同一 PowerShell 会话中的 `$copy`。在此范围内检查全部分页，再打开预置版本。

[Copy the case](../README.md#run-case) with `$case = 'engineering'`. Use that PowerShell session. The first command searches the selected cards. If `more` is true, [continue from `next_offset`](../README.md#all-pages).

```powershell
$cards = @('edu-06.md', 'exp-01.md', 'exp-05.md', 'exp-08.md', 'proj-02.md', 'proj-03.md', 'proj-04.md', 'skill-07.md')
$filters = foreach ($card in $cards) { '--card'; $card }
node dist/index.js search $copy @filters --limit 10
```

[逐页读取 · Read every page](../README.md#all-pages) · [核对证据页 · Source p. 4](vault/raw/records.pdf#page=4)

```powershell
node dist/index.js render $copy general-draft
node dist/index.js render $copy data-quality
node dist/index.js studio $copy general-draft
```

从 `general-draft` 切换到 `data-quality`。记录页数和导出按钮的变化。再试着隐藏并恢复一条要点，观察剩余空间。

Switch from `general-draft` to `data-quality`. Check pagination and export availability, then hide and restore a bullet and watch the available space.

本例默认启用 **ATS 单栏**。要试双栏，先关闭该选项，再为具体栏目选择双栏。实际配对取决于内容是否放得下。要复现实测页数，请恢复单栏。

Turn off **Single column for ATS** before trying two columns on a section. Only compatible entries pair up. Restore single-column mode for the comparison.

打开终端中的本机链接。试改前可[另存版本](../README.md#save-draft)，结束按 Ctrl+C。预置稿用于复现，真实助手的措辞可能不同。

Use the local link. [Fork before editing](../README.md#save-draft) to preserve the sample. Stop with Ctrl+C. These are prepared examples, not transcripts of a live model session.
