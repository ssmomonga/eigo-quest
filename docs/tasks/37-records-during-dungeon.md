# Task #37: ダンジョン攻略中も戦績画面を開けるようにする

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- ダンジョン攻略の途中（クイズ画面 `#view-quiz`）でも「自分のLv・称号・所持アイテム・累計戦績・図鑑・ランキング」を確認したいとき、ダンジョンを中断せず安全に戦績画面（`#view-records`）へ移動し、確認後に元の問題へそのまま戻れるようにする。
- Task #18（攻略中は街に戻れない）および公平なバトル進行（タイマー不正停止・解答カンニング防止・データ整合）を両立する。
- **攻略中の戦績画面アクセス制限（37-1 = A案）**：
  - タブ① **「ステータス」**・タブ② **「日別・順位」**・タブ③ **「図鑑」** は通常通り閲覧可能。
  - タブ④ **「問題一覧」はロック（操作不可または選択時にロック案内表示）＋案内メッセージ表示** とし、攻略中に他問題や現在の問題の答えを閲覧できないようにする。
  - 攻略中は **リセットボタン（「成績をリセット」「戦績をリセット」）および「絞り込んだ苦手を復習する」ボタンも無効化または非表示** にする（進行中セッション・履歴・HP・EXP との不整合や強制離脱を防止）。
- **戻るボタンと街戻り不可ルールの維持**：
  - クイズ画面から戦績画面を開いたとき、戦績画面上部の戻るボタン文言は **`← クイズに戻る`**（`aria-label` も同期）に変更する。
  - 街画面へは戻らず、必ず元のクイズ画面へ復帰する（Task #18 維持）。
  - 街画面から戦績画面を開いたときは従来通り **`← 街に戻る`** のままとする。
- **制限時間（タイマー）制御**：
  - 戦績画面へ遷移するタイミングで **`pauseQuestionTimer()`** を呼び、制限時間のカウントダウンを一時停止する（アイテムプルダウン等と同様の安全な一時停止）。
  - クイズ画面へ復帰するときは **`renderCurrentQuestion()` を再実行せず**（選択肢の並び・入力途中テキスト・アイテム効果・残り時間・フィードバック状態を維持するため）、未回答時のみ **`resumeQuestionTimer()`** を呼んで再開する。
  - **回答後フィードバック表示中（`sess.answered === true`）はタイマーを再開しない**。

### UI / 演出 / データ保存
- **クイズ画面への導線配置（37-2 = A案）**：
  - `#view-quiz` 右上 `.quiz-progress-meta` の音声ボタン（`#quiz-sound-btn`、`🔊`/`🔇`）の横に、**アイコンのみの `🏆` ボタン** を配置する。
  - タップ領域は **`44px` 以上** を確保し、`title` / `aria-label`（例：`戦績を見る`）を付与する。
  - ラベル文字は置かずアイコンのみとすることで、Task #1 のクイズ画面シンプル化と5段縦構成・スマホ 375px 幅での見やすさを維持する。
- **KO 解説閲覧中との連携（Task #38 整合）**：
  - HP 0 による力尽き解説閲覧中（`state.pendingTownReturn === true`）は、復活・街帰還待ちの導線を混乱させないよう **`🏆` ボタンを無効化または非表示** にする。
- **ライト／ダーク両対応**：
  - `🏆` ボタン・タブ④ロック表示・案内メッセージはライト／ダーク両テーマで十分なコントラスト・視認性を確保する。
- **データ保存**：
  - **保存データ（`localStorage` / Firebase）の変更なし**（遷移元 `'setup'` / `'quiz'` などの状態は **メモリ状態のみ** で管理する）。

### エッジケース・制約
- 街画面で最後にタブ④「問題一覧」を開いた状態のままダンジョンを開始し、攻略中に `🏆` から戦績画面を開いた場合でも、問題一覧が表示されないよう安全に閲覧可能タブ（例：タブ①「ステータス」）へ切り替えること。
- クイズ画面でアイテムプルダウン展開中に `🏆` を押した場合、プルダウンを閉じたうえで戦績画面へ遷移する（復帰時に不要な二重再開・開いたまま残る状態を防ぐ）。
- 回答入力中（文字入力式の途中文字列）や `spell_rewrite` 変換後、`delete_half` 後などでも、`renderCurrentQuestion()` を再実行しないことで状態を失わず復帰できる。
- 回答済みフィードバック表示中に戦績画面を開いて戻った場合、フィードバックパネル・解説・`→` ボタンが表示されたままで、タイマーが再開しないこと。
- 「間違えた問題だけ復習」モード中も同様の安全性（タイマー一時停止／再開、`← クイズに戻る`、問題一覧ロック）を保つ。
- 攻略中に戦績画面を表示している間も、リロードした場合は既存オートセーブ（通常／苦手モード）からの復元ルールに準拠する（戦績遷移自体でオートセーブを壊さない）。
- 個人情報収集・外部通信は一切なし。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-21 全A案で承認確定**）：
  - **37-1 = A**：攻略中はタブ④「問題一覧」をロック＋案内表示、リセット・苦手復習ボタンも無効化／非表示。
  - **37-2 = A**：`#view-quiz` 右上 `.quiz-progress-meta` の `🔊` 横にアイコンのみの `🏆` ボタン（44px・シンプル化維持）。
  - その他確定事項：戦績遷移時は `pauseQuestionTimer()`、復帰時は `renderCurrentQuestion()` を再実行せず `resumeQuestionTimer()`、戻るボタン文言は `← クイズに戻る`（Task #18 街戻り不可維持）、KO 解説閲覧中（`pendingTownReturn`）は `🏆` 無効化／非表示、回答後フィードバック表示中はタイマー再開しない、保存データ変更なし（メモリ状態のみ）。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **変更**：`index.html`（`#view-quiz` の `.quiz-progress-meta` に `#quiz-records-btn` `🏆` 追加、`#br-tabs` 直下に `#br-dungeon-lock-banner`、`#br-panel-questions` 内に `#br-questions-locked-notice` と `#br-questions-content` ラッパー追加）
- **変更**：`js/battle-record-ui.js`（`uiState.dungeonLocked`、`setDungeonLock(locked)` 追加、`openDefaultTab(options)` 拡張、`setActiveTab('questions')` ガード、タブ④ロック表示制御）
- **変更**：`js/app.js`（`state.recordsReturnView`、`openRecordsFromQuiz()` / `openRecordsFromSetup()` / `returnFromRecords()` / `updateQuizRecordsButton()`、`closeItemDropdown({ skipResume })`、`switchView` での `pauseQuestionTimer()` 分岐、`resumeQuestionTimer()` ガード、リセット／苦手復習ハンドラの二重ガード、`#38` KO 連動、`#40` ビネット非表示／復帰）
- **変更**：`styles.css`（`.quiz-records-btn` 44×44px・無効状態）
- **変更**：`css/battle-record.css`（`.br-tab-btn:disabled` / `.is-locked`、`.br-dungeon-lock-banner`、`.br-locked-notice`）
- **変更**：`css/theme-dark.css`（ダークモードでの `.quiz-records-btn`・ロック案内バナー・ロックタブの視認性・コントラスト）
- **変更**：`sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）
- **変更**：`test/check-static.mjs`（`REQUIRED_IDS` に `quiz-records-btn` 追加）
- **変更**：`test/test-e2e.py`（攻略中 `🏆` 遷移・タブ④ロック・リセット／復習無効・タイマー一時停止＆復帰・途中入力/選択肢/フィードバック保持・`pendingTownReturn` 無効・`#40` ビネット隠蔽／復帰・375px 確認を追加）
- **新規ファイル追加**：なし
- **ファイル削除**：**なし（0件）**

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - `localStorage` / Firebase のスキーマ・保存キー変更は **一切なし**（遷移元はメモリ状態 `state.recordsReturnView: 'setup' | 'quiz'` のみ）。
  - **重要バグ防止 #1（`switchView` でのタイマー破棄防止）**：現行 `js/app.js:853-855` は `viewName !== 'quiz'` で無条件に `stopQuestionTimer()` を呼ぶため、`questionTimerInterval` が消滅して復帰後 `resumeQuestionTimer()` では再開できなくなる。以下の通り修正する：
    ```js
    if (viewName !== 'quiz') {
      if (viewName === 'records' && state.recordsReturnView === 'quiz') {
        pauseQuestionTimer();
      } else {
        stopQuestionTimer();
      }
    }
    ```
  - **重要バグ防止 #2（`closeItemDropdown` の暗黙再開防止）**：現行 `closeItemDropdown()`（`js/app.js:1373`）は `resumeQuestionTimer()` を必ず呼ぶ。`closeItemDropdown(options)` に拡張し、`openRecordsFromQuiz()` からは `closeItemDropdown({ skipResume: true })` を呼んで一瞬もタイマーが動かないようにする。
  - **重要バグ防止 #3（一時アイテムポップアップ・TTS の残留防止）**：
    - `openRecordsFromQuiz()` 実行時に `clearQuestionItemTimers()` を呼び、`.is-flash-eliminated` を解除して `grimoire_flash` / `delete_half` の固定ポップアップ残留・タイマー悪用を防ぐ（`#36` の `.choice-diff` 下線は独立要素のため影響なし）。
    - `submitAnswer` 内の 480ms 遅延英語自動読み上げに `if (state.view !== 'quiz') return;` を入れ、解答直後に戦績へ飛んだ場合に裏で英語が鳴らないようにする。
  - **`openRecordsFromQuiz()`**：
    1. `if (!state.session || state.pendingTownReturn || state.view !== 'quiz') return;`（`#38` KO 解説閲覧中は遷移不可）。
    2. `closeItemDropdown({ skipResume: true });`
    3. `clearQuestionItemTimers();` と `.is-flash-eliminated` 解除。
    4. `state.recordsReturnView = 'quiz';`
    5. `pauseQuestionTimer();`
    6. `updateRecordsBackButton();`（`← クイズに戻る` / `aria-label="クイズに戻る"`）。
    7. `switchView('records');`（`BattleRecordUI.openDefaultTab({ dungeonLocked: true })` が呼ばれ、前回タブ④を開いていても確実にタブ①「ステータス」へ切り替わる）。
  - **`openRecordsFromSetup()`**：`state.recordsReturnView = 'setup'`、`updateRecordsBackButton()`（`← 街に戻る`）、`switchView('records')`（`dungeonLocked: false`）。
  - **`returnFromRecords()`**（`#records-back-setup-btn` クリック）：
    - `state.recordsReturnView === 'quiz' && state.session` の場合：
      - `switchView('quiz')` を呼ぶ（**`renderCurrentQuestion()` は絶対に呼ばない**。選択肢順・`spell_rewrite`・途中入力テキスト・フィードバックパネル・敵表示を完全保持）。
      - `syncLowHpEffect()` で `#40` ビネット＆バッジを即復帰（`switchView('quiz')` 内でも実行）。
      - 未回答かつアイテムプルダウン閉かつ `!state.pendingTownReturn` の場合のみ `resumeQuestionTimer()` を呼ぶ（`sess.answered === true` では絶対に再開しない）。
    - それ以外：`state.recordsReturnView = 'setup'; switchView('setup');`（Task #18 の街戻り不可を維持）。
  - **状態リセット整合**：`startQuizSession()` / `switchView('setup')` / `switchView('result')` / `closeReviveOverlay()` では `state.recordsReturnView = 'setup'` へ戻す。
  - **タブ④・リセット・苦手復習ロック（`BattleRecordUI.setDungeonLock(locked)`）**：
    - `locked === true`：
      - `uiState.activeTab === 'questions'` の場合 `'status'` へ強制切替。
      - `#br-tab-questions`：`disabled = true`, `aria-disabled="true"`, `textContent = '🔒 問題一覧'`, `title = 'ダンジョン攻略中は閲覧できません'`, `.is-locked` 付与。
      - `#br-dungeon-lock-banner` を表示（`hidden = false`）：`🔒 ダンジョン攻略中のため「問題一覧」とリセット・苦手復習はロックされています。`
      - 二重防御：`#br-questions-locked-notice` 表示＆`#br-questions-content` 非表示、`setActiveTab('questions')` 呼び出し時は `'status'` へフォールバック。
      - `#records-reset-level-btn`, `#records-reset-btn`, `#records-practice-weak-btn`：`disabled = true`, `hidden = true`（`js/app.js` 側クリックハンドラ先頭にも `if (state.recordsReturnView === 'quiz') return;` を追加）。
    - `locked === false`：上記をすべて解除（`#records-practice-weak-btn` の表示可否は通常通り `renderRecordsView()` が制御）。
  - **クラウド同期中（`reloadStateFromStorage()`）**：`BattleRecordUI.renderActiveTab()` を呼ぶのみでロック状態と現在タブを維持。
  - **`🏆` ボタン制御 `updateQuizRecordsButton()`**：`state.pendingTownReturn` が `true` の間は `disabled = true`, `aria-disabled="true"`, `title = '力尽きた後は戦績を開けません'`。レイアウトずれを防ぐため非表示ではなく無効化とする。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - `#quiz-records-btn` は `.quiz-progress-meta` 内で `#quiz-sound-btn` の左横に配置。アイコン `🏆` のみ（ラベル文字なし・Task #1 シンプル化維持）、`min-width: 44px; min-height: 44px; padding: 0; touch-action: manipulation;`、`aria-label="戦績を見る"` / `title="戦績を見る"`。
  - 375px 幅：`#quiz-dungeon-pill` は既存 `@media (max-width: 600px)` で2行目へ折り返すため、1行目は `🏆`(44px)+`🔊`(40px)+`1 / 10`（計~150〜255px ≤ 335px）で余裕をもって収まる。
  - ライト／ダーク両テーマで `.br-dungeon-lock-banner` と `.br-tab-btn.is-locked` のコントラスト 4.5:1 以上を確保する（ライト：`--bg-subtle` / `--ink-secondary` ≒ 7:1以上、ダーク：`--bg-subtle` / `--ink-secondary` ≒ 8:1以上）。
  - 攻略中に戦績画面からオートセーブを確認／リロードしてもオートセーブ自体は壊さない。
- **`sw.js` キャッシュ更新方針**：
  - `#36–#40` まとめて `node scripts/bump-sw.mjs`（`eigo-quest-v28` → `eigo-quest-v29`、新規ファイル追加なし）。

### 実装ステップ
1. `index.html` に `#quiz-records-btn`、`#br-dungeon-lock-banner`、`#br-questions-locked-notice`、`#br-questions-content` ラッパーを追加する。
2. `js/battle-record-ui.js` に `dungeonLocked` 状態、`setDungeonLock(locked)`、`openDefaultTab(options)`、`setActiveTab` ガードを実装する。
3. `js/app.js` に `recordsReturnView`、`openRecordsFromQuiz`、`openRecordsFromSetup`、`returnFromRecords`、`updateRecordsBackButton`、`updateQuizRecordsButton`、`closeItemDropdown({ skipResume })`、`switchView` タイマー分岐、リセット/復習ハンドラガード、遅延 TTS ガードを実装する。
4. `styles.css`・`css/battle-record.css`・`css/theme-dark.css` にボタン・ロックバナー・ロックタブのスタイルを追加する。
5. `test/check-static.mjs`（`quiz-records-btn` 追加）と `test/test-e2e.py` に回帰テストを追加し、`node scripts/bump-sw.mjs` を実行する。

### 検証計画
- **コードレビュー重点観点**：
  - `switchView('records')` が `stopQuestionTimer()` を呼ばないこと／`closeItemDropdown({ skipResume: true })` で一瞬も再開しないこと／`returnFromRecords()` が `renderCurrentQuestion()` を呼ばないこと／回答済み復帰でタイマーが再開しないこと／`BattleRecordUI.setActiveTab('questions')` の直接呼出でもロック回避できないこと／`pendingTownReturn` 中に `🏆` が無効かつハンドラガードされること／`#40` ビネットが戦績画面で非表示・復帰時再表示されること。
- **静的・構文チェック（`node test/check-static.mjs`）**：構文・DOM ID（`quiz-records-btn`）・相対パス・`sw.js` 整合確認。
- **ロジック単体検証（`node test/test-unit.mjs`）**：保存データ変更なしのため既存全件 PASS を確認。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 街画面から前回タブ④を開いた後でクイズ開始→`🏆` タップ→タブ①表示・タブ④ロック・案内バナー・リセット／復習ボタン非表示・ボタン文言 `← クイズに戻る`・`#view-setup` へ戻れないこと。
  - アイテムプルダウン展開中に `🏆`→プルダウンが閉じ、戦績中に残り時間が減らないこと（1秒待機して前後比較）。
  - 途中入力文字列・`spell_rewrite` 後・選択式の並び順・回答後フィードバック表示中が復帰後も維持され、未回答のみタイマー再開し回答済みでは再開しないこと。
  - HP 1〜3 で戦績閲覧中は `#low-hp-vignette` / `#quiz-low-hp-badge` が非表示、クイズ復帰で即再表示されること（`#40` 連携）。
  - 街画面から戦績を開いたときは従来通り `← 街に戻る`・タブ④利用可能・リセットボタン有効であること。
  - KO 解説閲覧中（`#38` 連携）は `#quiz-records-btn` が `disabled` でクリックしても遷移しないこと。
  - 375px / 768px / 1280px で `.quiz-progress-meta` のはみ出し・横スクロールなし、タップ領域 ≥ 44px、ライト／ダーク視認性確認。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - DevTools 相当の `page.evaluate` で `EigoBattleRecordUI.setActiveTab('questions')` を直接呼んでも攻略中は `'status'` にフォールバックし、問題一覧が見えないこと。外部通信・保存データ変更なし。
- **回帰テスト追記**：`test/check-static.mjs` と `test/test-e2e.py` へ常設追記。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - コード検査により 3 件の潜在バグ（`switchView` 内の `stopQuestionTimer()`、`closeItemDropdown()` の暗黙 `resumeQuestionTimer()`、`grimoire_flash`/`delete_half` タイマー残留）を事前特定し設計に織り込み済み。
  - タブ④ロックは `disabled` だけでなく `br-dungeon-lock-banner` と `setActiveTab` ガード・`#br-questions-content` 非表示の多層構成とし、誤操作とプログラム迂回の両方を防止。
  - **安全停止条件該当なし**。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 Round 1 → Rework R1 → Round 2 全員合格）
- **Round 1 指摘**：
  - `qa_agent_1` Major #2 / `reviewer_1` Critical #1：`test/test-e2e.py` の `test_task37_records_during_dungeon` が存在しない旧 `#quiz-skip-btn` をクリックしておりタイムアウト失敗（アプリ本体挙動は正常）。
- **Rework R1 対応（`code_agent_3`）**：
  - `#quiz-typing-input` 入力＋`#quiz-typing-submit` 押下へ置換。あわせて `grimoire_flash` ポップアップ隠蔽、`delete_half` 2→0 クリア、クイズ復帰後のタイマー再開（`timer_resumed != timer_before`）、480ms 遅延 TTS 抑制（`window.__spoken == []`、`finally` 復元）の検証を追加。
- **Round 2 判定（全会一致 PASS）**：
  - `qa_agent_2`: **`APPROVE`**（Critical `0` / Major `0` / 新規 Minor `0`）
  - `reviewer_2`: **`APPROVE`**（Critical `0` / Major `0` / Minor `5` 非ブロッカー）
  - `challenger_2`: **`APPROVE`**（AST・`speakEnglish` 復元・タイマー検証 PASS）
  - `auditor_2`: **`CLEAN`**（改ざん・不要成果物・テスト弱体化なし）
- **人へ確認を仰ぐポイント／持ち越し Minor（非ブロッカー）**：
  - `reviewer_1` Minor #4：`.br-tab-btn.is-locked` の `opacity: 0.7` によるコントラスト低下（WCAG 2.1 SC 1.4.3 では無効要素は適用除外）。
  - `reviewer_2` Minor #2：480ms 遅延 TTS 抑制テストに陽性対照なし、`delete_half`（1000ms）のタイミング余白（現状は正常に 20〜50ms で通過）。
  - 既存持ち越し候補：`js/app.js` 内の旧 null ガード済み `els.*` 参照（`quiz-skip-btn` 等）。
  - 目視確認：375px 幅の `🏆`＋`🔊`＋進捗レイアウト、タブ④ロックバナーの視認性。

### 実施項目・コマンド・結果（Round 2 最終値）
- 一括試験ランナー（`node test/check-all.mjs`）：**Exit `0`（3 PASS / 0 FAIL、`73.62s`）**
- 静的・構文チェック（`node test/check-static.mjs`）：**`30 PASS / 0 FAIL`**（`quiz-records-btn` 必須ID含む）
- ロジック単体検証（`node test/test-unit.mjs`）：**`32 PASS / 0 FAIL`**（保存データ変更なし・回帰0）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**`24 PASS / 0 FAIL`**（`[7.5]` Task #37 PASS：攻略中 `🏆` 遷移・タブ④ロック・`← クイズに戻る`・リセット／苦手復習無効・タイマー一時停止＆復帰・途中入力＆状態保持・`grimoire_flash`/`delete_half`/遅延TTS抑制・`#40` ビネット隠蔽／復帰・375/768/1280px 横スクロール0）
- セキュリティテスト：`EigoBattleRecordUI.setActiveTab('questions')` 直接呼出でも `'status'` フォールバックし問題一覧が見えないことを確認、外部通信 0・`pageerror` 0 PASS。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 削除済み UI の `els.*` 参照が `js/app.js` に残っているとテスト記述時に誤参照しやすいため、将来の整理 PR で棚卸しする。Step 3 完了前に必ず `test-e2e.py` を確認する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更内容**：`#view-quiz` 右上 `.quiz-progress-meta` に 44×44px の `🏆` アイコンボタン（`#quiz-records-btn`、KO解説中は無効化）を追加。`js/battle-record-ui.js` に `dungeonLocked` / `setDungeonLock()` / タブ④ロック案内・迂回ガード、`js/app.js` に `recordsReturnView`（メモリのみ）・`openRecordsFromQuiz()` / `returnFromRecords()`・`closeItemDropdown({ skipResume })`・`switchView` タイマー一時停止分岐・遅延 TTS ガードを実装。復帰時は `renderCurrentQuestion()` を再実行せず途中状態を保持。保存データ変更なし。
- **変更ファイル**：`index.html`, `js/battle-record-ui.js`, `js/app.js`, `styles.css`, `css/battle-record.css`, `css/theme-dark.css`, `sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）, `test/check-static.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/37-records-during-dungeon.md`
- **PR URL**: Step 5 ブランチ `feat/task-36-40-quiz-ux-flags-hp` → `main` で作成（Step 6 マージ直前に PR URL・`【リリース済み】` を確定）
- **備考**: ロールバック手順は `git revert <merge-commit>` ＋ `sw.js` バンプ。新規ファイル追加・ファイル削除なし。
