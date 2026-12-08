---
name: tasklist-plan
description: Eigo Quest の TaskList.md にある【仕様検討済み】タスクについて、実装計画（Plan）の作成と設計レビューを行うスキル。引数としてタスク番号（単数または複数）を指定でき、引数がない場合は【仕様検討済み】のタスクをすべて対象とする。
---

# Eigo Quest — 実装計画（Plan）作成 ＆ 設計レビュースキル (`tasklist-plan`)

`.agent/rules/development-workflow.md` の **Step 2** に基づき、`TaskList.md` 内の `【仕様検討済み】` タスクの実装計画を `docs/tasks/<番号>-<slug>.md` へ作成・レビューします。

## 引数の扱い
- **タスク番号の指定あり**（例：`20`、`#20, #21`、`20〜23`）：指定タスクのみ対象。`【仕様未検討】` なら先に `tasklist-spec` を行うか確認し、`【計画済み】` 以降なら再設計要否を確認する。
- **タスク番号の指定なし**：`TaskList.md` 内の未完了かつ `【仕様検討済み】` タスクを **すべて** 対象とする（0 件なら報告して終了）。

## 手順

1. **前提ルールと既存コードの調査**
   - `TaskList.md`、`docs/tasks/<番号>-<slug>.md`（確定仕様）、および `.agent/rules/` 配下のルール一式を確認する。
   - 関連ソース（`index.html`, `styles.css`, `data/*.js`, `js/*.js`, `sw.js` 等）を読み込み、関数構造・DOM ID・`localStorage` キー・副作用を把握する。

2. **実装計画（Plan）の作成**
   - `docs/tasks/<番号>-<slug>.md`（未作成なら `docs/tasks/_template.md` から作成）の「2. 実装計画（Plan）」セクションに以下を記述する：
     - **対象タスク・依存関係**
     - **変更対象ファイル一覧**（削除が必要な場合は事前承認が必須である旨を明記）
     - **詳細設計**：データ構造・`localStorage` 後方互換性、UI/UX・アクセシビリティ・音声競合回避、エッジケース、`sw.js` バンプ方針
     - **実装ステップ（順序）**
     - **検証計画**：`.agent/rules/testing-rules.md` に沿った静的・単体・ブラウザ／レスポンシブ・セキュリティ検証項目
   - **感性要素の事前プロトタイプ合意**：BGM・効果音・グラフィック・新規画面UI等を含む場合は、本体実装前に軽量な試聴／プレビュー用 Artifact（複数案比較）で体感合意を得る。

3. **設計セルフレビュー**
   - 以下のチェックリストを `docs/tasks/<番号>-<slug>.md` に記録する：
     - [ ] 変更範囲がプロジェクト内に収まっているか（無承認の削除なし）
     - [ ] `.agent/rules/coding-and-ui-rules.md`（ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス）を守っているか
     - [ ] `.agent/rules/data-and-security-rules.md`（`localStorage` 互換性・異常値フォールバック・XSS対策）を満たしているか
     - [ ] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

4. **ユーザー提示 ＆ 承認後の更新**
   - **この段階ではまだコード変更に着手しない。**
   - `docs/tasks/<番号>-<slug>.md` の要点と確認観点を提示して承認を待つ。
   - 承認後、`TaskList.md` および `docs/tasks/<番号>-<slug>.md` を `` `【計画済み】` `` に更新し、Step 3（`tasklist-code`）へ進む。
