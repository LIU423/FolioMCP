# 从一份材料到第一版简历

[首页](../README.md) · [安装 FolioMCP · Installation](INSTALL.md#install) · [三份示范稿 · Examples](../examples/README.md)

<a name="with-agent"></a>

## 交给 AI 助手 · Let an agent prepare your draft

准备好经历材料和岗位说明即可。首次使用时，完成[安装 FolioMCP](INSTALL.md#install)（推荐 npm `@liu423/folio-mcp` 或便携发布包），选择一个能执行本机命令且能按授权编辑文件的桌面助手。告诉它个人资料库在哪个独立文件夹，哪些材料允许读、哪些文件允许写。在线模型可能收到岗位说明、原文和工具返回的内容。只授权你愿意分享的部分。

Install [FolioMCP](INSTALL.md#install) (via npm `@liu423/folio-mcp`, the portable release ZIP, or source build), then use a desktop agent with local command and file access. Give it your records and the brief. Specify a Vault in its own folder and grant read and write access separately. A hosted model may receive the brief, source text and tool output.

**第一次可以这样说 · First request**

> 请按这份岗位说明写一版简历。用［个人资料库目录］，没有就用 FolioMCP 初始化。只读［授权的经历材料及范围］，把可核实的经历、课程和贡献整理好，标明出处。根据岗位选材、改写并试排，不确定的归属或数字单独列出来。你可以在［新版本目录］内写稿和调整版式，不覆盖原件、旧稿或已核事实。求职稿超页就先删减次要内容，再实测页数。把 Studio 预览、删改理由和待核项一起给我，等我审阅后再导出。

> Use [personal Vault folder], initializing it with FolioMCP if needed. Read only [authorized records and scope]. Organize experience, courses and contributions with sources. Tailor a draft to the attached role and render it. You may write the draft and layout in [new version folder]. Preserve originals, older drafts and verified facts. If the résumé runs long, trim lower-priority detail and render again. Bring me the Studio preview, the reasons for cuts and any uncertain claims. Wait for my review before export.

**给助手的执行提示 · For the agent**　下方步骤可作为命令参考。只在获准的空目录初始化。已有卡片用限定检索，获准的 PDF 或 DOCX 可放在资料库的 `raw/` 下，用 `extract` 提取。需要保存个人信息、新卡片或原件副本时，先检查是否获得相应写入许可。保留出处，不把待核事实改成已确认。若只能读取，先在对话中给出完整初稿。MCP 提供检索、提取与渲染工具，创建版本文件需要宿主另行提供写入能力。

Use the commands below as a reference. Initialize only a fresh approved folder. Search authorized cards or use `extract` on approved PDFs and DOCX files under `raw/`. Check permissions before saving profile data, cards or copies of originals. Keep uncertain claims pending. With read-only access, deliver the draft in chat. Creating version files requires host file permissions beyond the MCP tools.

**下一份申请 · Next role**　复用个人资料库，换一份岗位说明和一个新版本名即可。Reuse the same Vault with a different brief and a new version name.

<a name="by-hand"></a>

## 1　手动制作，先建空库 · Start by hand

以下操作适合自己撰写，也可以供助手查阅。使用同一个 PowerShell 终端。离线审阅包只供阅读，运行需先[安装 FolioMCP](INSTALL.md#install)（npm、便携发布包或源码构建）。

For manual use or agent reference, keep the same PowerShell session open. Install [FolioMCP](INSTALL.md#install) via npm, a portable release archive, or a source build first. The offline reader is for reading only.

**全局安装 npm 包后 · Installed via npm (`@liu423/folio-mcp`)**　在任意目录直接运行 `folio-mcp <command> ...`（或免安装用 `npx -y @liu423/folio-mcp <command> ...`）。

**使用便携发布包 / [体验包](INSTALL.md#release) · Portable ZIP**　在解压目录直接运行 `node setup.cjs <command> ...`（如 `node setup.cjs init $vault`）。

**从源码运行 · Source**　在已完成 `pnpm build` 的仓库根目录设置 `$cli = 'dist/index.js'`，用 `node $cli <command> ...`。

```powershell
# 示例：以已安装的 folio-mcp 命令为例（源码方式替换为 node dist/index.js，便携包替换为 node setup.cjs）
$vault = Join-Path $HOME 'Folio-Personal'
if (Test-Path -LiteralPath $vault) { throw 'Use an unused folder or open your existing Vault.' }
folio-mcp init $vault
```

打开 `profile.yaml`，把 `Your Name` 换成自己的姓名。空库只有目录与基础资料，还没有可供 Studio 打开的简历版本。

Replace `Your Name` in `profile.yaml`. Initialization creates the folders and a starter profile. The first résumé version comes in step 4.

## 2　核对第一条经历 · Check one fact

```powershell
folio-mcp library $vault
```

打开终端给出的本机链接。选 **新建卡片 → 保存并导入材料**，选择一个可提取文字的 PDF 或 DOCX（不超过 20 MiB）。点 **预览材料**，选中原文或粘贴一句事实，再点 **添加到核对列表**。选好个人、团队或项目等归属后点 **加入待确认**。打开 **核对归属**，对照依据，确认无误才勾选并点 **确认保存**。有疑问就保留待核。记下 `cards/` 下的实际文件名。结束按 Ctrl+C。

Open the local link. Choose **新建卡片** (new card), enter a title and select **保存并导入材料** (save and import). Preview a text-based PDF or DOCX up to 20 MiB. Select a passage and click **添加到核对列表** to queue it. Set attribution, then **加入待确认**. Use **核对归属** to check the source. Confirm only supported facts. Note the exact filename in `cards/`. Stop with Ctrl+C. Scans require separate text recognition.

## 3　带上岗位说明 · Add the brief

本机负责提取、普通检索和排版。在线助手可能收到你的岗位说明、工具返回的文字和获准打开的原文。只给它需要的卡名，单独批准原件页与文件写入。限定检索只约束这次查询。不要分享含凭据的预览链接或本机配置。

Extraction, ordinary search and rendering run locally. A hosted model may receive the brief, tool results and approved excerpts. A card filter limits a query, not the host’s other permissions. Approve source pages and writes separately. Keep preview links and local configuration private.

**可选，接入已有卡片 · Optional MCP connection**　手动写稿可跳过连接和提示词。下面只打印连接片段。确认路径后，在宿主中单独添加，并检查选中的是个人库。Skip the connection and prompt when writing by hand. Review the path before adding a connection to your host.

```powershell
folio-mcp connect $vault stdio
```

用实际文件名替换括号内容，再附上岗位正文。Replace the bracketed text with real card filenames and supply the brief.

> 仅用 `folio_inspect` 检索［文件名列表］。每页检查 `selected_cards_only`，沿用相同范围并按 `next_offset` 翻页。按岗位列出要求、已核实的个人贡献、原件页和缺口。选出应保留的课程和项目，在对话中直接给出针对岗位的初稿，解释删改理由。不读额外材料、不改文件。

> Use `folio_inspect` only on [exact card filenames]. Require `selected_cards_only` and follow `next_offset` with the same cards. Map requirements to verified personal contributions, pages and gaps. Select the most relevant courses and projects. Give me a tailored first draft in chat and explain your cuts. Do not open other materials or write files.

**手动 · By hand**　把岗位最重要的一条要求和卡片对照，写下能证明这项能力的一句话，再写出依据。Choose one requirement and draft one bullet you can verify. No agent or MCP connection is needed.

## 4　新建首稿 · Save a first version

手动写稿时，用文本编辑器创建 `variants/first-draft/content.yaml`。若已授权助手在新版本目录中写稿，这一步可由助手完成。若名称已存在，另选新名称，同时修改 `slug`。不要覆盖旧稿。

Create `variants/first-draft/content.yaml` in your Vault with a text editor or an agent authorized to create just that file. A connection alone does not create a draft. For another name, keep the folder and `slug` identical. Leave earlier drafts intact.

下方是最小英文求职稿结构。替换方括号中的所有文字再预览。自定义版式前可以省略 `layout.yaml`。中文正文用 `lang: zh`。学术版用 `mode: academic_cv` 并移除 `resume` 行。

Replace all bracketed fields. The built-in layout works without a layout file. For an academic CV, use `mode: academic_cv` and remove the `resume` line.

```yaml
slug: first-draft
mode: industry_resume
lang: en
target:
  org: "[Organization]"
  role: "[Role]"
resume: { audience: professional }
sections:
  - id: projects
    kind: projects
    title: Projects
    items:
      - id: project-one
        title: "[Project name]"
        bullets:
          - id: contribution
            text: "[Your verified contribution]"
```

这个最小结构用于试排。要追踪具体事实，请在要点中加入 `fact_refs` 并核对证据，参见[带引用的工程稿](../examples/engineering/vault/variants/data-quality/content.yaml)和[进阶指南](../GUIDE.zh-CN.md#evidence-link)。没有引用的文字不会自动获得事实验证。

This minimal layout has no claim links. Use `fact_refs` for traceable bullets and review the sources yourself. [See a linked example](../examples/engineering/vault/variants/data-quality/content.yaml).

## 5　实测并复核 · Render and review

```powershell
folio-mcp check-cards $vault
folio-mcp render $vault first-draft
folio-mcp studio $vault first-draft
```

首次排版若缺 Typst 可能联网下载。打开本机链接，核对正文、归属与页数。超页时先删去低相关内容，保留关键条件和个人贡献，改写后复测。需要试双栏时先关闭 **ATS 单栏**。排版和文字调整保存到当前版本。确认无误后点击导出，结果在资料库的 `exports/` 下。

The first render may download Typst if missing. Check the actual page count and source wording. Shorten lower-priority material first, then render again. Disable **Single column for ATS** before trying paired entries. Job résumés must fit one page. Academic CVs may span multiple pages. Export only after review and look in `exports/`.
