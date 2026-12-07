# Task #14: JSONによる問題データの管理・番号付与・番号指定削除

- **ステータス**: `【仕様未検討】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- 問題を JSON 形式で登録・管理し、Web画面からではなく Antigravity で読み込んでアプリへ反映できる構成にする。
- 各問題に一意の番号（ID）を付与する（削除した番号は再利用せず連番繰り上げ）。
- 番号を指定して該当問題を削除できるようにする。

### UI / 演出 / データ保存
- （Step 1 で確定）

### エッジケース・制約
- ゼロビルド静的PWA構成を維持しつつ、JSON → `data/chapters.js` 反映フローを設計する。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
（Step 2 で記入）

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
（Step 4 で記入）

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
（Step 5 で記入）
