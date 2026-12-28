# Task #46: 教科書画像から問題データ（JSON）を作成する

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- `.agent/rules/question-authoring-rules.md` および `question-create` スキルに準拠し、`data/questions/j{1,2,3}/<UNIT>.json` 形式で問題データを作成する。
- **完了範囲（A案確定）**: 中1（`data/questions/j1/*.json` 12 ファイル：`GR`, `P01`〜`P10`, `WM`・計 1,884 問）の **品質レビュー・修正・アプリ表示用の単元ラベル定義（章コード・章タイトル・説明文）** まででクローズする。中2（`j2`）・中3（`j3`）の作成は別タスクへ切り出す。
- **進行順序（A案確定）**: ① `#14`（JSON管理・`enabled`・変換スクリプト基盤） → ② **`#46`（中1品質レビュー・単元ラベル確定）** → ③ `#10`（本番データ差し替え）。

### UI / 演出 / データ保存
- **責務分離**: `#46` はデータ作成・品質保証・単元ラベル定義に専念し、アプリ本体の読み込み・UI改修は `#14`（基盤）および `#10`（本番差し替え）へ分離する。
- **収録対象**: リポジトリに収録するのは検証済みの問題 JSON（`data/questions/j1/*.json`）および単元ラベル定義のみとする。

### エッジケース・制約
- **品質チェック基準（A案確定）**:
  - 自動バリデーション全件 PASS（`#14` で追加される必須 9 キー目 `enabled: boolean` を含む）
  - 単元ごとの日本語訳の自然さ（直訳・機械訳・敬体/常体混在の解消）
  - ダミー選択肢の紛らわしさ（品詞・時制・単複・語順の整合、差分下線との相性）
  - `alts`（短縮形・表記ゆれ）および `note`（解説・品詞・語法）の正確性レビュー・修正
- **元データ・安全性・プライバシー**:
  - Google ドライブ等の元データ保管先は読み取り専用（`readonly`）のみ使用する。
  - 元画像・一時ファイル（`scratch/` 等）・手書き個人情報（生徒名・出席番号・クラス・学校名等）は一切文字起こし・問題化・コミットしない。
  - 著作権・商標権を侵害する表現を含めない。

### 確認・承認メモ
- 人へ確認した論点・決定事項：
  - 完了範囲：A案（中1 12ファイル・1,884問の品質レビュー＋単元ラベル定義でクローズ、中2/中3は別タスクへ切り出し）
  - 品質チェック基準：A案（自動バリデーション全件PASS＋日本語訳・ダミー選択肢・`alts`・`note` のレビュー・修正）
  - 進行順序：A案（① `#14` → ② `#46` → ③ `#10`）

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

> 進行順序：① `#14`（基盤・`enabled`・CLI・熟語3区分） → **② `#46`（中1 1,884問品質レビュー・単元ラベル `_units.json`）** → ③ `#10`（本番データ差し替え）。
> 本タスクは **データ品質保証と単元ラベル定義に専念** し、アプリ本体コード（`js/*.js`, `index.html`, `css/*`, `sw.js`）は変更しない。

### 1. 変更対象ファイル一覧

#### 新規作成
- `data/questions/j1/_units.json`：中 1 単元ラベル定義の正本（`GR`, `P01`〜`P10`, `WM` の 12 単元について `unit`, `code`, `title`, `description`, `order` を定義）。ファイル名が `_` 始まりのため、`scripts/questions-cli.mjs` の問題 JSON 走査対象（`/^[A-Z0-9]+\.json$/`）から自動除外する設計で `#14` と整合させる

#### 変更（レビューで修正が見つかったファイルのみ）
- `data/questions/j1/GR.json`（144問）
- `data/questions/j1/P01.json` 〜 `P10.json`（各156問・計1,560問）
- `data/questions/j1/WM.json`（180問：単語40×3・熟語20×3・英文0問）
- `data/questions-bundle.js`（`#14` 作成済みCLIの `build` 再実行による最新反映）

#### 無変更
- アプリ本体コード（`index.html`, `styles.css`, `css/*`, `js/*.js`, `sw.js`, `data/chapters.js`, `data/dungeons.js`, `data/monsters.js`）
- `firestore.rules`, `test/*`, `scripts/*`（必要に応じて `questions-cli.mjs` の `_units.json` 除外は `#14` 側で設計済み）

#### 削除
- **0 件**

---

### 2. 詳細設計

#### (1) 対象 12 ファイル・1,884 問の実測状況（検収済み）
| ファイル | 合計 | 単語 (01/02/03) | 熟語 (07/08/09) | 英文 (04/05/06) |
|---|---:|---:|---:|---:|
| `GR.json` | 144 | 22×3 | 10×3 | 16×3 |
| `P01.json`〜`P10.json`（各） | 156 | 24×3 | 10×3 | 18×3 |
| `WM.json` | 180 | 40×3 | 20×3 | 0 |
| **合計** | **1,884** | **906** | **390** | **588** |

- 現状の自動チェック実測：構文エラー 0、必須 8 キー欠損 0、ID 形式/型コード不一致 0、ID 重複 0、`unit` 不一致 0、`choices` 不整合 0、`(type, question)` 重複 0、空 `note` 0、XSS 疑い文字列 0。
- 要確認ポイント：
  - **`enabled` キー**：`#14` で全 1,884 件へ `"enabled": true` 付与済みであること。
  - **`alts` 空件数**：1,117 件（`*_choice` では不要ケースが多いが、`*_input` での短縮形・表記ゆれ抜けを重点監査する）。
  - **`~` / `～` 含有**：99 件（主に `WM.json` 等の熟語 `a lot of ~` / `たくさんの～`）。**英語側 `~`・日本語側 `～` の維持で確定**（表記崩れの有無のみ確認）。

#### (2) 品質レビュー手順（自動チェック ＋ 3バッチ全問精査）
- **Phase A：自動品質スクリプトチェック（`node scripts/questions-cli.mjs validate` ＋ 追加監査）**
  - 必須 9 キー・ID/単元/重複/選択肢の完全検証（エラー 0 件）。
  - 句読点不整合（英文の末尾 `.` / `?` / `!`、和文の末尾 `。` / `？` の対応チェック）。
  - 敬体/常体の混在検出（同一単元の文章和訳で「です/ます」と「だ/である」の混在）。
  - `*_input` における短縮形（`I'm`, `don't`, `isn't`, `can't` 等）の `alts` 補完漏れ検出。
  - `~` / `～` 表記監査（英語側 `~`・日本語側 `～` の維持確認、99 件）。
- **Phase B：単元別レビュー（A案確定：3 バッチ全問精査）**
  - **バッチ 1**：`GR.json`, `P01.json`, `P02.json`, `P03.json`（612問）
  - **バッチ 2**：`P04.json`, `P05.json`, `P06.json`, `P07.json`（624問）
  - **バッチ 3**：`P08.json`, `P09.json`, `P10.json`, `WM.json`（648問）
  - 観点：
    1. **日本語の自然さ**：直訳・機械訳・不自然な敬体/常体混在・意味が曖昧な訳がないか。
    2. **ダミー選択肢の質**：品詞・時制・単複・疑問/否定が正解と揃っているか、明らかに浮いた選択肢や複数正解になり得るダミーがないか、差分下線（`#36`）と相性が良いか。
    3. **`alts` の妥当性**：入力式（`03`/`06`/`09`）で自然な短縮形・ひらがな/漢字/カタカナゆれ・必須でない句読点への配慮があるか。
    4. **`note` の正確性**：中学生が読んで分かりやすい簡潔な説明・品詞・語法誤りがないか。
    5. **スペル・句読点**：英単語の綴り・固有名詞の先頭大文字・文末記号。
    6. **ID 不変性の厳守**：修正はテキスト・配列内容のみとし、既存 ID は絶対に変更・削除しない（削除が必要な場合は `#14` の `disable --id` で `"enabled": false` に論理削除）。

#### (3) 単元ラベル定義（`data/questions/j1/_units.json`）
- 並び順・表記（確定）：**`GR` → `P01`〜`P10`（`P`＝`PROGRAM` の略）→ `WM`**
- 形式例：
  ```json
  [
    { "unit": "GR", "code": "GR", "title": "重要文法まとめ", "description": "中学1年で学ぶ基本文法の確認", "order": 0 },
    { "unit": "P01", "code": "P01", "title": "PROGRAM 1（単元テーマ）", "description": "主な文法・表現", "order": 1 },
    ...
    { "unit": "P10", "code": "P10", "title": "PROGRAM 10（単元テーマ）", "description": "主な文法・表現", "order": 10 },
    { "unit": "WM", "code": "WM", "title": "テーマ別単語・熟語", "description": "日常・学校・季節などの基本語彙と熟語", "order": 11 }
  ]
  ```
- ※ 著作権配慮：教科書の目次・本文を丸写しせず、学習単元・文法テーマに基づくオリジナルの簡潔な日本語ラベルとする。

#### (4) 元データ安全運用・プライバシー
- Google ドライブ等の元データ保管先は **`readonly` のみ**（編集・削除・アップロード禁止）。
- 一時画像・メモはリポジトリ外（`scratch/`）のみに置き、コミット前に `git status` で画像・個人情報・一時ファイルが混入していないことを必須確認する。

---

### 3. 実装ステップ（順序）
1. `#14` 完了後、`node scripts/questions-cli.mjs validate --grade j1` がエラー 0 件であることを確認。
2. Phase A 自動品質チェック（句読点・敬体常体・短縮形 `alts`・`~`/`～`・複数正解疑い）を実行し修正候補リストを出力。
3. Phase B を 3 バッチ（`GR〜P03` / `P04〜P07` / `P08〜WM`）に分けて品質レビュー＆修正（ID 不変・`enabled` 維持）。
4. `data/questions/j1/_units.json` を作成（オリジナル単元ラベル 12 件）。
5. `node scripts/questions-cli.mjs validate --grade j1` と `node scripts/questions-cli.mjs build --grade j1` を実行し、エラー 0 件と `data/questions-bundle.js` 更新を確認。
6. `git status` で不要ファイル・元画像・個人情報の非混入を確認。

---

### 4. 検証計画
- **コードレビュー重点観点**：ID 不変性（既存 1,884 ID が 1 件も変更・欠落していないか）、`git diff` に不要なフォーマット崩れや個人情報・著作権侵害表現がないか、`enabled` 保持。
- **静的・構文チェック（`node test/check-static.mjs`）**：全件 PASS。
- **バリデーション（`node scripts/questions-cli.mjs validate --grade j1`）**：全 9 キー・ID・重複・選択肢エラー 0 件。
- **ロジック単体検証（`node test/test-unit.mjs`）**：全件 PASS（バンドル生成後の整合性確認含む）。
- **ブラウザ・レスポンシブ確認**：データタスク単体のため既存 `python3 test/test-e2e.py` の回帰 PASS を確認。
- **セキュリティテスト**：問題データ全件に `<script` / `onerror=` / `javascript:` / メールアドレス / 電話番号 / 生徒名らしき個人情報が 0 件であることを正規表現スキャンで確認。

---

### 5. 確定した設計論点（ユーザー承認済み）
1. **単元の並び順・表記（`_units.json`）**：**`GR` → `P01`〜`P10`（`P`＝`PROGRAM` の略）→ `WM`**
2. **`~` / `～` 表記**：**英語側 `~`・日本語側 `～` の維持で OK**
3. **レビュー粒度**：**A案（3 バッチ全問精査：`GR〜P03` / `P04〜P07` / `P08〜WM`）**

---

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか（中1 12ファイル・1,884問でクローズ、中2/中3は別タスク切り出しを確認）
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除 0 件）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ**：実測で `data/questions/j1/*.json` はすでに 8 キー構造検証エラー 0 件と高品質なため、Step 3 では機械的チェックだけでなく「日本語の自然さ・ダミー選択肢・短縮形 `alts`・`~`/`～` 表記」の学習品質改善と `_units.json` 作成に注力できる。全設計論点はユーザー最終承認済み（`【計画済み】`）。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **指摘（Critical / Major / Minor の件数と要旨）**：**Critical: 0 件 / Major: 0 件 / Minor: 0 件**
  - **データ不変性検証（機械検証）**：`origin/main` と比較し、12 ファイル・1,884 問すべての `id` / `unit` / `type` / `enabled` の変更・欠落 **0 件**（修正内訳：`question` 196 件 / `answer` 98 件 / `choices` 122 件 / `alts` 126 件 / `note` 270 件）。
  - **`data/questions/j1/_units.json` 検証**：12 単元、`GR` → `P01`〜`P10` → `WM`（`order: 0..11`）、オリジナル文法・テーマ表記（著作権・個人情報問題なし）、`data/questions-bundle.js` の `units` と完全一致。
  - **無変更・安全確認**：`js/*.js`, `index.html`, `styles.css`, `css/*`, `data/chapters.js`, `.agent/` は無変更、`sw.js` は `data/questions-bundle.js` 更新に伴う `CACHE_NAME` バンプ（`eigo-quest-v36` → `eigo-quest-v37`）のみ、ファイル削除 0 件。
- **`code-agent` 差し戻し・対応内容・未採用 Minor の理由**：差し戻しなし（0 往復）。
- **人へ判断を仰いだ論点**：なし（Plan 確定事項どおり）。

### 実施項目・コマンド・結果
- 問題データ検証（`node scripts/questions-cli.mjs validate --grade j1`）：**PASS**（12 ファイル・1,884 問、`enabled=1884, disabled=0`、エラー 0 件・XSS 警告 0 件）
- リリース前点検（`node scripts/check-release.mjs`）：**PASS**（`4 PASS / 0 WARN / 0 FAIL`：秘密情報・個人パスなし、不要ファイルなし、削除 0 件、`sw.js` `v36`→`v37` 確認）
- 静的・構文チェック（`node test/check-all.mjs` / `check-static.mjs`）：**PASS**（2.00s）
- ロジック単体検証（`node test/check-all.mjs` / `test-unit.mjs`）：**PASS**（`70 PASS / 0 FAIL`、2.84s）
- ブラウザ・レスポンシブ確認（`node test/check-all.mjs` / `test-e2e.py`）：**PASS**（`27 PASS / 0 FAIL`、84.85s、総計 89.69s）
- セキュリティテスト（正規表現全件スキャン）：**PASS**（12 ファイル・1,884 問＋`_units.json` に対し `<script` / `on*=` / `javascript:` / `<iframe|svg|img|object|embed>` / メールアドレス / 電話番号 / 個人情報キーワード **0 件**）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 該当なし（全件初回 PASS）。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**: `data/questions/j1/_units.json`（新規・12単元ラベル定義）、`data/questions/j1/*.json`（12ファイル・1,884問を3バッチ並列レビュー修正）、`data/questions-bundle.js`（最新ビルド）、`sw.js`（`eigo-quest-v36` → `eigo-quest-v37`）、`TaskList.md`、`docs/tasks/46-create-question-json.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/53
- **備考**: アプリ本体コード（`js/*.js`, `index.html`, `css/*`, `data/chapters.js`）無変更・ファイル削除 0 件・既存 1,884 ID／`enabled: true` 完全不変。
