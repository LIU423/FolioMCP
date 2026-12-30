<div align="center">

<img src="docs/images/logo.svg" width="84" height="84" alt="FolioMCP" />

<h1>FolioMCP</h1>

<p><strong>AI 按岗位写简历，你来定稿。</strong></p>

<p>
  <img src="docs/images/badges/node.svg" height="22" alt="Node.js >= 24" />
  <img src="docs/images/badges/mcp.svg" height="22" alt="MCP stdio &amp; Apps" />
  <img src="docs/images/badges/typst.svg" height="22" alt="Typst Typesetting" />
  <img src="docs/images/badges/local.svg" height="22" alt="Local-first" />
  <img src="docs/images/badges/i18n.svg" height="22" alt="UI: 简 · 繁 · EN · 日本語" />
  <a href="LICENSE"><img src="docs/images/badges/license.svg" height="22" alt="License: Apache-2.0" /></a>
</p>

<p>简体中文 · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a></p>

</div>

把学习经历、工作经历、项目记录或任何你想保存的个人材料放进 FolioMCP 本地资料库，再把岗位说明发给 AI 助手。它会整理经历，挑出最相关的课程和项目，依据原件针对性扩写重点、精简次要内容并试排。你在 Studio 审阅初稿，调整文字、色带、字体和版式，最后拍板。

**用自己的材料开始**　[安装指南](docs/INSTALL.md#install) · [交给 AI 助手](#agent) · [手动制作](#manual)

![在 Studio 中编辑周明远的中英混排数据质量简历。左侧选择经历大纲，中间预览一页简历，右侧可独立调整中英文字体、字号与版面。](docs/images/studio.zh-CN.png)

## 从个人资料库到投递稿

每条经历、事实归属（个人、团队或项目）与原始依据都在本地资料库中分开记录；换一个岗位时复用已有经历，另存一版简历，原件和旧稿都保留。Library 与 Studio 共享界面语言设置，切换一次即可同步更新四语界面。

![Folio Library 简体中文界面：左侧按类型与待确认筛选，中间浏览中英经历卡片，右侧查看同一项目下的团队与个人事实、引用版本及原件页码。](docs/images/library.zh-CN.png)

<a name="agent"></a>

### 交给桌面 AI 助手（最推荐：直接发一段话完成安装与起步）

打开支持本机命令和 MCP 的桌面 AI 助手（如 Codex、Claude Code、Antigravity、WorkBuddy 等），**直接复制下面这段话发给它**，即可完成安装、建库、接入并引导你上传个人材料开始写简历（其他安装方式见[安装指南](docs/INSTALL.md#install)）：

> 帮我安装并配置 FolioMCP（`@liu423/folio-mcp`），带我开始制作简历：
> 1. 检查 Node.js（22.22+，推荐 24），按[源码安装说明](docs/INSTALL.md#source)构建当前仓库。下文的 `folio-mcp` 在源码目录用 `node dist/index.js` 代替。请勿假定 npm 或便携版已包含这些更新。
> 2. 问我想把个人资料库建在哪个独立文件夹，确认后运行 `folio-mcp init <目录>` 初始化空库。
> 3. 运行 `folio-mcp connect <目录> <当前宿主名>` 生成 MCP 配置，先给我看确认后再接入，不覆盖已有配置。
> 4. 接通后打开 Library，并用简洁的话告诉我第一步怎么上传我的经历资料（PDF / DOCX 或文字）和目标岗位说明，随后帮我按岗位选材写一页简历，区分个人与团队贡献，实测页数并交给我审阅后再导出。

已有资料库准备投递新岗位时，直接附上岗位说明告诉它你想突出的重点或补充意见即可。详见[首次使用与授权](docs/FIRST-DRAFT.md#with-agent)。

### 引导式访谈

在支持 Agent Skills 的助手中说「用 `$folio-guided-interview` 追问一次项目延期，跳过调研，在对话里给我 Markdown 摘要」。独立使用无需 Vault。接入后，用 `folio_interview` 按 ID 续谈，在 Library 的能力图中从能力追溯到事实和经历。保存进度、写入事实、修改指定版本和导出分别授权。

在 Studio 选中一句话，发送访谈上下文，宿主不支持上下文更新时复制提示词。

在 Codex 中，确认允许注册本地服务后，运行 `folio-mcp install --workspace <vault_dir>` 安装两个 Skill。其他宿主按安装说明另装 Skill。 [安装](docs/INSTALL.md#guided-interview) · [合成示例](docs/guided-interview-verification.md)

<a name="manual"></a>

### 手动制作

不想连接 AI？打开 Library 导入 PDF 或 DOCX，自己核对事实、选材写稿，再到 Studio 排版即可。详见[手动建库步骤](docs/FIRST-DRAFT.md#by-hand)。

### 在 Studio 自由定制并定稿

让助手用目标版本的 `slug` 调用 `folio_render`。支持 MCP Apps 的宿主可直接内嵌 Studio。普通客户端可在服务运行期间用同机浏览器打开返回的 `preview_url`。手动编辑或需要独立窗口时，运行 `folio-mcp library <vault_dir>` 或 `folio-mcp studio <vault_dir> <slug>`，保持进程运行。 追加 `--json` 可获取地址和连接信息。

展开 Swiss 简历预设，试用 Poppins 字体组合、一页紧致版或左侧栏。可调整页边标题宽度，或单独设置侧栏字体和背景。

对照原件核实数字和分工，在画布和大纲里直接改写句子、调整条目顺序，也能自由切换版式风格、开启或调整**栏目色带**、为标题与正文分别更换中英文字体、字号或单双栏。每次调整都会实时重新排版并显示实际页数：求职简历须恰好一页才能导出 PDF，学术 CV 可保留多页。

![Studio 实录，切换周明远的首稿和定稿，查看实习要点并试用栏目色带。](docs/images/studio-fit.zh-CN.gif)

## 一页简历还有留白，哪些细节值得补？

海外留学生周明远想应聘[数据质量工程师](examples/zh-cn/engineering/target/vacancy.md)。岗位看重 SQL 校验、异常事件回放和数据新鲜度监控。AI 助手写出的首稿已是一页，但下方还空着近四分之一。用户希望把这部分空间留给更能说明岗位能力的细节。

助手回查实习记录和项目材料，把 **4 张分析表上的 18 条 SQL 断言**写到具体规则，说明合并前如何只对变更涉及的表跑回归测试。毕业设计补上迟到、重复和乱序三类事件的回放方法。Airflow 项目写清周明远为两个数据集提出到达时间阈值、编写中英文排查手册，平台工程师负责部署。

两版都是一页，页边距均为 18.2 mm。定稿将中文正文字号从 10.2 pt 调至 10.6 pt，可排版高度的使用比例从 **75.7% 提升到 91.4%**。[查看两版内容和排版设置](examples/zh-cn/engineering/README.md) · [打开定稿 PDF](examples/zh-cn/engineering/preview/resume.pdf)

![相同比例的两份单页 PDF。左为首稿，右为按用户反馈补充实习和项目细节后的定稿。](docs/images/before-after.zh-CN.png)

<details>
<summary>如果超出一页，AI 助手会怎么改？</summary>

[查看 Elliot 的英文工程案例](examples/engineering/README.md)。左侧通用稿有几行落到了第二页，Studio 暂不允许导出。助手删去写作中心兼职和模式漂移原型，把岗位看重的 SQL 校验和合并前检查写得更具体。右侧定稿保持原字号和页边距，恰好一页，可以导出 PDF。

![Elliot 的英文简历对照。左侧通用稿超出一页，右侧对岗稿缩至一页。](docs/images/before-after.en.png)

</details>

下面三组简体中文虚构案例展示同一套流程如何适应文科、理工与学术申请，每例都有独立资料库与预制示范稿：

![三套简体中文虚构案例实排成品一览：林疏月策展助理 1 页、周明远数据质量工程师 1 页、苏致远环境多模态 AI 博士 2 页。](docs/images/three-resumes.zh-CN.png)

- **文科求职 · 策展助理（1 页）：** 助手从六门课中选出博物馆藏品编目与展览写作，略去书店兼职，依据原件扩写核对 **32 份藏品档案**、分列差异报策展人复核、8 件展品双版本展签与受控词表试点。　[档案、岗位与写作对照](examples/zh-cn/arts/README.md)
- **理工求职 · 数据质量工程师（1 页）**　助手根据用户反馈，补写 SQL 校验失败时如何阻止合并、怎样回放三类异常，以及周明远与平台工程师的分工。　[档案、岗位与写作对照](examples/zh-cn/engineering/README.md)
- **学术申请 · 环境多模态 AI 博士（2 页）：** 助手保留两段教育与两页平衡 CV，细化 **12 站点、4,800 对样本、6 基线共享评估协议**、双人复核裁定与研讨汇报，明确写清合作者负责训练，论文标为预印本、硕士授位标为待核。　[档案、岗位与写作对照](examples/zh-cn/academic/README.md)

想在本机运行这些示例（含英文与简体中文两套案例库）？查看[本地运行示例](examples/README.md#run-case)。想先用独立的潮汐传感示例快速试用？查看[可选的四卡体验包](docs/INSTALL.md#kit)。

## 隐私与本地运行

原件读取、检索和 PDF 排版全部在本机进行。使用在线 AI 助手时，只有你发送的岗位说明和授权查询返回的内容会传给模型；建议先限定可读材料，另行确认文件写入，且不要分享本机预览链接。

[卡片、证据与自定义模板（进阶指南）](GUIDE.zh-CN.md)

<details>
<summary>技术实现与源码</summary>

| 模块 | 如何工作 |
| --- | --- |
| [本地资料库](src/schema.ts) | `profile.yaml` 存联系信息。`raw/` 存原件，`cards/` 是带 YAML 头的 Markdown。每个投递版本在 `variants/` 下分开保存内容和版式。 [workspace.ts](src/workspace.ts) |
| [导入与归属](src/library.ts) | Library 先预览 PDF、DOCX，同类型同内容自动去重复用。确认后关联卡片，可按标签浏览。新增事实标为待核，区分本人、团队等归属。 [library-materials.ts](src/library-materials.ts) |
| [检索](src/card-index.ts) | 默认用 SQLite 按词和字段检索，不用模型。限定卡片时只为选中卡片建内存索引。 [search.ts](src/search.ts) |
| [语义补充](src/semantic.ts) | 可选 Granite 在 x64 本机运行。需另备模型和运行依赖，设置 `FOLIO_GRANITE_DIR` 并显式启用。检索不自动下载模型，不可用时退回关键词结果。 [granite.cjs](plugin/granite.cjs) |
| [对岗写作](src/server.ts) | 桌面助手读取你提供的岗位说明，经 MCP stdio 查卡、按授权提取原文。助手在对话中起草，另存版本需文件写权限。手动路径由你写作。 [raw-extract.ts](src/raw-extract.ts) |
| [证据核对](src/trace.ts) | `trace` 对照卡片、事实编号、归属和内容指纹，提示来源变化或引用缺失。原件是否支持改写，仍由你判断。 |
| [预览与修改](src/studio.ts) | 浏览器或支持 MCP Apps 的宿主打开 Studio。编辑后重新编译，SVG 预览与 PDF 共用 Typst 排版源。页数来自实际编译，超页时由你或助手决定如何删改。 [typst.ts](src/typst.ts) |
| [接入与导出](src/onboarding.ts) | `connect` 打印各宿主配置，`doctor` 检查环境，也可另行构建体验包。缺 Typst 时首次排版可能下载。导出保存 PDF 和排版源，求职稿须正好一页，学术 CV 可多页。 [export.ts](src/export.ts) |

</details>

<details>
<summary>排版与字体致谢</summary>

- PDF 排版使用 [Typst](https://typst.app/)，助手连接使用 [Model Context Protocol](https://modelcontextprotocol.io/)。排版参考了 [Typst-CV-Resume](https://github.com/jxpeng98/Typst-CV-Resume) 的单双栏组织方式及 [RenderCV](https://github.com/rendercv/rendercv) 的文档与简历层级。
- Swiss 英文版式参考了 [ADA Swiss 简历模板](https://github.com/alfajrd/ada-application-templates) 的页边章节网格。感谢 Antigravity 的早期英文排版调研，以及 [Indian Type Foundry](https://github.com/itfoundry/Poppins) 与 Adobe 的字体设计。
- 推荐搭配的开源中 / 日文字体：[霞鹜文楷（LXGW WenKai）](https://github.com/lxgw/LxgwWenKai)、[霞鹜新晰黑（LXGW Neo XiHei）](https://github.com/lxgw/LxgwNeoXiHei)、[霞鹜新致宋（LXGW Neo ZhiSong）](https://github.com/lxgw/LxgwNeoZhiSong)、[霞鹜 975 黑（LXGW 975 Gothic）](https://github.com/lxgw/Lxgw975Gothic)、[Noto CJK（思源黑体 / 思源宋体 SC·TC·JP）](https://github.com/notofonts/noto-cjk) 及 [BIZ UD Gothic / Mincho](https://github.com/googlefonts/morisawa-biz-ud-gothic)。
- 推荐搭配的开源西文字体：[Source Sans 3](https://github.com/adobe-fonts/source-sans)、[Source Serif 4](https://github.com/adobe-fonts/source-serif)、[IBM Plex Sans](https://github.com/IBM/plex) 及 [Inter](https://github.com/rsms/inter)。
- 上述字体均为可选本机字体，由用户按需自行安装，未随本仓库、npm 包或便携包分发。

</details>
