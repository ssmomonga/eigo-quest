# Task #27: 問題を解く画面のアイテムボタンのサイズ拡大

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- クイズ画面（問題を解く画面）のアイテム選択・使用ボタンを、回答の選択ボタン（`.choice-btn`：高さ約 54〜58px）と同程度の押しやすいサイズへ拡大する（プレビュー合意：**案B ベース**）。
- **アイテム開閉ボタン（`#quiz-item-toggle-btn`）**：
  - 高さを回答選択ボタンと同等の **最小 54px**（`padding: 13px 18px`・角丸 `var(--radius-md)`）へ拡大しつつ、横幅は回答ボタンと誤タップしにくい **コンパクト幅**（`min-width: 112px` 程度）に収める。
  - **「アイテム」の文字は表示しない**（現行と同じく `🎒` アイコン＋所持総数バッジ＋`▾` のみとし、アイコン・バッジを大きく見やすく調整する）。
- **アイテム一覧（ドロップダウン）の開閉＆各アイテム使用ボタン（`.item-use-btn`）**：
  - 初期状態は閉じており、アイテム開閉ボタンをタップすると所持アイテム一覧（ドロップダウン）が展開・再タップ／外側タップ／`Esc` で閉じる。
  - ドロップダウンパネル（`.quiz-item-dropdown`）はクイズカード幅いっぱい（最大 `100%`）へ広げ、中の各アイテム使用ボタン（`.item-use-btn`）も回答選択ボタンと同等の **最小高さ 54px**（`padding: 13px 15px`・角丸 `var(--radius-md)`・`font-size: 0.95rem`・ボタン間隔 `gap: 8px`）に拡大する。

### UI / 演出 / データ保存
- 既存のシンプル化ルール（一覧には所持アイテム名と個数のみ表示し、効果・期間・確率・レア度文言は非表示）を維持する。
- ドロップダウン展開中の制限時間タイマー一時停止仕様を維持する。
- クイズ画面下部で画面下端からはみ出して押しにくくならないよう、スクロール領域確保または見切れ防止の展開位置へ配慮する。
- モバイル（375px）〜PC（1280px）で横スクロールなし（`overflow-x: clip`）、`touch-action: manipulation` を適用する。
- `localStorage`・Firebase データ構造への影響なし。

### エッジケース・制約
- 所持アイテムが 0 個のときも開閉ボタンのサイズは崩れず、タップ時は「所持アイテムなし」メッセージが分かりやすく表示されること。
- 1問内で「回答書き換え」カテゴリを使用済みのとき、無効化されたアイテムボタンも視認性を保ちつつ誤操作されないこと。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `styles.css`（`.quiz-item-toggle-btn`, `.quiz-item-dropdown`, `.quiz-item-groups`, `.item-use-btn` のサイズ・余白・タップ領域拡大）
- `sw.js`（`CACHE_NAME` バンプ）
- ※ ファイル削除なし、`localStorage`・`index.html`・`js/app.js` 変更なし

### 詳細設計
- `.quiz-item-toggle-btn`：`min-height: 54px; min-width: 112px; padding: 13px 18px; border-radius: var(--radius-md); font-size: 1rem; touch-action: manipulation;`（`🎒`・バッジ・`▾` のバランス調整）
- `.quiz-item-dropdown`：`width: min(100%, 420px); max-height: min(55vh, 420px);` で画面幅・下端見切れに配慮
- `.quiz-item-groups`：`gap: 8px;`
- `.item-use-btn`：`min-height: 54px; padding: 13px 15px; border-radius: var(--radius-md); font-size: 0.95rem; touch-action: manipulation;`

### 実装ステップ
1. `styles.css` のアイテムボタン関連スタイルを更新する。
2. `sw.js` の `CACHE_NAME` をバンプする。
3. 静的チェック・Playwright ブラウザ＆レスポンシブ検証を実施する。

### 検証計画
- **静的・構文チェック**：`styles.css` 波括弧一致、`sw.js` `node --check`
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - クイズ画面で `#quiz-item-toggle-btn` の高さ `>= 54px`、幅がコンパクト（回答ボタンより狭い）かつ「アイテム」文字を含まないこと
  - タップで `.quiz-item-dropdown` が開き、所持アイテムあり時は `.item-use-btn` の高さ `>= 54px`、所持アイテム 0 個時は空メッセージが表示されること
  - 375/768/1280px で横スクロール・ボタン見切れがないこと
- **セキュリティテスト**：XSS 耐性・破損 `localStorage` 耐性・ページエラー 0 件

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか（削除なし）
- [x] ゼロビルド静的PWA・`touch-action: manipulation`・モバイル配慮を守っているか
- [x] 既存シンプル化ルール（効果・確率・レア度非表示）とタイマー一時停止仕様を維持しているか
- [x] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全 JS `node --check`（エラー 0 件）、`styles.css` 波括弧一致（534対）→ **PASS**
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - `#quiz-item-toggle-btn` の高さ `>= 54px` かつ「アイテム」文字なしを確認
  - ドロップダウン展開後の `.item-use-btn` 高さ `>= 54px` を確認
  - 375px / 768px / 1280px 幅で横スクロール 0 → **PASS**
- **セキュリティテスト（Playwright）**：XSS 耐性・破損 `localStorage` 耐性・ページエラー 0 件 → **PASS**

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **変更ファイル**: `styles.css`, `sw.js`（`eigo-quest-v24`）, `TaskList.md`, `docs/tasks/27-item-button-size.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/29
- **概要**: クイズ画面のアイテム開閉ボタンおよびドロップダウン内アイテム使用ボタンを最小高さ `54px` へ拡大（案Bベース）。
