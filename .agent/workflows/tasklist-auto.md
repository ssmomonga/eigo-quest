---
description: Eigo Quest の指定タスクについて、Step 1（仕様検討）から Step 6（PR作成・mainマージ・本番反映）までを途中で確認を挟まず AI に一括でお任せ実行する全自動ワークフロー
---

# Eigo Quest — 全自動開発・リリースワークフロー (`tasklist-auto`)

指定されたタスクについて、現在ステータスから **Step 1 → Step 6** までを AI に一括でお任せして完遂するためのワークフローです。

> **承認の扱い**：`/tasklist-auto <タスク番号>` の起動指示をもって、当該タスクの仕様確定・実装計画承認・PR マージ承認をまとめて付与したものとみなします。

## 引数の扱い（必須）
- **対象タスク番号の指定必須**（例：`/tasklist-auto 24`、`/tasklist-auto 19,24`）。未指定の場合は実行せず対象番号を確認する。
- すでに `【リリース済み】` の場合はその旨を報告して終了し、途中のステータスにある場合は **現在の次の Step から再開** する。

## 品質ゲート ＆ 自動停止条件
- `.agent/rules/`（`coding-and-ui-rules.md`, `data-and-security-rules.md`, `testing-rules.md`, `development-workflow.md`）の全品質基準、および `TaskList.md`・`docs/tasks/<番号>-<slug>.md` への各 Step 記録は **一切省略しない**。
- 以下の場合は独断で続行・マージせず、**安全に停止してユーザーへ確認** する：
  1. 既存ファイルの削除が必要になった場合
  2. `.agent/rules/` 配下のルール変更が必要になった場合（`eigo-quest-spec.md` の実装同期は除く）
  3. `localStorage` の既存データ互換性を損なう破壊的変更やセキュリティ上の懸念がある場合
  4. Step 4（試験）で解消できない不合格が発生した場合
  5. 要件の解釈が大きく分かれ、取り返しのつかない判断が必要な場合
  6. GitHub コンフリクトが発生した場合（内容表示 → 解消案提案 → 承認必須）

## 実行手順

1. **事前チェック**：`TaskList.md`・`docs/tasks/<番号>-<slug>.md` でステータスを確認し、`git status -s` / `git branch --show-current` で無関係な変更が混入しない状態であることを確かめる。
2. **Step 1（仕様確定：`【仕様未検討】` の場合）**：`.agent/rules/eigo-quest-spec.md` 等と整合する仕様を策定し、`docs/tasks/<番号>-<slug>.md`（未作成なら `_template.md` から作成）の「1. 仕様」へ記録・`TaskList.md` を `` `【仕様検討済み】` `` へ更新。
3. **Step 2（実装計画：`【仕様検討済み】` 以前の場合）**：設計・影響範囲・互換性・検証計画を `docs/tasks/<番号>-<slug>.md` の「2. 実装計画」へ記録・セルフレビューし、`TaskList.md` を `` `【計画済み】` `` へ更新。
4. **Step 3（実装＆コード品質チェック：`【計画済み】` 以前の場合）**：Plan に沿って実装し、`sw.js` の `CACHE_NAME` を 1 つバンプ。完了前に `code-review`（`Must: 0件` まで修正）と `code-simplify`（振る舞い不変の整理）を実行してから `TaskList.md`・`docs/tasks/<番号>-<slug>.md` を `` `【実装済み】` `` へ更新。
5. **Step 4（全試験：`【実装済み】` 以前の場合）**：`.agent/rules/testing-rules.md` の全試験（静的・Node 単体・Playwright ブラウザ＆レスポンシブ・セキュリティ）を **全件 PASS** させ、`docs/tasks/<番号>-<slug>.md` の「3. 試験結果」へ記録・`TaskList.md` を `` `【試験済み】` `` へ更新。
6. **Step 5（PR 作成：`【試験済み】` 以前の場合）**：`.agent/rules/eigo-quest-spec.md` 同期、`docs/tasks/<番号>-<slug>.md` の「4. 変更サマリー」記録、Review Changes 確認のうえフィーチャーブランチへ Push ＆ `gh pr create`。
7. **Step 6（マージ ＆ 完了報告）**：PR ブランチ上で `TaskList.md`・`docs/tasks/<番号>-<slug>.md` を `- [x]` `` `【リリース済み】` `` へ更新・Push し、約 3 秒後に `gh pr merge <PR番号> --merge --delete-branch` → `main` 同期を実行。最後に仕様・実装要点・全試験結果・PR URL・マージコミット・本番確認ポイント・`git revert <hash>` を報告する。
