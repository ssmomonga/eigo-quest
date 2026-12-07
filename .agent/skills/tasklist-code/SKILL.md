---
name: tasklist-code
description: Eigo Quest の承認済み Plan および TaskList.md の【計画済み】タスクに基づいて Step 3（実装）を行うスキル。引数としてタスク番号（単数または複数）を指定でき、引数がない場合は【計画済み】のタスクをすべて対象とする。
---

# Eigo Quest — 実装スキル (`tasklist-code`)

`.agent/rules/development-workflow.md` の **Step 3. 実装** を実行する手順です。`docs/tasks/<番号>-<slug>.md` の承認済み実装計画（Plan）および各ルールに沿って、安全にコード実装とアセット同期を行います。

## 引数の扱い
- **タスク番号の指定あり**（例：`20`、`#20, #21`、`20〜23`）：
  - 指定された番号のタスクのみを処理対象とする。
  - 指定番号が前提ステータス（`【計画済み】`）でない場合は、推測で実装せず現在のステータスを伝えて確認する（`【仕様未検討】` なら `tasklist-spec`、`【仕様検討済み】` なら `tasklist-plan` を先に実行するか確認）。
- **タスク番号の指定なし**：
  - `TaskList.md` 内で未完了（`- [ ]`）かつ `【計画済み】` のタスクを **すべて** 処理対象とする。
  - 対象が 0 件の場合はその旨を報告して終了する。

## 手順（`.agent/rules/development-workflow.md` Step 3 準拠）

1. **前提ルールと Plan の確認**
   - 対象タスクの `docs/tasks/<番号>-<slug>.md`（承認済み Plan）、`TaskList.md`、`.agent/rules/eigo-quest-spec.md`、`.agent/rules/coding-and-ui-rules.md`、`.agent/rules/data-and-security-rules.md` を確認する。

2. **安全ルール厳守のうえで実装**
   - **プロジェクト外の変更禁止**：プロジェクト外のファイルは変更しない。
   - **ファイル削除前の必須確認**：ファイルを削除する必要がある場合は、必ず事前にユーザー確認を取る。
   - **ゼロビルド・コーディング規約順守**：
     - 外部ライブラリ・CDN・ビルドツールは導入しない。
     - JS は `'use strict';` の IIFE＋`window.*` 名前空間、アセットは `./` 相対パス統一。
     - XSS 対策（`textContent` 基本、`innerHTML` は必ず `escapeHtml()`）、`localStorage` の `try / catch` と後方互換・異常値フォールバック、DOM null ガードを徹底する。
   - 必要に応じて `index.html`, `styles.css`, `data/*.js`, `js/*.js` を更新する。

3. **PWA キャッシュ・Artifact の同期**
   - アプリ本体を変更した場合は、`sw.js` の `CACHE_NAME` を 1 つバンプし、新規アセットがあれば `PRECACHE_ASSETS` に `./` 相対パスで追加する。
   - 現在の会話にスタンドアロン確認用 Artifact（`eigo_quest.html`）がある場合は、**ファイル編集ツール経由で**同じ機能を同期する（ビューアーへ確実に反映させるため、シェルでの直接上書きは避ける）。

4. **ステータス更新 ＆ 実装完了報告（次のステップへ）**
   - 実装が完了したタスクについて、`TaskList.md` および `docs/tasks/<番号>-<slug>.md` のステータスを `- [ ]` `` `【実装済み】` `` に更新する。
   - 変更したファイルと実装内容の要点を簡潔に報告する。
   - **この段階では GitHub プッシュ・PR 作成・`- [x]` `` `【リリース済み】` `` 更新はまだ行わない**。
   - 次ステップとして `tasklist-test`（Step 4. 試験＆試験結果レビュー）の実施を案内する。
