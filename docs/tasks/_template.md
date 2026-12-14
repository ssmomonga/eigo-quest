# Task #<番号>: <タスク名>

- **ステータス**: `【仕様未検討】` / `【仕様検討済み】` / `【計画済み】` / `【実装済み】` / `【試験済み】` / `【PR作成済み】` / `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 

### UI / 演出 / データ保存
- 

### エッジケース・制約
- 

### 確認・承認メモ
- 人へ確認した論点・決定事項：

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- 

### 詳細設計
- ロジック・データ構造・`localStorage` / Firebase 互換性：
- UI / レスポンシブ / アクセシビリティ / 音声：
- `sw.js` キャッシュ更新方針：

### 実装ステップ
1. 

### 検証計画
- コードレビュー重点観点：
- 静的・構文チェック（`node test/check-static.mjs`）：
- ロジック単体検証（`node test/test-unit.mjs`）：
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：
- セキュリティテスト（XSS・異常データ・通信）：
- 回帰テスト追記（`scripts/` 該当時のみ）：

### 設計セルフレビュー ＆ 仕様検収メモ
- [ ] Step 1 仕様に曖昧さ・矛盾がないか
- [ ] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [ ] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [ ] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [ ] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- 検収メモ・人へ確認した論点：

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- 指摘（Critical / Major / Minor の件数と要旨）：
- `code-agent` 差し戻し・対応内容・未採用 Minor の理由：
- 人へ判断を仰いだ論点：

### 実施項目・コマンド・結果
- 静的・構文チェック（`node test/check-static.mjs`）：
- ロジック単体検証（`node test/test-unit.mjs`）：
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：
- セキュリティテスト：

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**:
- **PR URL**:
- **備考**:
