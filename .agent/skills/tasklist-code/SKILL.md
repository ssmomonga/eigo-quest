---
name: tasklist-code
description: Eigo Quest の承認済み Plan および TaskList.md の【計画済み】タスクに基づいて Step 3（実装）を行うスキル。引数としてタスク番号（単数または複数）を指定でき、引数がない場合は【計画済み】のタスクをすべて対象とする。
---

# Eigo Quest — 実装スキル (`tasklist-code`)

`.agent/rules/development-workflow.md` の **Step 3** に基づき、`docs/tasks/<番号>-<slug>.md` の承認済み Plan に沿って実装を行います。

## 引数の扱い
- **タスク番号の指定あり**（例：`20`、`#20, #21`、`20〜23`）：指定タスクのみ対象。前提ステータス（`【計画済み】`）でない場合は推測で実装せず現在のステータスを伝えて確認する。
- **タスク番号の指定なし**：`TaskList.md` 内の未完了かつ `【計画済み】` タスクを **すべて** 対象とする（0 件なら報告して終了）。

## 手順

1. **前提ルールと Plan の確認**
   - 対象タスクの `docs/tasks/<番号>-<slug>.md`（承認済み Plan）、`TaskList.md`、`.agent/rules/eigo-quest-spec.md`、`.agent/rules/coding-and-ui-rules.md`、`.agent/rules/data-and-security-rules.md` を確認する。

2. **規約・安全ルール順守のうえで実装**
   - `.agent/rules/development-workflow.md`「3. 安全ルール」（プロジェクト外変更禁止・削除前必須確認）および `.agent/rules/coding-and-ui-rules.md`・`.agent/rules/data-and-security-rules.md` に沿って、`index.html`, `styles.css`, `data/*.js`, `js/*.js` 等を更新する。

3. **PWA キャッシュの同期**
   - アプリ本体を変更した場合は、`sw.js` の `CACHE_NAME` を 1 つバンプし、新規アセットを `PRECACHE_ASSETS`（またはランタイムキャッシュ対象）へ `./` 相対パスで反映する。

4. **コードレビュー ＆ 簡素化（Step 3 完了前ゲート・必須）**
   - `code-review` スキルの観点（バグ・エッジケース／セキュリティ／規約／UI・UX／スコープ整合）で変更差分をレビューする（変更ファイル 3 件以上または差分 150 行以上の場合はサブエージェントによる独立レビューを推奨）。
   - `Must` 指摘をすべて修正したうえで、`code-simplify` スキルに従い振る舞いを変えない重複削減・ネスト整理・デッドコード削除を行い、`node --check` 構文エラー 0 件・`Must: 0件` を確認する。

5. **ステータス更新 ＆ 実装完了報告**
   - 実装・コード品質チェック完了後、`TaskList.md` および `docs/tasks/<番号>-<slug>.md` を `- [ ]` `` `【実装済み】` `` に更新する。
   - 変更ファイル・実装要点・コードレビュー／簡素化結果（`Must: 0件` 等）を簡潔に報告する（**この段階では PR 作成・`【リリース済み】` 更新は行わない**）。
   - 次ステップとして `tasklist-test`（Step 4）を案内する。
