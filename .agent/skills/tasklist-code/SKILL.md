---
name: tasklist-code
description: Eigo Quest の承認済み Plan および TaskList.md の【計画済み】タスクに基づいて Step 3（実装）を行うスキル（進行役が code-agent へ委譲）。引数としてタスク番号（単数または複数）を指定でき、引数がない場合は【計画済み】のタスクをすべて対象とする。
---

# Eigo Quest — 実装スキル (`tasklist-code`)

Step 3 として、`docs/tasks/<番号>-<slug>.md` の承認済み Plan に沿ってアプリコードを実装する手順です。

## 担当エージェントと必読ルール
- **実行方式（パターン②）**：進行役（親）は `code-agent`（実装エージェント）へ委譲して実行する（通常はサブエージェント、`/swarm` 明示時のみ swarm）。
- **Single Writer**：アプリ本体コードを編集するのは `code-agent` のみ（ボス画像量産など完全分離可能な並列例外を除く）。
- **`code-agent` の必読ルール**：`.agent/rules/coding-and-ui-rules.md`, `.agent/rules/data-and-security-rules.md`（※仕様の正本は `docs/tasks/` の承認済み Plan を参照し、`eigo-quest-spec.md` 全文は不要）。

## 引数の扱い
- **タスク番号の指定あり**（例：`19`、`#14, #19`）：指定タスクのみ対象。前提ステータス（`【計画済み】`）でない場合は推測で実装せず現在のステータスを伝えて確認する。
- **タスク番号の指定なし**：未完了かつ `【計画済み】` のタスクをすべて対象とする（0 件なら報告して終了）。

## 手順

1. **承認済み Plan の確認（`code-agent`）**
   - `docs/tasks/<番号>-<slug>.md`（承認済み Plan）と変更対象ソースを確認する。Plan にない仕様追加や無承認のファイル削除は行わない。

2. **規約・安全ルール順守の実装（`code-agent`）**
   - `coding-and-ui-rules.md`（ゼロビルド・IIFE＋`window.*`・`./` 相対パス・null ガード・音声競合回避・レスポンシブ）および `data-and-security-rules.md`（XSS 防止・異常値フォールバック・互換性）に沿って実装する。

3. **仕上げ（`code-simplify`）＆ PWA キャッシュの同期（`code-agent`）**
   - `code-simplify` スキルに従い、振る舞いを変えない重複削減・ネスト整理・デッドコード削除を行う。
   - アプリ本体を変更した場合は、`node scripts/bump-sw.mjs`（`--dry-run` 確認可）を活用して `sw.js` の `CACHE_NAME` を 1 つバンプし、`PRECACHE_ASSETS` の漏れ確認・新規アセットの `./` 相対パス登録を行う。
   - 完了前の構文・基本確認として `node test/check-static.mjs` および `node test/test-unit.mjs` を実行し PASS を確認する。

4. **ステータス更新 ＆ 実装完了報告（`code-agent` → 進行役）**
   - `TaskList.md` および `docs/tasks/<番号>-<slug>.md` を `- [ ]` `` `【実装済み】` `` に更新する。
   - 進行役は変更ファイルと実装要点を簡潔に報告し、次ステップとして Step 4（`/tasklist-test`：`qa-agent` によるコードレビュー＋全試験）を案内する（**この段階では PR 作成・`【リリース済み】` 更新は行わない**）。
