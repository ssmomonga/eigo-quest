---
name: rule-add
description: Eigo Quest の .agent/rules/*.md に新しい開発・設計・試験・セキュリティ等のルールを重複・矛盾チェックのうえ安全に追加・改定・整理するスキル（進行役が rule-agent へ委譲）。ユーザーが「ルールを追加して」「ルールを見直して」と依頼したときに使用する。
---

# Eigo Quest — ルール整備・追加スキル (`rule-add`)

`.agent/rules/`・`.agent/skills/`・`.agent/workflows/` の新設・改定・棚卸しを安全に行う手順です。
**ルールの追加・変更・削除の最終決定は人が主体的に行う** 原則に従います。

## 担当エージェントと必読ルール
- **実行方式（パターン②）**：進行役（親）は **`rule-agent`（ルールエージェント）** へ委譲して実行する（通常はサブエージェント、`/swarm` 明示時のみ swarm）。
- **編集権限**：`rule-agent` は **ユーザー承認後の `.agent/` 配下のみ** を編集する（アプリコードは触らない）。
- **必読ルール**：`.agent/rules/rules-overview.md` および改定対象となる `.agent/rules/*.md`・関連スキル。

## 対象となるルールファイル一覧
0. `.agent/rules/rules-overview.md`（`trigger: always_on`）— 唯一の常時ロードハブ（絶対安全ルール・索引・5体エージェント・必読ルール表）
1. `.agent/rules/eigo-quest-spec.md`（`trigger: manual`）— コンセプト・世界観・アーキテクチャ・ゲーム仕様
2. `.agent/rules/coding-and-ui-rules.md`（`trigger: manual`）— JS/CSS コーディング規約・UI/UX・アクセシビリティ・パフォーマンス
3. `.agent/rules/data-and-security-rules.md`（`trigger: manual`）— プライバシー・XSS/セキュリティ・データ互換性・問題データ品質
4. `.agent/rules/development-workflow.md`（`trigger: manual`）— 開発ワークフロー（Step 1〜6）・5体エージェント運用・承認ゲート
5. `.agent/rules/testing-rules.md`（`trigger: manual`）— コードレビュー5観点・静的/単体/ブラウザ/セキュリティ試験・PDCA
6. `.agent/rules/question-authoring-rules.md`（`trigger: manual`）— 問題JSON作成規約・ID体系・9種パターン・選択肢品質・元画像安全運用

※新規ファイルは上記 1〜6 に収まらない独立テーマのみとし、**詳細ルールは原則 `trigger: manual`** で作成して常時ロードの肥大化を防ぐ。

## 手順

1. **要望の確認 ＆ 既存ルールの調査（`rule-agent`）**
   - ユーザー要望または Step 4（`qa-agent`）の PDCA から上がってきた改善案を確認する。
   - 対象ファイルと `rules-overview.md` を読み込み、以下をチェックする：
     - 最も適切な追加・改定先（肥大化・重複を招かないか）
     - 既存ルールとの **重複・矛盾** がないか
     - 関連スキル（`.agent/skills/*/SKILL.md`）・テンプレート（`docs/tasks/_template.md`）への影響

2. **改定案の整理 ＆ ユーザー承認（`rule-agent` → 進行役 → ユーザー）**
   - 曖昧な点がある場合や AI からの能動提案の場合は、**対象ファイル・変更要点・関連スキルへの影響** を簡潔に提示し、ユーザー承認を得てから編集する。
   - ユーザーから明確に承認済みの指示を受けている場合は、重複・矛盾がないことを確認して反映する。

3. **ルール・関連ドキュメントの更新（`rule-agent`）**
   - 簡潔・具体的・検証可能な表現で該当 `.agent/rules/*.md` を更新する。
   - ファイルの追加・改名・削除・役割変更・必読ルール変更を行った場合は、**`.agent/rules/rules-overview.md` と本スキルの一覧を同時に更新** する。
   - 関連スキル（`.agent/skills/*/SKILL.md`）に矛盾が生じる場合は併せて同期し、Antigravity 登録済みスキルも同期する。

4. **完了報告 ＆ GitHub 反映の案内（進行役）**
   - 更新したファイル（clickable リンク付き）と変更要点を簡潔に報告し、アプリ本体変更がない場合は `/docs-sync` での GitHub 反映を案内する。
