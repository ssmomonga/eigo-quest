# Task #10: 本番データセットへの差し替え

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- `#14`（JSON管理・有効フラグ `enabled`・変換スクリプト・熟語対応基盤）および `#46`（中1 1,884問の品質レビュー・単元ラベル確定）の完了後に、現行の仮データ（`data/chapters.js`：Unit 1〜6、計216問）から **中1本番データ（12単元・計1,884問）** へ差し替える。
- **進行順序（A案確定）**: ① `#14` → ② `#46` → ③ **`#10`**。

### UI / 演出 / データ保存
- **ゼロビルド静的 PWA 維持**: 生成された同期ロード用バンドル JS を読み込み、`sw.js` の `CACHE_NAME` バンプ＆プリキャッシュ整合を維持してオフライン配信・更新反映を行う。
- **`#14` 確定仕様の完全充足**:
  - 各問題の `enabled: true/false`（論理削除・ID再利用防止・出題/一覧/集計からの除外）
  - 固定 4 択（JSON の `choices` 使用）・文章 4 択の差分下線（`#36`）・3 段階フラグ（`#39`）
  - 出題パターン 3 区分（単語・英文・熟語の和訳／英訳）
  - ID 形式 `j1-P01-01-001` をそのまま学習履歴・フラグのキーとして使用

### エッジケース・制約
- **互換性・安全移行**:
  - 仮データ時の既存 `localStorage` / Firebase データ（過去 10 回履歴・3 段階フラグ・オートセーブ・Lv/EXP/HP/アイテム・戦績図鑑・主人公名）が破損せず安全に動作すること。
  - 存在しない ID・旧形式 ID・無効化済み ID を含む保存データやオートセーブがあってもエラーにせず安全にスキップ／フォールバックすること。
- **著作権・プライバシー**: 問題データに個人情報・元画像・著作権侵害表現を含めない。

### 確認・承認メモ
- 人へ確認した論点・決定事項：
  - 進行順序：A案（① `#14` → ② `#46` → ③ `#10`）
  - 差し替え対象：仮データ（Unit 1〜6・216問） → 中1本番データ（12単元・1,884問）

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

> 進行順序：① `#14`（基盤・`enabled`・CLI・熟語3区分） → ② `#46`（中1 1,884問品質レビュー・単元ラベル `_units.json`） → **③ `#10`（本番データ差し替え・旧保存互換・1,884問描画性能）**。
> 前提：`#14` と `#46` がマージ済みであること。旧仮データ `data/chapters.js` の削除は **ユーザー承認済み**（`#10` Step 3 実装時に安全に削除）。

### 1. 変更対象ファイル一覧

#### 変更
- `data/questions-bundle.js`：`#46` 完了後の最新 JSON 12 ファイル＋`_units.json` から `node scripts/questions-cli.mjs build --grade j1` で再生成（1,884 問・12 単元）
- `js/question-bank.js`：デフォルトの読み込みソースを本番バンドル（`EIGO_QUEST_QUESTIONS_BUNDLE`）専用へ切替（旧 `EIGO_QUEST_CHAPTERS` 依存を整理）
- `js/app.js`：`parseSyncedSettings()` における旧章 ID（`unit1`〜`unit6`）の安全フォールバック確認（全件無効化されて空になった場合は全 12 単元選択へ自動補正）
- `js/quiz-session.js`：`restoreAutosaveSession()` における旧オートセーブ（`u1_s1::...` 等の不在キー）の安全破棄＆街画面バナー非表示確認
- `js/screens-ui.js`：戦績タブ④「問題一覧」（1,884問）の描画性能改善（**初期 50 件表示＋「さらに 50 件を表示」ボタン**・`escapeHtml()` / `textContent` 徹底・合計件数と絞り込み件数の明示）
- `index.html`：`./data/chapters.js` の `<script>` 読み込みを削除、`<meta name="description">` 等に仮データ表記があれば更新、`#chapter-list` のレイアウト確認
- `sw.js`：`PRECACHE_ASSETS` から `./data/chapters.js` を削除、`CACHE_NAME` バンプ（`node scripts/bump-sw.mjs`）、整合確認
- `test/check-static.mjs` / `test/test-unit.mjs` / `test/test-e2e.py`：本番データ（12 単元・1,884 問・`WM` 英文 0 問・旧データ互換・問題一覧 50 件段階描画・`data/chapters.js` 参照除去）向けに期待値更新・回帰テスト追記

#### 無変更
- `data/questions/j1/*.json`・`data/questions/j1/_units.json`（`#46` で確定済みの正本）
- `data/dungeons.js`, `data/monsters.js`, `firestore.rules`, `js/storage-schema.js`, `js/storage.js`, `js/audio.js`, `js/battle-stats.js`, `js/cloud-sync.js`, `js/ranking.js`

#### 削除（ユーザー承認済み・`#10` Step 3 で実施）
- `data/chapters.js`（旧仮データ 216 問）— B案確定・`index.html` / `sw.js` / `test/*` の参照も同期更新

---

### 2. 詳細設計

#### (1) 仮データ（216問）→ 中1本番データ（1,884問）差し替え
- `node scripts/questions-cli.mjs validate --grade j1` でエラー 0 件を確認したうえで `build --grade j1` を実行し、`data/questions-bundle.js` を確定。
- `js/question-bank.js` が `window.EIGO_QUEST_QUESTIONS_BUNDLE` をプライマリデータソースとして返し、12 単元（`GR`, `P01`〜`P10`, `WM`）を `order` 順で提供する。
- `WM` 単元は英文 0 問のため、街画面で `WM` のみ＋英文パターンのみ選択した場合は出題候補 `0問` となり、出発ボタンが無効化＋案内文が表示されることを確認。

#### (2) 既存ユーザーの `localStorage` / Firebase 互換・安全フォールバック
- **`eigo_quest_settings_v1`**：
  - `selectedChapterIds` に旧章 ID（`unit1`〜`unit6`）のみが残っている場合、`validChapterIds` フィルタで空配列になるため、既存 `parseSyncedSettings()` のフォールバックにより **全 12 単元選択** へ安全に自動補正する（`Firebase` 同期データ読込時も同じ関数を通るため安全）。
  - `selectedPatternIds` は `#14` 確定方針に従い互換維持。
  - `includedFlagLevels`（`#39`）はそのまま保持。
- **`eigo_quest_history_v1` / `eigo_quest_flags_v1`**：
  - 旧キー（`u1_s1::en_to_ja_sentence` 等）が残っていてもエラーにせず保持し、現在の有効 1,884 問に存在する新 ID（`j1-P01-01-001` 等）のみ集計・表示する。
  - **切替時の案内方針（確定・A案）**：**サイレント切替**（通知なし。Lv/EXP/HP/アイテム/戦績カウント/図鑑はそのまま維持）。
- **`eigo_quest_autosave_v1`**：
  - 旧仮データの `questionKeys` を含むオートセーブが起動時に残っている場合、`restoreAutosaveSession()` が `reason: 'mismatch'` を返して安全に `clearAutosave()` し、アプリをクラッシュさせない（`renderAutosaveBanner()` 側でも無効キー検知時にバナーを出さずクリーンアップする補強を入れる）。
- **Lv / EXP / HP / アイテム / 戦績 / 図鑑 / 主人公名**：キー・構造不変のため 100% そのまま引き継がれる。

#### (3) 大量問題（1,884問）による描画性能・メモリ・スクロール配慮
- **戦績タブ④「問題一覧」（`js/screens-ui.js`）**：
  - 現行は `filtered` 全件を一括 `innerHTML` 生成しているため、216 問では軽かったが **1,884 問では DOM ノードが約 9 倍に膨らみ、スマホでのタブ切替遅延・メモリ圧迫・長いスクロール** が懸念される。
  - **対策（確定・A案）**：**初期表示 50 件＋下部「さらに 50 件を表示（残り X 問）」ボタン** で段階追加描画する（絞り込み条件変更時は先頭 50 件へリセット、統計サマリー・苦手復習ボタンは **全件対象** で計算）。
- **街画面（`#chapter-list`）**：6 単元 → 12 単元に増えるため、375px / 768px / 1280px でカードの折り返し・スクロール量・タップ領域（44px〜）を確認。
- **初期ロード・オフライン**：`data/questions-bundle.js`（minify 後 約 350〜450 KB / gzip 後 約 55〜75 KB）を `sw.js` でプリキャッシュし、オフライン起動を保証する。
- **統計計算コスト**：`renderRecordsStats()` や `updateGlobalWeakBadge()` が毎回 1,884 件分の `storage.getStats(key)` を呼んでもメモリキャッシュ（`historyCache`）参照で数 ms だが、必要に応じ `renderRecordsView()` 内での二重走査を避ける。

#### (4) `sw.js` キャッシュ更新方針
- 本番差し替えリリース時に `node scripts/bump-sw.mjs` で `CACHE_NAME` をインクリメントし、`PRECACHE_ASSETS` に不要ファイル・欠損ファイルがないことを `test/check-static.mjs` および `scripts/check-release.mjs` で検証する。

---

### 3. 実装ステップ（順序）
1. `#14`・`#46` 完了状態を確認し、`node scripts/questions-cli.mjs validate --grade j1` & `build --grade j1` を実行。
2. `js/question-bank.js` のデフォルトソースを本番バンドル（1,884問）へ切替。
3. `js/quiz-session.js` の `renderAutosaveBanner()` に不在/無効キー検知時の自動クリーンアップガードを追加。
4. `js/screens-ui.js` に戦績タブ④「問題一覧」の段階描画（**初期 50 件＋「さらに 50 件を表示」ボタン**）を実装。
5. 承認済みの旧仮データ `data/chapters.js` を安全に削除し、`index.html` の `<script>` 読み込み削除・文言確認、`sw.js` の `PRECACHE_ASSETS` 更新＆`CACHE_NAME` バンプを実施。
6. `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py` を本番 1,884 問・旧データ互換・段階描画・`data/chapters.js` 参照除去向けに更新し、`node test/check-all.mjs` 全件 PASS を確認。

---

### 4. 検証計画
- **コードレビュー重点観点**：旧章ID・旧オートセーブ・旧履歴IDでのクラッシュゼロ、1,884問でのDOM過大生成防止、`escapeHtml()` / `textContent` 徹底、`sw.js` バンプ漏れなし、`data/chapters.js` の残留参照ゼロ。
- **静的・構文チェック（`node test/check-static.mjs`）**：全件 PASS。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 全 12 単元・1,884 問のロード整合（`WM` の英文 0 問含む）
  - 旧 `selectedChapterIds: ['unit1']` → 全 12 単元フォールバック
  - 旧 `autosave`（`u1_s1::...`）→ 安全破棄＆エラーなし
  - 旧 `history` / `flags` 共存時の無エラー・Lv/EXP/HP/戦績/主人公名保持
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 375px / 768px / 1280px × ライト/ダークで街画面 12 単元選択・6 パターン・戦績タブ④段階描画・横スクロールなし
  - クイズ 10 問（雑魚→ボス 3 撃）通しプレイ・熟語・固定 4 択・差分下線 `#36`・3 段階フラグ `#39`
  - 初期ロード・タブ④描画時間の計測（体感遅延なし）
- **セキュリティテスト**：XSS ペイロード、破損 JSON / 異常値 `localStorage`、外部通信なし。
- **リリース前点検**：`node scripts/check-release.mjs`。

---

### 5. 確定した設計論点（ユーザー承認済み）
1. **旧仮データ `data/chapters.js` の扱い**：**B案（削除する）**。ユーザー承認済み・`#10` Step 3 実装時に安全に削除し、`index.html` / `sw.js` / テストも同期更新する。
2. **戦績タブ④「問題一覧」1,884 問の描画方式**：**A案（初期 50 件表示＋「さらに 50 件を表示」ボタン）**。
3. **旧履歴・フラグキー切替時の案内**：**A案（サイレント切替）**。通知なし、Lv/EXP/HP/アイテム/戦績カウント/図鑑はそのまま維持。

---

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか（① `#14` → ② `#46` → ③ `#10` の順序・依存が明確）
- [x] 変更範囲がプロジェクト内に収まっているか（`data/chapters.js` 削除はユーザー承認済み）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ**：1,884 問化に伴う最大の実害リスクは ①戦績タブ④の全件一括 DOM 描画によるスマホ負荷、②旧 `localStorage`（`unit1`〜`unit6` / 旧オートセーブ `u1_s1::...`）からの復帰エラーの 2 点。いずれも Plan に対策を明記した。全設計論点はユーザー最終承認済み（`【計画済み】`）。

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
- **判定**: **PASS**（Critical: 0 件 / Major: 0 件 / Minor: 1 件・全試験合格）

### コードレビュー（5観点）
- **バグ・エッジケース**:
  - `js/app.js`: 旧章 ID（`unit1`〜`unit6`）のみの `selectedChapterIds` は `parseSyncedSettings()` で全 12 単元へ自動フォールバックされることを確認（Firebase 同期読込も同一経路）。
  - `js/quiz-session.js`: `renderAutosaveBanner()` に全問題キー（`enabled !== false`）との整合チェックが追加され、旧キー（`u1_s1::...` 等）検知時に `clearAutosave()`・`finalizeAbandonedRun()`・バナー非表示まで安全に完了することを確認。`appendNextBossQuestion()` の `lockedInputMode` フィルタ整合も確認済み。
  - `js/screens-ui.js`: 戦績タブ④「問題一覧」の初期 50 件＋「さらに 50 件を表示」段階描画、絞り込み変更時の 50 件リセット、統計サマリー・苦手復習ボタンの全件対象維持、`WM` 単元英文 0 問時の出発無効化・案内文切替を確認済み。
- **セキュリティ・プライバシー**: `escapeHtml()` / `textContent` 徹底、プロトタイプ汚染防御、破損 JSON / 異常値 `localStorage` フォールバック、個人情報・意図しない外部通信 0 件を確認。
- **規約・UI/UX**: ゼロビルド・IIFE＋`window.*`・`./` 相対パス・DOM null ガード・ボタン最小高さ 44px 以上・CSS 変数によるライト/ダーク両対応・`sw.js` `CACHE_NAME` バンプ（`eigo-quest-v37` → `eigo-quest-v38`）および `PRECACHE_ASSETS` 整合を確認。
- **Plan・スコープ整合**: 削除ファイルはユーザー承認済みの `data/chapters.js` 1 件のみ。アプリ本体・HTML・SW への `chapters.js` / `EIGO_QUEST_CHAPTERS` 残留参照 0 件（`rg` 検証済み）。Plan の無変更対象ファイル群はすべて無変更。
- **指摘一覧**:
  - Critical: 0 件
  - Major: 0 件
  - Minor: 1 件（記録のみ・修正不要）: `js/screens-ui.js` の `recordsVisibleCount` は同一絞り込み条件のまま戦績画面を再オープンした際に前回の表示件数を維持する挙動（実用上自然で問題なし）。

### 自動試験・セキュリティ検証・リリース前点検結果
| 項目 | コマンド | 結果 |
|---|---|---|
| 問題 JSON バリデーション | `node scripts/questions-cli.mjs validate --grade j1` | **PASS**（12 単元・1,884 問・enabled=1884・エラー 0 件） |
| 静的・構文チェック | `node test/check-static.mjs`（`check-all.mjs` 内） | **73 PASS / 0 FAIL**（1.74s） |
| 単体・異常データテスト | `node test/test-unit.mjs`（`check-all.mjs` 内） | **74 PASS / 0 FAIL**（3.68s） |
| ブラウザ E2E・レスポンシブ・XSS・外部通信 | `python3 test/test-e2e.py`（`check-all.mjs` 内） | **28 PASS / 0 FAIL**（84.01s） |
| 一括検証ランナー | `node test/check-all.mjs` | **3 PASS / 0 FAIL**（総実行時間 89.43s） |
| 残留参照スキャン | `rg -n "chapters\.js\|EIGO_QUEST_CHAPTERS"` | **PASS**（アプリ・HTML・SW 残留 0 件、テストの削除検証のみ） |
| リリース前点検 | `node scripts/check-release.mjs` | **3 PASS / 1 WARN / 0 FAIL**（WARN は承認済み `data/chapters.js` 削除検知のみ） |

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**:
  - `js/question-bank.js`: 本番バンドル（`EIGO_QUEST_QUESTIONS_BUNDLE`、12 単元・1,884 問）を返す `getChapters()` へ切替、旧 `EIGO_QUEST_CHAPTERS` 依存を削除
  - `js/app.js`, `js/quiz-ui.js`, `js/battle-record-ui.js`: `EigoQuestionBank.getChapters()` 参照へ統一（旧章 ID `unit1`〜`unit6` からの全 12 単元自動フォールバック確認済み）
  - `js/quiz-session.js`: `renderAutosaveBanner()` に不在/無効キー検知時の自動クリーンアップガード（`clearAutosave()`＋バナー非表示）追加、`appendNextBossQuestion()` の `lockedInputMode` フィルタ整合補強
  - `js/screens-ui.js`, `css/screens.css`: 単元カードの熟語数表示・空プール案内文改善、戦績タブ④「問題一覧」の段階描画（初期 50 件＋下部「さらに 50 件を表示（残り X 問）」ボタン・最小高さ 44px・ライト/ダーク対応）実装
  - `index.html`: `./data/chapters.js` の `<script>` 読み込みを削除
  - `sw.js`: `PRECACHE_ASSETS` から `./data/chapters.js` を削除、`CACHE_NAME` を `eigo-quest-v37` → `eigo-quest-v38` にバンプ
  - `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`: 本番 12 単元・1,884 問・旧データ互換・問題一覧 50 件段階描画・`data/chapters.js` 削除向けの更新および回帰テスト追加
  - `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/10-production-dataset.md`: 仕様同期およびステータス更新
- **削除ファイル（ユーザー事前承認済み）**: `data/chapters.js`（旧仮データ 216 問）
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/54
