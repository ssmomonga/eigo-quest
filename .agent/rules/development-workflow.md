---
trigger: always_on
description: Eigo Quest の開発プロセス全体（仕様検討→Plan→実装→試験→レビュー→GitHubリリース→運用・安全ルール）
---

# 開発ワークフロー・レビュー・リリースルール

本プロジェクトの開発は、以下の時系列ステップ・レビューゲート・安全ルールを順守して進めること。

## 1. 開発の流れとレビューゲート（必須ステップ）

### 全 Step 共通ゲート（作業前・作業後の必須確認）
- **作業前（インプット確認）**：各 Step の作業を始める前に、該当 Step のインプットが揃っているかを確認し、不足・矛盾・不明点がないかをチェックする。不明点や未確定事項がある場合は、推測で進めずユーザーへ確認してから着手する。
- **作業後（アウトプット品質確認）**：各 Step の作業完了後に、該当 Step のアウトプットが過不足なく揃っており、品質上・整合性上の問題がないかを確認してから報告・次ステップへ進む。

### Step 1. 要件管理・仕様検討 ＆ 仕様レビュー（`tasklist-spec`）
- **インプット**：ユーザー要望、`TaskList.md`（`【仕様未検討】` タスク）、`.agent/rules/eigo-quest-spec.md`、`.agent/rules/data-and-security-rules.md`
- **アウトプット**：ユーザー承認済みの確定仕様（`TaskList.md` および Artifact 版を `` `【仕様検討済み】` `` へ更新）
- 開発タスクは `TaskList.md` で一元管理し、**仕様が明確になりユーザー合意を得たもの（`【仕様検討済み】`）のみ計画・実装へ進める**。
- `【仕様未検討】` のタスクは先に仕様案を作成し、世界観（`.agent/rules/eigo-quest-spec.md`）・エッジケース（初期値・上限/下限・未入力・中断/再開・リセット）・プライバシー（`.agent/rules/data-and-security-rules.md`）をセルフレビューしたうえでユーザー承認を得る。

### Step 2. 実装計画（Plan）の作成 ＆ 設計レビュー（`tasklist-plan`）
- **インプット**：`TaskList.md`（`【仕様検討済み】` タスク）、`.agent/rules/` 配下のルール一式、既存ソースコード
- **アウトプット**：設計セルフレビュー済みの実装計画（Artifact `Plan.md`）、ユーザー承認、更新済み `TaskList.md`（`` `【計画済み】` `` へ更新）
- 実装を始める前に必ず **Plan（実装計画）** を作成する。
- 変更範囲がプロジェクト内に収まり、ゼロビルド静的PWA構成・検証計画（単体／ブラウザ／セキュリティ）が網羅されていることをセルフレビューする。

### Step 3. 実装（`tasklist-code`）
- **インプット**：承認済みの `Plan.md`、`TaskList.md`（`【計画済み】` タスク）、`.agent/rules/coding-and-ui-rules.md`、`.agent/rules/data-and-security-rules.md`
- **アウトプット**：実装済みアプリコード（`index.html`, `styles.css`, `data/*.js`, `js/*.js` 等）、キャッシュバンプ済み `sw.js`、同期済み Artifact `eigo_quest.html`、更新済み `TaskList.md`（`` `【実装済み】` `` へ更新）
- `.agent/rules/coding-and-ui-rules.md` および `.agent/rules/data-and-security-rules.md` に沿って実装する。
- アプリ本体を変更した場合は、`sw.js` の `CACHE_NAME` を1つバンプし、新規アセットを `PRECACHE_ASSETS` に `./` 相対パスで登録する。
- スタンドアロン確認用 Artifact（`eigo_quest.html`）を利用している場合は、ファイル編集ツール経由で同じ機能を同期する。

### Step 4. 試験（テスト）＆ 試験結果レビュー（`tasklist-test`）
- **インプット**：Step 3 の実装成果物、`TaskList.md`（`【実装済み】` タスク）、`Plan.md` の検証計画、`.agent/rules/testing-rules.md`
- **アウトプット**：全試験（静的・単体・ブラウザ・セキュリティ）の合格結果レポート、更新済み `TaskList.md`（`` `【試験済み】` `` へ更新）（不具合発生時は修正コード・原因分析・`.agent/rules/` ルール改善案を含む）
- 実装完了後、必ず `.agent/rules/testing-rules.md` の全試験（静的チェック・単体検証・**Browser** 動作確認・セキュリティテスト）を実施し、すべて合格させる。
- 不具合が見つかった場合は、修正・再試験に加えて原因分析とルール改善まで完了させる。

### Step 5. GitHub 反映準備・コードレビュー ＆ Pull Request 作成（`tasklist-pr`）
- **インプット**：Step 3 の実装成果物、Step 4 の合格試験結果（`TaskList.md` の `【試験済み】` タスク）
- **アウトプット**：更新済み `TaskList.md`（`- [ ]` `` `【PR作成済み】` ``）・`.agent/rules/eigo-quest-spec.md`・Artifact `Walkthrough.md`、Review Changes 確認済みコミット、フィーチャーブランチへのプッシュ ＆ 作成済み Pull Request（承認依頼）
- GitHub へ上げる前に以下をすべて完了・セルフレビューする：
  - `TaskList.md`（および Artifact 版）で対象タスクを `- [ ]` `` `【PR作成済み】` `` へ更新。
  - アプリ仕様・`localStorage` キー等に変更があれば `.agent/rules/eigo-quest-spec.md` を更新。
  - 実施内容と試験結果をまとめた **Walkthrough** を作成・更新。
  - **Review Changes**（`git status` / `git diff --stat`）で、不要ファイル・デバッグログ・秘密情報・プロジェクト外変更・無承認の削除がないことを確認。
- `main` ブランチへの直接プッシュは制限（HTTP 403）されているため、必ず **フィーチャーブランチへプッシュ → Pull Request 作成** まで行う。
- PR には変更概要・対象タスク番号・試験結果を簡潔に記載し、ユーザーへ承認依頼を行う（**この段階ではまだマージしない**）。

### Step 6. Pull Request 承認・マージ ＆ 本番確認・ロールバック（`tasklist-merge`）
- **インプット**：Step 5 で作成された Pull Request（`TaskList.md` の `【PR作成済み】` タスク）、ユーザーのマージ承認
- **アウトプット**：更新済み `TaskList.md`（`- [x]` `` `【リリース済み】` ``）、`main` ブランチへのマージ完了、一時ブランチ削除＆ローカル `main` 同期、本番（GitHub Pages）公開状態
- 作成された Pull Request について、**ユーザーの承認を得てマージを実行** する。
- マージ直前に PR ブランチ上で `TaskList.md`（および Artifact 版）の対象タスクを `- [x]` `` `【リリース済み】` `` へ更新・プッシュしたうえで `main` へマージする。
- マージ後は一時ブランチを削除し、ローカル `main` を `origin/main` と同期する。
- 公開後に重大な不具合が見つかった場合は、`git revert`＋`sw.js` キャッシュバンプで速やかに切り戻す。

## 2. 安全ルール（絶対厳守）
- **プロジェクト外への変更禁止**：プロジェクト（Project）外のファイルは変更しない。
- **ファイル削除前の必須確認**：ファイルを削除する場合は、実行前に必ずユーザーへ確認を取る。
- **個人情報の収集禁止**：個人情報は勝手に収集しない。

## 3. ルールの継続的改善・提案
- **ルール追加・見直しの能動提案**：開発・試験・運用を進める中で、新たなルールの追加や既存ルールの見直しが必要と判断した場合は、その理由と改善案をユーザーへ積極的に提案すること。
