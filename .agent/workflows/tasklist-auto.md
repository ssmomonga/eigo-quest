---
description: Eigo Quest の指定タスクについて、Step 1（仕様検討）から Step 6（PR作成・mainマージ・本番反映）までを途中で確認を挟まず AI に一括でお任せ実行する全自動ワークフロー
---

# Eigo Quest — 全自動開発・リリースワークフロー (`tasklist-auto`)

指定されたタスクについて、現在のステータスから **Step 1（仕様検討）→ Step 2（実装計画）→ Step 3（実装）→ Step 4（試験）→ Step 5（PR作成）→ Step 6（`main` マージ・ブランチ整理）** までを AI に一括でお任せして完遂するためのワークフローです。

> **承認の扱い**：ユーザーが明示的に `/tasklist-auto <タスク番号>` を実行したことをもって、当該タスクの仕様確定・実装計画承認・PR マージ承認をまとめて付与したものとみなします。

## 引数の扱い（必須）
- **対象タスク番号の指定必須**（例：`/tasklist-auto 24`、`/tasklist-auto 19,24`）：
  - 誤って意図しないタスクまで自動マージされるのを防ぐため、**タスク番号が未指定の場合は実行せず、対象番号をユーザーへ確認する**。
  - 指定されたタスクがすでに `【リリース済み】` の場合は、その旨を報告して終了する。
  - 途中のステータス（例：`【仕様検討済み】`・`【計画済み】`・`【実装済み】` 等）にあるタスクを指定した場合は、**現在の次の Step から自動で再開**し、Step 6（リリース）まで完了させる。

## 品質ゲート（省略禁止）
全自動であっても、以下の品質基準・ドキュメント記録は **一切省略せず** 実行すること：
- `.agent/rules/coding-and-ui-rules.md`（ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス・モバイル配慮・アクセシビリティ）
- `.agent/rules/data-and-security-rules.md`（プライバシー・XSS防止・`localStorage` 後方互換・著作権非侵害）
- `.agent/rules/testing-rules.md`（静的チェック・単体検証・Playwright ブラウザ＆レスポンシブ＆セキュリティ試験の **全件 PASS 必須**）
- `docs/tasks/<番号>-<slug>.md` への各 Step 記録（仕様・実装計画・試験結果・変更サマリー）および `TaskList.md` のステータス更新

## 自動停止（エスカレーション）条件
以下のいずれかに該当した場合は、**独断で続行・マージせず、その時点で安全に停止してユーザーへ確認**すること：
1. **既存ファイルの削除が必要になった場合**（安全ルール：ファイル削除前のユーザー確認は絶対厳守）
2. **`.agent/rules/` 配下のルール変更が必要になった場合**（※アプリ仕様書 `.agent/rules/eigo-quest-spec.md` の実装同期は除く）
3. **`localStorage` の既存データ互換性を損なう破壊的変更、または個人情報・セキュリティ上の懸念がある場合**
4. **Step 4（試験）で不合格が発生し、修正・再試験しても解消できない場合**
5. **要件の解釈が複数に大きく分かれ、取り返しのつかない判断が必要な場合**
6. **GitHub コンフリクトが発生した場合**（`git pull` / `git rebase` / `git merge` / PR マージ等でコンフリクトが発生した場合は、独断で解消せず **コンフリクト内容を表示 → 対応方針を提案 → ユーザー承認を得てから** 解消する）

## 実行手順

### 1. 事前チェック（ステータス＆作業ツリー確認）
- `TaskList.md` および対象タスクの `docs/tasks/<番号>-<slug>.md` を読み込み、現在ステータスと要件を確認する。
- `git status -s` と `git branch --show-current` を確認し、他タスクの無関係な変更が混入しない状態であることを確かめる。

### 2. Step 1：仕様確定（`【仕様未検討】` の場合）
- `.agent/rules/eigo-quest-spec.md`・`.agent/rules/data-and-security-rules.md`・既存コードと整合する最適な仕様を策定・セルフレビューする。
- `docs/tasks/<番号>-<slug>.md`（未作成なら `docs/tasks/_template.md` から作成）の「1. 仕様（Spec）」へ確定仕様を記録し、`TaskList.md` を `` `【仕様検討済み】` `` に更新する。

### 3. Step 2：実装計画（`【仕様検討済み】` 以前から進む場合）
- 変更対象ファイル・詳細設計・既存データ互換性・検証計画を設計・セルフレビューする（削除予定ファイルがないことを確認）。
- `docs/tasks/<番号>-<slug>.md` の「2. 実装計画（Plan）」へ記録し、`TaskList.md` を `` `【計画済み】` `` に更新する。

### 4. Step 3：実装（`【計画済み】` 以前から進む場合）
- Plan に沿ってアプリ本体（`index.html`, `styles.css`, `data/*.js`, `js/*.js` 等）を実装する。
- アプリ本体を変更した場合は、`sw.js` の `CACHE_NAME` を 1 つバンプし、新規アセットを `PRECACHE_ASSETS`（またはオンデマンドキャッシュ）へ登録する。
- 確認用 Artifact `eigo_quest.html` を利用している場合は変更を同期する。
- `TaskList.md` および `docs/tasks/<番号>-<slug>.md` を `` `【実装済み】` `` に更新する。

### 5. Step 4：全試験 ＆ セルフレビュー（`【実装済み】` 以前から進む場合）
- `.agent/rules/testing-rules.md` に基づき、以下をすべて実施して **全件 PASS** させる：
  - 静的・構文チェック（全 JS `node --check`、CSS 波括弧一致、`sw.js` 整合性）
  - 変更箇所に応じた Node.js 単体検証
  - Playwright によるブラウザ・レスポンシブ（375/768/1280px）・画面フロー確認
  - セキュリティテスト（XSS 耐性・破損 `localStorage` 耐性・意図しない外部通信 0 件）
- 不具合が見つかった場合は修正・再試験を行い、再発防止メモを残す。
- 試験結果を `docs/tasks/<番号>-<slug>.md` の「3. 試験結果（Test）」へ記録し、`TaskList.md` を `` `【試験済み】` `` に更新する。

### 6. Step 5：PR 作成（`【試験済み】` 以前から進む場合）
- アプリ仕様に変更があれば `.agent/rules/eigo-quest-spec.md` を同期する。
- `docs/tasks/<番号>-<slug>.md` の「4. 変更サマリー（Walkthrough）」を記録する。
- Review Changes（`git status` / `git diff --stat` / デバッグログ・秘密情報・無承認削除チェック）を実施する。
- フィーチャーブランチ（例：`feat/task-<番号>-<slug>`）を作成・コミット・プッシュし、`gh pr create --base main --head <branch> --body-file - <<'EOF'` で Pull Request を作成する。

### 7. Step 6：マージ ＆ ブランチ整理 ＆ 完了報告
- マージ直前に PR ブランチ上で `TaskList.md` および `docs/tasks/<番号>-<slug>.md` を `- [x]` `` `【リリース済み】` `` へ更新・コミット・プッシュし、約 3 秒待ってから `gh pr merge <PR番号> --merge --delete-branch` を実行する。
- `git checkout main && git pull origin main` でローカル `main` を同期し、不要なローカル一時ブランチが残っていれば削除する。
- 最後にユーザーへ以下を簡潔に報告する：
  - 確定した仕様・実装内容の要点
  - 実施した全試験（静的・単体・ブラウザ・セキュリティ）の結果
  - マージ済み PR の URL とマージコミットハッシュ
  - 本番 GitHub Pages（https://ssmomonga.github.io/eigo-quest/ ）での確認ポイントおよびロールバック用コマンド（`git revert <hash>`）
