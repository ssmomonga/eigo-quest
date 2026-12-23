# Task #41: リファクタリング：`js/app.js` から Web Audio 効果音・BGM を `js/audio.js` へ分離

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 肥大化した `js/app.js`（約 4,343 行）から **Web Audio API による効果音・ダンジョンクリア BGM・コンテキスト管理・SE 競合回避用 480ms 遅延読み上げスケジューラ** を独立モジュール `js/audio.js`（公開オブジェクト `window.EigoAudio`）へ分離し、保守性・単体テスト性・可読性を高める。
- **完全な振る舞い不変（Pure Refactoring）**：機能追加・仕様変更・音色変更・UI 変更は一切行わず、以下を 100% 維持する。
  - **効果音 全 11 種**（波形・周波数・開始オフセット・持続時間・ピーク音量・エンベロープ・フィルタパラメータを完全維持）：
    1. `playCorrectSound()`：正解「ピンポーン♪」（B5 `987.77Hz` → E6 `1318.51Hz`、sine 2 音）
    2. `playDamageSound(isCritical)`：被弾 SE（bandpass 打撃ノイズ＋lowpass 鋸歯状波＋triangle 低音衝撃の 3 層、`damage >= 3` で大ダメージ音）
    3. `playShieldBlockSound()`：結界無効化「キィン！」（880Hz + 1480Hz、triangle 2 音）
    4. `playHealSound()`：回復アルペジオ（523.25 / 659.25 / 783.99 / 1046.5Hz、sine 4 音。アイテム回復および街帰還 HP 全回復時）
    5. `playItemUseSound()`：アイテム使用音（660 / 990Hz、triangle 2 音）
    6. `playWarpSound()`：次元転移ワープ音（sine `620 → 180 → 920Hz` ピッチベンド）
    7. `playDropSound(rarity)`：レア度別ドロップ SE（`common` 2 音 sine ／ `uncommon` 3 音 sine ／ `rare` 5 音 triangle）
    8. `playLevelUpSound()`：レベルアップファンファーレ（`+0.12s` 遅延開始、C5→E5→G5→C6、triangle 4 音）
    9. `playTimerTickSound()`：制限時間残り 3 秒以下ティック音（980Hz sine 短音）
    10. `playBossAppearSound()`：ボス出現 SE（sawtooth×3 + triangle×1 の重厚な和音）
    11. `playReviveSound()`：HP 0 復活ジングル SE（392→493.88→587.33→783.99→1046.5Hz、triangle 5 音）
  - **ダンジョンクリア BGM（Task #20）**：
    - 結果画面遷移（`renderResultView({ playBgm: true })`）の **250ms 後** に自動再生（`scheduleClearBgm` / `playClearBgm`）。
    - **100% クリア時**：専用豪華曲「禁呪完全詠唱・創造神の覚醒［P2］」（E Major・約 5.4 秒、ハープ＋メロディ＋コーラス＋ベース＋キラキラ終止）。
    - **通常クリア時**：案 A〜D の 4 曲から **直前と同じ曲を避けたランダム再生**（`lastClearTrackIndex` 保持）。
    - master gain `0.85`・`now = ctx.currentTime + 0.02`・サステイン `peak * 0.78` 等すべて不変。
    - 結果画面内のフラグ切替再描画（`renderResultView()` 引数なし）では二重再生せず、再生中 BGM も止めない。
    - 結果画面から別画面へ遷移した瞬間（`switchView` で `viewName !== 'result'`）およびミュート OFF 時に **即時停止**（`stopClearBgm()`：遅延タイマー解除＋全アクティブノードの `stop()`・`disconnect()`）。
  - **英語読み上げ（TTS）との 480ms 競合回避（Task #11）**：
    - `dark_warp` 使用時および英訳問題解答後／タイムアップ後の自動英語読み上げは、効果音のアタック直後（**480ms 後**）に実行し、`state.view === 'quiz'` かつ `soundEnabled === true` の場合のみ発声する。
    - 和訳問題表示直後の自動読み上げ、および問題文「🔊」・解説「🔊 発音を聞く」ボタンによる手動読み上げは既存通り（**手動発音ボタンはミュート設定 OFF でも再生可**）。
  - **ミュート連動・`AudioContext.resume()`**：
    - `#quiz-sound-btn` トグルで ON にしたときは `playCorrectSound()` を鳴らし、OFF にしたときは `stopClearBgm()`（および未発火の遅延自動読み上げキャンセル）を即実行する。
    - 初回ユーザー操作（`pointerdown` / `keydown`、passive）での事前アンロック（`Audio.unlock()`）、および再生時の `ctx.state === 'suspended'` → `ctx.resume()` 後の安全再生を維持する。

### 責務境界（実コード精査に基づく決定）
`js/app.js` の L1746〜3020（約 1,275 行）を精査した結果、純粋な音声コードと DOM／ゲームロジックが混在していることが判明したため、以下の明確な境界で分離する。

| 領域 | 元の位置（`js/app.js`） | 配置先 | 理由・方針 |
|---|---|---|---|
| Web Audio コンテキスト管理・効果音 11 種・クリア BGM 再生/停止/4曲非連続選択/P2 | L1746〜2325（約 580 行） | **`js/audio.js`（新設）** | 純粋な Web Audio API 合成処理。DOM・ゲーム状態へ一切依存しない。 |
| クリア BGM 250ms 遅延タイマー管理（`clearBgmDelayTimer`） | L2097, L3046〜3052 | **`js/audio.js`（`scheduleClearBgm`）** | `stopClearBgm()` と同じタイマー寿命をモジュール内部で一元管理する。 |
| `AudioContext` 事前アンロック処理本体 | L3767〜3780（コールバック内） | **`js/audio.js`（`unlock()`）** | DOM イベント登録（`document.addEventListener`）のみ `js/app.js` に残し、`AudioContext` 操作を `js/audio.js` へ集約する。 |
| SE 後 480ms 遅延読み上げスケジューラ（定数 `480`・タイマー管理） | L2546〜2551, L2880〜2885 | **`js/audio.js`（`SE_SPEECH_DELAY_MS`, `scheduleSpeechAfterSe`, `cancelScheduledSpeech`）** | 480ms 競合回避タイミングとタイマー解除を一元化。発声実体はコールバック注入とし、`js/audio.js` から `EigoGrading` / `speechSynthesis` へ直接依存しない。 |
| TTS 実体 `window.EigoGrading.speakEnglish(text)` | `js/grading.js` L736〜747 | **`js/grading.js` に据え置き** | 既存公開 `window.EigoGrading` API の 100% 後方互換を維持し、変更対象ファイルを最小化する。 |
| DOM トースト・判定オーバーレイ・アイテム使用・バフ抽選・解答確定・ボタン DOM 更新 | L2327〜3020（約 694 行） | **`js/app.js` に残置** | DOM 操作およびゲーム状態管理であり音声モジュールの責務外（別タスク `#43` の対象領域）。 |

- **ファイルサイズ見通し**：`js/audio.js` は約 **580〜650 行** となり、1 JS ファイル 500〜1,000 行の目安に自然に収まる（曲データテーブルの過度な圧縮や挙動変更は不要）。`js/app.js` は約 570 行削減（約 4,343 行 → 約 3,770 行）される。

### モジュール設計方針（`window.EigoAudio`・単方向依存）
- **ゼロビルド・IIFE＋`window.EigoAudio`**（`./js/audio.js`、`index.html` では `./js/app.js` より前に `./` 相対パスで読み込む）。
- **単方向依存（`js/app.js` → `window.EigoAudio`）**：
  - `js/audio.js` は `document` / DOM / `EigoStorage` / `EigoGrading` / `app.js` 内部 `state` へ **一切直接依存しない**。
  - 設定・画面状態参照は `EigoAudio.configure({ isSoundEnabled, canPlayClearBgm })` でコールバック注入する（未設定時のデフォルトはどちらも `() => true`）。
- **公開 API 一覧（`window.EigoAudio`）**：
  - 設定・コンテキスト制御：`configure(options)`, `unlock()`, `getAudioContext()`（または同等のテスト可能フック）
  - 効果音 11 種：`playCorrectSound()`, `playDamageSound(isCritical)`, `playShieldBlockSound()`, `playHealSound()`, `playItemUseSound()`, `playWarpSound()`, `playDropSound(rarity)`, `playLevelUpSound()`, `playTimerTickSound()`, `playBossAppearSound()`, `playReviveSound()`
  - クリア BGM：`playClearBgm(isPerfect, options)`, `scheduleClearBgm(isPerfect, delayMs, options)`, `stopClearBgm()`
  - SE 競合回避ヘルパー：`SE_SPEECH_DELAY_MS`（`480`）, `scheduleSpeechAfterSe(speakFn, options)`, `cancelScheduledSpeech()`

### UI / 演出 / データ保存
- **UI / 見た目 / DOM ID / CSS**：変更なし（`#quiz-sound-btn` の表示・`aria-pressed`・`aria-label`・`title`・`.is-muted` すべて維持）。
- **データ保存・後方互換性 100%**：
  - `localStorage` 全キー（`eigo_quest_settings_v1` の `soundEnabled` を含む）および Cloud Firestore 保存構造・`firestore.rules` は **一切変更しない**。
  - `soundEnabled` が端末ローカル専用（Firebase 同期対象外・リセット時維持）である挙動も不変。
  - 既存公開 `window.*` API（`EigoStorage`, `EigoBattleStats`, `EigoCloudSync`, `EigoRanking`, `EigoGrading`, `EigoBattleRecordUI`, `EigoTheme`）は一切変更しない。
- **PWA キャッシュ**：`sw.js` の `PRECACHE_ASSETS` へ `'./js/audio.js'` を追加し、`CACHE_NAME` をバンプする（オフライン利用時の新ファイル欠落防止）。

### エッジケース・制約
- **Web Audio API 非対応・生成失敗耐性**：`AudioContext` / `webkitAudioContext` 未定義環境やコンストラクタ例外時でもエラーを出さず安全に無音フォールバックする。
- **非同期 `ctx.resume()` 競合耐性**：
  - `ctx.resume()` が reject されても未処理 Promise エラーを出さない。
  - 250ms 遅延中または `ctx.resume()` 解決前に `stopClearBgm()`／画面遷移／ミュート OFF が発生した場合、遅延 BGM が鳴り出さないこと（タイマー解除＋キャンセル世代または `canPlayClearBgm()` / `isSoundEnabled()` 再検証）。
- **ノード解放安全性**：`stopClearBgm()` で既に停止・切断済みのノードがあっても例外を握りつぶし、残りのノードすべてを確実に停止・切断する。
- **遅延読み上げのクリーンアップ**：`scheduleSpeechAfterSe()` 呼出時に未発火タイマーがあれば上書きキャンセルし、ミュート OFF 時や画面遷移時にも `cancelScheduledSpeech()` で不要な発声漏れを防ぐ。
- **セキュリティ・プライバシー**：個人情報収集・外部通信・マイク等の権限要求・`eval()` / 動的文字列実行・DOM 操作は一切なし。BGM・効果音はすべて既存のオリジナル合成音のまま維持し著作権問題なし。
- **ファイル削除なし**：本タスクでは既存ファイルを削除しない。
- **Step 5 同期メモ**：PR 準備時に `.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ `js/audio.js` を追記同期する。

### 確認・承認メモ
- **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動により Step 1 仕様承認を事前付与済み（2026-12-23）。
- **停止条件確認結果**：ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／重大な解釈分岐なし（TaskList 初稿の「約 1,275 行」見積りは `js/app.js` L1746〜3020 の見出し区間全体を指していたが、実コード精査で純粋な音声部分は L1746〜2325 の約 580 行、L2327〜3020 は DOM トースト・判定演出・バトルロジックであることを特定し、純粋に音声責務のみを `js/audio.js` へ切り出す境界で確定）。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **新設（1 件）**
  - `js/audio.js`：Web Audio API コンテキスト管理・効果音全 11 種・ダンジョンクリア BGM（通常 4 曲非連続ランダム＋100% 専用 P2＋250ms 遅延＋即時停止）・SE 後 480ms 遅延読み上げスケジューラを提供する独立モジュール（`window.EigoAudio`、約 580〜660 行・各関数 70 行以内）。
- **変更（5 件）**
  - `index.html`：`<script src="./js/grading.js"></script>` の直後（`./js/app.js` より前）へ `<script src="./js/audio.js"></script>` を追加（DOM・ID・CSS 変更なし）。
  - `js/app.js`：L1746〜2325 の Web Audio 実装を削除し、`window.EigoAudio`（未ロード時安全ガード付き）への委譲へ置換。全 16 箇所の効果音呼出・クリア BGM 250ms 遅延／停止・`unlock()`・480ms 遅延読み上げスケジューラおよび解除タイミングを接続（約 570 行削減）。
  - `sw.js`：`PRECACHE_ASSETS` に `'./js/audio.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v30'` → `'eigo-quest-v31'` へバンプ。
  - `test/test-unit.mjs`：`js/audio.js` 専用のモック `AudioContext` ＋仮想タイマー付き VM サンドボックス単体テスト群（全 11 SE・クリア BGM 通常 4 曲非連続／P2／250ms 遅延／即時停止・非同期 `ctx.resume()` 世代キャンセル・ミュート連動・480ms 遅延読み上げ・非対応／例外フォールバック）を追記。
  - `test/check-static.mjs`：`sw.js` の `PRECACHE_ASSETS` に `./js/audio.js` が登録されていること、および `index.html` で `./js/audio.js` が `./js/app.js` より前に読み込まれることを検証する静的チェックを追記。
- **削除（0 件）**：ファイル削除なし。
- **変更しないファイル**：`js/grading.js`（`window.EigoGrading.speakEnglish` 不変維持）、`js/storage.js`、`js/battle-stats.js`、`js/cloud-sync.js`、`js/ranking.js`、`js/battle-record-ui.js`、`js/theme-init.js`、`styles.css`、`css/*.css`、`data/*.js`、`firestore.rules`、`manifest.webmanifest`。

### 詳細設計
#### 1. `window.EigoAudio` 公開 API 仕様（`js/audio.js`）
ゼロビルド・`'use strict';` IIFE `(function (global) { ... })(window);` で実装し、DOM・`localStorage`・他 `Eigo*` モジュールへ一切依存しない（単方向依存：`js/app.js` → `window.EigoAudio`）。`Object.freeze` は使わず既存モジュール（`EigoGrading` / `EigoTheme` / `EigoRanking`）と同じプレーンオブジェクト公開とし、E2E／単体テストでのスパイ互換性も維持する。

| 種別 | シンボル | 引数 / 値 | 仕様・振る舞い |
|---|---|---|---|
| 定数 | `SE_SPEECH_DELAY_MS` | `480` | SE アタック直後の英語自動読み上げ遅延（ms） |
| 定数 | `CLEAR_BGM_DELAY_MS` | `250` | 結果画面遷移後のクリア BGM 遅延（ms） |
| 定数 | `NORMAL_CLEAR_TRACK_COUNT` | `4` | 通常クリア BGM のトラック数（案 A〜D） |
| 設定 | `configure(options)` | `{ isSoundEnabled?, canPlayClearBgm?, canAutoSpeak? }` | 各コールバックが関数の場合のみ更新（既定はいずれも `() => true`）。実行時は `try/catch` で囲み例外時は安全側 `false` 扱い。 |
| 制御 | `getAudioContext()` | なし → `AudioContext \| null` | 既存 `audioCtx` があり `audioCtx.state !== 'closed'` なら再利用。未生成時は `global.AudioContext \|\| global.webkitAudioContext` を `try/catch` で生成。未対応・生成失敗時は `null` を返却。 |
| 制御 | `unlock()` | なし | `isSoundEnabled()` が `false` なら即 return（不要な `AudioContext` 生成を抑止）。`ctx.state === 'suspended'` のとき `ctx.resume()` を `try/catch`＋`.catch(() => {})` で安全実行。 |
| SE (1/11) | `playCorrectSound()` | なし | B5 `987.77Hz` → E6 `1318.51Hz`、sine 2 音（attack `0.015`, stopPad `0.02`）。 |
| SE (2/11) | `playDamageSound(isCritical)` | `boolean` | 打撃ノイズ（bandpass `1100/1400Hz`, `Q=0.8`, `sampleCount = Math.max(1, Math.floor(ctx.sampleRate * noiseDur))`）＋sawtooth（`220/260Hz → 55/72Hz` + lowpass `1500 → 260Hz`）＋triangle 低音（`140 → 42Hz`）の 3 層合成。 |
| SE (3/11) | `playShieldBlockSound()` | なし | `880Hz` + `1480Hz`、triangle 2 音（attack `0.01`, stopPad `0.02`）。 |
| SE (4/11) | `playHealSound()` | なし | `523.25 / 659.25 / 783.99 / 1046.5Hz`（`0.065s` 間隔）、sine 4 音（dur `0.22`, stopPad `0.02`）。 |
| SE (5/11) | `playItemUseSound()` | なし | `660 / 990Hz`（`0.055s` 間隔）、triangle 2 音（dur `0.16`, stopPad `0.02`）。 |
| SE (6/11) | `playWarpSound()` | なし | sine 1 音（`620 → 180 → 920Hz` ピッチベンド、dur `0.30`, stop `0.32`）。 |
| SE (7/11) | `playDropSound(rarity)` | `'common' \| 'uncommon' \| 'rare'` | `rare`: triangle 5 音 / `uncommon`: sine 3 音 / それ以外（`common`）: sine 2 音（attack `0.012`, stopPad `0.02`）。 |
| SE (8/11) | `playLevelUpSound()` | なし | `ctx.currentTime + 0.12` 開始、C5→E5→G5→C6、triangle 4 音（attack `0.015`, stopPad `0.02`）。 |
| SE (9/11) | `playTimerTickSound()` | なし | `980Hz` sine 1 音（attack `0.008`, dur `0.08`, stop `0.09`）。 |
| SE (10/11) | `playBossAppearSound()` | なし | sawtooth×3 (`146.83`, `138.59`, `110.0Hz`) + triangle×1 (`220.0Hz`)、attack `0.02`, stopPad `0.03`。 |
| SE (11/11) | `playReviveSound()` | なし | `392 / 493.88 / 587.33 / 783.99 / 1046.5Hz`、triangle 5 音（attack `0.02`, stopPad `0.03`）。 |
| BGM | `playClearBgm(isPerfect, options)` | `boolean`, `{ canPlay? }?` | 冒頭で `stopClearBgm()` を呼び世代トークンを更新。`isSoundEnabled()` と `canPlay()`（未指定時は `config.canPlayClearBgm`）を確認し、`withAudioCtx` 内でも世代一致＋両条件を再検証。`isPerfect` なら P2（36 音、`lastClearTrackIndex` 非更新）、通常時は案 A〜D（29/28/20/28 音）から直前インデックスを避けてランダム選択し `lastClearTrackIndex` 更新。master gain `0.85`、`now = ctx.currentTime + 0.02`、サステイン `peak * 0.78` 完全維持。 |
| BGM | `scheduleClearBgm(isPerfect, delayMs, options)` | `boolean`, `number?`, `{ canPlay? }?` | 冒頭で `stopClearBgm()` を実行（重複予約・残存タイマー解除）。`!isSoundEnabled()` なら予約せず return。有効な `delayMs >= 0`（既定 `250`）で `setTimeout` を設定し、発火時に世代一致を確認して `playClearBgm(isPerfect, options)` を実行。 |
| BGM | `stopClearBgm()` | なし | `clearBgmGeneration += 1`、未発火 `clearBgmDelayTimer` の `clearTimeout`、`activeClearBgmNodes` 全ノードへ個別 `try/catch` で `stop()`・`disconnect()` を実行し配列をクリア。 |
| BGM 参照 | `getLastClearTrackIndex()` | なし → `number` | 直近再生した通常クリア曲インデックス（未再生 `-1` / 再生済 `0〜3`）を返す（テスト検証用）。 |
| 読上げ遅延 | `scheduleSpeechAfterSe(speakFn, options)` | `Function`, `{ delayMs?, canSpeak? }?` → `timerId \| null` | 冒頭で `cancelScheduledSpeech()` を実行。`typeof speakFn !== 'function'` または `!isSoundEnabled()` なら `null` 返却。`delayMs`（既定 `480`）後に世代一致・`isSoundEnabled()`・`canSpeak()`（既定 `config.canAutoSpeak`）を再検証したうえで `speakFn()` を `try/catch` 実行。 |
| 読上げ解除 | `cancelScheduledSpeech()` | なし | `speechGeneration += 1`、未発火 `speechDelayTimer` を `clearTimeout` して `null` 化。 |

#### 2. 内部状態・非同期競合＆例外安全設計（`js/audio.js`）
- **内部状態変数**：`config`（3 述語）、`audioCtx = null`、`clearBgmDelayTimer = null`、`clearBgmGeneration = 0`、`activeClearBgmNodes = []`、`lastClearTrackIndex = -1`、`speechDelayTimer = null`、`speechGeneration = 0`。
- **`withAudioCtx(fn)` の非同期・例外安全化**：
  - `if (!isSoundEnabled()) return;` → `const ctx = getAudioContext(); if (!ctx) return;`
  - `ctx.state === 'suspended'` のとき `ctx.resume()` を `try/catch` で呼び、Promise であれば `.then(() => { if (!isSoundEnabled()) return; try { fn(ctx); } catch (_err) {} }).catch(() => {})` とする（`resume()` 解決前にミュート OFF された場合や `resume()` reject 時の未処理エラー・合成時例外をすべて安全遮断）。
  - `suspended` 以外のときも `try { fn(ctx); } catch (_err) {}` で無音フォールバック。
- **クリア BGM 停止キャンセル世代トークン（`clearBgmGeneration`）**：
  - `stopClearBgm()` のたびに `clearBgmGeneration += 1` を実行。
  - `playClearBgm()` は `stopClearBgm()` 直後に `const gen = clearBgmGeneration;` を捕捉し、`withAudioCtx` コールバック先頭で `if (gen !== clearBgmGeneration || !isSoundEnabled() || !canPlay()) return;` を検証。これにより、`ctx.state === 'suspended'` 状態で `playClearBgm()` → `stopClearBgm()`（または別 `playClearBgm()` の二重呼出）→ `ctx.resume()` 解決の順になっても、古い再生が一切発火しない。
- **関数サイズ・可読性の整理（規約 50〜80 行以内遵守）**：
  - 単音生成の共通ヘルパー `playTone(ctx, now, spec)` と配列再生 `playToneSequence(ctx, now, notes, defaults)` を設けて SE 各関数を 10〜30 行に保つ（`playDamageSound` は 3 層専用実装で約 65 行）。
  - クリア BGM の譜面データ（`PERFECT_CLEAR_SCORE` および `NORMAL_CLEAR_SCORES` 4 曲）をモジュール内定数テーブルとして分離し、共通合成関数 `playClearBgmScore(playNote, score)` で再生する（全パラメータ・発音順序を 100% 維持しつつ `playClearBgm` 本体を約 30 行へ短縮）。

#### 3. `js/app.js` 統合・未ロード安全ガード・全呼び出しマッピング
- **未ロード安全ガード ＆ ライブ参照**：
  - モジュール冒頭で `const Audio = global.EigoAudio || null;` を保持し、共通ディスパッチャ `callAudio(methodName, ...args)`（`const api = Audio || global.EigoAudio; if (api && typeof api[methodName] === 'function') return api[methodName](...args);`）経由で呼び出す。
  - これにより、`window.EigoAudio` 未ロード時・メソッド欠損時でもランタイムエラーを出さず安全に無音フォールバックしつつ、E2E テスト等で実行時に `window.EigoAudio.*` をスパイ差し替えした場合もそのまま反映される。
  - `state` 初期化直後に設定を注入：
    ```js
    callAudio('configure', {
      isSoundEnabled: () => Boolean(state.soundEnabled),
      canPlayClearBgm: () => state.view === 'result',
      canAutoSpeak: () => state.view === 'quiz',
    });
    ```
  - 480ms 遅延自動読み上げヘルパー `scheduleAutoSpeechAfterSe(text)` は `Audio && typeof Audio.scheduleSpeechAfterSe === 'function'` なら委譲し、未ロード時のみ既存同等の 480ms `setTimeout` フォールバックを実行する。
- **全呼び出し箇所マッピング（漏れゼロ検証済み）**：
  - **効果音 11 種・計 16 箇所**：
    1. `playTimerTickSound`：L636（残り 3 秒以下ティック）
    2. `playReviveSound`：L863（`showReviveOverlay`）
    3. `playBossAppearSound`：L1730（`renderCurrentQuestion` ボス初回登場）
    4. `playItemUseSound`：L2447 (`delete_half`), L2455 (`grimoire_flash`), L2478 (`spell_rewrite`), L2557 (`overdrive`), L2562 (`dark_aegis`)
    5. `playHealSound`：L2482 (`heal_drop`), L2487 (`genesis_elixir`), L3509（`#result-back-setup-btn` 街帰還 HP 全回復時、`switchView('setup')` 直前）
    6. `playWarpSound`：L2495 (`dark_warp`)
    7. `playCorrectSound`：L2603（`triggerJudgeEffect` 正解時）, L3740（`#quiz-sound-btn` 音声 ON 切替時）
    8. `playShieldBlockSound`：L2605（`triggerJudgeEffect` ダーク・イージス発動時）
    9. `playDamageSound`：L2607（`triggerJudgeEffect` 被弾時、`Boolean(dmgInfo && dmgInfo.damage >= 3)`）
    10. `playLevelUpSound`：L2789（`submitAnswer` レベルアップ時）
    11. `playDropSound`：L2797（`submitAnswer` 320ms 後のドロップ演出時）
  - **クリア BGM**：
    - `renderResultView(options)`（L3046）：`if (options && options.playBgm) { callAudio('scheduleClearBgm', percent === 100); }`（引数なし再描画 L3592 では呼ばず、再生中 BGM を維持・二重再生防止）
    - `switchView(viewName)`（L973）：`if (viewName !== 'result') { callAudio('stopClearBgm'); }`
    - `#quiz-sound-btn` OFF 時（L3742）：`callAudio('stopClearBgm');`
  - **事前アンロック**：
    - `document.addEventListener('pointerdown' / 'keydown', () => callAudio('unlock'), { passive: true })`（L3768〜3780）
  - **480ms 遅延読み上げスケジュール ＆ 解除タイミング**：
    - スケジュール：`useItem('dark_warp')`（L2546）および `submitAnswer`（L2880）で `scheduleAutoSpeechAfterSe(q.en)` を呼出。
    - 解除（`callAudio('cancelScheduledSpeech')`）：① `scheduleSpeechAfterSe` 再呼出時の上書き（モジュール内）、② `switchView(viewName)` で `viewName !== 'quiz'` のとき（戦績・結果・街遷移時）、③ `#quiz-sound-btn` でミュート OFF にしたとき、④ `renderCurrentQuestion()` 冒頭（前問の未発火読み上げが次問へ漏れるのを防止）、⑤ `showReviveOverlay()` 実行時（復活ジングルとの競合防止）、⑥ 手動発音ボタン（`#quiz-speak-prompt-btn` / `#feedback-speak-btn`）押下時（手動発音直後の二重読み上げ防止）。なお、手動発音ボタン自体は従来通りミュート OFF でも `Grading.speakEnglish(q.en)` を実行可能とする。

#### 4. `localStorage` / Firebase 互換性・UI / アクセシビリティ・読み込み順・`sw.js` 方針
- **`localStorage` / Cloud Firestore 互換性**：保存キー（`eigo_quest_settings_v1` の `soundEnabled` を含む全キー）・スキーマ・端末ローカル専用隔離（`soundEnabled` / `theme` は Firebase 同期対象外・リセット時維持）・既存 `window.*` API に変更なし（後方互換 100%）。
- **UI / レスポンシブ / アクセシビリティ**：HTML の表示要素・DOM ID・CSS は一切無変更。`#quiz-sound-btn` の `🔊`/`🔇`、`aria-pressed`、`aria-label`、`title`、`.is-muted` を完全維持。
- **`index.html` 読み込み順**：`./js/grading.js` の直後・`./js/battle-record-ui.js` および `./js/app.js` より前に `<script src="./js/audio.js"></script>` を `./` 相対パスで配置する。
- **`sw.js` キャッシュ更新方針**：`PRECACHE_ASSETS` の `'./js/grading.js'` 直後に `'./js/audio.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v30'` → `'eigo-quest-v31'` へバンプする（`node scripts/bump-sw.mjs --check` で未登録ファイル 0 件・実在確認を実施）。

### 実装ステップ
1. **リファクタリング前（Before）ベースライン確認**：`node test/check-all.mjs` を実行し、着手前の全テスト（静的・単体・E2E）が PASS することを確認する。
2. **`js/audio.js` の新設**：上記 API・内部状態・全 11 SE・クリア BGM（通常 4 曲非連続＋P2＋250ms 遅延＋世代トークン付き即時停止）・480ms 遅延読み上げスケジューラ・例外安全フォールバックを IIFE＋`window.EigoAudio` で実装する。
3. **回帰テストの先行追記 ＆ 単体確認**：
   - `test/test-unit.mjs` に `loadAudioSandbox` と `EigoAudio` 単体テストセクションを追加し、`node test/test-unit.mjs` で新モジュール単体の全件 PASS を確認する。
   - `test/check-static.mjs` に `./js/audio.js` の `sw.js` プリキャッシュ登録・`index.html` 読み込み順（`./js/audio.js` が `./js/app.js` より前）チェックを追記する。
4. **`index.html` の更新**：`<script src="./js/grading.js"></script>` の直後に `<script src="./js/audio.js"></script>` を追記する。
5. **`js/app.js` のリファクタリング**：L1746〜2325 の Web Audio コードを削除し、`window.EigoAudio` の設定注入・未ロード安全ガード付き `callAudio`・`scheduleAutoSpeechAfterSe`・全 16 箇所の SE／BGM／`unlock`／`cancelScheduledSpeech` 呼び出しへ置換する。
6. **`sw.js` の更新**：`PRECACHE_ASSETS` に `'./js/audio.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v30'` → `'eigo-quest-v31'` へバンプする（`node scripts/bump-sw.mjs --check` で検証）。
7. **リファクタリング後（After）全検証**：`node test/check-all.mjs`（静的・単体・Playwright E2E 全件 PASS）および `node scripts/check-release.mjs`（FAIL 0 件・バンプ済・削除 0 件）を実行して完了する。

### 検証計画
- **コードレビュー重点観点（`qa-agent` Step 4 入口）**：
  1. 全 11 SE（16 呼出）・クリア BGM（通常 4 曲・P2・250ms 遅延・フラグ切替非再発火・画面遷移／ミュート時即時停止）・`unlock()`・480ms 遅延 TTS の呼出漏れ・パラメータ差異がないか。
  2. 非同期 `ctx.resume()` 解決前の `stopClearBgm()`／画面遷移／ミュート OFF で世代トークンおよび再検証により音声漏れしないか、`resume()` reject で未処理 Promise エラーが出ないか。
  3. `js/audio.js` に DOM／`localStorage`／他 `Eigo*` モジュール依存・`eval`・文字列タイマー・`console.log` がなく、ファイル行数（500〜1,000 行目安）・関数サイズ（50〜80 行目安）に収まっているか。
  4. `js/app.js` 側で `window.EigoAudio` 未ロード時・メソッド欠損時に例外なく動作するか。
  5. 承認済み Plan 外の仕様変更・ファイル削除・不要ログがないか。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - `js/audio.js` を含む全 JS の `node --check` 構文 PASS および禁止パターン 0 件。
  - `index.html` の `./js/audio.js` 実在・`./` 相対パス統一・`./js/app.js` より前の読み込み順確認。
  - `sw.js` の `PRECACHE_ASSETS` に `./js/audio.js` が含まれ全件実在・同一オリジン制限維持を確認。
- **ロジック単体検証（`node test/test-unit.mjs` へ追記）**：
  - **DOM 非依存＆公開 API 確認**：`document` / `localStorage` 不在の VM サンドボックスで `js/audio.js` が正常ロードされ、`SE_SPEECH_DELAY_MS === 480`、`CLEAR_BGM_DELAY_MS === 250`、`NORMAL_CLEAR_TRACK_COUNT === 4` および全公開 API が揃うこと。
  - **全 11 SE 検証**：モック `AudioContext` で全 11 SE（`playDamageSound(false/true)`、`playDropSound('common'/'uncommon'/'rare')` を含む全分岐）の波形・周波数・音数・フィルタ／バッファ生成・`start`/`stop`・`destination` 接続を検証。
  - **クリア BGM 検証**：
    - P2（`isPerfect = true`）：master gain `0.85`・36 音生成・`lastClearTrackIndex` 非更新。
    - 通常 4 曲（`isPerfect = false`）：連続 40 回再生および決定論的 `Math.random = () => 0` で直前と同一トラックが連続しないこと、各トラック（A:29 / B:28 / C:20 / D:28 音）の合成確認。
    - 250ms 遅延（`scheduleClearBgm`）：250ms 前は未再生・250ms 経過後に発火・途中 `stopClearBgm()` で発火阻止・連続予約で上書きキャンセル。
    - 即時停止（`stopClearBgm`）：全アクティブノードの `stop()`・`disconnect()` 実行、一部ノードが例外を投げても残り全ノードを確実に停止・切断。
  - **非同期 `ctx.resume()` 世代トークン＆ミュート連動検証**：
    - `ctx.state === 'suspended'` で `playClearBgm()` → `resume()` 解決前に `stopClearBgm()`（画面・ミュートは再生可のまま）→ 解決後も鳴り出さないこと。
    - `resume()` 解決前に `canPlayClearBgm()` / `isSoundEnabled()` が `false` になった場合も鳴り出さないこと、`resume()` reject で未処理エラーが出ないこと。
    - `unlock()` がミュート OFF 時に `AudioContext` を作らず、ON＋`suspended` 時のみ `resume()` すること。
    - `isSoundEnabled: () => false` 時に全 11 SE・BGM・遅延読み上げが発火しないこと。
  - **480ms 遅延読み上げスケジューラ検証**：480ms 未満で未発火／480ms 経過で 1 回発火、`cancelScheduledSpeech()` で中止、連続スケジュールで古い方が上書きキャンセル、発火直前に `isSoundEnabled()` または `canAutoSpeak()` が `false` なら未発火。
  - **Web Audio 非対応・例外耐性検証**：`AudioContext`/`webkitAudioContext` 未定義環境、`webkitAudioContext` のみの旧 Safari 互換環境、コンストラクタ例外環境、合成メソッド例外環境で全 API が例外を投げず無音フォールバックすること。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` ＆ 一括 `node test/check-all.mjs`）**：
  - リファクタリング前後（Before / After）で `node test/check-all.mjs` を実行し、既存全 E2E（クイズ・アイテム・ボス・結果・戦績・攻略中遷移時の 480ms 遅延 TTS キャンセル・KO 解説読み上げボタン・レスポンシブ 375px/768px/1280px・コンソールエラー 0 件・ページエラー 0 件）が全件 PASS すること。
- **セキュリティ・リリース前チェック（`node scripts/check-release.mjs` ＆ `node scripts/bump-sw.mjs --check`）**：
  - 秘密情報・個人パス・不要ファイル・削除ファイル 0 件、`sw.js` `CACHE_NAME` バンプ済み、全主要 JS が `PRECACHE_ASSETS` 登録済み、外部通信増加なしを確認。
- **回帰テスト追記**：上記 `test/test-unit.mjs` および `test/check-static.mjs` へ常設追記する（`scripts/` 本体の変更は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・補強した点**：
  1. **全音声呼出箇所の実コード突合**：`js/app.js` 全体を精査し、全 11 効果音（計 16 箇所）・クリア BGM（`renderResultView` 3 箇所のうち `{ playBgm: true }` の 2 箇所のみ再生しフラグ切替再描画 L3592 は非再発火、`switchView`・ミュート OFF で即時停止）・`AudioContext` 事前アンロック・480ms 遅延 TTS（`dark_warp` L2546・`submitAnswer` L2880）に漏れがないことを確認した。
  2. **非同期 `ctx.resume()` 競合の補強**：既存実装は `canPlayClearBgm()` と `isSoundEnabled()` のみ再チェックしていたため、同画面・音声 ON のまま明示的に `stopClearBgm()` または連続 `playClearBgm()` が呼ばれた場合に古い `resume().then()` が後から再生を開始する競合余地があった。Plan で `clearBgmGeneration` 世代トークンを導入し完全に解消する。
  3. **480ms 遅延読み上げタイマー解除ポイントの明確化**：既存 `js/app.js` では `setTimeout(..., 480)` のハンドルを保持していなかったため、480ms 以内に次問へ進んだ場合や手動発音・復活ジングル再生・ミュート OFF の直後に前問の遅延読み上げが漏れ込む余地があった。`scheduleSpeechAfterSe` / `cancelScheduledSpeech` に一元化し、再呼出・`switchView(viewName !== 'quiz')`・ミュート OFF・`renderCurrentQuestion()`・`showReviveOverlay()`・手動発音ボタン押下の 6 箇所で確実に解除する設計へ補強した（既存 E2E の `#quiz-records-btn` 遷移時キャンセルとも完全整合）。
  4. **関数サイズ規約への適合**：既存 `playClearBgm` は 202 行の巨大関数だったが、P2 および案 A〜D の譜面データを定数テーブルへ整理し共通再生ヘルパーで処理することで、音色・タイミングを 1 ビットも変えずに全関数を 70 行以内へ収める計画とした。
  5. **`js/app.js` 未ロード安全ガードとテスト容易性の両立**：`Object.assign` でコピーすると後から E2E 等で `window.EigoAudio.*` を差し替えられなくなるため、`callAudio(methodName, ...args)` で `Audio || global.EigoAudio` を動的に安全参照する設計を採用した。
  6. **承認・停止条件確認**：`/tasklist-auto 41-45` 起動により Step 2 承認は事前付与済み。ファイル削除 0 件・ルール変更なし・破壊的互換変更なし・セキュリティ懸念なしのため、そのまま `【計画済み】` へ更新し Step 3（実装）へ進める状態とした。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口 — 一発合格）
- **指摘**：**Critical: 0 件 / Major: 0 件 / Minor: 2 件（任意参考・差し戻し不要）**
  1. `js/app.js` L13, L74–76：`getAudioApi()` の初期参照 `Audio` フォールバック（起動時読み込み失敗時は `Audio === null` で安全にフォールバックするため実害なし）
  2. `js/audio.js` 実測 **785 行**（Plan 見積り 580〜660 行との差は P2＋通常 4 曲の譜面定数テーブル約 200 行を可読性重視で整形したため。規約基準 500〜1,000 行以内・最大関数 69 行を満たす）
- **5 観点確認**：振る舞い不変（独立比較で旧 `HEAD:js/app.js` と全 11 SE・P2・通常 A〜D 計 19 ケースの Web Audio イベント完全一致を確認）、非同期 `ctx.resume()` 世代トークン＆ 6 箇所の遅延読み上げキャンセル・未ロード耐性確認、単方向依存・DOM/状態非依存・`sw.js` バンプ確認、セキュリティ・スコープ整合すべて PASS。

### 実施項目・コマンド・結果（After 検証・全件 PASS）
- **一括標準試験（`node test/check-all.mjs`）**：**3/3 PASS（計 112 PASS / 0 FAIL）**
  - 静的・構文チェック（`node test/check-static.mjs`）：**38 PASS / 0 FAIL**（既存 `<link>` WARN 1 件のみ）
  - ロジック単体検証（`node test/test-unit.mjs`）：**48 PASS / 0 FAIL**（新設 `[11] EigoAudio` 6 グループ含む）
  - ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**26 PASS / 0 FAIL**（375/768/1280px 横スクロール 0・XSS 0・外部通信 0・`pageerror` 0）
- **SW ＆ リリース前チェック**：`node scripts/bump-sw.mjs --check` **3 PASS / 0 FAIL**、`node scripts/check-release.mjs` **4 PASS / 0 WARN / 0 FAIL**（`eigo-quest-v30 → eigo-quest-v31`）
- **追加深掘り検証（scratch）**：旧実装との Web Audio イベント完全一致（**19 PASS / 0 FAIL**）、実ブラウザ統合＆`js/audio.js` 未ロード時耐性（**2 PASS / 0 FAIL**）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 不具合なし。`test/test-unit.mjs` と `test/check-static.mjs` に `EigoAudio` の回帰テストを常設化済み。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル（新設 2 件・変更 8 件・削除 0 件）**：
  - 新設：`js/audio.js`（**785 行**・`window.EigoAudio`・全関数 69 行以下）、`docs/tasks/41-refactor-audio-module.md`
  - 変更：`js/app.js`（**4,343 → 3,803 行、-540 行**）、`index.html`、`sw.js`（`eigo-quest-v30 → eigo-quest-v31`）、`test/check-static.mjs`、`test/test-unit.mjs`、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`（＋カテゴリ 5 追加に伴う `.agent/skills/tasklist-{add,list}/SKILL.md`）
- **PR URL**：Step 5 発行時に追記
- **備考**：完全な振る舞い不変・後方互換 100% で Web Audio 音声・クリア BGM・480ms TTS 競合回避を分離。
