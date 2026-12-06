---
name: tasklist-pr
description: Eigo Quest の Step 5（GitHub 反映準備・コードレビュー・Pull Request 作成）を行うスキル。TaskList.md・eigo-quest-spec.md・Walkthrough の更新、Review Changes、フィーチャーブランチへのプッシュと PR 作成までを実行する（マージは行わない）。
---

# Eigo Quest — GitHub 反映準備 ＆ Pull Request 作成スキル (`tasklist-pr`)

`.agent/rules/development-workflow.md` の **Step 5. GitHub 反映準備・コードレビュー ＆ Pull Request 作成** を実行する手順です。PR 作成と承認依頼までを行い、**この段階ではまだマージしません**。

## 引数の扱い
- **タスク番号の指定あり**（例：`20,21,22,23`、`#20`）：
  - 指定された番号のタスクを完了対象として `TaskList.md` 等の更新・PR 記載を行う。
- **指定なし**：
  - 現在の `git status` / `git log origin/main..HEAD` の変更内容から対象タスク・変更概要を判定して進める。

## 手順（`.agent/rules/development-workflow.md` Step 5 準拠）

1. **ドキュメント・ステータスの更新**
   - 実装・試験が完了したタスク（`【試験済み】`）がある場合、`TaskList.md`（および Artifact 版 `TaskList.md`）で該当タスクを `- [x]` `` `【リリース済み】` `` に更新する。
   - アプリ仕様・`localStorage` キー・UI 仕様等に変更がある場合は、`.agent/rules/eigo-quest-spec.md` を更新する。
   - 実施内容と試験結果をまとめた Artifact `Walkthrough.md` を作成・更新する（アプリ本体やルール・スキルなど変更内容に応じて適切に記録）。

2. **Review Changes（セルフレビュー）**
   - `git status` および `git diff --stat origin/main..HEAD`（未コミット差分含む）を確認し、以下をチェックする：
     - 不要な一時ファイル・デバッグログ（`console.log` 等）が残っていないか
     - 秘密情報（API キー・トークン・個人パス等）が含まれていないか
     - プロジェクト外のファイル変更や、無承認のファイル削除がないか
   - 未コミットの更新があれば分かりやすいコミットメッセージでコミットする。

3. **フィーチャーブランチへのプッシュ ＆ Pull Request 作成**
   - `main` ブランチへの直接プッシュは制限（HTTP 403）されているため、現在 `main` ブランチ上にいる場合は用途が分かるフィーチャーブランチ（例：`feat/task-20-23`, `chore/workflow-skills` 等）を作成する。
   - `git push -u origin <branch>` でプッシュする。
   - `gh pr create --base main --head <branch>` で Pull Request を作成する。PR 本文には以下を簡潔に記載する：
     - **変更概要**
     - **対象タスク番号**（該当がある場合）
     - **試験・確認結果**

4. **ユーザーへ承認依頼（マージは行わない）**
   - 作成した PR の URL（および変更概要）をユーザーへ報告し、レビュー・承認を依頼する。
   - **このスキル内では `gh pr merge` を実行しない**。承認後、`tasklist-merge`（Step 6）でマージへ進む旨を案内する。
