# Task #42: リファクタリング：`js/app.js` からクラウド同期・ランキング・名前変更モーダル UI を `js/cloud-sync-ui.js` へ分離

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 肥大化した `js/app.js`（現在 3,804 行）から、**クラウド同期コントロール UI・各種モーダル UI（競合解決／同期設定／重複時名前変更）・主人公名初回設定フォーム（クラウド一意予約／オフライン制御連動）・公開ランキング安全呼出連携** を独立 UI モジュール `js/cloud-sync-ui.js`（公開オブジェクト `window.EigoCloudSyncUI`）へ分離し、保守性・見通し・単体テスト性を高める。
- **完全な振る舞い不変（Pure Refactoring）**：機能追加・仕様変更・文言変更・見た目変更は一切行わず、以下すべての既存挙動を 100% 維持する。
  1. **クラウド同期バー（`#cloud-sync-controls`）＆ Google ログイン／状態バッジ**：
     - `EigoCloudSync` 未設定／`disabled` 時は `#cloud-sync-controls` を非表示にし、同期設定モーダルを閉じ、主人公名フォーム状態を更新する。
     - 状態バッジ（`#cloud-sync-status`）のクラス（`is-synced` / `is-syncing` / `is-offline` / `is-error`）と表示文言（`☁️ 同期済み` / `⏳ ${message || '同期中…'}` / `⚠️ オフライン保存中` / `⚠️ ${message || '同期エラー'}` / `💾 この端末のみ`）を完全維持。
     - `#cloud-auth-btn`：`signing_in` 中は `disabled = true`、ログイン中は `hidden = true`、未ログイン時は `☁️ Googleログイン`・`aria-label="Googleログインでクラウド同期"`・クリックで `CloudSync.signInWithGoogle()` 実行。
     - `#cloud-sync-settings-btn`：ログイン中のみ表示し、クリックで `#cloud-sync-settings-modal` を開く。
  2. **データ競合解決モーダル（`#cloud-conflict-modal`）**：
     - `CloudSync` の `onConflict` コールバックで表示し、クラウド／ローカル双方のサマリー（`主人公：…` / `Lv.…（… EXP）` / `学習記録：…問` / `中断データ：あり/なし`）を `textContent` で描画。
     - 3 ボタン（`#cloud-use-cloud-btn` / `#cloud-use-local-btn` / `#cloud-conflict-cancel-btn`）でモーダルを閉じて対応コールバック（`useCloud` / `useLocal` / `cancel`）を実行する。バックドロップクリックでは閉じない既存仕様を維持。
  3. **クラウド同期設定モーダル（`#cloud-sync-settings-modal`）**：
     - 開閉時およびオンライン／オフライン切替・状態変化・データ適用時に状態表示（`ON（常時）` / `ON（常時・オフライン待機中）`）およびランキング参加状況（名前設定済み：`参加中（強制）`／未設定：`主人公名を設定すると自動参加`）を更新。
     - 手動保存（`#cloud-sync-manual-push-btn` → `CloudSync.manualPush()`）・手動読込（`#cloud-sync-manual-pull-btn` → `CloudSync.manualPull()`）のボタン二重押し抑止・進行中／成功／オフライン／クラウド空／エラーのフィードバック表示（`#cloud-sync-settings-feedback`、`is-error` クラス制御含む）を維持。
     - ログアウト（`#cloud-sync-logout-btn`）の確認ダイアログ → モーダル閉鎖 → `CloudSync.signOut()` を維持。
     - `✕ 閉じる` ボタン・バックドロップクリック・`Escape` キー・未ログイン遷移時・重複リネームモーダル表示時に確実に閉じる。
  4. **主人公名重複時の例外変更モーダル（`#player-name-rename-modal`）**：
     - `CloudSync` の `onNameDuplicate` 発生時に同期設定モーダルを閉じてから開き、現在の重複名（`#player-name-rename-current`）を表示、入力欄クリア＆フォーカス。
     - フォーム送信時に `Storage.validatePlayerName()` で検証 → 送信ボタン無効化 → `dup.rename(validated.name)` 実行 → 成功時はモーダル閉鎖・レベルカード再描画（コールバック）・トースト表示（`🧙 主人公名を「${res.name}」に変更して同期しました！`）、失敗時はボタン復帰・詳細エラー文言（`taken` / `offline` / `invalid` / `web_crypto_unavailable` / 汎用）表示・入力欄フォーカスを維持。
     - キャンセルボタン（`#player-name-rename-cancel-btn`）でモーダルを閉じ `dup.cancel()`（ログアウト）を実行。バックドロップクリックでは閉じない既存仕様を維持。
  5. **主人公名初回設定フォーム（`#player-name-setup-form`）＆オフライン制御・`online`/`offline` 追従**：
     - 名前設定済み時はフォーム非表示・エラークリア。
     - 未設定時はログイン／オフライン状態に応じて制御：
       - **ログイン中＋オフライン**：決定ボタン無効化（`disabled = true`）、サブラベルに `通信できる場所で名前を設定してください。`（`.is-offline-warning`）表示。
       - **未ログイン（ゲスト）**：決定ボタン有効、サブラベルに `※未ログインで設定した名前は、後からGoogleログインした際に他の冒険者と重複していた場合のみ変更が必要になります。` 表示。
       - **ログイン中＋オンライン**：決定ボタン有効、サブラベル非表示。
     - `window` の `online` / `offline` イベント発火時に即座にフォーム状態および開いている同期設定モーダルを再描画。
     - 送信フロー：入力検証 → ログイン中オフラインガード → ログイン有無別の確認ダイアログ（ランキング表示・個人情報禁止・変更不可の注意文）→ ゲスト時は `Storage.setPlayerName()` のみ／ログイン時はボタン無効化 → `CloudSync.reservePlayerName()` → `Storage.setPlayerName()` → レベルカード再描画＆誕生トースト → `CloudSync.pushNow()` 成功後に `publishOwnRanking()` 実行 → `.finally()` でフォーム状態復帰。
  6. **公開ランキング連携（強制更新・登録・戦績リセット時削除）**：
     - 連戦終了（街帰還・HP 0 敗北・オートセーブ掃除／破棄・起動時進行中ラン確定）およびログイン中名前設定完了時の公開ランキング登録（`EigoRanking.publishOwnRanking()` 安全呼出）を維持。
     - 「戦績をリセット」（`#records-reset-level-btn`）時の公開ランキング削除（`EigoRanking.deleteOwnRanking()` 安全呼出）を維持（「成績をリセット」およびログアウト時は削除せず保持する仕様も不変）。
     - 戦績画面タブ②「みんなの順位」の強制更新ボタン（`#br-ranking-refresh-btn`）および参加状態表示（`js/battle-record-ui.js` 実装）との連携・データ適用時の戦績画面再描画を維持。
  7. **キーボード連携（`Escape` モーダル閉じ・クイズ `Enter` ガード）**：
     - `Escape` キーで同期設定モーダルを閉じ、進行中の競合解決モーダルまたは重複リネームモーダルが開いていれば閉じて `cancel()`（ログアウト）を実行する（ヘルプモーダル・復活オーバーレイとの併用動作も維持）。
     - クイズ回答後の `Enter` 進行キーについて、クラウド関連 3 モーダル（`#cloud-conflict-modal` / `#cloud-sync-settings-modal` / `#player-name-rename-modal`）のいずれかが開いている間は `advanceQuiz()` を抑止する既存ガードを維持。
  8. **クラウドデータ適用時の画面再描画連携（`onDataApplied`）**：
     - クラウド読込・リネーム同期完了時に `js/app.js` 側の設定・選択状態（`selectedChapterIds`, `selectedPatternIds`, `studyMode`, `selectedInputModes`, `includedFlagLevels`）を再読込しつつ、端末ローカル専用の `soundEnabled` と `theme` は上書きせず維持。
     - 解放済み称号同期・街画面／弱点バッジ／クイズ画面（ステータスバー・フラグ・アイテム）／戦績画面（`BattleRecordUI.renderActiveTab()` または `renderRecordsView()`）・開いている同期設定モーダルの再描画をすべて維持。

### 責務境界（実コード精査に基づく決定）
現在の `js/app.js`（3,804 行）および `js/battle-record-ui.js` を実コード精査したうえ、以下の境界で分離する。

| 領域 | 現在の位置 | 配置先 | 理由・方針 |
|---|---|---|---|
| クラウド同期・3 モーダル・主人公名設定フォームの DOM 参照 30 要素 | `js/app.js` L264〜288, L314〜318 | **`js/cloud-sync-ui.js`（新設）** | `js/battle-record-ui.js` の `collectElements()` と同パターンで新モジュール内で自前収集する（`#setup-player-name` / `#quiz-player-name` のみステータス表示用のため `js/app.js` に残置）。 |
| 公開ランキング安全呼出ラッパー `publishOwnRankingSafe()` / `deleteOwnRankingSafe()` | `js/app.js` L3280〜3290 | **`js/cloud-sync-ui.js`（公開 API `publishOwnRanking()` / `deleteOwnRanking()`）** | クラウド／ランキング連携窓口を一元化し、`js/app.js` の 6 箇所＋戦績リセット 1 箇所および `js/cloud-sync-ui.js` 内の名前確定時から共通利用する（`js/app.js` 側は未ロード時の `window.EigoRanking` フォールバック付き）。 |
| UI 補助関数（`setInlineError`, `getNameReserveErrorMessage`, `isCloudOffline`, `formatCloudSummaryText`） | `js/app.js` L3292〜3325, L3362〜3371 | **`js/cloud-sync-ui.js`** | クラウド同期・名前予約・競合サマリー専用の純粋 UI ヘルパー。 |
| 主人公名初回設定フォーム状態制御 `updatePlayerNameFormState()` ＆ `submit` ハンドラ | `js/app.js` L1153〜1156, L2981〜3050, L3327〜3360 | **`js/cloud-sync-ui.js`** | `isCloudOffline`・`reservePlayerName`・`pushNow`・`publishOwnRanking`・`online`/`offline` と密結合しているため一括収容。フォーム表示切替（`hidden = Storage.hasPlayerName()`）も含めて管理し、`renderLevelCard()` / `showEffectToast()` のみコールバック注入で疎結合化する。**`EigoCloudSync` 未ロード時でもゲスト設定は動作する**設計とする。 |
| 競合モーダル・同期設定モーダル・重複リネームモーダルの状態＆開閉＆イベント | `js/app.js` L3277〜3278, L3373〜3464, L3579〜3721 | **`js/cloud-sync-ui.js`** | クラウド同期 UI の中核責務。関数サイズ規約（50〜80 行目安）に従いモーダル別ヘルパーへ分割して実装する。 |
| `#cloud-sync-controls` 状態描画 `renderCloudSyncUI()`、`#cloud-auth-btn`、`online`/`offline` 監視、`CloudSync.init(...)` 配線 | `js/app.js` L3514〜3577, L3723〜3749 | **`js/cloud-sync-ui.js`**（`init(options)`） | 認証・同期状態バーと回線監視を集約。 |
| クラウドモーダル表示中判定（`Enter` ガード用）＆ `Escape` 閉じ処理 | `js/app.js` L2936〜2938, L3754, L3758〜3771 | **`js/cloud-sync-ui.js`（`hasOpenModal()` / `handleEscapeKey()`）** | `js/app.js` 側のキーボードハンドラから呼び出す形とし、`js/app.js` から 3 モーダル DOM と `activeCloudConflict` / `activeNameDuplicate` 状態を完全に排除する。 |
| `reloadStateFromStorage()`（アプリ内部 `state` 再同期・各画面再描画） | `js/app.js` L3466〜3512（ただし L3497〜3499 の同期設定モーダル更新のみ新モジュール側へ移動） | **`js/app.js` に残置（`onDataApplied` コールバック注入）** | `state.*`・`CHAPTERS`・`Grading`・`renderSetupView`・`renderQuizStatusBar`・`renderQuizItemDeck`・`renderRecordsView` 等アプリ本体内部へ直接依存するため、単方向依存を守るため `js/app.js` に残しコールバックで接続する。 |
| 戦績画面タブ②「みんなの順位」描画・更新ボタン（`#br-ranking-refresh-btn` 等） | `js/battle-record-ui.js` L492〜707, L1047〜1070 | **`js/battle-record-ui.js` に据え置き** | 既に独立 UI モジュールへ分離済みであり、`window.EigoRanking` / `window.EigoCloudSync` と単方向連携して完結しているため変更しない。 |

- **ファイルサイズ見通し**：
  - 新設 `js/cloud-sync-ui.js`：**約 500〜650 行**（規約目安 500〜1,000 行に収束、全関数 50〜80 行以内へ整理）。
  - `js/app.js`：約 **540 行削減**（3,804 行 → 約 **3,260 行**。残りの分割は次タスク `#43` で実施）。

### モジュール設計方針（`window.EigoCloudSyncUI`・単方向依存）
- **ゼロビルド・IIFE＋`window.EigoCloudSyncUI`**（`./js/cloud-sync-ui.js`、`index.html` では `./js/ranking.js` より後かつ `./js/app.js` より前に `./` 相対パスで読み込む）。
- **単方向依存**：
  - `js/storage.js` / `js/battle-stats.js` → `js/cloud-sync.js` → `js/ranking.js` → **`js/cloud-sync-ui.js`** ← `js/app.js`
  - `js/cloud-sync-ui.js` は `window.EigoStorage` / `window.EigoCloudSync` / `window.EigoRanking` / `window.EigoBattleStats` を参照してよいが、`js/app.js` の内部 `state` や描画関数へ直接依存しない。
- **コールバック注入（`init(options)`）**：
  - `onDataApplied(source)`：クラウドデータ適用・リネーム完了時の `app.js` 状態再読込＆画面再描画（`reloadStateFromStorage`）。実行直後に `js/cloud-sync-ui.js` 側で同期設定モーダル表示中なら表示も更新する。
  - `onRenderLevelCard()`：主人公名初回設定／重複リネーム完了後のレベルカード再描画（`renderLevelCard`）。
  - `onShowToast(message)`：主人公名誕生／変更完了時のトースト通知（`showEffectToast`）。
- **公開 API（`window.EigoCloudSyncUI`）**：
  - 初期化・状態更新：`init(options)`, `updatePlayerNameFormState()`, `renderCloudSyncUI(syncState)`
  - モーダル制御：`openCloudSyncSettingsModal()`, `closeCloudSyncSettingsModal()`, `updateCloudSyncSettingsModal()`, `openCloudConflictModal(conflict)`, `closeCloudConflictModal()`, `openPlayerNameRenameModal(dup)`, `closePlayerNameRenameModal()`
  - キーボード連携：`hasOpenModal()`, `handleEscapeKey()`
  - ランキング安全呼出：`publishOwnRanking()`, `deleteOwnRanking()`
  - 補助ヘルパー（単体テスト容易化）：`isCloudOffline(syncState)`, `formatCloudSummaryText(summary)`, `getNameReserveErrorMessage(res)`

### UI / 演出 / データ保存
- **UI / 見た目 / DOM ID / CSS**：一切変更なし（全 DOM ID・クラス名・`aria-*` 属性・モーダル配置順序・ボタンサイズ・ライト／ダーク配色を 100% 維持）。
- **データ保存・後方互換性 100%**：
  - `localStorage` 全キー（`eigo_quest_history_v1`, `eigo_quest_flags_v1`, `eigo_quest_settings_v1`, `eigo_quest_xp_v1`, `eigo_quest_hp_v1`, `eigo_quest_items_v1`, `eigo_quest_autosave_v1`, `eigo_quest_player_name_v1`, `eigo_quest_battle_stats_v1`, `eigo_quest_cloud_uid_v1`, `eigo_quest_ranking_key_v1`）を一切変更しない。
  - Cloud Firestore コレクション構造（`users/{uid}/save/profile`, `player_names/{hash}`, `rankings/{rankingKey}`, `ranking_owners/{rankingKey}`）および `firestore.rules` を一切変更しない。
  - 効果音 ON/OFF（`soundEnabled`）・テーマ設定（`theme`）の端末ローカル専用隔離を維持する。
  - 既存公開 `window.*` API（`EigoStorage`, `EigoBattleStats`, `EigoCloudSync`, `EigoRanking`, `EigoGrading`, `EigoAudio`, `EigoBattleRecordUI`, `EigoTheme`）を一切変更しない。
- **PWA キャッシュ**：`sw.js` の `PRECACHE_ASSETS` に `'./js/cloud-sync-ui.js'` を追加し、`CACHE_NAME` をバンプする（オフライン起動時の欠落防止）。

### エッジケース・制約
- **`EigoCloudSync` 未ロード／未設定（`disabled`）時のゲスト動作保証**：
  - `CloudSync` が未ロードまたは設定無効であっても、`#player-name-setup-form` のイベント登録・入力検証・確認ダイアログ・ローカル保存・フォーム状態更新が正常に機能すること。
- **`EigoCloudSyncUI` 未ロード時の `js/app.js` 耐性**：
  - `js/app.js` 側では未ロード安全ガード経由で呼び出し、`publishOwnRanking` / `deleteOwnRanking` は `window.EigoRanking` へ直接フォールバックできること。
- **初期化タイミング耐性**：
  - `renderSetupView()` → `renderLevelCard()` が `CloudSyncUI.init()` より前に呼ばれても要素未収集で例外にならないよう、必要時に安全に要素参照を解決するか `init()` で整合させること。
  - `CloudSyncUI.init()` が複数回呼ばれた場合でも DOM リスナーおよび `window` の `online`/`offline` リスナーが重複登録されないこと。
- **非同期処理の二重操作防止・エラー復帰**：
  - 主人公名初回予約（`reservePlayerName`）、手動保存（`manualPush`）、手動読込（`manualPull`）、重複リネーム（`dup.rename`）の実行中は対象ボタンを無効化し、成功・失敗・Promise reject のいずれでもボタン状態とエラー／フィードバック表示が確実に復帰すること。
- **XSS・プライバシー・セキュリティ**：
  - すべての動的テキスト（主人公名・エラーメッセージ・同期状態・競合サマリー・フィードバック）は `textContent` で描画し、`innerHTML`・`eval()`・文字列 `setTimeout`・インラインイベントハンドラを一切使用しない。
  - Google の本名・メールアドレス等の個人情報は一切収集・保存・表示せず、主人公名フォーム／リネームモーダルの個人情報禁止注意文を維持する。
- **ファイル削除なし**：既存ファイルは一切削除しない。
- **Step 5 同期メモ**：PR 準備時に `.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ `js/cloud-sync-ui.js` を追記同期する。

### 確認・承認メモ
- **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動により Step 1 仕様承認を事前付与済み（2026-12-23）。
- **停止条件確認結果**：ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／重大な解釈分岐なし。
- **主な境界決定**：
  1. `#player-name-setup-form`（初回名前設定フォーム＋オフライン無効化制御）はクラウド予約・オフライン監視と一体のため `js/cloud-sync-ui.js` へ含め、`EigoCloudSync` 不在時でもゲスト登録が動作する構造とする。
  2. `reloadStateFromStorage()` はアプリ本体内部 `state` へ密結合しているため `js/app.js` に残し、`onDataApplied` コールバックで注入して単方向依存を維持する（同期設定モーダル再描画のみ `js/cloud-sync-ui.js` 側で自動実行）。
  3. 戦績画面タブ②「みんなの順位」UI（`#br-ranking-refresh-btn` 等）は既に `js/battle-record-ui.js` へ分離済みのため無変更で据え置き、連携のみ 100% 維持する。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **新設（1 件）**
  - `js/cloud-sync-ui.js`：クラウド同期バー・3 モーダル（競合解決／同期設定／重複時名前変更）・主人公名初回設定フォーム（クラウド一意予約／オフライン無効化／`online`/`offline` 追従）・`hasOpenModal()` / `handleEscapeKey()`・公開ランキング安全呼出ラッパーを提供する独立 UI モジュール（`window.EigoCloudSyncUI`、約 540〜630 行・全関数 50〜80 行以内）。
- **変更（5 件）**
  - `index.html`：`<script src="./js/battle-record-ui.js"></script>` の直後（`./js/ranking.js` より後かつ `./js/app.js` より前）へ `<script src="./js/cloud-sync-ui.js"></script>` を `./` 相対パスで追加（DOM・ID・CSS 変更なし）。
  - `js/app.js`：
    - クラウド同期・3 モーダル・主人公名設定フォームの DOM 30 要素参照（L264〜288, L314〜318）を削除（`#setup-player-name` / `#quiz-player-name` のみ残置）。
    - 主人公名フォーム `submit` ハンドラ（L2981〜3050）およびクラウド同期 UI セクション（L3277〜3464, L3514〜3749）を削除し、`window.EigoCloudSyncUI`（未ロード安全ガード＋ランキング直接フォールバック付き）への委譲へ置換。
    - `renderLevelCard()`（L1153〜1156）・`reloadStateFromStorage()`（L3497〜3499 除去）・クイズ `Enter` ガード（L2936〜2938 → `hasOpenModal()`）・`Escape` ハンドラ（L3754, L3758〜3771 → `handleEscapeKey()`）・ランキング呼出全 7 箇所（`publishOwnRankingSafe` 6 箇所＋`deleteOwnRankingSafe` 1 箇所）・起動時 `init(...)` 接続を更新（約 540 行削減：3,804 行 → 約 3,260 行）。
  - `sw.js`：`PRECACHE_ASSETS` の `'./js/battle-record-ui.js'` 直後に `'./js/cloud-sync-ui.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v31'` → `'eigo-quest-v32'` へバンプ。
  - `test/check-static.mjs`：以下 3 点を追記：① `index.html` 読み込み順（`./js/cloud-sync.js` / `./js/ranking.js` → `./js/cloud-sync-ui.js` → `./js/app.js`）、② `sw.js` の `PRECACHE_ASSETS` に `./js/cloud-sync-ui.js` が登録済みであること、③ `js/cloud-sync-ui.js` に `innerHTML` / `outerHTML` / `insertAdjacentHTML` が使用されていないこと（XSS `textContent` 徹底の静的保証）。
  - `test/test-unit.mjs`：`EigoCloudSyncUI` の純粋ヘルパー・モック DOM / `EigoCloudSync` / `EigoRanking` 連携・ゲスト動作・二重 `init()` ガード・`hasOpenModal()` / `handleEscapeKey()`・非同期失敗／reject 復帰・XSS `textContent` 徹底を検証する単体テスト群を追記。
- **削除（0 件）**：ファイル削除なし。
- **変更しないファイル**：`js/cloud-sync.js`、`js/ranking.js`、`js/storage.js`、`js/battle-stats.js`、`js/battle-record-ui.js`、`js/grading.js`、`js/audio.js`、`js/theme-init.js`、`js/firebase-config.js`、`styles.css`、`css/*.css`、`data/*.js`、`firestore.rules`、`manifest.webmanifest`、`scripts/*.mjs`。

### 詳細設計
#### 1. `window.EigoCloudSyncUI` 公開 API・コールバック契約（`js/cloud-sync-ui.js`）
ゼロビルド・`'use strict';` IIFE `(function (global) { ... })(window);` で実装し、単方向依存（`js/storage.js` / `js/battle-stats.js` → `js/cloud-sync.js` → `js/ranking.js` → **`js/cloud-sync-ui.js`** ← `js/app.js`）を厳守する。`Object.freeze` は使わず既存モジュールと同じプレーンオブジェクト公開とし、テスト時のスパイ差し替え性を維持する。すべての動的 DOM 描画は `textContent` のみを使用し、`innerHTML` 等は一切使わない。

| 種別 | シンボル | 引数 / 戻り値 | 仕様・振る舞い |
|---|---|---|---|
| 初期化 | `init(options)` | `{ onDataApplied?, onRenderLevelCard?, onShowToast? }` → `boolean` | `collectElements()` で 30 要素を解決し、`hooks` を最新オプションで更新。`bindEvents()` で全 DOM リスナーおよび `global` の `online`/`offline` リスナーを **1 回のみ** 登録（二重呼出ガード）。`global.EigoCloudSync` が不在なら `#cloud-sync-controls` を非表示・`updatePlayerNameFormState()` 実行のうえ `false` を返す（ゲスト主人公名フォームは完全動作）。存在すれば `CloudSync.init({ onStateChange, onDataApplied, onConflict, onNameDuplicate })` を呼び出し、その結果を `Boolean` で返す。 |
| 状態描画 | `renderCloudSyncUI(syncState)` | `syncState \| null` | `ensureElements()` 実行。`!syncState \|\| syncState.status === 'disabled'` 時は `#cloud-sync-controls` 非表示・同期設定モーダル閉鎖・`updatePlayerNameFormState()`。それ以外はコントロール表示、状態バッジのクラス（`is-synced`/`is-syncing`/`is-offline`/`is-error`）＆文言、`#cloud-auth-btn`（`signing_in` 無効化・ログイン中非表示・未ログイン文言/`aria-label`）、`#cloud-sync-settings-btn`（ログイン中のみ表示）、同期設定モーダル追従（未ログイン時閉鎖・ログイン中表示中なら再描画）、最後に `updatePlayerNameFormState()` を実行。 |
| 名前フォーム | `updatePlayerNameFormState()` | なし | `ensureElements()` 実行。`Storage.hasPlayerName()` に応じて `#player-name-setup-form.hidden = hasName` を同期。名前設定済み（またはフォーム不在）ならエラークリアして return。未設定時はログイン状態と `isCloudOffline(syncState)` に応じて 3 分岐（ログイン＋オフライン：ボタン無効＋警告サブラベル `.is-offline-warning`／未ログインゲスト：ボタン有効＋重複時変更案内／ログイン＋オンライン：ボタン有効＋サブラベル非表示）を既存と完全一致で制御。 |
| 同期設定モーダル | `openCloudSyncSettingsModal()` / `closeCloudSyncSettingsModal()` / `updateCloudSyncSettingsModal()` | なし | 同期状態（`ON（常時）` / `ON（常時・オフライン待機中）`）とランキング参加状況（`参加中（強制）` / `主人公名を設定すると自動参加`）を `textContent` 更新。開く際にフィードバック領域をクリアしてから表示。閉じる際は `hidden = true`。 |
| 競合モーダル | `openCloudConflictModal(conflict)` / `closeCloudConflictModal()` | `conflict` / なし | `activeCloudConflict = conflict \|\| null` を保持し、`cloudSummary` / `localSummary` を `formatCloudSummaryText()` で `textContent` 描画して表示。閉じる際に `hidden = true`・`activeCloudConflict = null`。 |
| 重複リネームモーダル | `openPlayerNameRenameModal(dup)` / `closePlayerNameRenameModal()` | `dup` / なし | `activeNameDuplicate = dup \|\| null` を保持し、`currentName` を `textContent` 表示・入力欄クリア・エラークリア・送信ボタン有効化・モーダル表示・入力欄フォーカス。閉じる際に `hidden = true`・エラークリア・送信ボタン復帰・`activeNameDuplicate = null`。 |
| キーボード連携 | `hasOpenModal()` | なし → `boolean` | `ensureElements()` のうえ、`#cloud-conflict-modal` / `#cloud-sync-settings-modal` / `#player-name-rename-modal` のいずれかが `!hidden` なら `true`、すべて閉じている（または要素不在）なら `false`（クイズ回答後 `Enter` ガード用）。 |
| キーボード連携 | `handleEscapeKey()` | なし → `boolean` | クラウド関連 3 モーダルの `Escape` 閉じを一括処理：① `#cloud-sync-settings-modal` が開いていれば `closeCloudSyncSettingsModal()`、② `activeCloudConflict` が存在すれば退避 → `closeCloudConflictModal()` → `conflict.cancel()`、③ `activeNameDuplicate` が存在すれば退避 → `closePlayerNameRenameModal()` → `dup.cancel()`。1 つ以上処理した場合 `true`、何もしなかった場合 `false` を返す。 |
| ランキング連携 | `publishOwnRanking()` / `deleteOwnRanking()` | なし → `Promise<void>` | `global.EigoRanking.publishOwnRanking()` / `deleteOwnRanking()` を `try/catch`＋`Promise.resolve(...).catch(() => {})` で安全に実行（未ロード・非関数・同期例外・reject すべて無害化）。 |
| 純粋ヘルパー | `isCloudOffline(syncState)` | `syncState?` → `boolean` | `(typeof navigator !== 'undefined' && navigator.onLine === false) \|\| Boolean(syncState && syncState.status === 'offline')`。 |
| 純粋ヘルパー | `formatCloudSummaryText(summary)` | `summary?` → `string` | `summary` 不在時 `'-'`、存在時は既存 4 行（`主人公：…` / `Lv.…（… EXP）` / `学習記録：…問` / `中断データ：あり/なし`）を `\n` 結合。 |
| 純粋ヘルパー | `getNameReserveErrorMessage(res)` | `res?` → `string` | `taken` / `offline` / `invalid`（`res.message` あり） / `web_crypto_unavailable` / 汎用フォールバックの 5 分岐メッセージを返却。 |

- **コールバック契約（`hooks`）**：
  - `onDataApplied(source)`：`CloudSync` の `onDataApplied` 発火時に最初に実行（`app.js` の `reloadStateFromStorage`）。実行直後に `js/cloud-sync-ui.js` 側で必ず `updatePlayerNameFormState()` を実行し、さらに `#cloud-sync-settings-modal` が開いていれば `updateCloudSyncSettingsModal()` を実行する（`app.js` 側から同期設定モーダル参照を完全排除しつつ、コールバック未指定でも UI 整合を保証）。
  - `onRenderLevelCard()`：主人公名初回設定完了および重複リネーム完了時に実行（`app.js` の `renderLevelCard`）。呼出前に `updatePlayerNameFormState()` を実行し、コールバック未指定の単体テストでもフォーム非表示が成立する。
  - `onShowToast(message)`：主人公名誕生（`🧙 主人公「${name}」が誕生した！`）および重複リネーム成功（`🧙 主人公名を「${name}」に変更して同期しました！`）時に実行（`app.js` の `showEffectToast`）。
  - 各コールバック呼出は存在チェック（`typeof hooks.xxx === 'function'`）で安全ガードする。

#### 2. 内部状態・DOM 30 要素・全関数 50〜80 行以内への分割設計
- **内部状態変数**：
  - `let els = null;`（未収集時は `null`、`ensureElements()` で初回のみ 30 要素収集。`init()` 時は再収集して最新 DOM と同期）
  - `let listenersBound = false;`（DOM イベントおよび `global` の `online`/`offline` リスナーの重複登録防止フラグ）
  - `let activeCloudConflict = null;`
  - `let activeNameDuplicate = null;`
  - `const hooks = { onDataApplied: null, onRenderLevelCard: null, onShowToast: null };`
- **管理対象 DOM 30 要素（`collectElements()`）**：
  - クラウドバー（4）：`#cloud-sync-controls`, `#cloud-sync-status`, `#cloud-auth-btn`, `#cloud-sync-settings-btn`
  - 競合モーダル（6）：`#cloud-conflict-modal`, `#cloud-conflict-cloud-detail`, `#cloud-conflict-local-detail`, `#cloud-use-cloud-btn`, `#cloud-use-local-btn`, `#cloud-conflict-cancel-btn`
  - 同期設定モーダル（8）：`#cloud-sync-settings-modal`, `#cloud-sync-settings-close-btn`, `#cloud-sync-settings-state`, `#cloud-sync-settings-ranking-status`, `#cloud-sync-manual-push-btn`, `#cloud-sync-manual-pull-btn`, `#cloud-sync-logout-btn`, `#cloud-sync-settings-feedback`
  - 重複リネームモーダル（7）：`#player-name-rename-modal`, `#player-name-rename-current`, `#player-name-rename-form`, `#player-name-rename-input`, `#player-name-rename-error`, `#player-name-rename-submit-btn`, `#player-name-rename-cancel-btn`
  - 主人公名初回設定フォーム（5）：`#player-name-setup-form`, `#player-name-input`, `#player-name-save-btn`, `#player-name-sub-notice`, `#player-name-error`
- **関数分割（全関数 50〜80 行以内・最大約 65 行）**：
  - 要素／参照・純粋ヘルパー：`collectElements` (~40行), `ensureElements` (~5行), `getCloudSync` (~3行), `getSyncState` (~5行), `publishOwnRanking` (~10行), `deleteOwnRanking` (~10行), `setInlineError` (~10行), `getNameReserveErrorMessage` (~18行), `isCloudOffline` (~6行), `formatCloudSummaryText` (~10行), `setCloudSettingsFeedback` (~12行)
  - フォーム＆状態バー描画：`updatePlayerNameFormState` (~40行), `handlePlayerNameSetupSubmit` (~65行), `renderCloudSyncUI` (~55行)
  - 3 モーダル開閉＆操作ハンドラ：`openCloudConflictModal` / `closeCloudConflictModal` (~22行計), `updateCloudSyncSettingsModal` / `openCloudSyncSettingsModal` / `closeCloudSyncSettingsModal` (~32行計), `handleManualPushClick` (~22行), `handleManualPullClick` (~25行), `handleCloudLogoutClick` (~10行), `openPlayerNameRenameModal` / `closePlayerNameRenameModal` (~32行計), `handlePlayerNameRenameSubmit` (~40行)
  - イベント配線・キーボード・初期化：`handleNetworkStatusChange` (~8行), `hasOpenModal` (~10行), `handleEscapeKey` (~25行), `bindSyncSettingsEvents` (~25行), `bindConflictAndRenameEvents` (~45行), `bindEvents` (~25行), `init` (~38行)
- **エッジケース＆異常系耐性の厳密な担保**：
  1. **`EigoCloudSync` 未ロード／`disabled` 時のゲスト主人公名設定**：`bindEvents()` は `CloudSync` の有無にかかわらず実行し、各イベントハンドラ内で `global.EigoCloudSync` を動的参照する。`CloudSync` 不在または未ログイン時は `Storage.setPlayerName()` のローカル確定ルートを通るため、ゲスト登録・バリデーション・確認ダイアログ・フォーム非表示・トースト表示が 100% 動作する。
  2. **`init()` 二重呼出 ＆ `online`/`offline` リスナー重複登録防止**：`listenersBound` ガードにより DOM イベントおよび `global.addEventListener('online' / 'offline', handleNetworkStatusChange)` は 1 回しか登録しない。2 回目以降の `init()` では `hooks` 更新と `CloudSync.init(...)`（`CloudSync` 側も既存解除後に再登録する冪等設計）のみを行う。
  3. **非同期処理の Promise reject 復帰補強**：`reservePlayerName` / `manualPush` / `manualPull` の `.then(...).finally(...)` に `.catch(...)` を追加し、万一の Promise reject 時でも未処理エラーを出さず適切なエラー文言を表示したうえでボタン `disabled` を確実に復帰させる（正常系・`{ ok: false }` 系の既存挙動は 100% 不変）。`CloudSync.pushNow()` 後続にも `.catch(() => {})` を付与する。
  4. **バックドロップクリック挙動維持**：`#cloud-sync-settings-modal` のみ背景クリックで閉じ、`#cloud-conflict-modal` と `#player-name-rename-modal` は背景クリックでは閉じない既存仕様を維持する。

#### 3. `js/app.js` 統合・全呼び出し箇所マッピング・キーボード優先順位
- **動的ディスパッチャ ＆ ランキング未ロードフォールバック（`js/app.js` 側）**：
  - 初期参照キャッシュによるテスト差し替え不整合を避けるため、常に `global.EigoCloudSyncUI` を動的参照する：
    ```js
    function callCloudSyncUI(methodName, ...args) {
      const api = global.EigoCloudSyncUI;
      if (api && typeof api[methodName] === 'function') {
        return api[methodName](...args);
      }
      return undefined;
    }

    function publishOwnRankingSafe() {
      const api = global.EigoCloudSyncUI;
      if (api && typeof api.publishOwnRanking === 'function') {
        return api.publishOwnRanking();
      }
      if (global.EigoRanking && typeof global.EigoRanking.publishOwnRanking === 'function') {
        return Promise.resolve(global.EigoRanking.publishOwnRanking()).catch(() => {});
      }
      return undefined;
    }

    function deleteOwnRankingSafe() {
      const api = global.EigoCloudSyncUI;
      if (api && typeof api.deleteOwnRanking === 'function') {
        return api.deleteOwnRanking();
      }
      if (global.EigoRanking && typeof global.EigoRanking.deleteOwnRanking === 'function') {
        return Promise.resolve(global.EigoRanking.deleteOwnRanking()).catch(() => {});
      }
      return undefined;
    }
    ```
- **ランキング安全呼出の全 7 箇所（`js/app.js` 残置）＋ 1 箇所（`js/cloud-sync-ui.js` 内部）マッピング**：
  1. `js/app.js` L766：`renderAutosaveBanner()` — 完了済みオートセーブ掃除時（`publishOwnRankingSafe()`）
  2. `js/app.js` L801：`resumeFromAutosave()` — 問題リスト不整合によるオートセーブ破棄時（`publishOwnRankingSafe()`）
  3. `js/app.js` L2296：`submitAnswer()` — HP 0 敗北確定時（`publishOwnRankingSafe()`）
  4. `js/app.js` L2967：`#result-back-setup-btn` クリック — 結果画面から街帰還時（`publishOwnRankingSafe()`）
  5. `js/app.js` L3263：`#autosave-discard-btn` クリック — 中断冒険の破棄時（`publishOwnRankingSafe()`）
  6. `js/app.js` L3792：初期化ブロック — オートセーブ無し＆進行中ラン残留の確定時（`publishOwnRankingSafe()`）
  7. `js/app.js` L3117：`#records-reset-level-btn` クリック — 「戦績をリセット」確定時（`deleteOwnRankingSafe()`）
  8. （移管）`js/cloud-sync-ui.js` `handlePlayerNameSetupSubmit()` — ログイン中の主人公名初回設定完了後（`pushNow()` 成功時または `pushNow` 非関数時に `publishOwnRanking()`）
- **キーボード連携の厳密な優先順位・併用動作**：
  - **クイズ `Enter` ガード（`js/app.js` L2932〜2948）**：
    `#revive-overlay` 表示中 || `#help-modal` 表示中 || `Boolean(callCloudSyncUI('hasOpenModal'))` のいずれかが `true` なら `advanceQuiz()` を抑止（既存 5 条件 OR と 100% 等価）。
  - **`Escape` キー処理（`js/app.js` L3751〜3773）**：
    既存と同じく排他早期 return せず、① `closeHelpModal()`（`#help-modal`）、② `if (els.reviveOverlay && !els.reviveOverlay.hidden) closeReviveOverlay();`（Task #38 制約：KO 解説閲覧中は `#revive-overlay` が `hidden` のため街帰還を誤発火しない）、③ `callCloudSyncUI('handleEscapeKey')`（`#cloud-sync-settings-modal` 閉鎖 → `activeCloudConflict` 閉鎖＆`cancel()` → `activeNameDuplicate` 閉鎖＆`cancel()`）の順で処理する。
- **初期化・再描画連携順序（既存シーケンス 100% 維持）**：
  - `renderLevelCard()` で `callCloudSyncUI('updatePlayerNameFormState')` を実行（起動時の `renderSetupView()` は `CloudSyncUI.init()` より先に呼ばれるが、`ensureElements()` により安全に DOM 解決＆初期フォーム状態反映が行われる）。
  - `js/app.js` 末尾（旧 `setupCloudSync()` 位置）で `callCloudSyncUI('init', { onDataApplied: reloadStateFromStorage, onRenderLevelCard: renderLevelCard, onShowToast: showEffectToast })` を呼ぶ。
  - `reloadStateFromStorage()` から L3497〜3499 の `els.cloudSyncSettingsModal` 直接参照を削除（`CloudSyncUI` 側の `onDataApplied` ラッパーが `reloadStateFromStorage()` 実行直後に `updatePlayerNameFormState()` および開いている同期設定モーダルの `updateCloudSyncSettingsModal()` を自動実行する）。

#### 4. `localStorage` / Firebase 互換性・UI / アクセシビリティ・読み込み順・`sw.js` 方針
- **`localStorage` / Cloud Firestore 互換性**：既存 11 種 `localStorage` キー、Cloud Firestore コレクション構造（`users/{uid}/save/profile`, `player_names/{hash}`, `rankings/{rankingKey}`, `ranking_owners/{rankingKey}`）、`firestore.rules`、効果音・テーマの端末ローカル隔離、既存 `window.*` API に変更なし（後方互換 100%）。
- **UI / レスポンシブ / アクセシビリティ / 音声**：HTML の表示要素・全 DOM ID・CSS・ライト／ダーク配色・`aria-*` 属性・確認ダイアログ文言・音声処理に一切変更なし。
- **`index.html` 読み込み順**：`./js/battle-record-ui.js` の直後・`./js/app.js` の直前に `<script src="./js/cloud-sync-ui.js"></script>` を配置（依存先 `storage.js` / `cloud-sync.js` / `ranking.js` より後、利用元 `app.js` より前）。
- **`sw.js` キャッシュ更新方針**：`PRECACHE_ASSETS` の `'./js/battle-record-ui.js'` 直後に `'./js/cloud-sync-ui.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v31'` → `'eigo-quest-v32'` へバンプする（`node scripts/bump-sw.mjs --check` で全主要 JS 登録済み・実在確認を実施）。

### 実装ステップ
1. **リファクタリング前（Before）ベースライン確認**：`node test/check-all.mjs` を実行し、着手前の静的・単体・E2E 全件 PASS を確認する。
2. **`js/cloud-sync-ui.js` の新設**：上記公開 API・内部状態・30 要素収集・全関数 50〜80 行以内の責務分割・`textContent` 徹底・`init()` 二重呼出ガード・`EigoCloudSync` 未ロード時ゲスト動作・Promise reject 復帰を備えた `window.EigoCloudSyncUI` モジュールを実装する。
3. **回帰テストの先行追記 ＆ 単体確認**：
   - `test/test-unit.mjs` へ `loadCloudSyncUISandbox` および `EigoCloudSyncUI` 単体テスト群（純粋ヘルパー・状態バー・3 モーダル・ゲスト＆ログイン主人公名フォーム・`online`/`offline` 追従・二重 `init()` ガード・`hasOpenModal()` / `handleEscapeKey()`・ランキング安全呼出・`onDataApplied` 後同期・XSS `textContent`）を追記し、`node test/test-unit.mjs` で全件 PASS を確認する。
   - `test/check-static.mjs` へ `./js/cloud-sync-ui.js` の読み込み順・`sw.js` プリキャッシュ登録・`innerHTML` 未使用チェックを追記する。
4. **`index.html` の更新**：`<script src="./js/battle-record-ui.js"></script>` の直後に `<script src="./js/cloud-sync-ui.js"></script>` を追記する。
5. **`js/app.js` のリファクタリング**：30 要素参照・主人公名フォームハンドラ・クラウド同期 UI 関数群を削除し、`callCloudSyncUI`・ランキング安全呼出フォールバック・`renderLevelCard`・`reloadStateFromStorage`・クイズ `Enter` ガード・`Escape` ハンドラ・起動時 `init(...)` 接続へ置換する。
6. **`sw.js` の更新**：`PRECACHE_ASSETS` に `'./js/cloud-sync-ui.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v31'` → `'eigo-quest-v32'` へバンプする（`node scripts/bump-sw.mjs --check` で検証）。
7. **リファクタリング後（After）全検証**：`node test/check-all.mjs`（静的・単体・Playwright E2E 全件 PASS）および `node scripts/check-release.mjs`（FAIL 0 件・バンプ済み・削除 0 件）を実行し完了する。

### 検証計画
- **コードレビュー重点観点（`qa-agent` Step 4 入口）**：
  1. **バグ・エッジケース**：`EigoCloudSync` 未ロード／`disabled` 時のゲスト主人公名設定、`init()` 二重呼出時の DOM / `online` / `offline` リスナー非重複、`hasOpenModal()` と `handleEscapeKey()` の 3 モーダル＋`#help-modal`/`#revive-overlay` 併用挙動（特に KO 解説閲覧中 `Escape` 非誤発火）、非同期処理（`reservePlayerName` / `manualPush` / `manualPull` / `dup.rename`）のボタン無効化＆エラー／reject 復帰、`reloadStateFromStorage` 後の同期設定モーダル・名前フォーム同期。
  2. **セキュリティ・プライバシー**：`js/cloud-sync-ui.js` 内で `innerHTML` 等を使わず `textContent` のみで描画しているか、個人情報禁止注意文を維持し Google 本名・メール等を非保存・非表示としているか。
  3. **規約・アーキテクチャ準拠**：ゼロビルド・IIFE＋`window.EigoCloudSyncUI`・`./` 相対パス・単方向依存（`app.js` 内部状態への逆依存ゼロ）・ファイル行数（500〜1,000 行目安）・全関数 50〜80 行以内・DOM null ガード・`sw.js` プリキャッシュ＆バンプ（`v31` → `v32`）。
  4. **ランキング呼出網羅性**：`js/app.js` 側 7 箇所（`publishOwnRankingSafe` 6 箇所＋`deleteOwnRankingSafe` 1 箇所）および `js/cloud-sync-ui.js` 側 1 箇所（ログイン中名前確定時）に漏れがなく、`EigoCloudSyncUI` 未ロード時にも `window.EigoRanking` へ直接フォールバックできること。
  5. **Plan・スコープ整合**：承認済み Plan 外の仕様変更・文言変更・ファイル削除・不要ログがないか。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - `js/cloud-sync-ui.js` を含む全 JS の `node --check` PASS、禁止パターン 0 件、`js/cloud-sync-ui.js` の `innerHTML` 等未使用を確認。
  - `index.html` の必須 DOM ID 維持・`./js/cloud-sync.js` / `./js/ranking.js` → `./js/cloud-sync-ui.js` → `./js/app.js` の読み込み順・`./` 相対パス統一を確認。
  - `sw.js` の `PRECACHE_ASSETS` に `./js/cloud-sync-ui.js` が登録され全件実在・同一オリジン制限維持を確認。
- **ロジック単体検証（`node test/test-unit.mjs` へ常設追記）**：
  - **純粋ヘルパー検証**：`isCloudOffline`（`navigator.onLine` / `syncState.status === 'offline'` / 正常時）、`formatCloudSummaryText`（`null` 時 `'-'`・4 行整形・中断あり/なし）、`getNameReserveErrorMessage`（`taken` / `offline` / `invalid` / `web_crypto_unavailable` / `null` 汎用）。
  - **同期バー＆状態描画（`renderCloudSyncUI`）**：`disabled` / `signed_out` / `signing_in` / `syncing` / `synced` / `offline` / `error` のクラス・文言・ボタン表示制御・ログアウト時モーダル閉鎖。
  - **主人公名初回設定フォーム（ゲスト＆ログイン・オフライン）**：
    - `EigoCloudSync` 未ロード時および `disabled` 時にゲスト名前設定（バリデーション失敗・confirm キャンセル・確定保存・フォーム非表示・`onRenderLevelCard` / `onShowToast` 発火）が正常動作すること。
    - ログイン中＋オフライン時の決定ボタン無効化＆警告表示、`online` / `offline` イベント発火による即時再描画。
    - ログイン中＋オンライン時の `reservePlayerName` 成功（`pushNow` → `publishOwnRanking` 呼出）・失敗（`taken` / `offline`）・Promise reject 時のボタン復帰＆エラー表示。
  - **3 モーダル動作 ＆ バックドロップ制御**：
    - 競合解決モーダル：`openCloudConflictModal` 描画、`useCloud` / `useLocal` / `cancel` の各 1 回呼出と閉鎖、バックドロップクリック非閉鎖。
    - 同期設定モーダル：開閉、オンライン／オフライン状態表示・ランキング参加状況表示、`manualPush`（成功／オフライン／失敗／reject）・`manualPull`（成功／`no_cloud_data`／オフライン／失敗／reject）・ログアウト confirm 承認/キャンセル・バックドロップクリック閉鎖。
    - 重複リネームモーダル：`onNameDuplicate` 発火時に同期設定モーダルを閉じてから開くこと、バリデーション失敗・`taken` 失敗・reject 時のボタン復帰＆エラー表示、成功時の閉鎖・`onRenderLevelCard`・`onShowToast`、キャンセル時の `dup.cancel()` 呼出。
  - **`init()` 二重呼出ガード・`onDataApplied` 後同期・キーボード連携・ランキング安全呼出**：
    - `init()` を 2 回呼んでも `online`/`offline` およびフォーム・ボタンリスナーが 1 回しか発火しないこと。
    - `onDataApplied` 発火時に `hooks.onDataApplied` 実行後、名前フォームおよび開いている同期設定モーダルが最新 Storage 状態へ更新されること。
    - `hasOpenModal()` が 3 モーダルそれぞれで `true`／全閉で `false` を返すこと、`handleEscapeKey()` が設定モーダル閉鎖＋進行中競合/リネームの `cancel()` 1 回呼出＋再呼出時 `false` を返すこと。
    - `publishOwnRanking()` / `deleteOwnRanking()` が `EigoRanking` 存在時・未ロード時・同期例外・reject 時のいずれでも例外を投げないこと。
  - **XSS `textContent` 検証**：`<img src=x onerror=alert(1)>` を含む主人公名・競合サマリー・エラー文言を各描画関数へ渡しても `textContent` のみへ設定され `innerHTML` が一切呼ばれないこと。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` ＆ 一括 `node test/check-all.mjs`）**：
  - リファクタリング前後（Before / After）で `node test/check-all.mjs` を実行し、既存の全 26 E2E（特に主人公名設定・XSS ペイロード検証・Task #33 全プレイヤーランキング・Task #34 同期設定モーダル／オフライン切替／重複リネーム＆キャンセル・Task #38 KO 解説中 `Escape` 非誤発火・レスポンシブ 375px/768px/1280px・`pageerror` 0 件・外部通信 0 件）が全件 PASS すること。
- **セキュリティ・リリース前チェック（`node scripts/check-release.mjs` ＆ `node scripts/bump-sw.mjs --check`）**：
  - 秘密情報・個人パス・不要ファイル・削除ファイル 0 件、`sw.js` `CACHE_NAME` バンプ済み（`v31` → `v32`）、全主要 JS が `PRECACHE_ASSETS` 登録済みを確認。
- **回帰テスト追記**：上記 `test/test-unit.mjs` と `test/check-static.mjs` へ常設追記する（`scripts/` 本体の変更は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・補強した点**：
  1. **起動順序と `ensureElements()` の整合確認**：実コードの `js/app.js` では `renderSetupView()`（→ `renderLevelCard()`）が `setupCloudSync()` より先に実行されるため、`updatePlayerNameFormState()`・`hasOpenModal()`・`renderCloudSyncUI()` 等の公開メソッド冒頭で `ensureElements()` を行う設計とした。これにより `js/app.js` 側の起動シーケンスを一切変えずに初期描画タイミング耐性を完全に確保できる。
  2. **`EigoCloudSync` 未ロード／`disabled` 時のゲスト主人公名設定保証**：実コードでは `#player-name-setup-form` の `submit` リスナーは `setupCloudSync()` 外にあった一方、`online`/`offline` リスナーは `if (!CloudSync) return;` より後にあった。新モジュールでは `bindEvents()` を `CloudSync` 有無にかかわらず 1 回実行し、各ハンドラ内で `global.EigoCloudSync` を動的参照することで、`CloudSync` 不在時でもゲスト登録と回線追従が確実に動作する構造へ整理した。
  3. **`init()` 二重呼出ガードとリスナー重複防止**：`listenersBound` フラグにより DOM リスナーおよび `window` の `online`/`offline` リスナーが重複登録されないことを保証し、単体テストでも 2 回呼出後の発火回数が 1 回であることを直接検証する計画とした。
  4. **`Escape` / `Enter` の優先順位・併用動作の厳密照合**：実コードの `Escape` ハンドラは排他早期 return を行わず `#help-modal` → `#revive-overlay`（`!hidden` ガード付き、Task #38 KO 解説中保護）→ クラウド 3 モーダルを順次処理する構造であり、`handleEscapeKey()` へ切り出しても副作用の干渉なく 100% 同一挙動を維持できることを確認した。また、競合・重複リネームは `cancel()` 実行前に状態をクリアするため連打による二重 `cancel()` も起きない。
  5. **ランキング呼出全 7 箇所＋移管 1 箇所の実コード突合**：`js/app.js` 全体を検索し、`publishOwnRankingSafe()` 6 箇所（L766, L801, L2296, L2967, L3263, L3792）＋`deleteOwnRankingSafe()` 1 箇所（L3117）＋`js/cloud-sync-ui.js` へ移管する名前設定時 1 箇所（L3040/3043）以外に呼出がないことを確認。未ロード時の `window.EigoRanking` 直接フォールバックと同期例外／reject 吸収も設計に組み込んだ。
  6. **非同期 reject 復帰と動的参照の補強**：既存 `reservePlayerName` / `manualPush` / `manualPull` には `.catch()` がなかったため、振る舞い不変の範囲で reject 時エラー表示＋ボタン復帰を補強。また `js/app.js` 側は Task #41 レビュー知見を踏まえ、初期参照キャッシュではなく常に `global.EigoCloudSyncUI` を動的参照する方針とした。
  7. **承認・停止条件確認**：`/tasklist-auto 41-45` 起動により Step 2 承認は事前付与済み。ファイル削除 0 件・ルール変更なし・破壊的互換変更なし・セキュリティ懸念なしのため、ステータスを `【計画済み】` へ更新し Step 3（実装）へ進める状態とした。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **初回レビュー指摘**：Critical: **0 件** / Major: **1 件** / Minor: **3 件**（うち 1 件は Task #42 スコープ外の既存 E2E フレーク PDCA メモ）
  - **Major #1**：`js/cloud-sync-ui.js` `handlePlayerNameRenameSubmit()` で `handleFailure()` 内の `submitBtn.disabled = false` が `if (activeNameDuplicate !== dup) return;` より先に実行され、また `.then()` 成功分岐に同ガードが欠落していたため、古い `dup` の遅延失敗／reject／成功が後続アクティブモーダルへ干渉する非同期レース。
  - **Minor #1**：`reservePlayerName()` 実行中に `updatePlayerNameFormState()` が呼ばれると保存ボタンが再有効化され二重送信可能になる挙動（旧 `js/app.js` からの既存仕様）。
  - **Minor #2**：`openCloudConflictModal(null)` / `openPlayerNameRenameModal(null)` で開いた場合、`handleEscapeKey()` が DOM 可視状態のみでは閉じられない挙動。
- **`code-agent` 差し戻し・対応内容・未採用 Minor の理由**：
  - 1 往復目で Major #1・Minor #1（`isReservingPlayerName` フラグ＋`.finally` 復帰）・Minor #2（DOM 可視状態併合判定）をすべて修正し、`test/test-unit.mjs` へ 3 件の回帰テストスイートを常設追記。
  - 再検証（`qa-agent`）で独立再現スクリプト含め全件解消を確認し、最終残存指摘 **Critical 0 / Major 0 / Minor 0** で合格。
  - スコープ外 Minor #3（`test/test-e2e.py` `test_task37_records_during_dungeon` の初期 HP=2 による確率的 KO フレーク）は 1 PR＝1 責務維持のため本 PR には含めず PDCA メモとして記録。
- **人へ判断を仰いだ論点**：なし（`/tasklist-auto 41-45` の停止条件該当なし）。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**42 PASS / 0 FAIL**（`js/cloud-sync-ui.js` 構文 OK・`index.html` 読み込み順 OK・`sw.js` プリキャッシュ OK・`innerHTML` 等禁止パターン 0 件）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**54 PASS / 0 FAIL**（`[12] EigoCloudSyncUI` 6 スイート・非同期レース／二重送信／null モーダル回帰テスト含む）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 122 PASS / 0 FAIL、76.96s）**（E2E **26 PASS / 0 FAIL**、`pageerror` 0 件・許可外外部通信 0 件）
- **セキュリティ・リリース前チェック**：
  - `node scripts/bump-sw.mjs --check`：**PASS**（`eigo-quest-v32`、`PRECACHE_ASSETS` 全 24 件 `./` 実在・主要 19 ファイル全登録済み）
  - `node scripts/check-release.mjs`：**4 PASS / 0 WARN / 0 FAIL**（秘密情報 0 件・不要ファイル 0 件・削除ファイル 0 件・`eigo-quest-v31 → eigo-quest-v32` バンプ確認）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- **既存 E2E テスト PDCA（Task #42 スコープ外）**：`test/test-e2e.py` の `test_task37_records_during_dungeon`（L1621, L1722）が初期 HP `'2'` で意図的不正解を行うため、`calculateQuestionDamage()` が確率的に 2 ダメージ以上を出すと KO となり Task #38 仕様で `#quiz-records-btn` が無効化される確率的フレーク（約 15%）を確認。今後のテスト保守時に初期 HP を `'4'` へ見直すことを推奨。
- **非同期モーダル UI の再発防止**：モーダル送信の非同期コールバック（成功・失敗・reject すべて）では、ボタン復帰やモーダル閉鎖より先にアクティブ参照一致ガード（`if (activeRef !== current) return;`）を評価することを単体回帰テストで常設化した。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：
  - 新設：`js/cloud-sync-ui.js`（763 行、`window.EigoCloudSyncUI`、全 44 関数中最大 43 行、`innerHTML` ゼロ・`textContent` 徹底）、`docs/tasks/42-refactor-cloud-sync-ui.md`
  - 更新：`js/app.js`（3,803 行 → **3,288 行、-515 行**）、`index.html`（`./js/cloud-sync-ui.js` 追加）、`sw.js`（`eigo-quest-v31 → eigo-quest-v32`・`PRECACHE_ASSETS` 追加）、`test/check-static.mjs`、`test/test-unit.mjs`、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/45
- **備考**: 完全な振る舞い不変・`localStorage` / Cloud Firestore / DOM ID / 公開 `window.*` API 後方互換 100% 維持・ファイル削除 0 件。

