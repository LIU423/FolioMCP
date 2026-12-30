# 安装 FolioMCP · Install FolioMCP

需要 **Node.js 22.22+**（推荐 [Node.js 24](https://nodejs.org/)）。首次排版如本机缺少 Typst，FolioMCP 会按需自动获取固定版本的官方 Typst；若需离线排版，可提前安装 Typst 并加入 `PATH` 或设置 `FOLIO_TYPST_BIN`。

Requires **Node.js 22.22+** ([Node.js 24](https://nodejs.org/) recommended). The first render automatically fetches the pinned official Typst binary if missing; for offline use, install Typst in advance and put it on `PATH` or set `FOLIO_TYPST_BIN`.

<a id="guided-interview"></a>

## 引导式访谈 · Guided interview

**独立使用。** 将 [folio-guided-interview 目录](../plugin/skills/folio-guided-interview)复制到支持 Agent Skills 的宿主项目技能目录。Codex 项目使用 `.agents/skills/folio-guided-interview/SKILL.md`。在该项目开启对话，发送「用 $folio-guided-interview 从一次项目延期开始，跳过调研，在对话中给我 Markdown 摘要。」独立使用无需 Server、Vault 或 Typst。要开始调研或在本地保存摘要，可分别指定范围和位置。

**完整接入。** 安装 CLI 后，Codex 可用 `folio-mcp install --workspace "<Vault 路径>"` 安装两份 Skill 并注册本地 stdio 服务。该命令会修改所选 Codex 配置，运行前核对目标；做隔离验收时先设置新的 `CODEX_HOME`。其他宿主可用 `folio-mcp connect "<Vault 路径>"` 生成配置，并按宿主方式安装 Skill。从该 Vault 开启对话，使用 `$folio-guided-interview`，提供要继续的访谈 ID 或此前的摘要。Studio 直接传递依赖宿主接收并使用 MCP Apps 上下文；有复制指令的备用入口。

**Standalone.** Copy the same Skill directory into your assistant’s workspace skills directory. Open the workspace and ask “Use $folio-guided-interview to interview me about a project delay. Skip research and give me a Markdown summary here.” The standalone Skill runs without a server, Vault, or Typst.

**With FolioMCP.** The Codex install command above registers stdio and copies both Skills into the Vault workspace. Use a fresh `CODEX_HOME` for isolated testing. For other hosts, use `folio-mcp connect` and install the Skill according to the host’s instructions. Supply the interview ID to resume saved progress or provide your standalone summary for review. Studio handoff requires a host that incorporates MCP Apps context updates into chat.

[合成复现 · Synthetic walkthrough](guided-interview-verification.md)

<a name="install"></a>

## 方式一：直接让 AI 助手帮你安装并开始（最推荐） · Ask your AI assistant to install & guide you

打开任意支持执行本机命令和 MCP 的桌面 AI 助手（如 Codex、Claude Code、Antigravity、WorkBuddy 等），直接复制下面这段话发送给它。它会帮你完成安装、建库、接入，并一步步引导你上传个人材料、开始写第一份简历：

Open any desktop AI assistant with local command and MCP support, and paste this prompt. It installs FolioMCP, creates your personal library, connects MCP after your confirmation, and guides you through uploading your first records and drafting your résumé:

> 帮我安装并配置 FolioMCP（`@liu423/folio-mcp`），带我开始制作简历：
> 1. 先检查我的 Node.js 版本（需要 22.22 以上，推荐 Node 24）；若尚未安装 `@liu423/folio-mcp`，帮我通过 `npm install -g @liu423/folio-mcp` 安装（若暂未发布到 npm 或无法联网，说明后改用便携压缩包或当前源码构建）。
> 2. 询问我想把个人资料库建在哪个独立文件夹（不要放在代码仓库里），确认后运行 `folio-mcp init <目录>` 初始化空库。
> 3. 运行 `folio-mcp connect <目录> <当前宿主名>` 生成 MCP 配置，先给我看准备添加的配置内容，等我同意后再接入，不要覆盖我已有的配置。
> 4. 接通后运行 `folio-mcp library <目录>` 帮我打开资料库，并用简单清晰的话告诉我第一步该怎么做——让我上传或指定我的学习经历、工作经历、项目记录等材料（PDF / DOCX 或文字），再附上目标岗位说明，开始帮我选材起草简历。

> Please install and set up FolioMCP (`@liu423/folio-mcp`) and walk me through starting my résumé:
> 1. Check my Node.js version (22.22+ required, Node 24 recommended) and install `@liu423/folio-mcp` globally via npm (or use a portable release archive / local source checkout if offline or pre-release).
> 2. Ask where I want my personal Vault folder outside any code repository, then initialize it with `folio-mcp init <folder>`.
> 3. Run `folio-mcp connect <folder> <host>` and show me the MCP configuration snippet for approval before adding it, without overwriting existing settings.
> 4. Once connected, open Library (`folio-mcp library <folder>`) and guide me through Step 1: adding my personal records (PDF, DOCX, or notes) and sharing a target job description so we can draft my first résumé together.

## 方式二：手动通过 npm / npx 安装 · Install manually via npm / npx

发布正式版本后，可直接通过公开 npm 包 `@liu423/folio-mcp` 安装或运行（发布前可先使用下方[从源码构建](#source)）：

Once published, install or run `@liu423/folio-mcp` directly (before the first release tag goes live, use [Build from source](#source) below):

```powershell
# 全局安装命令行工具 folio-mcp（Install globally）
npm install -g @liu423/folio-mcp
folio-mcp --help

# 或免全局安装直接调用（Or run directly with npx）
npx -y @liu423/folio-mcp --help
```

安装完成后，即可[把材料和岗位说明交给助手](FIRST-DRAFT.md#with-agent)，或[手动制作第一版](FIRST-DRAFT.md#by-hand)。

<a name="release"></a>

## 方式三：下载 GitHub Release 便携压缩包（无需 pnpm，可离线） · Portable GitHub Release ZIP

不想全局安装或希望离线使用时，可从 GitHub Releases 下载对应版本的 `liu423-folio-mcp-v<version>-portable.zip`，完整解压到独立文件夹，仅需 Node.js 22.22+ 与系统 `tar` 即可运行：

Download `liu423-folio-mcp-v<version>-portable.zip` from GitHub Releases, extract it into a dedicated folder, and run with Node.js 22.22+ and system `tar`:

```powershell
node setup.cjs doctor
node setup.cjs init "$HOME\Folio-Personal"
node setup.cjs library "$HOME\Folio-Personal"
node setup.cjs connect "$HOME\Folio-Personal" stdio
```

<a name="source"></a>

## 方式四：从源码构建（贡献者或发布前使用） · Build from source

在源码根目录使用 Node.js 24 与 pnpm 10.34.1 构建（首次安装依赖通常需要联网）：

```powershell
pnpm install --frozen-lockfile
pnpm build
node dist/index.js --help
```

构建完成后，即可[把材料和岗位说明交给助手](FIRST-DRAFT.md#with-agent)，或[自己制作第一版](FIRST-DRAFT.md#by-hand)。请把个人资料库建在源码目录之外。

## 想先看示例？ · Explore the examples

[看两页如何变一页](../examples/engineering/README.md)无需安装。要在 Studio 中复现截图，使用已安装的 CLI 或源码构建结果[复制对应案例](../examples/README.md#run-case)。

<a name="kit"></a>

## 可选的四卡体验包 · Optional starter kit

只想用独立的潮汐传感示例快速试用时，可直接运行便携发布包里的 `node setup.cjs`，或在源码根目录自行构建离线体验包：

```sh
pnpm install --frozen-lockfile
pnpm kit ../folio-local-kit
```

输出目录必须是尚不存在的新目录，完整解压到独立文件夹后再运行，不要把个人资料放进源码仓库或示例目录。

### 启动体验包 · Run the kit

```sh
node setup.cjs
```

解压后运行，打开本机链接，保持终端运行。看到 `coastal-data-engineer` 或 Library 中四张示例卡即启动成功，结束按 Ctrl+C。要单独打开资料库、排版或做环境检查，分别加上 `library`、`studio`、`doctor`。

- [助手提示词及手动接入 · Use a desktop coding agent or connect manually](../plugin/START.md)
- [进阶用法（卡片、证据与自定义模板）](../GUIDE.zh-CN.md)
- [源码接入与限定查卡 · Agent setup](../plugin/QUICKSTART.md)
