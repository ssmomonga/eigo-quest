# Task #51: 戦績画面の「問題一覧」を「学習記録」に変更し、左端デフォルト選択にする

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 戦績画面（`#view-records`）で学習の振り返りに最もよく使うタブ **「問題一覧」** を **「学習記録」** に改称し、タブバー（`#br-tabs`）の **左端（先頭）** に配置してデフォルト選択タブとする。
- **タブ並び順（左から右）**：
  1. `学習記録`（`#br-tab-questions` / `data-br-tab="questions"`）— **デフォルト選択**
  2. `ステータス`（`#br-tab-status` / `data-br-tab="status"`）
  3. `日別・順位`（`#br-tab-daily` / `data-br-tab="daily"`）
  4. `図鑑`（`#br-tab-dex` / `data-br-tab="dex"`）
  ※既存3タブの相対順序は維持する。
- **通常時（街画面から戦績画面を開いたとき）**：
  - `openDefaultTab({ dungeonLocked: false })` により `学習記録` タブ（`#br-panel-questions`）が選択・表示される。
  - 初期50件＋「さらに50件を表示」段階描画・絞り込み（`#filter-flag` / `#filter-difficulty`）・3段階累積フラグ操作（`#50`）・難易度バッジ（`#47`）・リセット／苦手復習ボタンは従来どおり動作する。
- **ダンジョン攻略中（`#37`：`dungeonLocked === true`）の挙動（ユーザー確定方針）**：
  - 攻略中に戦績画面を開いたときも、**`学習記録` タブ（ロック案内付き）をデフォルトで開く**。
  - 従来どおり攻略中の **問題一覧データ・絞り込み・リセット・苦手復習の閲覧／操作は一切不可** とする：
    - `#br-questions-locked-notice`（ロック案内）を表示
    - `#br-questions-content`（問題一覧・絞り込み・リセット・苦手復習）を非表示（`hidden`）
    - `hooks.onRenderQuestionsTab()` は `dungeonLocked === true` の間は呼び出さない（問題データのDOM展開も防ぐ）
    - `#records-reset-level-btn` / `#records-reset-btn` / `#records-practice-weak-btn` は `disabled = true` かつ `hidden = true`
  - ユーザーはタブバーの `ステータス` / `日別・順位` / `図鑑` をタップして通常どおり閲覧でき、`← クイズに戻る` で元のクイズ画面（タイマー停止／再開・入力保持）へ復帰できる。
- **文言変更（「問題一覧」→「学習記録」）の対象範囲**：
  - `index.html`：
    - `#records-open-btn` の `title` 属性（例：`戦績・学習記録・ステータス・図鑑`）
    - `#br-tab-questions` の表示ラベル：`問題一覧` → `学習記録`
    - `#br-dungeon-lock-banner`：`🔒 ダンジョン攻略中のため「問題一覧」とリセット・苦手復習はロックされています。` → `🔒 ダンジョン攻略中のため「学習記録」とリセット・苦手復習はロックされています。`
    - `#br-questions-locked-notice`：`🔒 ダンジョン攻略中のため、問題一覧は閲覧できません。ダンジョンをクリアまたは帰還した後に確認してください。` → `🔒 ダンジョン攻略中のため、学習記録は閲覧できません。ダンジョンをクリアまたは帰還した後に確認してください。`
    - `#br-panel-questions` 内の見出し `h2.panel-title`：`学習記録・問題一覧` → `学習記録`
    - ヘルプモーダル（`#help-modal` 内セクション5）：`戦績の問題一覧` → `戦績の学習記録`、`街画面や問題一覧` → `街画面や学習記録`
  - `js/battle-record-ui.js`：
    - `applyDungeonLockUi()` のタブラベル：`locked ? '🔒 学習記録' : '学習記録'`

### UI / 演出 / データ保存
- **HTML ID / `data-*` 属性の維持**：後方互換性のため、既存 ID（`#br-tab-questions`・`#br-panel-questions`・`#br-questions-locked-notice`・`#br-questions-content`）および `data-br-tab="questions"` は変更しない。
- **初期マークアップ状態**：JS 初期化前のちらつき防止のため、`index.html` 側で `#br-tab-questions` に `is-active` と `aria-selected="true"` を付与し、`#br-panel-questions` から `hidden` を外す（`#br-tab-status` は `is-active` なし・`aria-selected="false"`、`#br-panel-status` に `hidden` を付与）。
- **ロック状態時のタブ視覚スタイル（ライト／ダーク・375px 対応）**：
  - 攻略中に `学習記録` タブがアクティブ表示されているとき、`.br-tab-btn.is-active.is-locked`（または `:disabled` との併用）で「現在開いているロック中タブ」であることが分かり、他タブ（`ステータス` 等）と区別できる視認性（WCAG AA 4.5:1 相当）を確保する。
  - タブ4個が 375px 幅の 4 列グリッド（`.br-tabs`）で折り返し・はみ出し・横スクロールを起こさず、最小タップ高さ `44px` 以上を維持すること（`学習記録` は4文字のため既存幅に収まるが、`🔒 学習記録` 表示時の折り返し・崩れを要確認）。
- **データ保存・セキュリティ**：
  - `localStorage`・Cloud Firestore・`firestore.rules`・問題データ・`window.EigoBattleRecordUI` 公開 API への変更はなし（完全互換）。
  - 個人情報収集・外部送信なし。動的描画の変更はなく、`textContent` / `escapeHtml()` 原則を維持する。

### エッジケース・制約
- **攻略中の `disabled` 属性とタブ復帰**：
  - 攻略中は `#br-tab-questions` の `disabled = true` / `aria-disabled="true"` / `.is-locked` を維持する（既存 `#37`・`#47` のテスト互換および「閲覧ロックされている」明確な状態表現のため）。
  - 戦績画面を開いた直後は `学習記録` パネル（ロック案内表示）が開いている。別タブ（`ステータス` 等）へ切り替えた後は `🔒 学習記録` ボタンが `disabled` のため押して戻れないが、戦績画面を閉じて開き直せば再びデフォルトで `学習記録`（ロック案内）が開く。
- **攻略中のプログラム迂回防御（`setActiveTab('questions')`）**：
  - `dungeonLocked === true` 中に `setActiveTab('questions')` を呼ばれた場合も、`uiState.activeTab === 'questions'` のまま **ロック案内（`#br-questions-locked-notice`）のみ表示し、`#br-questions-content` は `hidden`・`onRenderQuestionsTab()` は呼ばない** ことで問題内容の漏えいを完全に防ぐ。
- **既存テストへの影響（Step 2 / Step 3 で更新必須）**：
  - `test/test-e2e.py` L610：戦績画面の初期表示タブが `#br-panel-status` → `#br-panel-questions` に変わる。
  - `test/test-e2e.py` L1672：攻略中に戦績画面を開いたときの初期表示タブが `#br-panel-status` → `#br-panel-questions`（かつ `#br-questions-locked-notice` 可視・`#br-questions-content` 非可視）に変わる。
  - `test/test-e2e.py` L1683–1685：攻略中の `setActiveTab('questions')` 迂回テストの期待値が `active_tab == "status"` → `active_tab == "questions"` かつ `#br-questions-content` 非可視・`#br-questions-locked-notice` 可視に変わる。
  - `test/test-e2e.py` L1673・L3111：`#br-tab-questions` の `is_disabled()` 検証は、上記 `disabled = true` 維持方針によりそのまま PASS 見込み。
  - `test/test-e2e.py` L784–785 ほか：明示的に `#br-tab-status` 等をクリックしている箇所は問題なく動作見込み。
  - `test/test-unit.mjs`：直接 `openDefaultTab` / `getActiveTab` / `dungeonLocked` を検証する既存テストはなし（コメント文言 `問題一覧` のみ必要に応じ整理）。
- **対象外（非スコープ）**：
  - 問題一覧パネル内部のフィルタ仕様・並び順・50件段階描画・フラグUI・難易度バッジ・リセット仕様は変更しない。
  - `js/screens-ui.js` / `js/app.js` / `js/quiz-ui.js` のロジック変更は不要（ただし `js/screens-ui.js` のコメント等、軽微な表記整理のみ任意）。

### 確認・承認メモ
- 人へ確認した論点・決定事項（`/tasklist-auto 50,51` にて確定済み）：
  1. タブ名：`問題一覧` → `学習記録`
  2. タブ並び順・デフォルト選択：`学習記録` → `ステータス` → `日別・順位` → `図鑑`（左端 `学習記録` をデフォルト選択）
  3. ダンジョン攻略中（`#37`）のデフォルト表示：ロック案内付きのまま `学習記録` タブを開く（問題一覧データ・リセット・苦手復習は不可、タブ切替で他3タブを閲覧可能）

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
※新規ファイル作成・ファイル削除なし（最小差分、`js/screens-ui.js` / `js/app.js` / `js/quiz-ui.js` / `data/*` / `firestore.rules` は無変更）
- `index.html`：タブ並び順変更、初期アクティブ／`hidden` 状態更新、「問題一覧」→「学習記録」文言同期（`#records-open-btn`, `#br-tab-questions`, `#br-dungeon-lock-banner`, `#br-questions-locked-notice`, `h2.panel-title`, `#help-modal`）
- `js/battle-record-ui.js`：`uiState.activeTab` デフォルト変更、`openDefaultTab` / `setActiveTab` / `setDungeonLock` / `renderActiveTab` / `applyDungeonLockUi` の更新
- `css/battle-record.css`：`.br-tab-btn.is-active.is-locked`（ロック中アクティブタブ視認性）および `@media (max-width: 480px)` 375px 幅の `🔒 学習記録` 表示調整
- `css/theme-dark.css`：ダークモード時の `.br-tab-btn.is-active.is-locked`（WCAG AA 4.5:1 以上）
- `sw.js`：`CACHE_NAME` を `'eigo-quest-v40'` → `'eigo-quest-v41'` へバンプ（`PRECACHE_ASSETS` は変更なし）
- `test/test-unit.mjs`：`BattleRecordUI` のデフォルトタブ・`dungeonLocked` 時ロック案内＆`onRenderQuestionsTab` 非呼び出しの回帰テスト追記
- `test/test-e2e.py`：既存期待値更新（L610, L1672, L1683-1685）＋タブ順・再オープン・`375px` ライト／ダーク・`🔒 学習記録` 視認性・WCAG AA コントラスト確認

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - `localStorage`・Cloud Firestore・`firestore.rules`・`window.EigoBattleRecordUI` 公開 API・既存 DOM ID（`#br-tab-questions`, `#br-panel-questions`, `#br-questions-locked-notice`, `#br-questions-content`, `data-br-tab="questions"`）はすべて維持し、完全後方互換とする。
  - `js/battle-record-ui.js` の詳細挙動：
    1. `uiState.activeTab` の初期値を `'status'` → `'questions'` に変更（L23）。
    2. `applyDungeonLockUi()`（L917）のタブラベルを `locked ? '🔒 学習記録' : '学習記録'` に変更。`disabled = locked`・`aria-disabled`・`is-locked`・`dungeonLockBanner.hidden = !locked`・`questionsLockedNotice.hidden = !locked`・`questionsContent.hidden = locked`・リセット／苦手復習の `disabled = true` ＆ `hidden = true` は維持する。
    3. `setDungeonLock(locked)`（L947-953）：`if (uiState.dungeonLocked && uiState.activeTab === 'questions') { uiState.activeTab = 'status'; }` を削除し、攻略中でも `'questions'` のままロック案内状態にする。
    4. `renderActiveTab()`（L955-972）：冒頭の `'questions'` → `'status'` 強制フォールバックを削除。`else if (uiState.activeTab === 'questions' && !uiState.dungeonLocked)` ガードは維持し、攻略中は `hooks.onRenderQuestionsTab()` を絶対に呼ばず、`#br-questions-content` は非表示・`#br-questions-locked-notice` は表示のままにする。
    5. `setActiveTab(tabId)`（L974-982）：`valid` を `['questions', 'status', 'daily', 'dex']`（未指定／不正値フォールバック `'questions'`）とし、攻略中の `'questions'` → `'status'` 強制変換を削除。プログラム経由で `setActiveTab('questions')` を呼ばれた場合もロック案内のみ表示し、問題データは描画しない。
    6. `openDefaultTab(options)`（L984-997）：`uiState.activeTab = 'questions';` に変更。街から開いたときは問題一覧を描画し、攻略中に開いたときは `学習記録`（ロック案内付き）を開く。
    7. `bindEvents()`（L1000-1006）：`if (!btn || btn.disabled) return;` を維持。攻略中に `ステータス` 等へ切り替えた後は `disabled` の `#br-tab-questions` をクリックして戻れない既存 `#37` 仕様を維持し、戦績画面を閉じて開き直すと再び `学習記録`（ロック案内）が開く。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - `index.html` の初期状態を JS 読み込み前でもちらつかないよう更新：
    - `#records-open-btn` の `title`：`戦績・ステータス・図鑑・問題一覧` → `戦績・学習記録・ステータス・図鑑`
    - `#br-tabs` の並び順を `学習記録`（`is-active`, `aria-selected="true"`） → `ステータス`（`is-active` なし, `aria-selected="false"`） → `日別・順位` → `図鑑` に変更
    - `#br-panel-status` に `hidden` を付与し、`#br-panel-questions` から `hidden` を外す
    - 文言同期：`#br-dungeon-lock-banner`、`#br-questions-locked-notice`、`#br-panel-questions` 内 `h2.panel-title`（`学習記録`）、`#help-modal` セクション 5（2箇所：`戦績の学習記録`・`街画面や学習記録`）
  - `css/battle-record.css` & `css/theme-dark.css`：
    - `.br-tab-btn.is-active.is-locked`（および `:disabled` 併用）を追加し、攻略中に開いているロック中タブであることが非アクティブの他タブと明確に区別でき、ライト／ダーク両方で WCAG AA 4.5:1 以上を満たすスタイルにする（例：`opacity: 1`、`background: var(--bg-surface)`、`color: var(--ink-secondary)`、`border: 1px dashed var(--border-strong)`、`cursor: not-allowed`）。
    - `375px` 幅の `@media (max-width: 480px)` で `.br-tab-btn` の 4 列グリッドが `🔒 学習記録` 表示時もはみ出し・横スクロールゼロかつ最小タップ高さ `44px` 以上になるよう調整する。
  - XSS・安全性：新規の `innerHTML` 挿入なし（`textContent` 更新のみ）。音声競合への影響なし。
- **`sw.js` キャッシュ更新方針**：
  - `CACHE_NAME` を `'eigo-quest-v40'` → `'eigo-quest-v41'` へバンプする（新規ファイルなしのため `PRECACHE_ASSETS` は無変更）。

### 実装ステップ
1. `index.html` のタブ並び順・初期アクティブ/`hidden`・全「問題一覧」→「学習記録」文言を更新する。
2. `js/battle-record-ui.js` のデフォルトタブと `dungeonLocked` 時の `'questions'` ロック案内維持ロジック・タブラベル（`'🔒 学習記録'` / `'学習記録'`）を更新する。
3. `css/battle-record.css` および `css/theme-dark.css` に `.br-tab-btn.is-active.is-locked` と 375px 幅の視認性調整を追加する。
4. `sw.js` の `CACHE_NAME` を `'eigo-quest-v41'` へバンプする。
5. `test/test-unit.mjs` に `EigoBattleRecordUI` の回帰テスト（デフォルトタブ・ロック時の `onRenderQuestionsTab` 非呼び出し・解除後復帰）を追加する。
6. `test/test-e2e.py` の期待値（L610, L1672, L1683-1685）を更新し、タブ並び順・切替＆再オープン・`375px` ライト／ダーク・`🔒 学習記録` 視認性／コントラスト検証を追記する。
7. `node test/check-all.mjs`、`node scripts/bump-sw.mjs --check`、`node scripts/check-release.mjs` を実行して全件 PASS を確認する。

### 検証計画
- **コードレビュー重点観点**：
  - `dungeonLocked === true` 中に `onRenderQuestionsTab()` が一切呼ばれず、`#br-questions-content` が非表示・リセット／苦手復習が無効＆非表示であること（情報漏えい・誤操作防止）。
  - 既存 DOM ID / `data-br-tab="questions"` / `window.EigoBattleRecordUI` 公開 API の後方互換性が保たれていること。
  - 変更箇所の「問題一覧」文言の取りこぼしがないこと。
  - `.br-tab-btn.is-active.is-locked` のライト／ダーク両テーマ視認性（WCAG AA 4.5:1 以上）と `375px` 幅の折り返し・タップ領域 `44px` 以上。
- **静的・構文チェック（`node test/check-static.mjs`）**：全 JS 構文、CSS `{}` 一致、`index.html` 必須 ID、`sw.js` キャッシュ整合 PASS。
- **ロジック単体検証（`node test/test-unit.mjs`）**：新規追加の `BattleRecordUI` 回帰テストを含め全件 PASS。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 街から戦績を開いた初期タブが `学習記録`（`#br-panel-questions`）、タブ順が `学習記録` → `ステータス` → `日別・順位` → `図鑑`。
  - 攻略中に戦績を開いた初期タブが `学習記録`（ロック案内表示・`#br-questions-content` 非表示・リセット／苦手復習非表示・`#br-tab-questions` に `🔒 学習記録`）。
  - `setActiveTab('questions')` 迂回時もロック案内維持・`#br-questions-content` 非表示。
  - 攻略中に別タブへ切替後は `disabled` の `#br-tab-questions` で戻れず、戦績を閉じて開き直すと再び `学習記録`（ロック案内）が開く。
  - `375px` ライト／ダークで横スクロールなし・`44px` タップ領域・`.br-tab-btn.is-active.is-locked` のコントラスト `4.5:1` 以上。
- **セキュリティテスト（XSS・異常データ・通信）**：既存 E2E / 単体の XSS・異常値・外部通信チェック PASS（`setActiveTab` への不正値入力が `'questions'` に安全フォールバックすることも単体で確認）。
- **リリース前スクリプト確認**：`node scripts/bump-sw.mjs --check` および `node scripts/check-release.mjs` PASS。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：`/tasklist-auto 50,51` にて Step 2 承認は事前付与済み。`js/battle-record-ui.js` の既存 `setDungeonLock` / `renderActiveTab` / `setActiveTab` の 3 箇所にある `'questions' -> 'status'` 強制変換をすべて除去し、代わりに `renderActiveTab` の `!uiState.dungeonLocked` ガードと `applyDungeonLockUi` の `hidden` 制御で情報漏えいを確実に防ぐ設計を明文化した。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **初回レビュー指摘**：Critical: **0 件** / Major: **3 件**（すべて `test/test-e2e.py`）/ Minor: **1 件**
  - **Major #1**：`test_task51_study_log_default_tab()` の `#start-btn` セレクタ誤り（実在 ID `#start-quiz-btn`）。
  - **Major #2**：Task #19 実戦闘統合 E2E の `#br-tab-status` 未切替（デフォルトタブ変更追従漏れ）。
  - **Major #3**：Task #40 低 HP ピンチ演出 E2E の `#br-tab-status` 未切替（HP 1 / HP 2 の 2 箇所）。
  - **Minor #1**：`js/screens-ui.js:643` コメント内の旧称「問題一覧」（機能影響なし・Plan 外のため任意据え置き）。
- **`code-agent` 差し戻し・対応内容**：1 往復目で上記 Major 3 件を最小差分で修正。再検証で **Critical 0 / Major 0** 合格。
- **人へ判断を仰いだ論点**：事前確認にて「攻略中（`#37`）も『学習記録』タブをロック案内付きのまま開く」をユーザー確定済み。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**74 PASS / 0 FAIL**（1.75s）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**81 PASS / 0 FAIL**（4.93s／Task #51 単体回帰テスト含む）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 186 PASS / 0 FAIL、114.76s）**（E2E **31 PASS / 0 FAIL**、`375px` ライト／ダーク・44px・`🔒 学習記録` WCAG AA 4.5:1・`pageerror` 0 件・許可外通信異常 0 件）
- **セキュリティ・リリース前チェック**：`node scripts/bump-sw.mjs --check` **PASS**（`eigo-quest-v41`）、`node scripts/check-release.mjs` **4 PASS / 0 WARN / 0 FAIL**（削除 0 件）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- デフォルトタブ等の初期表示を変更した際は、既存 E2E テストのパネル直接参照箇所を横断検索して追従更新する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：`index.html`, `js/battle-record-ui.js`, `css/battle-record.css`, `css/theme-dark.css`, `sw.js`（`eigo-quest-v40 → eigo-quest-v41`）, `test/test-unit.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/51-rename-questions-tab-to-study-log.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/58
- **備考**: 既存 DOM ID（`#br-tab-questions`, `#br-panel-questions` 等）・`localStorage` / Cloud Firestore 無変更・ファイル削除 0 件。

