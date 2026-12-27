---
trigger: always_on
description: Eigo Quest の常時読み込み用ハブ（絶対安全ルール・全ルール索引・進行役＋5体エージェント編成・必読ルール対応表）
---

# Eigo Quest — ルール全体マップ（常時ロード用ハブ）

本ファイルは **唯一 `trigger: always_on` で常時読み込まれるハブ** です。詳細ルール（1〜6）は `trigger: manual` となっており、各エージェントは **自分の担当に必要なルールファイルだけ** を読み込んで実行します。

## 1. 絶対安全ルール（全エージェント常時厳守）
1. **プロジェクト外への変更禁止**：本リポジトリ外のファイルは変更しない。
2. **ファイル削除前の必須確認**：ファイルを削除する前に、必ずユーザーへ確認を取る。
3. **個人情報の収集禁止**：本名・メール・学校名・位置情報・端末識別子などの個人情報を収集・保存・外部送信しない。
4. **GitHub コンフリクト発生時の必須確認**：コンフリクト発生時は独断で解消せず、①対象ファイルと差分表示 → ②解消案の提案 → ③ユーザー承認後に解消する（`/tasklist-auto` 時も例外なし）。

## 2. ルールファイル一覧 ＆ 優先順位
衝突時は **1. 絶対安全ルール ＞ 2. データ・セキュリティ ＞ 3. アプリ仕様 ＞ 4. 実装規約・品質保証 ＞ 5. 進め方** の順で優先する。

| # | ファイル（`trigger`） | 役割（何を決めるか） | 主な内容 |
|---|---|---|---|
| 0 | `rules-overview.md`（`always_on`） | 全体の地図・安全・編成 | 本ファイル（安全ルール・5体エージェント・必読ルール表） |
| 1 | [eigo-quest-spec.md](./eigo-quest-spec.md)（`manual`） | **何を作るか**（仕様の正本） | 世界観・画風・構成・`localStorage`/Firebase・出題・EXP/HP/アイテム仕様 |
| 2 | [coding-and-ui-rules.md](./coding-and-ui-rules.md)（`manual`） | **どう書くか**（実装規約） | ゼロビルド・IIFE＋`window.*`・`./` 相対パス・UI/レスポンシブ・音声・性能 |
| 3 | [data-and-security-rules.md](./data-and-security-rules.md)（`manual`） | **何を守るか**（データ・安全） | プライバシー・Firebase制限・IPA 1.1〜1.11・XSS/入力検証/SW・データ互換・著作権 |
| 4 | [development-workflow.md](./development-workflow.md)（`manual`） | **どう進めるか**（プロセス） | Step 1〜6・承認ゲート・5体エージェント運用・`/tasklist-auto`・`/swarm` |
| 5 | [testing-rules.md](./testing-rules.md)（`manual`） | **どう確かめるか**（品質保証） | **コードレビュー（5観点）**＋静的/単体/ブラウザ/セキュリティ試験・PDCA |
| 6 | [question-authoring-rules.md](./question-authoring-rules.md)（`manual`） | **問題をどう作るか**（データ規約） | 問題JSON構成・ID体系・9種パターン・選択肢品質・元画像安全運用・検証 |

## 3. エージェント編成（進行役＋5体）と必読ルール
1タスク＝1チャットを基本とし、手動で 1 Step ずつ実行する場合も **進行役（親）が `.agent/agents/<name>.md` を読み込んで各 Step の専用エージェントへ委譲** し、コンテキストを分離する（通常は `define_subagent` / `invoke_subagent`、ユーザーが `/swarm` を明示したときのみ swarm を使用。AI から勝手に swarm を起動しない）。

| エージェント（定義） | 担当 Step / スキル | 編集権限 | 必読ルール（必要時のみ読み込む） |
|---|---|---|---|
| **進行役（親）** | 全体進行・承認窓口・**Step 0 / 5 / 6**<br>(`tasklist-add/pr/merge/list`, `github-pending`, `docs-sync`) | `TaskList.md`, `docs/tasks/`（集約時）, Git/PR操作 | `development-workflow.md`（Step 5 で `eigo-quest-spec.md` 同期） |
| **① [spec-agent](../agents/spec-agent.md)**（仕様） | **Step 1** (`tasklist-spec`) | 承認後の `docs/tasks/`（1. 仕様）, `TaskList.md` | `eigo-quest-spec.md`, `data-and-security-rules.md` |
| **② [plan-agent](../agents/plan-agent.md)**（設計） | **Step 2** (`tasklist-plan`) | 承認後の `docs/tasks/`（2. 計画）, `TaskList.md` | `eigo-quest-spec.md`, `coding-and-ui-rules.md`, `data-and-security-rules.md`, `testing-rules.md` |
| **③ [code-agent](../agents/code-agent.md)**（実装） | **Step 3** (`tasklist-code`) ＋ Step 4 からの修正 | **アプリ本体コード（唯一の編集担当）**, `sw.js`, `test/`, `scripts/` | `coding-and-ui-rules.md`, `data-and-security-rules.md`（※仕様は `docs/tasks/` の Plan を正本とする） |
| **④ [qa-agent](../agents/qa-agent.md)**（品質保証） | **Step 4** (`tasklist-test`)<br>**コードレビュー → 全試験** | **アプリコード・`test/`・`scripts/` 編集禁止**（検証・報告のみ／一時スクリプトはリポジトリ外） | `testing-rules.md`, `coding-and-ui-rules.md`, `data-and-security-rules.md` |
| **⑤ [rule-agent](../agents/rule-agent.md)**（ルール） | **ルール整備・改善** (`rule-add`・不具合 PDCA) | 承認後の `.agent/` 配下のみ（アプリコード不可） | 改定対象の `.agent/rules/*.md`・関連スキル |

- **ステップの流れ**：`Step 1 (spec)` → 承認 → `Step 2 (plan)` → 承認 → `Step 3 (code)` → `Step 4 (qa：コードレビュー＋試験、NG時は code へ最大2往復差し戻し)` → `Step 5 (進行役：PR作成)` → 承認 → `Step 6 (進行役：マージ)`。
- **承認ゲート不変**：Step 1（仕様）・Step 2（計画）・Step 6（マージ）・ルール変更・ファイル削除・コンフリクト解消は必ず人の承認を得る（`/tasklist-auto <番号>` 起動時のみ Step 1・2・6 を一括承認とみなす）。

## 4. 正本と保守
- **正本**：`TaskList.md` と `docs/tasks/<番号>-<slug>.md` を正本とし、チャットや Artifact を正本にしない。
- **保守**：ルールの追加・改定・削除は **人が最終決定** し、`rule-agent`（`rule-add` スキル）が重複・矛盾チェックと本ファイル同期を行う。詳細ルールは原則 `trigger: manual` を維持し、本ファイルを肥大化させない。
