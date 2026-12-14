# Three applications, three local libraries

从[个人档案](engineering/profile.md)和[目标岗位](engineering/target/vacancy.md)到[一页简历](engineering/preview/resume.pdf)，看 AI 助手如何选择课程、改写项目、试排和删减。你提供材料与岗位，在 Studio 审阅定稿。要用自己的经历，请从[个人资料库](../docs/FIRST-DRAFT.md#with-agent)开始。

Each case illustrates how an AI assistant can turn a profile and a brief into a draft for your review. All candidates, employers and evidence are fictional. The prepared versions and PDFs are reproducible examples. Each folder contains its own Vault. Read the Markdown brief on GitHub or open `target/vacancy.html` locally with the folder structure intact. No applications are accepted.

| Case | Folder | Variant | PDF |
| --- | --- | --- | --- |
| [Curatorial assistant](arts/README.md) | `arts` | `curatorial-assistant` | [1 page](arts/preview/resume.pdf) |
| [Data quality engineer](engineering/README.md) | `engineering` | `data-quality` | [1 page](engineering/preview/resume.pdf) |
| [Environmental AI PhD](academic/README.md) | `academic` | `environmental-ai` | [2 pages](academic/preview/resume.pdf) |

简体中文示例库另含三套本地虚构档案与对应中英字体搭配（霞鹜文楷/新致宋、霞鹜 975 黑/新晰黑、思源宋黑正式版），同样可直接复制到仓库外运行：

| 简体中文示例 | 目录 | 版本名 | PDF |
| --- | --- | --- | --- |
| [林疏月 · 策展助理](zh-cn/arts/README.md) | `zh-cn/arts` | `curatorial-assistant` | [1 页](zh-cn/arts/preview/resume.pdf) |
| [周明远 · 数据质量工程师](zh-cn/engineering/README.md) | `zh-cn/engineering` | `data-quality` / `general-draft` | [1 页](zh-cn/engineering/preview/resume.pdf) |
| [苏致远 · 环境多模态 AI 博士](zh-cn/academic/README.md) | `zh-cn/academic` | `environmental-ai` | [2 页](zh-cn/academic/preview/resume.pdf) |

工程案例另有可运行的通用稿 `general-draft`，可在 Studio 里切换版本。两版排版设置完全相同。

[Compare both engineering versions](engineering/README.md#studio) in Studio. The two-page general draft is intentionally over budget.

<a name="run-case"></a>

## 复现首页截图 · Run the pictured example

**只想阅读？** 直接打开 [Elliot 的档案](engineering/profile.md)、[岗位说明](engineering/target/vacancy.md)、[写作对照](engineering/README.md)和 [PDF](engineering/preview/resume.pdf)。以下操作需要源码。四卡体验包和离线阅读包都不包含完整开发环境。

**To run the example**, use the source checkout with Node.js 24 and pnpm 10.34.1. Prepare [Typst](../docs/INSTALL.md) for offline use. The first render may download it if missing. Installing dependencies normally requires a connection.

在源码根目录打开 PowerShell。先构建一次，再把一套示例复制到仓库外的新目录。保留整个 `vault/`，不要把个人材料放入示例。

```powershell
pnpm install --frozen-lockfile
pnpm build
```

Choose `engineering` for the screenshot. Change only the first line to `arts` or `academic` for another case. If the destination exists, choose a fresh path for `$copy`.

```powershell
$case = 'engineering'
$slug = @{arts='curatorial-assistant'; engineering='data-quality'; academic='environmental-ai'}[$case]
$copy = "../folio-$case"
if (Test-Path -LiteralPath $copy) { throw 'Choose a new folder for $copy.' }
Copy-Item -LiteralPath "examples/$case/vault" -Destination $copy -Recurse
node dist/index.js check-cards $copy
```

看到 `errors` 为空后，任选一条路径。三个库刻意保留待核事实。沿用此 PowerShell 会话，停止 Studio 后再运行下一条命令。

When `errors` is empty, choose a path. Pending claims are intentional. Keep this PowerShell session and stop Studio with Ctrl+C before running another command.

- **看截图对应的成稿 · Open the final version**　`node dist/index.js studio $copy $slug`。工程案例选 `data-quality`。先看卡片可运行 `node dist/index.js library $copy`。
- **试排 · Edit**　[工程两版切换](engineering/README.md#studio) · [策展助理](arts/README.md#studio) · [博士 CV](academic/README.md#studio)
- **试写 · Write**　[连接案例副本](#agent-copy)，再选对应的练习。Connect just this example before asking for a comparison.

<a name="agent-copy"></a>

## 连接案例副本 · Connect one copy

先[建立副本](#run-case)，如已完成就沿用 `$copy`。下面的命令只打印配置。核对指向本例副本的路径，确认后另建连接，避免覆盖已有连接。把岗位文字发给助手，HTML 只供阅读。在线宿主可能将岗位、查询结果和你批准查看的摘录发送给模型。

After the [copy step](#run-case), print the configuration, review its path and approve a separate connection. Do not overwrite a personal connection. Supply the brief as text. The HTML is for reading. Online hosts may receive the brief, returned facts and approved extracts.

```powershell
node dist/index.js connect $copy stdio
```

[策展 · Arts](arts/README.md#try-ai) · [数据质量 · Engineering](engineering/README.md#try-ai) · [博士 · PhD](academic/README.md#try-ai)

<a name="all-pages"></a>

## 读完指定卡片 · Read every page

先运行相应案例中的 `$cards` 和 `$filters` 定义。下面的循环从头读取，替代手动翻页。`limit` 是上限。响应有字节限制，可能提早结束。仅在 `more` 为真时，将返回的 `next_offset` 用作下一页的 `offset`。保持卡名和筛选条件完全一致，不能硬加 10。

Use the case’s `$cards` and `$filters` first. This loop restarts at the beginning. The response byte limit can end a page early. Follow the returned offset with exactly the same card list and filters.

```powershell
if (-not $cards -or -not $filters) { throw 'Set the case card list first.' }
$offset = 0
do {
  $json = node dist/index.js search $copy @filters --limit 10 --offset $offset
  if ($LASTEXITCODE) { throw 'Search failed.' }
  $page = ($json -join [Environment]::NewLine) | ConvertFrom-Json
  if ($page.scope -ne 'selected_cards_only') { throw 'Check the card list.' }
  $page.results | Format-List file, claim_id, subject, verification, snippet, evidence
  if (-not $page.more) { break }
  if ($page.next_offset -le $offset) { throw 'Check next_offset.' }
  $offset = $page.next_offset
} while ($true)
```

`folio_inspect` 同样使用 `search.cards` 和 `search.offset`。限定检索只返回选中卡片的结构化事实与引用。想核对原件时，先批准具体文件与页码，再提取。例如工程案例可在本机运行以下命令。

For `folio_inspect` use `search.cards` and `search.offset`. Search returns structured claims and references. Request permission for specific originals before extracting text. This example applies only to the engineering copy.

```powershell
if ($case -eq 'engineering') { node dist/index.js extract $copy raw/records.pdf --pages 4 }
```

<a name="save-draft"></a>

## 另存新稿 · Save a new version

在授权的新目录中另存一稿，保留示例的版式和原稿。以下命令可交给有本机执行权限的助手。若要从工程通用稿开始，把 `$from` 改为 `'general-draft'`。从空白个人资料库开始请看[首稿指南](../docs/FIRST-DRAFT.md)。

Use a new slug in the authorized copy. Your agent can run the following commands. Fork the supplied target or set `$from = 'general-draft'` for the engineering comparison. For an empty personal library see [Your first draft](../docs/FIRST-DRAFT.md).

```powershell
$from = $slug
$draft = 'my-draft'
node dist/index.js fork $copy $from $draft
if ($LASTEXITCODE) { throw 'Choose an unused draft name.' }
node dist/index.js studio $copy $draft
```

如需让助手起草，先停掉当前 Studio 进程，限定可编辑的文件。下面这段只适用于刚创建的示例副本。

> 请按岗位筛选有依据的内容，改写项目并更新本例 `variants/my-draft/content.yaml`，仅改这一版。保留身份、版式和已有节点 ID，核对事实引用。运行 `folio_render`。求职稿超页时先精简次要内容，再试排。给我预览、实测页数、删改理由和待核项。等我审阅后再导出。

> Select supported facts for this role and rewrite only `variants/my-draft/content.yaml` in this copy. Preserve identity, layout and stable IDs. Check references and render. If a job résumé overflows, trim less relevant detail and render again. Show me the preview, page count, reasons for cuts and unresolved claims. Wait for my review before export.

`trace` 会读取引用原件，先确认范围。它能指出引用变化，不能判断文案是否属实。核实文字和归属后再导出。要复核未修改的成稿，把 `$draft` 换成 `$slug`。

Stop Studio before running checks. Trace reads referenced originals. Approve the scope first. Review flags and wording before export. To check the untouched example use `$slug` in place of `$draft`.

```powershell
node dist/index.js trace $copy $draft
node dist/index.js render $copy $draft
```

确认定稿后运行 `node dist/index.js export $copy $draft`。求职稿必须恰好一页。学术 CV 允许多页。Fonts can change pagination. Export only after checking the actual render.
