<div align="center">

<img src="docs/images/logo.svg" width="84" height="84" alt="FolioMCP" />

<h1>FolioMCP</h1>

<p><strong>AI 依職缺寫履歷，由你定稿。</strong></p>

<p>
  <img src="docs/images/badges/node.svg" height="22" alt="Node.js >= 24" />
  <img src="docs/images/badges/mcp.svg" height="22" alt="MCP stdio &amp; Apps" />
  <img src="docs/images/badges/typst.svg" height="22" alt="Typst Typesetting" />
  <img src="docs/images/badges/local.svg" height="22" alt="Local-first" />
  <img src="docs/images/badges/i18n.svg" height="22" alt="UI: 简 · 繁 · EN · 日本語" />
  <a href="LICENSE"><img src="docs/images/badges/license.svg" height="22" alt="License: Apache-2.0" /></a>
</p>

<p><a href="README.md">简体中文</a> · 繁體中文 · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a></p>

</div>

把學習經歷、工作經歷、專案紀錄或任何你想保存的個人資料放進 FolioMCP 本機資料庫，再把職缺說明交給 AI 助手。它會整理經歷，挑出最相關的課程與專案，依據原件針對性擴寫重點、精簡次要內容並試排。你在 Studio 審閱初稿，調整文字、色帶、字型與版面，最後定稿。

**用自己的資料開始**　[安裝指南](docs/INSTALL.md#install) · [交給 AI 助手](#agent) · [手動製作](#manual)

![在 Studio 編輯 Elliot 的資料品質履歷。左側挑選經歷，中間預覽單頁履歷，右側調整字型與版面。](docs/images/studio.zh-TW.png)

## 從個人資料庫到應徵履歷

每段經歷、事實歸屬（個人、團隊或專案）與原始依據都在本機資料庫中分開紀錄；換個職缺就能重用同一批經歷另存新稿，保留原始資料與舊稿。Library 與 Studio 共用介面語言設定，切換一次即可同步更新四語介面。

![Folio Library 繁體中文介面：左側依類型與待確認篩選，中間瀏覽卡片，右側檢視同一專案下的團隊與個人事實、引用版本與原件頁碼。](docs/images/library.zh-TW.png)

<a name="agent"></a>

### 交給桌面 AI 助手（最推薦：複製一段話完成安裝與起步）

打開支援本機指令與 MCP 的桌面 AI 助手，**直接複製下面這段話交給它**，即可完成安裝、建庫、接入並一步步引導你匯入資料開始撰寫履歷（其他安裝方式見[安裝指南](docs/INSTALL.md#install)）：

> 幫我安裝並設定 FolioMCP（`@liu423/folio-mcp`），帶我開始製作履歷：
> 1. 檢查 Node.js（22.22+，建議 24），依[原始碼安裝說明](docs/INSTALL.md#source)建置目前版本。下文的 `folio-mcp` 在原始碼目錄以 `node dist/index.js` 取代。請勿假設 npm 或攜帶版已包含這些更新。
> 2. 詢問我想把個人資料庫建在哪個獨立資料夾，確認後執行 `folio-mcp init <資料夾>` 建立空庫。
> 3. 執行 `folio-mcp connect <資料夾> <目前宿主名>` 產生 MCP 設定，先給我看過確認再加入，不覆蓋原有設定。
> 4. 接通後開啟 Library，並清楚告訴我第一步如何匯入我的經歷資料（PDF / DOCX 或文字）與目標職缺說明，接著幫我依職缺選材寫一頁履歷、分清個人與團隊貢獻，實測頁數並交給我審閱後再匯出。

已有資料庫準備投遞下一個職缺時，直接附上職缺說明與修改意見即可。詳見[初次設定與授權](docs/FIRST-DRAFT.md#with-agent)。

### 引導式訪談

在支援 Agent Skills 的助手中說「用 `$folio-guided-interview` 追問一次專案延期，略過調研，在對話中給我 Markdown 摘要」。獨立使用無需 Vault。接入後，用 `folio_interview` 依 ID 續談，在 Library 的能力圖中從能力追溯到事實和經歷。儲存進度、寫入事實、修改指定版本與匯出分別授權。

在 Studio 選取一句話，傳送訪談上下文，宿主不支援上下文更新時可複製提示詞。

在 Codex 中，確認允許註冊本機服務後，執行 `folio-mcp install --workspace <vault_dir>` 安裝兩個 Skill。其他宿主請依安裝說明另裝 Skill。 [安裝](docs/INSTALL.md#guided-interview) · [合成範例](docs/guided-interview-verification.md)

<a name="manual"></a>

### 手動製作

不想連接 AI？打開 Library 匯入 PDF 或 DOCX，自行查核事實、選材撰稿，再到 Studio 排版即可。詳見[手動建庫步驟](docs/FIRST-DRAFT.md#by-hand)。

### 在 Studio 自由客製並定稿

請助手用目標版本的 `slug` 呼叫 `folio_render`。支援 MCP Apps 的宿主可直接內嵌 Studio。一般用戶端可在服務執行期間用同機瀏覽器開啟回傳的 `preview_url`。手動編輯或需要獨立視窗時，執行 `folio-mcp library <vault_dir>` 或 `folio-mcp studio <vault_dir> <slug>`，保持程序執行。 加上 `--json` 可取得網址和連線資訊。

展開 Swiss 履歷預設，試用 Poppins 字型組合、一頁緊緻版或左側欄。可調整頁邊標題寬度，或單獨設定側欄字型與背景。

對照原始資料確認數字與分工，直接在畫布和大綱裡編輯文字、調順序，也可切換風格、開啟**欄位色帶**、為各區標題與內文獨立調整多語字型、字級或單雙欄。每次調整都會即時重排並顯示實際頁數：求職履歷須剛好一頁才能匯出 PDF，學術 CV 可保留多頁。

![Studio 實錄動圖：從兩頁超頁一般稿切換至一頁應徵稿解鎖匯出，點選條目直接改字，開啟欄位色帶並即時切換字型組合與版面風格。](docs/images/studio-fit.zh-TW.gif)

## AI 助手如何依職缺取捨與擴寫

以理工求職為例：面對資料品質工程師職缺，助手從 Elliot 的七門課選出三門，刪去寫作輔導與次要原型，再依據原件**針對性擴寫**高相關專案（補入 18 條 SQL 斷言檔案、PR 門禁、`replay_lab` 事件回放與 Airflow 分工界線）。在 **10.6 pt** 字級與 18.5 mm 頁邊距不變下，將實測兩頁（超出 22 pt）的一般稿整理為飽滿一頁（約 93% 填滿）。

![Elliot 一般稿與應徵稿實排對照：左側一般稿兩頁溢出 22 pt 且停用匯出，右側應徵稿保留相同字級與頁邊距，刪減次要項並擴寫核心專案後飽滿填滿一頁並可匯出 PDF。](docs/images/before-after.zh-TW.png)

以下三組虛構範例示範同一流程如何因應人文、理工與學術申請，每例皆附獨立資料庫與預製示範稿：

![三組虛構範例實排成品一覽：人文策展助理 1 頁、理工資料品質工程師 1 頁、環境多模態 AI 博士班 2 頁。](docs/images/three-resumes.png)

- **人文領域 · 策展助理（1 頁）：** 助手選出博物館編目與展覽寫作，略去書店打工，依據原件將「協助整理檔案」擴寫為核對 **32 份藏品檔案**、標註來源差異並交策展人複核，補全展品說明與編目技能。　[檔案、職缺與寫作對照](examples/arts/README.md)
- **理工領域 · 資料品質工程師（1 頁）：** 助手從七門課選三門，刪去寫作輔導與次要原型，依據實測紀錄擴寫 SQL 斷言、PR 門禁與事件回放細節，保留 **10.6 pt** 字級，兩頁整理為飽滿一頁。　[檔案、職缺與寫作對照](examples/engineering/README.md)
- **學術申請 · 環境多模態 AI 博士班（2 頁）：** 助手保留兩段學歷與兩頁 CV，細化**六個基準模型共用的 4,800 對樣本評估協議**、雙人覆核標註與重現誤差邊界，明列合作者負責訓練，論文標為預印本、碩士授位標為待確認。　[檔案、職缺與寫作對照](examples/academic/README.md)

想在本機執行這些範例？查看[本機執行三組範例](examples/README.md#run-case)。想先用獨立的潮汐感測範例快速試用？查看[選用的四卡體驗包](docs/INSTALL.md#kit)。

## 隱私與本機執行

原始資料擷取、一般搜尋與 PDF 排版皆在本機完成。使用線上 AI 助手時，僅你提供的職缺說明與授權查詢回傳的內容會傳送給模型；請先限定可讀資料、另行確認寫入，且不要分享本機預覽連結。

[卡片、證據與自訂範本（進階指南，簡中）](GUIDE.zh-CN.md)

<details>
<summary>技術實作與原始碼</summary>

| 模組 | 運作方式 |
| --- | --- |
| [本機資料庫](src/schema.ts) | `profile.yaml` 存聯絡資料。`raw/` 存原始檔，`cards/` 是帶有 YAML 標頭的 Markdown。`variants/` 依應徵版本分開儲存內容與版面。 [workspace.ts](src/workspace.ts) |
| [匯入與歸屬](src/library.ts) | Library 先預覽 PDF、DOCX，同類型同內容自動去重複用。確認後連結卡片，依標籤瀏覽。新增事實先標為待確認，分清個人與團隊貢獻。 [library-materials.ts](src/library-materials.ts) |
| [搜尋](src/card-index.ts) | 預設以 SQLite 搜尋文字與欄位，不用模型。指定卡片時只為選取的卡片建立記憶體索引。 [search.ts](src/search.ts) |
| [語意搜尋](src/semantic.ts) | 可選用本機 x64 Granite。另備模型與執行環境，設定 `FOLIO_GRANITE_DIR` 並手動啟用。搜尋不會下載模型，無法使用時回到關鍵字結果。 [granite.cjs](plugin/granite.cjs) |
| [依職缺撰寫](src/server.ts) | 桌面助手讀取你提供的職缺說明，透過 MCP stdio 查卡，依授權擷取原文。在對話中起草，另存版本需檔案寫入權限。手動模式由你撰寫。 [raw-extract.ts](src/raw-extract.ts) |
| [查核依據](src/trace.ts) | `trace` 比對卡片、事實識別碼、歸屬與內容指紋，提示來源異動或引用缺漏。改寫是否有據仍須自行查核。 |
| [預覽與修改](src/studio.ts) | 用瀏覽器或支援 MCP Apps 的宿主開啟 Studio。編輯後重新編譯，SVG 預覽與 PDF 共用 Typst 排版原始碼。依實測頁數由你或助手決定刪改。 [typst.ts](src/typst.ts) |
| [接入與匯出](src/onboarding.ts) | `connect` 輸出各宿主設定，`doctor` 檢查環境，也可另建體驗包。缺 Typst 時首次排版可能下載。匯出保存 PDF 與排版原始碼，求職履歷限一頁，學術履歷可多頁。 [export.ts](src/export.ts) |

</details>

<details>
<summary>排版與字型致謝</summary>

- 使用 [Typst](https://typst.app/) 與 [MCP](https://modelcontextprotocol.io/)；排版參考 [Typst-CV-Resume](https://github.com/jxpeng98/Typst-CV-Resume) 與 [RenderCV](https://github.com/rendercv/rendercv)。
- Swiss 英文版式參考了 [ADA Swiss 履歷範本](https://github.com/alfajrd/ada-application-templates) 的頁邊章節網格。感謝 Antigravity 的早期英文排版研究，以及 [Indian Type Foundry](https://github.com/itfoundry/Poppins) 與 Adobe 的字型設計。
- 推薦搭配的開源中／日文字型：[霞鶩文楷（LXGW WenKai）](https://github.com/lxgw/LxgwWenKai)、[霞鶩新晰黑（LXGW Neo XiHei）](https://github.com/lxgw/LxgwNeoXiHei)、[霞鶩新致宋（LXGW Neo ZhiSong）](https://github.com/lxgw/LxgwNeoZhiSong)、[霞鶩 975 黑（LXGW 975 Gothic）](https://github.com/lxgw/Lxgw975Gothic)、[Noto CJK（SC·TC·JP）](https://github.com/notofonts/noto-cjk) 及 [BIZ UD Gothic / Mincho](https://github.com/googlefonts/morisawa-biz-ud-gothic)。
- 推薦搭配的開源西文字型：[Source Sans 3](https://github.com/adobe-fonts/source-sans)、[Source Serif 4](https://github.com/adobe-fonts/source-serif)、[IBM Plex Sans](https://github.com/IBM/plex) 及 [Inter](https://github.com/rsms/inter)。
- 上述皆為可選本機字型，未隨儲存庫、npm 套件或攜帶包分發。

</details>
