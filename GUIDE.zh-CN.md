# FolioMCP 进阶指南

[返回首页](README.md) · [安装 FolioMCP](docs/INSTALL.md#install) · [个人资料库与首稿](docs/FIRST-DRAFT.md)

有经历材料和目标岗位，就可以[交给助手整理、写稿和试排](docs/FIRST-DRAFT.md#with-agent)，最后在 Studio 审阅。也可以[自己制作](docs/FIRST-DRAFT.md#by-hand)。想复现首页实景可[复制工程案例](examples/README.md#run-case)。下方配置仅供需要安装 Codex CLI 集成的开发者使用。

## Windows 开发者安装和合成示例（可选，写入 Codex 配置）

需要 Node.js 22.22 或更新版本、pnpm、Windows 原生 Codex CLI 和浏览器。若 Codex CLI 不在 PATH 上，可以将 `FOLIO_CODEX_BIN` 指向其 `codex.exe`。Folio 按 `FOLIO_TYPST_BIN`、PATH、本机 Folio bin 目录的顺序查找 Typst。找不到时会下载固定版本的官方压缩包并完成完整性校验后安装。Windows 中文排版会使用本机字体，也可将额外字体放进 `~/.folio-mcp/fonts`。

从本仓库生成本地 npm 包。

```powershell
pnpm install --frozen-lockfile
pnpm pack --pack-destination "$env:TEMP"
```

先为 tarball 新建一个独立的 npm 项目，再复制随包提供的**合成**示例。不要直接在裸目录运行 `pnpm add`，它可能找到并修改上级项目。

```powershell
$demo = New-Item -ItemType Directory (Join-Path $env:TEMP "folio-demo-$([guid]::NewGuid())")
Set-Location $demo.FullName
'{"name":"folio-demo","private":true}' | Set-Content .\package.json -Encoding utf8
pnpm add --ignore-workspace --prefer-offline "$env:TEMP/liu423-folio-mcp-0.1.1.tgz"
Copy-Item .\node_modules\@liu423\folio-mcp\fixtures\sample-vault .\demo-vault -Recurse
pnpm exec folio-mcp install --workspace .\demo-vault
codex -C .\demo-vault
```

在 Codex 中说「用 $folio 调用 folio_render 预览 coastal-data-engineer」，按 Codex 提示授权 Folio 工具。打开返回的 `preview_url`，保持 Codex 进程运行，以维持本地预览服务。调节任一排版滑块或切换条目后，点击 **Export PDF**。示例工业简历为一页，`estuary-research-cv` 为两页。下次从同一个 Vault 启动 Codex 时，可以说「继续刚才那版，把第二个项目压缩一下」。

使用空 Vault 时，在安装了本地包的项目中运行 `pnpm exec folio-mcp init <vault_dir>`，再按上述方式安装。已有 MCP 宿主也可把 `folio-mcp serve <vault_dir>` 配置成 stdio 服务。首次下载需要网络。若 Codex 的 MCP 启动超时，可在其配置中提高 `mcp_servers.folio.startup_timeout_sec` 或预先把 Typst 加到 PATH。

## Vault 文件

| 路径 | 用途 |
| --- | --- |
| `profile.yaml` | 姓名、联系方式和主页 |
| `cards/*.md` | 可复用经历、项目和论文卡片 |
| `raw/` | 本地 PDF、DOCX 等原始素材 |
| `variants/<slug>/content.yaml` | 本版文案和稳定节点 ID |
| `variants/<slug>/layout.yaml` | 工作台保存的排版覆盖 |
| `templates/*.typ` | 本工作区自定义模板 |
| `.folio/` | 本地探测、索引和接力缓存 |
| `exports/` | PDF、冻结 Typst 源、数据及可选 JD |

`.folio/` 和 `exports/` 应由 Vault 的 Git 忽略规则排除。浏览器工作台只绑定 `127.0.0.1`，每次服务启动会生成新的预览链接。文件提取、排版和归档在本机执行。Codex 通过模型改写时，所读取的文本按当前宿主配置处理。

## 给经历卡片添加可核实的事实

在 [项目示例卡](fixtures/sample-vault/cards/proj-tidal.md) 的 YAML 文件头中，`claims` 把项目做过的事和个人承担的工作分开记录。旧卡片可保持原样。例如，论文记录了测试场景，个人分工仍需确认。

```yaml
claims:
  - id: replay-cases
    subject: project
    text: 回放协议测试了丢包和时间戳漂移。
    verification: source_supported
    evidence:
      - source: raw/papers/tidal-notes.pdf
        page: 1
  - id: case-design
    subject: self
    text: 我设计了时间戳漂移测试用例。
```

每条事实的 `id` 在卡片内唯一，`subject` 可填 `self`、`team`、`project` 或 `organization`。只有 `self` 可以用于个人贡献。可选的 `type` 描述事实类别，如 `contribution`。

| verification | 如何处理 |
| --- | --- |
| `pending`（默认）、`conflicting`、`outdated` | 列入复核清单，确认前不采用 |
| `rejected` | 已否决，不采用 |
| `user_confirmed` | 用户明确确认后，按确认范围使用 |
| `source_supported` | 至少填写一条证据，核对原文和归属后使用 |

在源码目录运行只读检查，或在已安装的项目中运行 `pnpm exec folio-mcp check-cards <vault_dir>`。

```powershell
node --import tsx src/index.ts check-cards ./fixtures/sample-vault
```

检查范围为 `cards/*.md`。无 YAML 文件头的笔记计入 `unstructured` 并跳过。检查器核对卡片结构、重复 ID 和 `claims[].evidence` 指向的本地文件。路径使用 `raw/` 下的 PDF 或 DOCX，只有 PDF 可选填从 1 开始的页码。检查器核对页码是否存在，不判断原文能否证明陈述。示例返回 2 条事实，`review` 中有 1 条待确认，`errors` 为空。结构或引用错误会返回退出码 1。检查不会改动卡片或已有简历，也不阻止单独执行导出。

## 在浏览器中管理资料

在装有本地包的目录里运行 `pnpm exec folio-mcp library .\demo-vault`，打开终端打印的地址。地址含本地访问凭据，请不要转发。按 Ctrl+C 结束。已经打开浏览器排版工作台时，也可以直接点 **Library**。

1. 在左栏按类型或待确认状态筛选，在中间搜索、选中一张卡。右侧可编辑经历，或点证据页核对原文。空资料库先点 **新建卡片**，可仅保存，也可点 **保存并导入材料**。
2. 点 **导入材料**，从当前卡片直接进入，或选择目标卡，再选择 PDF / DOCX（最多 20 MiB），也可复用 `raw/` 中的文件。预览只在本机提取文字，不做 OCR 或模型推断。每个服务只保留最近一次预览，15 分钟内有效。
3. 按页选取原文，或粘贴整理好的候选事实，每行一条。点 **添加到核对列表**，检查归属，取消不想要的条目。点 **加入待确认** 后才会保存原件和候选事实；同格式同内容的原件会复用，同卡重复文字会跳过。文字相近但不同的条目仍需自己判断。
4. 在 **待确认** 中选 **核对归属**，逐条对照原件。确认无误才勾选并点 **确认保存**。这里的修改只影响资料卡，不会改写已有简历或归档。

## 找回有用的经历

比如你记得做过一次传感器回放，但不确定哪些工作是自己完成的。可以先找卡片，再单独查个人贡献：

```powershell
pnpm exec folio-mcp search ./demo-vault "潮汐 replay"
pnpm exec folio-mcp search ./demo-vault drift --subject self
pnpm exec folio-mcp search ./demo-vault --type project --tag Python --date 2025 --verification source_supported
```

示例里，设计测试用例的个人贡献还是 `pending`，有 PDF 依据的是项目测试范围。**找到相关材料不等于证实个人贡献**。请回看卡片和证据页。检索只读入卡片及证据路径，不扫描原文件内容，普通笔记标为 `unverified_note`。已拒绝的事实只在显式筛选 `--verification rejected` 时出现。

也可以让 Agent 调用 `folio_inspect`，传入 `{"search":{"query":"drift","subject":"self"}}`。不传参数时仍返回原来的工作区概览。关键词按空格分隔，须在同一条笔记或事实中全部出现；支持中英文混合、短词和大小写归一，不做翻译。标签按完整名称匹配，日期按原文片段匹配（不推算区间）。默认返回最多 5 条，`limit` 可设 1–10。结果较多时，把 `next_offset` 作为下次的 `offset`（命令行用 `--offset`）。

检索时会检查卡片内容变化，只重新索引有变动的卡片。缓存 `.folio/search-v1.sqlite` 含本地文本，不要分享。损坏的缓存会保留副本并尝试重建，也可用 `pnpm exec folio-mcp reindex ./demo-vault` 主动重建。若卡片格式有误或 ID 重复，先运行 `check-cards` 修正源文件。检索需要带 SQLite FTS5 的 Node.js，建议使用官方 Node.js 24。

限定查卡时，在每一页重复同一组 `--card`，检查 `scope` 是 `selected_cards_only`。响应同时有条数及字节限制。`more` 为真时按返回的 `next_offset` 继续，不能用请求的 `limit` 推算。参见[可运行的 PowerShell 分页示例](examples/README.md#all-pages)。检索摘要与页码不能代替阅读原文，尤其要核实数字、时间范围和个人归属。仅在批准具体原件与页码后提取。

<a name="evidence-link"></a>

## 哪些简历引用了这条事实？

在 Library 里，事实下方列出引用它的简历版本。只有写了 `fact_refs` 的要点才跟踪到单条事实。原有 `card_id` 和 `source_ref` 仍可使用，但这两项不能证明具体是谁做的。

在 `content.yaml` 的一个要点中填入卡片 ID、事实 ID 和预期归属，如[示例](fixtures/sample-vault/variants/coastal-data-engineer/content.yaml)：

```yaml
- id: scenarios
  text: The replay protocol tests packet loss and timestamp drift.
  fact_refs:
    - card: proj-tidal
      claim: replay-cases
      subject: project
```

1. 运行 `pnpm exec folio-mcp trace .\demo-vault coastal-data-engineer`。省略版本名可检查全库。该命令读取证据原件；不会改写文档、卡片或排版。有待复核项时退出码为 1。
2. 首次引用会提示 `not_reviewed`。对照证据、归属和要点，确认一致后，才把对应 `claims` 记录的 `fingerprint` 填到 `subject` 同级。指纹只记录上次核对的内容，不能替你判断文案是否属实。
3. 再次运行时，`source_changed` 代表事实、核实状态或原始文件已变。先看变化，再决定是否更新这版文案和指纹。不要批量刷新指纹。MCP 调用 `folio_inspect({"trace":"coastal-data-engineer"})` 只返回引用数和最多六条提醒。

需要关联卡片时，可在卡片文件头增加 `relationships`。例如 `- {kind: publication, target: pub-tidal-notes}` 表示当前项目关联一篇论文。技能卡用 `practiced_in` 指向经历、项目或教育卡。关联两条事实时，另填本卡的 `claim` 和目标卡的 `target_claim`；`contributed_to` 只从个人事实连到团队事实，`conflicts_with` 标记明确的冲突。关系不自动证明贡献，也不会推断自然语言矛盾。事实还可选填 `valid_until: "2027-06-30"`，以 UTC 日期为准，到期后提醒复核。

## 按一页预算调整文案

用[工程案例的两个版本](examples/engineering/README.md#studio)先核对内容取舍，再试排版。固定字号和边距，把关键项目写具体，优先删除低相关条目。求职稿看 `page_count` 和 `status`，超出时可参考 `overflow_pt`。再次渲染确认，只有恰好一页的求职稿能导出。学术 CV 可多页。

Studio 能编辑已有标题、日期和要点，调整显示、顺序、字体与栏数。启用 **ATS 单栏** 时，先关闭它再试分栏。能否并排还取决于条目是否合适。首份版本需要 `content.yaml`，仅导入卡片不会自动创建它。复制版本再改可保留原稿。

## 自定义 Typst 模板

将模板保存为 `templates/<name>.typ`，并在 Variant 的 `layout.yaml` 将 `template` 设为 `<name>`。同名工作区模板覆盖内置模板。入口通过 `json(sys.inputs.data)` 读取 `profile`、`content` 和 `layout`。用 `text()` 渲染用户字段，可借用内置的 `inline()` 处理 `**加粗**`。保留文末的 `mark-doc-end()`，并沿用 A4 和 `layout.margin_mm` 的页边距协议，让预览遥测使用正确的版心。归档的源可在其目录用以下方式重编译，将 `<name>.typ` 替换为归档中的入口文件。

```powershell
typst compile --input data=data.json .\<name>.typ .\recompiled.pdf
```

## 已实测环境

- Windows 原生 Codex CLI 0.172.0 已通过隔离安装、首次从合成 PDF 建卡、重启后接力和浏览器预览。
- Windows Chrome 158.0.8127.37 已通过工作台预览、并行保存、布局微调和归档。
- 官方 MCP Apps Basic Host 1.7.5 已通过内嵌界面、应用专用工具和选中文案的 `updateModelContext`。VS Code 1.129.1 已发现工具，隔离窗口的聊天因未登录而未完成内嵌验证。

真实个人资料库尚未完成双轨验收。源码构建与可选体验包的检查范围见[安装说明](docs/INSTALL.md)。
