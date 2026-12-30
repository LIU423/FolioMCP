# 引导式访谈 · 合成复现

使用仓库的合成样例，准备一个空工作目录。以下示例使用 PowerShell。构建、安装或运行宿主时，将配置和资料库指向临时目录。

## 从独立 Skill 开始

按[安装说明](INSTALL.md#guided-interview)安装独立 Skill，在空目录打开新对话，发送：

> 用 $folio-guided-interview 访谈。只在对话中工作，跳过调研。原句是 “Built a scheduling system that cut delays by 40%”。我选了按截止日期排序，AI 实现。同事测了 40%，我不知道基线。我先放入普通任务，再插入快到期的任务，检查它是否先执行。请给我 Markdown 摘要。

核对摘要区分个人选型、亲手验收、实现归属和待核指标。将摘要交给已接入合成 Vault 的助手，指定目标卡片与允许读取的范围。确认摘要与卡片内容一致后，再选择要保存的事实。独立对话的摘要需要用户提供给新对话。

```mermaid
flowchart LR
    A["独立 Skill"] --> B["Markdown 摘要"]
    B --> C["核对获准查看的卡片"]
    C --> D["确认事实与旧稿引用"]
    D --> E["批准指定版本的候选句"]
    E --> F["预览并确认导出"]
```

## 运行回归

用锁文件安装依赖并运行以下命令。Typst 可通过 `FOLIO_TYPST_BIN` 指向本机可执行文件。Windows 的完整归档安装测试可另运行 `python tests/package-windows.py <本地 .tgz> --codex <codex.exe>`。浏览器脚本需要 Python、PyYAML 和 Playwright。通过 `FOLIO_BROWSER_BIN` 指定 Chrome。

```powershell
pnpm build
pnpm test
pnpm exec vitest run --maxWorkers=1
pnpm kit build/gi7/repro-kit
node tests/kit-smoke.mjs (Get-ChildItem build/gi7/repro-kit/*.zip | Select-Object -First 1).FullName $env:FOLIO_TYPST_BIN
pnpm exec tsx tests/interview-smoke.ts --built
pnpm exec tsx tests/facts-smoke.ts --built
pnpm exec tsx tests/mcp-smoke.ts --built
python tests/interview-browser.py
python tests/capabilities-browser.py
```

- `interview-smoke` 在合成 Vault 中保存进度、重启 MCP 服务并按 ID 恢复，检查排除、撤销和删除。真实新对话能否自动遵守 Skill 由宿主模型决定。
- `facts-smoke` 用合成调度案例检查授权、事实归属与旧稿引用。审批事实和审批候选句分开。
- `interview-browser.py` 用 Chrome 和实际 stdio 服务检查合成调研存取、Studio 选句、Library 审阅以及限定版本的修改。它使用测试父窗口。
- `capabilities-browser.py` 检查事实依据、失效状态和实际 PDF 导出。`mcp-smoke` 检查指定版本的行业一页稿和学术两页稿、冻结来源重编译和超页拦截。

可在临时目录安装 Mermaid 11.12.2，再用 Chrome 检查文档图和本地链接。

```powershell
npm install --prefix build/gi7/mermaid-check --ignore-scripts --no-audit --no-fund mermaid@11.12.2
python tests/guided-interview-docs.py build/gi7/mermaid-check/node_modules/mermaid/dist/mermaid.js
```

## 连续宿主验证

使用隔离合成 Vault 的同一个带模型 MCP Apps 宿主。预览 `coastal-data-engineer`，在 Studio 选择 replay tests 要点，点击 **Send interview context**。下一轮可问「请读出 Studio 刚选中的原句和来源，再建议一句措辞，等我批准。」在会话中明确批准具体措辞后，核对目标 YAML 仅该句改变，其余版本和所有布局 YAML 的 SHA-256 一致。

`python tests/studio-host.py <已构建的官方 basic-host 目录>` 可核对真实协议交接。需要 Bun 和 MCP Apps 官方参考宿主。参考宿主只显示上下文，模型收到上下文和后续授权写入需在带模型宿主另验。


### 用真实模型运行参考宿主测试

在已通过授权登录的 Codex CLI 环境中设置 `FOLIO_TEST_CODEX` 为其可执行文件，再运行同一个 `tests/studio-host.py` 命令。测试在 basic-host 构建目录旁复制所需文件，在副本的上下文回调上接入模型适配。临时 Chrome 会话实际点击 Studio。适配层把该回调收到的完整参数直接交给 Codex，模型返回原句、版本、引用和候选句，再由测试中的合成用户明确批准这句。第二次推理收到同一宿主会话的原始事件和第一轮原始回复。每次推理使用独立的临时 CLI 执行，跳过用户配置、记忆、子代理和网络搜索，只显式注册合成 Vault 的 Folio 服务。证据在本地忽略目录 `build/gi7`，包括回调内容、模型工具结果、批准文本和 YAML 哈希。此适配测试使用官方 basic-host 与真实 Codex 模型。

### 验证独立摘要跨对话使用

用独立 Skill 运行上面的调度案例。在新对话把模型实际生成的 Markdown 作为引用交给已接入合成 Vault 的助手。授权它保存一个仅限 `proj-tidal` 的检查点，并保存一份假设调度测试需要「普通任务先到、急单后到」和量化结果基线的合成简报。要求它返回检查点和简报 ID。另开新对话，只授权按这两个 ID 读取并复用。核对工具返回和助手答案是否保留个人选型、本人测试、AI 实现、同事测量的归属，以及缺基线的待问项。本用例不需要联网调研或更改正式卡片及简历。
