<div align="center">

<img src="docs/images/logo.svg" width="84" height="84" alt="FolioMCP" />

<h1>FolioMCP</h1>

<p><strong>Let AI tailor your résumé. You have the final say.</strong></p>

<p>
  <img src="docs/images/badges/node.svg" height="22" alt="Node.js >= 24" />
  <img src="docs/images/badges/mcp.svg" height="22" alt="MCP stdio &amp; Apps" />
  <img src="docs/images/badges/typst.svg" height="22" alt="Typst Typesetting" />
  <img src="docs/images/badges/local.svg" height="22" alt="Local-first" />
  <img src="docs/images/badges/i18n.svg" height="22" alt="UI: 简 · 繁 · EN · 日本語" />
  <a href="LICENSE"><img src="docs/images/badges/license.svg" height="22" alt="License: Apache-2.0" /></a>
</p>

<p><a href="README.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · English · <a href="README.ja.md">日本語</a></p>

</div>

Put your education, work history, project notes or any other records about yourself into your local FolioMCP library, then give your AI assistant the job description. It organizes your experience, picks relevant courses and projects, expands key evidence for the role while trimming lower-priority items, and checks the layout. Review the draft in Studio and customize wording, section bands, fonts and layout before exporting.

**Use your own material**　[Install guide](docs/INSTALL.md#install) · [Work with AI](#agent) · [Write by hand](#manual)

![Elliot’s data quality résumé in Studio, with the outline on the left, a one-page preview in the middle and type controls on the right.](docs/images/studio.en.png)

## From your library to a finished résumé

Each experience card separates personal, team and project claims alongside source page links; for every new application you reuse the same records and save a separate version while originals and older drafts stay intact. Library and Studio share one interface language setting, switching all four locales together.

![Folio Library in English showing card filters on the left, cards in the middle, and separated team vs individual claims with source PDF links on the right.](docs/images/library.en.png)

<a name="agent"></a>

### Work with a desktop AI assistant (recommended: paste one prompt to install & begin)

Open any desktop AI assistant with local command and MCP support (such as Codex, Claude Code, Antigravity or WorkBuddy) and **paste this prompt** to install FolioMCP, create your library, connect MCP after your confirmation and guide your first résumé (see [Install guide](docs/INSTALL.md#install) for manual options):

> Please install and set up FolioMCP (`@liu423/folio-mcp`) and guide me through making my résumé:
> 1. Check Node.js (22.22+, preferably 24) and [build this checkout](docs/INSTALL.md#source). Run `node dist/index.js` from the repository root in place of `folio-mcp` below. npm and portable releases may lack these changes.
> 2. Ask where to create my personal Vault folder outside any code repo, then run `folio-mcp init <folder>`.
> 3. Run `folio-mcp connect <folder> <host>` and show me the MCP configuration for approval before adding it, without overwriting existing settings.
> 4. Once connected, open Library and tell me clearly what to do first—uploading my background records (PDF, DOCX or notes) and sharing a job description—then draft a tailored one-page résumé distinguishing my work from the team’s, check the page count, and wait for my review before exporting.

For later applications, simply share the new job brief and any feedback on what to emphasize or expand. See [setup and permissions](docs/FIRST-DRAFT.md#with-agent).

### Guided interview

In an Agent Skills host, ask “Use `$folio-guided-interview` to ask me about a project delay. Skip research and give me a Markdown summary here.” No Vault is needed. Once connected, use `folio_interview` to resume by ID and follow a capability in Library back to supporting claims and experiences. Approve progress saves, fact changes, edits to a specific draft and export separately.

Select a sentence in Studio and send the interview context. Copy the prompt if your host lacks context updates.

For Codex, approve local server registration before running `folio-mcp install --workspace <vault_dir>` to install both skills. For other hosts, install the skills separately. [Setup](docs/INSTALL.md#guided-interview) · [Synthetic walkthrough](docs/guided-interview-verification.md)

<a name="manual"></a>

### Write by hand

No AI required. Open Library to import a PDF or DOCX, verify your own claims, draft your content and lay it out in Studio. See the [manual walkthrough](docs/FIRST-DRAFT.md#by-hand).

### Customize and finalize in Studio

Ask the assistant to call `folio_render` with the draft’s `slug`. MCP Apps hosts can embed Studio directly. Otherwise open the returned `preview_url` on the same machine while the server runs. For manual editing or a separate window, run `folio-mcp library <vault_dir>` or `folio-mcp studio <vault_dir> <slug>` and keep the process running. Append `--json` to the Studio command for the URL and connection details.

Open Swiss résumé presets to try Poppins pairings, a compact one-page layout or a left sidebar. Adjust the margin heading width or set the sidebar font and background independently.

Check figures and credit against your sources. Edit wording directly in the canvas and outline, reorder entries, toggle **section bands**, switch document styles, and customize fonts, sizes and columns per role and per script. Each change reports the real compiled page count: job résumés must fit exactly one page for PDF export, while academic CVs can span several pages.

![Recorded Studio walkthrough: switching from an overflowing two-page general draft to a one-page tailored version that unlocks PDF export, editing text in place, toggling section bands and switching typography pairings live.](docs/images/studio-fit.en.gif)

## How the assistant trims and expands for each role

Take the engineering example: for a Data Quality Engineer role, the assistant selects three of Elliot’s seven courses, drops tutoring and a secondary prototype, and **expands role-relevant evidence** directly from source records (naming `checks/activity_quality.sql`, PR CI gates, `replay_lab` edge-case coverage, and Airflow ownership boundaries)—turning a two-page overflow (+22 pt) into a balanced, ~93%-filled exportable page at the exact same **10.6 pt** type and 18.5 mm margins.

![Side-by-side Typst render comparison: Elliot’s two-page overflowing general draft on the left (export blocked) versus his one-page tailored draft on the right at the same 10.6 pt font size and 18.5 mm margins, cutting unrelated items while expanding core engineering evidence.](docs/images/before-after.en.png)

Three fictional cases illustrate how the same workflow adapts across arts, engineering and doctoral applications, each backed by its own local Vault and prepared draft:

![Real Typst PDF gallery of all three fictional examples: Arts curatorial assistant (1 page), Engineering data quality engineer (1 page), and Environmental AI PhD (2 pages).](docs/images/three-resumes.png)

- **Arts · Curatorial assistant (1 page):** Picks Museum Documentation and Exhibition Writing, drops a bookshop job and expands source-backed archive work—checking **32 object files**, logging cited discrepancies, coordinating gallery/online label drafts and curatorial cataloging methods.　[Profile, brief & editorial notes](examples/arts/README.md)
- **Engineering · Data quality engineer (1 page):** Picks three of seven courses, drops tutoring and the schema prototype, and expands SQL assertion, PR CI gate and event-replay details to fill one balanced page at **10.6 pt**.　[Profile, brief & editorial notes](examples/engineering/README.md)
- **Research · PhD in multimodal environmental AI (2 pages):** Keeps both education entries in a balanced two-page CV, detailing Nora’s **shared evaluation protocol across 4,800 pairs and six baselines**, dual-annotator review and reproducibility bounds while crediting her collaborator for training and flagging the preprint and unverified MSc award.　[Profile, brief & editorial notes](examples/academic/README.md)

Want to reproduce these locally? See [run the three examples](examples/README.md#run-case). Prefer a separate practice run with a tidal sensor sample? Try the [optional four-card starter kit](docs/INSTALL.md#kit).

## Privacy and local-first design

Document extraction, ordinary search and PDF typesetting all run locally on your machine. When using an online AI assistant, only the job description and the authorized snippets you share are sent to its model. Choose readable files first, approve writes separately and keep local preview links private.

[Cards, evidence and custom templates (advanced guide, Chinese)](GUIDE.zh-CN.md)

<details>
<summary>How it works and source code</summary>

| Module | Implementation |
| --- | --- |
| [Local Vault](src/schema.ts) | `profile.yaml` holds contact details, `raw/` stores originals and `cards/` contains Markdown with YAML front matter. Each application under `variants/` has separate content and layout files. [workspace.ts](src/workspace.ts) |
| [Import and roles](src/library.ts) | Library previews PDF and DOCX files and automatically deduplicates identical files of the same type. Confirm the link to a card and browse by tag. New claims start pending with attribution such as individual or team. [library-materials.ts](src/library-materials.ts) |
| [Search](src/card-index.ts) | SQLite indexes text and fields without a model. A scoped search builds an in-memory index of the selected cards only. [search.ts](src/search.ts) |
| [Semantic search](src/semantic.ts) | Optional Granite runs on local x64 hardware. Supply the model and runtime separately, set `FOLIO_GRANITE_DIR` and opt in. Searches never download weights and fall back to lexical results if unavailable. [granite.cjs](plugin/granite.cjs) |
| [Writing](src/server.ts) | The desktop agent reads your brief and uses MCP over stdio to search cards and extract authorized passages. It drafts in chat and needs file access to save a version. In manual mode you write the text. [raw-extract.ts](src/raw-extract.ts) |
| [Evidence](src/trace.ts) | `trace` compares card and claim IDs, attribution and content fingerprints. It flags changed sources and missing references. Check the wording against the original yourself. |
| [Studio](src/studio.ts) | Open Studio in a browser or compatible MCP Apps host. Edits trigger a fresh compile. SVG previews and PDFs share Typst source. Use the measured page count to decide what you or your agent should shorten. [typst.ts](src/typst.ts) |
| [Setup and export](src/onboarding.ts) | `connect` prints host configuration snippets and `doctor` checks the runtime; an optional local kit can also be built from source. The first render may download Typst if missing. Export archives the PDF and typesetting source. Job résumés must fit one page; academic CVs may span several. [export.ts](src/export.ts) |

</details>

<details>
<summary>Typesetting and font credits</summary>

- Powered by [Typst](https://typst.app/) and [MCP](https://modelcontextprotocol.io/). Layouts draw on [Typst-CV-Resume](https://github.com/jxpeng98/Typst-CV-Resume) and [RenderCV](https://github.com/rendercv/rendercv).
- The Swiss résumé layout draws on the margin headings of the [ADA Swiss résumé template](https://github.com/alfajrd/ada-application-templates). Thanks to Antigravity for the initial English typography study and to [Indian Type Foundry](https://github.com/itfoundry/Poppins) and Adobe for the typefaces.
- Recommended open-source CJK fonts: [LXGW WenKai](https://github.com/lxgw/LxgwWenKai), [LXGW Neo XiHei](https://github.com/lxgw/LxgwNeoXiHei), [LXGW Neo ZhiSong](https://github.com/lxgw/LxgwNeoZhiSong), [LXGW 975 Gothic](https://github.com/lxgw/Lxgw975Gothic), [Noto CJK (SC·TC·JP)](https://github.com/notofonts/noto-cjk), and [BIZ UD Gothic / Mincho](https://github.com/googlefonts/morisawa-biz-ud-gothic).
- Recommended open-source Latin fonts: [Source Sans 3](https://github.com/adobe-fonts/source-sans), [Source Serif 4](https://github.com/adobe-fonts/source-serif), [IBM Plex Sans](https://github.com/IBM/plex), and [Inter](https://github.com/rsms/inter).
- All fonts above are optional local installs and are not bundled with the repository, npm package or portable archives.

</details>
