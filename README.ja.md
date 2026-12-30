<div align="center">

<img src="docs/images/logo.svg" width="84" height="84" alt="FolioMCP" />

<h1>FolioMCP</h1>

<p><strong>応募先に合わせて AI が下書き。仕上げはあなたの手で。</strong></p>

<p>
  <img src="docs/images/badges/node.svg" height="22" alt="Node.js >= 24" />
  <img src="docs/images/badges/mcp.svg" height="22" alt="MCP stdio &amp; Apps" />
  <img src="docs/images/badges/typst.svg" height="22" alt="Typst Typesetting" />
  <img src="docs/images/badges/local.svg" height="22" alt="Local-first" />
  <img src="docs/images/badges/i18n.svg" height="22" alt="UI: 简 · 繁 · EN · 日本語" />
  <a href="LICENSE"><img src="docs/images/badges/license.svg" height="22" alt="License: Apache-2.0" /></a>
</p>

<p><a href="README.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.en.md">English</a> · 日本語</p>

</div>

学歴や職歴、プロジェクトの記録など、自分に関する資料を何でも FolioMCP のローカルライブラリに入れ、AI アシスタントに募集要項を渡します。AI が経歴を整理し、必要な科目や実績を選んで、原資料にもとづき重要な実績を適切に掘り下げ、優先度の低い内容を絞ってレイアウトを整えます。Studio で内容を確認し、文章・見出し帯・書体・レイアウトを自在に調整して仕上げます。

**自分の資料で始める**　[インストール](docs/INSTALL.md#install) · [AI に任せる](#agent) · [自分で書く](#manual)

![Studio で Elliot の応募書類を編集。左にアウトライン、中央に 1 ページのプレビュー、右に文字設定を表示。](docs/images/studio.ja.png)

## 経歴の整理から応募書類の完成まで

各カードで個人・チーム・プロジェクトの担当と根拠ページを分けて管理し、別の求人に応募するときは同じ資料を再利用して別版を保存できます。原本と旧版はそのまま残ります。Library と Studio は表示言語を共有しており、一度切り替えるだけで 4 言語 UI が同時に切り替わります。

![Folio Library の日本語画面：左で種類や未確認項目を絞り込み、中央でカードを選び、右でチームと個人の実績・参照版・根拠ページを確認。](docs/images/library.ja.png)

<a name="agent"></a>

### デスクトップの AI アシスタントに任せる（おすすめ：プロンプト 1 つで導入から開始まで）

ローカルコマンドと MCP に対応したデスクトップ AI アシスタントを開き、**下のプロンプトをそのまま送るだけ**で導入・保管庫作成・接続から最初の資料登録案内まで進められます（手動での導入方法は[インストール](docs/INSTALL.md#install)をご覧ください）：

> FolioMCP（`@liu423/folio-mcp`）を導入して、職務経歴書づくりを始められるように案内してください：
> 1. Node.js（22.22 以上、24 推奨）を確認し、[ソースからビルド](docs/INSTALL.md#source)してください。以下の `folio-mcp` はリポジトリ直下で `node dist/index.js` に置き換えます。npm 版やポータブル版には新機能が含まれていない場合があります。
> 2. 自分用の保管庫フォルダーを作る場所を尋ね、確認後に `folio-mcp init <フォルダー>` で初期化してください。
> 3. `folio-mcp connect <フォルダー> <ホスト名>` で MCP 設定を生成し、既存設定を上書きせずに内容を見せて承認を得てから接続してください。
> 4. 接続後、Library を開いて最初の手順（経歴資料の PDF / DOCX 登録と募集要項の共有）をわかりやすく案内し、個人とチームの担当を分けた 1 ページの下書きと実測ページ数を提示して、確認後に書き出してください。

別の求人に応募するときは、新しい募集要項と加筆・調整の希望をそのまま伝えるだけです。詳しくは[初期設定と権限の確認](docs/FIRST-DRAFT.md#with-agent)をご覧ください。

### ガイド付きインタビュー

Agent Skills 対応のアシスタントに「`$folio-guided-interview` でプロジェクトの遅延について質問し、調査を省いてここで Markdown にまとめて」と頼みます。単独利用に Vault は不要です。接続後は `folio_interview` で ID を指定して再開し、Library の能力マップで根拠となる事実や経験をたどれます。進捗の保存、事実の変更、指定した原稿の編集、書き出しは個別に承認します。

Studio で一文を選び、インタビューの文脈を送信します。ホストが文脈の更新に対応していない場合はプロンプトをコピーします。

Codex ではローカルサーバーの登録を確認してから `folio-mcp install --workspace <vault_dir>` を実行すると、両方のスキルが入ります。他のホストでは個別に導入します。 [導入](docs/INSTALL.md#guided-interview) · [架空の例](docs/guided-interview-verification.md)

<a name="manual"></a>

### 自分で書く

AI への接続は不要です。Library に PDF または DOCX を取り込み、自分で根拠を確認しながら文章を書き、Studio でレイアウトを整えられます。詳しくは[手動での作成手順](docs/FIRST-DRAFT.md#by-hand)をご覧ください。

### Studio で細部まで調整して仕上げる

原稿の `slug` を指定して `folio_render` を呼ぶよう依頼します。MCP Apps 対応ホストでは Studio が埋め込み表示されます。それ以外ではサーバーの稼働中に同じ端末で `preview_url` を開きます。手動編集や別ウィンドウには `folio-mcp library <vault_dir>` または `folio-mcp studio <vault_dir> <slug>` を実行し、プロセスを起動したままにします。 Studio コマンドに `--json` を付けると URL と接続情報を取得できます。

Swiss 履歴書プリセットで Poppins の組み合わせ、1 ページ用のコンパクトなレイアウト、左サイドバーを試せます。余白の見出し幅やサイドバー専用のフォントと背景を調整できます。

数字や担当範囲を原本と照合し、プレビューやアウトラインから文章の直接編集、順序変更、**見出し帯（セクションバンド）**の切り替え、スタイルや言語別の書体・文字サイズ・段組みまで自在にカスタマイズできます。編集のたびに組版後の実測ページ数が表示され、就職用は 1 ページで PDF 書き出し、研究用 CV は複数ページに対応します。

![Studio の操作アニメーション：2 ページ超過の汎用稿から 1 ページの応募先向け版に切り替えて出力を有効化し、文章の直接編集・見出し帯の追加・書体とスタイルの変更を即時組版。](docs/images/studio-fit.ja.gif)

## AI が応募先に合わせて取捨選択・加筆した例

理工系の例では、データ品質エンジニアの募集に合わせて AI が Elliot の 7 科目から 3 科目を選び、作文指導と試作を省略したうえで、原資料にもとづき**関連性の高い実績を具体的に加筆**（18 件の SQL チェック `checks/activity_quality.sql`、PR の CI 門番、`replay_lab` の異常系テスト、Airflow の役割分担）しました。文字サイズ **10.6 pt** と余白 18.5 mm を保ったまま、実測 2 ページ（+22 pt 超過）の汎用稿が 1 ページ（約 93% 充填）にバランスよく収まっています。

![Elliot の汎用稿と応募先向け版の組版比較：左の 2 ページ超過（出力不可）から、右は同じ文字サイズと余白のまま不要項目を省き重要実績を具体的に書き加えて 1 ページに収まり PDF 出力が可能。](docs/images/before-after.ja.png)

人文系・理工系・博士課程の 3 つの架空ケースで、同じ手順が異なる応募先にどう適応するかを示します。各例には独立した保管庫と作成済みの見本があります：

![3 つの架空ケースの PDF 組版一覧：学芸員補佐（1 ページ）、データ品質エンジニア（1 ページ）、環境 AI 博士課程（2 ページ）。](docs/images/three-resumes.png)

- **人文系 · 学芸員補佐（1 ページ）：** 資料整理と展示文執筆を選び、書店アルバイトを省いて、**所蔵品 32 件**の照合手順・根拠記録・展示解説 2 案の分担と編目スキルを具体的に記載。　[経歴・要項・書き換え比較](examples/arts/README.md)
- **理工系 · データ品質エンジニア（1 ページ）：** 7 科目から 3 科目を選び、作文指導と試作を省いて SQL チェック・PR CI・イベントリプレイの詳細を原資料から拡充し、**10.6 pt** のまま 1 ページに最適化。　[経歴・要項・書き換え比較](examples/engineering/README.md)
- **研究職・進学 · 環境分野のマルチモーダル AI 博士課程（2 ページ）：** 学部と修士を含む 2 ページの CV にまとめ、**4,800 組・6 ベースライン共通の評価設計**、二重アノテーションと再現誤差を詳述。学習は共同研究者、論文はプレプリント、修士号授与は未確認と明記。　[経歴・要項・書き換え比較](examples/academic/README.md)

手元で再現するには[3 つの例をローカルで実行](examples/README.md#run-case)をご覧ください。潮汐センサーの架空資料で試すには[任意の四枚カード体験キット](docs/INSTALL.md#kit)も利用できます。

## プライバシーとローカル実行

原文抽出、通常の検索、PDF 組版はすべて手元で行います。オンラインの AI アシスタントを使う場合、共有した募集要項や許可した検索結果のみがモデルに送られます。読み取り対象を限定し、ファイル書き込みは別途許可したうえで、ローカルリンクは共有しないでください。

[カード・根拠・カスタムテンプレート（詳細ガイド・簡体字中国語）](GUIDE.zh-CN.md)

<details>
<summary>技術的な仕組みとソースコード</summary>

| 機能 | 実装 |
| --- | --- |
| [ローカル保管庫](src/schema.ts) | 連絡先は `profile.yaml`、原本は `raw/`、YAML ヘッダー付きの Markdown は `cards/` に保存。`variants/` で応募先ごとに本文とレイアウトを分けます。 [workspace.ts](src/workspace.ts) |
| [取り込みと帰属](src/library.ts) | Library で PDF や DOCX をプレビューし、同形式・同内容のファイルを自動重複排除して再利用します。確認後にカードと関連付け、タグで閲覧。新しい記録は本人とチームなどを区別し、未確認として追加します。 [library-materials.ts](src/library-materials.ts) |
| [検索](src/card-index.ts) | 通常はモデルを使わず SQLite で単語や項目を検索。カード指定時は指定分のみメモリー上に索引を作ります。 [search.ts](src/search.ts) |
| [意味検索](src/semantic.ts) | 任意の Granite はローカルの x64 で動作。モデルと実行環境を別途用意し `FOLIO_GRANITE_DIR` を設定して有効にします。検索時のモデル取得はなく、使えない場合は語句検索に戻ります。 [granite.cjs](plugin/granite.cjs) |
| [執筆](src/server.ts) | デスクトップのエージェントが提供された募集要項を読み、MCP stdio でカードを検索し、許可された原文を抽出します。下書きは会話内で作り、保存にはファイルの書き込み権限が必要です。手動の場合は自分で執筆します。 [raw-extract.ts](src/raw-extract.ts) |
| [根拠の確認](src/trace.ts) | `trace` はカードと記録の ID、帰属、内容フィンガープリントを照合し、原資料の変更や参照漏れを示します。文面の妥当性は原本と照合してください。 |
| [プレビュー](src/studio.ts) | ブラウザーまたは MCP Apps 対応ホストで Studio を開きます。編集後に再コンパイルし、SVG と PDF は同じ Typst ソースを使用。実測ページ数をもとに本人や助手が修正します。 [typst.ts](src/typst.ts) |
| [接続と出力](src/onboarding.ts) | `connect` でホスト設定を出力し、`doctor` で環境を確認します。任意で体験キットも構築できます。初回の組版で Typst がなければ取得する場合があります。出力は PDF と組版ソースを保存し、就職用は 1 ページ、学術用 CV は複数ページに対応します。 [export.ts](src/export.ts) |

</details>

<details>
<summary>組版とフォントについて</summary>

- [Typst](https://typst.app/) と [MCP](https://modelcontextprotocol.io/) を使用しています。[Typst-CV-Resume](https://github.com/jxpeng98/Typst-CV-Resume) と [RenderCV](https://github.com/rendercv/rendercv) のレイアウトを参考にしました。
- Swiss レイアウトは [ADA Swiss 履歴書テンプレート](https://github.com/alfajrd/ada-application-templates) の余白見出しを参考にしました。初期の英語組版調査を行った Antigravity と、書体を制作した [Indian Type Foundry](https://github.com/itfoundry/Poppins) および Adobe に感謝します。
- おすすめのオープンソース和文・中文フォント：[BIZ UD Gothic / Mincho](https://github.com/googlefonts/morisawa-biz-ud-gothic)、[Noto CJK（JP·SC·TC）](https://github.com/notofonts/noto-cjk)、[LXGW WenKai](https://github.com/lxgw/LxgwWenKai)、[LXGW Neo XiHei](https://github.com/lxgw/LxgwNeoXiHei)、[LXGW Neo ZhiSong](https://github.com/lxgw/LxgwNeoZhiSong)、[LXGW 975 Gothic](https://github.com/lxgw/Lxgw975Gothic)。
- おすすめのオープンソース欧文フォント：[Source Sans 3](https://github.com/adobe-fonts/source-sans)、[Source Serif 4](https://github.com/adobe-fonts/source-serif)、[IBM Plex Sans](https://github.com/IBM/plex)、[Inter](https://github.com/rsms/inter)。
- いずれも任意でローカル導入するフォントであり、リポジトリ・npm パッケージ・ポータブル版には同梱していません。

</details>
