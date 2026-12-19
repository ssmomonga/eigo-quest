# Task #35: ダークモード対応

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 中学1年生が夜間や暗い部屋でも目が疲れにくく、魔導書・スペル『エイゴ』の RPG 世界観に馴染む **ダークモード** をアプリ全体へ導入する。
- 既存のライト配色（「Warm Study Paper & Ink」）を損なわず、ユーザーがいつでも快適にテーマを切り替えられるようにする。
- **テーマモード（3択）**：
  - `system`（**OS 設定連動・初期デフォルト**）：端末の `prefers-color-scheme: dark` に自動連動する。OS がライトなら従来通りライト、ダークなら自然にダーク表示となるため、既存ユーザーの体験を壊さず標準的な挙動になる。
  - `light`（ライト固定）：従来の明るい配色を常時適用する。
  - `dark`（ダーク固定）：ダークネイビー・インディゴ・スレート基調の暗い配色を常時適用する。
- **実効テーマの適用**：`<html>` 要素の `data-theme` 属性に実効テーマ（`'light'` または `'dark'`）を設定し、CSS 変数および個別コンポーネント配色を切り替える。
- **OS 設定変更の動的追従**：モードが `'system'` のとき、`matchMedia('(prefers-color-scheme: dark)')` の変更イベントを受け取ってリロードなしで実効テーマ（および `meta[name="theme-color"]`、ボタンの補助ラベル）を即時更新する（`'light'` / `'dark'` 固定時は追従しない）。

### UI / 演出 / データ保存
- **対象画面・範囲（アプリ全体）**：
  - 街画面（`#view-setup`）：上部アクションバー・オートセーブバナー・コンパクトステータスカード・主人公名入力フォーム・各設定パネル・選択カード・ランチバー
  - クイズ画面（`#view-quiz`）：ダンジョンヘッダー＆深度バー・ステータスバー・敵ステージ（既存ダーク調をベースに外枠・影を調整）・クイズカード・タイマーバー・タグ・フラグボタン（`⚑`/`⚐`）・過去10回履歴（`○`/`●`）・問題文・選択肢・文字入力フォーム・フィードバックパネル・アイテム開閉ボタン＆ドロップダウン
  - 結果画面（`#view-result`）：スコアカード・結果リング・EXP サマリー・連戦予告・今回の問題一覧
  - 戦績画面（`#view-records`）：上部バー・4タブ・ステータス（基本カード・アイテム・累計戦績・学習サマリー・称号リスト）・日別カレンダー（濃淡5段階・凡例スウォッチ・今日枠・選択枠・詳細ボックス）・連続ダンジョンランキング（上位1〜3位装飾・ピル・理由バッジ）・図鑑（ダンジョン図鑑・完全踏破カード・ボス図鑑アート背景・未撃破ボスシルエット）・問題一覧（統計ストリップ・絞り込みセレクト・チップ・リセットボタン・一覧行）
  - モーダル・オーバーレイ・通知：ヘルプモーダル（`#help-modal`）・クラウド同期UI＆競合解決モーダル（`#cloud-conflict-modal`）・復活オーバーレイ（`#revive-overlay`）・ボス出現バナー（`#boss-appear-overlay`）・ジャッジオーバーレイ（`#judge-overlay`）・グリモワフラッシュヒントポップアップ（`#hint-flash-popup`）・ドロップトースト（`#drop-toast`）・エフェクトトースト（`#effect-toast`）・レベルアップトースト（`#levelup-toast`）・レアフラッシュオーバーレイ（`#rare-flash-overlay`）・フッター（`.site-footer`）
- **切替 UI の配置・操作性**：
  - **街画面（`#view-setup`）上部アクションバー（`.setup-top-actions-right`）** に、`🏆 戦績`・`？ ヘルプ` と同列でコンパクトなテーマ切替ボタン（`#theme-toggle-btn`）を1つ配置する。
  - **1タップ循環切替**：`system`（自動）→ `dark`（ダーク）→ `light`（ライト）→ `system`（自動）の順に切り替える。スマホ 375px 幅でも折り返し・はみ出しが起きにくい省スペース構成とする。
  - **アイコン＋ラベル（色だけに頼らない）**：
    - `system`：`🌓 自動`
    - `dark`：`🌙 ダーク`
    - `light`：`☀️ ライト`
  - **タップ領域・アクセシビリティ**：`min-height: 44px`・`touch-action: manipulation` を確保し、`aria-label` および `title` に選択中モード・現在の実効テーマ・次の切替先を明記する（例：`テーマ: 自動（現在ダーク） — タップでダークに切替`）。
  - **クイズ画面には配置しない**：Task #1（クイズ画面シンプル化）および5段縦構成を崩さないため、クイズ画面（`#view-quiz`）にはテーマ切替ボタンを追加しない。街画面で設定したテーマがそのまま全画面に適用される。
- **保存先と Firebase 同期の扱い（端末ローカル専用）**：
  - 既存の `eigo_quest_settings_v1` 内に `theme` フィールド（`'system' | 'light' | 'dark'`、デフォルト `'system'`）を保存する。
  - **`soundEnabled` と同様に端末ローカル専用（Firebase クラウド同期対象外）** とする。理由：
    - 「夜はスマホでダーク、昼はPC/タブレットでライト」といった端末ごとの使い分けが可能。
    - 既存 `js/storage.js` の `soundEnabled` 除外パターンを拡張するだけで実装でき、Firestore スキーマ変更がゼロで完全後方互換。
    - 保存キーを増やさず、`eigo_quest_settings_v1` の管理を一元化できる。
  - `exportCloudSnapshot` では `soundEnabled` および `theme` を除外する。
  - `importCloudSnapshot` では、クラウドに仮に `theme` が含まれていても無視し、端末ローカルに保存されている `theme`（および `soundEnabled`）を保持する。
  - `saveSettings` では、`soundEnabled` または `theme` のみの変更であればクラウド同期通知（`notifyChange('settings')`）を発火させない。
  - 出題設定の保存時（`js/app.js`）にも `theme` を失わないよう含めて保存する。
- **FOUC（初回描画時の白いチラつき）防止**：
  - `index.html` の `<head>` 内にインライン `<script>` は置かず（将来の CSP 強化・外部スクリプト規約配慮）、超軽量の **外部同期スクリプト**（例：`./js/theme-init.js`、`sw.js` プリキャッシュ対象）を読み込み、CSS 描画前に `localStorage` から `theme` を検証読み取りして `document.documentElement.dataset.theme` と `<meta name="theme-color">` を設定する。
- **配色・視認性・コントラスト要件**：
  - **世界観**：ダークネイビー・インディゴ・スレート基調で魔導書・ネオン魔法の雰囲気に馴染み、低彩度で目に優しい配色とする（例：ページ背景 `#0B1220`〜`#0F172A` 系、カード面 `#152033`〜`#1B2840` 系、アクセントは視認性の高いブルー・エメラルド・アンバー・ローズ）。
  - **コントラスト比（WCAG AA 相当）**：通常テキスト（本文・ラベル・ボタン・補助説明・ミュート文字）は背景に対して **4.5:1 以上** を満たすこと。フォーカスリング（`:focus-visible`）もダーク背景で明確に識別できる明るさとする。
  - **個別要素の視認性配慮**：
    - **敵モンスター（SVG・WebP）**：既存の `.quiz-enemy-stage` がダーク背景（雑魚ネイビー／ボス紫〜臙脂）のため、モンスターの輪郭・発色・HPゲージはそのまま映える。暗背景に溶け込まないよう外枠・影を調整する。
    - **戦績図鑑の未撃破ボスシルエット**：現行の黒シルエット（`brightness(0) opacity(0.32)`）は暗背景に同化するため、ダーク時は明るいシルエット（反転・適度な透明度、またはコントラストの取れるシルエット背景）へ調整し、輪郭がクッキリ見えるようにする。撃破済みボスアート背景もダーク調グラデーションに合わせる。
    - **日別カレンダー濃淡（`is-lv0`〜`is-lv4`・凡例スウォッチ）**：ダーク背景で「0問（暗スレート）→ 多（鮮やかなエメラルド）」の5段階が明確に識別でき、日付・件数テキストが 4.5:1 以上で読める配色にする。
    - **`○`/`●` 履歴・フラグ `⚑`/`⚐`・HP ハート（満タン赤／空アウトライン）**：ダーク背景でも色・形状ともにはっきり判別できること（空ハートのアウトライン色やフラグ ON のゴールドハイライトが暗すぎないこと）。
    - **ランキング上位（1〜3位）・完全踏破カード**：明るい白寄りゴールド背景ではなく、ダーク背景に馴染む深みのあるゴールド／シルバー／ブロンズ調グラデーション＋枠線にする。
    - **既存クラウド同期 UI の未定義CSS変数解消**：`styles.css` の Task #28 スタイル（`--text-primary`, `--text-secondary`, `--bg-canvas`, `--brand-primary`, `--color-correct` 等）が未定義でライト固定フォールバックになっているため、`:root` / `[data-theme="dark"]` の定義済み変数へ統一してライト・ダーク両方で正しく切り替わるようにする。
  - **フォーム・ネイティブ UI / PWA / 印刷 / モーション**：
    - `<meta name="color-scheme" content="light dark">` を追加し、`html[data-theme="light"]` / `html[data-theme="dark"]` に `color-scheme` を設定して `<select>` のポップアップ・スクロールバー等を調和させる。
    - `<meta name="theme-color">` を実効テーマに応じて動的更新する（ライト：`#1B62D6`、ダーク：`#0F172A`）。`manifest.webmanifest` は既存ライト互換のまま変更しない。
    - `@media print` ではダークモード選択中でも可読性・インク節約のためライト配色（白背景・黒文字）で出力されるようにする。
    - `@media (prefers-reduced-motion: reduce)` を尊重し、テーマ切替に強いフラッシュや過度なアニメーションを入れない。

### エッジケース・制約
- **`localStorage` 無効・例外時**：`try / catch` で握りつぶし、`'system'` で起動してメモリ上の切替のみでエラーなく動作する。
- **破損データ・未知値**：`eigo_quest_settings_v1` の JSON 破損や `theme` の非文字列・未知値（例：`'sepia'`, `123`, `null` 等）は許可値ホワイトリスト（`'system'`, `'light'`, `'dark'`）で検証し、安全に `'system'` へフォールバックする。
- **`matchMedia` 非対応環境**：例外を出さず、`'system'` 時はライト扱いで安全に動作する。
- **リセット操作との独立性**：「成績をリセット」「戦績をリセット」を実行してもテーマ設定は **維持** する。
- **クラウド同期との独立性**：ログイン・同期・コンフリクト解決でクラウドデータを適用しても、端末のテーマ設定（および効果音設定）は上書きされない。古いクラウドスナップショット（`theme` なし）とも完全互換。
- **プライバシー・セキュリティ**：個人情報の収集・保存・外部送信は一切なし。外部ライブラリ追加なし。インライン `<script>` は使わず外部 `./js/theme-init.js` とする。

### 確認・承認メモ
- 人へ確認した論点・決定事項：`/tasklist-auto 35` 一括承認により Step 1 仕様を確定。
  - デフォルトモード：`system`（OS設定連動）
  - 切替 UI：街画面（`#view-setup`）上部アクションバーに1タップ循環ボタン（`🌓 自動` → `🌙 ダーク` → `☀️ ライト`）、クイズ画面はシンプル化維持のため非設置
  - 保存先・同期：既存 `eigo_quest_settings_v1` の `theme` フィールド（`soundEnabled` と同じ端末ローカル専用・Firebase 同期除外）
  - FOUC 防止：インライン `<script>` を避け、外部 `./js/theme-init.js` で初期適用
  - ファイル削除・ルール変更・破壊的互換変更・セキュリティ懸念・重大な解釈分岐：なし

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **新設（削除ファイルなし）**
  - `js/theme-init.js`（約 100〜120 行）：FOUC 防止の `<head>` 同期ロード用スクリプト。IIFE＋`window.EigoTheme` 公開、テーマ検証・`data-theme` / `meta[name="theme-color"]` 適用・OS `prefers-color-scheme` 動的追従・切替ボタン用ラベル/ARIA生成を担当。
  - `css/theme-dark.css`（約 300〜380 行）：`styles.css`（3,508 行）肥大化防止のため分離したダークモード専用スタイルシート。`color-scheme`・ダークセマンティック変数・個別ハードコード色の上書き・`#theme-toggle-btn` スタイル・`@media print` ライト強制出力・`prefers-reduced-motion` 配慮を集約。
- **変更（最小差分）**
  - `index.html`：`<meta name="color-scheme" content="light dark">` 追加、`<head>` に `<script src="./js/theme-init.js"></script>` と `<link rel="stylesheet" href="./css/theme-dark.css" />` 追加、`.setup-top-actions-right` 先頭に `#theme-toggle-btn` 追加。
  - `styles.css`：Task #28 クラウド同期 UI（L3402〜3479）の未定義 CSS 変数 5 種を実在トークンへ統一＋ライト側でコントラスト 4.5:1 未満だった最小 3 箇所（`--ink-muted`, `.btn-accent`, `.flag-btn.is-icon-only.is-flagged`）を微調整。
  - `css/battle-record.css`：ライト側でコントラスト 4.5:1 未満だったカレンダーセル `.br-cal-cell.is-lv3` / `.is-lv4`（および凡例スウォッチ）の最小 2 箇所を微調整。
  - `js/storage.js`（約 25〜35 行差分）：`soundEnabled` 除外ロジックを `theme` にも拡張（`stripLocalOnlySettings`）、`importCloudSnapshot` で端末ローカル `theme` 保持、`loadSettings` / `exportCloudSnapshot` 時の `lastCloudSettingsJson` 初期シード。
  - `js/app.js`（約 35〜45 行差分）：`state.theme` 管理・`persistSettings()` へ `theme` 追加・`#theme-toggle-btn` イベント配線・`updateThemeButton()`・`EigoTheme.subscribe()` 連動・`reloadStateFromStorage()` コメント同期。
  - `sw.js`：`PRECACHE_ASSETS` に `./css/theme-dark.css`・`./js/theme-init.js` を追加、`CACHE_NAME` を `eigo-quest-v27` → `eigo-quest-v28` へバンプ（`node scripts/bump-sw.mjs` 使用）。
- **テスト追記**
  - `test/check-static.mjs`：`theme-toggle-btn` の必須 ID 登録、`<head>` 読み込み順（`theme-init.js` が `styles.css` より前・`theme-dark.css` が `battle-record.css` の後）、`sw.js` `PRECACHE_ASSETS` 登録確認。
  - `test/test-unit.mjs`：`js/theme-init.js` 単体・異常値/例外耐性、`js/storage.js` の `theme` クラウド除外・ローカル保持・初回同期スキップ・リセット維持テスト。
  - `test/test-e2e.py`：ライト/ダーク/OS追従・FOUC防止・永続化・破損値耐性・リセット維持・全主要画面 375/768/1280px・WCAG AA 4.5:1 コントラスト自動実測・未撃破ボスシルエット検証。
- **無変更ファイル**：`manifest.webmanifest`（ライト互換維持）、`firestore.rules`（スキーマ変更ゼロ）、`js/cloud-sync.js`、`js/battle-stats.js`、`js/battle-record-ui.js`、`js/grading.js`、`data/*.js`。
- **削除対象**：なし（事前承認不要）。

### 詳細設計
- **モジュール責務分担・単方向依存（ゼロビルド・IIFE＋`window.*`・`./` 相対パス）**：
  - `js/theme-init.js`（`window.EigoTheme`）
    - 定数：`SETTINGS_STORAGE_KEY = 'eigo_quest_settings_v1'`、`VALID_MODES = ['system', 'dark', 'light']`（循環順と一致）、`DEFAULT_MODE = 'system'`、`THEME_COLORS = { light: '#1B62D6', dark: '#0F172A' }`。
    - 公開 API：`VALID_MODES`, `DEFAULT_MODE`, `normalizeMode(value)`, `getSystemTheme()`, `resolveEffectiveTheme(mode)`, `getMode()`, `getEffectiveTheme()`, `getNextMode(mode)`, `applyTheme(mode)`, `setMode(mode)`, `cycleMode()`, `getToggleLabelInfo(mode, effective)`, `subscribe(listener)`。
    - 起動同期処理：`<head>` の `<meta name="theme-color">` の直後・`styles.css` の前で同期ロードし、`localStorage` を `try/catch` で読み取って `theme` を検証（JSON 破損・非文字列・未知値・例外は `'system'`）。`document.documentElement.dataset.theme`（`'light' | 'dark'`）、`document.documentElement.dataset.themeMode`（`'system' | 'dark' | 'light'`）、`meta[name="theme-color"]` の `content` を即座に設定して FOUC を防止する。
    - OS 設定動的追従：`window.matchMedia('(prefers-color-scheme: dark)')` の存在チェックを行い、`addEventListener('change', ...)`（非対応環境は `addListener` フォールバック）を登録。`currentMode === 'system'` のときのみ再適用し、`subscribe` 登録先へ通知する（`matchMedia` 非対応時は例外なしで `'light'` 扱い）。
    - **永続化の単一化**：`js/theme-init.js` は起動時の読み取り専用とし、`localStorage` への書き込みは `js/app.js` の `persistSettings()` → `EigoStorage.saveSettings()` に一本化する（二重書き込み・ロジック重複を排除）。
  - `js/storage.js`（約 969 行からの最小差分）
    - `window.EigoTheme` には必須依存せず、`LOCAL_ONLY_SETTINGS_KEYS = new Set(['soundEnabled', 'theme'])` と `VALID_THEMES = new Set(['system', 'light', 'dark'])` を内部に持つ（`test-unit.mjs` の単独読み込み・単方向依存を完全維持）。
    - `stripSoundFromSettings()` を `stripLocalOnlySettings()` へ拡張し、`soundEnabled` と `theme` の両方を除外。
    - **`lastCloudSettingsJson` 初期シード（重要検収補強）**：既存では起動直後に `lastCloudSettingsJson === null` のため、初回に `soundEnabled` や `theme` のみを変更した際にも `notifyChange('settings')` が 1 回発火してしまう潜在問題がある。`loadSettings()` で `lastCloudSettingsJson === null` かつオブジェクト読込成功時に、および `exportCloudSnapshot()` 時に `lastCloudSettingsJson === null` なら `stripLocalOnlySettings` 後の JSON を初期シードする（`loadSettings()` の戻り値は不変）。
    - `exportCloudSnapshot()`：`soundEnabled` と `theme` を除外して返す。
    - `importCloudSnapshot()`：端末ローカル `currentSettings` の `soundEnabled`（boolean）および `theme`（`VALID_THEMES` に含まれる場合のみ）を保持してマージする。仮にクラウドスナップショットに `theme` が含まれていても無視する。旧スナップショット（`theme` なし）と完全互換。
    - `resetBattleRecord()` / `clearAllHistory()`：`eigo_quest_settings_v1` に触れないため `theme` は自動維持される。
    - `js/cloud-sync.js` の `isSameProgress()` は `settings` を比較しないため影響なし。
  - `js/app.js`（3,703 行からの最小差分）
    - `const Theme = global.EigoTheme || null;` を参照。`state.theme` は `Theme ? Theme.getMode() : normalizeFallback(saved.theme)` で初期化。
    - `persistSettings()` の保存オブジェクトへ `theme: state.theme` を追加（出題設定や音声切替時に `theme` を失わない）。
    - `els.themeToggleBtn = document.getElementById('theme-toggle-btn')` を追加。
    - `updateThemeButton()` で `Theme.getToggleLabelInfo(state.theme, effective)` を取得し、`textContent`・`aria-label`・`title`・`data-theme-mode` を安全に更新（例：`🌓 自動` / `aria-label="テーマ: 自動（現在ダーク） — タップでダークに切替"`）。
    - `#theme-toggle-btn` クリック時に `state.theme = Theme.cycleMode(); persistSettings(); updateThemeButton();` を実行。
    - `Theme.subscribe(...)` で OS 変更による再適用時に `updateThemeButton()` を呼ぶ（`state.theme` は `'system'` を維持）。
    - `reloadStateFromStorage()` では `soundEnabled` と同様 `state.theme` を上書きせず維持し、コメント更新＋`updateThemeButton()` 呼び出しを行う。
    - 初期化末尾（`updateSoundButton()` の直後）で `updateThemeButton()` を呼び出す。

- **CSS 設計・`styles.css` 未定義変数統一・配色トークンと WCAG AA 4.5:1 コントラスト設計**：
  - **読み込み順**：`styles.css` → `./css/battle-record.css` → `./css/theme-dark.css`。
  - **`styles.css` 修正（Task #28 未定義 CSS 変数 5 種の統一）**：
    - `--text-secondary`（L3402, L3447, L3479）→ `var(--ink-secondary)`
    - `--text-primary`（L3473）→ `var(--ink-primary)`
    - `--color-correct, #15803d`（L3406）→ `var(--success-ink)`
    - `--brand-primary, #1b62d6`（L3412, L3436）→ `var(--primary-ink)`
    - `--bg-canvas, #f8fafc`（L3461）→ `var(--bg-page)`
    - あわせて `.cloud-sync-status.is-offline, .is-error`（L3419）の `#b45309` → `var(--accent-ink)`、`.cloud-conflict-box.is-cloud`（L3466）の背景 → `var(--primary-soft)` へ統一（`--score-deg` は JS が動的に設定する変数のため対象外）。
  - **ライトモード既存低コントラスト最小調整（Warm Study Paper & Ink のトーン維持）**：
    - `styles.css`：`--ink-muted: hsl(215, 14%, 44%)`（白背景 **5.20:1** / subtle 背景 **4.61:1**、旧 3.37:1）、`.btn-accent` 背景 `hsl(26, 88%, 37%)`（白文字 **5.11:1**、旧 2.93:1）／hover `hsl(24, 90%, 30%)`（**7.20:1**）、`.flag-btn.is-icon-only.is-flagged` 文字 `hsl(32, 94%, 33%)`（**4.79:1**、旧 4.17:1）。
    - `css/battle-record.css`：`.br-cal-cell.is-lv3` 文字色 `var(--ink-primary)`（**7.51:1**、旧 2.05:1）、`.br-cal-cell.is-lv4`（および凡例スウォッチ）背景 `hsl(156, 68%, 28%)`（白文字 **5.47:1**、旧 4.02:1）。
  - **`css/theme-dark.css` ダークセマンティックトークン（`html[data-theme="dark"]`）**：
    - `color-scheme: dark;`（`html[data-theme="light"]` は `color-scheme: light;`）
    - 背景階層：`--bg-page: hsl(222, 47%, 8%)`（`#0b111e`）、`--bg-surface: hsl(220, 40%, 14%)`（`#151f32`）、`--bg-subtle: hsl(219, 34%, 19%)`（`#202c41`）、`--bg-hover: hsl(219, 32%, 24%)`（`#2a3751`）
    - テキスト：`--ink-primary: hsl(214, 32%, 94%)`（`#ebeff5`, surface上 **14.28:1**）、`--ink-secondary: hsl(215, 22%, 78%)`（`#bbc5d3`, surface上 **9.45:1** / subtle上 **8.04:1**）、`--ink-muted: hsl(215, 18%, 66%)`（`#99a6b8`, surface上 **6.67:1** / subtle上 **5.67:1**）
    - 枠線：`--border-subtle: hsl(218, 28%, 25%)`、`--border-strong: hsl(218, 24%, 36%)`
    - ブランド・状態色：
      - `--primary: hsl(217, 78%, 46%)`（`#1a60d1`, 白文字ボタン **5.77:1**）、`--primary-hover: hsl(217, 82%, 40%)`（白文字 **7.14:1**）、`--primary-soft: hsl(217, 52%, 20%)`、`--primary-ink: hsl(214, 95%, 80%)`（`#9cc6fc`, soft上 **7.81:1** / surface上 **9.34:1**）
      - `--success: hsl(156, 64%, 28%)`（白文字 **5.66:1**）、`--success-soft: hsl(156, 42%, 16%)`、`--success-ink: hsl(152, 72%, 72%)`（soft上 **8.68:1**）
      - `--danger: hsl(4, 72%, 44%)`（白文字 **5.80:1**）、`--danger-soft: hsl(4, 48%, 18%)`、`--danger-ink: hsl(4, 92%, 78%)`（soft上 **7.17:1**）
      - `--accent: hsl(32, 92%, 48%)`、`--accent-hover: hsl(32, 94%, 56%)`、`--accent-soft: hsl(32, 50%, 18%)`、`--accent-ink: hsl(38, 96%, 75%)`（soft上 **8.66:1**）
      - 影：`--shadow-sm` / `--shadow-md` / `--shadow-lg` は深めの黒系 `rgba(0, 0, 0, 0.35〜0.55)` に調整
      - フォーカスリング：`:focus-visible` は `outline-color: #60a5fa`（`--bg-surface` 上で明確視認）
  - **`css/theme-dark.css` で個別上書きする全ハードコード要素（調査済み 150 宣言を総点検）**：
    - 背景・ヘッダー：`body`（淡光グラデ → 低彩度インディゴ/パープル微光）、`.site-header`（半透明ネイビー）。
    - 街・設定画面：`.select-card.is-selected`（`var(--primary-soft)`）、`.check-box`（`var(--bg-subtle)`、選択時 `var(--primary)`＋`#fff`）、**`.launch-bar`（要注意：`styles.css` が `background: var(--ink-primary)` のためダークでは `#1f2a3d` 系の深スレート＋枠線＋白文字 **14.41:1** へ必ず上書き、`.launch-hint` も `hsla(214, 32%, 92%, 0.84)`）**、`.records-trigger-btn` / `:hover`、`.autosave-banner`（深ネイビーインディゴグラデ）。
    - ボタン・リンク・状態文字：`.btn-accent` / `:hover`（ダーク時 `background: hsl(30, 90%, 54%)`・`color: #0b111e` **7.61:1**）、`.btn-danger-outline`（`color: var(--danger-ink)`）、`.text-btn`（`color: var(--primary-ink)`）、`.stat-card.is-weak .stat-value`（`var(--danger-ink)`）、`.stat-card.is-mastered .stat-value`（`var(--success-ink)`）、`.quiz-timer-wrap.is-danger .quiz-timer-label`（`var(--danger-ink)`）。
    - クイズ・フィードバック・オーバーレイ：`.typing-input:focus`（`var(--bg-surface)`）、`.feedback-note`（`rgba(11, 17, 30, 0.45)`）、`.judge-mark`（`rgba(21, 31, 50, 0.94)`＋影と緑/赤枠）、`.flag-btn.is-icon-only.is-flagged`（ゴールド枠＋`hsl(42, 96%, 72%)` **8.40:1**）、`.hp-heart.is-filled`（`hsl(354, 86%, 64%)`）、`.hp-heart.is-empty`（`opacity: 0.72` でアウトライン視認性維持）、`.item-use-btn.is-rarity-rare:not(:disabled)`（暗金グラデ）、`.setup-item-chip.is-rare / .is-uncommon`（高コントラスト文字）、`.quiz-enemy-stage.is-mob / .is-boss`（暗背景に溶け込まない枠線・影調整）、`.quiz-card.is-boss-battle`（光彩影調整）、`.drop-toast.is-rare`・`.levelup-toast`（ダーク時 `color: #0b111e` で **8.76〜10.42:1** 確保）、`.help-modal-backdrop`（`rgba(2, 6, 23, 0.76)`）。
    - クラウド同期 UI：`.cloud-sync-status.is-synced / .is-syncing / .is-offline / .is-error`、`.cloud-auth-btn.is-signed-in`、`.cloud-conflict-box.is-cloud`（背景・枠線調整。文字色は `styles.css` の変数統一で自動対応）。
    - **`css/battle-record.css` のダーク上書き**：
      - `.br-tab-btn.is-active`（枠線）、`.br-cal-cell.is-selected`（リング影）、`.br-cal-detail`（枠線）、`.br-title-badge`（`var(--primary)`＋`#fff`）。
      - カレンダー 5 段階（`.br-cal-cell` & `.br-cal-swatch`）：`is-lv0`（`var(--bg-page)`）、`is-lv1`（`hsl(156, 42%, 16%)`, 文字 `var(--ink-primary)` **10.83:1**）、`is-lv2`（`hsl(156, 48%, 22%)`, 文字 `var(--ink-primary)` **7.72:1**）、`is-lv3`（`hsl(156, 56%, 48%)`, 文字 `#0b111e` **8.05:1**）、`is-lv4`（`hsl(156, 64%, 62%)`, 文字 `#0b111e` **11.07:1**）。
      - ランキング上位：`.br-rank-card.is-top1`（深みのある暗金グラデ＋金枠）・`is-top2`（銀枠＋暗スレート）・`is-top3`（銅枠＋暗スレート）。
      - 図鑑：`.br-dex-card.is-complete`（暗金グラデ＋金枠）、`.br-boss-art`（暗ネイビー〜インディゴ放射グラデ）、`.br-boss-art.is-silhouette`（暗スレート背景＋控えめ枠）、`.br-boss-art.is-silhouette svg`（`filter: brightness(0) invert(1) opacity(0.32)` で輪郭クッキリ・WebP 通信ゼロ維持）。
    - **テーマ切替ボタン `#theme-toggle-btn`（`.theme-toggle-btn`）**：`.records-trigger-btn` / `.help-trigger-btn` と同列で `min-height: 44px`・`touch-action: manipulation`・`white-space: nowrap`・`border-radius: var(--radius-pill)`。`@media (max-width: 480px)` では `.setup-top-actions-right` の 3 ボタンが 375px 幅（コンテンツ幅約 335px）に収まるよう `padding: 6px 10px; font-size: 0.82rem; gap: 6px;` に調整する。
    - **印刷用ライト強制（`@media print`）**：`html`, `html[data-theme="dark"]` に対して `color-scheme: light` とライト変数一式を再適用し、`body` を白背景・黒文字・背景画像なし・影なしにして出力。
    - **モーション配慮**：`@media (prefers-reduced-motion: reduce)` で `.theme-toggle-btn` 等のトランジションを無効化。

- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - 街画面 `.setup-top-actions-right` のみ配置し、クイズ画面（`#view-quiz`）には追加しない（Task #1 のシンプル化・5段縦構成を厳守）。
  - 1タップ循環切替：`system`（`🌓 自動`）→ `dark`（`🌙 ダーク`）→ `light`（`☀️ ライト`）→ `system`。
  - `aria-label`・`title` に「選択中モード・現在実効テーマ・次の切替先」を明記（例：`テーマ: 自動（現在ダーク） — タップでダークに切替`）。
  - 効果音・BGM・英語読み上げへの変更・競合は一切なし。

- **`sw.js` キャッシュ更新方針**：
  - `PRECACHE_ASSETS` に `'./css/theme-dark.css'` と `'./js/theme-init.js'` を登録。
  - 実装完了後に `node scripts/bump-sw.mjs` で `CACHE_NAME` を `eigo-quest-v27` → `eigo-quest-v28` へバンプし、`scripts/check-release.mjs` で未登録・バンプ漏れ 0 件を確認する（`scripts/bump-sw.mjs`・`scripts/check-release.mjs` とも `css/*.css`・`js/*.js` を自動検出するため完全互換）。

### 実装ステップ
1. `js/theme-init.js` を新規作成（`window.EigoTheme`、同期初期適用、`matchMedia` 追従、`theme-color` 更新、ラベル/ARIA生成）。
2. `styles.css` の Task #28 未定義 CSS 変数 5 種統一＋クラウド同期ステータス/ボックス変数化＋ライト側低コントラスト最小 3 箇所調整。
3. `css/battle-record.css` のカレンダー `is-lv3`/`is-lv4` ライト側コントラスト最小 2 箇所調整。
4. `css/theme-dark.css` を新規作成（`color-scheme`・ダーク変数・全ハードコード色上書き・`battle-record.css` ダーク対応・`#theme-toggle-btn`・375px調整・`@media print` ライト強制・`prefers-reduced-motion`）。
5. `index.html` へ `meta[name="color-scheme"]`、`./js/theme-init.js`、`./css/theme-dark.css`、`#theme-toggle-btn` を追加。
6. `js/storage.js` を最小差分で更新（`stripLocalOnlySettings`・`loadSettings`/`exportCloudSnapshot` 初期シード・`importCloudSnapshot` での `theme` ローカル保持）。
7. `js/app.js` を最小差分で更新（`state.theme`・`persistSettings()`・`updateThemeButton()`・クリック＆`subscribe`・`reloadStateFromStorage()` コメント同期）。
8. `sw.js` の `PRECACHE_ASSETS` へ `./css/theme-dark.css`・`./js/theme-init.js` を追加し、`node scripts/bump-sw.mjs` で `CACHE_NAME` をバンプ。
9. `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` へ回帰テストを追記し、`node test/check-all.mjs` と `node scripts/check-release.mjs` で全件 PASS を確認。

### 検証計画
- **コードレビュー重点観点**：
  - `styles.css` への変更が最小差分に留まっているか、`.launch-bar` / `.check-box` / `.typing-input:focus` / `.feedback-note` / `.judge-mark` / `.drop-toast.is-rare` 等のライト前提色がダーク上書きから漏れていないか。
  - `js/theme-init.js` にインラインイベント・`localStorage` 例外未捕捉・`matchMedia` 非対応クラッシュがないか。
  - `js/storage.js` で `soundEnabled` と `theme` の両方がクラウド除外・ローカル保持され、ログイン直後初回テーマ切替でも同期が誤発火しないか。
  - クイズ画面（`#view-quiz`）にテーマ切替ボタンが混入していないか、ヘルプモーダルにレア度表記が増えていないか。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - `js/theme-init.js` の構文・禁止パターン、`css/theme-dark.css` のブレース整合性、`theme-toggle-btn` ID 存在・重複なし、`<head>` 内ロード順（`theme-init.js` が `styles.css` より前・インライン `<script>` なし・`theme-dark.css` が `battle-record.css` より後）、`sw.js` `PRECACHE_ASSETS` 登録・`./` 相対パス統一。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - `js/theme-init.js`：`system -> dark -> light -> system` 循環、`localStorage` 破損 JSON・未知値・例外フォールバック、`matchMedia` 非対応フォールバック、`system` 時のみ OS 変更追従、`meta[name="theme-color"]` 更新、ボタンラベル/ARIA生成。
  - `js/storage.js`：`exportCloudSnapshot()` で `soundEnabled`/`theme` 除外、`importCloudSnapshot()` でクラウド `theme` 無視＆ローカル `theme` 保持、`loadSettings()` 後の初回 `theme` のみ変更で `onChange` 非発火、出題設定変更時は `onChange` 発火、`resetBattleRecord()`/`clearAllHistory()` 後の `theme` 維持、`isSameProgress` 影響なし。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - **FOUC 防止・永続化・OS追従**：`page.emulate_media(color_scheme="dark" / "light")` で `system` モード追従、`dark` / `light` 固定時は非追従、`DOMContentLoaded` 時点で `data-theme` と `meta[name="theme-color"]` が適用済み、リロード永続化、`localStorage` 破損値フォールバック、リセット維持。
  - **全主要画面 × ライト/ダーク × 375/768/1280px 横スクロールなし**：街画面（`#theme-toggle-btn` 44px 以上・375px で重なり/はみ出しなし）・クイズ画面（選択/入力/ボス/正解/不正解・`#theme-toggle-btn` 非設置）・結果画面・戦績画面 4 タブ＆図鑑両モード・ヘルプモーダル・クラウド同期モーダル（表示切替確認）。
  - **WCAG AA 4.5:1 コントラスト比自動実測**：ライト・ダーク双方で主要本文・`--ink-muted`・ボタン（`.btn-primary`, `.btn-accent`, `.btn-danger-outline`, `.text-btn`, `#theme-toggle-btn`）・`.launch-bar`・タグ・フラグ・カレンダー 5 段階・クラウド同期ステータス・`.drop-toast.is-rare`・`.levelup-toast` を Playwright 上で実測検証。
  - **戦績図鑑シルエット ＆ 印刷**：ダーク時の `.br-boss-art.is-silhouette svg` のフィルタ適用と未撃破 `<img>` 0 件維持、`emulate_media(media="print")` で白背景・黒文字出力。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - 既存 XSS / 外部通信 / `pageerror` 0 件回帰に加え、`eigo_quest_settings_v1.theme` へ `<script>`・極端長文字列・数値・オブジェクト等を入れても安全に `'system'` へフォールバックし DOM へ未エスケープ出力されないこと。
- **リリース前チェック**：`node scripts/check-release.mjs`（PASS / FAIL 0 件）。
- **回帰テスト追記**：上記を `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` へ常設追記。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- 検収メモ・人へ確認した論点：
  - **補強点1（`styles.css` 肥大化回避）**：既存 `styles.css` が 3,508 行のため、ダークモード配色・上書き・印刷ライト強制・切替ボタンを `css/theme-dark.css` へ分離した。
  - **補強点2（`lastCloudSettingsJson` 初期シード）**：`js/storage.js` で起動直後 `lastCloudSettingsJson` が `null` だと、ログイン後の初回 `theme` / `soundEnabled` 切替でも同期が 1 回誤発火してしまう潜在問題を発見。`loadSettings()` / `exportCloudSnapshot()` での初期シードを計画へ組み込んだ。
  - **補強点3（既存ライト＆ダークのコントラストトラップ）**：`.launch-bar` が `background: var(--ink-primary)` のためダーク上書き必須であることを特定。またライト側でも `--ink-muted`（3.37:1）・`.btn-accent`（2.93:1）・`.flag-btn.is-icon-only.is-flagged`（4.17:1）・`.br-cal-cell.is-lv3`（2.05:1）・`.br-cal-cell.is-lv4`（4.02:1）が 4.5:1 未満だったため、既存ライトのトーンを壊さない最小調整で両テーマ 4.5:1 以上を達成する計画とした。
  - **補強点4（未定義 CSS 変数実査）**：`styles.css` 内の未定義変数は Task #28 クラウド同期 UI の 5 種（`--bg-canvas`, `--brand-primary`, `--color-correct`, `--text-primary`, `--text-secondary`）のみ、`css/battle-record.css` は 0 件であることを全件スキャンで確認した（`--score-deg` は JS 動的設定変数）。
  - **停止条件該当なし**：ファイル削除・ルール変更・破壊的互換変更・セキュリティ懸念・重大な解釈分岐なし。`/tasklist-auto 35` 事前承認済みとして Step 3（`code-agent`）へ進行可。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口 ＋ 2往復差し戻し修正 → 合格）
- **1往復目指摘（解消済み）**：
  - **Critical-1**：ダークモード `.judge-exp-badge`（通常時）が `--ink-primary` 反転により白文字×白背景（1.15:1）で判読不能 → `#1f2a3d` 背景・`#fff` 文字（14.41:1）および `.is-damage`（5.80:1）／`.is-blocked`（7.30:1）の詳細度維持で解消。
  - **Major-1**：`.judge-exp-badge.has-bonus` 低コントラスト（ダーク 2.72:1 / ライト 2.93:1）→ ダーク 7.61:1 / ライト 5.11:1 へ修正。
  - **Major-2**：ダークモード選択時の印刷（`@media print`）で `.launch-hint` が消失（1.17:1）→ `#374151 !important`（10.31:1）で解消。
  - **Major-3**：ダーク `.levelup-toast .levelup-kicker`（4.31:1）→ 7.90:1 へ修正。
  - **Major-4**：ダーク `.br-dex-card.is-complete .br-dex-card-head`（4.34:1）→ 6.14:1 へ修正。
  - **追加補強**：ダーク `.buff-pill.is-overdrive`（6.14:1）／`.is-streak`（6.65:1）、`js/storage.js` `stripLocalOnlySettings()` の `UNSAFE_OBJECT_KEYS` 除外＆キーソート正規化、回帰テスト追記。
- **2往復目指摘（解消済み）**：
  - **Major-1**：ダーク選択時の `@media print` でハードコード暗色背景（`.autosave-banner`, `.br-cal-cell.is-lv1/2`, `.br-rank-card.is-top1〜3`, `.br-dex-card.is-complete`, `.br-boss-art.is-silhouette`）が残留（1.37:1〜2.35:1）→ `css/theme-dark.css` のダーク配色ルール一式を `@media not print { ... }` でラップして印刷時はライト配色へ一括復帰、印刷 E2E 回帰テスト（`set_media_and_wait` / `assert_dark_print`）を追記し解消。
- **最終残存指摘**：**Critical 0 件 / Major 0 件 / Minor 5 件（非ブロッカー）**
  - `@media print` 内 `transition: none !important` 未指定、E2E `set_media_and_wait` 80ms 待機、印刷 `body` セレクタ対称性、既存ライトモード側の一部低コントラスト（Task #35 スコープ外・別タスク候補）、`check-static.mjs` の既存 `<link>` 相対パス WARN 1 件・装飾要素。

### 実施項目・コマンド・結果（最終再検証 PASS）
- 静的・構文チェック（`node test/check-static.mjs`）：**30 PASS / 0 FAIL**（JS 12 本・CSS 3 本［539/125/93 ペア］・HTML ID 重複 0［208 件］・必須 ID 47 件・`<head>` 順＆インライン script 0・`sw.js` 21 件 OK・既存 `<link>` WARN 1 件）
- ロジック単体検証（`node test/test-unit.mjs`）：**26 PASS / 0 FAIL**（Task #35 テーマ管理・クラウド除外・キー順非依存・プロトタイプ汚染除外 5/5 PASS）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**19 PASS / 0 FAIL**（FOUC 防止・OS 動的追従・375/768/1280px 横スクロール 0・WCAG AA 4.5:1・印刷ライト復帰回帰・外部通信 0・`pageerror` 0）
- 一括試験ランナー（`node test/check-all.mjs`）：**3/3 PASS（計 75 PASS / 0 FAIL）**
- リリース前チェック（`node scripts/check-release.mjs`）：**4 PASS / 0 WARN / 0 FAIL**（`sw.js`: `eigo-quest-v27 -> eigo-quest-v28`）
- 追加深掘り検証（scratch）：未定義 CSS 変数 0 件（JS 動的 `--score-deg` 除く）、ダーク画面＆印刷時実測すべて 4.5:1 以上（`.autosave-banner` 15.38:1、`.br-cal-cell.is-lv1` 15.35:1 / `is-lv2` 12.56:1、`.br-rank-card.is-top1` 17.04:1、`.br-dex-card.is-complete` 17.21:1、未撃破シルエット淡背景・`invert(1)` なし）。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- **教訓 1**：ダークモードでは `var(--ink-primary)` 背景＋`#fff` 文字の既存コンポーネント（`.launch-bar`, `.judge-exp-badge`）が反転で白文字×白背景になりやすい。また `@media not print` でダーク配色を分離することで、ハードコード暗色背景の印刷漏れを構造的に防げる。
- **教訓 2**：`test/test-e2e.py` にコントラスト自動実測・印刷ライト復帰回帰チェックを常設化済み。既存ライト側の低コントラスト要素は別タスク候補として管理する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル（新設 3 件・変更 11 件・削除 0 件）**：
  - 新設：`js/theme-init.js`（`window.EigoTheme`）、`css/theme-dark.css`、`docs/tasks/35-dark-mode.md`
  - 変更：`index.html`、`styles.css`、`css/battle-record.css`、`js/storage.js`、`js/app.js`、`sw.js`（`eigo-quest-v27 → eigo-quest-v28`）、`test/check-static.mjs`、`test/test-unit.mjs`、`test/test-e2e.py`、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`
- **PR URL**：Step 5 実行時に発行（下記 PR 参照）
- **備考**：`/tasklist-auto 35` により Step 1〜6 を 5 体エージェントリレーで実施。Step 4 の 2 往復修正で Critical 0 / Major 0・全 75 テスト PASS 達成。
