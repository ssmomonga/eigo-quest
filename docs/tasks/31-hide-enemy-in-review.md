# Task #31: 復習モードでは敵の画像を表示しない

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- **対象モード**: 結果画面から遷移する **「間違えた問題だけ復習」モード**（`sess.studyMode === 'retry' || sess.recordHistory === false`）では、敵モンスターステージ（`#quiz-enemy-stage`：敵名＋敵画像）を表示しない。
- **通常／苦手復習モード**: 設定画面から出発する通常モード（`normal`）および苦手復習モード（`weak`）はダンジョン攻略（10問目ボス戦あり）のため、従来通り敵モンスターを表示する。

### UI / 演出 / データ保存
- `renderEnemyStage(sess, isBoss)` にて、`sess.studyMode === 'retry' || sess.recordHistory === false` の場合は `els.quizEnemyStage.hidden = true` とし、`els.quizEnemyArt.textContent = ''`・`els.quizEnemyName.textContent = ''` にして画像ロード・SVG 描画を行わない。
- 通常／苦手復習モードに戻った際（または次のダンジョンへ進んだ際）は `els.quizEnemyStage.hidden = false` で確実に再表示する。
- 回答時の撃破／攻撃アニメクラス（`is-defeated` / `is-attacking`）も `#quiz-enemy-stage` が表示されている場合のみ付与する。
- `localStorage`・オートセーブ構造の変更はなし（後方互換維持）。

### エッジケース・制約
- オートセーブから「間違えた問題だけ復習」を再開した場合も、`sess.studyMode === 'retry'` / `sess.recordHistory === false` 判定により同様に非表示となること。
- 復習モードから通常／苦手モードへ切り替えた際に `hidden` が残らないこと。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `js/app.js`（`renderEnemyStage` での `retry` / `recordHistory === false` 判定と `hidden` 制御、回答時アニメクラスのガード）
- `sw.js`（`CACHE_NAME` を `eigo-quest-v22` → `eigo-quest-v23` へバンプ）
- `.agent/rules/eigo-quest-spec.md`（敵モンスター表示セクションへ復習モード非表示仕様を同期）
- ※ ファイル削除なし

### 検証計画
- **静的・構文チェック**：全 JS `node --check`、`styles.css` 波括弧一致、`sw.js` バンプ確認。
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - 通常モードで `#quiz-enemy-stage` が表示されること
  - クイズで1問以上不正解にして結果画面へ進み、「間違えた○問だけ復習する」を押してクイズ画面へ遷移した際、`#quiz-enemy-stage` が非表示（`hidden` / `is_visible() == False`）かつ `#quiz-enemy-art` が空であること
  - 375/768/1280px で横スクロールなし
- **セキュリティテスト**：XSS 耐性・破損 `localStorage` 耐性・意図しない外部通信・ページエラー 0 件

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか
- [x] ゼロビルド静的PWA・外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全 JS（`data/*.js`, `js/*.js`, `sw.js`）に `node --check` 実行 → `JS_SYNTAX_OK`（エラー 0 件）、`styles.css` 波括弧一致（523対）→ `CSS_BRACE_OK`
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - 通常モードで `#quiz-enemy-stage` および `#quiz-enemy-art` が表示されることを確認
  - 10問回答（1問不正解）後の結果画面から「間違えた○問だけ復習する」へ遷移した際、`#quiz-enemy-stage` が非表示（`is_visible() == False`）かつ `#quiz-enemy-art` が空であることを確認
  - 375px / 768px / 1280px 幅で横スクロール 0
- **セキュリティテスト（Playwright）**：XSS ペイロード不発、破損 `localStorage` 耐性、意図しない外部通信・ページエラー 0 件 → `TASK31_E2E_RESPONSIVE_SECURITY_OK`

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **変更ファイル**: `js/app.js`, `sw.js`（`eigo-quest-v23`）, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/31-hide-enemy-in-review.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/28
- **概要**: 「間違えた問題だけ復習」モード（`studyMode === 'retry'` / `recordHistory === false`）時に `#quiz-enemy-stage` を非表示化し、不要な敵画像描画とアニメーションを抑止。
