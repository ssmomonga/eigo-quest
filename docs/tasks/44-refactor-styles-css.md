# Task #44: リファクタリング：`styles.css` の重複・未使用・末尾上書きルールの整理

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 機能追加の積み重ねにより **3,977 行（508 ルール・22 `@keyframes`・12 `@media` ブロック）** まで肥大化している `styles.css` について、実コード全行を `index.html`・全 `js/*.js`・`data/*.js`・`css/battle-record.css`・`css/theme-dark.css`・`test/*` と突合した調査結果に基づき、以下を一括整理する。
  1. **重複セレクタ・末尾上書き・シャドーイング・無効プロパティの統合／除去**
  2. **静的確認により全ファイル参照ゼロと確定した旧仕様の未使用ルールのみの安全な削除**（疑わしいものは保守的維持）
  3. **散在した 12 個の `@media` ブロックを責務別・ブレークポイント降順（広い画面 → 狭い画面）に再編**
  4. **`styles.css` を維持したまま（既存ファイル削除なし）、画面・機能別の 4 新設 CSS ファイル（`css/screens.css`, `css/quiz.css`, `css/effects.css`, `css/modals.css`）へ分割し、全 CSS ファイルを約 240〜1,050 行規模の単一責務へ収束させる**
- **完全な見た目・振る舞い不変（Pure Refactoring）＆ 後方互換 100%**：
  - 仕様変更・新機能追加・デザイン変更・色変更・余白変更・文言変更・DOM 構造／ID／クラス名変更・JS ロジック変更・`localStorage` / Cloud Firestore 変更は一切行わない。
  - **退行ゼロを必須保証する全マトリクス**：
    - **テーマ**：ライトモード／ダークモード（`system` / `light` / `dark`）双方で全画面・全状態（街・クイズ・結果・戦績 4 タブ・ヘルプ／クラウド同期 3 モーダル・全トースト／オーバーレイ・ピンチ演出）の見た目が同一であること。
    - **レスポンシブ幅**：`375px`（スマホ）／`768px`（タブレット）／`1280px`（PC）のすべてで横スクロールなし（`scrollWidth <= clientWidth`）・レイアウト崩れなし・セーフエリア（`env(safe-area-inset-bottom)`）維持。
    - **印刷（`@media print`）**：ダークモード選択中でもライト配色出力、かつ HP 3 以下ピンチ演出（`.low-hp-vignette`, `.low-hp-badge`）が非表示であること。
    - **モーション軽減（`@media (prefers-reduced-motion: reduce)`）**：HP 1 ハート鼓動・敵モンスター 4 種アニメ・HP 1 ビネット鼓動（静的ビネット＋バッジは維持）・戦績タブ／テーマ切替のトランジション停止が維持されること。
    - **アクセシビリティ＆操作性**：WCAG AA 4.5:1 以上のコントラスト（ライト／ダーク両テーマ）、主要ボタンのタップ領域 44px 以上（`#theme-toggle-btn`, `#records-open-btn`, `#help-open-btn`, `#quiz-records-btn`, `#quiz-flag-btn-1..3`, `#quiz-next-btn.is-revive-next`, `#cloud-sync-settings-btn`, `#player-name-input` 等）、アイテム開閉・使用ボタン 54px 以上（#27）、文字入力欄 `font-size: max(1rem, 16px)`（iOS 自動ズーム防止）、フォーカスリング（`:focus-visible`）が完全維持されること。
  - 既存の `css/battle-record.css`（1,021 行）および `css/theme-dark.css`（737 行）は **無変更** とし、カスケード退行リスクをゼロに抑える。

### 実コード精査結果（現 `styles.css` 全 3,977 行）
#### 1. 重複セレクタ・末尾上書き・無効プロパティの整理対象
| 区分 | セレクタ / 箇所（現 `styles.css`） | 現状の問題 | 整理方針（見た目 100% 不変） |
|---|---|---|---|
| 末尾上書き統合 | `.main-content`（L227 / L2588） | L227 の `padding-bottom: 56px` を L2588 で `calc(32px + env(safe-area-inset-bottom, 0px))` へ上書き | ベース定義（`styles.css`）へ `padding-bottom: calc(32px + env(safe-area-inset-bottom, 0px))` を直接統合（`@media (max-width: 600px)` はそのまま維持） |
| 末尾上書き統合 | `.typing-input`（L1136 / L2592） | L1136 の `font-size: 1.05rem` を L2592 で `font-size: max(1rem, 16px)` へ上書き | ベース定義（`css/quiz.css`）へ `font-size: max(1rem, 16px)` を直接統合（実質有効値を保持） |
| 末尾上書き・シャドーイング解消 | `.player-name-form`（L3292 / L3324 `@media 600px` / L3800） | L3800（Task #34 縦積み化）が L3292・L3324 の `width: 100%` 等を全幅で上書き | L3800 の実効スタイル（＋継承されていた `flex-wrap: wrap` の要否確認、縦積み column 構造）を 1 ブロックへ統合し、冗長な L3324 を除去（`css/screens.css`） |
| **最重要シャドーイング罠解消** | `.player-name-input`（L3299 / L3328 `@media 600px` / L3821） | **L3821（ルート・詳細度 `0,1,0`）が L3328（`@media 600px`・詳細度 `0,1,0`）より後ろにあるため、375px でも L3328 の `flex: 1; width: auto` は無効化され、L3821 の `flex: 1 1 150px; width: 100%` が勝っている** | L3299 の有効プロパティ（`padding`, `border-radius`, `border`, `background`, `font-weight`）＋ L3821 の全プロパティを 1 ブロックへ統合し、**死んでいた L3328（`@media 600px`）を削除**する（`@media` 再配置時に L3328 が復活して 375px 挙動が変わる事故を防止） |
| 完全重複削除 | `.quiz-timer-wrap`（L2884） vs `.quiz-card .quiz-timer-wrap`（L3483） | どちらも `margin-bottom: 12px;` のみの完全重複 | `.quiz-timer-wrap` 1 箇所へ統合（`css/quiz.css`） |
| 無効プロパティ除去 | `.result-list, .records-list`（L1334） | `divide-y: 1px solid var(--border-subtle);` は標準 CSS に存在しない無効プロパティ（行区切りは `.record-row` の `border-bottom` が担当） | `divide-y` 行を削除（ブラウザ解釈・見た目ともに完全不変） |
| 意図的分離の維持 | `button`（L81 / L88）、`.records-trigger-btn`（L2800 / L2811） | 共通宣言と固有差分を意図的に分離 | 役割・順序を維持して整理 |
| 散在 `@media` 再編 | 計 12 ブロック（`600px` が 3 箇所、`480px` が 2 箇所、`prefers-reduced-motion` が 2 箇所に分散、幅順も逆転） | 同一ブレークポイントが離れた位置に散在し保守性が低い | 各分割 CSS ファイル末尾にブレークポイント **降順**（`900px` → `760px` → `680px` → `600px` → `480px` → `420px`）で集約し、続けて `prefers-reduced-motion`・`print` を配置 |

#### 2. 未使用ルールの削除方針（厳格な静的確認＋保守的維持）
- **削除許可基準**：`index.html`・全 `js/*.js`（テンプレートリテラルによる動的クラス生成を含む）・`data/*.js`・`css/battle-record.css`・`css/theme-dark.css`・`test/*`・`scripts/*` の **いずれからも参照されていないことが静的確認できたルールのみ** 削除する。少しでも動的参照・テスト参照・他 CSS 参照の可能性があるルールは **保守的に維持** する。
- **削除対象（全ファイル参照ゼロ確定：計 21 ブロック・約 336 行）**：
  1. **Task #1 廃止：旧ヘッダー・ナビ**（L120–222, L1600–1606）：`.header-inner`, `.brand`, `.brand-mark`, `.brand-text`, `.brand-name`, `.brand-sub`, `.header-actions`, `.main-nav`, `.nav-tab`（`:hover` / `.is-active` 含む）, `.nav-badge`（※ `.site-header` は `css/theme-dark.css` に参照があるため **削除対象外・保守的維持**）。
  2. **Task #1 廃止：旧トップ説明・試験データ注記**（L248–250, L266–287）：`.hero-intro`, `.sample-notice`, `.sample-notice-tag`。
  3. **Task #1 / #4 廃止：旧補助 UI**（L428–430, L562–570, L859–866, L980–984, L1155–1171, L2169–2172, L2324–2328）：`.text-btn-muted`, `.limit-row`, `.meta-pill`, `.history-label`, `.typing-helpers`, `.typing-hint-box`, `.typing-hint-note`, `.item-use-desc`。
  4. **Task #39 置換済み：旧 1 段階フラグボタン**（L938–972, L2864–2881）：`.flag-btn`（`:hover` / `:active` / `.is-flagged` / `.is-icon-only` 含む）, `.flag-btn-sm`（※ 現行は `.flag-level-btn`、ID `#quiz-flag-btn-1..3` とは別物）。
  5. **Task #19 移設済み：旧街画面レベルカード下段＆旧 HP テキスト**（L1795–1813, L1969–1973, L2017–2022, L2067–2072）：`.level-card-sub`（重複 2 箇所とも）, `.level-total-exp`, `.level-next-text`, `.hp-label`, `.hp-text`（※ 戦績画面は `.br-status-hp-label` / `.br-status-hp-text` を使用）。
  6. **Task #5 置換済み：旧 Task #13 ボスステージ**（L2950–2985, L3005–3010, L3024–3029, L3256–3268）：`.quiz-boss-stage`（`.is-defeated` / `.is-attacking` 含む）, `.quiz-boss-graphic`（`svg` 含む）, `.quiz-boss-info`, `.quiz-boss-name`。
     - ⚠️ **絶対削除禁止（同ブロック近傍の現行使用資産）**：`.quiz-boss-badge`（`index.html` `#quiz-enemy-badge` で使用中）、`@keyframes bossFloat` / `bossDefeat` / `bossAttack`（現行 `.quiz-enemy-art` で使用中）、`@keyframes bossAppearPop`（`.boss-appear-card`・`.revive-card` で共用中）。
- **保守的維持（削除禁止・理由明記）**：
  - `.status-pill.is-learning` / `.status-pill.is-unattempted`：`js/screens-ui.js` のテンプレートリテラル ``status-pill is-${stats.status}`` で動的生成（実稼働中）。
  - `.item-use-btn.is-rarity-uncommon:not(:disabled)` / `.item-use-btn.is-rarity-rare:not(:disabled)`：`js/quiz-ui.js` の ``item-use-btn is-rarity-${def.rarity}`` で動的生成（実稼働中）＋ `css/theme-dark.css` 参照あり。
  - `.setup-item-strip` / `.setup-item-chip`（`.is-empty` / `.is-rare` / `.is-uncommon`）：`js/screens-ui.js` `renderSetupItemStrip()` および `css/theme-dark.css`・`test/test-unit.mjs` に参照あり。
  - `.site-header`：`css/theme-dark.css`（L68, L647）に参照あり（孤立参照を作らないため維持）。
  - `.quiz-instruction` / `.hint-flash-sec`：`js/quiz-ui.js`・`js/effects-ui.js`・`test/test-unit.mjs` にレガシー要素参照あり。
  - `:root` 全 32 CSS カスタムプロパティ（`--bg-hover`, `--accent-hover` 含む）：デザインシステム正本・他 CSS（`battle-record.css` / `theme-dark.css`）互換のため全件無変更維持。
  - 既存の `.btn-secondary`（`index.html` L1065, L1107 にクラス記載あるが現行 CSS ルール未定義）：見た目不変のため新規スタイルを追加しない。

### CSS 分割・整理構成（既存ファイル削除なし・計 7 ファイル）
`styles.css` 単体へ残すと整理後でも約 3,600 行の巨大ファイルが残るため、既存の `css/battle-record.css`（1,021 行）・`css/theme-dark.css`（737 行）および Task #43 の JS モジュール構成（`screens-ui.js` / `quiz-ui.js` / `effects-ui.js` / `cloud-sync-ui.js`）と対称になる **既存 `styles.css`＋新設 4 CSS＋既存 2 CSS（計 7 ファイル）** 構成を採用する。全ファイルを約 240〜1,050 行の適切な見通しに収束させる。

| 読込順 | ファイルパス | 区分 | 担当責務・収録セレクタ・`@keyframes`・`@media` | 予想行数 |
|---:|---|---|---|---:|
| **1** | **`./styles.css`** | 既存スリム化 | **デザインシステム基底＆全画面共有部品**<br>• `:root` 全 32 CSS 変数（無変更）、リセット、`[hidden]`、`html`/`body`、`:focus-visible`、`.container`、`.main-content`（L2588 統合済み）、`.view`＋`@keyframes fadeSlideIn`、`.site-header`（保守的維持）<br>• 共通パネル＆見出し（`.page-title`, `.page-lead`, `.panel*`）、ボタン全種（`.btn*`, `.btn-danger-ghost`, `.text-btn`, `.icon-btn`）、チップ（`.chip*`）、タグ（`.tag*`）<br>• 複数画面共有部品：`.level-pill`, `.exp-bar-*`, `.hp-gauge-wrap`, `.hp-hearts*`, `.hp-heart*`＋`@keyframes hpPulse`, `.history-strip`, `.h-dot`, `.flag-group`, `.flag-level-btn*`（Task #39）<br>• フッター（`.site-footer`, `.footer-inner`）<br>• 該当 `@media`（`760px` → `600px` → `420px`）＆ `prefers-reduced-motion`（ハート鼓動） | **約 520〜620 行** |
| **2** | **`./css/screens.css`** | **新設** | **街画面（`#view-setup`）・結果画面（`#view-result`）・戦績タブ④問題一覧（`#br-panel-questions`）**<br>• 街画面上部（`.setup-top-actions*`, `.records-trigger-btn`, `.help-trigger-btn`, `.cloud-sync-controls/status/auth-btn/settings-btn`, `.autosave-banner*`）<br>• レベルカード＆主人公名（`.level-card`, `.level-card-top`, `.level-badge-group`, `.level-title-text`, `.level-card-compact*`, `.player-name-*`［Task #34 統合・シャドーイング解消済み］, `.setup-item-strip/chip*`［保守的維持］）<br>• モード・選択カード（`.mode-grid`, `.control-*`, `.segmented*` → `.select-card*` → `.flag-filter-*` 順序厳守）, `.chapter-*`, `.mini-bar*`, `.pattern-*`, `.launch-bar*`<br>• 結果画面＆問題一覧（`.result-*`, `.record-*`［無効 `divide-y` 除去］, `.status-pill*`, `.session-mark*`, `.records-*`, `.stats-strip`, `.stat-card*`, `.filters-bar`, `.filter-*`, `.select-input`, `.empty-state`）<br>• 該当 `@media`（`900px` → `760px` → `680px` → `600px` → `480px` → `420px` 降順統合） | **約 900〜1,000 行** |
| **3** | **`./css/quiz.css`** | **新設** | **クイズ画面（`#view-quiz`）5 段構成・タイマー・差分下線・KO 復活ボタン・アイテムドロップダウン**<br>• ① ダンジョンヘッダー＆進捗（`.quiz-dungeon-header`, `.quiz-topbar`, `.quiz-dungeon-pill`, `.quiz-progress-meta`, `.quiz-records-btn`［#37］, `.sound-toggle-btn`, `.quiz-counter`, `.progress-track/fill`）<br>• ② ステータスバー＆バフ（`.quiz-status-bar`, `.quiz-status-left`, `.level-pill-sm`, `.quiz-player-name`, `.quiz-level-title`, `.quiz-active-buffs`, `.buff-pill*`＋`@keyframes buffPulse`）<br>• ③ 敵・ボスステージ＆ボス HP ゲージ（`.quiz-enemy-stage*`, `.quiz-boss-badge`, `.quiz-enemy-name`, `.quiz-boss-hp-*`, `.quiz-enemy-art*`＋`@keyframes bossFloat`, `bossHit`, `bossDefeat`, `bossAttack`）<br>• ④ 問題カード＆タイマー＆解答＆フィードバック（`.quiz-card`, `.quiz-card.is-boss-battle`, `.quiz-timer-*`［重複統合］＋`@keyframes timerDangerPulse`, `.quiz-card-meta`, `.quiz-tags`, `.quiz-meta-right`, `.quiz-history-box`, `.quiz-prompt*`, `.quiz-instruction`［保守的維持］, `.choices-grid`, `.choice-btn*`, `.choice-diff`［#36］, `.choice-btn.is-flash-eliminated`, `.typing-form/input-wrap/input`［L2592 統合］, `.feedback-panel*`, `#quiz-next-btn.is-revive-next`［#38］）<br>• ⑤ バトルアイテムプルダウン（`#27` 拡大仕様：`.quiz-item-*`, `.item-use-*`, `.item-stock-badge`）<br>• 該当 `@media`（`760px` → `600px` → `480px` 降順統合）＆ `prefers-reduced-motion`（敵アニメ 4 種） | **約 950〜1,050 行** |
| **4** | **`./css/effects.css`** | **新設** | **バトル演出・トースト・オーバーレイ・HP 3 以下ピンチ演出**<br>• 判定オーバーレイ＆カード演出（`.judge-overlay*`, `.judge-stack`, `.judge-mark*`, `.judge-exp-badge*`［`has-bonus` / `is-damage` / `is-blocked` 統合］＋`@keyframes judgeOverlayAnim`, `.quiz-card.is-shaking`, `.quiz-card.is-correct-pop`＋`@keyframes quizShake`, `quizCorrectPop`）<br>• レベルアップ・グリモワヒント・ドロップ・レアフラッシュ・エフェクトトースト（`.levelup-*`, `.hint-flash-*`［`.hint-flash-sec` 保守的維持］, `.drop-toast*`, `.rare-flash-overlay*`, `.effect-toast`＋各 `@keyframes` 6 種）<br>• ボス出現＆HP 0 復活オーバーレイ（`.boss-appear-*`, `.revive-*`＋`@keyframes bossAppearPop`［両者共用］, `bossAppearFade`, `reviveBackdropIn`, `reviveFlashAnim`）<br>• HP 3 以下ピンチ演出（`#40`：`.low-hp-vignette` → `.is-warn` → `.is-critical` → `.is-ko` 順序厳守＋`@keyframes lowHpVignettePulse`, `.low-hp-badge*`）<br>• 該当 `@media (max-width: 600px)`・`@media (prefers-reduced-motion: reduce)`・`@media print`（ピンチ演出非表示） | **約 500〜580 行** |
| **5** | **`./css/modals.css`** | **新設** | **モーダルダイアログ共通＆ヘルプ／クラウド同期系モーダル**<br>• 共通モーダル＆ヘルプ（`#3`：`.help-modal-backdrop`, `.help-modal-panel`, `.help-modal-header`, `.help-modal-title`, `.help-modal-body`, `.help-section*`, `.help-note`）<br>• クラウド競合解消・同期設定・主人公名重複リネームモーダル（`#28` / `#34`：`.cloud-conflict-*`, `.cloud-settings-*`, `.cloud-rename-*`）<br>• 該当 `@media (max-width: 480px)`（`.cloud-conflict-grid`） | **約 240〜300 行** |
| **6** | **`./css/battle-record.css`** | 既存無変更 | 戦績画面 4 タブ・カレンダー・ランキング・図鑑（`#19` / `#33` / `#37`） | 1,021 行 |
| **7** | **`./css/theme-dark.css`** | 既存無変更 | ダークモード全上書き・テーマ切替ボタン・`@media print` ライト強制・`prefers-reduced-motion`（**必ず最後尾**） | 737 行 |

### UI / 演出 / データ保存
- **`index.html` の `<head>` 読み込み順（すべて `./` 相対パス統一）**：
  - `./js/theme-init.js`（FOUC 防止）より後ろ、かつ `./css/battle-record.css` および `./css/theme-dark.css` より前に以下を配置する（既存の `href="styles.css"` も `./styles.css` へ統一し相対パス規約に完全準拠させる）：
    ```html
    <link rel="stylesheet" href="./styles.css" />
    <link rel="stylesheet" href="./css/screens.css" />
    <link rel="stylesheet" href="./css/quiz.css" />
    <link rel="stylesheet" href="./css/effects.css" />
    <link rel="stylesheet" href="./css/modals.css" />
    <link rel="stylesheet" href="./css/battle-record.css" />
    <link rel="stylesheet" href="./css/theme-dark.css" />
    ```
  - HTML の DOM 構造・要素 ID・クラス属性・`aria-*` 属性・文言・`<script>` 順序は一切変更しない。
- **PWA キャッシュ（`sw.js`）**：
  - `PRECACHE_ASSETS` の `'./styles.css'` 直後（`'./css/battle-record.css'` の前）へ新設 4 ファイル（`'./css/screens.css'`, `'./css/quiz.css'`, `'./css/effects.css'`, `'./css/modals.css'`）を追加する（計 28 → 32 件）。
  - `CACHE_NAME` を `'eigo-quest-v33'` → `'eigo-quest-v34'` へバンプする。
- **データ保存・JS・Firebase・プライバシー**：
  - `localStorage` 全 11 キー、Cloud Firestore、`firestore.rules`、全 `js/*.js`、全 `data/*.js` は一切変更しない。外部リソース・トラッキング・個人情報収集は一切追加しない。

### エッジケース・制約（カスケード＆詳細度 厳密保全ルール）
分割・統合によって 1px でも見た目がズレないよう、以下のカスケード・詳細度・重ね合わせ順序を **必須不変条件** として固定する。

1. **同一要素に複数クラスが付与される箇所の順序・詳細度保全**：
   - `.btn` / `.btn-sm` / `.btn-ghost` / `.btn-outline`（`styles.css`）→ 画面別ボタン修飾子（`css/screens.css` の `.records-trigger-btn` / `.help-trigger-btn` / `.cloud-auth-btn` / `.cloud-sync-settings-btn`、`css/quiz.css` の `.quiz-records-btn` / `.sound-toggle-btn` / `.quiz-item-toggle-btn`［#27 54px］、`css/modals.css` の `.cloud-*-actions .btn`、`css/battle-record.css` の `.br-*`、`css/theme-dark.css` の `.theme-toggle-btn`）の読み込み順を厳守し、既存の `:hover:not(:disabled)` 等の詳細度も一切変更しない。
   - `.segmented-btn` → `.select-card` → `.flag-filter-card`（すべて `css/screens.css` 内）：`#input-choice-btn` / `#input-typing-btn` は `class="segmented-btn select-card is-selected"` を持つため、**`.select-card` は必ず `.segmented-btn` より後ろ**、**`.flag-filter-card` は必ず `.select-card` より後ろ**に配置する。
   - `.level-card` → `.level-card-compact` および `.level-card-compact .level-card-top`（`css/screens.css`）：`#setup-level-card` では `<= 600px` でも `.level-card-compact .level-card-top`（詳細度 `0,2,0`）の `align-items: center` が `.level-card-top`（詳細度 `0,1,0`）の `align-items: flex-start` に勝つ構造を保持する。
   - `.records-trigger-btn, .help-trigger-btn` → `.records-trigger-btn`（`css/screens.css`）：共通定義の後に `.records-trigger-btn` の固有色上書きを配置する。
   - `.player-name-*`（`css/screens.css`）→ `#player-name-rename-modal`（`css/modals.css`）：重複リネームモーダルが `.player-name-input` / `.player-name-notice` / `.player-name-error` を再利用するため、`css/screens.css` は必ず `css/modals.css` より前に読み込む。
   - `.help-modal-panel` → `.cloud-conflict-card` / `.cloud-settings-card` / `.cloud-rename-card`（すべて `css/modals.css` 内）：モーダル幅上書きのため、共通 `.help-modal-*` をクラウドモーダルより前に配置する。
   - `.level-pill`（`styles.css`）→ `.level-pill-sm`（`css/quiz.css`）：クイズ画面ステータスバーの小型ピル上書きを維持する。
   - `.quiz-topbar` / `.progress-track` → `.quiz-dungeon-header .quiz-topbar` / `.quiz-dungeon-header .progress-track`（`css/quiz.css`）、および `.quiz-boss-badge` → `.quiz-enemy-stage .quiz-boss-badge`（`css/quiz.css`）の順序を維持する。
   - `.feedback-value` → `.feedback-value.is-strong` / `.feedback-muted`（`css/quiz.css`）の順序を維持する。
   - `.low-hp-vignette` → `.is-warn` → `.is-critical` → `.is-ko` → `@media (prefers-reduced-motion: reduce)`（すべて `css/effects.css` 内）：KO 解説閲覧中は `.is-critical` と `.is-ko` が同時付与されるため、**`.is-ko`（`animation: none; opacity: 1;`）は必ず `.is-critical` より後ろ**に配置する。
2. **タスク別上書き（#27, #35, #36, #37, #38, #39, #40）の勝敗保全**：
   - `#27`：`.quiz-item-toggle-btn`（`min-height: 54px; min-width: 112px;`）および `.item-use-btn`（`width: 100%; min-height: 54px;`）が `.btn-outline.btn-sm` に勝つこと。
   - `#35`：`css/theme-dark.css` が全 CSS の **最後尾** に読み込まれ、ダーク配色・`<= 480px` 上部ボタンパディング・`@media print` ライト強制がすべて勝つこと。
   - `#36`：`.choice-diff` および `.choice-btn.is-correct/is-wrong/is-dimmed .choice-diff` の下線色（ライト／ダーク）が維持されること。
   - `#37`：`.quiz-records-btn`（`min-width: 44px; min-height: 44px;`）が `.btn-ghost.btn-sm` に勝つこと。
   - `#38`：`#quiz-next-btn.is-revive-next`（`min-height: 44px; white-space: nowrap; padding: 10px 18px;`）が `css/quiz.css` で維持されること。
   - `#39`：`.flag-level-btn`（`.is-icon-only` 44px / `.flag-level-btn-sm` / `.is-level-1..3.is-active`）および `.flag-filter-card.is-flag-level-0..3` がライト・ダーク双方で 4.5:1 以上の視認性を維持すること。
   - `#40`：`.low-hp-vignette`（`z-index: 30; pointer-events: none;`）および `.low-hp-badge` の 3 段階＋KO 状態、`prefers-reduced-motion`、`@media print` 非表示が維持されること。
3. **`z-index` 積層順の完全不変**：
   - `.revive-card`(1) < `.launch-bar`(20) < `.low-hp-vignette`(30) < `.site-header`(40) < `.quiz-item-dropdown`(45) < `.judge-overlay`(100) < `.levelup-toast`(110) < `.rare-flash-overlay`(115) < `.effect-toast`(116) < `.hint-flash-popup`(118) < `.drop-toast`(120) < `.boss-appear-overlay`(140) < `.help-modal-backdrop`(145) < `.revive-overlay`(150) を 1 つも変更しない。
4. **`@media` ブレークポイント降順・`@keyframes` 配置**：
   - 各ファイル内の `max-width` メディアクエリは必ず **降順**（`900px` → `760px` → `680px` → `600px` → `480px` → `420px`）で配置し、狭い幅の指定が広い幅の指定に上書きされる事故を防ぐ。
   - 22 個の `@keyframes` はすべて維持し、複数ファイルで共用する `fadeSlideIn` は最上位 `styles.css`、他 21 個は利用側ファイル内に配置する。
5. **ファイル削除なし・ゼロビルド維持**：
   - 既存ファイル（`styles.css`, `css/battle-record.css`, `css/theme-dark.css`）は一切削除しない。CSS プリプロセッサ・ビルドツール・外部 CDN は一切導入しない。
6. **Step 5 同期メモ**：
   - PR 作成時（Step 5）に `.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ新設 4 ファイル（`css/screens.css`, `css/quiz.css`, `css/effects.css`, `css/modals.css`）を追記同期する。

### 確認・承認メモ
- **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動により Step 1 仕様承認を事前付与済み（2026-12-24）。
- **停止条件確認結果**：既存ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／重大な解釈分岐なし。
- **主な整理・分割判断**：
  1. 重複・未使用ルール約 376 行を整理しても単一 `styles.css` は約 3,600 行が残るため、既存 `css/battle-record.css`・`css/theme-dark.css` および Task #43 JS 分割と対称な **既存 `styles.css`（基底・共有 ~580 行）＋新設 4 ファイル（`css/screens.css` ~950 行 / `css/quiz.css` ~1,000 行 / `css/effects.css` ~540 行 / `css/modals.css` ~270 行）** 構成を採用した。
  2. 実コード突合により発見した **`.player-name-input` のシャドーイング罠（L3328 `@media 600px` が末尾 L3821 に完全上書きされていた事実）** を仕様に明文化し、`@media` 再編時の 375px 退行を未然防止した。
  3. 動的テンプレートリテラル参照（`.status-pill.is-learning/is-unattempted`・`.item-use-btn.is-rarity-uncommon/rare`）および他ファイル参照（`.site-header`, `.setup-item-strip/chip`, `.quiz-instruction`, `.hint-flash-sec`）を精査して削除対象から除外し、全ファイル参照ゼロ確定の 21 ブロック（約 336 行）＋無効 `divide-y` 1 件のみを安全に除去対象とした。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **修正（既存ファイル）**：
  - `styles.css`（全 3,977 行 → 基底・共有部品のみ **約 580〜620 行** へスリム化・整理）
  - `index.html`（`<head>` 内の `<link rel="stylesheet">` を `./` 相対パス統一＆全 7 CSS 順序指定のみ変更。DOM 構造・ID・クラス・`<script>`・文言は一切無変更）
  - `sw.js`（`PRECACHE_ASSETS` に新設 4 CSS 追加［28 → 32 件］、`CACHE_NAME` を `'eigo-quest-v33'` → `'eigo-quest-v34'` へバンプ）
  - `test/check-static.mjs`（Task #44 回帰チェック追記：全 7 CSS 実在／読み込み順・`theme-dark.css` 最後尾／`sw.js` プリキャッシュ登録／基本構文＆`divide-y` 再混入防止／`@media max-width` 降順チェック）
- **新規作成（4 ファイル）**：
  - `css/screens.css`（街画面・結果画面・戦績タブ④問題一覧：**約 1,020〜1,080 行**）
  - `css/quiz.css`（クイズ画面 5 段構成・タイマー・差分下線・KO 復活ボタン・アイテムプルダウン：**約 940〜990 行**）
  - `css/effects.css`（判定・カードアニメ・トースト・オーバーレイ・HP 3 以下ピンチ演出：**約 680〜720 行**）
  - `css/modals.css`（ヘルプモーダル＆クラウド同期・重複名前変更モーダル：**約 250〜280 行**）
- **無変更（完全据え置き）**：
  - `css/battle-record.css`（1,021 行）、`css/theme-dark.css`（737 行）、全 `js/*.js`、全 `data/*.js`、`firestore.rules`、`manifest.webmanifest`、`test/test-unit.mjs`、`test/test-e2e.py`、`scripts/*`
- **削除ファイル**：**0 件**（既存ファイルは一切削除しない。ファイル削除なしのため追加の削除承認不要）

---

### 詳細設計

#### 1. 全 3,977 行（482 トップレベルブロック）の行番号ベース厳密マッピング
現行 `styles.css`（L1〜L3977、482 トップレベルブロック、12 `@media`、22 `@keyframes`）の全範囲を **漏れ 0 件・重複 0 件** で以下へ振り分ける。

##### (A) ファイル別セクション構成 ＆ 元行番号マッピング表

| 読込順 | 出力ファイル（予想行数） | セクション構成（ファイル内の配置順） | 元 `styles.css` 行番号・収録要素 |
|---:|---|---|---|
| **1** | **`./styles.css`**<br>（約 580〜620 行） | 1. `:root` デザインシステム（全 32 CSS 変数・完全無変更）<br>2. リセット・`[hidden]`・`html`/`body`・`button/input/select`・`:focus-visible`・`.container`・`.site-header`（保守的維持）<br>3. `.main-content`（**統合**）・`.view`＋`@keyframes fadeSlideIn`・`.page-title`・`.page-lead`・`.panel*`<br>4. 共通ボタン＆チップ（`.btn*` → `.btn-danger-outline*` → **`.btn-danger-ghost*`** → `.text-btn*` → `.icon-btn*` → `.chip*`）<br>5. 共有タグ・履歴・Lv/EXP・HP ハート・3 段階フラグ（`.tag*`・`.history-strip`/`.h-dot*`・`.level-pill`・`.exp-bar-*`・`.hp-gauge-wrap`/`.hp-hearts*`/`.hp-heart*`＋`@keyframes hpPulse`・`.flag-group`/`.flag-level-btn*`）<br>6. フッター（`.site-footer`, `.footer-inner`）<br>7. `@media` 末尾集約（`760px` → `600px` → `420px` → `prefers-reduced-motion`） | • L5–118（`:root`〜`.site-header`）<br>• L227–246（`.main-content`［L2588 `padding-bottom: calc(32px + env(safe-area-inset-bottom, 0px))` を統合］, `.view`, `@keyframes fadeSlideIn`）<br>• L252–264（`.page-title`, `.page-lead`）<br>• L289–426（`.panel*`, `.btn*`, `.text-btn*`）<br>• L3946–3955（`.btn-danger-ghost*` を `.btn-danger-outline` 直後へ移設）<br>• L432–478（`.icon-btn*`, `.chip*`）<br>• L909–929（`.tag`, `.tag-chapter`, `.tag-pattern`, `.tag-pos`）<br>• L987–1008（`.history-strip`, `.h-dot*`）<br>• L1773–1786（`.level-pill`）、L1815–1827（`.exp-bar-track/fill`）<br>• L2009–2015, L2024–2065（`.hp-gauge-wrap`, `.hp-hearts*`, `.hp-heart*`, `@keyframes hpPulse`）<br>• L3626–3692（`.flag-group`, `.flag-level-btn*`［#39］）<br>• L1546–1557（`.site-footer`, `.footer-inner`）<br>• `@media 760px`：L1574–1576（`.panel`）<br>• `@media 600px`：L2603–2606（`.main-content`）, L2635–2643（`.hp-gauge-wrap`, `.hp-heart`）<br>• `@media 420px`：L2770–2777（`.hp-hearts`, `.hp-heart`）<br>• `@media (prefers-reduced-motion: reduce)`：L3492（`.hp-hearts.is-low .hp-heart.is-filled`） |
| **2** | **`./css/screens.css`**<br>（約 1,020〜1,080 行） | 1. 街画面上部アクションバー＆クラウド同期コントロール（`.setup-top-actions*`, `.records-trigger-btn`, `.help-trigger-btn`, `.cloud-sync-controls*`, `.cloud-sync-status*`, `.cloud-auth-btn*`, `.cloud-sync-settings-btn*`）<br>2. オートセーブ再開バナー（`.autosave-banner*`）<br>3. レベルカード＆主人公名設定フォーム（`.level-card`, `.level-card-top`, `.level-badge-group`, `.level-title-text`, `.level-card-compact*`, `.player-name-bar/display`, **`.player-name-form`［統合］**, `.player-name-form-row`, **`.player-name-input`［統合・L3328 除去］**, `.player-name-notice/sub-notice/error`, `.setup-item-strip/chip*`［保守的維持］）<br>4. モード・章・パターン・フラグ絞り込み・出発バー（`.mode-grid`, `.control-*`, `.segmented*` → **`.select-card*`** → `.chapter-*`, `.mini-bar*`, `.pattern-*` → **`.flag-filter-*`** → `.launch-bar*`）<br>5. 結果画面＆戦績タブ④問題一覧（`.result-*`［**L1334 `divide-y` 除去**］, `.record-*`, `.status-pill*`［4 状態すべて維持］, `.session-mark*`, `.records-header*`, `.stats-strip`, `.stat-card*`, `.filters-bar`, `.filter-*`, `.select-input`, `.empty-state`）<br>6. `@media` 末尾集約（`900px` → `760px` → `680px` → `600px` → `480px` → `420px`） | • L2784–2820（`.setup-top-actions*`, `.records-trigger-btn`, `.help-trigger-btn`）<br>• L3501–3557（`.cloud-sync-controls*`, `.cloud-sync-status*`, `.cloud-auth-btn*`）、L3785–3798（`.cloud-sync-settings-btn*`）<br>• L2831–2862（`.autosave-banner*`）<br>• L1746–1771, L1788–1793（`.level-card`, `.level-card-top`, `.level-badge-group`, `.level-title-text`）、L2822–2828（`.level-card-compact*`）<br>• L3272–3290（`.player-name-bar`, `.player-name-display`）、L3292–3297＋L3800–3809（`.player-name-form` 統合）、L3811–3819（`.player-name-form-row`）、L3299–3307＋L3821–3829（`.player-name-input` 統合）、L3831–3866（`.player-name-notice/sub-notice/error`）<br>• L2088–2124（`.setup-item-strip/chip*`［保守的維持］）<br>• L484–560（`.mode-grid`, `.control-*`, `.segmented*`, `.pill-count*`）、L573–699, L707–792（`.chapter-*`, `.select-card*`, `.check-box`, `.mini-bar*`, `.pattern-*`, `.flag-filter-*`, `.launch-bar*`）<br>• L1278–1540（`.result-*`［L1334 除去］, `.record-*`, `.status-pill*`, `.session-mark*`, `.records-header`, `.stats-strip`, `.stat-card*`, `.filters-bar`, `.filter-*`, `.select-input`, `.empty-state`）、L1924–1963（`.result-exp-*`, `.result-streak-preview`, `.records-header-actions`）<br>• `@media 900px`：L2597–2599（`.chapter-grid`）<br>• `@media 760px`：L1564–1568（`.mode-grid, .pattern-grid`）, L1570–1572（`.stats-strip`）, L1582–1596（`.launch-bar`, `.record-row`, `.record-right`）<br>• `@media 680px`：L701–705（`.flag-filter-grid`）<br>• `@media 600px`：L3242–3254（`.autosave-banner*`）, L2681–2742（`.level-card*`, `.launch-bar*`, `.result-*`, `.records-header`, `.filter-*`, `.select-input`）, L3319–3322（`.player-name-bar` ※L3324/L3328 除去）<br>• `@media 480px`：L1608–1610（`.segmented`）<br>• `@media 420px`：L2762–2768（`.chapter-grid`, `.stats-strip`） |
| **3** | **`./css/quiz.css`**<br>（約 940〜990 行） | 1. ① ダンジョンヘッダー＆進捗（`.quiz-topbar` → `.quiz-dungeon-pill` → `.quiz-progress-meta` → `.quiz-records-btn`［#37］ → `.sound-toggle-btn` → `.quiz-counter` → `.progress-track/fill` → `.quiz-dungeon-header*`［`.quiz-topbar`/`.progress-track` の margin-bottom:0 上書き］）<br>2. ② ステータスバー＆バフ（`.quiz-status-bar`, `.quiz-status-left`, `.level-pill-sm`, `.quiz-player-name`, `.quiz-level-title`, `.quiz-active-buffs`, `.buff-pill*`＋`@keyframes buffPulse`）<br>3. ③ 敵・ボスステージ＆ボス HP（`.quiz-boss-badge` → `.quiz-enemy-stage*` → `.quiz-enemy-stage .quiz-boss-badge` → `.quiz-enemy-name` → `.quiz-enemy-art*` → `.quiz-boss-hp-*`＋`@keyframes bossFloat`, `bossHit`, `bossDefeat`, `bossAttack`）<br>4. ④ 問題カード・タイマー・解答・フィードバック（`.quiz-card`, `.quiz-card.is-boss-battle`, `.quiz-timer-*`［L3483 重複除去］＋`@keyframes timerDangerPulse`, `.quiz-card-meta`, `.quiz-tags`, `.quiz-meta-right`, `.quiz-history-box`, `.quiz-prompt*`, `.quiz-instruction`［保守的維持］, `.choices-grid`, `.choice-btn*`, `.choice-diff`［#36］, `.choice-btn.is-flash-eliminated`, `.typing-form/input-wrap/input`［L2592 統合］, `.feedback-panel*`, `#quiz-next-btn.is-revive-next`［#38］）<br>5. ⑤ バトルアイテムプルダウン（`#27`：`.quiz-item-*`, `.item-use-*`, `.item-stock-badge`）<br>6. `@media` 末尾集約（`760px` → `600px` → `480px` → `prefers-reduced-motion`） | • L798–857, L868–882（`.quiz-topbar`〜`.progress-fill`）、L1621–1631（`.sound-toggle-btn*`）、L3338–3351（`.quiz-dungeon-header*`）<br>• L1975–2007（`.quiz-status-bar`〜`.quiz-level-title`）、L3309–3316（`.quiz-player-name`）、L2126–2167（`.quiz-active-buffs`, `.buff-pill*`, `@keyframes buffPulse`）<br>• L3012–3022（`.quiz-boss-badge`）、L2987–3003（`@keyframes bossFloat`, `bossDefeat`, `bossAttack`）、L3353–3481（`.quiz-enemy-stage*`, `.quiz-enemy-art*`, `.quiz-boss-hp-*`, `@keyframes bossHit`）<br>• L884–907, L931–936, L974–978（`.quiz-card`〜`.quiz-history-box`）、L2945–2948（`.quiz-card.is-boss-battle`）、L2884–2942（`.quiz-timer-*`, `@keyframes timerDangerPulse` ※L3483 削除）<br>• L1010–1153（`.quiz-prompt*`, `.quiz-instruction`, `.choices-grid`, `.choice-btn*`, `.choice-diff`, `.typing-form/input-wrap/input`［L2592 `font-size: max(1rem, 16px)` 統合］）、L2175–2181（`.choice-btn.is-flash-eliminated`）<br>• L1174–1272（`.feedback-panel*`, `#quiz-next-btn.is-revive-next`）<br>• L2184–2322, L2330–2344（`.quiz-item-*`, `.item-use-*`, `.item-stock-badge` ※L2324–2328 削除）<br>• `@media 760px`：L1566–1568（`.choices-grid`）, L1578–1580（`.quiz-card`）<br>• `@media 600px`：L2609–2633（`.quiz-topbar`〜`.quiz-status-left`）, L2646–2678（`.quiz-card`〜`.feedback-actions .btn`）<br>• `@media 480px`：L1612–1614（`.typing-input-wrap`）<br>• `@media (prefers-reduced-motion: reduce)`：L3488–3491（`.quiz-enemy-art` 4 状態） |
| **4** | **`./css/effects.css`**<br>（約 680〜720 行） | 1. 判定オーバーレイ＆カード揺れ／ポップ（`.judge-overlay*`, `.judge-stack`, `.judge-mark*`, `.judge-exp-badge*`［ベース → `has-bonus` → `is-damage` → `is-blocked`］＋`@keyframes judgeOverlayAnim`, `.quiz-card.is-shaking`, `.quiz-card.is-correct-pop`＋`@keyframes quizShake`, `quizCorrectPop`）<br>2. レベルアップ・グリモワヒント・ドロップ・レアフラッシュ・汎用トースト（`.levelup-*`＋`levelUpToastAnim`, `.hint-flash-*`［`.hint-flash-sec` 保守的維持］＋`hintPopupIn`/`hintDrain`, `.drop-toast*`＋`dropToastAnim`, `.rare-flash-overlay*`＋`rareFlashAnim`, `.effect-toast`＋`effectToastAnim`）<br>3. ボス出現＆HP 0 復活オーバーレイ（`.boss-appear-*`, `.revive-*`＋`@keyframes bossAppearPop`［両者共用］, `bossAppearFade`, `reviveBackdropIn`, `reviveFlashAnim`）<br>4. HP 3 以下ピンチ演出（`#40`：`.low-hp-vignette` → `[hidden]` → `.is-warn` → `.is-critical` → **`.is-ko`** 順序厳守＋`@keyframes lowHpVignettePulse`, `.low-hp-badge*`）<br>5. `@media` 末尾集約（`600px` → `prefers-reduced-motion` → `print`） | • L1633–1740（`.judge-overlay*`, `.judge-mark*`, `@keyframes judgeOverlayAnim`, `.quiz-card.is-shaking/is-correct-pop`, `@keyframes quizShake/quizCorrectPop`）<br>• L1829–1851, L2074–2082（`.judge-stack`, `.judge-exp-badge*` 全 4 状態）<br>• L1853–1922（`.levelup-*`, `@keyframes levelUpToastAnim`）<br>• L2347–2582（`.hint-flash-*`, `.drop-toast*`, `.rare-flash-overlay*`, `.effect-toast`, 関連 `@keyframes` 5 種）<br>• L3032–3161（`.boss-appear-*`, `.revive-*`, 関連 `@keyframes` 4 種）<br>• L3698–3734, L3742–3772（`.low-hp-vignette*`, `@keyframes lowHpVignettePulse`, `.low-hp-badge*`）<br>• `@media 600px`：L2745–2758（`.drop-toast`, `.hint-flash-popup`, `.effect-toast`）<br>• `@media (prefers-reduced-motion: reduce)`：L3736–3740（`.low-hp-vignette.is-critical`）<br>• `@media print`：L3774–3779（`.low-hp-vignette, .low-hp-badge`） |
| **5** | **`./css/modals.css`**<br>（約 250〜280 行） | 1. 共通モーダル＆ヘルプモーダル（`.help-modal-backdrop`, `.help-modal-panel`, `.help-modal-header`, `.help-modal-title`, `.help-modal-body`, `.help-section*`, `.help-note`）<br>2. クラウド競合解消モーダル（`.cloud-conflict-*`）<br>3. クラウド同期設定＆重複リネームモーダル（`.cloud-settings-*`, `.cloud-rename-*`）<br>4. `@media` 末尾集約（`480px`） | • L3164–3239（`.help-modal-*`, `.help-section*`, `.help-note`）<br>• L3559–3614（`.cloud-conflict-*`）<br>• L3868–3944, L3957–3977（`.cloud-settings-*`, `.cloud-rename-*` ※L3946–3955 `.btn-danger-ghost` は `styles.css` へ）<br>• `@media 480px`：L3616–3620（`.cloud-conflict-grid`） |
| **6** | **`./css/battle-record.css`** | **無変更**（1,021 行） | — |
| **7** | **`./css/theme-dark.css`** | **無変更**（737 行・必ず最後尾） | — |

##### (B) 統合・除去・削除ルール最終仕様（全 6 統合＋21 未使用ブロック・計約 392 行削減）
1. **統合 1 — `.main-content`（`styles.css`）**：L227–231 の `padding-bottom: 56px;` を L2588–2590 の `padding-bottom: calc(32px + env(safe-area-inset-bottom, 0px));` へ直接置換統合（L2588–2590 削除）。
2. **統合 2 — `.typing-input`（`css/quiz.css`）**：L1136–1146 の `font-size: 1.05rem;` を L2592–2594 の `font-size: max(1rem, 16px);` へ直接置換統合（L2592–2594 削除）。
3. **統合 3 — `.player-name-form`（`css/screens.css`）**：L3292–3297・L3324–3326（`@media 600px` 冗長）・L3800–3809 を以下 1 ブロックへ統合（**検収補強**：L3292 のみで有効だった `flex-wrap: wrap;` を明示保持し、Before/After の `getComputedStyle(el).flexWrap` 差分ゼロを保証）：
   ```css
   .player-name-form {
     display: flex;
     flex-direction: column;
     align-items: stretch;
     flex-wrap: wrap;
     gap: 6px;
     width: 100%;
     max-width: 100%;
     min-width: 0;
     box-sizing: border-box;
   }
   ```
4. **統合 4 — `.player-name-input`（`css/screens.css`・最重要シャドーイング解消）**：L3299–3307 の有効宣言＋L3821–3829 の全宣言を以下 1 ブロックへ統合し、**375px でも L3821 に完全上書きされていた死コード L3328–3332（`@media 600px`: `flex: 1; width: auto; min-width: 0;`）を削除**：
   ```css
   .player-name-input {
     padding: 6px 10px;
     border-radius: var(--radius-sm);
     border: 1px solid var(--border-strong);
     background: var(--bg-page);
     font-size: max(1rem, 16px);
     font-weight: 600;
     min-height: 44px;
     min-width: 0;
     width: 100%;
     max-width: 100%;
     flex: 1 1 150px;
     box-sizing: border-box;
   }
   ```
5. **統合 5 — `.quiz-timer-wrap`（`css/quiz.css`）**：L2884–2886 のみ残し、完全重複の L3483–3485（`.quiz-card .quiz-timer-wrap { margin-bottom: 12px; }`）を削除。
6. **無効プロパティ除去 — `.result-list, .records-list`（`css/screens.css`）**：L1334 の標準外プロパティ `divide-y: 1px solid var(--border-subtle);` のみ削除（`display: flex; flex-direction: column;` は維持）。
7. **未使用ルール削除（全ファイル静的再照合で参照ゼロ確定：21 ブロック・約 336 行）**：
   - L120–221, L1600–1606（旧ヘッダー・ナビ：`.header-inner`, `.brand*`, `.header-actions`, `.main-nav`, `.nav-tab*`, `.nav-badge` ※`.site-header` は `theme-dark.css` 参照ありのため **維持**）
   - L248–250, L266–287（`.hero-intro`, `.sample-notice*`）
   - L428–430, L562–570, L859–866, L980–984, L1155–1171, L2169–2172, L2324–2328（`.text-btn-muted`, `.limit-row`, `.meta-pill`, `.history-label`, `.typing-helpers`, `.typing-hint-box`, `.typing-hint-note`, `.item-use-desc`）
   - L938–972, L2865–2881（旧 1 段階フラグ：`.flag-btn*`, `.flag-btn-sm`）
   - L1795–1813, L1969–1973, L2017–2022, L2067–2072（旧レベルカード下段＆旧 HP ラベル／テキスト：`.level-card-sub`×2, `.level-total-exp`, `.level-next-text`, `.hp-label`, `.hp-text`）
   - L2950–2985, L3005–3010, L3024–3029, L3256–3268（旧 Task #13 ボスステージ：`.quiz-boss-stage*`, `.quiz-boss-graphic*`, `.quiz-boss-info`, `.quiz-boss-name` ※近傍の L2987–3003 `@keyframes bossFloat/bossDefeat/bossAttack` および L3012–3022 `.quiz-boss-badge` は **絶対保持**）
8. **保守的維持（変更・削除禁止）**：
   - `.site-header`（`styles.css`）、`.status-pill.is-learning/is-unattempted`・`.setup-item-strip/chip*`（`css/screens.css`）、`.quiz-instruction`・`.item-use-btn.is-rarity-uncommon/rare:not(:disabled)`（`css/quiz.css`）、`.hint-flash-sec`（`css/effects.css`）、`:root` 全 32 変数（`styles.css`）。未定義の `.btn-secondary` には新規ルールを追加しない。

##### (C) カスケード・特異度・`z-index`・`@keyframes`・`@media` 不変条件
- **ファイル間カスケード**：`1. styles.css` → `2. css/screens.css` → `3. css/quiz.css` → `4. css/effects.css` → `5. css/modals.css` → `6. css/battle-record.css` → `7. css/theme-dark.css` の順で読み込むことにより、旧 `styles.css` 単体時代と `{1..5}` 対 `{6, 7}` の関係は数学的に完全同一。
- **ファイル内順序厳守箇所**：
  - `styles.css`：`.btn` → `.btn-sm` → `.btn-primary/.btn-accent/.btn-outline/.btn-ghost/.btn-danger-outline/.btn-danger-ghost`（全 `:hover:not(:disabled)` の特異度 `0,3,0` を改変しない）
  - `css/screens.css`：`.records-trigger-btn, .help-trigger-btn` → `.records-trigger-btn`／`.level-card` → `.level-card-compact` → `.level-card-compact .level-card-top`（特異度 `0,2,0` で `<=600px` の `.level-card-top` `0,1,0` に勝つ構造を維持）／`.segmented-btn` → `.select-card` → `.flag-filter-card`
  - `css/quiz.css`：`.quiz-topbar` / `.progress-track` → `.quiz-dungeon-header .quiz-topbar` / `.quiz-dungeon-header .progress-track`／`.quiz-boss-badge` → `.quiz-enemy-stage .quiz-boss-badge`／`.feedback-value` → `.feedback-value.is-strong` → `.feedback-muted`／`.quiz-card` → `.quiz-card.is-boss-battle`／`#quiz-next-btn.is-revive-next`（#38）
  - `css/effects.css`：`.judge-exp-badge` → `.has-bonus` / `.is-damage` / `.is-blocked`／`.low-hp-vignette` → `[hidden]` → `.is-warn` → `.is-critical` → **`.is-ko`**（同時付与時 `.is-ko` が `animation: none; opacity: 1;` で必ず勝つ）
  - `css/modals.css`：`.help-modal-*` → `.cloud-conflict-*` → `.cloud-settings-*` / `.cloud-rename-*`（`#player-name-rename-modal` が再利用する `.player-name-*` は先行する `css/screens.css` で定義済み）
- **`z-index` 積層順（全 14 値完全不変）**：`.revive-card`(1) < `.launch-bar`(20) < `.low-hp-vignette`(30) < `.site-header`(40) < `.quiz-item-dropdown`(45) < `.judge-overlay`(100) < `.levelup-toast`(110) < `.rare-flash-overlay`(115) < `.effect-toast`(116) < `.hint-flash-popup`(118) < `.drop-toast`(120) < `.boss-appear-overlay`(140) < `.help-modal-backdrop`(145) < `.revive-overlay`(150)
- **`@keyframes` 全 22 個の配置**：`styles.css`(2：`fadeSlideIn`, `hpPulse`)、`css/quiz.css`(6：`buffPulse`, `timerDangerPulse`, `bossFloat`, `bossHit`, `bossDefeat`, `bossAttack`)、`css/effects.css`(14：`judgeOverlayAnim`, `quizShake`, `quizCorrectPop`, `levelUpToastAnim`, `hintPopupIn`, `hintDrain`, `dropToastAnim`, `rareFlashAnim`, `effectToastAnim`, `bossAppearPop`, `bossAppearFade`, `reviveBackdropIn`, `reviveFlashAnim`, `lowHpVignettePulse`)
- **`@media` 降順配置**：各ファイル末尾に `max-width` を必ず降順（`900px → 760px → 680px → 600px → 480px → 420px`）で集約し、その後ろに `prefers-reduced-motion` → `print` を配置する。

#### 2. `index.html`・`sw.js`・ロジック／データ互換性
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - 全 JS（`js/*.js`）・データ（`data/*.js`）・`localStorage` 11 キー・Cloud Firestore・`firestore.rules`・HTML DOM ID／クラス／文言・音声処理は一切変更しないため、後方互換性 100%・プライバシー／セキュリティ退行 0 件。
- **`index.html` `<head>` 読み込み順（L26–28 を以下 7 行へ更新、`./js/theme-init.js` より後ろ、`./` 相対パス統一）**：
  ```html
  <link rel="stylesheet" href="./styles.css" />
  <link rel="stylesheet" href="./css/screens.css" />
  <link rel="stylesheet" href="./css/quiz.css" />
  <link rel="stylesheet" href="./css/effects.css" />
  <link rel="stylesheet" href="./css/modals.css" />
  <link rel="stylesheet" href="./css/battle-record.css" />
  <link rel="stylesheet" href="./css/theme-dark.css" />
  ```
  - 検収確認：`href="styles.css"` → `href="./styles.css"` の統一は、`test/check-static.mjs`（L501 は既存正規表現 `(?:\.\/)?styles\.css` で対応済み・L400 の `[WARN]` も 1 件解消）、`scripts/bump-sw.mjs`、`scripts/check-release.mjs`、`test/test-e2e.py` と完全整合する（※`manifest.webmanifest` / `icons/*` はスコープ外のため無変更）。
- **`sw.js` キャッシュ更新方針**：
  - `CACHE_NAME` を `'eigo-quest-v33'` → `'eigo-quest-v34'` へバンプ（`scripts/bump-sw.mjs` による自動バンプまたは直接更新＋`node scripts/bump-sw.mjs --check` で検証）。
  - `PRECACHE_ASSETS` の `'./styles.css'` 直後（`'./css/battle-record.css'` の前）へ以下 4 件を追加し、合計 **28 → 32 件** とする：
    ```js
    './css/screens.css',
    './css/quiz.css',
    './css/effects.css',
    './css/modals.css',
    ```
  - 同一オリジン制限（`url.origin !== self.location.origin`）およびランタイムキャッシュ挙動は不変維持。

#### 3. 常設テスト追記計画（`test/check-static.mjs`）
既存の常設テスト（`test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`）は DOM ID／クラス無変更のため壊れない。加えて `test/check-static.mjs` へ以下 4 項目の回帰チェックを追記し、将来の CSS 崩れ・読み込み順逆転・プリキャッシュ漏れを自動防止する：
1. **必須 7 CSS 実在 ＆ `{}` ブレースバランス・基本構文チェック**（セクション `[2]` 拡張）：
   - `['styles.css', 'css/screens.css', 'css/quiz.css', 'css/effects.css', 'css/modals.css', 'css/battle-record.css', 'css/theme-dark.css']` の全 7 件が実在し、`{}` ペア数一致＆途中負バランス 0。
   - 全 CSS に標準外無効プロパティ `divide-y:` が再混入していないこと、および未閉鎖コメント `/*` がないこと。
   - 整理対象 5 CSS（`styles.css`, `css/screens.css`, `css/quiz.css`, `css/effects.css`, `css/modals.css`）内で `@media (max-width: Npx)` が重複せず **厳密降順** であること。
2. **`index.html` `<head>` の全 7 CSS 読み込み順 ＆ `./` 統一チェック**（セクション `[4]` 拡張）：
   - `<head>` 内のローカル `<link rel="stylesheet">` がすべて `./` 始まりであること。
   - `./js/theme-init.js` ＜ `./styles.css` ＜ `./css/screens.css` ＜ `./css/quiz.css` ＜ `./css/effects.css` ＜ `./css/modals.css` ＜ `./css/battle-record.css` ＜ `./css/theme-dark.css` かつ `./css/theme-dark.css` がローカル `<link rel="stylesheet">` の **最後尾** であること。
3. **`sw.js` `PRECACHE_ASSETS` 7 CSS 網羅・重複なしチェック**（セクション `[5]` 拡張）：
   - 新設 4 CSS（`./css/screens.css`, `./css/quiz.css`, `./css/effects.css`, `./css/modals.css`）を含む全 7 CSS が `PRECACHE_ASSETS` に登録済みであり、重複エントリがないこと。

---

### 実装ステップ（順序）
1. **Before ベースライン確認**：変更前に `node test/check-all.mjs` を実行し全件 PASS を確認する。
2. **新設 4 CSS 作成**：上記マッピング表 (A)(B)(C) に厳密従い、`css/screens.css` → `css/quiz.css` → `css/effects.css` → `css/modals.css` を作成する（既存 `css/battle-record.css`・`css/theme-dark.css` は無変更）。
3. **`styles.css` スリム化**：重複・末尾上書き（`.main-content` 統合）・未使用 21 ブロック削除・`.btn-danger-ghost` 収容・`@media` 降順集約を反映し、基底・共有部品（約 580〜620 行）へ整理する。
4. **`index.html` 更新**：`<head>` L26–28 を `./styles.css` 〜 `./css/theme-dark.css` の 7 行構成へ更新する。
5. **`sw.js` 更新**：`PRECACHE_ASSETS` へ新設 4 CSS を追加（計 32 件）し、`CACHE_NAME` を `'eigo-quest-v33'` → `'eigo-quest-v34'` へバンプする。`node scripts/bump-sw.mjs --check` で未登録 0 件を確認する。
6. **`test/check-static.mjs` 追記**：上記 3 観点（全 7 CSS 実在／基本構文＆`divide-y` 禁止＆`@media` 降順、`<head>` 7 CSS 順序＆`theme-dark.css` 最後尾、`sw.js` 4 CSS 登録＆重複なし）の静的チェックを追加する。
7. **After 全自動テスト実行**：`node test/check-all.mjs` および `node scripts/check-release.mjs` を実行し、全件 PASS・ファイル削除 0 件を確認する。

---

### 検証計画（Step 4 `qa-agent` 向け）
- **コードレビュー重点観点（5 観点）**：
  1. **カスケード＆シャドーイング事故ゼロ**：`.player-name-input` の L3328 死コードが復活していないか、`.player-name-form` の `flex-wrap: wrap` が保全されているか、`.segmented-btn` → `.select-card` → `.flag-filter-card`、`.low-hp-vignette.is-critical` → `.is-ko`、`.level-card-compact .level-card-top`、`css/theme-dark.css` 最後尾がすべて守られているか。
  2. **誤削除ゼロ＆保守的維持**：`.quiz-boss-badge`・`@keyframes bossFloat/bossDefeat/bossAttack/bossAppearPop`（全 22 `@keyframes`）・`.site-header`・`.status-pill.is-learning/is-unattempted`・`.item-use-btn.is-rarity-*`・`.setup-item-strip/chip*`・`.quiz-instruction`・`.hint-flash-sec`・`:root` 全 32 変数が欠落していないか。
  3. **規約・アーキテクチャ準拠**：`index.html` のローカル CSS がすべて `./` 相対パス統一、`sw.js` プリキャッシュ 32 件＆`eigo-quest-v34` バンプ、`css/battle-record.css`・`css/theme-dark.css`・全 JS・全データが 1 行も改変されていないか、既存ファイル削除 0 件か。
  4. **UI/UX・レスポンシブ・アクセシビリティ**：全 `@media` が降順集約され、`overflow-x` 発生・44px/54px タップ領域割れ・iOS 16px 割れ・WCAG AA 4.5:1 割れ・`z-index` 積層逆転がないか。
  5. **Plan・スコープ整合**：無承認削除・デザイン改変・`.btn-secondary` への無断スタイル追加・不要ファイル混入がないか。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS `node --check`、全 7 CSS の `{}` バランス・`divide-y` 非存在・`@media max-width` 降順、`index.html` の必須 DOM ID・7 CSS 読み込み順（`theme-init.js` 後、`theme-dark.css` 最後尾）、`sw.js` 32 資産実在・重複なし・同一オリジン制限、ヘルプモーダル＆`firestore.rules` チェック全件 PASS。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 全単体・データ整合・異常データ耐性テスト全件 PASS（JS 無変更の回帰確認）。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 既存 E2E 全件 PASS（主要フロー、375/768/1280px 横スクロールなし、ボス WebP 実描画、XSS、Task #19/#32/#33/#34/#35/#36/#37/#38/#39/#40 全回帰、WCAG AA 4.5:1 ライト／ダーク＆印刷ライト出力、外部通信 0 件、pageerror 0 件）。
- **Step 4 追加 Playwright 視覚・カスケード差分ゼロ検証（`qa-agent` がリポジトリ外 scratch スクリプトで実施）**：
  - **Before（`git worktree` または一時チェックアウトした `HEAD` = `ae72de8`） vs After（実装ブランチ）の同一条件比較**：
    1. **対象マトリクス**：`light` / `dark` × `375x812` / `768x1024` / `1280x800` × 主要ビュー（`#view-setup`, `#view-quiz`［通常・選択式・入力式・アイテム展開・HP 3/1/KO ピンチ・10 問目ボス戦・解説］, `#view-result`, `#view-records` 4 タブ, `#help-modal`, `#cloud-conflict-modal`, `#cloud-sync-settings-modal`, `#player-name-rename-modal`）。
    2. **主要コンポーネント `getComputedStyle` 差分ゼロ確認**：`.main-content`, `.panel`, `.setup-top-actions-right`, `#theme-toggle-btn`, `#records-open-btn`, `#help-open-btn`, `#cloud-sync-settings-btn`, `#setup-level-card`, `.level-card-compact .level-card-top`, `#player-name-setup-form`, `#player-name-input`, `#input-choice-btn`, `.flag-filter-grid`, `.flag-filter-card.is-flag-level-1..3`, `.launch-bar`, `.quiz-topbar`, `.quiz-records-btn`, `#quiz-item-toggle-btn`, `.item-use-btn`, `.quiz-card`, `.quiz-timer-wrap`, `.typing-input`, `.choice-btn`, `.choice-diff`, `#quiz-flag-btn-1..3`, `#quiz-next-btn.is-revive-next`, `.low-hp-vignette`（`is-warn`/`is-critical`/`is-ko`）, `.low-hp-badge`, `.help-modal-panel`, `.cloud-conflict-grid`, `.cloud-settings-card`, `#cloud-sync-logout-btn`, `#player-name-rename-input` の主要レイアウト・色・フォント・padding・margin・border・z-index・animation・flex 関連プロパティが **Before/After で完全一致（差分 0 件）** であること。
    3. **特殊メディア確認**：
       - `@media print`（ダーク設定中）：`body` 白背景・黒文字、`.low-hp-vignette` / `.low-hp-badge` が `display: none`。
       - `@media (prefers-reduced-motion: reduce)`：`.hp-hearts.is-low .hp-heart.is-filled`・`.quiz-enemy-art`・`.low-hp-vignette.is-critical` の `animation-name === 'none'`（静的ビネット＋バッジは表示維持）。
    4. **タップ領域＆iOS ズーム防止実測**：主要ボタン `height >= 44px`、`.quiz-item-toggle-btn` / `.item-use-btn` `height >= 54px`、`.typing-input` / `.player-name-input` `font-size >= 16px`、`document.documentElement.scrollWidth <= clientWidth`。
    5. **ネットワーク確認**：全 7 CSS が HTTP `200` で読み込み成功し、404・コンソールエラー・`pageerror` が 0 件であること。
- **セキュリティテスト**：
  - `test/test-e2e.py` の XSS ペイロード・異常 `localStorage`・許可外外部通信 0 件チェック全件 PASS、および `node scripts/check-release.mjs` PASS。

---

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか（全 3,977 行・482 ブロック・12 `@media`・22 `@keyframes` を全件機械照合済み）
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除 0 件、`css/battle-record.css`・`css/theme-dark.css`・全 JS/データ無変更）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか（`index.html` の `href="./styles.css"` 統一＋新設 4 CSS・`sw.js` `PRECACHE_ASSETS` 32 件＆`eigo-quest-v34`）
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか（データ層・JS・HTML DOM 無変更で 100% 互換維持）
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか（コードレビュー 5 観点＋静的拡張＋単体＋E2E＋Before/After computed style 差分ゼロ検証）
- **検収メモ・補強した点（2026-12-24・`/tasklist-auto 41-45` による事前承認確認済み）**：
  1. **削除候補 21 ブロックの全ファイル再照合**：`index.html`・全 `js/*.js`・`data/*.js`・`css/*.css`・`test/*`・`scripts/*` をトークン一致および部分一致で再検証し、21 ブロックすべて参照ゼロ（誤削除リスク 0）を確認した。近傍の `.quiz-boss-badge`・`@keyframes bossFloat/bossDefeat/bossAttack/bossAppearPop` および保守的維持リスト（`.site-header`, `.status-pill.is-learning/is-unattempted`, `.item-use-btn.is-rarity-*`, `.setup-item-strip/chip*`, `.quiz-instruction`, `.hint-flash-sec`, `:root` 全 32 変数）も全件保護済み。
  2. **`.player-name-form` 統合時の `flex-wrap: wrap` 継承保全**：現行 L3292 のみに記述されていた `flex-wrap: wrap;` は L3800 で未上書きのため実効値が `"wrap"` である。視覚的影響はないが computed style 差分ゼロを厳密保証するため統合ブロックへ明示保持する設計とした。
  3. **全 482 ブロック完全マッピングによる予想行数の精密化**：`@media` 分割再配分を含めた実測積算により、予想行数を `styles.css` 約 580〜620 行 / `css/screens.css` 約 1,020〜1,080 行 / `css/quiz.css` 約 940〜990 行 / `css/effects.css` 約 680〜720 行 / `css/modals.css` 約 250〜280 行（計約 3,585 行、約 392 行削減）へ精密化した（仕様・分割構成の変更なし）。
  4. **`index.html` `href="./styles.css"` 統一と既存スクリプト整合**：`test/check-static.mjs`（L501 は既存対応・L400 警告 1 件解消）・`scripts/bump-sw.mjs`・`scripts/check-release.mjs`・`test/test-e2e.py` すべてと衝突なく整合することを確認済み。
  5. **停止条件確認結果**：既存ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／仕様の致命的矛盾なし。承認済みのためステータスを `【計画済み】` へ更新する。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **レビュー指摘**：Critical: **0 件** / Major: **0 件** / Minor: **4 件**（一発合格）
  - **Minor #1〜#3**：`test/check-static.mjs` の CSS 静的チェック将来拡張提案（`divide-y:` 正規表現の `--divide-y:` 誤検知防止、`@media screen and (max-width)` 複合記法対応、`<head>` CSS 重複記述検知＆コメント除去後 PRECACHE 抽出）。現行コードに実害ゼロのため本 PR では不採用・将来保守メモとして記録。
  - **Minor #4（スコープ外 PDCA）**：既存 E2E `test/test-e2e.py` `test_task37_records_during_dungeon` の初期 HP=2 による確率的 KO フレーク（Task #42 時の既知事象と同一・単独再現 3/3 PASS ＆ 最終 `check-all.mjs` 26/26 PASS で Task #44 無関係を確認）。
- **`code-agent` 差し戻し・対応内容・未採用 Minor の理由**：差し戻し 0 回（初回一発合格）。
- **人へ判断を仰いだ論点**：なし（`/tasklist-auto 41-45` の停止条件該当なし）。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**61 PASS / 0 FAIL**（1.29s／全 7 CSS 実在・`{}` バランス・未閉鎖コメント＆無効 `divide-y:` なし・整理 5 CSS の `@media (max-width)` 厳密降順・`<head>` `./` 統一＆7 CSS 読み込み順・`theme-dark.css` 最後尾・`sw.js` 32 件網羅＆重複なし）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**62 PASS / 0 FAIL**（1.34s）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 149 PASS / 0 FAIL、80.29s）**（E2E **26 PASS / 0 FAIL**、`pageerror` 0 件・許可外外部通信 0 件）
- **独立 CSS 構造 ＆ Before/After 視覚検証**：
  - CSS 全件構造監査（`audit_css.mjs` / `audit_cascade_shadow.mjs`）：**PASS**（`@keyframes` 22/22・`:root` 32/32・`z-index` 14/14・`!important` 5/5 完全一致、差分は仕様通りの `divide-y` 除去のみ、カスケード順序 23/23 PASS、削除クラス 33/33 参照 0 件、After の `@media`→`ROOT` 衝突 0 件）
  - 実ブラウザ Playwright Before (`HEAD`) vs After 比較（`verify_before_after.py`）：**Light/Dark × 375/768/1280px × 全画面・全状態・全 4 モーダルで `getComputedStyle` 差分 0 件・横スクロール 0 件**、`@media print` ライト復帰＆ビネット非表示、`prefers-reduced-motion: reduce` 鼓動停止＆静的ビネット維持、WCAG AA 4.5:1 以上、タップ領域 44px（アイテム 54px）以上、全 7 CSS HTTP 200、`pageerror` 0 件を確認
- **セキュリティ・リリース前チェック**：
  - `node scripts/bump-sw.mjs --check`：**PASS**（`eigo-quest-v34`、`PRECACHE_ASSETS` 全 32 件 `./` 統一＆実在・主要 27 ファイル全登録済み）
  - `node scripts/check-release.mjs`：**4 PASS / 0 WARN / 0 FAIL**（秘密情報 0 件・不要ファイル 0 件・削除 0 件・`eigo-quest-v33 → eigo-quest-v34` バンプ確認）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- `styles.css` の末尾上書きを統合する際、`.player-name-input` のシャドーイング死コード（旧 L3328 `@media 600px`）と `.player-name-form` の暗黙継承（`flex-wrap: wrap`）を事前に機械検収したことで、実ブラウザ Before/After `getComputedStyle` 差分ゼロでの一発合格を実現した。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：
  - 新設：`css/screens.css`（1,076 行）、`css/quiz.css`（979 行）、`css/effects.css`（705 行）、`css/modals.css`（256 行）、`docs/tasks/44-refactor-styles-css.md`
  - 更新：`styles.css`（3,977 行 → **612 行、-84.6%**／5 CSS 合計 3,628 行で 349 行純減）、`index.html`（7 CSS `./` 統一・依存順読み込み）、`sw.js`（`eigo-quest-v33 → eigo-quest-v34`・`PRECACHE_ASSETS` 4 件追加・計 32 件）、`test/check-static.mjs`（CSS 構文・順序・プリキャッシュ検証追加）、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`
  - 無変更：`css/battle-record.css`、`css/theme-dark.css`、全 `js/*.js`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/47
- **備考**: 完全な見た目・振る舞い不変（Before/After `getComputedStyle` 差分 0 件）・ファイル削除 0 件。

