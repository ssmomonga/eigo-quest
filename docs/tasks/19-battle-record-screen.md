# Task #19: 戦績画面の作成（ステータス・累計戦績・連続ダンジョンランキング）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- #19（ステータス画面）と旧 #25（ランキング画面）および既存の学習記録（問題一覧）を統合し、冒険の成果と学習進捗をひと目で振り返れる **「戦績画面」** を作成する。
- **街画面（`#view-setup`）の簡略化と導線**：
  - 街画面のステータスカードは **Lv・称号・主人公名・HP** のみに簡略化する（累計EXP・EXPバー・次Lvまで・所持アイテムは戦績画面へ移設／名前未設定時の入力フォームは維持）。
  - 街画面上部のアクションバー（`？ ヘルプ` 等と同列）に **`🏆 戦績`** ボタンを新設する。
  - 戦績画面上部には常に **`← 街に戻る`** ボタンを配置する。
- **戦績画面の4タブ構成**（スマホ 375px 対応）：
  1. **タブ① ステータス（初期表示）**
     - **基本ステータス**：主人公名、Lv、称号、累計EXP、次Lvまでの必要EXP（＋EXPバー／Lv.50時は MAX 表記）、HP（ハート10個）、所持アイテム（全8種・**レア度非表示**）
     - **累計戦績（6項目）**：
       - **クリア階層数**：1セット＝1階層クリアごとに `+1`（※現行の 1ダンジョン＝3階層・1階層＝10体構造を維持。クリアしたダンジョン累計数は不要）
       - **戦闘数**：戦ったモンスターの数（雑魚1体＝`+1`、ボス1体＝`+1`。アイテム「ダーク・ワープ」で逃げた場合はカウントしない。ボス戦は途中離脱・HP 0 でも1問以上逃げずに戦っていれば1体＝`+1`）
       - **最高連続戦闘数**：街に戻らず連続して戦ったモンスター数の歴代最高（ボスも1体、ダーク・ワープは加算しないが連続は維持、街帰還または HP 0 で1連戦終了）
       - **ボス撃破累計数**：10問目ボス［HP 3］を倒した累計数
       - **パーフェクトクリア回数**：通常／苦手モードで1セット正答率 100% クリアした回数
       - **力尽きた回数**：HP 0 で街へ強制帰還した回数
     - **学習サマリー**：
       - **累計解答数（解いた問題数）**（ボス戦は HP 3 のため最低3問以上、ミス・時間切れ含む／ダーク・ワープ除外）＋ **通算正答率**
       - **挑戦済み問題数**（`○ / 全問数`）、**直近10回平均正答率**、**マスター数**、**苦手数**
     - **解放済み称号リスト**：全11段階のうち到達済みの称号を一覧表示（未解放は `？？？`、**次の称号までの必要Lvは非表示**。HP 0 ペナルティで一時的に Lv ダウンしても一度解放した称号は保持）
  2. **タブ② 日別・順位**
     - **カレンダー形式の日別記録（日本時間 JST）**：
       - 月切替（`◀ YYYY年M月 ▶`）および日付セルの学習量に応じた濃淡色表示。
       - 日付タップ（初期表示は当日選択）で下部詳細パネルに **解いた問題数（累計・学習サマリー準拠）**・**正答率**・**クリア階層数（潜った階層数）** を表示する。
     - **連続ダンジョンランキング（自分の歴代ベスト・上位10件保存＆表示）**：
       - 1回の連続冒険（街出発 → 街帰還 `🏠` または HP 0 強制帰還 `💀`）ごとに累計戦績の対象すべてを記録・表示する。
       - 表示項目：順位（1〜3位は 🥇🥈🥉）、クリア階層数、連続戦闘数、ボス撃破数、パーフェクト回数、連戦獲得EXP、最後のダンジョン名と階層、日付（JST `YYYY/MM/DD`）、終了理由（`🏠帰還` / `💀力尽き`）。
       - 並び替え切替対応：クリア階層数順／連続戦闘数順／ボス撃破数順／パーフェクト回数順／獲得EXP順（初期ソートは **クリア階層数降順 → 連続戦闘数 → 獲得EXP → 新しい順**）。
  3. **タブ③ 図鑑**（内部トグル切替＋5系統フィルタ＋達成率バー）
     - **ダンジョン踏破図鑑（100種）**：1階層以上クリアで登録。到達階層・クリア回数・**初回踏破日時［JST］**・**初回踏破時のプレイヤーLv** を記録・表示（3階層すべてクリアで `👑` 完全踏破）。
     - **ボス撃破図鑑（100体）**：ヘッダーにボス撃破累計数＋発見数（`○ / 100体`）。撃破済みは画像（WebP／`fallbackSvg`）＋ボス名＋撃破回数＋出現ダンジョン名＋**初回撃破日時［JST］**＋**初回撃破時のプレイヤーLv** を表示、未撃破はシルエット＋`？？？`（※モンスター側のレベル数値は既存仕様通り非表示。将来の #26 WebP追加で自動的に実画像化）。
  4. **タブ④ 問題一覧**
     - 既存の `#view-records`（過去10回 `○`/`●` 一覧・絞り込み・苦手復習・リセットボタン）を統合する。

### UI / 演出 / データ保存
- **レスポンシブ**：スマホ 375px を基準に4タブ・カレンダー・ランキング・図鑑カードが崩れず快適に操作できること。
- **新規 `localStorage` キー**：`eigo_quest_battle_stats_v1` を新設する（既存キー `eigo_quest_history_v1`, `eigo_quest_xp_v1` 等との完全互換性を維持）。
- **Firebase 同期**：Cloud Firestore `users/{uid}/save/profile` に `battleStats` を同期する（未ログイン時はゲストモードで `localStorage` のみ完結）。
  - サイズ上限管理：日別カレンダーは **最大 1,095日（古い順自動トリム）**、ランキングは **上位10件** とし、合計最大約 50KB 程度に収める。
- **オートセーブ連携**：進行中の連戦データ（クリア階層数・連続戦闘数・ボス撃破数・パーフェクト回数・連戦獲得EXP・直前クリアダンジョン・現在ボスとの戦闘済みフラグ）をオートセーブへ保持し、中断再開や破棄時の記録を保護する。
- **リセット機能（「戦績をリセット」）**：
  - 既存の Lv・EXP・HP・アイテム・バフ・オートセーブに加え、新設の **累計戦績・連続ダンジョンランキング・ダンジョン／ボス図鑑・日別カレンダー** も初期化する（過去10回成績・フラグ・主人公名は保持）。
  - 「成績をリセット」は従来通り過去10回分の正誤履歴のみ初期化する。

### エッジケース・制約
- **後方互換・移行**：導入前ユーザーの既存データは維持し、新規統計項目のみ `0` 起算とする（解放済み称号および学習サマリーの挑戦済み問題数・直近10回平均正答率・マスター数・苦手数は既存データから即時反映）。
- **復習モードの扱い**：「間違えた問題だけ復習」モード（`recordHistory === false`）は統計・カレンダー・ランキング・図鑑の加算対象外とする（ただし HP 0 強制帰還時のみ「力尽きた回数 +1」を行い、進行中の連戦があれば確定する）。
- **ダーク・ワープの扱い**：ダーク・ワープで回避した敵は戦闘数・連続戦闘数・累計解答数に加算しない（連続戦闘自体は途切れず維持）。
- **ボス戦の戦闘数カウント**：ボス戦は途中離脱・HP 0 となった場合でも、1問以上逃げずに戦っていれば戦闘数・連続戦闘数に 1体＝`+1` とする（重複加算防止のため現在ボスとの戦闘済みフラグで管理）。
- **個人情報・セキュリティ**：個人情報の収集・保存・外部送信は行わない。`localStorage` / Firestore 復元時は必ず型・範囲・許可値のバリデーションと異常値フォールバックを行い、描画時は `textContent` または `escapeHtml()` により XSS を完全防止する。
- **タイムゾーン**：日別カレンダーの日付キー・ランキング日付・図鑑の初回踏破／撃破日時はすべて日本時間（JST）基準で扱う。

### 確認・承認メモ
- 人へ確認した論点・決定事項：
  - 街画面ステータスカードの簡略化範囲（Lv・称号・主人公名・HP のみ）と `🏆 戦績` ボタン配置で合意。
  - 戦績画面を4タブ構成（ステータス／日別・順位／図鑑／問題一覧）とし、累計戦績6項目（クリアしたダンジョン累計数は不要・クリア階層数を採用）、学習サマリー（累計解答数＋通算正答率＋既存指標）、解放済み称号リスト（次の称号までの必要Lvは非表示）で確定。
  - 日別カレンダー詳細（解いた問題数・正答率・クリア階層数）および連続ダンジョンランキング（累計戦績の全項目を記録・表示、上位10件、並び替え切替あり）で確定。
  - ダンジョン100種／ボス100体図鑑に初回踏破・撃破日時［JST］と初回時のプレイヤーLvを追加記録・表示することで確定。
  - 「戦績をリセット」の対象に新設データ（累計戦績・ランキング・図鑑・日別カレンダー）を含めることで確定。
  - **ユーザー承認メモ**：「細部・UI詳細は動く実装を見ながら再考予定（2026-12-15 承認）」

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

### 仕様検収メモ（エッジケース補強・既存テスト影響・事前モック方針）
- **感性要素の事前静的モック省略**：ユーザー承認メモ（「細部・UI詳細は動く実装を見ながら再考予定」）に基づき、事前の静的プレビュー HTML モックは省略し、本 Plan 承認後ただちに動作する本体実装（Step 3）へ進む。
- **既存常設テストへの影響と互換設計**：
  - `test/check-static.mjs` の `REQUIRED_IDS`（`view-records`, `records-list`, `setup-level-card`, `setup-player-name` 等）および **ID 重複禁止チェック** に適合させるため、戦績画面のルート ID は既存 `#view-records` を維持し、タブ④「問題一覧」内に既存 DOM ID（`#records-list`, `#filter-chapter`, `#filter-pattern`, `#filter-flag`, `#filter-status-group`, `#records-practice-weak-btn`, `#records-reset-level-btn`, `#records-reset-btn`, `#stat-attempted`, `#stat-accuracy`, `#stat-weak`, `#stat-mastered`）を保持する。タブ①「ステータス」の学習サマリーには別 ID（`#br-summary-*`）を割り当て ID 重複を防ぐ。
  - 街画面ステータスカード（`#setup-level-card`）から移設・削除する要素（`#setup-level-next`, `#setup-exp-fill`, `#setup-total-exp`, `#setup-item-strip`）は `REQUIRED_IDS` に含まれず、`js/app.js` 側も null ガード済みのため既存テストを壊さない。
  - `test/test-e2e.py` の `test_records_view_integrity()` は `#view-records` / `#records-list` / `#filter-chapter` を参照するため完全互換を維持しつつ、新たに `#records-open-btn`（`🏆 戦績`）からの実遷移・4タブ検証・375/768/1280px 横スクロール検証・XSS 検証を追加する。
- **検収で補強した重要エッジケース**：
  1. **結果画面再描画による二重カウント防止**：`renderResultView()` は結果画面でフラグ切替した際にも再呼び出しされる（`js/app.js` L3189）ため、`sess.clearRecorded` ガードを導入し、クリア階層数・パーフェクト回数・日別カレンダー・ダンジョン図鑑を **1セットにつき厳密に1回のみ** 加算する。
  2. **結果画面での離脱・オートセーブ破棄時の連戦データ保護**：進行中ラン（`currentRun`）を `eigo_quest_battle_stats_v1` にも永続化し、①「街に戻る」押下時、②HP 0 強制帰還時、③オートセーブ「破棄」押下時、④結果画面でアプリ終了した後の次回起動時（オートセーブなし＆`currentRun` 残存時）のいずれでも取りこぼしなくランキング確定を行う（0戦闘かつ0階層の空ランは登録しない）。
  3. **ボス戦の戦闘数（1体＝`+1`）重複防止**：セッション＆オートセーブへ `bossEngaged` フラグを追加し、10問目ボス戦でダーク・ワープ以外の解答（正解・不正解・時間切れ）が初回発生した瞬間のみ `totalBattles += 1`・`currentRun.battles += 1` を行う（HP 3 を削り切るまで何問戦っても、途中敗北しても正確に 1体＝`+1`）。
  4. **Task #32（ボス報酬撃破時まとめ加算）との整合**：ボス 1〜2 撃目（`isBossHit`）は `currentRun.gainedExp` に加算せず、3撃目撃破（`isBossDefeated`）で一括加算された `totalBossReward` を加算する。途中敗北時は保留 EXP 破棄と整合する。
  5. **自己採点ボタン（`handleOverrideCorrect`）との整合**：日本語文字入力で「自分の訳は合っていた」を押した際、`totalCorrect` と当日分 `daily[dateKey].c` を `+1` 補正する API（`overrideLastAnswerToCorrect()`）を用意する。
  6. **JST 固定の決定論的タイムスタンプ変換**：端末タイムゾーン（CI の UTC や海外環境）に依存せず、常に `timestampMs + 9 * 60 * 60 * 1000` の UTC フィールドから日本時間（`YYYY-MM-DD` / `YYYY/MM/DD` / `YYYY/MM/DD HH:mm`）を算出する。
  7. **既存ユーザー移行時の解放済み称号補完**：`unlockedTitleMaxIndex` 未保存の既存ユーザーでも、起動時・読み込み時に `Math.max(stored, Math.floor(currentLevel / 5))` で現在 Lv までの称号を即座に解放済み反映し、以降は HP 0 ペナルティで Lv ダウンしても単調増加で保持する。
  8. **「戦績をリセット」後の戦績画面即時再描画**：既存コードではリセット後に `renderLevelCard()` のみ実行していたため、戦績画面表示中であれば `BattleRecordUI.renderActiveTab()` および `renderAutosaveBanner()` も即座に再描画する。
  9. **インラインイベント禁止・図鑑画像最適化**：ボス図鑑の未撃破枠は WebP 通信を行わず `boss.fallbackSvg` のシルエット表示とし、撃破済み WebP は `<img loading="lazy" decoding="async">` ＋ キャプチャフェーズ `error` イベント委譲で SVG フォールバックを行う（`onerror="..."` 属性は禁止）。
  10. **アイテムレア度・モンスターLv・次称号Lv の非表示徹底**：タブ①アイテム欄にレア度表記なし、タブ①称号一覧に次称号の必要Lv表記なし、タブ③ボス図鑑にモンスター側 `boss.level` 表記なし（初回撃破時のプレイヤーLvのみ表示）。

### 変更対象ファイル
- **新規作成（モジュール分割により `js/app.js` / `js/storage.js` / `styles.css` の肥大化を防止）**
  - `js/battle-stats.js`（約 420〜520 行）：`window.EigoBattleStats` — `eigo_quest_battle_stats_v1` の永続化・サニタイズ・JST 変換・累計戦績6項目・累計解答/正解数・解放済み称号・日別カレンダー（最大1,095日）・連続ダンジョンランキング（上位10件・5軸ソート）・ダンジョン/ボス図鑑・進行中ラン（`currentRun`）・クラウドスナップショット入出力。
  - `js/battle-record-ui.js`（約 550〜700 行）：`window.EigoBattleRecordUI` — 戦績画面4タブ切替、タブ①ステータス・タブ②日別カレンダー＆ランキング・タブ③ダンジョン/ボス図鑑の DOM 描画とイベント処理（XSS 対策・アクセシビリティ対応・エラー委譲）。
  - `css/battle-record.css`（約 400〜520 行）：戦績画面専用のスタイル（4タブ・累計戦績カード・称号リスト・JSTカレンダー濃淡・ランキングカード・図鑑カード・375/768/1280px レスポンシブ）。`styles.css` の `:root` CSS 変数を再利用。
- **既存ファイル変更**
  - `index.html`：
    - `<head>` に `<link rel="stylesheet" href="./css/battle-record.css" />` を追加。
    - `#view-setup` の `.setup-top-actions` に `🏆 戦績` ボタン（`#records-open-btn`）を追加。
    - `#setup-level-card` を Lv・称号・主人公名（＋未設定時フォーム）・HP のみに簡略化（EXPバー・累計EXP・次Lv・所持アイテムを撤去）。
    - `#view-records` を4タブ戦績画面構造（上部 `← 街に戻る` `#records-back-setup-btn`、4タブ `role="tablist"`、タブ①〜③コンテナ＋タブ④内に既存問題一覧 DOM を収容）へ拡張。
    - `<script>` 末尾へ `./js/battle-stats.js` と `./js/battle-record-ui.js` を単方向依存順で追加。
  - `styles.css`：`.setup-top-actions` 右側ボタングループ（`🏆 戦績`＋`？ ヘルプ`）と簡略化 `#setup-level-card` の最小限の調整のみ実施（戦績画面本体スタイルは `css/battle-record.css` へ分離）。
  - `js/storage.js`（約 +30 行）：`notifyExternalChange(reason)` 公開、`exportCloudSnapshot()` / `importCloudSnapshot()` / `hasLocalProgress()` / `resetBattleRecord()` へ `EigoBattleStats` 連携フックを追加（総行数 1,000 行以内を維持）。
  - `js/cloud-sync.js`（約 +15 行）：`isSameProgress()` に `battleStats` の主要サマリー比較を追加。
  - `js/app.js`（約 +90 行）：`🏆 戦績` / `← 街に戻る` 遷移、`startQuizSession` / `submitAnswer` / `handleOverrideCorrect` / `renderResultView` / `resultBackSetupBtn` / `autosave`（`bossEngaged` 保持・破棄時ラン確定）/ 起動時未確定ラン確定＆称号同期 / リセット確認文言更新＆再描画 / Firebase 同期後再描画のフック追加。
  - `sw.js`：`PRECACHE_ASSETS` に `./css/battle-record.css`, `./js/battle-stats.js`, `./js/battle-record-ui.js` を追加し、`CACHE_NAME` を `eigo-quest-v25` → `eigo-quest-v26` へバンプ。
  - `test/check-static.mjs`：`css/battle-record.css` のブレース整合性チェック追加、`REQUIRED_IDS` へ `#records-open-btn` / `#records-back-setup-btn` 追加。
  - `test/test-unit.mjs`：`js/battle-stats.js` を読み込み対象へ追加し、累計戦績・JST日付境界・1,095日トリム・ランキング上位10件＆5軸ソート・図鑑（初回日時/Lv/3階層完全踏破）・解放済み称号保持・異常データ耐性・クラウドスナップショット往復の単体テストを追加。
  - `test/test-e2e.py`：街画面簡略化確認・`🏆 戦績` 遷移・4タブ切替（ステータス／カレンダー＆ランキング／図鑑トグル＆5系統フィルタ／問題一覧）・実戦闘（雑魚＋ボス撃破＋街帰還＋HP 0 帰還）からの戦績反映・リセット・375/768/1280px 横スクロールなし・戦績データへの XSS 耐性の E2E テストを追加。
  - `scripts/bump-sw.mjs`・`scripts/check-release.mjs`：`css/*.css` をコアファイル／アプリ本体ファイル判定対象へ追加（将来の CSS 漏れ検知防止）。
- **削除ファイル**：なし（既存ファイル削除ゼロ）。

### 詳細設計

#### 1. モジュール依存関係と `<script>` 読み込み順（ゼロビルド・単方向依存）
```text
data/chapters.js, data/dungeons.js, data/monsters.js
        │
        ▼
  js/storage.js (EigoStorage)
        │
        ▼
  js/battle-stats.js (EigoBattleStats) ──→ EigoStorage.notifyExternalChange()
        │
        ├──→ js/firebase-config.js → js/cloud-sync.js (EigoCloudSync)
        ├──→ js/grading.js (EigoGrading)
        └──→ js/battle-record-ui.js (EigoBattleRecordUI)
                    │
                    ▼
              js/app.js (画面制御・バトル統括)
```
- `index.html` の `<script>` 順：
  1. Firebase SDK（既存3本）
  2. `./data/chapters.js`, `./data/dungeons.js`, `./data/monsters.js`
  3. `./js/storage.js`
  4. `./js/battle-stats.js`
  5. `./js/firebase-config.js`, `./js/cloud-sync.js`, `./js/grading.js`
  6. `./js/battle-record-ui.js`
  7. `./js/app.js`

#### 2. データ構造（`localStorage` キー `eigo_quest_battle_stats_v1` ＆ Firestore `battleStats`）
```js
{
  v: 1,
  totals: {
    clearedFloors: 0,      // 累計クリア階層数 (0..999999)
    totalBattles: 0,       // 累計戦闘数 (0..999999)
    bestStreakBattles: 0,  // 最高連続戦闘数 (0..999999)
    bossDefeats: 0,        // ボス撃破累計数 (0..999999)
    perfectClears: 0,      // パーフェクトクリア回数 (0..999999)
    defeats: 0,            // 力尽きた回数 (0..999999)
    totalAnswered: 0,      // 累計解答数 (0..9999999)
    totalCorrect: 0,       // 累計正解数 (0..totalAnswered)
  },
  unlockedTitleMaxIndex: 0, // 0..10（到達した最高称号インデックス・Lvダウンでも保持）
  daily: {
    // キー: JST 'YYYY-MM-DD'（最大 1,095 日。超過時は日付昇順で最古から自動トリム）
    // 値: { a: number(解答数), c: number(正解数 <= a), f: number(クリア階層数) }
  },
  ranking: [
    // 最大 10 件（初期ソート順：clearedFloors DESC → battles DESC → gainedExp DESC → endedAt DESC）
    // {
    //   id: string,
    //   endedAt: number (epoch ms),
    //   clearedFloors: number,
    //   battles: number,
    //   bossDefeats: number,
    //   perfectClears: number,
    //   gainedExp: number,
    //   lastDungeonId: string | null,
    //   lastDungeonName: string (<= 40文字),
    //   lastFloorLabel: string (<= 20文字),
    //   endReason: 'return' | 'ko'
    // }
  ],
  dungeons: {
    // キー: 'd001'..'d100'（DUNGEONS 定義に存在するIDのみ許可）
    // 値: { maxFloor: 1..3, clears: number, firstAt: number(epoch ms), firstLv: 1..50 }
  },
  bosses: {
    // キー: 'b_d001'..'b_d100'（BOSSES 定義に存在するIDのみ許可）
    // 値: { defeats: number, firstAt: number(epoch ms), firstLv: 1..50 }
  },
  currentRun: null, // 進行中ラン（未確定保護用。スキーマは ranking 要素と同等、確定時に null）
  lastAnswerDateKey: null, // 直近解答の JST 日付キー（自己採点補正用）
}
```
- **データ容量見積もり**：日別 1,095日（約 28KB）＋図鑑 200件（約 13KB）＋ランキング 10件（約 2.5KB）＝最大約 **45KB**（Firestore 1ドキュメント 1MB 上限に対して十分な余裕）。
- **バリデーション・異常値フォールバック**（`sanitizeBattleStats(raw)`）：
  - 破損 JSON・配列・プリミティブ・負数・`NaN`・`Infinity`・想定外キーをすべて安全にクランプまたは破棄して初期構造へ補完する。
  - `daily` キーは `/^\d{4}-\d{2}-\d{2}$/` に一致する実在日付のみ許可し、`c <= a` を保証、1,095件超過時は最古から削除。
  - `dungeons` / `bosses` キーは `EIGO_QUEST_DUNGEONS.DUNGEONS` / `EIGO_QUEST_MONSTERS.BOSSES` のホワイトリストに含まれる ID のみ受理。
  - `ranking` は最大 10 件へトリムし、`endReason` は `'return'` または `'ko'` のみ許可。
- **後方互換性 ＆ Firebase 同期**：
  - `EigoStorage.exportCloudSnapshot()` に `battleStats: EigoBattleStats.exportSnapshot()` を追加（`schemaVersion: 1` のままオプショナルフィールド拡張で既存クラウドデータと完全互換）。
  - `EigoStorage.importCloudSnapshot(snapshot)` で `snapshot.battleStats` があればサニタイズ読込、無ければ初期値＋現在 EXP の Lv から称号解放同期を実行。
  - `EigoBattleStats` のすべての永続化更新時に `EigoStorage.notifyExternalChange('battleStats')` を呼び出し、既存の 300ms デバウンス自動同期へ自動統合する。
  - 個人情報（氏名・メール・端末ID 等）は一切含めない。

#### 3. JST 変換・統計更新ルール（`js/battle-stats.js`）
- **JST 変換関数**：
  - `getJstDateKey(ms)`：`new Date(ms + 9 * 3600 * 1000)` の `UTCFullYear/UTCMonth/UTCDate` から `YYYY-MM-DD` を生成。
  - `formatJstDate(ms)`：`YYYY/MM/DD`（ランキング表示用）。
  - `formatJstDateTime(ms)`：`YYYY/MM/DD HH:mm`（図鑑の初回踏破／撃破日時表示用）。
- **バトル中フック**：
  - `startNewRun(dungeonState)`：未確定 `currentRun` があれば先に `finalizeCurrentRun('return')` で確定したうえで新規 `currentRun` を作成。
  - `recordAnswer(isCorrect, nowMs)`：`totals.totalAnswered += 1`、`isCorrect` なら `totalCorrect += 1`、`daily[jstKey]` の `a` / `c` を加算（1,095日上限維持）、`lastAnswerDateKey` 保存。
  - `overrideLastAnswerToCorrect()`：`totals.totalCorrect += 1`（`<= totalAnswered`）、`daily[lastAnswerDateKey].c += 1`（`<= a`）。
  - `recordBattle(dungeonState)`：`totals.totalBattles += 1`、`currentRun.battles += 1`、`totals.bestStreakBattles = Math.max(...)`、現在ダンジョン情報更新。
  - `recordRunExp(gainedExp)`：`currentRun.gainedExp += gainedExp`（雑魚正解時・ボス撃破時のみ呼ぶ）。
  - `recordBossDefeat(bossId, dungeonId, playerLevel, nowMs)`：`totals.bossDefeats += 1`、`currentRun.bossDefeats += 1`、`bosses[bossId]` 更新（初回のみ `firstAt`, `firstLv` 記録）。
  - `recordFloorClear({ dungeonState, isPerfect, playerLevel, nowMs })`：`totals.clearedFloors += 1`、`currentRun.clearedFloors += 1`、`daily[jstKey].f += 1`、`isPerfect` なら `totals.perfectClears += 1` & `currentRun.perfectClears += 1`、`dungeons[dungeonId]` 更新（`maxFloor = Math.max(prev, floorIndex + 1)`, `clears += 1`, 初回のみ `firstAt`, `firstLv` 記録）。
  - `finalizeCurrentRun(endReason, nowMs)`：`currentRun` が存在し `battles > 0 || clearedFloors > 0` なら `ranking` に追加・デフォルト順ソート・上位10件トリムし、`currentRun = null` にして永続化。
  - `recordDefeatAndFinalizeRun(nowMs)`：`totals.defeats += 1` ＋ `finalizeCurrentRun('ko', nowMs)`（復習モード中の HP 0 でも実行）。
  - `syncUnlockedTitles(level)`：`unlockedTitleMaxIndex = Math.max(unlockedTitleMaxIndex, Math.min(10, Math.floor(level / 5)))`。
  - `getSortedRanking(sortKey)`：`'floors' | 'battles' | 'bosses' | 'perfects' | 'exp'` の 5 軸で非破壊ソートした配列を返す。

#### 4. UI / アクセシビリティ / レスポンシブ設計（`index.html`・`js/battle-record-ui.js`・`css/battle-record.css`）
- **街画面（`#view-setup`）**：
  - 上部アクションバー `.setup-top-actions` に右側グループ（`🏆 戦績` `#records-open-btn` ＋ `？ ヘルプ` `#help-open-btn`）を配置（タップ高さ 44px 相当、`touch-action: manipulation`）。
  - `#setup-level-card` は主人公名（＋未設定時フォーム）、`Lv.X`、称号、HP ハート10個のみのコンパクト表示へ整理。
- **戦績画面（`#view-records`）共通ヘッダー＆4タブ**：
  - 上部に `← 街に戻る`（`#records-back-setup-btn`）とページ見出し `🏆 戦績`。
  - 4タブバー（`role="tablist"`, `grid-template-columns: repeat(4, minmax(0, 1fr))`、最小高さ 44px、`aria-selected` 連動）：
    1. `ステータス`（初期選択）
    2. `日別・順位`
    3. `図鑑`
    4. `問題一覧`
- **タブ① ステータス**：
  - 基本ステータスカード（主人公名、Lv、称号、累計EXP、EXPバー＋次Lvまで［Lv.50時は `最大レベル到達！`］、HP ハート10個）。
  - 所持アイテム（全8種・アイコン＋名前＋`○/3`＋短い説明、**レア度表記・色分けなし**）。
  - 累計戦績6項目（2列×3行カード：クリア階層数・戦闘数・最高連続戦闘数・ボス撃破累計数・パーフェクトクリア回数・力尽きた回数）。
  - 学習サマリー（累計解答数・通算正答率・挑戦済み問題数・直近10回平均正答率・マスター数・苦手数）。
  - 解放済み称号リスト（全11段階、解放済みは称号名［現在装備中バッジ付き］、未解放は `🔒 ？？？`、**次の称号までの必要Lvは非表示**）。
- **タブ② 日別・順位**：
  - **JST 日別カレンダー**：月切替（`◀ YYYY年M月 ▶`、未来月への進行ボタンは disabled）、7列グリッド、解答数に応じた 5 段階濃淡（`0` / `1〜9` / `10〜29` / `30〜59` / `60+`）＋件数ドット／テキスト補助（色だけに頼らない）、初期選択は当日（JST）。選択日の下部詳細パネルに「解いた問題数」「正答率」「クリア階層数」を表示。
  - **連続ダンジョンランキング（歴代上位10件）**：並び替えセレクト／チップ（クリア階層数順／連続戦闘数順／ボス撃破数順／パーフェクト回数順／獲得EXP順）。各行に順位（1〜3位は 🥇🥈🥉）、クリア階層数、連続戦闘数、ボス撃破数、パーフェクト回数、連戦獲得EXP、最後のダンジョン名と階層、日付（JST `YYYY/MM/DD`）、終了理由（`🏠帰還` / `💀力尽き`）。0件時は空状態メッセージを表示。
- **タブ③ 図鑑**：
  - 上部切替トグル（`🗺️ ダンジョン図鑑` / `👑 ボス図鑑`）＋達成率バー（ダンジョン：`踏破 ○/100・完全踏破 △`、ボス：`発見 ○/100体・撃破累計 □体`）＋5系統フィルタ（すべて／洞窟／塔・遺跡／森・異界／城塞／学校）。
  - **ダンジョン図鑑（100種）**：1階層以上クリアで解放（3階層すべてで `👑` 完全踏破）、到達階層・クリア回数・初回踏破日時［JST］・初回踏破時プレイヤーLv を表示。未踏破は `？？？`。
  - **ボス図鑑（100体）**：撃破済みは WebP 画像（`loading="lazy" decoding="async"`、読込失敗時はキャプチャ委譲で `fallbackSvg` へ切替）または `fallbackSvg`＋ボス名＋撃破回数＋出現ダンジョン名＋初回撃破日時［JST］＋初回撃破時プレイヤーLv を表示（**モンスター側レベル非表示**）。未撃破は `fallbackSvg` のシルエット表示＋`？？？`。
- **タブ④ 問題一覧**：
  - 既存の統計バー・絞り込みUI・苦手復習ボタン・問題一覧・リセットボタン（「戦績をリセット」「成績をリセット」）をそのまま収容し、操作・イベント・DOM ID の後方互換を維持。
- **キーボード・セキュリティ・レスポンシブ**：
  - 戦績画面での `Esc` は既存モーダル（ヘルプ・クラウド競合）に干渉しない範囲で安全動作。タブボタンはキーボードフォーカス・Enter/Space 切替対応。
  - すべての動的文字列（主人公名・ダンジョン名・階層名・ボス名等）は `textContent` または `escapeHtml()` 経由で出力し、XSS を完全防止。
  - 375px / 768px / 1280px で `overflow-x: clip`・横スクロールゼロを確認。

### 実装ステップ（順序）
1. **`js/battle-stats.js` 新設**：`eigo_quest_battle_stats_v1` のスキーマ・サニタイザ・JST 変換・累計/日別/ランキング/図鑑/称号/進行中ラン・クラウドスナップショット API を実装。
2. **`js/storage.js`・`js/cloud-sync.js` 連携**：`notifyExternalChange` 追加、クラウドスナップショット入出力・`hasLocalProgress`・`resetBattleRecord`・`isSameProgress` へ `EigoBattleStats` を統合。
3. **`index.html`・`css/battle-record.css`・`styles.css` 更新**：街画面の簡略化＆`🏆 戦績` ボタン配置、戦績画面（`#view-records`）の4タブ構造・スタイル実装、`<link>` / `<script>` 読み込み順更新。
4. **`js/battle-record-ui.js` 新設**：4タブ制御・ステータス／カレンダー＆ランキング／図鑑の描画・イベント委譲・画像エラーフォールバックを実装。
5. **`js/app.js` 連携フック追加**：バトル進行（開始・解答・自己採点・ボス撃破・クリア・街帰還・HP 0 帰還・オートセーブ保存/復元/破棄・起動時確定・戦績リセット・クラウド同期再描画）を `EigoBattleStats` / `EigoBattleRecordUI` へ接続。
6. **`sw.js` ＆ 運用スクリプト更新**：`PRECACHE_ASSETS` に新規3ファイルを追加、`node scripts/bump-sw.mjs` で `CACHE_NAME` を `eigo-quest-v26` へバンプ、`scripts/bump-sw.mjs`・`scripts/check-release.mjs` に `css/*.css` 検査を追加。
7. **常設テスト拡張＆実行**：`test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` に Task #19 の回帰テストケースを追記し、`node test/check-all.mjs` および `node scripts/check-release.mjs` の全件 PASS を確認。

### 検証計画（Step 4 `qa-agent` 向け）
1. **コードレビュー重点観点（5観点）**：
   - バグ・エッジケース：結果画面フラグ切替時の二重カウントなし、ボス戦 HP 3 での戦闘数重複なし、Task #32 保留 EXP との一致、ダーク・ワープ除外、復習モード除外（HP 0 力尽きのみ計上）、結果画面離脱後の起動時ラン確定、自己採点補正。
   - セキュリティ：`escapeHtml()` / `textContent` 徹底、インラインハンドラ 0 件、`localStorage` / Firestore 異常値サニタイズ、個人情報非収集。
   - 規約・構成：ゼロビルド・IIFE＋`window.*`・`./` 相対パス統一・単方向依存・`sw.js` プリキャッシュ＆バンプ・各ファイル規模（目安 500〜1,000 行）。
   - UI/UX・制約：レア度非表示（ヘルプ＆戦績アイテム）、次称号Lv非表示、モンスターLv非表示、375px タップ性・色以外の手掛かり・確認ダイアログ。
2. **静的・構文チェック（`node test/check-static.mjs`）**：
   - 全 JS（`js/battle-stats.js`, `js/battle-record-ui.js` 含む）の `node --check`、CSS（`styles.css` & `css/battle-record.css`）のブレース一致、`index.html` の ID 重複 0 件＆必須 ID 完備、`sw.js` `PRECACHE_ASSETS` 実在、禁止パターン 0 件。
3. **ロジック単体・異常データテスト（`node test/test-unit.mjs`）**：
   - JST 変換の境界時刻テスト（UTC `14:59:59` vs `15:00:00` で日付が切り替わること）。
   - 累計戦績6項目・累計解答数/通算正答率・自己採点補正・ダーク・ワープ非加算・ボス 1体＝`+1` 重複防止。
   - 日別カレンダー 1,095日上限トリム（1,100日分投入時に古い5日分が削除され最新1,095日が残ること）。
   - 連続ダンジョンランキング 15件投入時の上位10件保持＆5軸ソート切替の正確性。
   - ダンジョン図鑑（1〜3階層到達・`👑` 完全踏破・初回日時/Lvの不変保持）＆ボス図鑑（初回日時/Lv・撃破回数累積）。
   - 解放済み称号の単調増加（Lv.10 到達後 HP 0 で Lv.9 へ落ちても Lv.10 称号が解放維持されること）。
   - 破損 JSON・負数・`NaN`・`Infinity`・未知ダンジョン/ボスID・不正日付キーからの安全なフォールバック、および `exportCloudSnapshot` / `importCloudSnapshot` / `resetBattleRecord` 往復検証。
4. **ブラウザ E2E・レスポンシブ・セキュリティ検証（`python3 test/test-e2e.py` ＋ `node test/check-all.mjs`）**：
   - 街画面簡略化確認（EXPバー・所持アイテム非表示、Lv・称号・主人公名・HP 表示、`🏆 戦績` ボタン表示）。
   - `🏆 戦績` クリック → 4タブ切替（ステータス／日別・順位［月切替・日付選択・ランキングソート］／図鑑［ダンジョン⇔ボス切替・5系統フィルタ］／問題一覧［既存絞り込み・フラグ切替］）→ `← 街に戻る`。
   - 実プレイ統合フロー：雑魚戦＋10問目ボス撃破（3撃目）→ クリア → 街帰還 → 戦績画面にクリア階層数・戦闘数・ボス撃破数・カレンダー当日・ランキング1位・ダンジョン図鑑・ボス図鑑が反映されること、さらに HP 0 帰還で力尽きた回数＋`💀力尽き` ランキングが記録され、「戦績をリセット」で新設データ含め初期化（過去10回履歴は保持）されること。
   - **レスポンシブ検証**：**375px / 768px / 1280px** の各幅で、戦績画面の全 4 タブ（ステータス・日別/順位・図鑑・問題一覧）および簡略化後の街画面に横スクロール（`scrollWidth <= clientWidth + 1`）が発生しないこと。
   - **セキュリティ検証**：`eigo_quest_battle_stats_v1` のランキング（`lastDungeonName`, `lastFloorLabel`）や主人公名に `<img src=x onerror="window.__xss=9">` 等を仕込んで戦績画面 4 タブすべてを開いてもスクリプト不発・無害テキスト表示であること、許可ドメイン以外への外部通信 0 件、`pageerror` 0 件。
5. **リリース前チェック（`node scripts/check-release.mjs`）**：秘密情報・不要ファイル・無承認削除なし、`sw.js` バンプ確認。

### 設計セルフレビュー
- [x] 変更範囲が本リポジトリ（`/home/antigravity/ssmomonga/eigo-quest`）内に収まっているか
- [x] ゼロビルド静的PWA・外部依存ゼロ（Firebase 公式 SDK 例外）・IIFE＋`window.*`・`./` 相対パス統一・単方向依存を守っているか
- [x] `js/app.js` / `js/storage.js` / `styles.css` の肥大化を抑え、新規モジュール（`js/battle-stats.js`, `js/battle-record-ui.js`, `css/battle-record.css`）へ責務分離できているか
- [x] `localStorage` / Firestore 後方互換・異常値サニタイズ・XSS 対策・個人情報非収集・`sw.js` プリキャッシュ＆バンプが網羅されているか
- [x] 既存常設テストへの影響と追加回帰テスト（静的・単体・E2E・375/768/1280px・セキュリティ）が具体化されているか
- [x] 無承認のファイル削除を含まない計画になっているか

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
- **実施方式**：`/swarm` 指定により独立 `qa-agent` 3体並列（①5観点コードレビュー／②静的・単体・データ互換・セキュリティ／③Playwright 実ブラウザ・レスポンシブ・UI・XSS）を実施 → Major 4件＋Minor 7件を `code-agent` へ1往復差し戻し修正 → 独立 `qa-agent` で最終再検証を実施し **合格（Critical 0 / Major 0）**。

### コードレビュー記録（5観点・1往復目差し戻し → 解消確認済み）
- **Major-1（解消済み）**：`js/battle-stats.js` のタイムスタンプ上限チェック欠落（`1e20` 等で `NaN/NaN/NaN` 出力）→ `MAX_TIMESTAMP_MS`・`parseValidTimestamp`・`Invalid Date` フォールバック追加で解消。
- **Major-2（解消済み）**：`js/app.js` の完了済み／破損オートセーブ自動破棄時（`renderAutosaveBanner` / `resumeFromAutosave`）に `BattleStats.finalizeCurrentRun('return')` 未呼び出し → 両経路へ追加し解消。
- **Major-3（解消済み）**：`js/cloud-sync.js` の `docRef.set(snapshot, { merge: true })` による Firestore ネストマップ再帰マージで、リセット・1,095日トリム後の削除キーが再読込で復活する不具合 → `docRef.set(snapshot)`（フル上書き）へ修正し解消。
- **Major-4（解消済み）**：`js/app.js` `appendNextBossQuestion()` で単一形式オートセーブ再開後にボス追加問題がランダム形式へブレる不具合＆`test/test-e2e.py` のフレイキー失敗 → 単一形式維持＋E2E 側ガード・`--disable-dev-shm-usage` 付与で解消。
- **Minor 対応済み（7件）**：`perfectClears <= clearedFloors` タイポ修正、`sanitizeDailyMap` の有効日先行抽出、`overrideLastAnswerToCorrect` の冪等性ガード、旧クラウド互換比較（`exp` 由来レベル補完）、WAI-ARIA `role="group"` 統一、主要ボタン・ナビ 44px ＆ `touch-action: manipulation`、カレンダー2000年1月下限ガード、リセット確認文言追記、および `test/test-unit.mjs` への回帰テスト追記。
- **最終残存 Minor（2件・ブロッカーなし）**：① 2100年末の9時間 JST 境界差（`Date.UTC(2100,11,31,23,59,59)` → `+9h`）、② `sanitizeTotals` での改ざん `totals.perfectClears` の `clearedFloors` クランプ（通常プレイ非発生）。

### 最終試験結果（全件 PASS・2026-12-16 再検証）
| 試験種別 | コマンド | 結果 | 主な確認内容 |
|---|---|---|---|
| 一括標準試験 | `node test/check-all.mjs` | **3/3 PASS（計 59 PASS / 0 FAIL）** | 静的・単体・E2E の一括実行 |
| └ 静的・構文 | `node test/check-static.mjs` | **22 PASS / 0 FAIL** | JS 11本構文・CSS 2本ブレース・HTML ID 重複 0（207件）／必須 ID 46件・SW 19件・禁止パターン 0 |
| └ 単体・回帰 | `node test/test-unit.mjs` | **21 PASS / 0 FAIL** | JST 境界・1,095日トリム・ランキング5軸・図鑑不変・称号保持・タイムスタンプ上限・Firestore フル上書き＆旧クラウド互換 |
| └ ブラウザ E2E | `python3 test/test-e2e.py` | **16 PASS / 0 FAIL** | 街画面簡略化・4タブ・実戦闘（ボス撃破/フラグ非重複/街帰還/HP0帰還/図鑑/リセット）・375/768/1280px 横スクロール 0・XSS 0・外部通信 0 |
| リリース前検証 | `node scripts/check-release.mjs` | **4 PASS / 0 WARN / 0 FAIL** | 秘密情報 0・不要ファイル 0・削除 0・`sw.js` バンプ（`v25 → v26`） |
| 深掘りセキュリティ／互換 | `scratch/verify-task19-security-compat.mjs` | **12 PASS / 0 FAIL** | 破損 JSON・プロトタイプ汚染・旧クラウド互換・Firestore 最大容量実測（`battleStats` 58.32KB／フル snapshot 82.19KB＝1MB比 8.03%） |
| 深掘りブラウザ／UI | `scratch/qa_task19_browser_test.py` | **9 PASS / 0 FAIL** | 未撃破ボス WebP 通信 0 件・撃破済み WebP 実描画＆SVG フォールバック・ダークワープ＆復習モード除外・主要ボタン 44px 実測・`pageerror` 0・許可外通信 0 |

### PDCA メモ
- **得られた教訓**：Firestore の `{ merge: true }` はマップ型フィールド（日別ログ・図鑑マップ等）をキー単位で削除できないため、完全スナップショット保存ではフル上書き（`set(snapshot)`）を選ぶ必要がある。今回 `test/test-unit.mjs` にフル上書きの回帰テストを常設化済み。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **主な実装内容**：
  - **新設モジュール（3ファイル・削除ゼロ）**：`js/battle-stats.js`（`window.EigoBattleStats`：戦績永続化・サニタイズ・JST変換・累計戦績6項目・日別カレンダー最大1,095日・連続ダンジョンランキング上位10件5軸ソート・ダンジョン100種／ボス100体図鑑［初回日時JST＆初回Lv］・進行中ラン保護）、`js/battle-record-ui.js`（`window.EigoBattleRecordUI`：4タブ切替・カレンダー・ランキング・図鑑描画・画像フォールバック委譲）、`css/battle-record.css`（375/768/1280px レスポンシブ専用スタイル）。
  - **街画面簡略化＆戦績画面統合**：`index.html`・`styles.css`・`js/app.js` で街画面ステータスカードを Lv・称号・主人公名・HP のみに簡略化し、上部アクションバーへ `🏆 戦績` ボタンを新設。`#view-records` を 4タブ構成（①ステータス／②日別・順位／③図鑑／④問題一覧［既存 DOM ID 維持］）へ拡張。
  - **データ同期・PWA・テスト拡充**：`js/storage.js`・`js/cloud-sync.js` へ `eigo_quest_battle_stats_v1` と Firestore フル上書き同期を統合。`sw.js` の `PRECACHE_ASSETS` へ新規3ファイルを追加し `CACHE_NAME` を `eigo-quest-v25 → eigo-quest-v26` へバンプ。`test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py`・`scripts/bump-sw.mjs`・`scripts/check-release.mjs` に Task #19 の回帰テスト・`css/*.css` 検査を追記。
  - **仕様書・タスク同期**：`.agent/rules/eigo-quest-spec.md` へ新規モジュール・キー・戦績画面・リセット仕様を同期し、`TaskList.md` へ #19 の `【PR作成済み】` 反映（および新規タスク #33 追加）。
- **品質保証**：`/swarm` 並列 `qa-agent`（コードレビュー・単体セキュリティ・Playwright 実ブラウザ）→ Major 4件＋Minor 7件を 1往復修正 → 独立 `qa-agent` 最終再検証で **Critical 0 / Major 0・全試験 PASS**（`check-all.mjs` 59/59、`check-release.mjs` 4/4、深掘り検証 21/21）。
