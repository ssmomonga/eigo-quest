# タスク詳細・仕様・実装計画 (`docs/tasks/`)

各タスクの **仕様（Spec）・実装計画（Plan）・試験結果（Test）・変更サマリー（Walkthrough）** を Conversation 間で共有・引き継ぎするためのディレクトリです。

## ファイル命名規則
- **`<タスク番号>-<短い英語スラッグ>.md`**
  - 例：`24-word-input-timer.md`, `19-battle-record-screen.md`
  - テンプレート：[`_template.md`](./_template.md)

## 運用ルール
1. **1タスクにつき1ファイル**：Step 1（仕様検討）〜 Step 5（PR作成）の情報をこのファイルに順番に追記します。
2. **正本（Single Source of Truth）**：仕様・Plan・試験結果の正本は Artifact ではなくこのリポジトリ内ファイルとし、コミット＆プッシュして Conversation 間で共有します。
3. **`TaskList.md` との連動**：タスクファイルを作成したら、ルート直下の [`TaskList.md`](../../TaskList.md) の該当タスクにもリンク（例：`[詳細・Plan](./docs/tasks/24-word-input-timer.md)`）を記載します。
