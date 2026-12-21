# Task #38: 力尽きた（HP 0）時に問題の解説を読めるようにする

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- HP 0 で力尽きたときに、従来は 650ms 後に自動で `#revive-overlay` が表示されてしまい、その問題の正解・別解・解説（`note`）をゆっくり確認できないまま街へ戻される課題を解消する。
- 失敗した直後だからこそ、中学1年生が「なぜ間違えたか」「正しいスペル『エイゴ』は何か」をしっかり読んで理解してから復活・街帰還できるようにする。
- **解説表示→復活オーバーレイのフロー（38-1 = A案）**：
  - **650ms 後の自動 `#revive-overlay` 表示を廃止** する。
  - HP 0 到達時は通常不正解時と同様に、判定演出（赤 `×`・被弾バッジ）・被弾SE・英語自動読み上げ（480ms後）を行った後、まず **`#quiz-feedback-panel`** を表示し、以下を確認できるようにする：
    - 正解
    - 別解（該当する場合）
    - `ポイント：note`（解説文がある場合）
    - 発音ボタン（`#feedback-speak-btn`）
  - 解説パネル下部の **`#quiz-next-btn`** の表示文言（および `aria-label` / `title`）を **`復活して街へ戻る →`** に変更する。
  - ユーザーが **`#quiz-next-btn` を押下、または `Enter` キーを押下** したときに **`#revive-overlay`** を表示する（復活ジングルSE・ペナルティ内容表示）。オーバーレイを閉じると街画面（`#view-setup`）へ帰還する。
- **ペナルティ確定タイミングとハート表示（38-2 = A案）**：
  - **HP 0 到達時に即時確定**（リロードやタブ閉じによるペナルティ回避を防止）：
    - 累計 EXP **`-300`**（下限 `0`・Lv / 称号再計算）
    - 連戦カウントリセット（`1` に戻す）
    - オートセーブクリア（`Storage.clearAutosave()`）
    - 敗北・ラン終了記録（`BattleStats.recordDefeatAndFinalizeRun()`）
    - HP **`10`** をストレージへ保存（`Storage.applyDamage()` の既存復活処理）
  - **解説閲覧中のみの視覚表示**：内部的には HP `10` が保存済みであっても、解説を読んでいる間（`state.pendingTownReturn === true`）は画面上のハートゲージを **視覚的に `0/10`（全空アウトライン）表示** とし、「力尽きて HP がなくなった」ことが直感的に分かるようにする。街帰還後は保存済みの `10/10` 表示へ戻る。

### UI / 演出 / データ保存
- **ボタン・オーバーレイ表示**：
  - `#quiz-next-btn`：HP 0 解説閲覧中のみ **`復活して街へ戻る →`** と明示し、通常の `→` と区別して次のアクションを分かりやすくする（ライト／ダーク両対応、スマホ 375px 幅でもはみ出さず押下しやすいサイズ）。
  - **フラグ操作**：解説閲覧中も **有効維持** とする（力尽きた問題にフラグ `⚑` を付けて後から復習できるようにする）。
  - **アイテム操作**：解説閲覧中は **全種使用不可** とする（回復・特殊・回答書き換えを含む。すでに敗北・HP 0 確定済みのため）。
  - **戦績ボタン（Task #37 連携）**：`state.pendingTownReturn === true` の間は、クイズ画面右上の `🏆` ボタンを無効化または非表示にする。
- **音声**：
  - 被弾SE → 480ms 後の英語自動読み上げ（既存競合解消ルール維持）。
  - `#feedback-speak-btn` での再再生は解説閲覧中も有効。
  - `#revive-overlay` 表示時に既存の復活ジングルSEを再生。
- **データ保存**：
  - **保存データ（`localStorage` / Firebase）の変更なし**（既存の保存キー・スキーマ・ペナルティ値をそのまま利用）。

### エッジケース・制約
- **解説中の `Escape` キー無効化**：
  - 既存のグローバル `keydown`（`Escape`）ハンドラでは `closeReviveOverlay()` が表示状態を確認せず呼ばれており、解説閲覧中に `Escape` を押すとオーバーレイを出さずに街へ帰還してしまうため、**`!els.reviveOverlay.hidden` ガード** を入れて解説閲覧中の `Escape` による強制帰還を無効化する（`#revive-overlay` 表示中のみ `Escape` で閉じて街へ帰還できる）。
- **時間切れ（タイムアップ）による HP 0**：
  - 不正解回答時と **同一フロー** とする（判定演出・英語自動読み上げ・`#quiz-feedback-panel` で正解／別解／`ポイント：note`／発音ボタン表示 → `復活して街へ戻る →` → `#revive-overlay` → 街帰還）。
- **単語問題（`note` なし）**：
  - `note` が空／未定義の単語問題でもレイアウト崩れや空白ラベルを出さず、正解・別解（あれば）・発音ボタンを表示し、`復活して街へ戻る →` へ自然につながる。
- **ボス戦途中敗北時の保留 EXP 破棄**：
  - Task #32 の仕様通り、ボス戦（体力3）の1〜2撃目正解で保留中だった EXP（`bossAccumulatedExp`）は途中敗北時に未獲得のまま破棄されることを維持する。また敗北時は次ボス問題の追加（`appendNextBossQuestion`）も行わない。
- **ペナルティ即時確定との整合**：
  - 解説閲覧中にブラウザを閉じた／再読み込みした場合でも、EXP `-300`・連戦リセット・敗北記録・オートセーブクリア・HP `10` 保存は完了済みのため、不整合や巻き戻りは起きない。
  - `#quiz-feedback-panel` の「自分の訳は合っていた（正解にする）」（`#feedback-override-btn`）など、すでに確定した敗北ペナルティと矛盾する操作が発生しないよう安全に制御する（Step 2 設計で確認）。
- **複数回押下防止**：`復活して街へ戻る →` ボタンおよび `Enter` キー連打で `#revive-overlay` や帰還処理が二重発火しないようにする。
- 個人情報収集・外部通信は一切なし。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-21 全A案で承認確定**）：
  - **38-1 = A**：650ms 自動オーバーレイ廃止。判定演出・被弾SE・英語読み上げ後、まず `#quiz-feedback-panel` で正解・別解・`ポイント：note`・発音ボタンを表示。`#quiz-next-btn` を `復活して街へ戻る →` へ変更し、押下または `Enter` で `#revive-overlay` → 街帰還。
  - **38-2 = A**：EXP `-300`・連戦リセット・オートセーブクリア・敗北記録・HP `10` 保存は HP 0 到達時に即時確定しつつ、解説閲覧中のみ画面ハートを視覚的に `0/10` 全空表示。
  - その他確定事項：フラグ操作有効維持、アイテム全種使用不可、解説中の `Escape` 無効化（`!els.reviveOverlay.hidden` ガード）、時間切れ HP 0 も同一フロー、単語（`note` なし）対応、ボス保留 EXP 破棄維持、保存データ変更なし。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **変更**：`js/app.js`（`state.pendingReviveInfo` 追加、650ms 自動オーバーレイ削除、`renderHpInto` の `overrideHp` 対応、`#quiz-next-btn` の `復活して街へ戻る →` 表示、`advanceQuiz()` / `canUseItemNow()` / `toggleItemDropdown()` / `useBattleItem()` / `handleOverrideCorrect()` / `Enter` / `Escape` ガード、`#37` `updateQuizRecordsButton()` 連動、`#40` `syncLowHpEffect()` 連動）
- **変更**：`styles.css`（`#quiz-next-btn.is-revive-next` の幅・余白・44px・レスポンシブ調整）
- **変更**：`css/theme-dark.css`（必要なら `.is-revive-next` ダーク強調調整。既存 `.btn-primary` コントラスト 5.6:1 で充足）
- **変更**：`sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）
- **変更**：`test/test-e2e.py`（**既存 `:534` と `:742` の `#revive-overlay` 自動待機を `#quiz-next-btn` 押下フローへ更新**＋KO 解説・`0/10`・`Escape`/`Enter`/アイテム禁止/フラグ有効/時間切れ HP 0/単語 `note` なし/ボス保留 EXP 破棄の検証追加）
- **新規ファイル追加**：なし
- **ファイル削除**：**なし（0件）**

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - `localStorage` / Firebase のスキーマ・ペナルティ値・保存キー変更は **一切なし**。
  - **メモリ状態追加**：`state.pendingReviveInfo = null`（HP 0 到達時に `{ penaltyRes: revivePenaltyRes, lostStreak: lostStreakOnRevive }` を保持し、`startQuizSession()`・`resumeFromAutosave()`・`closeReviveOverlay()` で `null` へリセット）。
  - **HP 0 即時確定（現行 `js/app.js:2621-2632` 維持）**：
    - `Storage.applyDamage(dmgInfo.damage)`（内部で HP `10` 保存）
    - `Storage.deductExp(300)`（下限 `0`・Lv/称号再計算）
    - `state.dungeonStreak = 1; state.dungeonState = null;`
    - `Storage.clearAutosave();`
    - `BattleStats.recordDefeatAndFinalizeRun();`
    - `state.pendingTownReturn = true;`
    - `state.pendingReviveInfo = { penaltyRes: revivePenaltyRes, lostStreak: lostStreakOnRevive };`
    - ボス戦（Task #32）：`if (!revivePenaltyRes && isBoss && sess.bossHp > 0) appendNextBossQuestion(sess);`（`js/app.js:2657`）により追加出題せず、`bossAccumulatedExp` は加算されないまま破棄される。
  - **650ms 自動表示の削除**：`js/app.js:2673-2677` の `global.setTimeout(() => showReviveOverlay(...), 650)` を削除する。
  - **視覚 HP `0 / 10` 表示（`renderHpInto` / `renderQuizStatusBar`）**：
    - `renderHpInto(heartsEl, textEl, options)` に `overrideHp` オプションを追加：
      `const hp = options && typeof options.overrideHp === 'number' ? Math.min(maxHp, Math.max(0, Math.floor(options.overrideHp))) : Storage.getHp();`
      `heartsEl.classList.toggle('is-low', hp === 1);`（`#40` と統一。KO の `0` では `false` で鼓動なし）。
    - `renderQuizStatusBar()` が `renderHpInto(els.quizHpHearts, els.quizHpText, { overrideHp: state.pendingTownReturn ? 0 : undefined });` を呼ぶ。
    - 街画面 `renderLevelCard()` は `overrideHp` なしで呼ぶため、帰還時は保存済み `10 / 10` がそのまま表示される。
  - **`#quiz-next-btn` 表示切替（`submitAnswer` `js/app.js:2757-2761`）**：
    - `revivePenaltyRes` あり：`textContent = '復活して街へ戻る →'`, `aria-label="復活して街へ戻る"`, `title="復活して街へ戻る"`, `.is-revive-next` 付与。
    - 通常／`dark_warp`／`renderCurrentQuestion()`：`.is-revive-next` を削除して既存ラベル（`→`）に戻す。
  - **`advanceQuiz()`（`js/app.js:2792`）**：
    ```js
    if (state.pendingTownReturn) {
      if (els.reviveOverlay && els.reviveOverlay.hidden) {
        const info = state.pendingReviveInfo || { penaltyRes: null, lostStreak: 1 };
        showReviveOverlay(info.penaltyRes, info.lostStreak);
        if (els.reviveContinueBtn) els.reviveContinueBtn.focus();
      }
      return;
    }
    ```
    `els.reviveOverlay.hidden` 判定により連打や `Enter` 連打での二重発火を完全防止する。
  - **操作ガード（多層防御）**：
    - **アイテム全種使用不可**：`canUseItemNow(def, sess)` 先頭で `if (!sess || state.pendingTownReturn) return false;`。`renderQuizItemDeck()` で `els.quizItemToggleBtn.disabled = Boolean(state.pendingTownReturn)` を制御し、`toggleItemDropdown()` / `useBattleItem()` 先頭にも `if (state.pendingTownReturn) return;` を追加。
    - **自己採点ボタン非表示**：既存 `canSelfGrade` の `!revivePenaltyRes` に加え、`handleOverrideCorrect()` 先頭に `if (state.pendingTownReturn) return;`。
    - **`Escape` ガード（`js/app.js:3713`）**：`if (els.reviveOverlay && !els.reviveOverlay.hidden) closeReviveOverlay();` とし、解説閲覧中の `Escape` による無演出帰還を防止する。
    - **`Enter` ガード（`js/app.js:3241`）**：`if (els.reviveOverlay && !els.reviveOverlay.hidden) return;` を追加し、`#revive-overlay` 表示中はボタン自身のネイティブ操作のみに委ねて二重発火を防ぐ。
    - **戦績ボタン（`#37` 連携）**：`state.pendingTownReturn = true` 直後に `updateQuizRecordsButton()` を呼び、`#quiz-records-btn` を無効化。
    - **3色フラグ（`#39` 連携）**：KO 解説閲覧中も 3色 `⚑` ボタンは有効維持。
    - **時間切れ（`isTimeout: true`）**：`submitAnswer(false, '', -1, { isTimeout: true })` が同一経路を通るため、追加分岐なしで同一フローになる。
    - **単語問題（`note` なし）**：既存 `if (q.note)` 分岐で空要素は `hidden = true` 維持。
    - **音声**：被弾SE → 480ms 後の既存英語自動読み上げルール（`q.pattern.answerLang === 'en' || isTimeout`）を維持（`#37` の `if (state.view !== 'quiz') return;` ガード付き）。`#feedback-speak-btn` も有効維持。`showReviveOverlay()` 時に既存復活ジングルSEを再生。
    - **クラウド同期中（`reloadStateFromStorage()`）**：`state.view === 'quiz'` 時も `renderQuizStatusBar()` を呼ぶようにし（`overrideHp: state.pendingTownReturn ? 0 : undefined`）、KO 表示の `0/10` や通常時の HP 同期を崩さない。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - `#quiz-next-btn.is-revive-next`：`min-height: 44px; white-space: nowrap; padding: 10px 18px;`（375px 幅は既存 `.feedback-actions .btn { width: 100%; min-height: 44px; }` で綺麗に1行全幅表示）。ライト／ダークとも既存 `.btn-primary`（白文字／青背景 ≈ **5.6:1**）。
  - `#revive-overlay` 表示時に `#revive-continue-btn` へフォーカスを移動し、キーボード操作性（`Enter` / `Space` / `Esc`）を向上。
- **`sw.js` キャッシュ更新方針**：
  - `#36–#40` まとめて `node scripts/bump-sw.mjs`（`eigo-quest-v28` → `eigo-quest-v29`）。

### 実装ステップ
1. `js/app.js` に `state.pendingReviveInfo` を追加し、`resumeFromAutosave` / `startQuizSession` / `closeReviveOverlay` でリセットする。
2. `renderHpInto` / `renderQuizStatusBar` に `overrideHp` を追加し、`hp === 1` のみ `.is-low` にする（`#40` 整合）。
3. `submitAnswer()` の 650ms `setTimeout` を削除し、`state.pendingReviveInfo` 保存・`#quiz-next-btn` の `復活して街へ戻る →` 切替・`updateQuizRecordsButton()`・`renderQuizItemDeck()` 無効化を組み込む。
4. `advanceQuiz()`、`canUseItemNow()`、`toggleItemDropdown()`、`useBattleItem()`、`handleOverrideCorrect()`、`Enter` / `Escape` ハンドラへガードを追加する。
5. `styles.css` に `.is-revive-next` の調整を追加し、`test/test-e2e.py`（既存 `:534`, `:742` 更新＋新規ケース）を更新する。

### 検証計画
- **コードレビュー重点観点**：
  - 650ms 自動タイマーが残っていないこと／ペナルティ即時確定の順序が変わっていないこと／`Escape` と `Enter` のガード漏れがないこと／`heal_drop`・`genesis_elixir` 含め全アイテムが使用不可か／`#feedback-override-btn` 非表示か／`bossAccumulatedExp` が破棄され追加ボス問題が出ないか／`#quiz-records-btn` 無効かつ 3色フラグ有効か。
- **静的・構文チェック（`node test/check-static.mjs`）**：構文・必須 ID（`quiz-next-btn`, `revive-overlay`）確認。
- **ロジック単体検証（`node test/test-unit.mjs`）**：既存 `applyDamage`/`deductExp` テスト PASS 確認。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 既存 `:534`（ボス途中敗北）と `:742`（戦績 KO 記録）を「解説表示確認 → `#quiz-next-btn` 押下 → `#revive-overlay` 表示 → `#revive-continue-btn` 押下」へ更新し PASS。
  - KO 直後 1 秒待っても `#revive-overlay` が自動で開かず、`#quiz-feedback-panel`（正解・別解・`ポイント：note`・発音ボタン）・`#quiz-next-btn`（`復活して街へ戻る →`）・視覚ハート `0 / 10`（全空アウトライン・鼓動なし）・強め赤ビネット（`#40`）が表示されること。
  - 解説閲覧中に `Escape` を押しても街へ戻らないこと。
  - 解説閲覧中にアイテム開閉ボタンが無効、`#quiz-records-btn` が無効、`#feedback-override-btn` が非表示であること。
  - 解説閲覧中に 3色フラグ（`#39`）を切替・保存でき、街帰還後も値が保持されること。
  - 時間切れによる HP 0（`remainingMs` テスト駆動）でも同一フローになること。
  - 単語問題（`note` なし）の HP 0 でも `#feedback-note` が非表示で崩れず表示されること。
  - `Enter` 連打やボタン連打で二重発火しないこと、リロード後は EXP -300・HP 10・オートセーブなしが確定済みであること。
  - 375px 幅で `復活して街へ戻る →` がはみ出さないこと。
- **セキュリティテスト（XSS・異常データ・通信）**：ペナルティ回避（リロード・`Escape`・アイテム回復・自己採点）がすべて塞がれていること。外部通信増なし。
- **回帰テスト追記**：`test/test-e2e.py` の既存 2 テスト更新＋新規 KO 解説フローテスト追記。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - 英語自動読み上げタイミングは現行仕様（`q.pattern.answerLang === 'en' || isTimeout` で 480ms 後、`#feedback-speak-btn` は常時有効）を維持し、和訳問題の誤答時は自動読み上げせず発音ボタンで聴く既存方針と統一。
  - `test/test-e2e.py:534, 742` の既存アサーション更新を計画へ明記済み。
  - **安全停止条件該当なし**。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 Round 1 → Rework R1 → Round 2 全員合格）
- **Round 1 指摘**：
  - `reviewer_1` Major #2：回答後（`state.session.answered === true`）の `Enter` ショートカットが、フォーカス中の有効なボタン（`#quiz-flag-btn-1/2/3`, `#feedback-speak-btn` 等）や他モーダル表示中にも `advanceQuiz()` を発火し、`#revive-overlay` を開いてしまう不具合。
  - `qa_agent_1` Major #3 / `reviewer_1` Critical #1：`test/test-e2e.py` の `test_task38_ko_explanation_before_revive` が存在しない `#quiz-hp-text` / `#setup-hp-text` を参照しタイムアウト失敗。
  - `qa_agent_1` Minor #2：コメント `note あり文章和訳（文字入力）` と `"choice"` の不一致。
- **Rework R1 対応（`code_agent_3`）**：
  - `js/app.js:3441-3455` で全 3 ダイアログ（`#revive-overlay`, `#help-modal`, `#cloud-conflict-modal`）表示中および `activeEl.closest('button, a, input, select, textarea')` フォーカス時はグローバル `Enter` 進行を抑止し、ネイティブボタン操作へ委譲（`body` フォーカス時は従来通り `advanceQuiz()`）。
  - `test/test-e2e.py` を `#quiz-hp-hearts .hp-heart`（計10 / filled 0 / empty 10）・`#setup-hp-hearts .hp-heart.is-filled`（10）＋`getHp() == 10` へ修正し、`Enter` on `#quiz-flag-btn-1`（`1 → 0` でオーバーレイ非表示）＆`Enter` on `#quiz-next-btn`（オーバーレイ表示）およびコメント修正を実施。
- **Round 2 判定（全会一致 PASS）**：
  - `qa_agent_2`: **`APPROVE`**（独立プローブで `#feedback-speak-btn` `Enter`・`#help-modal`・`#cloud-conflict-modal`・`body` `Enter` 動作も追加確認 PASS）
  - `reviewer_2`: **`APPROVE`**（Critical `0` / Major `0` / Minor `5` 非ブロッカー）
  - `challenger_2`: **`APPROVE`**（`Enter` ハンドラマトリクス **`304 / 304` PASS**）
  - `auditor_2`: **`CLEAN`**（改ざん・不要成果物・テスト弱体化なし）
- **人へ確認を仰ぐポイント／持ち越し Minor（非ブロッカー）**：
  - `reviewer_1` Minor #6：KO 直後の 880ms `#judge-exp-badge` が `→ 街へ帰還！` と一時表示される点（解説読解前に少し早いが動作支障なし）。
  - `reviewer_2` Minor #3 / `challenger_2` Caveat #2/#4：`e.defaultPrevented` / `e.isComposing` / 修飾キー / `#quiz-item-dropdown` ガードは将来の任意補強候補。
  - `auditor_1` Caveat #3：既存 `#quiz-quit-btn` や 320ms ドロップトーストはスコープ外持ち越し。
  - 目視確認：HP 0 時の解説文・`復活して街へ戻る →` ボタン・視覚 `0/10` ハートの分かりやすさ。

### 実施項目・コマンド・結果（Round 2 最終値）
- 一括試験ランナー（`node test/check-all.mjs`）：**Exit `0`（3 PASS / 0 FAIL、`73.62s`）**
- 静的・構文チェック（`node test/check-static.mjs`）：**`30 PASS / 0 FAIL`**
- ロジック単体検証（`node test/test-unit.mjs`）：**`32 PASS / 0 FAIL`**（既存 `applyDamage`/`deductExp` 回帰なし）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**`24 PASS / 0 FAIL`**（`[7.5]` Task #38 PASS＋既存ボス途中敗北・戦績 KO テスト更新 PASS：解説→復活導線、視覚 `0/10`、`Escape`/アイテム/戦績/自己採点ガード、3色フラグ有効、時間切れ HP 0、単語 `note` なし、`Enter` ボタン誤奪防止）
- セキュリティテスト：ペナルティ即時確定（EXP -300・連戦リセット・オートセーブクリア・敗北記録・HP 10 保存）でリロード・`Escape`・回復・自己採点による回避不可を確認、外部通信 0・`pageerror` 0 PASS。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- グローバル `Enter` ショートカットでは個別ボタンホワイトリストではなく、モーダル表示中および `closest('button, a, input, select, textarea')` でインタラクティブ要素への操作委譲を標準化する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更内容**：650ms 自動 `#revive-overlay` を廃止し、`state.pendingReviveInfo` を追加。HP 0 到達時にペナルティ・敗北記録・HP 10 保存を即時確定しつつ、解説閲覧中は `overrideHp: 0` で視覚 `0/10`（鼓動なし）・`#quiz-next-btn`（`復活して街へ戻る →`）・静的強赤ビネット（`#40`）・`#quiz-records-btn` 無効（`#37`）を表示し、3色フラグ（`#39`）は有効維持。アイテム・自己採点・解説中 `Escape`・回答後 `Enter` 誤奪を多層ガード。保存データ変更なし。
- **変更ファイル**：`js/app.js`, `styles.css`, `sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/38-ko-explanation-before-revive.md`
- **PR URL**: Step 5 ブランチ `feat/task-36-40-quiz-ux-flags-hp` → `main` で作成（Step 6 マージ直前に PR URL・`【リリース済み】` を確定）
- **備考**: ロールバック手順は `git revert <merge-commit>` ＋ `sw.js` バンプ。新規ファイル追加・ファイル削除なし。
