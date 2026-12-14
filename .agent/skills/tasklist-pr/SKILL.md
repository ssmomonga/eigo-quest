---
name: tasklist-pr
description: Eigo Quest の Step 5（GitHub 反映準備・仕様書同期・Pull Request 作成）を進行役が直接行うスキル。引数としてタスク番号（単数または複数）を指定でき、引数がない場合は【試験済み】のタスク（および未プッシュの変更）をすべて対象とする（マージは行わない）。
---

# Eigo Quest — GitHub 反映準備 ＆ Pull Request 作成スキル (`tasklist-pr`)

Step 5 として、**進行役（親エージェント）が直接** ドキュメント同期・Review Changes・PR 作成までを行う手順です（**この段階ではまだマージしません**）。

## 担当エージェントと必読ルール
- **担当**：**進行役（親）が直接実行**（専用エージェントへの委譲は不要）。
- **必読ルール**：`.agent/rules/development-workflow.md`（仕様変更がある場合は `.agent/rules/eigo-quest-spec.md` を同期）。

## 引数の扱い
- **タスク番号の指定あり**（例：`19`、`#14, #19`）：指定タスクのみ対象。前提ステータス（`【試験済み】`）でない場合は現在のステータスを伝えて確認する。
- **タスク番号の指定なし**：未完了（`- [ ]`）かつ `【試験済み】` のタスクをすべて対象とする。0 件でもドキュメント等の未プッシュ変更があれば PR 対象とする。

## 手順

1. **ドキュメント・ステータスの更新**
   - `TaskList.md` および対象 `docs/tasks/<番号>-<slug>.md` を `- [ ]` `` `【PR作成済み】` `` に更新する。
   - アプリ仕様・`localStorage`/Firebase キー・UI 仕様等に変更がある場合は `.agent/rules/eigo-quest-spec.md` を更新する。
   - `docs/tasks/<番号>-<slug>.md`「4. 変更サマリー（Walkthrough）」を記録する。

2. **Review Changes（公開安全性確認）**
   - `node scripts/check-release.mjs` および `git status` / `git diff --stat origin/main..HEAD` を実行・確認し、不要な一時ファイル・デバッグログ・秘密情報・プロジェクト外変更・無承認の削除・アプリ変更時の `sw.js` バンプ忘れがないことを確かめる。
   - 未コミットの更新を分かりやすいメッセージでコミットする。

3. **フィーチャーブランチへプッシュ ＆ Pull Request 作成**
   - `main` 直接プッシュは制限（HTTP 403）されているため、`main` 上にいる場合はフィーチャーブランチ（例：`feat/task-19`）を作成する。
   - `git push -u origin <branch>` → `gh pr create --base main --head <branch>` で、変更概要・対象タスク番号・品質保証結果（コードレビュー＆試験）を記載した PR を作成する。
   - ※コンフリクト発生時は独断で解消せず、①対象ファイルと差分表示 → ②解消案提案 → ③ユーザー承認後に解消する。

4. **ユーザーへ承認依頼（マージは行わない）**
   - PR の URL・変更概要・確認観点（Files changed）を報告し、承認後に `/tasklist-merge`（Step 6）でマージへ進む旨を案内する。
