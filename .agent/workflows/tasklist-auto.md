---
description: Eigo Quest の指定タスクについて、Step 1（仕様検討）から Step 6（PR作成・mainマージ・本番反映）までを5体エージェントのリレーで一括実行する全自動ワークフロー
---

# Eigo Quest — 全自動開発・リリースワークフロー (`tasklist-auto`)

指定されたタスクについて、現在ステータスから **Step 1 → Step 6** までを **進行役（親）＋ 5体エージェントのリレー** で一括完遂するワークフローです。

> **承認の扱い**：`/tasklist-auto <タスク番号>` の起動指示をもって、当該タスクの Step 1（仕様）・Step 2（Plan）・Step 6（PR マージ）の承認をまとめて付与したものとみなします。

## 引数の扱い（必須）
- **対象タスク番号の指定必須**（例：`/tasklist-auto 24`、`/tasklist-auto 19,24`）。未指定の場合は実行せず対象番号を確認する。
- すでに `【リリース済み】` の場合は報告して終了し、途中のステータスにある場合は **現在の次の Step から再開** する。

## 品質ゲート ＆ 自動停止条件
- `.agent/rules/rules-overview.md` の絶対安全ルールおよび各 Step の必読ルール、`docs/tasks/<番号>-<slug>.md` への記録は **一切省略しない**。
- 以下の場合は独断で続行・マージせず、**安全に停止してユーザーへ確認** する：
  1. 既存ファイルの削除が必要になった場合
  2. `.agent/rules/` の変更が必要になった場合（`eigo-quest-spec.md` の実装同期を除く）
  3. `localStorage` / Firebase 互換性を損なう破壊的変更やセキュリティ懸念がある場合
  4. Step 4 の Critical / Major 指摘または試験不合格が往復上限（2回）内に解消しない場合
  5. 要件解釈が大きく分かれ取り返しのつかない判断が必要な場合
  6. GitHub コンフリクトが発生した場合（内容表示 → 解消案提案 → 承認必須）

## 実行手順（進行役による 5体リレー）

1. **事前チェック（進行役）**：`TaskList.md`・`docs/tasks/<番号>-<slug>.md` でステータスを確認し、`git status -s` / `git branch --show-current` で無関係な変更が混入しない状態であることを確かめる。
2. **Step 1（`【仕様未検討】` の場合 → `spec-agent` へ委譲）**：`eigo-quest-spec.md`, `data-and-security-rules.md` を読んで仕様を策定し、`docs/tasks/`「1. 仕様」へ記録・`TaskList.md` を `【仕様検討済み】` へ更新。
3. **Step 2（`【仕様検討済み】` 以前 → `plan-agent` へ委譲）**：必読ルール4件を読んで仕様検収・Plan 作成・設計セルフレビューを行い、`docs/tasks/`「2. 実装計画」へ記録・`TaskList.md` を `【計画済み】` へ更新。
4. **Step 3（`【計画済み】` 以前 → `code-agent` へ委譲）**：`coding-and-ui-rules.md`, `data-and-security-rules.md` と承認済み Plan に沿って実装し、`code-simplify`（振る舞い不変の整理）・`node scripts/bump-sw.mjs` による `sw.js` バンプ＆アセット確認・`node test/check-static.mjs` ＆ `node test/test-unit.mjs` の PASS 確認を実施。`【実装済み】` へ更新。
5. **Step 4（`【実装済み】` 以前 → `qa-agent` へ委譲）**：`testing-rules.md`, `coding-and-ui-rules.md`, `data-and-security-rules.md` を読み、**①コードレビュー（5観点）→ ②全試験（一括ランナー `node test/check-all.mjs` ＋追加検証）** を実施。Critical / Major や不合格があれば `code-agent` へ差し戻し（最大2往復）。全 PASS 後に `docs/tasks/`「3. 品質保証結果」へ記録・`【試験済み】` へ更新。
6. **Step 5（`【試験済み】` 以前 → 進行役が実行）**：`eigo-quest-spec.md` 同期、`docs/tasks/`「4. 変更サマリー」記録、`node scripts/check-release.mjs` を含む Review Changes 確認のうえフィーチャーブランチへ Push ＆ `gh pr create`。
7. **Step 6（進行役が実行）**：PR ブランチ上で `TaskList.md`・`docs/tasks/` を `- [x]` `【リリース済み】` へ更新・Push し、`gh pr merge <PR番号> --merge --delete-branch` → `main` 同期を実行。最後に仕様・実装要点・コードレビュー＆試験結果・PR URL・マージコミット・本番確認ポイント・`git revert <hash>` を報告する。

※ユーザーが `/swarm /tasklist-auto <タスク番号>` と明示した場合も同一の 5 体ロールでリレーし、完了後にワーカーを終了（`kill`）する。
