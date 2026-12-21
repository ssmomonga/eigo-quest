# Task #39: フラグの3段階化と出題・問題絞り込み条件の拡張

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 従来の ON/OFF（2段階）のフラグを **3段階のフラグ（＋フラグなし＝計4状態）** に拡張し、中学1年生が「まだ覚えていない」「あやしい」「テスト直前に絶対見る」といった重要度・自信度で問題を柔軟に仕分け・出題・復習できるようにする。
- **状態モデル（計4状態・排他選択）**：
  - `0`：`フラグなし`
  - `1`：`フラグ1`（青系統）
  - `2`：`フラグ2`（黄・アンバー系統）
  - `3`：`フラグ3`（赤系統）
  - 1問につき選択できるフラグは **最大1つ（排他）** とする。
- **名称（39-4 = A案）**：
  - `フラグなし` / `フラグ1` / `フラグ2` / `フラグ3` で統一する。
- **タップ操作の挙動**：
  - 3つの `⚑` ボタン（青＝1・黄＝2・赤＝3）からタップしたフラグへ **即座に変更** する。
  - **選択中のフラグをもう一度タップすると `0`（フラグなし）へ解除** する。
    - 例：`1` 選択中に `1` をタップ → `0`
    - 例：`2` 選択中に `2` をタップ → `0`
    - 例：`1` 選択中に `3` をタップ → `3`
- **既存データ互換・移行（39-2 = B案・超重要）**：
  - 既存ユーザーの `eigo_quest_flags_v1`（および Firebase クラウド同期データ）について、**未設定キー・旧 `true`・旧 `false` を含め、一旦すべて `3`（フラグ3・赤）へ移行** する。
  - **移行後の `0` 保持（再上書き防止）**：移行後にユーザーが手動で `0`（フラグなし）等へ変更した値が次回リロード・再同期で `3` に戻らないよう、**数値 `0 / 1 / 2 / 3` が保存されているキーはそのまま保持** し、未設定キーのデフォルト値および旧 boolean 値（`true` / `false`）・不正値のみ `3` として扱う（または `flagsSchemaVersion` 等で1回移行を識別する設計を Step 2 で詰める）。
- **出題設定・絞り込み条件**：
  - **街画面「フラグで絞り込み」（現行 `4. フラグの有無を選択` / `#flag-filter-list`）**：
    - `フラグなし` / `フラグ1` / `フラグ2` / `フラグ3` の **4カード複数選択** とし、各カードに **`該当：○問`** を表示する。
    - **`すべてON`** ボタン（`#flag-filter-select-all`）で4段階すべてを ON にできる。
    - デフォルトは **4段階すべて ON**（`[0, 1, 2, 3]`）。
    - **全段階 OFF の場合は出発ボタンを無効化し、案内文を表示** する。
    - 出発サマリーの条件ヒント文（`#setup-match-hint`）も4段階選択状態に同期する。
  - **戦績タブ④「問題一覧」`#filter-flag`（6択）**：
    - `すべて`
    - `フラグなし`
    - `フラグ1`
    - `フラグ2`
    - `フラグ3`
    - `フラグあり（1〜3）`
  - **`絞り込んだ苦手を復習する` ボタン**：問題一覧の表示絞り込みと **同じ条件判定関数** で統一し、条件の食い違いを防ぐ。

### UI / 演出 / データ保存
- **フラグ操作ボタン（3画面共通）**：
  - **クイズ画面（`#view-quiz`）・結果画面・戦績タブ④「問題一覧」** で、**青（1）・黄（2）・赤（3）の3つの `⚑` ボタンを横並び** に配置する。
  - 見た目は **3つとも同じ `⚑` 記号** とし、色分け＋選択状態で表現する。
  - **クイズ画面（`#view-quiz`）**：Task #1 のシンプル化維持のため **文字ラベルなし** とし、3ボタン横並びでスマホ **375px 幅** でも誤タップせず押しやすいサイズ・間隔で配置する。
- **色だけに頼らない配慮・視認性**：
  - 各ボタンに `aria-pressed`（選択中 `true` / 未選択 `false`）、`aria-label`（例：`フラグ1（青）`／`フラグ1（青・選択中、もう一度押すと解除）`）、`title` を保持する。
  - **未選択時** はアウトライン／グレー淡色、**選択時** は塗り・枠・色強調で明確に区別する。
  - **ライト／ダーク両モード対応** とし、コントラスト比（WCAG AA 相当 **4.5:1 以上** を意識）を確保する。
  - 街画面の4カード・問題一覧のフラグボタンも色名だけでなく `フラグなし` / `フラグ1` / `フラグ2` / `フラグ3` の名称・選択状態表示（チェックマーク等）で判別可能にする。
- **ヘルプモーダル同期**：
  - `#help-modal` のフラグ説明も、3色フラグ（`フラグ1`・`フラグ2`・`フラグ3`）＋`フラグなし` の操作・絞り込み仕組みへ同期する（アイテムのレア度は引き続き記載しない）。
- **データ保存（`localStorage` / Firebase）**：
  - **`eigo_quest_flags_v1`**：問題キーごとに数値 `0 / 1 / 2 / 3` を保存（未設定・旧 `true`・旧 `false`・不正値は `3` 移行）。Firebase クラウド同期（`exportCloudSnapshot` / `applyCloudSnapshot` 等）でも従来の `Boolean()` 変換をやめ、数値 `0〜3` の保存・移行ルールを整合させる（Step 2 で詳細設計）。
  - **`eigo_quest_settings_v1`**：**`includedFlagLevels`**（例：`[0, 1, 2, 3]`、デフォルトは4段階すべて ON）を追加し、**Firebase 同期対象** とする（`soundEnabled`・`theme` のみ端末ローカル専用のルールは維持）。
  - 旧設定（`includeFlagged` / `includeUnflagged`）のみが存在する場合の互換移行ルールは Step 2 で設計する。

### エッジケース・制約
- **リセット時の保持**：
  - 「成績をリセット」「戦績をリセット」のいずれを実行しても、**フラグ（`eigo_quest_flags_v1`）は保持** する（既存仕様維持）。
- **データ検証・安全性**：
  - `localStorage` および Firebase クラウド復元値について、`__proto__` / `constructor` / `prototype` 等の **危険キーを除外** し、型・範囲（整数 `0〜3`）を検証する。破損・改ざん値・旧 boolean 値（`true` / `false`）は安全に `3` へフォールバックする。
  - `includedFlagLevels` が配列以外・空・範囲外値・重複を含む場合も安全に正規化する（ただしユーザーが意図的に全段階 OFF にした状態とデータ破損時の扱いは Step 2 で明確化）。
  - HTML 描画時は `textContent` または `escapeHtml()` を徹底し、XSS を完全に防止する。
- **既存 API 互換性**：
  - 既存の `isFlagged(key)` 等の互換（`level > 0` を `true` 扱い）を必要に応じて維持する。
- **他タスクとの連携**：
  - **Task #38 連携**：力尽き（HP 0）解説閲覧中（`state.pendingTownReturn === true`）も、3色フラグ操作は有効維持とする。
  - **Task #40 連携**：HP 3以下の赤系ビネット演出中も、青・黄・赤フラグの色識別・視認性を損なわないようにする。
  - **Task #35 連携**：ライト／ダーク両テーマで3色の見分けやすさと文字・枠コントラストを維持する。
  - クイズ画面・結果画面・戦績画面でのフラグ変更は即座に保存・表示反映されること。
- **Step 5 同期メモ**：`main` マージ前の PR 準備時に `.agent/rules/eigo-quest-spec.md` の `eigo_quest_flags_v1` 記述（デフォルトON → 4状態 `0〜3`・初回移行 `3`）および `includedFlagLevels` を同期する。
- 個人情報収集・外部通信は一切なし。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-21 承認確定**）：
  - **39-2 = B案**：既存ユーザーの `eigo_quest_flags_v1`（および Firebase 同期データ）は未設定キー・旧 `true`・旧 `false` を含め一旦すべて `3`（フラグ3・赤）へ移行。ただし移行後に手動変更した `0` 等が再上書きされないよう、保存済み数値 `0 / 1 / 2 / 3` はそのまま保持する（または `flagsSchemaVersion` 等で1回移行を識別する方式を Step 2 で設計）。
  - **39-4 = A案**：名称は `フラグなし` / `フラグ1` / `フラグ2` / `フラグ3`。
  - その他確定事項：4状態排他（`0`=なし / `1`=青 / `2`=黄・アンバー / `3`=赤）、3画面で青・黄・赤の同一 `⚑` 3ボタン横並び・再タップで `0` 解除、色だけに頼らない属性・強調、クイズ画面は文字ラベルなし（375px 幅配慮）、`includedFlagLevels`（Firebase 同期・デフォルト全 ON・全 OFF 時出発無効化）、街画面4カード＋`該当：○問`＋`すべてON`、問題一覧 `#filter-flag` 6択＋復習条件関数統一、ヘルプモーダル同期、リセット時保持、危険キー除外・型/範囲検証、`isFlagged(key)` 互換維持。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **変更**：`js/storage.js`（4状態定数 `FLAG_LEVELS` / `DEFAULT_FLAG_LEVEL=3`、`normalizeFlagLevel`、`sanitizeFlagsMap`、`getFlagLevel`、`setFlagLevel`、`toggleFlagLevel`、`normalizeIncludedFlagLevels`、`matchesFlagFilter`、危険キー除外＋`!Array.isArray`、`exportCloudSnapshot` / `importCloudSnapshot` の `Boolean()` 撤廃＆`0..3`・`includedFlagLevels` 同期、`isFlagged` / `setFlag` / `toggleFlag` 後方互換維持）
- **変更**：`index.html`（街画面 `#flag-filter-list` 4カード化・見出し `4. フラグで絞り込み`、クイズ画面 `#quiz-flag-group` 3ボタン `#quiz-flag-btn-1/2/3`、戦績タブ④ `#filter-flag` 6択、`#help-modal` フラグ記述同期［レア度表記追加なし］）
- **変更**：`js/app.js`（`state.includedFlagLevels` 移行＆`persistSettings` / `reloadStateFromStorage`、共通 `renderFlagGroupHtml` / `updateQuizFlagButtons`、クイズ・結果・問題一覧の3ボタンイベント委譲、`filterRecordsQuestions` 共通条件関数、`setup-match-hint` 同期、4カードカウント更新＆全OFF無効化）
- **変更**：`styles.css`（`.flag-group`、`.flag-level-btn.is-level-1/2/3` ライト配色［WCAG AA ≥ 4.5:1］、`.flag-filter-grid` 4列／モバイル2×2、`#quiz-flag-group` 375px 44×44px 対応）
- **変更**：`css/theme-dark.css`（`.flag-level-btn` 未選択・選択時のダーク配色［WCAG AA ≥ 4.5:1］、旧 `.flag-btn.is-icon-only.is-flagged` 整理・置換、`.flag-filter-card` ダークアクセント）
- **変更**：`sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）
- **変更**：`test/check-static.mjs`（`REQUIRED_IDS` に `quiz-flag-group` 追加）
- **変更**：`test/test-unit.mjs`（4状態・B案移行・`0` 保持・危険キー・配列破損・クラウド同期・`includedFlagLevels`・`matchesFlagFilter`・リセット保持の単体テスト追加）
- **変更**：`test/test-e2e.py`（**既存 `:728`, `:1312`, `:1332` を新セレクタ `#result-item-list [data-flag-level="1"]` および `#quiz-flag-btn-1/2/3` へ更新**＋3色コントラスト ≥ 4.5:1・B案移行・4カード絞り込み・全OFF出発無効・#filter-flag 6択・復習一致・375px・`#38` KO 時操作有効・`#40` 赤ビネット併存確認を追加）
- **新規ファイル追加**：なし
- **ファイル削除**：**なし（0件）**

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - **4状態定数（`js/storage.js`）**：
    - `FLAG_LEVELS = [0, 1, 2, 3]`（`0`: フラグなし / `1`: フラグ1・青 / `2`: フラグ2・黄 / `3`: フラグ3・赤）。
    - `DEFAULT_FLAG_LEVEL = 3`（B案：未設定・旧 `true`・旧 `false`・不正値はすべて `3`）。
    - `FLAG_LABELS = { 0: 'フラグなし', 1: 'フラグ1', 2: 'フラグ2', 3: 'フラグ3' }`（`39-4 = A案`）。
  - **サニタイズ ＆ プロトタイプ汚染対策（現行 `js/storage.js:76-86, 714-718, 828-839` の脆弱性修正）**：
    ```js
    function normalizeFlagLevel(val) {
      return typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3
        ? val
        : DEFAULT_FLAG_LEVEL;
    }
    function sanitizeFlagsMap(rawMap) {
      const clean = {};
      if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return clean;
      Object.keys(rawMap).forEach((key) => {
        if (UNSAFE_OBJECT_KEYS.has(key)) return;
        clean[key] = normalizeFlagLevel(rawMap[key]);
      });
      return clean;
    }
    ```
    - `loadFlagsMap()`：JSON パース結果を `sanitizeFlagsMap(parsed)` で検証（配列 `[1,2]` や `__proto__` / `constructor` / `prototype` を除外）。**読み込み時に `notifyChange` や不要な書き込みは行わず**、メモリ上で正規化する。
    - `exportCloudSnapshot()`：`const safeFlags = sanitizeFlagsMap(loadFlagsMap());`（従来の `Boolean(rawFlags[key])` を完全撤廃）。
    - `importCloudSnapshot()`：`flagsCache = sanitizeFlagsMap(snapshot.flags);` を保存（従来の `Boolean(...)` と `!Array.isArray` / `UNSAFE_OBJECT_KEYS` 欠落を修正）。`schemaVersion` は既存テスト互換のため `1` を維持（`js/cloud-sync.js` は `schemaVersion` で分岐していない）。
    - **旧クライアント混在時の注意**：未更新の旧クライアントが `0` を `false` / `1..3` を `true` としてクラウドへ書き戻した場合、B案ルールにより新クライアントは boolean を `3` として安全に受け取る（一度全端末を更新すれば数値 `0..3` が完全保持される）。
    - **移行後の `0` 保持保証**：`setFlagLevel(key, 0)` は `map[key] = 0` を保存する。次回読込・再同期時は `typeof 0 === 'number' && Number.isInteger(0)` を満たすため `0` が維持され、`3` へ再上書きされない。
    - **既存 API 互換**：
      - `getFlagLevel(key)`：`UNSAFE_OBJECT_KEYS` ガード付き、存在しないキーは `DEFAULT_FLAG_LEVEL (3)`。
      - `setFlagLevel(key, level)`：危険キー・非文字列・空文字を拒否し `normalizeFlagLevel(level)` を保存。
      - `toggleFlagLevel(key, targetLevel)`：`target === 0` なら `0`、それ以外は `current === target ? 0 : target`（例：`1→1→0`、`2→2→0`、`1→3→3`、`3→3→0`）。
      - `isFlagged(key)`：`getFlagLevel(key) > 0`（`1..3` は `true`、`0` は `false`）。
      - `setFlag(key, flagged)`：`setFlagLevel(key, flagged ? 3 : 0) > 0`。
      - `toggleFlag(key)`：`setFlagLevel(key, isFlagged(key) ? 0 : 3) > 0`。
    - **リセット時保持**：`clearAllHistory()`・`resetBattleRecord()` ともに `FLAGS_STORAGE_KEY` に触れない（既存通り保持）。
  - **`includedFlagLevels`（`eigo_quest_settings_v1`・Firebase 同期対象）**：
    - `LOCAL_ONLY_SETTINGS_KEYS` は `['soundEnabled', 'theme']` のまま変更しないため、`includedFlagLevels` は自動でクラウド同期される。
    - `normalizeIncludedFlagLevels(settings)`：
      1. `includedFlagLevels` キーが存在する場合：
         - 配列以外（文字列・数値・`null`・オブジェクト）→ 破損扱い `[0, 1, 2, 3]`。
         - 空配列 `[]` → **意図的な全 OFF として `[]` を保持**。
         - 非空配列：整数 `0..3` のみを抽出・重複排除・昇順ソート。有効要素 0 件（`[99, -1, '1']` 等）は破損扱い `[0, 1, 2, 3]`。
      2. `includedFlagLevels` が無く旧キー `includeFlagged` / `includeUnflagged` が存在する場合：
         - `includeUnflagged`（既定 `true`）→ `0`、`includeFlagged`（既定 `true`）→ `1, 2, 3`（両方 `false` なら `[]`）。
      3. いずれも無い場合（完全新規／欠損）→ `[0, 1, 2, 3]`。
    - `persistSettings()` は `includedFlagLevels: [0, 1, 2, 3].filter(lv => state.includedFlagLevels.has(lv))` を保存し、旧 `includeFlagged` / `includeUnflagged` の書き出しはやめる。
    - `importCloudSnapshot()` の `snapshot.settings` マージ時、新・旧いずれかのフラグ設定キーがあれば `merged.includedFlagLevels = normalizeIncludedFlagLevels(snapshot.settings)` で正規化して保存（`reloadStateFromStorage()` でも同様に正規化）。
  - **戦績タブ④ `#filter-flag`（6択）＆ 共通条件関数**：
    - `<option>`：`all`（すべて）／`0`（フラグなし）／`1`（フラグ1）／`2`（フラグ2）／`3`（フラグ3）／`any`（フラグあり（1〜3））。
    - `Storage.matchesFlagFilter(level, filterValue)` を実装（旧 `'flagged'` → `lv >= 1`、`'unflagged'` → `lv === 0` も互換処理）。
    - `js/app.js` に `filterRecordsQuestions(enrichedList)`（または `matchesRecordsFilter(q, stats, flagLevel)`）を切り出し、`renderRecordsView()` と `recordsPracticeWeakBtn` クリックハンドラの **両方** がこれを使用する（`status`・`chapterId`・`patternId`・`flag` の食い違いを完全根絶）。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - **3つの同一 `⚑` ボタン配色（WCAG AA ≥ 4.5:1 計算検証済み）**：
    - ベース背景：ライト `#FFFFFF`（L=1.000）／ダーク `hsl(220, 40%, 14%)` ≈ `#151F32`（L=0.0145）。
    - **未選択**：ライト `color: #596577; bg: #FFFFFF; border: 1px dashed #B8C0CC`（**5.83:1**）／ダーク `color: #94A3B8; bg: #151F32; border: 1px dashed #475569`（**6.36:1**）。
    - **フラグ1（青）選択中**：ライト `color: #1E40AF; bg: #DBEAFE; border: 2px solid #1D4ED8`（**7.72:1**）／ダーク `color: #93C5FD; bg: rgba(59,130,246,0.24); border: 2px solid #60A5FA`（**6.90:1**）。
    - **フラグ2（黄・アンバー）選択中**：ライト `color: #92400E; bg: #FEF3C7; border: 2px solid #D97706`（**6.57:1**、黄系の視認性と AA 基準を両立）／ダーク `color: #FDE047; bg: rgba(245,158,11,0.22); border: 2px solid #FBBF24`（**8.42:1**）。
    - **フラグ3（赤）選択中**：ライト `color: #991B1B; bg: #FEE2E2; border: 2px solid #B91C1C`（**6.98:1**）／ダーク `color: #FCA5A5; bg: rgba(239,68,68,0.24); border: 2px solid #F87171`（**6.52:1**）。
    - **強調差**：未選択（破線・細枠・グレー）vs 選択中（実線2px・色面塗り・濃アイコン・`box-shadow: 0 0 0 2px <soft>`）。`#40` 赤ビネットは中央透明・`z-index: 30` のためカード内の3色識別に影響しない。
  - **クイズ画面（`#quiz-flag-group`）**：
    - `role="group" aria-label="フラグ設定"`。`#quiz-flag-btn-1/2/3` は文字なし `⚑` アイコンのみ（Task #1 シンプル化維持）。
    - 各ボタンサイズ `min-width: 44px; min-height: 44px;`、`gap: 4px`。375px 幅でも `3×44+8 = 140px` + 履歴 `138px` + `8px` = `286px ≤ 307px`（`.quiz-card` 内幅）で横スクロールゼロ。
    - `aria-pressed` と `aria-label`（例：`フラグ2（黄）`／`フラグ2（黄・選択中、もう一度押すと解除）`）・`title` を動的更新。
  - **結果画面・戦績タブ④（`renderFlagGroupHtml`）**：
    - 3つの `⚑` ボタン横並び（`⚑ 1` / `⚑ 2` / `⚑ 3` の短縮名称付き＋`aria-label` / `title` / `aria-pressed`）、`data-flag-key="${escapeHtml(key)}"`・`data-flag-level="1|2|3"`。タップで `Storage.toggleFlagLevel(key, lv)` → 即座に再描画（結果画面ではクリア BGM を二重再生させない既存挙動維持）。
  - **街画面 4カード（`#flag-filter-list`）**：
    - `フラグなし` / `フラグ1` / `フラグ2` / `フラグ3`（各 `data-flag-level="0..3"`、`該当：○問`、`✓` チェックボックス、`aria-pressed`）。`#flag-filter-select-all`（`すべてON`）。
    - レイアウト：PC `repeat(4, minmax(0, 1fr))`、モバイル（`<= 680px` および `<= 420px`）`repeat(2, minmax(0, 1fr))`（`styles.css:2644` の `1fr` 強制対象から `.flag-filter-grid` を外し 2×2 の見やすい配置にする）。
    - 全 OFF 時：`#start-quiz-btn` を `disabled = true` にし、`#setup-match-hint` に `「フラグなし」「フラグ1」「フラグ2」「フラグ3」から1つ以上選択してください` を表示。
    - 選択1〜3種時の `#setup-match-hint` 例：`フラグ1・フラグ3のみ`。
  - **ヘルプモーダル（`#help-modal` `index.html:929`）**：
    - 3色フラグ（青＝フラグ1・黄＝フラグ2・赤＝フラグ3）・再タップでフラグなし・初期値フラグ3・絞り込み機能へ更新（アイテムのレア度は一切記載しない）。
- **`sw.js` キャッシュ更新方針**：
  - `#36–#40` まとめて `node scripts/bump-sw.mjs`（`eigo-quest-v28` → `eigo-quest-v29`）。

### 実装ステップ
1. `js/storage.js` に定数・`normalizeFlagLevel`・`sanitizeFlagsMap`・`getFlagLevel`・`setFlagLevel`・`toggleFlagLevel`・`normalizeIncludedFlagLevels`・`matchesFlagFilter` を実装し、`exportCloudSnapshot` / `importCloudSnapshot` を修正、`window.EigoStorage` へ公開する。
2. `index.html` の街画面4カード・クイズ画面 `#quiz-flag-group`・タブ④ `#filter-flag` 6択・ヘルプモーダルを更新する。
3. `js/app.js` の `state.includedFlagLevels`、`persistSettings`、`reloadStateFromStorage`、`renderSetupView`、`renderFlagGroupHtml`、`updateQuizFlagButtons`、各クリック委譲、`filterRecordsQuestions` を実装する（旧 `els.quizFlagBtn`・`includeFlagged`・`includeUnflagged` 参照を整理）。
4. `styles.css`・`css/theme-dark.css` に3色ボタン・未選択/選択強調・4カードグリッド（2×2 / 4列）を追加する。
5. `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py`（既存 `:728`, `:1312`, `:1332` 更新含む）を更新する。

### 検証計画
- **コードレビュー重点観点**：
  - `loadFlagsMap` / `exportCloudSnapshot` / `importCloudSnapshot` に `Boolean()` 変換が残っていないこと／`UNSAFE_OBJECT_KEYS`・`!Array.isArray` フィルタが 3 箇所すべてにあること／保存済み `0` が次回読込で `3` に戻らないこと／`includedFlagLevels: []` と破損配列が正しく区別されること／`LOCAL_ONLY_SETTINGS_KEYS` に `includedFlagLevels` が入っていないこと／`renderRecordsView` と `recordsPracticeWeakBtn` が同一関数を使うこと／ヘルプにレア度表記がないこと。
- **静的・構文チェック（`node test/check-static.mjs`）**：構文・ID 重複なし（`quiz-flag-group`）・ヘルプ制約（レア度禁止）確認。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - `normalizeFlagLevel`（`0/1/2/3`, `true`, `false`, `undefined`, `null`, `NaN`, `-1`, `4`, `1.5`, `'0'`）。
  - B案移行：旧 `true` / `false` / 未設定 → `3`、保存済み `0/1/2/3` 維持、`__proto__` / `constructor` / `prototype` 除外、配列JSON `[1,2]` 除外。
  - `toggleFlagLevel`：`1→1→0`, `2→2→0`, `3→3→0`, `1→3→3`, `0→2→2`, リロード後 `0` 維持。
  - `isFlagged`/`setFlag`/`toggleFlag` 互換。
  - `exportCloudSnapshot` / `importCloudSnapshot` の `0..3` ラウンドトリップ＆旧 boolean クラウドデータの `3` 移行＆危険キー除去＆`includedFlagLevels` 同期。
  - `normalizeIncludedFlagLevels`（新規・`[]`・破損文字列・破損配列 `[99,-1]`・重複 `[2,2,0]`・旧 `includeFlagged`/`includeUnflagged` 全4パターン）。
  - `matchesFlagFilter`（`all`/`0`/`1`/`2`/`3`/`any`/旧 `flagged`/`unflagged`）。
  - `clearAllHistory()` / `resetBattleRecord()` でのフラグ保持。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 既存 `:728` を `#result-item-list [data-flag-level="1"]` へ、`:1312, :1332` を `#quiz-flag-btn-1/2/3` へ更新し、ライト・ダーク両方で選択／未選択ともコントラスト比 ≥ 4.5:1 を自動検証。
  - 街画面4カードの `該当：○問`、`すべてON`、全OFF時 `#start-quiz-btn` 無効化＋案内文、リロード後 `[]` 保持。
  - クイズ画面（文字ラベルなし・375px 横スクロールなし・44px）・結果画面・戦績タブ④での `3→1→0` / `2→2→0` 切替と永続化。
  - タブ④ `#filter-flag` 6択切替時の表示件数と「絞り込んだ苦手を復習する」件数・出題内容の完全一致。
  - `#38` KO 解説中の3ボタン操作有効、`#40` 赤ビネット併存時の3色視認性。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - `localStorage` に `{"__proto__":0,"constructor":1,"<img src=x onerror=window.__xss=1>":2}` や `includedFlagLevels: "bad"` を注入してリロードし、プロトタイプ汚染なし・XSS 未発火・安全フォールバックを確認。
- **回帰テスト追記**：`test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` へ常設追記。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - B案移行（未設定・旧 `true`・旧 `false`・不正値 → `3`、保存済み数値 `0..3` 保持）を `sanitizeFlagsMap()` に集約し、`loadFlagsMap` / `exportCloudSnapshot` / `importCloudSnapshot` の 3 箇所すべてで危険キー除外・`!Array.isArray`・`Boolean()` 撤廃を実施する設計とした。
  - 黄・アンバー（フラグ2）のライトモード配色は `#92400E`（文字/アイコン）＋`#FEF3C7`（背景）＋`#D97706`（枠）で **6.57:1**、ダークモードは `#FDE047`＋`rgba(245,158,11,0.22)` で **8.42:1** とし、黄色らしさと WCAG AA 基準を両立。
  - Step 5 で `.agent/rules/eigo-quest-spec.md` の `eigo_quest_flags_v1` および `includedFlagLevels` 記述を同期する。
  - **安全停止条件該当なし**。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 Round 1 → Rework R1 → Round 2 全員合格）
- **Round 1 指摘**：Critical `0` / Major `0`（#39 の実装ロジック・B案移行・コントラスト・セキュリティは Round 1 から全件 PASS）。Minor のみ持ち越し（下述）。
- **Rework R1 対応**：#39 関連アプリコードは変更なし（スコープ厳守）。
- **Round 2 判定（全会一致 PASS）**：
  - `qa_agent_2`: **`APPROVE`**（Critical `0` / Major `0` / 新規 Minor `0`）
  - `reviewer_2`: **`APPROVE`**（Critical `0` / Major `0` / Minor `5` 非ブロッカー）
  - `challenger_2`: **`APPROVE`**（テスト整合・hygiene PASS）
  - `auditor_2`: **`CLEAN`**（改ざん・不要成果物・テスト弱体化なし）
- **人へ確認を仰ぐポイント／持ち越し Minor（非ブロッカー）**：
  - **目視確認（モバイル 375px）**：`#flag-filter-list` 2×2 カードの行高差（`"フラグなし"` 折り返しで `99px` vs `78px`、横スクロールなし）、結果／問題一覧のインライン補助フラグボタン `.flag-level-btn-sm` の高さ `30px` のタップしやすさ（クイズ画面主ボタン `#quiz-flag-btn-1/2/3` はすべて 44×44px 以上）、赤ビネット（`#40`）併存時の青・黄・赤の識別しやすさ。
  - 既存持ち越し候補：`styles.css:938-972`, `2865-2881` の旧 `.flag-btn*` デッド CSS、`js/cloud-sync.js:81-115` `isSameProgress()` が `flags` / `includedFlagLevels` 未比較、`js/storage.js` `loadHistoryMap` の `UNSAFE_OBJECT_KEYS`・旧 `includeFlagged`/`includeUnflagged` の `Boolean()` 互換・`normalizeFlagLevel(-0)`・`toggleFlagLevel(k, NaN)` などの微細エッジケース、`CHAPTERS` キー一致での XSS 注入テスト拡張候補。

### 実施項目・コマンド・結果（Round 2 最終値）
- 一括試験ランナー（`node test/check-all.mjs`）：**Exit `0`（3 PASS / 0 FAIL、`73.62s`）**
- 静的・構文チェック（`node test/check-static.mjs`）：**`30 PASS / 0 FAIL`**（`quiz-flag-group` 必須ID・`#help-modal` レア度表記ゼロ確認含む）
- ロジック単体検証（`node test/test-unit.mjs`）：**`32 PASS / 0 FAIL`**（`[8]` Task #39 `3/3`：4状態・B案移行・`0` 保持・危険キー・配列破損・`export/importCloudSnapshot` ラウンドトリップ・`includedFlagLevels` `[]` vs 破損・`matchesFlagFilter`・リセット保持）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**`24 PASS / 0 FAIL`**（`[7.5]` Task #39 PASS：3画面の青/黄/赤3ボタン操作、B案移行、街画面4カード＆`すべてON`＆全OFF出発無効、`#filter-flag` 6択＆苦手復習一致、375px 横スクロール0、ライト／ダーク WCAG AA コントラスト、ヘルプ同期）
- セキュリティテスト：`__proto__` / `constructor` / `prototype` 危険キー除外、配列JSON拒否、破損 `includedFlagLevels` フォールバック、XSS 未発火（`pageerror` 0・外部通信 0）PASS。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 既存持ち越しの旧 `.flag-btn*` デッド CSS 削除および `js/cloud-sync.js` `isSameProgress()` の `flags` / `includedFlagLevels` 比較追加は別タスク候補として整理済み。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更内容**：`eigo_quest_flags_v1` を整数4状態（`0`: フラグなし / `1`: フラグ1［青］ / `2`: フラグ2［黄・アンバー］ / `3`: フラグ3［赤］）へ拡張し、B案移行（未設定・旧 `true`/`false`・不正値 → `3`、保存済み数値 `0〜3` 保持）と `UNSAFE_OBJECT_KEYS`・`!Array.isArray` 防御を `loadFlagsMap` / `exportCloudSnapshot` / `importCloudSnapshot` へ統一実装。`eigo_quest_settings_v1` に `includedFlagLevels`（デフォルト `[0,1,2,3]`、Firebase 同期、`[]` 保持）を追加し、3画面の同一 `⚑` 3ボタン、街画面4カード＋`すべてON`、タブ④ `#filter-flag` 6択＋復習条件関数統一、`#help-modal` を同期。
- **変更ファイル**：`js/storage.js`, `index.html`, `js/app.js`, `styles.css`, `css/theme-dark.css`, `sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）, `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/39-three-level-flags.md`
- **PR URL**: Step 5 ブランチ `feat/task-36-40-quiz-ux-flags-hp` → `main` で作成（Step 6 マージ直前に PR URL・`【リリース済み】` を確定）
- **備考**: ロールバック手順は `git revert <merge-commit>` ＋ `sw.js` バンプ。新規ファイル追加・ファイル削除なし。
