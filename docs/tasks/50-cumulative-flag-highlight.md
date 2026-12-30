# Task #50: 3段階フラグのハイライト表示を累積型に変更する

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 既存の3段階フラグ（Task `#39`）について、**内部データは択一（`0` / `1` / `2` / `3`）のまま完全維持** しつつ、**見た目（ハイライト表示）のみを累積型（ゲージ型）** に変更することで、重要度・優先度の高さを直感的に把握できるようにする。
- **累積点灯ルール（確定）**：現在のフラグ段階の色に統一して、左から累積点灯させる。
  | 内部フラグ値 | 左（ボタン `1`） | 中央（ボタン `2`） | 右（ボタン `3`） |
  |---:|---|---|---|
  | `0`（なし） | 消灯（グレー） | 消灯（グレー） | 消灯（グレー） |
  | `1` | **青** 点灯 | 消灯（グレー） | 消灯（グレー） |
  | `2` | **黄（アンバー）** 点灯 | **黄（アンバー）** 点灯 | 消灯（グレー） |
  | `3` | **赤** 点灯 | **赤** 点灯 | **赤** 点灯 |
- **タップ時の挙動（既存 `#39` 準拠・不変）**：`storage.toggleFlagLevel(key, targetLevel)` の仕様をそのまま維持する。
  - 現在値と異なる番号をタップ：その番号へ変更（例：`3`［全赤］で `2` を押すと `2`［左2個黄］へ切替、`1`［左1個青］で `3` を押すと `3`［全赤］へ切替）。
  - 現在値と同じ番号をタップ：`0`（フラグなし・全消灯）に解除。

### UI / 演出 / データ保存
- **対象画面（3画面すべてに統一適用）**：
  1. **クイズ画面**（`#view-quiz`）：`index.html` の `#quiz-flag-group`（`#quiz-flag-btn-1`〜`3`、文字ラベルなし・`44px` タップ領域維持）、`js/quiz-ui.js` の `updateQuizFlagButtons(key)`。
  2. **結果画面**（`#view-result`）：`js/effects-ui.js` の `renderFlagGroupHtml(key)`（`js/screens-ui.js` から呼出、`⚑ 1` / `⚑ 2` / `⚑ 3` 表示）。
  3. **戦績画面タブ④（問題一覧／学習記録 ※Task `#51` で改称予定）**（`#view-records`）：`js/effects-ui.js` の `renderFlagGroupHtml(key)`（`js/screens-ui.js` から呼出）。
- **対象外（既存維持）**：
  - 街画面（`#view-setup`）の「4. フラグで絞り込み」4カード（`#flag-filter-list` / `.flag-filter-card`：`フラグなし`・`フラグ1`・`フラグ2`・`フラグ3`）は複数選択フィルタであり、各段階の個別ON/OFF・`該当：○問` 表示を行う UI のため変更しない。
  - 戦績タブ④の `#filter-flag` ドロップダウン（6択）およびヘルプモーダル内の個別説明は既存仕様を維持（必要に応じた最小限の補足文言の要否は Step 2 で確認）。
- **配色・ライト／ダーク両対応（WCAG AA 4.5:1 以上維持）**：
  - `styles.css`（`.flag-level-btn*`）および `css/theme-dark.css` の既存3色トークンを流用し、累積点灯中のボタン（`lv <= activeLevel`）に **現在の `activeLevel` に対応する色** を適用する。
    - 青（`activeLevel === 1`）：ライト `#1e40af` / `#dbeafe` / `#1d4ed8`、ダーク `#93c5fd` / `rgba(59, 130, 246, 0.24)` / `#60a5fa`
    - 黄（`activeLevel === 2`）：ライト `#92400e` / `#fef3c7` / `#d97706`、ダーク `#fde047` / `rgba(245, 158, 11, 0.22)` / `#fbbf24`
    - 赤（`activeLevel === 3`）：ライト `#991b1b` / `#fee2e2` / `#b91c1c`、ダーク `#fca5a5` / `rgba(239, 68, 68, 0.24)` / `#f87171`
  - 消灯ボタン（`lv > activeLevel`）は既存の破線グレー枠スタイルを維持する。
  - 視覚の累積点灯と色（青／黄／赤）に加え、点灯個数（1〜3個）と結果／戦績画面の数字 `1` / `2` / `3` により、色覚多様性にも配慮した判別性を高める。
- **アクセシビリティ方針（`aria-pressed` / `aria-label` / `title`）**：
  - `aria-pressed` は **現在選択中の段階（`lv === activeLevel`）のみ `"true"`**、他のボタン（累積点灯を含む）は `"false"` を維持する。内部データは択一であり、スクリーンリーダー利用者に「複数段階が同時に選択中」と誤認させないため。
  - `aria-label` / `title` は既存の `getFlagAriaLabel(lv, isActive)`（`isActive = (activeLevel === lv)`）を維持する（例：選択中ボタンは `フラグ2（黄・選択中、もう一度押すと解除）`）。
  - ホバー時のグレー枠変化（`:hover:not(...)`）が累積点灯中のボタンの色を上書きしないよう、Step 2 の CSS セレクタ設計で保護する。
- **データ保存・セキュリティ**：
  - `localStorage`（`eigo_quest_flags_v1`）・Cloud Firestore 保存構造・`js/storage.js`（`getFlagLevel` / `setFlagLevel` / `toggleFlagLevel`）は **一切変更なし**（後方互換性 100%）。
  - 個人情報の収集・保存・外部送信なし。`renderFlagGroupHtml` の `escapeHtml()` 処理を維持。

### エッジケース・制約
- **降格・解除時の即時反映**：`3`（全赤）→ `2`（左2個黄・右1個消灯）、`3` → `1`（左1個青・右2個消灯）、`2` → `2`（全消灯）など、どの遷移でも前段階の残像（別色の残り）が出ないこと。
- **KO解説閲覧中（Task `#38`）**：HP `0` の解説閲覧中もフラグ操作は有効なまま、累積点灯表示が即時更新されること。
- **異常値・未設定キー**：`storage.getFlagLevel(key)` の既存正規化（未設定はデフォルト `3`、不正値は正規化）に従い、UI 側では `0〜3` の範囲外が来ても安全に動作すること。
- **レスポンシブ（スマホ `375px`）**：ボタン数・サイズ・`gap` は変更しないためレイアウト崩れなし。クイズ画面の `44px` タップ領域を維持する。
- **印刷時（`@media print`）**：ライト配色で出力される既存挙動を維持する。
- **既存テスト・クラス互換**：`.is-active` は `lv === activeLevel` のボタンに残す設計を基本とし（累積点灯は別クラスまたは `data-*` 属性で制御）、セマンティクスおよび既存テスト互換性を維持する。

### 確認・承認メモ
- 人へ確認した論点・決定事項（`/tasklist-auto 50,51` 事前承認・確定方針）：
  - **内部データ**：択一（`0` / `1` / `2` / `3`）のまま完全維持。
  - **累積時の色**：**現在のフラグ段階の色に統一して左から累積点灯**（`1`＝左1個青、`2`＝左2個黄、`3`＝全3個赤）。
  - **タップ挙動**：既存 `#39` 準拠（押した番号へ変更、同番号再タップで `0` 解除）。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **アプリ本体コード（最小差分・新規ファイル追加なし）**：
  - `js/effects-ui.js`（`renderFlagGroupHtml(key)`：結果画面・戦績画面タブ④共通）
  - `js/quiz-ui.js`（`updateQuizFlagButtons(key)`：クイズ画面）
  - `styles.css`（`.flag-level-btn` の累積点灯スタイル・`:hover` 保護）
  - `css/theme-dark.css`（ダークモード `.flag-level-btn` の累積点灯スタイル・`:hover` 保護、`@media not print` 内）
  - `sw.js`（`CACHE_NAME` を `eigo-quest-v39` → `eigo-quest-v40` へ +1 バンプ）
- **常設テスト（回帰テスト追記）**：
  - `test/test-unit.mjs`（`renderFlagGroupHtml` / `updateQuizFlagButtons` の `0/1/2/3`・`3→2→1→0` 遷移・異常値フォールバック検証を追記）
  - `test/test-e2e.py`（累積点灯のクラス / `data-lit-level` / `aria-pressed` / `getComputedStyle` による色統一・降格＆解除・ライト/ダーク・ホバー非干渉検証を追記）
- **変更なし（明示的に無変更維持）**：
  - `index.html`（新規ファイルなしのため読込順変更なし）・`js/storage.js`・`js/storage-schema.js`・`js/screens-ui.js`（`renderFlagGroupHtml` 呼出元のため無変更で反映）・街画面「4. フラグで絞り込み」4カード・`#filter-flag` 6択・`localStorage`・Cloud Firestore・`firestore.rules`

### 詳細設計
- **共通クラス／属性設計（単一ソース・最小差分・降格残像ゼロ）**：
  - `activeLevel` の安全な正規化：
    - `const raw = storage ? storage.getFlagLevel(key) : 0;`
    - `const activeLevel = raw === 1 || raw === 2 || raw === 3 ? raw : 0;`
    - ※異常値（`NaN`, `4`, `-1`, `null` 等）が返った場合でも安全に `0`（全消灯）として扱う。
  - 各ボタン `lv`（`1`, `2`, `3`）の算出ルール（`renderFlagGroupHtml`・`updateQuizFlagButtons` 共通）：
    - `const isActive = activeLevel === lv;`（**現在選択中の段階のみ**）
    - `const isLit = activeLevel > 0 && lv <= activeLevel;`（**左からの累積点灯**）
    - **クラス**：
      - `.is-active`：`isActive` のときのみ付与（セマンティクス・既存テスト互換維持）
      - `.is-lit`：`isLit` のときのみ付与
    - **属性**：
      - `aria-pressed`：`String(isActive)`（`lv === activeLevel` のみ `"true"`、累積点灯中の非選択ボタンは `"false"`）
      - `data-lit-level`：`isLit` のとき `String(activeLevel)` を付与、`!isLit` のときは属性を付与しない／`removeAttribute('data-lit-level')`
      - `aria-label` / `title`：既存の `getFlagAriaLabel(lv, isActive)` を維持
  - 状態遷移表（降格・解除時の残像ゼロ保証）：
    | `activeLevel` | ボタン `1` | ボタン `2` | ボタン `3` |
    |---:|---|---|---|
    | `0` | 消灯（`is-active`/`is-lit`/`data-lit-level` なし） | 消灯 | 消灯 |
    | `1` | `is-active is-lit data-lit-level="1"`（`aria-pressed="true"`・青） | 消灯 | 消灯 |
    | `2` | `is-lit data-lit-level="2"`（`aria-pressed="false"`・黄） | `is-active is-lit data-lit-level="2"`（`aria-pressed="true"`・黄） | 消灯 |
    | `3` | `is-lit data-lit-level="3"`（`aria-pressed="false"`・赤） | `is-lit data-lit-level="3"`（`aria-pressed="false"`・赤） | `is-active is-lit data-lit-level="3"`（`aria-pressed="true"`・赤） |
- **JS 実装方針（モジュール分割・既存規約準拠）**：
  - 既存の `js/effects-ui.js`（`renderFlagGroupHtml`・約25行）と `js/quiz-ui.js`（`updateQuizFlagButtons`・約20行）はいずれも小さく責務分離済みのため、新規 JS ファイルの分割は行わず最小差分で更新する（`js/app.js` は無変更）。
  - `js/effects-ui.js` の `renderFlagGroupHtml(key)` は既存の `escapeHtml(key)` / `escapeHtml(getFlagAriaLabel(...))` を維持し、XSS 防御を損なわない。
  - `js/quiz-ui.js` の `updateQuizFlagButtons(key)` は毎呼出時に 3 ボタンすべてへ `classList.toggle('is-active', isActive)`、`classList.toggle('is-lit', isLit)`、`setAttribute`/`removeAttribute('data-lit-level', ...)` を実行するため、`3→2`, `3→1`, `2→0` 等のあらゆる遷移で前段階の属性・クラスが残らない。
  - 必要であれば `js/effects-ui.js` と `js/quiz-ui.js` で同一の状態計算式を維持（数行のためヘルパー過剰抽象化は避け、必要なら既存 `getFlagAriaLabel` と並べて最小限の `getFlagButtonState` 的な純粋処理でも可だが、Step 3 では差分最小のインライン計算を基本とする）。
- **CSS 設計（`styles.css` ＆ `css/theme-dark.css`）**：
  - **ホバー保護**：消灯ボタンのみホバー枠変化を適用し、累積点灯中のボタンの色を上書きしない：
    - `styles.css`：`.flag-level-btn:hover:not(.is-lit):not(.is-active)`
    - `css/theme-dark.css`：`html[data-theme="dark"] .flag-level-btn:hover:not(.is-lit):not(.is-active)`
  - **累積点灯スタイル（既存 3 色トークン・WCAG AA 4.5:1 以上を完全流用）**：
    - `styles.css`：
      - `.flag-level-btn.is-lit[data-lit-level="1"], .flag-level-btn.is-level-1.is-active` → 青（`#1e40af` / `#dbeafe` / `2px solid #1d4ed8` / `box-shadow`）
      - `.flag-level-btn.is-lit[data-lit-level="2"], .flag-level-btn.is-level-2.is-active` → 黄（`#92400e` / `#fef3c7` / `2px solid #d97706` / `box-shadow`）
      - `.flag-level-btn.is-lit[data-lit-level="3"], .flag-level-btn.is-level-3.is-active` → 赤（`#991b1b` / `#fee2e2` / `2px solid #b91c1c` / `box-shadow`）
    - `css/theme-dark.css`（`@media not print` 内）：
      - `html[data-theme="dark"] .flag-level-btn.is-lit[data-lit-level="1"], html[data-theme="dark"] .flag-level-btn.is-level-1.is-active` → 青（`#93c5fd` / `rgba(59, 130, 246, 0.24)` / `#60a5fa`）
      - `html[data-theme="dark"] .flag-level-btn.is-lit[data-lit-level="2"], html[data-theme="dark"] .flag-level-btn.is-level-2.is-active` → 黄（`#fde047` / `rgba(245, 158, 11, 0.22)` / `#fbbf24`）
      - `html[data-theme="dark"] .flag-level-btn.is-lit[data-lit-level="3"], html[data-theme="dark"] .flag-level-btn.is-level-3.is-active` → 赤（`#fca5a5` / `rgba(239, 68, 68, 0.24)` / `#f87171`）
    - ※`.flag-level-btn.is-level-N.is-active` を併記することで、既存 `test/test-e2e.py`（L1320〜L1365 のコントラスト検証で `classList.add('is-active')` を直接付与している箇所）との後方互換性を 100% 維持する。
  - **印刷時（`@media print`）**：`css/theme-dark.css` は `@media not print` 内にあるため、ダークモード中も印刷時はライト配色で出力される。
  - **レイアウト・アクセシビリティ**：ボタン寸法・`gap`・`min-width`/`min-height: 44px`（クイズ画面）は無変更。`375px` 横スクロールなし維持。色覚多様性配慮（点灯個数 1〜3 ＋結果／戦績画面の数字 `1`/`2`/`3`）。
- **データ互換性・セキュリティ**：
  - `localStorage`（`eigo_quest_flags_v1`）・Cloud Firestore・`js/storage.js`・`js/storage-schema.js` は一切無変更（後方互換性 100%）。
  - 個人情報の収集・保存・外部送信なし。
- **`sw.js` キャッシュ更新方針**：
  - 変更対象ファイル（`js/effects-ui.js`, `js/quiz-ui.js`, `styles.css`, `css/theme-dark.css`）はいずれも `PRECACHE_ASSETS` に登録済みのため配列変更は不要。
  - アプリ本体変更に伴い、`CACHE_NAME` を `'eigo-quest-v39'` → `'eigo-quest-v40'` へ +1 バンプする。

### 実装ステップ
1. `js/effects-ui.js` の `renderFlagGroupHtml(key)` を更新し、`isLit` / `data-lit-level` / `activeLevel` 正規化を追加する（`is-active` と `aria-pressed` は `activeLevel === lv` のみ維持）。
2. `js/quiz-ui.js` の `updateQuizFlagButtons(key)` を更新し、`.is-lit` と `data-lit-level` の付与・削除（降格／解除時のリセット）を追加する（`is-active`、`aria-pressed`、`aria-label`、`title` は既存通り）。
3. `styles.css` および `css/theme-dark.css` の `.flag-level-btn` ルールを更新し、累積点灯セレクタ（`.is-lit[data-lit-level="1|2|3"]`）と `:hover:not(.is-lit):not(.is-active)` 保護を追加する。
4. `sw.js` の `CACHE_NAME` を `'eigo-quest-v40'` へバンプする。
5. `test/test-unit.mjs` に `renderFlagGroupHtml` / `updateQuizFlagButtons` の累積点灯・遷移（`0/1/2/3`・`3→2→1→0`）・異常値テストを追記する。
6. `test/test-e2e.py` に累積点灯・色統一（`getComputedStyle` の `backgroundColor` / `borderColor`）・降格／解除・ホバー非干渉・ライト／ダーク両対応の検証を追記する。
7. `node test/check-all.mjs`、`node scripts/bump-sw.mjs --check`、`node scripts/check-release.mjs` で全件 PASS を確認する。

### 検証計画
- **コードレビュー重点観点**：
  - 降格・解除遷移（`3→2`, `3→1`, `2→0` 等）で前段階の `.is-lit` / `data-lit-level` / `.is-active` が一切残らないこと。
  - `aria-pressed="true"` と `.is-active` が `lv === activeLevel` のボタンのみに限定されていること。
  - `:hover` が累積点灯中のボタンの色を上書きしないこと。
  - 既存 `renderFlagGroupHtml` の `escapeHtml()` XSS 防御が維持されていること。
  - 街画面「フラグで絞り込み」4カード・`js/storage.js`・`localStorage`・Firestore に不要な差分がないこと。
- **静的・構文チェック（`node test/check-static.mjs`）**：全 JS 構文、CSS `{}` 対応、SW キャッシュ整合が PASS すること。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 既存テスト（`renderFlagGroupHtml` XSS 防御含む）全件 PASS。
  - 追加テスト：`renderFlagGroupHtml` および `updateQuizFlagButtons` で `activeLevel = 0 / 1 / 2 / 3` の全状態および `3→2→1→0` 遷移時の `.is-active` / `.is-lit` / `data-lit-level` / `aria-pressed` を検証。異常値（例：`99`, `-1`, `NaN`）が `0` 扱いで安全に全消灯となることも検証。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 既存テスト全件 PASS（L1320〜L1365 のコントラスト検証・L2010〜L2037 の 375px フラグ操作＆リロード検証含む）。
  - 追加検証：クイズ画面・結果画面・戦績タブ④で、`1`（左1青）・`2`（左2黄）・`3`（全3赤）・`0`（全消灯）および `3→2→1→0` 遷移時のクラス・`data-lit-level`・`aria-pressed`・`getComputedStyle`（同色統一）をライト／ダーク両テーマで確認。累積点灯ボタンへの `hover()` 後も背景色・枠色が維持されること、375px 横スクロールなし、`@media print` でダーク時もライト配色になることを確認。
- **運用スクリプト確認**：
  - `node scripts/bump-sw.mjs --check`（PASS）
  - `node scripts/check-release.mjs`（PASS）
  - `node test/check-all.mjs`（一括全件 PASS）
- **セキュリティテスト（XSS・異常データ・通信）**：`renderFlagGroupHtml` の XSS エスケープ維持、異常値フォールバック、外部通信なしを既存＋追加テストで確認。
- **回帰テスト追記（`scripts/` 該当時のみ）**：`scripts/` の変更は不要。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- 検収メモ・人へ確認した論点：
  - Step 1 確定仕様（択一データ維持・現在段階色で左から累積点灯・既存タップ挙動維持・`aria-pressed` は現在値のみ）に曖昧さ・矛盾なし。
  - ヘルプモーダル内の文言は既存説明で支障ないため変更なし（最小差分方針）。
  - `/tasklist-auto 50,51` 事前承認済みのため、`【計画済み】` へ更新。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **初回レビュー指摘**：Critical: **0 件** / Major: **1 件** / Minor: **1 件**
  - **Major #1**：`test/test-e2e.py` `test_task50_cumulative_flag_highlight` 内で非存在 API `window.EigoQuizSession.getCurrentQuestion()` を呼び出していたため E2E が FAIL。
  - **Minor #1**：結果画面検証が合成プローブ DOM（`renderFlagGroupHtml` 直接呼び出し）。機能保証上十分なため任意据え置き。
- **`code-agent` 差し戻し・対応内容**：1 往復目で非存在 API 呼び出しを削除し、`dark` ループ開始時は `#quiz-flag-btn-3` クリックで `0 → 3` に戻す UI 操作へ変更（＋`180ms` transition 完了待機・`0` 解除後の `mouse.move(0, 0)` 追加）。再検証で **Critical 0 / Major 0** 合格。
- **人へ判断を仰いだ論点**：事前確認にて「現在段階の色に統一して左から累積点灯」をユーザー確定済み。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**74 PASS / 0 FAIL**（1.90s）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**80 PASS / 0 FAIL**（6.46s／Task #50 新規回帰テスト含む）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 184 PASS / 0 FAIL、113.53s）**（E2E **30 PASS / 0 FAIL**、`pageerror` 0 件・許可外外部通信 0 件）
- **セキュリティ・リリース前チェック**：`node scripts/bump-sw.mjs --check` **PASS**（`eigo-quest-v40`）、`node scripts/check-release.mjs` **4 PASS / 0 WARN / 0 FAIL**（削除 0 件）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- E2E テストでは内部／未公開 API を推測呼び出しせず、公開済み API と実ユーザー UI 操作を基本とする。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：`js/effects-ui.js`, `js/quiz-ui.js`, `styles.css`, `css/theme-dark.css`, `sw.js`（`eigo-quest-v39 → eigo-quest-v40`）, `test/test-unit.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/50-cumulative-flag-highlight.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/57
- **備考**: `localStorage` / Cloud Firestore / 街画面 4 カード無変更・ファイル削除 0 件。

