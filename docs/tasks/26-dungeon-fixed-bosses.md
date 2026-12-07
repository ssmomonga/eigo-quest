# Task #26: ボス画像をダンジョン固定にする（100ダンジョン専用ボス＆雰囲気マッチ）

- **ステータス**: `【仕様未検討】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md) / 関連タスク：[`5-enemy-monsters.md`](./5-enemy-monsters.md), [`25-monster-mass-production.md`](./25-monster-mass-production.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- 10問目のボスをランダム抽選ではなく **ダンジョン固定（`bossId` 紐づけ）** にする。
- 案C：100ダンジョン（`d001`〜`d100`）それぞれに、そのダンジョンの雰囲気・テーマがマッチする専用デザイン（SDデフォルメ全身 WebP、全100体・段階バッチ生成）を用意する。

### UI / 演出 / データ保存
- （Step 1 で `data/dungeons.js` の `bossId` 定義・未生成ダンジョンのフォールバック・段階生成バッチ計画・オンデマンドキャッシュ方針を確定）

### エッジケース・制約
- 著作権非侵害・SDデフォルメ全身画風を厳守し、PWA の初回起動・オフライン動作を重くしない設計とする。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
（Step 2 で記入）

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
（Step 4 で記入）

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
（Step 5 で記入）
