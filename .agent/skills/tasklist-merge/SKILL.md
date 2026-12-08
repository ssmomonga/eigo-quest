---
name: tasklist-merge
description: Eigo Quest の Step 6（Pull Request 承認・マージ・ブランチ整理・本番確認）を行うスキル。引数として PR 番号またはタスク番号（単数・複数）を指定でき、引数がない場合はオープン中の PR（【PR作成済み】タスク）をすべて対象とする。
---

# Eigo Quest — Pull Request 承認・マージスキル (`tasklist-merge`)

`.agent/rules/development-workflow.md` の **Step 6. Pull Request 承認・マージ ＆ 本番確認・ロールバック** を実行する手順です。

## 引数の扱い
- **PR 番号またはタスク番号の指定あり**（例：`PR #6`、`6`、`タスク #20, #21`）：
  - 指定された PR（または指定タスクを含む PR）のみを処理対象とする。
- **指定なし**：
  - `gh pr list --state open` でオープン中の PR（および `TaskList.md` の `【PR作成済み】` タスク）を **すべて** 処理対象とする。
  - 対象が 0 件の場合はその旨を報告して終了する。

## 手順（`.agent/rules/development-workflow.md` Step 6 準拠）

1. **PR 状態の最終確認**
   - `gh pr view <PR番号>` で対象 PR のタイトル・ブランチ・マージ可否（コンフリクトなし・OPEN 状態）を確認する。
   - **コンフリクト（`CONFLICTING` 等）が発生している場合**：独断で解消・上書きせずマージを停止し、**①コンフリクトしているファイルと差分内容を表示 → ②対応方針（解消案）を提案 → ③ユーザーの承認を得てから** 解消・再プッシュへ進む。
   - ローカルに未コミットの変更が残っていないか `git status -s` で確認する。

2. **ステータス更新（`【リリース済み】`）＆ Pull Request マージ ＆ ブランチ整理**
   - 対象 PR に `TaskList.md` の `【PR作成済み】` タスクが含まれる場合、マージ直前にその PR ブランチ上で `TaskList.md`（および対象 `docs/tasks/<番号>-<slug>.md`）のステータスを `- [x]` `` `【リリース済み】` `` に更新し、コミット＆プッシュする。
   - `gh pr merge <PR番号> --merge --delete-branch` を実行し、`main` へマージするとともにリモートの一時ブランチを削除する。
   - ローカルリポジトリで `git checkout main && git pull origin main` を実行し、ローカル `main` を `origin/main` と同期する。
   - マージ済みのローカル一時ブランチが残っている場合は `git branch -d <branch>` で整理し、`git branch -a` と `git log -n 3 --oneline` で状態を確認する。

3. **完了報告 ＆ 本番確認・ロールバック指針**
   - マージされた PR のリンク、マージコミットハッシュ、ブランチ整理・`main` 同期完了を簡潔に報告する。
   - アプリ本体の変更を含む場合は、GitHub Pages 反映後に動作確認を行うこと、および万一重大な不具合が見つかった場合は `git revert`＋`sw.js` キャッシュバンプで速やかに切り戻せることを案内する。
