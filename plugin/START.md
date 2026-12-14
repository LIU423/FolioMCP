# FolioMCP · 可选的四卡体验包

**准备一次：** 使用可信的便携发布包或本机体验包，完整解压到一个新的、可长期保留的文件夹。需要 Node.js 22.22 以上（推荐 [Node.js 24](https://nodejs.org/)）和系统自带的 `tar`。不用装 pnpm、Codex CLI 或模型。这里仅使用合成简历。使用自己的材料时，可直接运行 `node setup.cjs init <vault_dir>` 或查看 `docs/FIRST-DRAFT.md`，无需先完成此示例。

本包使用潮汐传感示例（四张卡）。首页的 Elliot 工程简历属于源码仓库的 `examples/engineering/`，需要按仓库中的 `examples/README.md` 单独复制运行。审阅 ZIP 仅供阅读。

## A · 让桌面 Coding Agent 操作

在能运行本机命令的助手中打开解压后的文件夹，复制这段话：

> 帮我试用这个文件夹里的 FolioMCP。只用本地体验包和合成示例。先运行 node setup.cjs doctor，再运行 node setup.cjs 加上当前宿主对应的参数（Codex: codex；Claude Code: claude；Antigravity: antigravity；DeepSeek Harness: deepseek；WorkBuddy: workbuddy；其他或不确定: stdio）。请说明准备把哪个本地服务加在哪里，等我同意后才添加，不覆盖已有配置；如果不能配置，就给我最短的手动步骤。重载后用 folio_inspect 验证，看到 4 张示例卡片才报告接通。不要读取真实资料、安装额外软件或上传文件。

接通后试一次选材。下面只用合成卡，岗位要求和结果可能由在线模型处理。

> 岗位要求独立设计异常测试。只查 `proj-tidal.md`，用 `folio_inspect` 限定卡名并检查 `selected_cards_only`。哪些事实属于项目，哪些是已经证实的个人贡献？列出还缺什么。不要打开原件或修改文件。

预期看到项目测试了丢包与时间戳漂移，个人是否设计测试还待核。没有证据就先保留疑问。

不支持本地 stdio、无法执行命令，或只是想看排版？用下面的 B，不必为了试用安装另一款助手。

## B · 自己运行

在解压后的文件夹里打开终端，运行：

```sh
node setup.cjs
```

打开终端打印的 **本机链接**。有 Typst 时打开 `coastal-data-engineer`。试着隐藏一条要点再恢复，观察页数。确认恰好一页后可导出 PDF。没有 Typst 时先打开资料库，看看卡片和材料。示例改动会保留。保持终端运行，用完按 Ctrl+C，下次仍用同一条命令。不要分享本机链接。

- **只看资料库：** `node setup.cjs library`。无需 Typst。
- **打开排版：** `node setup.cjs studio`。若本机没有 Typst，首次排版会联网下载固定版本的官方 Typst。离线时请先准备 Typst，在 PATH 中提供它或设置 `FOLIO_TYPST_BIN` 为完整可执行文件路径。
- **手动接助手：** 例如 `node setup.cjs codex`。把输出作为一条新服务合并，不要替换原配置。未知宿主运行 `node setup.cjs stdio`，在本地 MCP 设置中分别填写 `command`、`args` 数组以及可选 `env`。新开会话再检查工具。命令只打印配置，不会替你注册服务。
- **检查环境：** `node setup.cjs doctor` 首次会在本目录展开应用，报告 Node 与 Typst 探测结果；不创建示例或修改宿主。若 Node 太旧，更新后重开终端，用 `node -v` 核对版本，不需要手找 WindowsApps。校验失败或目录冲突时换一个新文件夹重新解压，不要覆盖旧稿。

### 宿主格式参考

这些是配置片段，不是五家客户端都通过实机认证。宿主版本及组织权限可能限制本地 MCP。

| 命令末尾 | 接入位置 |
| --- | --- |
| `codex` | Codex 的 MCP 配置 TOML。也可用本机 `codex mcp add --help` 核对 CLI 参数。 |
| `claude` | [Claude Code](https://code.claude.com/docs/en/mcp) 的 stdio 服务；不要把本机路径提交到团队仓库。与 Claude Desktop 分发包不同。 |
| `antigravity` | [Antigravity](https://antigravity.google/docs/mcp/) 的自定义 MCP JSON。 |
| `workbuddy` | [WorkBuddy](https://open.workbuddy.cn/docs/connector) 本地连接器配置参考，非上架包；宿主要求单条配置时用 stdio。 |
| `deepseek` | [DSH](https://dshx.dev/docs/internals/mcp/) 的适配器 YAML 参考。不是对各桌面版的兼容承诺。 |

### 从示例换成自己的资料

不要把自己的材料放入 `demo-vault/`。以下命令在解压目录的 PowerShell 运行。用新目录创建空库，已有个人库只需设置实际 `$vault` 路径并跳过初始化。

```powershell
node setup.cjs doctor
$vault = Join-Path $HOME 'Folio-Personal'
if (Test-Path -LiteralPath $vault) { throw 'Use a new folder or open your existing Vault.' }
node setup.cjs init $vault
node setup.cjs library $vault
```

在资料库的 `profile.yaml` 中填写姓名。打开本机链接，新建卡片并导入一份 PDF 或 DOCX。预览后选中原文，点 **添加到核对列表**，设置归属后点 **加入待确认**。再用 **核对归属** 对照原件，核实后确认保存。停止服务按 Ctrl+C。需要助手时用 `node setup.cjs connect $vault stdio` 打印个人库的独立配置，核对后再添加，不覆盖原连接。

提供岗位文字和获准使用的卡片文件名，让助手先给出课程取舍和项目候选句。在线模型可能接收这些文字。只读检索不授予文件写入权限。你可以手动创建首稿，或确认后允许有文件写入权限的助手创建 `variants/first-draft/content.yaml`，其中 `slug` 应为 `first-draft`。空库初始化和导入都不会自动建稿。首稿结构见源码的 `docs/FIRST-DRAFT.md`，也可参考本包 `demo-vault/variants/coastal-data-engineer/content.yaml` 的结构，不要沿用虚构内容及引用。

已有首稿后运行 `node setup.cjs studio $vault first-draft`，根据真实页数缩写和复测。不要公开本机配置和访问链接。移动体验包或更换 Node 后，重新生成连接配置。
