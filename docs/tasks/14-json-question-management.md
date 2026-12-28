# Task #14: JSONによる問題データの管理・番号付与・番号指定削除

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- 問題データの正本（SSOT）を `data/questions/j{1,2,3}/<UNIT>.json` とし、Web画面からではなく **Antigravity 上で登録・検証・番号指定削除（論理削除＝無効化）・再有効化・アプリ反映** を行える構成にする。
- **アプリ統合方式（A案確定）**: Node スクリプトで `data/questions/j{1,2,3}/*.json` を同期ロード用バンドル JS（`data/chapters.js` または `data/questions-bundle.js`）へ変換・生成し、ゼロビルド静的 PWA・オフライン動作・既存テスト互換を維持する。
- **ID 体系と履歴キー（A案確定）**: JSON の `{学年}-{単元}-{パターン}-{通番3桁}` 形式（例：`j1-P01-01-001`）をそのまま学習履歴・フラグのキーとして採用する（現行 `makeQuestionKey` の二重管理を解消）。
- **削除運用・有効フラグ（A案＋案②確定）**:
  - 各問題オブジェクトに **`"enabled": true/false`**（boolean）を追加する（新規作成・現行有効データは `true`）。
  - Antigravity 用 CLI スクリプト（例：`scripts/questions-cli.mjs`）で「検証 / 無効化（`--disable <ID>` または `--delete <ID>` → `enabled: false` に更新） / 再有効化 / バンドル生成」を行えるようにする。
  - 論理削除（JSON 上に残したまま `enabled: false`）にすることで **ID の重複・再利用を自動防止** する（別台帳なしで単一 JSON 内で完結）。
- **熟語（`idiom`）の扱い（A案確定）**: 街画面「出題パターン」に **熟語（和訳／英訳）** を追加し、単語・英文・熟語の 3 区分で出題・絞り込みできるようにする。

### UI / 演出 / データ保存
- **ゼロビルド静的 PWA 維持**: 変換生成されたバンドル JS を `<script src="./...">` で同期ロードし、`sw.js` のプリキャッシュおよび `CACHE_NAME` バンプでオフライン配信・更新反映を行う。
- **固定4択対応**: JSON の `choices`（固定4件）を優先使用し、差分下線（`#36`）・アイテム `delete_half` / `spell_rewrite` と整合させる。
- **出題パターン拡張**: 単語（和訳/英訳）・英文（和訳/英訳）・熟語（和訳/英訳）の 3 区分に対応させる（熟語の制限時間・EXP は Plan で明文化・確定）。
- **`localStorage` / Firebase 互換・無効化IDの整合**:
  - `eigo_quest_history_v1`・`eigo_quest_flags_v1` に無効化済み ID（`enabled: false`）や旧形式IDの履歴・フラグが残っていてもエラーにせず保持する。
  - 出題プール・問題一覧（タブ④）・件数集計（該当問数など）からは **`enabled === false` の問題を除外** する。
  - オートセーブ内に無効化済み・存在しない ID が含まれる場合は安全にスキップ／フォールバックする。

### エッジケース・制約
- **ID 非再利用・通番揃え**: 削除（無効化）した問題レコードを JSON に残すため、既存最大通番は巻き戻らず ID 再利用が起きない。同一語句・英文から複数パターンを作る場合は末尾3桁の通番を揃える。
- **必須キー拡張に伴う同期事項（※本 Step 1 では未編集）**:
  - `.agent/rules/question-authoring-rules.md`（必須 8 キー → 9 キー：`enabled` boolean 追加）
  - `.agent/skills/question-create/SKILL.md`（新規生成テンプレート・バリデーションへの `enabled` 追加）
  - 既存の中 1 問題 JSON（`data/questions/j1/*.json`、12 ファイル・1,884 問）への `"enabled": true` 付与
  - ※ ルール改定はユーザー承認後（`rule-add`）、既存 JSON への `"enabled": true` 付与は Step 2 Plan／Step 3 実装に含める。
- **入力検証・セキュリティ・著作権**:
  - 問題データ（`question` / `answer` / `choices` / `note`）の描画は `textContent` / `escapeHtml()` を徹底する。
  - CLI スクリプト（`scripts/`）は未検証入力のシェル文字列結合（`exec` 等）を禁止し、引数配列（`execFile` 等）や Node 標準 `fs` API のみを用いる。
  - 元画像・個人情報・著作権侵害表現は含めない。
- **未承認タスクとの切り分け**: 本番データ差し替え（`#10`）および中1 1,884 問の品質レビュー（`#46`）は別途承認・進行する。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

> 進行順序：**① `#14`（基盤・`enabled`・CLI・熟語3区分）** → ② `#46`（中1 1,884問品質レビュー・単元ラベル `_units.json`） → ③ `#10`（本番データ差し替え・旧保存互換・1,884問描画性能）。
> 本計画では **ファイル削除 0 件**、**リポジトリ外への変更 0 件**。

### 1. 変更対象ファイル一覧

#### 新規作成
- `scripts/questions-cli.mjs`：Antigravity 用問題データ管理 CLI（Node 標準 `fs` / `path` のみ、外部依存ゼロ）
- `data/questions-bundle.js`：`scripts/questions-cli.mjs build` で `data/questions/j{1,2,3}/*.json` から自動生成される同期ロード用バンドル JS（`window.EIGO_QUEST_QUESTIONS_BUNDLE`）。**`#14` 時点では既存 `data/chapters.js` を破壊せず共存**させ、`#10` で本番切替を行う
- `js/question-bank.js`（軽量アダプタ、約 180〜240 行）：`window.EIGO_QUEST_QUESTIONS_BUNDLE` またはレガシー `EIGO_QUEST_CHAPTERS` を統一形式へ正規化する単方向依存モジュール（`data/*` → `js/question-bank.js` → `js/grading.js`）。肥大化気味の `js/grading.js`（969行）・`js/screens-ui.js`（999行）・`js/quiz-ui.js`（1,211行）の膨張を防ぐ

#### 変更
- `data/questions/j1/*.json`（12 ファイル・1,884 問）：`init-enabled` コマンドにより全レコードへ `"enabled": true` を一括付与（既存 8 キー・ID・並び順は不変）
- `js/grading.js`：
  - `PATTERNS` を 4 種 → **6 種**（`en_to_ja_idiom`, `ja_to_en_idiom` 追加）へ拡張、`PATTERN_ORDER` 更新
  - `buildQuestion()` / `buildQuestionPool()` で `enabled === false` を除外、レコード固有 `id` が新形式 ID の場合は `q.key = item.id`（旧形式は既存 `EigoStorage.makeQuestionKey()` へフォールバック）
  - `choices`（4件固定配列）が問題オブジェクトに存在する場合は優先利用（`spell_rewrite` 変換時もペアとなる選択式レコード `02`/`05`/`08` の固定 4 択を優先参照し、無効/欠損時のみ `generateChoices()` にフォールバック）
  - `calculateQuestionExp()` に熟語 2 パターンを追加
- `js/quiz-session.js`：
  - `getTimeLimitSeconds()` で熟語（`idiom`）の制限時間を明示判定（現行 `patternId.includes('word')` だと熟語が文章扱いになるため明示分岐）
  - `restoreAutosaveSession()` で無効化済み（`enabled: false`）・存在しない ID を含むオートセーブを安全に破棄・フォールバック
- `js/quiz-ui.js`：
  - `INSTRUCTION_MAP` に `en_to_ja_idiom` / `ja_to_en_idiom` を追加
  - `renderChoiceButtons()` で `q.fixedChoices`（4件）を優先使用（シャッフル表示・`sess.currentChoices` はプレーン文字列維持・`delete_half` 連携）
  - `computeChoiceDiffSegments()` 適用判定：**英文のみ対象**（単語・熟語は対象外、承認確定）
- `js/app.js`：
  - `parseSyncedSettings()` で既存ユーザーの保存済み `selectedPatternIds` はそのまま維持（1回限りの自動移行判定は作らない／新規ユーザーは全6種ON、承認確定）
- `index.html`：
  - 読み込み順に `./data/questions-bundle.js`（`./data/chapters.js` の直後）と `./js/question-bank.js`（`./js/grading.js` の直前）を追加
  - ヘルプモーダル内の制限時間・基本EXP・出題パターン説明文を熟語対応へ同期
- `sw.js`：
  - `PRECACHE_ASSETS` へ `./data/questions-bundle.js`, `./js/question-bank.js` を追加
  - `CACHE_NAME` を `eigo-quest-v35` → バンプ（`node scripts/bump-sw.mjs` 相当）
- `test/check-static.mjs` / `test/test-unit.mjs` / `test/test-e2e.py`：回帰テスト追記（新規 CLI・`enabled` 除外・熟語 6 パターン・固定 4 択・新 ID キー互換）

#### 無変更
- `data/chapters.js`（仮データ 216 問は `#10` 完了まで既存テスト互換のため無変更維持）
- `data/dungeons.js`, `data/monsters.js`, `firestore.rules`, `js/storage-schema.js`, `js/storage.js`, `js/battle-stats.js`, `js/cloud-sync.js`, `js/ranking.js`, `js/audio.js`, `js/effects-ui.js`, `css/*`（必要最小限のパターン一覧グリッド調整がある場合のみ `css/screens.css`）

#### ユーザー承認対象（`.agent/` 配下・本 Step 2 では未編集）
- `.agent/rules/question-authoring-rules.md`（必須 8 キー → **必須 9 キー**：`enabled: boolean` 追加、バリデーション項目追加）
- `.agent/skills/question-create/SKILL.md`（生成テンプレート・検証への `"enabled": true` 追加）
- `.agent/rules/eigo-quest-spec.md`（Step 5 同期：4 パターン → 6 パターン、熟語の制限時間・EXP・差分下線仕様）

#### 削除
- **0 件**

---

### 2. 詳細設計

#### (1) 必須 9 キー化（`"enabled": true/false`）と既存 1,884 問への一括付与
- 既存 12 ファイル（`GR.json` 144問、`P01`〜`P10.json` 各156問、`WM.json` 180問、計 **1,884 問**）は実測上、必須 8 キー・ID 正規表現・ID 重複・`unit` 一致・`choices` 件数・`(type, question)` 重複・`note` 空チェックすべて **エラー 0 件** だが、`"enabled"` キーのみ **0 / 1,884** 件未付与。
- 全問題オブジェクトへ必須 9 キー目 `"enabled": boolean` を追加する：
  - `validate` では `typeof q.enabled === 'boolean'` を必須検証。
  - `init-enabled` サブコマンドで未設定レコードのみに `"enabled": true` を付与（既に `boolean` のレコードは上書きせず冪等性を担保）。

#### (2) `scripts/questions-cli.mjs` コマンド設計（セキュリティ IPA 1.2 / 1.3 準拠）
- Node 標準 `fs` / `path` のみを使用。シェル実行（`exec` / `execSync`）は一切禁止。
- **ID 入力検証**：`^j[1-3]-(GR|P(0[1-9]|1[0-9])|WM)-0[1-9]-[0-9]{3}$` に一致しない ID は即座に非ゼロ終了。
- **パストラバーサル防止**：解決後パスが `data/questions/` 配下に収まることを `path.resolve` + 境界チェックで確認（`..`・シンボリックリンク外参照を拒否）。
- サブコマンド：
  - `node scripts/questions-cli.mjs validate [--grade j1]`：全 JSON 構文・必須 9 キー・ID 正規表現/型コード一致・ファイル横断 ID 一意性・`unit` 一致・選択式 4 択ユニーク/正解含有・入力式 `choices: []`・同一ファイル `(type, question)` 重複・XSS 危険文字列警告を検証。
  - `node scripts/questions-cli.mjs init-enabled [--grade j1]`：`"enabled"` 未設定レコードに `"enabled": true` を冪等付与（差分件数を出力）。
  - `node scripts/questions-cli.mjs disable --id <ID>`（エイリアス `--delete`）：対象レコードを JSON 上に残したまま `"enabled": false` に更新し、自動で `validate` 実行。
  - `node scripts/questions-cli.mjs enable --id <ID>`：対象レコードを `"enabled": true` に更新し、自動で `validate` 実行。
  - `node scripts/questions-cli.mjs build [--grade j1]`：`enabled === true` と `enabled === false`（ID 非再利用検証用にメタ保持可）を読み込み、同期ロード用 **`data/questions-bundle.js`** を決定論的ソートで生成。`_units.json` が存在する場合は単元ラベル（`code` / `title` / `description`）も同梱。
  - `node scripts/questions-cli.mjs stats [--grade j1]`：単元別・パターン別・有効/無効件数・`alts` 空件数・`~`/`～` 含有件数を集計表示。

#### (3) 同期ロード用バンドル生成設計（ゼロビルド維持）
- **`data/questions-bundle.js`** を新規生成する（`data/chapters.js` 仮データとの責務分離・`#14`〜`#10` 間の安全共存のため）。
- 出力形式：`'use strict'; window.EIGO_QUEST_QUESTIONS_BUNDLE = { version: 1, grade: 'j1', units: [...], questions: [...] };`
- 容量見積り：中 1 JSON 12 ファイルの生サイズは約 717 KB。minify 済み JS 配列なら約 350〜450 KB（GitHub Pages gzip 後 約 55〜75 KB）で静的 PWA の初回プリキャッシュに適正。
- `WM.json` は単語 40×3・熟語 20×3 のみで **英文 0 問** のため、単元データ上で `sentences` が空でもゼロ件安全に動作させる。

#### (4) ID 体系・`localStorage` / Firebase 互換・安全スキップ
- JSON レコードはパターンごとに独立 ID を持つ（例：単語英→日4択 `j1-P01-01-001`、単語日→英4択 `j1-P01-02-001`、単語日→英入力 `j1-P01-03-001`）。
- **キー決定ルール**：
  - JSON 由来問題：`q.key = record.id`（そのまま履歴 `eigo_quest_history_v1`・フラグ `eigo_quest_flags_v1` のキーとして利用）。
  - レガシー仮データ問題：`q.key = EigoStorage.makeQuestionKey(item.id, patternId)`（`#14` 中の後方互換・既存単体テスト互換を維持）。
- **入力/選択ペア連携（重要検収ポイント）**：
  - UI の 6 パターン（例：`ja_to_en_word`）で `choice` モード時は `02` レコード、`typing` モード時は `03` レコードを紐づける（`05`/`06`、`08`/`09` も同様）。
  - `spell_rewrite`（入力式→4択変換）使用時は、同一 `{grade}-{unit}-*-{serial}` のペア選択式レコード（`02`/`05`/`08`）が `enabled === true` ならその固定 4 択を優先利用し、なければ `generateChoices()` へフォールバック。
- **無効化済み ID の扱い**：
  - `eigo_quest_history_v1` / `eigo_quest_flags_v1` 内の無効化済み ID・旧形式 ID は **消去せず保持**（将来 `enable` で復元可能）。
  - 出題プール・戦績タブ④問題一覧・該当問数集計からは `enabled === false` を除外。
  - オートセーブ復元時に無効化済み・不在 ID が 1 件でもあれば安全にオートセーブを破棄しホーム表示へ戻す（既存 `reason: 'mismatch'` 経路を再利用）。

#### (5) 熟語 3 区分（単語・英文・熟語）
- `js/grading.js` の `PATTERNS` を 4 種 → **6 種** に拡張：
  1. `en_to_ja_sentence`（英文→和訳：選択のみ）
  2. `ja_to_en_sentence`（和文→英訳：選択・入力）
  3. `en_to_ja_word`（英単語→和訳：選択のみ）
  4. `ja_to_en_word`（日本語→英単語：選択・入力）
  5. **`en_to_ja_idiom`**（熟語→和訳：選択のみ、JSON `07`）
  6. **`ja_to_en_idiom`**（日本語→熟語：選択・入力、JSON `08`/`09`）
- **制限時間（確定・A案）**：熟語選択 **45秒** ／ 熟語入力 **90秒**（単語 30/60秒 と英文 60/180秒 の中間）
- **基本獲得 EXP（確定）**：単語と同じ（`en_to_ja_idiom:choice` **1 EXP**・`ja_to_en_idiom:choice` **2 EXP**・`ja_to_en_idiom:typing` **3 EXP**）
- **差分下線 `#36`（確定・B案）**：**英文のみ対象。単語と熟語は対象外**
- **街画面「出題パターン」UI**：`#pattern-list` に 6 枚カード（2列×3段または3列×2段、375px 横スクロールなし）として表示。`#patterns-select-all` で 6 種すべて選択。
- **既存ユーザー `selectedPatternIds`（確定・A案）**：メンテナンス性優先で保存値をそのまま維持し、1回限りの自動移行判定は作らない（既存ユーザーは熟語 OFF のまま手動 ON、新規ユーザーは全 6 種 ON）。

#### (6) 固定 4 択と `delete_half` / `spell_rewrite` 連携
- JSON の `choices`（4件）が存在する問題は `grading.shuffleArray(q.fixedChoices)` で表示順のみランダム化して使用する（`sess.currentChoices` はプレーン文字列のまま保持）。
- `delete_half`：固定 4 択のうち `answer` 以外の 2 つを 1 秒グレーアウト（差分下線再計算なし）。
- `spell_rewrite`：ペア選択式レコードの固定 4 択があれば優先利用し、なければ動的生成にフォールバック。

---

### 3. 実装ステップ（順序）
1. **ルール改定承認後**、`rule-agent` で `.agent/rules/question-authoring-rules.md` / `.agent/skills/question-create/SKILL.md` を必須 9 キー化（ユーザー承認後のみ）。
2. `scripts/questions-cli.mjs` を新規作成（`validate` / `init-enabled` / `disable` / `enable` / `build` / `stats`）。
3. `node scripts/questions-cli.mjs init-enabled --grade j1` を実行し、`data/questions/j1/*.json` 1,884 問に `"enabled": true` を付与 → `validate` でエラー 0 件を確認。
4. `node scripts/questions-cli.mjs build --grade j1` で `data/questions-bundle.js` を生成。
5. `js/question-bank.js` を新規作成し、`data/questions-bundle.js` → 統一問題モデル変換を実装。
6. `js/grading.js`, `js/quiz-session.js`, `js/quiz-ui.js`, `js/app.js` を改修（熟語 6 パターン・固定 4 択優先・新 ID キー・`enabled: false` 除外・オートセーブ安全スキップ）。
7. `index.html`（script 順・ヘルプ文言）と `sw.js`（`PRECACHE_ASSETS`＋`CACHE_NAME` バンプ）を更新。
8. `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py` に回帰テストを追記し、`node test/check-all.mjs` 全件 PASS を確認。

---

### 4. 検証計画
- **コードレビュー重点観点**：
  - `scripts/questions-cli.mjs` のシェル文字列結合ゼロ・ID 正規表現・パストラバーサル防御（IPA 1.2 / 1.3）
  - `data/questions/j1/*.json` の XSS 危険文字列不在、`textContent` / `escapeHtml()` 徹底（IPA 1.5）
  - `js/grading.js` / `js/screens-ui.js` / `js/quiz-ui.js` の過度な肥大化回避・IIFE＋`window.*`・単方向依存
  - `enabled: false` 問題が出題・一覧・集計から漏れなく除外され、履歴・フラグは保持されること
- **静的・構文チェック（`node test/check-static.mjs`）**：新規 JS/MJS 構文・`sw.js` 登録・相対パス・禁止パターン
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - `questions-cli.mjs` の `validate` / `disable` / `enable` / `build`（一時コピー上でテスト、ID 不正値・`..` 拒否確認）
  - 熟語 6 パターン・制限時間・EXP・差分下線（承認仕様どおり）
  - 固定 4 択優先・`spell_rewrite` ペア参照・`enabled: false` 除外・旧形式 ID 互換
  - `~` / `～` を含む熟語（99件）の `checkTypedAnswer` 整合確認
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 375px / 768px / 1280px・ライト/ダーク両テーマで街画面 6 パターンカードが横スクロールなく操作可能
  - 熟語（選択／入力）・固定 4 択・`delete_half`・`spell_rewrite`・3 段階フラグ・ヘルプ表記確認
- **セキュリティテスト**：XSS ペイロード混入耐性、破損オートセーブ・無効 ID 復元時の安全フォールバック、外部通信なし
- **既存テストの壊れやすい箇所**：`test/test-unit.mjs`（`PATTERN_ORDER` 4 件前提・`makeQuestionKey`・`chapters.js`・`unit1`/`u1_s1`）、`test/test-e2e.py`（`PATTERN_ORDER` 4 件前提）を更新・共存させること

---

### 5. 確定した設計論点（ユーザー承認済み）
1. **熟語の制限時間**：A案（選択 **45秒** ／ 入力 **90秒**）
2. **熟語の基本 EXP**：単語と同じ（和訳選択 **`1`**・英訳選択 **`2`**・英訳入力 **`3`**）
3. **差分下線（`#36`）**：B案（**英文のみ対象。単語と熟語は対象外**）
4. **既存ユーザーの `selectedPatternIds`**：A案（メンテナンス性優先。保存値をそのまま維持し、1回限りの自動移行判定は作らない。新規ユーザーは全6種ON）
5. **ルール・スキル改定承認**：OK（別担当 `rule-agent` にて `.agent/rules/question-authoring-rules.md` と `.agent/skills/question-create/SKILL.md` の必須 9 キー `"enabled": boolean` 化を実施）

---

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか（実測データで JSON がパターン別独立 ID を持つ点・`WM.json` 英文 0 問・`~`/`～` 99 件を検収済み）
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除 0 件）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ**：既存 `js/grading.js`（969行）・`js/screens-ui.js`（999行）・`js/quiz-ui.js`（1,211行）の肥大化を抑えるため、`js/question-bank.js` の軽量分離を採用。`#14` では `data/chapters.js` を残したまま `data/questions-bundle.js` を生成し、`#10` で本番切替する安全な二段階構成とした。全設計論点はユーザー最終承認済み（`【計画済み】`）。

---

## 3. 試験結果（Test）— Step 4 (`qa-agent` / `tasklist-test`)

### コードレビュー結果（5観点）
- **Critical**: 0 件 / **Major**: 0 件 / **Minor**: 2 件（いずれも不採用・記録のみ）
  1. `scripts/questions-cli.mjs` L476（`buildBundle` の `--out` 出力先）：単体テストでの `os.tmpdir()` 出力検証のため意図的に任意パスを許可。入力側（JSON 読み込み・ID・学年）は `resolveSafeSubpath()` と正規表現で境界・シンボリックリンク検証済み。
  2. `js/grading.js`（1,087 行）：目安（500〜1,000 行）をわずかに超過しているが、新規アダプタ層は `js/question-bank.js`（266 行）へ分離済み。既存大規模分割は機能追加と混ぜない原則に従い別タスク送り。
- **重点確認項目**：
  - セキュリティ（IPA 1.2 / 1.3 / 1.5）：`scripts/questions-cli.mjs` は Node 標準 `fs` / `path` のみ使用（シェル実行 API 0 件）、`resolveSafeSubpath()` で `..`・`\0`・絶対パス・シンボリックリンク外参照を拒否、XSS 危険パターン検知＆`</script>` エスケープ実施。
  - 無変更・安全確認：`data/chapters.js` 無変更、`.agent/` 配下無変更、ファイル削除 0 件。
  - Plan 整合：熟語制限時間 45/90 秒・基本 EXP 1/2/3・差分下線は英文のみ・既存ユーザー `selectedPatternIds` 維持・`sw.js` `v35` → `v36` バンプ＆ `PRECACHE_ASSETS` 登録すべて一致。

### 全試験コマンドと合否結果
| 項目 | コマンド | 結果 | 詳細 |
|---|---|---|---|
| 問題 JSON 検証 | `node scripts/questions-cli.mjs validate --grade j1` | **PASS** | 12 ファイル・1,884 問（enabled=1884, disabled=0）、エラー 0 件・XSS 警告 0 件 |
| 問題統計確認 | `node scripts/questions-cli.mjs stats --grade j1` | **PASS** | 全 12 単元・9 パターン集計正常（`tilde=99`） |
| リリース前点検 | `node scripts/check-release.mjs` | **PASS** | `4 PASS / 0 WARN / 0 FAIL`（秘密情報なし・不要ファイルなし・削除 0 件・`sw.js` バンプ確認） |
| 静的・構文チェック | `node test/check-all.mjs` (`check-static.mjs`) | **PASS** | 全件 PASS（1.81s） |
| ロジック単体・異常データ | `node test/check-all.mjs` (`test-unit.mjs`) | **PASS** | `70 PASS / 0 FAIL`（Task #14 新規 4 スイート含む、2.47s） |
| ブラウザ E2E・レスポンシブ・XSS | `node test/check-all.mjs` (`test-e2e.py`) | **PASS** | `27 PASS / 0 FAIL`（375/768/1280px・ライト/ダーク・Task #14 E2E 含む、79.24s） |

### 差し戻し・PDCA 記録（往復 1 回）
- **事象**：初回 `node test/check-all.mjs` で既存 E2E テスト `Task #37`（`test_task37_records_during_dungeon`）が 1 件 FAIL。
- **根本原因**：L1621 で低 HP ビネット確認のため `HP = 2` を設定したまま L1698-1699 で誤答送信しており、ランダムダメージ（1〜3）で 2〜3 を引くと KO になって Task #38 の KO ガードにより `#quiz-records-btn` が `disabled` になる既存テストの非決定性。
- **対応**：`code-agent` が `test/test-e2e.py` L1697 の誤答送信直前に `window.EigoStorage.healHp(8)` を追加（アプリ本体コードへの変更なし）。再検証にて `node test/check-all.mjs` 全スイート **3 PASS / 0 FAIL**（単体 70/70・E2E 27/27）を確認。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/52
- **新規作成**：`scripts/questions-cli.mjs`（問題データ管理 CLI）、`data/questions-bundle.js`（12単元・1,884問バンドル）、`js/question-bank.js`（JSON／レガシー統一アダプタ）
- **変更**：`data/questions/j1/*.json`（全1,884問へ `"enabled": true` 付与）、`js/grading.js`・`js/quiz-session.js`・`js/quiz-ui.js`・`js/app.js`（熟語 6 パターン・制限時間 45/90秒・EXP 1/2/3・固定 4 択・`spell_rewrite` ペア参照・`enabled: false` 除外・新 ID キー互換・オートセーブ安全フォールバック）、`index.html`、`sw.js`（`eigo-quest-v36`）、`test/*`（Task #14 回帰テスト＋既存 E2E フレイキー修正）、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`、`docs/tasks/14-json-question-management.md`
- **無変更・削除**：`data/chapters.js` 無変更（`#10` まで共存）、ファイル削除 0 件。
