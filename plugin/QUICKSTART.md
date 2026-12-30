# FolioMCP · Local agent quickstart

## 只做经历访谈

将 [folio-guided-interview](skills/folio-guided-interview/SKILL.md) 所在的整个目录复制到宿主的技能目录。Codex 项目使用 `.agents/skills/folio-guided-interview/SKILL.md`。无需 Server 或 Typst。`folio-mcp install --workspace <vault_dir>`会安装两个 Skill。

试说「用 $folio-guided-interview 帮我从一次项目延期里找出我的贡献，跳过调研，只在对话中给我 Markdown 摘要。」也可单独要求岗位调研，确认范围和保存位置后再查。

## 完整安装

用自己的经历写简历，可按仓库中的 `docs/FIRST-DRAFT.md` 把材料与岗位说明交给助手，最后在 Studio 审阅定稿。下文用合成资料演示源码打包与接入。已有四卡体验包可直接[试用](START.md)。

需要 Node.js 22.22+、pnpm。先用仓库的锁文件安装依赖，并用 `pnpm pack` 打出同一版本的包。在新的空目录创建独立 `package.json`（如 `{"name":"folio-demo","private":true}`），再运行 `pnpm add --ignore-workspace "<本机打包得到的 .tgz 路径>"`，不要在用户主目录安装。只检查资料时不需要 Typst；如需离线排版，先设置 `FOLIO_TYPST_BIN` 指向本机可执行文件，否则首次排版可能下载固定版本。

```powershell
pnpm exec folio-mcp --version
pnpm exec folio-mcp demo .\demo-vault
pnpm exec folio-mcp inspect .\demo-vault
pnpm exec folio-mcp studio .\demo-vault coastal-data-engineer
```

打开最后一条命令打印的本地链接，保持终端运行。试着调节字号，点 **Export PDF**，用完按 Ctrl+C。示例 `coastal-data-engineer` 为一页，`estuary-research-cv` 为两页。`demo` 只创建新目录，不覆盖已有资料。公开发布前可以从同一提交打包使用，无需全局安装。

## 用已有卡片对照一份岗位要求

可以把这句话连同岗位要求交给助手：

> 只看 `proj-tidal.md`。岗位要求是「独立设计网络异常测试」。请按要求、证据和归属、还缺什么逐项对照。先不要写简历，也不要打开原件。

示例里，`replay-cases` 说明**项目**测了丢包和时间戳漂移，引用 `tidal-notes.pdf` 第 1 页。`case-design` 说是本人设计了测试，但仍待确认。能说明项目做过测试，不能写「我独立设计」。助手可据此挑出与岗位最贴近、归属明确的事实写入初稿，待核项留给用户审阅。

```powershell
pnpm exec folio-mcp search .\demo-vault --card proj-tidal.md
```

- 精确搜索无需模型。可重复传 `--card` 指定文件（最多 24 个），或在 `folio_inspect` 传 `{"search":{"cards":["proj-tidal.md"]}}`。只检索选中卡片的结构化事实，不读取原件，不报告范围外的冲突。省略卡片范围就是全库搜索。
- 同义词或跨语言找不到时，可选下文的本机语义搜索。限定卡片时，还要明确允许程序检查哪些引用，例如额外传 `--semantic --subject project --source raw/papers/tidal-notes.pdf` 和查询词。检查页码会在本机读取 PDF。没有授权就留在精确搜索。相似并不代表属实。
- 综合卡片由你的助手完成，可能消耗额外 token。检索范围只约束这次调用，不是宿主权限沙箱。在线助手可能接收岗位要求和查询结果；先确认你愿意分享哪些内容。

分页时，以每次返回的 `next_offset` 为准。`more` 为真才继续。即使指定 `--limit 10` 也可能不足十条。每页保留原来的卡名和筛选条件，并核对 `scope: selected_cards_only`。若需要原件中的数字，先请求查看对应文件和页码。

## 从已选材料写一份求职简历

确认选材后，可以这样交给助手：

> 从获准的材料中挑出与岗位相关的事实，新建一份校招稿，先列教育经历，把已核实的奖项、课程和成绩放回各自学校下。只放我确认过的邮箱和个人主页，源码链接放在项目标题，论文写出全名并附可点击的短引。正文不用加粗。沿用我选的样式，排出来给我看，先不导出。

助手应主动从选定材料中找出最能说明贡献的数字：先看同一口径下的结果、基准和分母，再看覆盖范围或交付物数量。例如，在同一批模拟输入上，前五条结果命中目标的查询从 6/20 增至 15/20，比“提升检索能力”更具体。没有合适数字时写清做成了什么，不估算用户数、节省时间或把团队工作算给个人。

新求职稿在 `content.yaml` 顶层写 `resume: { audience: campus }`，社招用 `professional`。有这个设置时，页首默认只显示姓名。确认后才在 `resume` 内加 `email: true`、`phone: true` 或 `homepages`（与 `profile.yaml` 完全相同的 HTTPS 地址列表）。在对应条目上用 `url` 放用户选定的公开链接。相关论文用 `citation: { title: 论文全名, label: 状态和编号, url: 公开地址 }`，论文全名用斜体，短引可点击，两者紧跟项目标题、排在经历要点前，即使打印也能识别预印本或期刊论文。不为此改共享资料。旧稿不加 `resume` 时沿用原有联系方式和版式。

`render` 与 `folio_render` 的 `organization.checks` 只提示需要复核的地方，不会自动改字、调整顺序、核验网址或拦截导出。按岗位判断取舍；例如校招提示教育经历靠前，不代表社招和学术 CV 也必须这样。成绩保持原始量表，语言能力写有依据的用途或等级，未确认的内容留在复核记录。确认排版时请用实际内容检查换行、图文顺序和页数。

## 接入你常用的助手

**支持本地 MCP：** 运行 `pnpm exec folio-mcp connect .\demo-vault` 获取本机 Node 路径和参数数组。把输出中的 `command` 和 `args` 分别填入宿主的 stdio 设置，不要合成一条 shell 命令。需要特定格式时，在命令末尾加下表参数。这里只打印配置，不会编辑宿主文件。只合并新增条目，保留原有配置；如果已存在同名服务，先核对它指向的资料库。

| 参数 | 用途 |
| --- | --- |
| `codex` | [Codex](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) 的 TOML 服务段 |
| `antigravity` | [Antigravity](https://antigravity.google/docs/mcp/) 的 `mcpServers` JSON |
| `claude` | [Claude Code](https://code.claude.com/docs/en/mcp) 的 stdio JSON，注意不要把含个人路径的配置提交给团队 |
| `deepseek` | [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md) 的 `dsh-mcp-client` YAML 条目 |
| `workbuddy` | [WorkBuddy](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector) 的个人连接器配置参考，不是市场上架包 |

配置示例不代表逐一完成了宿主内验收。重载服务后，试着对助手说：「用 `folio_inspect` 查看例子，调用 `folio_render` 预览 coastal-data-engineer，不要改写或导出。」支持 MCP Apps 的宿主从 `folio_render` 的工具结果打开 Studio。`preview_url` 是浏览器入口，仅在 Studio 服务运行期间有效。若 Codex 侧栏浏览器连本地地址超时，确认 Studio 进程仍在运行，并通过宿主允许的方式在浏览器所在的主机启动 `studio`。助手可加 `--json` 获取 URL 和连接方式。看到选定版本的预览后再调整布局。不要分享带访问凭据的链接。用户目录、包或资料库移动后请重新生成配置。

**只有终端：** 让助手阅读 [SKILL.md](SKILL.md)，通过 `pnpm exec folio-mcp` 调用以下命令。前两条只查看资料；`render` 检查实际页数，不生成归档。最后一条只在你确认定稿后运行。

```powershell
pnpm exec folio-mcp inspect .\demo-vault
pnpm exec folio-mcp extract .\demo-vault raw/papers/tidal-notes.pdf --pages 1
pnpm exec folio-mcp render .\demo-vault coastal-data-engineer
pnpm exec folio-mcp export .\demo-vault coastal-data-engineer
```

本地处理不代表模型离线：助手能看到工具返回的内容，具体取决于宿主配置。先试合成库，再决定是否让助手访问自己的资料。

用 `pnpm exec folio-mcp init <vault_dir>` 在仓库与示例外建立空库。填写 `profile.yaml`，运行 `pnpm exec folio-mcp library <vault_dir>` 创建卡片、导入和核对原件。确认后用这个新路径运行 `connect`。手动或授权助手创建 `variants/<slug>/content.yaml` 后再启动 Studio。源码中的 `docs/FIRST-DRAFT.md` 提供了首稿结构。MCP 入口是 `folio-mcp serve <vault_dir>`。建立连接和列出资料不要求下载 Typst，首次排版若本地缺少 Typst 则需要联网。

旧的 Codex 专用入口 `install --workspace <vault_dir>` 仍保留，它会调用 Codex CLI 注册 `folio` 并写入工作区技能。若已配置过，请用 `connect` 手动核对而不是重复安装。必要时用 `FOLIO_CODEX_BIN` 指向本机 `codex.exe`。

## 可选：本地语义候选

默认只按关键词找。只有显式指定 `FOLIO_GRANITE_DIR` 且单次请求带 `--semantic` 或 `semantic: true` 时，才尝试启用本地 CPU 编码器。不会自动下载模型。该目录会执行 Node 依赖，仅用你信任的独立本地目录，不要放在 Vault、用户主目录根部或共享材料里。

1. 在空目录创建私有 `package.json`，运行 `pnpm add --ignore-workspace --ignore-scripts --save-exact onnxruntime-node@1.23.2 @huggingface/tokenizers@0.2.0`。无需 Python 或 GPU。
2. 从 [IBM Granite 97M multilingual r2 固定版本](https://huggingface.co/ibm-granite/granite-embedding-97m-multilingual-r2/tree/d0638e6c9b1f30388df3fd3187951b547c422883) 手动取得 `onnx/model_quint8_avx2.onnx` 和 `tokenizer.json`，把两个文件放在上述目录根部，不改文件名。启动时自动校验文件完整性。仅验证过 Windows x64、支持 AVX2 的 CPU。
3. 把本机绝对路径设为当前终端或对应 MCP 服务的 `FOLIO_GRANITE_DIR`，不要全局设置。回到安装了 Folio 的目录，运行：

```powershell
pnpm exec folio-mcp search .\demo-vault "检测数据包丢失和时间戳漂移" --subject project --semantic
```

MCP 等价参数：`folio_inspect` 接收 `{"search":{"query":"检测数据包丢失和时间戳漂移","subject":"project","semantic":true}}`。建议把职位要求拆成短语逐条匹配，不要整篇粘贴。省略主体时只找个人贡献；团队或项目需显式指定。此模式只返回已确认或有来源支持、附有效证据路径、未过期且未标为冲突的事实。先列字面匹配，再列达到阈值的 `semantic_candidate`。请核对原文、页码和贡献主体，相关性不等于属实。

`granite_cpu` 表示运行了模型；`lexical_only` 表示没有额外候选需要编码；`lexical_fallback` 表示模型不可用，返回符合相同证据限制的字面结果。筛选后超过 500 条候选时，`lexical_candidate_limit` 只检查前 500 条字面匹配，请缩小范围。向量只在子进程内短暂复用。移除环境变量并重启服务，或省略语义选项，即可回到普通检索。
