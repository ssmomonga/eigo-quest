# Task #43: リファクタリング：`js/app.js` のタイマー・オートセーブ・演出／画面描画の整理分割

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- Task #41（`js/audio.js` 分離）・Task #42（`js/cloud-sync-ui.js` 分離）完了時点でなお **3,288 行**（うち最大 268 行の長大関数を含む）が残っている `js/app.js` を、実コードの結合度・状態所有境界に基づいて **4 つの単方向依存モジュール＋スリムな司令塔 `js/app.js`（計 5 ファイル）** へ整理分割し、すべてのファイルをコーディング規約の目安（**1 ファイル 500〜1,000 行以内、1 関数 50〜80 行以内**）へ収束させる。
- **完全な振る舞い不変（Pure Refactoring）＆ 後方互換 100%**：機能追加・仕様変更・文言変更・見た目変更・データ形式変更は一切行わず、以下の全既存挙動を 100% 維持する。
  1. **問題制限時間タイマー（#7 / #17 / #24）**：
     - 制限時間：単語選択 **30秒**／英文選択 **60秒**／英単語入力 **60秒**／英文入力 **180秒**。
     - 100ms 周期で残り時間バー・秒数（60 秒以上 `⏱ M:SS`、未満 `⏱ S秒`）・警告クラス（`is-warning`: 3 秒超〜10 秒以下、`is-danger`: 3 秒以下）を更新し、残り 3・2・1 秒の切り替わり時に `EigoAudio.playTimerTickSound()` を再生。
     - アイテムプルダウン展開中・攻略中の戦績閲覧中は一時停止し、閉鎖／クイズ復帰時（未回答かつ KO 解説中でない場合のみ）再開。
     - `spell_rewrite` 発動時、残り時間が選択式の上限を超えている場合のみ上限秒数へクランプして即時再描画（下回っている場合は据え置き）。
     - 時間切れ時は不正解扱い（HP ダメージ・履歴記録・正解表示・480ms 後英語読み上げ、自己採点ボタン非表示）を実行。
  2. **オートセーブ・中断再開（#15 / #21 / #30 / #32）**：
     - 保存スキーマ `v: 1`（`savedAt`, `questionKeys`, `currentIndex`, `answered`, `questionInputModes`, `isMixedInputMode`, `studyMode`, `recordHistory`, `totalGainedExp`, `dungeonState`, `dungeonStreak`, `buffs`, `bossHp`, `bossMaxHp`, `bossAccumulatedExp`, `bossIntroShown`, `bossEngaged`, `questionMonsters`, `results`）を完全維持。
     - 街画面 `#autosave-banner` の表示（ダンジョン名・階層・2 連戦以上の `🔥 ○連戦目`・進捗 `○ / ○問目`）・再開・破棄、完了済み／問題キー不整合データの自動掃除＆`BattleStats.finalizeCurrentRun('return')`＆公開ランキング更新を維持。
     - 問題表示時・アイテム使用時・`dark_warp` 時・通常解答後（KO 除く）・自己採点補正後の保存タイミングと、結果画面遷移時・KO 確定時・破棄時・戦績リセット時のクリアタイミングを維持。
  3. **バトル演出・敵モンスター・オーバーレイ・モーダル（#3 / #5 / #6 / #13 / #22 / #25 / #26 / #30 / #31 / #38 / #40）**：
     - 敵モンスターステージ（1〜9 問目雑魚 SVG・ダンジョン系統親和性＋連戦レベル傾斜抽選、10 問目〜ダンジョン固定ボス WebP＋読込失敗時固有 SVG フォールバック＋ボス HP ゲージ `3/3`、`retry` / `recordHistory === false` 時はステージ非表示、正解時 `is-hit`/`is-defeated`・不正解時 `is-attacking` アニメ）。
     - 各種演出：中央判定オーバーレイ `○`/`×`＋獲得 EXP／ダメージ／結界／ボスダメージバッジ＋カード揺れ／ポップ、`⚠️ BOSS APPEAR!`（1,850ms）、アイテムドロップトースト（レア度別＋レア時金色フラッシュ 780ms）、レベルアップトースト（称号変化有無で `新称号`／`現在の称号` 切替）、エフェクトトースト（2,650ms）、グリモワヒントポップアップ（5 秒プログレスバー）、デリート・ハーフ 1 秒グレーアウト解除タイマー。
     - ピンチ演出（#40）：クイズ画面表示中のみ有効（HP 4 以上通常／HP 2〜3 `warn`＋`⚠️ ピンチ！`／HP 1 `critical`＋`⚠️ ピンチ！`＋ハート＆ビネット鼓動／KO 解説中 `ko`＋`⚠️ 力尽き…`・静的・鼓動なし）。街・結果・戦績では非表示。
     - 復活オーバーレイ（#6 / #22 / #38）＆ヘルプモーダル（#3）：KO 時は EXP -300・連戦リセット・オートセーブクリア・敗北記録・HP 10 保存を即時確定しつつ視覚ハート `0/10` でまず解説を表示（アイテム・戦績ボタン・自己採点・解説中 `Escape` をブロック、3 段階フラグ操作は有効維持）。`復活して街へ戻る →` または `Enter` で `#revive-overlay` 表示→閉鎖で街へ帰還＋回復通知。ヘルプモーダルはボタン／背景クリック／`Escape` で閉鎖。
  4. **街画面・結果画面・戦績タブ④・攻略中戦績遷移（#18 / #19 / #35 / #37 / #39）**：
     - 街画面：レベルカード（主人公名フォームは `EigoCloudSyncUI` 連携）・モード・解答形式（複数選択）・章グリッド・出題パターン・3 段階フラグ絞り込み 4 カード（各 `該当：○問`・`すべてON`・全 OFF 時出発無効＋案内）・テーマ 3 択トグル（`system`→`dark`→`light`）・`🏆 戦績`・`？ ヘルプ`。
     - 結果画面：スコアリング・見出し・ダンジョン結果・獲得 EXP・連戦予告・次ダンジョン／街帰還（HP 未満時全回復＋回復 SE＋トースト）／間違い復習・問題一覧＆3 段階フラグ切替（フラグ切替再描画時はクリア BGM を二重再生せず停止もしない、また `sess.clearRecorded` で二重記録防止）。
     - 戦績タブ④（問題一覧）：章・パターン・フラグ 6 択・ステータス 4 択の絞り込み、`matchesRecordsFilter` 統一による「絞り込んだ苦手を復習する」、3 段階フラグ切替、「戦績をリセット」（`deleteOwnRankingSafe` 実行）／「成績をリセット」（ランキング保持）。
     - 攻略中戦績遷移（#37）：クイズ画面右上 `🏆`（KO 解説中無効）→ アイテム閉鎖・演出タイマー解除・`.is-flash-eliminated` 除去・タイマー一時停止 → `BattleRecordUI.openDefaultTab({ dungeonLocked: true })`・上部 `← クイズに戻る`。復帰時は `renderCurrentQuestion()` を再実行せず未回答時のみタイマー再開。
  5. **クイズ進行・文章差分下線・8 種アイテム・バフ・キーボード・音声・クラウド同期・PWA（#8 / #11 / #20 / #27 / #32 / #36 / #41 / #42）**：
     - 文章 4 択差分下線（#36：`spell_rewrite` 変換時含む、単語問題除外、`sess.currentChoices` プレーン文字列維持、`delete_half` 中は固定維持）。
     - ボス戦 1〜2 撃目の EXP 保留＆ドロップ未抽選、3 撃目撃破時の合計×2 倍一括加算＆ドロップ 1 回抽選（#32）。
     - 全 8 種アイテムの使用可否判定（`canUseItemNow`）・1 問 1 回書き換え制限・バフ最低 2 問継続＋3 問目以降 70% 継続抽選。
     - キーボード操作：選択式 `1〜4`、`Enter`（モーダル／オーバーレイ表示中およびインタラクティブ要素フォーカス中は抑止）、`Escape`（アイテム閉鎖＋ヘルプ→復活オーバーレイ表示中のみ→クラウド同期モーダル群の順で処理）。
     - 音声（#11 / #20 / #41）：480ms SE 後自動英語読み上げ（和訳は開いた時自動・手動発音ボタンはミュート OFF でも再生可）、音声トグル、事前 `AudioContext` アンロック。
     - クラウド同期再読込（#42）：`reloadStateFromStorage()` で端末ローカル専用の `soundEnabled` と `theme` を保護しつつ他設定・各画面を再同期。
     - PWA：Service Worker（`./sw.js`）登録および `beforeinstallprompt` / `appinstalled` 処理。

### 責務境界（実コード全 3,288 行の精査に基づく決定）
`js/app.js` 全 3,288 行の関数間依存・DOM 要素所有・状態更新箇所を精査した結果、以下の **新設 4 モジュール＋司令塔 `js/app.js`（計 5 ファイル）** が最小結合・循環依存ゼロ・全ファイル 500〜1,000 行収束を満たす最適構成である。

| # | ファイル（公開 `window.*`） | 移管対象（現 `js/app.js` の位置） | 主な責務・管理 DOM | 予想行数 |
|---|---|---|---|---:|
| **1** | **`js/quiz-session.js`**（新設）<br>`window.EigoQuizSession` | L32–33, L333–339, L383–392, L414–469, L574–860, L1030–1068, L1340–1419（純粋セッション生成部）, L3148–3162 | **セッション生成・出題プール・制限時間タイマー・オートセーブ／再開バナー**<br>• 定数：`QUESTIONS_PER_SET = 10`, `BOSS_MAX_HP = 3`<br>• 純粋ユーティリティ：`normalizeDungeonStreak`, `sanitizeNonNegativeInt`, `isBossQuestion`<br>• 出題プール抽出：`getAllQuestions`, `getEligibleInputModesForPattern`, `getRawSelectedPool`, `getSelectedPool`, `getWeakQuestionsFromPool`<br>• セッション生成＆ボス追問：`createSession`, `appendNextBossQuestion`（新規開始と中断再開でセッション構造の正本を一元化）<br>• 問題カウントダウンタイマー（#7/#17/#24）：`getTimeLimitSeconds`, `formatTimerSeconds`, `startTimer`, `stopTimer`, `pauseTimer`, `resumeTimer`, `clampTimerLimit`, `getTimerState`, `renderTimerUi`<br>• オートセーブ＆中断バナー（#15）：`buildAutosavePayload`, `saveAutosave`, `restoreAutosaveSession`, `renderAutosaveBanner`, `resumeFromAutosave`, `discardAutosave`<br>• 管理 DOM（7 要素）：`#quiz-timer-wrap/text/fill`, `#autosave-banner/detail/resume-btn/discard-btn`（`innerHTML` 一切不使用・`textContent` 徹底） | **約 580〜680 行** |
| **2** | **`js/effects-ui.js`**（新設）<br>`window.EigoEffectsUI` | L295–331, L356–381, L394–412, L471–573, L865–901, L954–979, L1070–1096, L1421–1433, L1453–1502, L1765–1858, L2027–2111, L2272–2281, L3136–3147, L3163–3165 | **共通 UI 描画部品・敵／ボスステージ・バトル演出・オーバーレイ・モーダル**<br>• 共通描画部品：`escapeHtml`, `renderHeartsHtml`, `renderHpInto`, `renderHistoryStripHtml`, `getStatusLabel`, `FLAG_COLOR_META`, `getFlagAriaLabel`, `renderFlagGroupHtml`<br>• 敵・ボスステージ（#5/#13/#25/#26/#30/#31）：`BOSS_PROFILES`, `getBossProfile`, `getOrPickQuestionMonster`, `renderBossHpBar`, `renderEnemyStage`, `playEnemyReaction`<br>• トースト＆フラッシュ＆判定：`showEffectToast`, `showDropToast`（＋`#rare-flash-overlay`）, `showLevelUpToast`, `showGrimoireFlashPopup`, `scheduleDeleteHalfReset`, `clearQuestionItemTimers`, `triggerJudgeEffect`（＋`#quiz-card` 揺れ／ポップ）<br>• オーバーレイ・モーダル・ピンチ演出（#3/#6/#22/#38/#40）：`showBossAppearOverlay`, `showReviveOverlay`, `closeReviveOverlay`, `openHelpModal`, `closeHelpModal`, `syncLowHpEffect`, `hasOpenOverlay`, `handleEscapeKey`<br>• 管理 DOM（約 35 要素）：敵ステージ 7、トースト・判定・ヒント・レアフラッシュ・ピンチ 18、ボス出現・復活・ヘルプ 8、`#quiz-card`（演出クラス操作のみ） | **約 700〜800 行** |
| **3** | **`js/screens-ui.js`**（新設）<br>`window.EigoScreensUI` | L341–354, L1098–1142, L1180–1335, L2122–2138, L2457–2675, L2694–2786, L2915–3040, L3105–3116 | **街画面（Setup）・結果画面（Result）・戦績タブ④（Records）の描画＆イベント**<br>• 街画面：`renderLevelCard`, `renderSetupItemStrip`, `renderSetupView`（章／パターン／フラグ 4 カード／出発サマリーを 50〜80 行以内の関数へ分割）, `updateThemeButton`, `updateGlobalWeakBadge`, Setup 全イベント<br>• 結果画面：`renderResultView`（サマリー／一覧を分割）, Result 全イベント（間違い復習・次ダンジョン・街帰還 HP 全回復・フラグ切替）<br>• 戦績タブ④：`populateRecordsFilters`, `matchesRecordsFilter`, `renderRecordsView`（集計／一覧を分割）, Records 全イベント（フィルタ 4 種・フラグ切替・絞り込み苦手復習・戦績リセット・成績リセット）<br>• 管理 DOM（約 50 要素）：`#view-setup` / `#view-result` / `#br-panel-questions` 内部要素およびテーマ・戦績ボタン | **約 720〜820 行** |
| **4** | **`js/quiz-ui.js`**（新設）<br>`window.EigoQuizUI` | L911–919, L1144–1178, L1435–1451, L1504–1759, L1860–2025, L2140–2451, L2787–2913 | **クイズ画面描画・バトルアイテム／バフ・解答判定・進行制御**<br>• 描画：`renderQuizStatusBar`, `updateQuizFlagButtons`, `updateQuizRecordsButton`, `renderChoiceLabelHtml`, `renderChoiceButtons`, `renderCurrentQuestion`（ヘッダ／入力領域を分割）<br>• アイテム＆バフ：`canUseItemNow`, `closeItemDropdown`, `toggleItemDropdown`, `isItemDropdownClosed`, `renderQuizItemDeck`, `useBattleItem`（アイテム別ヘルパーへ分割）, `advanceBuffsAfterQuestion`, `prepareLeaveForRecords`, `syncAfterCloudReload`<br>• 解答・補正・進行：`submitAnswer`（正解報酬／不正解ダメージ・KO／入力ロック／フィードバック表示を 50〜80 行以内のヘルパーへ分割し `dark_warp` と重複ロジック共通化）, `handleOverrideCorrect`, `advanceQuiz`<br>• クイズ全イベント＆キーボード（選択・入力・スキップ・アイテム・3 段階フラグ・発音・自己採点・次へ・`1〜4`/`Enter`/`Esc` ドロップダウン閉鎖）<br>• 管理 DOM（約 38 要素）：`#view-quiz` 内部の問題・解答・フィードバック・アイテム・フラグ要素 | **約 750〜860 行** |
| **5** | **`js/app.js`**（スリム化残置） | L1–128, L903–952, L981–1024, L1340–1419（起動オーケストレーション部）, L2113–2120, L2680–2692, L3042–3103, L3118–3135, L3166–3288 | **司令塔（State 管理・画面遷移・各モジュール接続・音声/クラウド/PWA 統合・起動）**<br>• アプリ `state` 所有・初期設定読込・`persistSettings()`<br>• 画面遷移 `switchView`・攻略中戦績遷移（#37：`openRecordsFromSetup`, `openRecordsFromQuiz`, `returnFromRecords`, `updateRecordsBackButton`）・`startQuizSession` 司令塔<br>• 音声ブリッジ（`EigoAudio` 設定注入・`callAudio`・480ms 遅延 TTS フォールバック・`updateSoundButton`・ミュートトグル・事前アンロック）<br>• クラウド同期ブリッジ（`callCloudSyncUI`・ランキング安全呼出フォールバック・`reloadStateFromStorage`）<br>• グローバル `Escape` 統合（`EffectsUI.handleEscapeKey` → `CloudSyncUI.handleEscapeKey`）<br>• PWA（Service Worker 登録・`beforeinstallprompt`/`appinstalled`）および起動初期化 | **約 450〜560 行** |

- **長大関数の 50〜80 行以内への整理目標**（振る舞い不変のまま内部ヘルパー分割）：
  - `submitAnswer`（268 行）→ `resolveCorrectOutcome` / `resolveWrongOutcome` / `lockQuestionInputs` / `renderAnswerFeedback` / `submitAnswer`
  - `renderSetupView`（156 行）→ `renderChapterCards` / `renderPatternCards` / `renderFlagFilterCards` / `renderLaunchSummary` / `renderSetupView`
  - `useBattleItem`（145 行）→ `applyDeleteHalfItem` / `applySpellRewriteItem` / `applyDarkWarpItem` / `useBattleItem`
  - `renderCurrentQuestion`（122 行）→ `renderQuestionHeaderAndMeta` / `renderQuestionInputArea` / `renderCurrentQuestion`
  - `resumeFromAutosave`（107 行）→ `restoreAutosaveSession`（純粋復元） / `resumeFromAutosave`
  - `renderResultView`（98 行）→ `renderResultSummary` / `renderResultItemList` / `renderResultView`
  - `triggerJudgeEffect`（85 行）→ `renderJudgeBadge` / `triggerJudgeEffect`
  - `renderRecordsView`（81 行）→ `renderRecordsStats` / `renderRecordsListItems` / `renderRecordsView`

### モジュール設計方針（単方向依存 DAG・ゼロビルド）
- **ゼロビルド・`'use strict';` IIFE＋`window.*` 名前空間**（ES Modules 不使用、`Object.freeze` なしのプレーンオブジェクト公開で既存モジュールと同じテスト差し替え性を維持）。
- **厳密な単方向依存（循環依存ゼロ）**：
  ```text
  data/*.js (chapters / dungeons / monsters)
    ↓
  js/theme-init.js, js/storage.js, js/battle-stats.js, js/firebase-config.js,
  js/cloud-sync.js, js/ranking.js, js/grading.js, js/audio.js
    ↓
  js/battle-record-ui.js, js/cloud-sync-ui.js
    ↓
  [1] js/quiz-session.js  (window.EigoQuizSession)  — 下位独立層（Effects/Screens/Quiz/App へ非依存）
    ↓
  [2] js/effects-ui.js    (window.EigoEffectsUI)    — 共通描画＆演出層（Screens/Quiz/App へ非依存、QuizSession 未ロード時も単独動作可能）
    ↓
  [3] js/screens-ui.js    (window.EigoScreensUI)    — 街/結果/戦績タブ④ UI 層（QuizUI/App へ非依存）
  [4] js/quiz-ui.js       (window.EigoQuizUI)       — クイズバトル UI 層（ScreensUI/App へ非依存）
    ↓
  [5] js/app.js                                      — 最上位司令塔（state 所有・各モジュールへ init(hooks) 注入）
  ```
- **`index.html` の `<script>` 読み込み順**（すべて `./` 相対パス統一）：
  - `./js/cloud-sync-ui.js` の直後、かつ `./js/app.js` の直前に以下の順で配置する：
    1. `./js/quiz-session.js`
    2. `./js/effects-ui.js`
    3. `./js/screens-ui.js`
    4. `./js/quiz-ui.js`
    5. `./js/app.js`
- **上位通知のコールバック注入原則**：
  - 下位 4 モジュールは `js/app.js` の内部関数を直接参照せず、`init(hooks)` で渡された状態参照（`getState`）および操作コールバック（例：`onSwitchView`, `onStartQuiz`, `onShowResult`, `onPersistSettings`, `onPublishRanking`, `onDeleteRanking`, `onReviveClosed`, `onOpenRecordsFromQuiz`, `onTimerTimeout`, `onTimerTickWarning`, `onResumeSession`, `onDiscardAutosave`, `onCancelAutoSpeech`, `onScheduleAutoSpeech`, `onCallAudio`, `hasBlockingModal` 等）経由で通信する。
  - 各モジュールは `ensureElements()` による遅延 DOM 解決と `listenersBound` による二重 `init()` リスナー重複登録防止を備える。

### UI / 演出 / データ保存
- **UI / 見た目 / DOM ID / CSS**：一切変更なし（全 DOM ID・クラス名・`aria-*` 属性・ボタンサイズ・ライト／ダーク配色・レスポンシブ挙動・印刷スタイルを 100% 維持）。
- **データ保存・後方互換性 100%**：
  - `localStorage` 全 11 キー（`eigo_quest_history_v1`, `eigo_quest_flags_v1`, `eigo_quest_settings_v1`, `eigo_quest_xp_v1`, `eigo_quest_hp_v1`, `eigo_quest_items_v1`, `eigo_quest_autosave_v1`, `eigo_quest_player_name_v1`, `eigo_quest_battle_stats_v1`, `eigo_quest_cloud_uid_v1`, `eigo_quest_ranking_key_v1`）のキー名・構造・デフォルト補完・マイグレーションを一切変更しない。
  - Cloud Firestore コレクション構造（`users/{uid}/save/profile`, `player_names/{hash}`, `rankings/{rankingKey}`, `ranking_owners/{rankingKey}`）および `firestore.rules` を一切変更しない。
  - 効果音 ON/OFF（`soundEnabled`）・テーマ設定（`theme`）の端末ローカル専用隔離を維持する。
  - 既存公開 `window.*` API（`EigoStorage`, `EigoBattleStats`, `EigoCloudSync`, `EigoRanking`, `EigoGrading`, `EigoAudio`, `EigoBattleRecordUI`, `EigoCloudSyncUI`, `EigoTheme`, `EIGO_QUEST_CHAPTERS`, `EIGO_QUEST_DUNGEONS`, `EIGO_QUEST_MONSTERS`）を一切変更しない。
- **PWA キャッシュ**：`sw.js` の `PRECACHE_ASSETS` に新設 4 ファイル（`./js/quiz-session.js`, `./js/effects-ui.js`, `./js/screens-ui.js`, `./js/quiz-ui.js`）を追加し、`CACHE_NAME` をバンプする（オフライン起動時の欠落防止）。

### エッジケース・制約
- **KO 解説閲覧保護（#38）＆ ピンチ演出（#40）**：
  - KO 到達時に EXP -300・連戦リセット・オートセーブクリア・敗北記録・HP 10 保存を即時確定し、`state.pendingTownReturn = true` の間は視覚ハート `0/10`・ビネット `ko`（`⚠️ 力尽き…`・静的・鼓動なし）・アイテム全種無効・戦績ボタン無効・自己採点非表示・オートセーブ未再保存を維持する。
  - KO 解説閲覧中は `#revive-overlay` が `hidden` のため、グローバル `Escape` で `closeReviveOverlay()` が誤発火しないこと（`!els.reviveOverlay.hidden` ガード厳守）。3 段階フラグ切替のみ有効維持。
- **攻略中戦績画面遷移（#37）＆ タイマー・アイテム競合**：
  - クイズから戦績へ遷移する際、アイテムドロップダウン閉鎖時は `skipResume: true` でタイマーを再開させず、問題内演出タイマー（`delete_half` / `grimoire_flash`）解除および `.is-flash-eliminated` 除去を行ったうえで `pauseTimer()` する。
  - 戦績からクイズへ戻る際、`renderCurrentQuestion()` を再実行せず現在の問題・残り時間・入力内容を維持し、未回答・非 KO・ドロップダウン閉鎖の 3 条件をすべて満たす場合のみ `resumeTimer()` する。
- **文章 4 択差分下線（#36）＆ アイテム連携**：
  - `sess.currentChoices` はプレーン文字列のまま保持し、差分下線は描画時のみ `<span class="choice-diff">`（`escapeHtml()` 経由）を付与する。`spell_rewrite` 変換時は文章問題に差分下線を適用し、`delete_half` 発動中は 4 択 DOM を再描画せず下線を固定維持する。
- **結果画面クリア BGM 二重再生防止（#20 / #41）**：
  - `renderResultView({ playBgm: true })` 時のみ `scheduleClearBgm` を呼び、結果画面でのフラグ切替再描画（引数なし `renderResultView()`）では BGM を再発火せず停止もしない。また `sess.clearRecorded` により `BattleStats.recordFloorClear` の二重計上を防止する。
- **ボス戦 HP 3 ＆ 撃破時一括報酬（#30 / #32）**：
  - 1〜2 撃目正解時は `Storage.addExp()`・ドロップ抽選を行わず `bossAccumulatedExp` に保留し、3 撃目（HP 0）時のみ合計×2 倍一括加算＋320ms 後ドロップ演出を実行する。オートセーブ中断→再開でも `bossHp` / `bossMaxHp` / `bossAccumulatedExp` / `bossIntroShown` / `bossEngaged` / `questionMonsters` が正確に復元されること。
- **キーボード優先順位 ＆ 二重発火防止**：
  - 回答後 `Enter` は `EffectsUI.hasOpenOverlay()`（ヘルプ／復活）または `CloudSyncUI.hasOpenModal()`（競合／同期設定／重複リネーム）が `true` の間、またはインタラクティブ要素フォーカス中は `advanceQuiz()` を抑止する。
  - `Escape` は既存と同じく非排他で「アイテムドロップダウン閉鎖」および「ヘルプ閉鎖 → 復活オーバーレイ（表示中のみ）閉鎖 → `CloudSyncUI.handleEscapeKey()`」を実行する。
- **未ロード・任意 DOM・二重 `init()` 耐性**：
  - レガシー任意 DOM 要素（`#nav-*`, `#sample-data-notice`, `#setup-item-strip`, `#quiz-quit-btn`, `#quiz-mode-pill`, `#quiz-skip-btn`, `#pwa-install-btn` 等）を含め全 DOM 操作を null ガードする。
  - `init()` の複数回呼び出しでもイベントリスナーが重複登録されないこと。
  - `js/app.js` の各モジュール呼び出しは安全ガード経由とし、起動時の `BattleRecordUI.init({ onRenderQuestionsTab, renderHeartsHtml })` および `CloudSyncUI.init(...)` 連携が初期化順序に依存せず正常動作すること。
- **XSS・プライバシー・セキュリティ**：
  - ユーザー入力・問題データ・`localStorage` 復元値の描画は `textContent` または `escapeHtml()` を徹底する（`monster.svg` / `BOSS_PROFILES.*.svg` は従来通り静的定義 SVG のみ）。
  - `js/quiz-session.js` では `innerHTML` / `outerHTML` / `insertAdjacentHTML` を一切使用しない（`textContent` のみ）。
  - `eval()`・`new Function()`・文字列 `setTimeout`/`setInterval`・インラインイベントハンドラ・個人情報収集／外部送信は一切禁止。
- **ファイル削除なし**：既存ファイルは一切削除しない。
- **Step 5 同期メモ**：PR 準備時に `.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ新設 4 ファイル（`js/quiz-session.js`, `js/effects-ui.js`, `js/screens-ui.js`, `js/quiz-ui.js`）を追記同期する。

### 確認・承認メモ
- **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動により Step 1 仕様承認を事前付与済み（2026-12-23）。
- **停止条件確認結果**：ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／重大な解釈分岐なし。
- **主な分割判断**：
  1. `js/app.js` 残置分を 1,000 行未満（約 450〜560 行）へ確実に収束させるため、タイマー＋オートセーブ＋セッション生成を一体化した `js/quiz-session.js`、共通部品＋敵／ボス＋演出／オーバーレイ／ヘルプをまとめた `js/effects-ui.js`、街／結果／戦績タブ④を担う `js/screens-ui.js`、クイズ進行／アイテム／解答判定を担う `js/quiz-ui.js` の **4 新モジュール＋司令塔 `js/app.js`** 構成を採用した。
  2. 新規開始（`createSession`）と中断再開（`restoreAutosaveSession`）のセッション構造正本、ならびに共通の出題プール抽出ヘルパー群を最下位の `js/quiz-session.js` へ集約することで、`screens-ui.js` と `quiz-ui.js` の相互依存（循環依存）を完全に排除した。
  3. 3,288 行内の 80 行超長大関数（`submitAnswer` 268 行、`renderSetupView` 156 行、`useBattleItem` 145 行、`renderCurrentQuestion` 122 行、`resumeFromAutosave` 107 行、`renderResultView` 98 行、`triggerJudgeEffect` 85 行、`renderRecordsView` 81 行）を、振る舞い不変のまま各モジュール内で 50〜80 行以内のヘルパーへ分解する方針とした。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **新設（4 件）**
  1. `js/quiz-session.js`（`window.EigoQuizSession`、予想 **約 560〜660 行**）：定数（`QUESTIONS_PER_SET = 10`, `BOSS_MAX_HP = 3`）・純粋ユーティリティ・出題プール抽出・セッション生成／ボス追問・制限時間カウントダウンタイマー（世代管理付き）・オートセーブ保存／復元／中断バナー（**`innerHTML` 等一切不使用・`textContent` 徹底**）。
  2. `js/effects-ui.js`（`window.EigoEffectsUI`、予想 **約 680〜780 行**）：共通描画部品（`escapeHtml`, `renderHeartsHtml`, `renderHpInto`, `renderHistoryStripHtml`, `getStatusLabel`, `FLAG_COLOR_META`, `getFlagAriaLabel`, `renderFlagGroupHtml`）・敵／ボスステージ（WebP 読込失敗フォールバック世代管理付き）・判定オーバーレイ／トースト／フラッシュ／ピンチ演出・ボス出現／復活オーバーレイ／ヘルプモーダル・`hasOpenOverlay()` / `handleEscapeKey()`。
  3. `js/screens-ui.js`（`window.EigoScreensUI`、予想 **約 700〜800 行**）：街画面（`#view-setup`）・結果画面（`#view-result`）・戦績タブ④問題一覧（`#br-panel-questions`）の描画と全イベント（`renderSetupView` / `renderResultView` / `renderRecordsView` を各 50〜80 行以内のヘルパーへ分割）。
  4. `js/quiz-ui.js`（`window.EigoQuizUI`、予想 **約 740〜840 行**）：クイズ画面描画（文章 4 択差分下線 `#36` 含む）・全 8 種バトルアイテム＆バフ・解答判定＆KO 解説保護（`#38`）・ボス HP 3 報酬保留＆撃破時一括加算（`#32`）・遅延ドロップタイマー管理・自己採点・進行＆キーボード操作（`renderCurrentQuestion` / `useBattleItem` / `submitAnswer` を各 50〜80 行以内のヘルパーへ分割し、`dark_warp` との入力ロック・フィードバック描画重複を共通化）。
- **変更（5 件）**
  1. `js/app.js`（3,288 行 → 予想 **約 430〜520 行**）：司令塔としてアプリ `state` 所有・初期設定読込・`persistSettings()`・動的モジュールディスパッチャ・画面遷移（`switchView`）・攻略中戦績遷移（`#37`: `openRecordsFromSetup` / `openRecordsFromQuiz` / `returnFromRecords` / `updateRecordsBackButton`）・`startQuizSession` / `handleResumeSession`・音声ブリッジ（`EigoAudio` 設定注入・480ms 遅延 TTS フォールバック世代管理・ミュート・事前アンロック）・クラウド同期ブリッジ（`reloadStateFromStorage`・ランキング安全呼出フォールバック）・グローバル `Escape` 統合・PWA（SW 登録・インストールプロンプト）・起動時初期化シーケンスへスリム化。
  2. `index.html`：`<script src="./js/cloud-sync-ui.js"></script>` の直後、かつ `<script src="./js/app.js"></script>` の直前へ `./` 相対パスで新設 4 ファイルを依存順に追記（DOM 構造・ID・クラス・文言・CSS 参照は一切変更なし）。
  3. `sw.js`：`PRECACHE_ASSETS` の `'./js/cloud-sync-ui.js'` 直後へ新設 4 ファイルを追記（計 24 → 28 件）し、`CACHE_NAME` を `'eigo-quest-v32'` → `'eigo-quest-v33'` へバンプ。
  4. `test/check-static.mjs`：① `index.html` 読み込み順検証（`cloud-sync-ui.js` → `quiz-session.js` → `effects-ui.js` → `screens-ui.js` → `quiz-ui.js` → `app.js`、および `storage.js`/`grading.js`/`dungeons.js` → `quiz-session.js`、`monsters.js` → `effects-ui.js`）、② `sw.js` `PRECACHE_ASSETS` の新設 4 ファイル登録検証、③ `js/quiz-session.js` の `innerHTML` / `outerHTML` / `insertAdjacentHTML` 未使用検証を追記。
  5. `test/test-unit.mjs`：新設 4 モジュール（`[13] EigoQuizSession`, `[14] EigoEffectsUI`, `[15] EigoScreensUI`, `[16] EigoQuizUI`）の単体・回帰テスト群を常設追記。
- **削除（0 件）**：既存ファイルの削除は一切なし。
- **変更しないファイル**：`js/theme-init.js`, `js/storage.js`, `js/battle-stats.js`, `js/firebase-config.js`, `js/cloud-sync.js`, `js/ranking.js`, `js/grading.js`, `js/audio.js`, `js/battle-record-ui.js`, `js/cloud-sync-ui.js`, `data/*.js`, `styles.css`, `css/*.css`, `firestore.rules`, `manifest.webmanifest`, `scripts/*.mjs`, `test/test-e2e.py`。

### 詳細設計
#### 1. 全体アーキテクチャ・単方向依存 DAG・`index.html` 読み込み順
- ゼロビルド・`'use strict';` IIFE `(function (global) { ... })(window);` を採用し、全公開 API は `Object.freeze` なしのプレーンオブジェクトとして `window.*` へ公開する（既存 `EigoAudio` / `EigoCloudSyncUI` と同じくテスト時のスパイ差し替え性を維持）。
- **厳密な単方向依存（循環依存ゼロ）**：
  - 下位モジュールは `global.EigoStorage` / `global.EigoGrading` / `global.EigoBattleStats` / `global.EIGO_QUEST_*` 等の既ロード資産を動的ゲッター経由で参照し、上位モジュールや `js/app.js` の内部状態へは `init(options)` のフック経由でのみ通知する。
  - `screens-ui.js` と `quiz-ui.js` は互いに非依存とする（共通のプール抽出・セッション操作は `EigoQuizSession`、共通描画部品・演出は `EigoEffectsUI` を下位参照）。
  - `effects-ui.js` は `EigoQuizSession` の `normalizeDungeonStreak` / `BOSS_MAX_HP` を参照しつつローカルフォールバックを持つため、単体テストで `EigoQuizSession` 未ロード時にも独立動作する。
- **`index.html` `<script>` 読み込み順（すべて `./` 相対パス統一）**：
  ```html
  <script src="./js/battle-record-ui.js"></script>
  <script src="./js/cloud-sync-ui.js"></script>
  <script src="./js/quiz-session.js"></script>
  <script src="./js/effects-ui.js"></script>
  <script src="./js/screens-ui.js"></script>
  <script src="./js/quiz-ui.js"></script>
  <script src="./js/app.js"></script>
  ```
- **DOM 153 要素の完全 1 対 1 排他所有（重複 0・漏れ 0）**：
  現 `js/app.js` の `els` 144 要素＋動的 `setup-flag-level-0..3-btn/count` 8 要素＋`pwa-install-btn` 1 要素の計 153 要素を、`quiz-session.js`（7）・`effects-ui.js`（35）・`screens-ui.js`（58）・`quiz-ui.js`（43）・`app.js`（10）へ排他分割する。全モジュールは `collectElements()` / `ensureElements()` による遅延 DOM 解決と `listenersBound` による二重 `init()` リスナー重複登録防止、および任意・レガシー DOM を含む全要素の null ガードを必須とする。

#### 2. モジュール別 詳細 API・状態・DOM・フック契約 ＆ 関数分割

##### (1) `js/quiz-session.js`（`window.EigoQuizSession`・予想 560〜660 行）
- **管理 DOM（7 要素・`innerHTML` 等一切不使用）**：
  `#quiz-timer-wrap`, `#quiz-timer-text`, `#quiz-timer-fill`, `#autosave-banner`, `#autosave-banner-detail`, `#autosave-resume-btn`, `#autosave-discard-btn`
- **内部状態**：
  `els = null`, `listenersBound = false`, `questionTimerInterval = null`, `timerGen = 0`, `questionTimerState = { totalSec: 0, remainingMs: 0, lastTickAt: 0, lastWholeSec: -1, paused: false }`, `hooks`
- **`init(options)` フック契約**：
  - `getState()`：アプリ `state` 参照取得
  - `onTimerTimeout()`：時間切れ時コールバック（`app.js` → `QuizUI.submitAnswer(false, '', -1, { isTimeout: true })`）
  - `onTimerTickWarning(wholeSec)`：残り 3・2・1 秒切替時（`app.js` → `callAudio('playTimerTickSound')`）
  - `onResumeSession(restored)`：オートセーブ復元成功時の適用＆画面遷移（`app.js` → `handleResumeSession`）
  - `onDiscardAutosave()`：中断破棄時の後処理（`app.js` → `QuizUI.clearPendingDropTimers()`）
  - `onPublishRanking()`：完了済み／不整合掃除・破棄時の `BattleStats.finalizeCurrentRun('return')` 直後に呼出
  - `now?()`：任意クロック注入（未指定時は `Date.now`、決定論的タイマー単体テスト用）
- **公開 API 一覧**：

| 区分 | シンボル | 仕様・振る舞い |
|---|---|---|
| 定数 | `QUESTIONS_PER_SET`, `BOSS_MAX_HP` | `10`, `3` |
| 初期化 | `init(options)` | `collectElements()`・`hooks` 更新・`bindEvents()`（`listenersBound` で `#autosave-resume-btn` / `#autosave-discard-btn` を 1 回のみ登録）。 |
| 純粋ユーティリティ | `normalizeDungeonStreak(value)` / `sanitizeNonNegativeInt(value)` / `isBossQuestion(sess)` | 連戦数 `1〜999` 正規化、非負整数サニタイズ（`boolean` は `0`）、10 問目以降かつ `recordHistory !== false` 判定。 |
| プール抽出 | `getAllQuestions()` / `getEligibleInputModesForPattern(pattern, modes?)` / `getRawSelectedPool(state?)` / `getSelectedPool(state?)` / `getWeakQuestionsFromPool(pool)` | `state` 省略時は `hooks.getState()` を使用。3 段階フラグ絞り込み・和訳×選択式互換・苦手ソート（正答率昇順→直近不正解優先）を維持。 |
| セッション生成 | `createSession(customQuestions, overrideStudyMode, options)` / `appendNextBossQuestion(sess)` | `createSession` は純粋関数として `{ session, dungeonState, dungeonStreak, recordHistory, shouldStartNewRun }`（候補 0 時 `null`）を返す。`appendNextBossQuestion` はボス HP > 0 時に直近 5 問重複回避＋固定モード維持で次問を追加。 |
| タイマー | `getTimeLimitSeconds(q, inputMode)` / `formatTimerSeconds(sec)` / `startTimer(seconds)` / `stopTimer()` / `pauseTimer()` / `resumeTimer()` / `clampTimerLimit(newLimitSec)` / `getTimerState()` / `renderTimerUi()` | 30/60/60/180 秒、100ms 周期、`is-warning`（3 秒超〜10 秒以下）／`is-danger`（3 秒以下）。**`timerGen` 世代管理**で `stopTimer()`/`startTimer()` 後の遅延 tick を遮断。`resumeTimer()` は `if (!questionTimerState.paused)` かつ `view === 'quiz' && session && !session.answered && !pendingTownReturn` の条件を満たすときのみ `lastTickAt` 更新＆再開（`Escape` 連打によるタイマー停滞防止）。`clampTimerLimit()` は残り時間超過時のみ `totalSec` / `remainingMs` / `lastWholeSec` を更新し即時再描画。 |
| オートセーブ | `buildAutosavePayload(sess, appState)` / `saveAutosave(sess?)` / `restoreAutosaveSession(savedRun)` / `renderAutosaveBanner()` / `resumeFromAutosave()` / `discardAutosave()` | `v: 1` 全 19 フィールド維持。`resumeFromAutosave`（旧 107 行）を純粋復元 `restoreAutosaveSession`（~65 行）＋適用・不整合掃除の `resumeFromAutosave`（~35 行）へ分割。すべて `textContent` のみで描画。 |

##### (2) `js/effects-ui.js`（`window.EigoEffectsUI`・予想 680〜780 行）
- **管理 DOM（35 要素）**：
  - 敵ステージ（7）：`#quiz-enemy-stage`, `#quiz-enemy-badge`, `#quiz-enemy-name`, `#quiz-boss-hp-wrap`, `#quiz-boss-hp-bars`, `#quiz-boss-hp-text`, `#quiz-enemy-art`
  - 判定・カード演出・フラッシュ・ピンチ（7）：`#quiz-card`（`.is-boss-battle` / `.is-shaking` / `.is-correct-pop` のみ）, `#judge-overlay`, `#judge-mark`, `#judge-exp-badge`, `#rare-flash-overlay`, `#low-hp-vignette`, `#quiz-low-hp-badge`
  - ヒント・トースト（13）：`#hint-flash-popup`, `#hint-flash-sec`（任意）, `#hint-flash-body`, `#hint-flash-bar-fill`, `#drop-toast`, `#drop-toast-kicker`, `#drop-toast-icon`, `#drop-toast-name`, `#drop-toast-sub`, `#effect-toast`, `#levelup-toast`, `#levelup-toast-text`, `#levelup-toast-title`
  - オーバーレイ・ヘルプ（8）：`#boss-appear-overlay`, `#boss-appear-name`, `#revive-overlay`, `#revive-penalty-text`, `#revive-continue-btn`, `#help-open-btn`, `#help-modal`, `#help-close-btn`
- **内部状態**：
  `els = null`, `listenersBound = false`, `enemyRenderGen = 0`, 各演出タイマーハンドル＆世代カウンタ（`bossAppear`, `deleteHalf`, `hintFlash`, `judge`, `dropToast`, `rareFlash`, `effectToast`, `levelUp`）、`hintFlashInterval = null`、`hooks`
- **`init(options)` フック契約**：
  - `getState()`：アプリ `state` 参照（`syncLowHpEffect`, `getOrPickQuestionMonster`, `closeReviveOverlay` で参照）
  - `onCancelAutoSpeech()`：`showReviveOverlay()` 開始時の予約 TTS キャンセル
  - `onCallAudio(methodName, ...args)`：SE 再生（未指定時は `global.EigoAudio` へフォールバック）
  - `onReviveClosed()`：復活オーバーレイ閉鎖時の `pendingTownReturn` 解除・`session = null`・ドロップタイマー掃除・`updateRecordsBackButton()`・`switchView('setup')` 実行
- **公開 API 一覧**：

| 区分 | シンボル | 仕様・振る舞い |
|---|---|---|
| 初期化 | `init(options)` | `collectElements()`・`hooks` 更新・`bindEvents()`（`listenersBound` で `#help-open-btn` / `#help-close-btn` / `#help-modal` 背景クリック / `#revive-continue-btn` を 1 回のみ登録）。 |
| 共通描画部品 | `escapeHtml(str)` / `renderHeartsHtml(hp, maxHp)` / `renderHpInto(heartsEl, textEl, options?)` / `renderHistoryStripHtml(history)` / `getStatusLabel(status)` / `FLAG_COLOR_META` / `getFlagAriaLabel(level, isActive)` / `renderFlagGroupHtml(key)` | `renderHpInto` は `.is-low` を **`hp === 1` のみ** に付与（`#40` 統一）、`overrideHp: 0` で全空表示（`#38`）。`renderFlagGroupHtml` は全属性を `escapeHtml()` 経由。 |
| 敵・ボス | `BOSS_PROFILES` / `getBossProfile(sess)` / `getOrPickQuestionMonster(sess, isBoss)` / `renderBossHpBar(sess, isBoss)` / `renderEnemyStage(sess, isBoss)` / `playEnemyReaction(isCorrect, isBossHit)` | `renderEnemyStage` 冒頭で `#quiz-card.is-boss-battle` を切替え、`enemyRenderGen += 1` により WebP 読込失敗時の非同期 `img.onerror` による古い SVG 上書きを遮断。`retry` / `recordHistory === false` 時は非表示（`#31`）。`playEnemyReaction` で `is-hit` / `is-defeated` / `is-attacking` を再生。 |
| 演出・タイマー | `showEffectToast(message)` / `showDropToast(dropResult)` / `showLevelUpToast(fromLv, toLv, newTitle, titleChanged)` / `showGrimoireFlashPopup(hintText)` / `scheduleDeleteHalfReset(buttons, ms?)` / `clearQuestionItemTimers()` / `clearTransientQuizEffects()` / `triggerJudgeEffect(isCorrect, feedbackMeta)` / `showBossAppearOverlay(bossName)` | `triggerJudgeEffect`（旧 85 行）を `renderJudgeBadge`（~40 行）＋`triggerJudgeEffect`（~45 行）へ分割。全タイマーに世代ガードを付与し、画面離脱時の `clearTransientQuizEffects()` は問題内タイマー・`bossAppearOverlay`・`judgeOverlay` のみをクリア（`effectToast` / `dropToast` / `levelupToast` は遷移後も維持）。 |
| ピンチ・モーダル | `syncLowHpEffect()` / `isReviveOverlayOpen()` / `showReviveOverlay(penaltyRes, lostStreak, options?)` / `closeReviveOverlay()` / `openHelpModal()` / `closeHelpModal()` / `hasOpenOverlay()` / `handleEscapeKey()` | `syncLowHpEffect` は `state.view === 'quiz' && state.session` 時のみ有効（`none` / `warn` / `critical` / `ko`）。`showReviveOverlay(..., { focusContinue: true })` で `#revive-continue-btn` へフォーカス。`handleEscapeKey()` は非排他で `#help-modal`（表示中）→ `#revive-overlay`（**`!hidden` 時のみ**、KO 解説閲覧中は非発火）を閉鎖。 |

##### (3) `js/screens-ui.js`（`window.EigoScreensUI`・予想 700〜800 行）
- **管理 DOM（58 要素）**：
  - 共通（1）：`#nav-weak-badge`（任意）
  - 街画面（35）：`#theme-toggle-btn`, `#records-open-btn`, `#sample-data-notice`（任意）, `#mode-normal-btn`, `#mode-weak-btn`, `#setup-weak-count`, `#input-choice-btn`, `#input-typing-btn`, `#chapter-list`, `#chapters-select-all`, `#chapters-clear-all`, `#pattern-list`, `#patterns-select-all`, `#flag-filter-list`, `#flag-filter-select-all`, `#setup-flag-level-0..3-btn`（4）, `#setup-flag-level-0..3-count`（4）, `#setup-match-summary`, `#setup-match-hint`, `#start-quiz-btn`, `#setup-player-name`, `#setup-level-badge`, `#setup-level-title`, `#setup-total-exp`（任意）, `#setup-level-next`（任意）, `#setup-exp-fill`（任意）, `#setup-hp-hearts`, `#setup-hp-text`（任意）, `#setup-item-strip`（任意）
  - 結果画面（10）：`#result-ring`, `#result-percent`, `#result-heading`, `#result-subtitle`, `#result-exp-summary`, `#result-streak-preview`, `#result-retry-wrong-btn`, `#result-retry-same-btn`, `#result-back-setup-btn`, `#result-item-list`
  - 戦績タブ④（12）：`#records-reset-level-btn`, `#records-reset-btn`, `#stat-attempted`, `#stat-accuracy`, `#stat-weak`, `#stat-mastered`, `#filter-chapter`, `#filter-pattern`, `#filter-flag`, `#filter-status-group`, `#records-practice-weak-btn`, `#records-list`
- **内部状態**：`els = null`, `listenersBound = false`, `hooks`
- **`init(options)` フック契約**：
  - `getState()`, `onPersistSettings()`, `onSwitchView(viewName)`, `onStartQuiz(customQuestions?, overrideStudyMode?, options?)`, `onOpenRecordsFromSetup()`, `onUpdatePlayerNameForm()`, `onPublishRanking()`, `onDeleteRanking()`, `onAfterBattleRecordReset()`, `onCallAudio(methodName, ...args)`
- **公開 API ＆ 長大関数分割**：
  - 初期化：`init(options)`（`bindSetupEvents` / `bindResultEvents` / `bindRecordsEvents` を 1 回のみ登録）
  - 街画面：`updateGlobalWeakBadge()`, `updateThemeButton()`, `renderSetupItemStrip()`, `renderLevelCard()`, `renderSetupView()`（旧 156 行 → `renderSetupModeAndInputButtons` / `renderChapterCards` / `renderPatternCards` / `renderFlagFilterCards` / `renderLaunchSummary` / `renderSetupView`、各 20〜55 行）
  - 結果画面：`renderResultView(options)`（旧 98 行 → `renderResultSummary` / `renderResultItemList` / `renderResultView`、各 30〜50 行）。実行順 **`Storage.clearAutosave()` → `hooks.onSwitchView('result')` → `!sess.clearRecorded` ガード付き `BattleStats.recordFloorClear` → `if (options && options.playBgm) callAudio('scheduleClearBgm', percent === 100)`** を厳守し、結果画面フラグ切替再描画（`renderResultView()`）時の BGM 二重再生／誤停止・戦績二重計上を防止。
  - 戦績タブ④：`populateRecordsFilters()`, `matchesRecordsFilter(q, stats, flagLevel)`, `renderRecordsView()`（旧 81 行 → `renderRecordsStats` / `renderRecordsListItems` / `renderRecordsView`、各 30〜40 行）。攻略中（`state.recordsReturnView === 'quiz'`）の苦手復習・戦績リセット・成績リセットを UI・ハンドラ双方で防御。

##### (4) `js/quiz-ui.js`（`window.EigoQuizUI`・予想 740〜840 行）
- **管理 DOM（43 要素）**：
  - 上部＆ステータスバー（12）：`#quiz-quit-btn`（任意）, `#quiz-dungeon-pill`, `#quiz-records-btn`, `#quiz-counter`, `#quiz-mode-pill`（任意）, `#quiz-progress-fill`, `#quiz-level-badge`, `#quiz-player-name`, `#quiz-level-title`, `#quiz-active-buffs`, `#quiz-hp-hearts`, `#quiz-hp-text`（任意）
  - アイテム（4）：`#quiz-item-toggle-btn`, `#quiz-item-total-badge`, `#quiz-item-dropdown`, `#quiz-item-groups`
  - 問題＆解答欄（16）：`#quiz-chapter-tag`, `#quiz-pattern-tag`（任意）, `#quiz-pos-tag`, `#quiz-flag-group`, `#quiz-flag-btn-1`, `#quiz-flag-btn-2`, `#quiz-flag-btn-3`, `#quiz-history-strip`, `#quiz-instruction`（任意）, `#quiz-prompt`, `#quiz-speak-prompt-btn`, `#quiz-choices-area`, `#quiz-typing-form`, `#quiz-typing-input`, `#quiz-typing-submit`, `#quiz-skip-btn`（任意）
  - フィードバック（11）：`#quiz-feedback-panel`, `#feedback-badge`, `#feedback-speak-btn`, `#feedback-your-answer-row`, `#feedback-your-answer`, `#feedback-correct-answer`, `#feedback-alt-row`, `#feedback-alt-answers`, `#feedback-note`, `#feedback-override-btn`, `#quiz-next-btn`
- **内部状態**：`els = null`, `listenersBound = false`, `pendingDropTimers = new Set()`, `hooks`
- **`init(options)` フック契約**：
  - `getState()`, `onSwitchView(viewName)`, `onShowResult(options)`, `onOpenRecordsFromQuiz()`, `onCancelAutoSpeech()`, `onScheduleAutoSpeech(text)`, `onCallAudio(methodName, ...args)`, `onPublishRanking()`, `hasBlockingModal()`
- **公開 API ＆ 長大関数分割**：
  - 初期化：`init(options)`（`bindQuizClickEvents` / `bindQuizKeyboardEvents` を 1 回のみ登録）
  - 描画：`renderQuizStatusBar()`, `updateQuizFlagButtons(key)`, `updateQuizRecordsButton()`, `renderChoiceLabelHtml(choiceText, segments)`, `renderChoiceButtons(q, sess)`, `renderCurrentQuestion()`（旧 122 行 → `renderQuestionHeaderAndMeta` / `renderQuestionInputArea` / `renderCurrentQuestion`、各 25〜45 行）、`syncAfterCloudReload()`
  - アイテム＆バフ：`canUseItemNow(def, sess)`, `closeItemDropdown(options)`, `toggleItemDropdown()`, `isItemDropdownClosed()`, `renderQuizItemDeck()`, `useBattleItem(itemId)`（旧 145 行 → `applyDeleteHalfItem` / `applySpellRewriteItem` / `applyDarkWarpItem` / `useBattleItem`、各 20〜50 行）, `advanceBuffsAfterQuestion()`, `prepareLeaveForRecords()`, `clearPendingDropTimers()`
  - 解答＆進行：`submitAnswer(isCorrect, userAnswer, chosenIndex, submitOpts)`（旧 268 行 → `resolveCorrectOutcome` / `resolveWrongOutcome` / `lockQuestionInputs` / `renderAnswerFeedback` / `submitAnswer`、各 25〜65 行。`lockQuestionInputs` と `renderAnswerFeedback` は `applyDarkWarpItem` と共有）, `handleOverrideCorrect()`, `advanceQuiz()`
  - **遅延アイテムドロップタイマー管理**：320ms 後のドロップ演出を `scheduleDropFeedback(dropResult, targetSess)` で `pendingDropTimers` に登録し、発火時に `pendingDropTimers.delete(id)` と **セッション一致ガード（`if (!st || st.session !== targetSess) return;`）** を行う。同一セッション内の次問／結果画面遷移では通知を維持し、`renderQuizItemDeck()` は `st.view === 'quiz'` 時のみ再描画。新規開始・中断再開・破棄・戦績リセット・復活帰還時には `clearPendingDropTimers()` で全件クリアする。

##### (5) `js/app.js`（司令塔・予想 430〜520 行）
- **管理 DOM（10 要素）**：
  `#nav-brand-link`（任意）, `#nav-tab-setup`（任意）, `#nav-tab-records`（任意）, `#view-setup`, `#view-quiz`, `#view-result`, `#view-records`, `#records-back-setup-btn`, `#quiz-sound-btn`, `#pwa-install-btn`（任意）
- **責務・主要関数（全関数 50〜80 行以内）**：
  - `state` 所有（全フィールド不変）・初期設定読込・`persistSettings()`
  - 動的ディスパッチャ：`callAudio`, `callCloudSyncUI`, `callQuizSession`, `callEffectsUI`, `callScreensUI`, `callQuizUI`, `invokeRankingFallback`, `publishOwnRankingSafe`, `deleteOwnRankingSafe`
  - 音声ブリッジ：`cancelScheduledAutoSpeech`, `scheduleAutoSpeechAfterSe`（`speechGen` 世代ガード付き 480ms フォールバック）, `callAudio('configure', ...)`, `updateSoundButton`, 音声ボタン＆`AudioContext` 事前アンロック
  - 画面遷移＆セッション司令塔：`updateRecordsBackButton`, `openRecordsFromQuiz`, `openRecordsFromSetup`, `returnFromRecords`（復帰時 `renderCurrentQuestion()` 非再実行・3 条件一致時のみ `resumeTimer()`）, `switchView`（非 quiz 時 `cancelScheduledAutoSpeech()`＋`clearTransientQuizEffects()`＋`pauseTimer`/`stopTimer`、非 result 時 `stopClearBgm`）, `startQuizSession`, `handleResumeSession`, `handleReviveClosed`, `reloadStateFromStorage`（端末ローカル専用 `soundEnabled`/`theme` 保護）
  - グローバル `Escape` 統合（非排他：`callEffectsUI('handleEscapeKey')` → `callCloudSyncUI('handleEscapeKey')`）、`Theme.subscribe`、PWA（SW `./sw.js` 登録・`beforeinstallprompt`/`appinstalled`）
  - **起動初期化シーケンス（順序厳守）**：
    1. `callQuizSession('init', ...)` → `callEffectsUI('init', ...)` → `callScreensUI('init', ...)` → `callQuizUI('init', ...)`
    2. `BattleRecordUI.init({ onRenderQuestionsTab: () => callScreensUI('renderRecordsView'), renderHeartsHtml: global.EigoEffectsUI && typeof global.EigoEffectsUI.renderHeartsHtml === 'function' ? global.EigoEffectsUI.renderHeartsHtml : undefined })`
    3. `BattleStats` 起動時未確定ラン掃除＆称号同期
    4. `updateSoundButton()`, `callScreensUI('updateThemeButton')`, `callScreensUI('renderSetupView')`, `callScreensUI('updateGlobalWeakBadge')`
    5. `callCloudSyncUI('init', { onDataApplied: reloadStateFromStorage, onRenderLevelCard: () => callScreensUI('renderLevelCard'), onShowToast: (msg) => callEffectsUI('showEffectToast', msg) })`

#### 3. 重要エッジケース対策の明文化
1. **非同期・タイマーコールバックの古いセッション／画面遷移後干渉防止（Task #42 QA 教訓の水平展開）**：
   - `quiz-session.js`：`timerGen` による遅延 tick／タイムアウト遮断、`resumeTimer()` の `!paused` 早期 return による `Escape` 連打時タイマー停滞防止。
   - `effects-ui.js`：`enemyRenderGen` によるボス WebP 読込失敗 `img.onerror` の遅延上書き遮断、全演出タイマーの世代管理＋`clearTransientQuizEffects()`。
   - `quiz-ui.js`：`pendingDropTimers` Set＋`targetSess` セッション参照一致ガード＋`clearPendingDropTimers()`。
   - `app.js`：`fallbackSpeechTimer` の `speechGen` 世代管理。
2. **KO 解説閲覧保護（#38）＆ ピンチ演出（#40）**：
   - HP 0 到達時は `resolveWrongOutcome()` で EXP -300・連戦リセット・オートセーブクリア・敗北記録・HP 10 保存を即時確定し、`state.pendingTownReturn = true` とする。解説閲覧中は視覚ハート `0/10`（鼓動 `.is-low` なし）・ビネット `ko`（`⚠️ 力尽き…`・静的）・アイテム全種＆戦績ボタン＆自己採点＆オートセーブ再保存をすべてブロックしつつ、3 段階フラグ操作のみ有効維持。`Escape` は `#revive-overlay` が `hidden` の間 `closeReviveOverlay()` を一切呼ばない。
3. **攻略中戦績遷移＆復帰（#37）**：
   - `openRecordsFromQuiz()` で `QuizUI.prepareLeaveForRecords()`（`skipResume: true` でドロップダウン閉鎖・問題内タイマー解除・`.is-flash-eliminated` 除去）→ `QuizSession.pauseTimer()` → `switchView('records')`。
   - `returnFromRecords()` で `switchView('quiz')` のみ行い `renderCurrentQuestion()` は再実行せず、`!sess.answered && !state.pendingTownReturn && QuizUI.isItemDropdownClosed()` の 3 条件がすべて真の場合のみ `QuizSession.resumeTimer()` する。
4. **文章 4 択差分下線（#36）・3 段階フラグ（#39）・ボス HP 3 報酬（#32）・クリア BGM（#20/#41）**：
   - `sess.currentChoices` プレーン文字列維持・文章のみ `computeChoiceDiffSegments`（`spell_rewrite` 変換時含む）・`delete_half` 中は DOM 再描画せず下線固定維持。
   - ボス 1〜2 撃目は `bossAccumulatedExp` に保留し `Storage.addExp` / `rollItemDrop` を行わず、3 撃目（HP 0）時のみ合計×2 倍一括加算＆ドロップ 1 回抽選。
   - クリア BGM は `renderResultView({ playBgm: true })` のみでスケジュールし、フラグ切替再描画では二重再生・停止を行わず、`sess.clearRecorded` で戦績二重計上を防止。
5. **`Escape` / `Enter` キーボード優先順位**：
   - `Escape`（非排他）：`QuizUI` の `closeItemDropdown()`（KO 中・非 quiz 画面ではタイマー非再開）＋ `app.js` の `EffectsUI.handleEscapeKey()`（ヘルプ→表示中のみ復活オーバーレイ）→ `CloudSyncUI.handleEscapeKey()`。
   - `Enter`（回答後）：`EffectsUI.hasOpenOverlay() || hooks.hasBlockingModal()` またはインタラクティブ要素（`button, a, input, select, textarea`）フォーカス中は `advanceQuiz()` を抑止。

#### 4. `localStorage` / Firebase 互換性・UI / アクセシビリティ・音声・`sw.js` 更新方針
- **`localStorage` / Cloud Firestore 互換性**：全 11 キー・`v: 1` オートセーブスキーマ・Firestore 構造・`firestore.rules`・端末ローカル設定隔離（`soundEnabled`, `theme`）・既存 `window.*` API に変更なし（後方互換 100%）。
- **UI / レスポンシブ / アクセシビリティ / 音声**：HTML DOM ID・クラス・`aria-*` 属性・CSS・ライト／ダーク配色・印刷スタイル・Web Audio / 480ms TTS 競合回避に変更なし。
- **`sw.js` キャッシュ更新方針**：`PRECACHE_ASSETS` の `'./js/cloud-sync-ui.js'` 直後に以下 4 件を追加し、`CACHE_NAME` を `'eigo-quest-v32'` → `'eigo-quest-v33'` へバンプする（`node scripts/bump-sw.mjs --check` で主要 JS 全件登録・実在確認）。
  - `'./js/quiz-session.js'`
  - `'./js/effects-ui.js'`
  - `'./js/screens-ui.js'`
  - `'./js/quiz-ui.js'`

### 実装ステップ
1. **リファクタリング前（Before）ベースライン確認**：`node test/check-all.mjs` を実行し、着手前の静的・単体・Playwright E2E 全件 PASS を確認する。
2. **下位独立モジュール 2 本の新設**：
   - `js/quiz-session.js`（`window.EigoQuizSession`、`innerHTML` ゼロ、世代管理タイマー、純粋 `createSession` / `restoreAutosaveSession`）を実装する。
   - `js/effects-ui.js`（`window.EigoEffectsUI`、共通描画部品、敵／ボスステージ `enemyRenderGen` 保護、全演出・ピンチ・オーバーレイ・ヘルプ）を実装する。
3. **画面 UI モジュール 2 本の新設**：
   - `js/screens-ui.js`（`window.EigoScreensUI`、街／結果／戦績タブ④描画＆イベント、各 50〜80 行以内関数分割）を実装する。
   - `js/quiz-ui.js`（`window.EigoQuizUI`、クイズ描画・8 種アイテム・解答判定・KO 解説保護・ボス HP 3・`pendingDropTimers` 管理、各 50〜80 行以内関数分割）を実装する。
4. **回帰テストの先行追記 ＆ 単体確認**：
   - `test/test-unit.mjs` へ新設 4 モジュール（`[13]〜[16]`）の単体・回帰テストを追記し、`node test/test-unit.mjs` で全件 PASS を確認する。
   - `test/check-static.mjs` へ 4 モジュールの読み込み順・`sw.js` プリキャッシュ登録・`js/quiz-session.js` の `innerHTML` 未使用チェックを追記する。
5. **`index.html`・`js/app.js`・`sw.js` の統合更新**：
   - `index.html` に 4 つの `<script src="./js/...">` を `./js/cloud-sync-ui.js` と `./js/app.js` の間へ依存順に追加する。
   - `js/app.js` を司令塔（約 430〜520 行）へスリム化し、全モジュールを `init(hooks)` で接続する。
   - `sw.js` の `PRECACHE_ASSETS` へ 4 ファイルを追加し、`CACHE_NAME` を `'eigo-quest-v32'` → `'eigo-quest-v33'` へバンプする。
6. **リファクタリング後（After）全検証**：
   - `node test/check-all.mjs`（静的・単体・Playwright E2E 全件 PASS）
   - `node scripts/bump-sw.mjs --check`（主要 JS 全登録・実在・バンプ予定確認）
   - `node scripts/check-release.mjs`（秘密情報 0・不要ファイル 0・削除 0・`eigo-quest-v32 -> eigo-quest-v33` 確認）
   - 各ファイル行数（全 5 ファイル 500〜1,000 行以内、各関数 50〜80 行以内目安）を確認して完了する。

### 検証計画
- **コードレビュー重点観点（`qa-agent` Step 4 入口）**：
  1. **バグ・エッジケース**：タイマー世代ガード・`resumeTimer()` の `!paused` ガード・`clampTimerLimit`・`enemyRenderGen` による遅延 `img.onerror` 遮断・`pendingDropTimers` のセッション一致ガード・KO 解説保護（`#38`）・攻略中戦績遷移＆復帰時 `renderCurrentQuestion()` 非再実行（`#37`）・結果画面フラグ切替時 BGM 非二重再生＆`clearRecorded` 非二重計上・二重 `init()` リスナー非重複・未ロード／任意 DOM null ガード。
  2. **セキュリティ・プライバシー**：`js/quiz-session.js` の `innerHTML` 等完全不使用（`textContent` のみ）、`effects-ui.js` / `screens-ui.js` / `quiz-ui.js` の動的文字列への `textContent` / `escapeHtml()` 徹底（静的 SVG 定義除く）、`eval()`・文字列タイマー・インラインイベントハンドラ禁止、個人情報非収集。
  3. **規約・アーキテクチャ準拠**：ゼロビルド・IIFE＋`window.*`・`./` 相対パス統一・循環依存ゼロの単方向 DAG・全 5 ファイル 1,000 行以内（目安 500〜1,000 行）および長大関数 8 本の 50〜80 行以内分割・`sw.js` プリキャッシュ 4 件追加＆`v32 → v33` バンプ。
  4. **UI/UX・レスポンシブ・音声**：375px / 768px / 1280px で横スクロールなし・ライト／ダーク両対応・`#36` 文章差分下線・`#39` 3 段階フラグ・`#40` ピンチ演出・480ms SE 後 TTS 競合回避・`Escape` / `Enter` 優先順位。
  5. **Plan・スコープ整合**：仕様・文言・見た目・データ形式の無断変更 0 件、ファイル削除 0 件、不要ログ 0 件。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS（新設 4 ファイル＋`js/app.js`＋`sw.js` 含む）の `node --check` PASS、禁止パターン 0 件、`js/quiz-session.js` の `innerHTML` / `outerHTML` / `insertAdjacentHTML` 未使用。
  - `index.html` 必須 DOM ID 維持・`cloud-sync-ui.js` → `quiz-session.js` → `effects-ui.js` → `screens-ui.js` → `quiz-ui.js` → `app.js` の読み込み順・`./` 相対パス統一。
  - `sw.js` `PRECACHE_ASSETS` に 4 ファイル登録・全 28 件 `./` 実在・同一オリジン制限・`CACHE_NAME = 'eigo-quest-v33'`。
- **ロジック単体検証（`node test/test-unit.mjs` へ常設追記）**：
  - **`[13] EigoQuizSession`**：純粋ユーティリティ・3 段階フラグ絞り込み＆苦手ソート・`createSession` / `appendNextBossQuestion`・タイマー一時停止／再開／`!paused` 連打保護／クランプ／世代キャンセル／タイムアウト・オートセーブ `v:1` 生成／復元／異常値サニタイズ／不整合掃除／完了済み掃除／破棄・二重 `init()` ガード・XSS `textContent` 徹底（`innerHTML` 呼出 0 件）。
  - **`[14] EigoEffectsUI`**：`escapeHtml`・`renderHeartsHtml` / `renderHpInto`（`hp === 1` のみ `.is-low`、`overrideHp: 0`）・`renderFlagGroupHtml` XSS 防御・`renderEnemyStage`（雑魚/ボス/`retry` 非表示/遅延 `img.onerror` 世代遮断）・判定／ドロップ／レベルアップ／ヒント／デリートハーフ／`clearTransientQuizEffects`・`syncLowHpEffect` 4 段階・`hasOpenOverlay` / `handleEscapeKey`（KO 解説中非誤発火・表示中のみ閉鎖）・二重 `init()` ガード。
  - **`[15] EigoScreensUI`**：街画面フラグ 4 カード件数＆全 OFF 出発無効化・テーマ切替・結果画面 `playBgm: true` と引数なし再描画の BGM／`clearRecorded` 二重発火防止・街帰還 HP 回復分岐・戦績タブ④ `matchesRecordsFilter` 6 択統一・攻略中リセット／苦手復習ブロック・戦績リセット（`onDeleteRanking` 呼出）vs 成績リセット（非呼出）・二重 `init()` ガード・XSS 防御。
  - **`[16] EigoQuizUI`**：文章 4 択差分下線（単語除外・`sess.currentChoices` プレーン文字列維持・XSS エスケープ）・全 8 種アイテム使用可否＆効果（`delete_half` / `spell_rewrite` クランプ＆下線 / `dark_warp` ノーダメージ記録なし＋ボス継続）・バフ最低 2 問継続＋70% 抽選・ボス HP 3 報酬保留＆3 撃目撃破時×2 一括加算＆遅延ドロップタイマー世代／セッション遮断・KO 解説保護（EXP -300・視覚 HP 0・自己採点／戦績／アイテム無効・フラグ有効・`advanceQuiz` で復活オーバーレイ表示）・`Enter` モーダル／フォーカス抑止・二重 `init()` ガード。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` ＆ 一括 `node test/check-all.mjs`）**：
  - Before / After で `node test/check-all.mjs` 全件 PASS（既存 26 E2E 全件：セットアップ・ヘルプ・主人公名・クイズ・アイテム・レスポンシブ 375px/768px/1280px・ボス WebP 実描画・XSS ペイロード・#32 ボス HP 3 報酬＆中断再開＆異常値サニタイズ・#19 戦績 4 タブ・#33/#34 クラウド同期＆ランキング・#35 ダークモード・#36 文章差分下線・#37 攻略中戦績遷移・#38 KO 解説＆`Escape` 保護・#39 3 段階フラグ・#40 ピンチ演出、`pageerror` 0 件、許可外外部通信 0 件）。
- **セキュリティ・リリース前チェック**：
  - `node scripts/bump-sw.mjs --check`（PASS・主要アプリファイル全件登録済み）
  - `node scripts/check-release.mjs`（PASS・秘密情報 0・不要ファイル 0・削除 0・`eigo-quest-v32 -> eigo-quest-v33` バンプ確認）
- **回帰テスト追記**：上記 `test/check-static.mjs` および `test/test-unit.mjs` へ常設追記する（`scripts/` 本体の変更は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・補強した点**：
  1. **全 3,288 行・153 DOM 要素の完全照合（重複 0・漏れ 0）**：`js/app.js` 全行を精査し、`els` 144 要素＋動的 `setup-flag-level-0..3-btn/count` 8 要素＋`pwa-install-btn` 1 要素の計 153 要素を 5 ファイル（`quiz-session.js`: 7 / `effects-ui.js`: 35 / `screens-ui.js`: 58 / `quiz-ui.js`: 43 / `app.js`: 10）へ排他配置した。Step 1 仕様で境界が暗黙的だった `#quiz-card`（`effects-ui.js` 単独所有・`renderEnemyStage` 冒頭で `.is-boss-battle` 制御）、`#records-back-setup-btn`（`app.js` 単独所有）、`#revive-overlay` / `#revive-continue-btn`（`effects-ui.js` 単独所有・`isReviveOverlayOpen()` / `showReviveOverlay(..., { focusContinue: true })` 経由）を明確化し、DOM 跨ぎ参照を完全に排除した。
  2. **非同期・タイマーレース対策の体系化（Task #42 QA 教訓の水平展開）**：① `quiz-session.js` の `timerGen` 世代管理＋`resumeTimer()` の `!paused` ガード（`Escape` 連打による `lastTickAt` リセット停滞防止）、② `effects-ui.js` の `enemyRenderGen` による遅延 WebP `img.onerror` 上書き遮断＋全演出タイマー世代管理＋`clearTransientQuizEffects()`、③ `quiz-ui.js` の 320ms 遅延アイテムドロップ演出に対する `pendingDropTimers` Set＋`targetSess` セッション一致ガード＋`clearPendingDropTimers()`、④ `app.js` の `fallbackSpeechTimer` `speechGen` 世代管理を設計へ明記した。
  3. **結果画面 BGM・戦績二重計上防止の順序検証**：`renderResultView(options)` 内で `hooks.onSwitchView('result')` を `scheduleClearBgm` より先に実行することで、`EigoAudio` の `canPlayClearBgm: () => state.view === 'result'` と `switchView` の `if (viewName !== 'result') stopClearBgm()` が既存と 100% 同一に噛み合い、結果画面フラグ切替再描画時の BGM 非二重再生・非誤停止および `sess.clearRecorded` 二重計上防止が成立することを確認した。
  4. **`BattleRecordUI.init({ renderHeartsHtml })` の未ロードフォールバック**：`global.EigoEffectsUI.renderHeartsHtml` 存在時のみ渡し、未ロード時は `BattleRecordUI` 内蔵の `defaultRenderHeartsHtml` へ安全フォールバックする契約とした。
  5. **長大関数 8 本の整理と重複共通化**：`submitAnswer`（268 行）と `useBattleItem`（145 行、`dark_warp` 含む）の間で重複していた入力ロックとフィードバック描画を `lockQuestionInputs` / `renderAnswerFeedback` として共通化し、長大関数 8 本すべてを 50〜80 行以内へ収める分割設計を確定した。
  6. **承認・停止条件確認**：`/tasklist-auto 41-45` 起動により Step 2 承認は事前付与済み。既存ファイル削除 0 件・ルール変更なし・破壊的互換変更なし・セキュリティ懸念なし・仕様矛盾なしを確認したため、ステータスを `【計画済み】` へ更新し Step 3（実装）へ進める状態とした。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **レビュー指摘**：Critical: **0 件** / Major: **0 件** / Minor: **3 件**（一発合格）
  - **Minor #1**：`js/quiz-ui.js` が 1,211 行（目安 1,000 行を +211 行超過）。ただし全関数 80 行以内（最大 73 行）を厳守しており、無理な圧縮や承認済み 4+1 構成からの逸脱を避けるため現行構成で合格（将来のアイテム機能拡張時に別タスクとして分離検討）。
  - **Minor #2**：`js/app.js` `scheduleAutoSpeechAfterSe()` でテスト環境限定の `EigoAudio` 事後注入時に旧 `fallbackSpeechTimer` を明示クリアするとさらに堅牢（本番ブラウザではロード状態固定のため影響なし）。
  - **Minor #3**：作業ツリー上の既存未追跡ディレクトリ（`.agents/`, `test/__pycache__/`）を Step 5 コミット時に混入させないよう明示 `git add` を徹底すること。
- **`code-agent` 差し戻し・対応内容・未採用 Minor の理由**：差し戻し 0 回（初回一発合格）。上記 Minor 3 件はいずれも実害なし・スコープ外／運用注意のため現行実装のまま Step 5 へ進行。
- **人へ判断を仰いだ論点**：なし（`/tasklist-auto 41-45` の停止条件該当なし）。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**50 PASS / 0 FAIL**（1.33s／全 JS 構文 OK・読み込み順 OK・`sw.js` 4 モジュール登録・`quiz-session.js` HTML 直接挿入 0 件）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**62 PASS / 0 FAIL**（1.36s／新設 `[13]〜[16]` 8 テスト群含む）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 138 PASS / 0 FAIL、87.81s）**（E2E **26 PASS / 0 FAIL** 初回一発 PASS、`pageerror` 0 件・許可外外部通信 0 件）
- **独自 QA エッジケース検証**：
  - Node VM 統合テスト：**4 PASS / 0 FAIL**（任意 DOM 欠損時フル遷移、`fallbackSpeechTimer` `speechGen` 遮断、`reloadStateFromStorage` 端末ローカル保護、完了済みオートセーブ再開＋クリア BGM）
  - 実ブラウザ Playwright テスト：**4 PASS / 0 FAIL（0 pageerrors）**（`Escape` 6 連打タイマー非停滞、`spell_rewrite` 180s→60s クランプ、`dark_warp` 中立フィードバック、`delete_half` 直後の攻略中戦績遷移・非再描画復帰＆タイマー再開）
- **セキュリティ・リリース前チェック**：
  - `node scripts/bump-sw.mjs --check`：**3 PASS / 0 FAIL**（`eigo-quest-v33`、`PRECACHE_ASSETS` 全 28 件 `./` 実在・主要 23 ファイル全登録済み）
  - `node scripts/check-release.mjs`：**4 PASS / 0 WARN / 0 FAIL**（秘密情報 0 件・不要ファイル 0 件・削除 0 件・`eigo-quest-v32 → eigo-quest-v33` バンプ確認）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- Task #42 QA で検出された非同期レース教訓を Step 2 設計段階から水平展開（`timerGen`＋`!paused`・`enemyRenderGen`・`pendingDropTimers + targetSess`・`speechGen`・153 DOM 排他所有）したことで、3,288 行の大規模分割にもかかわらず独立 QA で Critical / Major ゼロの一発合格を達成した。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：
  - 新設：`js/quiz-session.js`（753 行、最大関数 69 行、`innerHTML` 0 件）、`js/effects-ui.js`（908 行、最大関数 57 行）、`js/screens-ui.js`（999 行、最大関数 77 行）、`js/quiz-ui.js`（1,211 行、最大関数 73 行）、`docs/tasks/43-refactor-app-modules.md`
  - 更新：`js/app.js`（3,288 行 → **576 行、-2,712 行、最大関数 56 行**）、`index.html`（4 スクリプト追加）、`sw.js`（`eigo-quest-v32 → eigo-quest-v33`・`PRECACHE_ASSETS` 4 件追加）、`test/check-static.mjs`、`test/test-unit.mjs`、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/46
- **備考**: 完全な振る舞い不変・後方互換 100%・全 5 ファイル 80 行超関数ゼロ・153 DOM 要素完全排他所有・ファイル削除 0 件。

