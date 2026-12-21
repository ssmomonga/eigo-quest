# Task #40: HP 3以下時のピンチ演出（画面色変化など）

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- プレイヤーの HP が **3 以下** のピンチ状態を、ハートゲージだけでなく画面四辺の色変化（赤系ビネット）と小バッジで直感的に伝え、中学1年生が「そろそろ回復アイテムを使おう」「あと1問ミスしたら力尽きる！」と RPG の緊張感・判断しやすさを味わえるようにする。
- **対象画面（40-1 = A案）**：
  - **クイズ画面（`#view-quiz`）表示中のみ** 有効とする。
  - 街画面（`#view-setup`）・結果画面・戦績画面（`#view-records`）では **非表示** とする。
  - **Task #37 連携**：ダンジョン攻略中に `🏆` ボタンから戦績画面を開いている間は通常配色（演出非表示）とし、クイズ画面へ復帰したときに現在の HP に応じた演出を維持・再反映する。
- **3段階の演出ルール（40-2 = A案 ＋ 40-3 ユーザーカスタム指定）**：

| HP 状態 | 画面色変化（赤系ビネット） | 小バッジ | ハート鼓動（既存 `hpPulse`） |
|---|---|---|---|
| **HP 4 以上** | なし（通常） | なし | なし |
| **HP 2〜3** | **控えめな赤系ビネット** | **`⚠️ ピンチ！`** | **なし** |
| **HP 1（瀕死）** | **強めの赤系ビネット** | **`⚠️ ピンチ！`** | **あり（既存 `hpPulse`）** |
| **KO 解説閲覧中（見た目 HP `0`・#38 連携）** | **強めの赤系ビネット維持** | **`⚠️ ピンチ！`（または力尽き）バッジ維持** | なし（全空ハートのため対象なし） |

- **既存ハート鼓動条件の変更（重要）**：
  - 既存の `hp > 0 && hp <= 3` 鼓動アニメーション（`js/app.js` `heartsEl.classList.toggle('is-low', ...)` / `styles.css` `.hp-hearts.is-low .hp-heart.is-filled` の `hpPulse`、および `eigo-quest-spec.md` 第6章）から、**`hp === 1` のみ鼓動する** 仕様へ変更する。
- **Task #38 連携（KO 解説閲覧中）**：
  - `state.pendingTownReturn === true` の間（内部保存 HP は `10` でも画面ハートは視覚的に `0/10` 全空表示）は、**強めの赤系ビネット＋`⚠️ ピンチ！`（または力尽き）バッジを維持** する（ハートは全て空アウトラインのため鼓動対象なし）。
  - `#revive-overlay` 表示後・街帰還時は即解除する。

### UI / 演出 / データ保存
- **赤系ビネット設計**：
  - **画面四辺のみの半透明赤系ビネット**（`position: fixed; inset: 0; pointer-events: none;`）とし、**中央は透明** に保って問題文・選択肢・解説・Task #36 差分下線・Task #39 の3色フラグ（青・黄・赤）の視認性・コントラスト比（**4.5:1 以上**）を阻害しない。
  - タップ・クリック・スクロール等の操作を一切ブロックしない（`pointer-events: none`）。
  - **重なり順（`z-index`）**：`#judge-overlay`（100）・各種トースト（`.levelup-toast` 110 / `#effect-toast` 116 / `.drop-toast` 120 等）・`#help-modal`（145）・`#revive-overlay`（150）より **低く設定** する（Step 2 で具体値を確定）。
- **色だけに頼らない配慮・アクセシビリティ**：
  - 赤系ビネットの色変化だけでなく、**`⚠️ ピンチ！` 小バッジ**（テキスト＋アイコン）を表示し、色覚特性や画面輝度に関わらずピンチ状態が分かるようにする（配置場所はクイズ画面シンプル化と 375px 幅の崩れ防止を両立するよう Step 2 で設計）。
  - **ライト／ダーク両モード対応**：両テーマで不自然に白飛び／黒潰れせず、視認性と緊張感のバランスを保つ。
  - **`@media print` 非表示**：印刷時はビネット・ピンチバッジともに非表示とする。
  - **`@media (prefers-reduced-motion: reduce)`**：ビネットの呼吸アニメーションおよび `hpPulse` ハート鼓動を停止し、**静的な赤系ビネット＋小バッジのみ維持** する。
- **データ保存**：
  - **`localStorage` / Firebase スキーマ変更なし**（既存の `eigo_quest_hp_v1` と画面・セッション状態のみから判定）。

### エッジケース・制約
- **即時解除条件**：
  - 回復アイテム（`heal_drop` / `genesis_elixir`）で HP 4 以上になった瞬間（HP 1 → HP 2〜3 への回復時は強め＋鼓動から控えめ＋鼓動なしへ即切替）。
  - セット終了後の結果画面へ遷移したとき／「街に戻る」で HP 10 全回復したとき。
  - HP 0 の復活完了（`#revive-overlay` → 街帰還）時。
  - 「戦績をリセット」で HP 10 に戻ったとき。
- **再開時の即時復帰**：
  - オートセーブから **HP 1〜3** の状態でダンジョンを再開した直後も、HP 値に応じて即座に該当段階のビネット・バッジ・（HP 1 時は）ハート鼓動を復帰する。
- **非対象画面への非残留**：
  - 街画面・結果画面・戦績画面（Task #37 攻略中遷移含む）・`#revive-overlay` 表示中などにビネットやバッジが残らないこと。
- **他演出との干渉防止**：
  - 「間違えた問題だけ復習」モード（敵非表示）でも HP 1〜3 のときは同様にピンチ演出を行う。
  - スマホ 375px 幅から PC 幅まで、バッジが文字被り・はみ出しを起こさないこと。
  - HTML/CSS のみの制御でユーザー入力を扱わず、XSS リスクはない。
- **Step 5 同期メモ**：`main` マージ前の PR 準備時に `.agent/rules/eigo-quest-spec.md` 第6章の「残り3以下で鼓動アニメーション」を「HP 2〜3 は控えめ赤ビネット＋`⚠️ ピンチ！`バッジ（鼓動なし）、HP 1 は強め赤ビネット＋バッジ＋鼓動アニメーション」へ同期する。
- 個人情報収集・外部通信は一切なし。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-21 承認確定**）：
  - **40-1 = A案**：対象はクイズ画面（`#view-quiz`）表示中のみ。街画面・結果画面・戦績画面では非表示（#37 連携：戦績閲覧中は通常配色、復帰時に維持）。
  - **40-2 = A案 ＋ 40-3 = ユーザーカスタム指定**：
    - HP 4 以上：通常（演出なし・バッジなし・ハート鼓動なし）。
    - HP 2〜3：控えめな赤系ビネット＋`⚠️ ピンチ！` 小バッジ表示（**ハート鼓動なし**）。
    - HP 1（瀕死）：強めの赤系ビネット＋`⚠️ ピンチ！` 小バッジ表示＋**ハート鼓動アニメーション（既存 `hpPulse`）**（※既存 `hp <= 3` 鼓動から `hp === 1` のみ鼓動へ変更）。
    - #38 連携（KO 解説閲覧中・見た目 HP `0`）：`pendingTownReturn === true` の間は強めの赤ビネット＋`⚠️ ピンチ！`（または力尽き）バッジを維持（鼓動対象なし）。
  - その他確定事項：四辺半透明赤ビネット（`position: fixed; inset: 0; pointer-events: none;`・中央透明で問題/選択肢/#36下線/#39フラグ視認性・4.5:1 以上維持）、`z-index` はオーバーレイ/モーダル/トースト未満、ライト/ダーク両対応、`@media print` 非表示、`prefers-reduced-motion` で動き停止・静的ビネット＋バッジ維持、回復/街帰還/復活完了/戦績リセットで即解除、オートセーブ再開時即復帰、`localStorage` / Firebase スキーマ変更なし。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **変更**：`index.html`（`#low-hp-vignette` を `<body>` 直下の `#rare-flash-overlay` 付近へ追加、`#quiz-low-hp-badge` を `#view-quiz` `.quiz-status-bar .hp-gauge-wrap` 内へ追加）
- **変更**：`js/app.js`（`els.lowHpVignette` / `els.quizLowHpBadge` 参照、`syncLowHpEffect()` 追加、`renderHpInto()` の `.is-low` を **`hp === 1` のみ** へ変更、`switchView()` / `renderQuizStatusBar()` での即時更新）
- **変更**：`js/battle-record-ui.js`（198行目 `els.statusHpHearts.classList.toggle('is-low', hp === 1);` へ統一変更）
- **変更**：`styles.css`（`.low-hp-vignette` 四辺ビネット `z-index: 30`・`.is-warn` / `.is-critical` / `.is-ko`、`.low-hp-badge`、`@keyframes lowHpVignettePulse`、`@media (prefers-reduced-motion: reduce)`、`@media print` 非表示、375px `.hp-gauge-wrap` 調整）
- **変更**：`css/theme-dark.css`（ダークモード `.low-hp-vignette`・`.low-hp-badge` 配色および `@media print` 整合）
- **変更**：`sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）
- **変更**：`test/check-static.mjs`（`REQUIRED_IDS` に `low-hp-vignette`, `quiz-low-hp-badge` 追加）
- **変更**：`test/test-e2e.py`（HP 4/3/2/1/KO の3段階ビネット・バッジ・`is-low` 鼓動条件、非対象画面非表示、`#37` 戦績隠蔽／復帰、回復／街帰還／リセット即解除、オートセーブ再開復帰、`prefers-reduced-motion`、`@media print`、ライト／ダークコントラスト、`z-index` / `pointer-events: none` 検証追加）
- **新規ファイル追加**：なし
- **ファイル削除**：**なし（0件）**

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - `localStorage` / Firebase スキーマ変更は **一切なし**（既存 `eigo_quest_hp_v1` と `state.view` / `state.session` / `state.pendingTownReturn` から算出）。
  - **`.is-low`（ハート鼓動）条件のアプリ全体統一決定**：
    - `js/app.js:948`（`renderHpInto`：`#quiz-hp-hearts`・`#setup-hp-hearts` 共通）および `js/battle-record-ui.js:198`（`#br-status-hp-hearts`）の **両方** を `hp > 0 && hp <= 3` → **`hp === 1`** へ変更する。
    - 理由：街画面・戦績画面だけ HP 2〜3 で鼓動が残る不整合を避け、Step 5 で同期する `eigo-quest-spec.md` 第6章（「`hp === 1` のみ鼓動」）とアプリ全体で一致させるため。なお **ビネットと `⚠️ ピンチ！` バッジは `#view-quiz` のみ** に表示する（`40-1 = A案` 厳守）。
  - **`syncLowHpEffect()`（`js/app.js`）**：
    - `level`:
      - `state.view !== 'quiz' || !state.session` → `'none'`
      - `state.pendingTownReturn === true`（`#38` 連携 KO 解説閲覧中）→ `'ko'`
      - `hp === 1` → `'critical'`
      - `hp === 2 || hp === 3` → `'warn'`
      - `hp >= 4` → `'none'`
    - DOM 反映：
      - `#low-hp-vignette`：`hidden = (level === 'none')`、`.is-warn`（`warn`）、`.is-critical`（`critical || ko`）、`.is-ko`（`ko`：呼吸アニメ停止・静的強ビネット維持）。
      - `#quiz-low-hp-badge`：`hidden = (level === 'none')`、`textContent = level === 'ko' ? '⚠️ 力尽き…' : '⚠️ ピンチ！'`、`.is-critical`（`critical || ko`）。
  - **即時解除・復帰の網羅呼出**：
    - `switchView(viewName)` 末尾（`setup` / `result` / `records` へ出た瞬間に即非表示、`#37` で `quiz` へ復帰した瞬間に即再表示）。
    - `renderQuizStatusBar()` 末尾（`renderCurrentQuestion`・`heal_drop`・`genesis_elixir`・`submitAnswer` 被弾/KO・オートセーブ再開・クラウド同期 `reloadStateFromStorage`）。
    - `closeReviveOverlay()` は `switchView('setup')` を呼ぶため即解除。
    - `recordsResetLevelBtn` は HP `10` にリセットするため次回クイズ開始時は `'none'`。
    - 復習モード（敵非表示）でも `#view-quiz` かつ HP 1〜3 なら同様に動作。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - **四辺ビネット（`#low-hp-vignette`）**：
    - `position: fixed; inset: 0; pointer-events: none; z-index: 30;`
    - **重なり順確認（実コード調査済み）**：`.launch-bar`（`20`）より上、`.site-header`（`40`）・`.quiz-item-dropdown`（`45`）・`#judge-overlay`（`100`）・`.levelup-toast`（`110`）・`.rare-flash-overlay`（`115`）・`.effect-toast`（`116`）・`.hint-flash-popup`（`118`）・`.drop-toast`（`120`）・`#boss-appear-overlay`（`140`）・`#help-modal`（`145`）・`#revive-overlay`（`150`）より **すべて下**。
    - **ライトモード**：
      - `.is-warn`（HP 2〜3・静的）：`background: radial-gradient(ellipse at center, transparent 58%, rgba(220, 38, 38, 0.14) 84%, rgba(185, 28, 28, 0.24) 100%); box-shadow: inset 0 0 42px rgba(220, 38, 38, 0.18);`
      - `.is-critical`（HP 1・穏やかな呼吸 `opacity 0.78 ↔ 1.0`, `1800ms`）：`background: radial-gradient(ellipse at center, transparent 48%, rgba(220, 38, 38, 0.24) 78%, rgba(153, 27, 27, 0.40) 100%); box-shadow: inset 0 0 64px rgba(185, 28, 28, 0.32);`
      - `.is-ko`：`animation: none; opacity: 1;`（解説読解の邪魔にならない静的強ビネット）。
    - **ダークモード（`css/theme-dark.css`）**：
      - `.is-warn`：`rgba(239, 68, 68, 0.18)` / `rgba(185, 28, 28, 0.30)`、inset `rgba(239, 68, 68, 0.24)`。
      - `.is-critical`：`rgba(239, 68, 68, 0.28)` / `rgba(153, 27, 27, 0.48)`、inset `rgba(220, 38, 38, 0.40)`。
    - 中央 48〜58% は完全透明のため、問題文・選択肢・`#36` 差分下線・`#39` 青/黄/赤フラグの視認性・コントラスト比（4.5:1 以上）を一切阻害しない。
  - **小バッジ（`#quiz-low-hp-badge`）配置＆配色**：
    - `#quiz-status-bar .hp-gauge-wrap` 内、`#quiz-hp-hearts` の直前にインライン配置（`flex-wrap: nowrap; white-space: nowrap; flex-shrink: 0;`）。
    - 375px 幅計算：バッジ（約78px）＋gap（6px）＋ハート10個（12px×10＋9px＝129px）＝約 **213px** ≤ 311px（`.quiz-status-bar` 内幅）→ 被り・はみ出し・横スクロールなし。
    - ライト：`bg: #B91C1C; color: #FFFFFF; border: 1px solid #7F1D1D;`（**6.47:1**）。
    - ダーク：`bg: #991B1B; color: #FFFFFF; border: 1px solid #FCA5A5;`（**8.30:1**）。
    - `.is-critical`：`box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.32);`。
    - `role="status" aria-live="polite"` で色だけに頼らず支援技術・色覚特性にも対応。
  - **`@media print`**（`styles.css` 側）：`.low-hp-vignette, .low-hp-badge { display: none !important; }`。
  - **`@media (prefers-reduced-motion: reduce)`**（`styles.css` 側）：`.hp-hearts.is-low .hp-heart.is-filled, .low-hp-vignette.is-critical { animation: none; }`（静的ビネット＋バッジのみ維持）。
- **`sw.js` キャッシュ更新方針**：
  - `#36–#40` まとめて `node scripts/bump-sw.mjs`（`eigo-quest-v28` → `eigo-quest-v29`）。

### 実装ステップ
1. `index.html` に `#low-hp-vignette` と `#quiz-low-hp-badge` を追加する。
2. `js/app.js` に `syncLowHpEffect()` と DOM 参照を追加し、`renderHpInto()` の `.is-low` を `hp === 1` へ変更、`switchView()` / `renderQuizStatusBar()` から呼び出す。
3. `js/battle-record-ui.js:198` の `.is-low` を `hp === 1` へ変更する。
4. `styles.css` と `css/theme-dark.css` にビネット・バッジ・アニメーション・`prefers-reduced-motion`・`@media print` スタイルを追加する。
5. `test/check-static.mjs` と `test/test-e2e.py` に回帰テストを追加する。

### 検証計画
- **コードレビュー重点観点**：
  - `pointer-events: none` と `z-index: 30`（`< 40`）が守られていること／`js/app.js:948` と `js/battle-record-ui.js:198` が両方 `hp === 1` であること／街・結果・戦績でビネット・バッジが確実に `hidden` であること／KO で鼓動せず静的強ビネット＋`⚠️ 力尽き…` であること／`prefers-reduced-motion` と `@media print` があること／XSS 対象なし。
- **静的・構文チェック（`node test/check-static.mjs`）**：構文・CSS ブレース・必須 ID（`low-hp-vignette`, `quiz-low-hp-badge`）確認。
- **ロジック単体検証（`node test/test-unit.mjs`）**：保存データ変更なしのため既存全件 PASS を確認。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - HP 4 以上：`#low-hp-vignette` / `#quiz-low-hp-badge` 非表示、`.is-low` なし。
  - HP 2・3：`.is-warn` 表示、`#quiz-low-hp-badge`（`⚠️ ピンチ！`）表示、`.is-low` **なし**。
  - HP 1：`.is-critical`（非 `.is-ko`）表示、バッジ表示、`.is-low` **あり**。
  - KO（`#38`）：見た目 `0/10`、`.is-critical.is-ko`、`animation-name: none`、`⚠️ 力尽き…` バッジ、`.is-low` なし。
  - `#37` 連携：HP 1〜3 で戦績画面へ遷移すると非表示、復帰すると即再表示。
  - `heal_drop` / `genesis_elixir` 回復時、結果画面遷移時、街帰還時、リセット時に即解除・段階切替。
  - オートセーブ再開（HP 1〜3）直後に即復帰。
  - 街画面・戦績画面で HP 2〜3 のとき `.is-low` なし（`js/battle-record-ui.js:198` 整合）。
  - ライト／ダーク両テーマで `#quiz-low-hp-badge` コントラスト ≥ 4.5:1、`pointer-events: none`、`z-index < 40`、`@media print` 非表示、`prefers-reduced-motion: reduce` で `animation-name: none`（かつ要素可視）、375px / 768px / 1280px 横スクロールなし。
- **セキュリティテスト（XSS・異常データ・通信）**：静的文言のみ・外部通信なし・異常 HP（`NaN`, `-5`, `999`）時は既存クランプ通り安全表示。
- **回帰テスト追記**：`test/check-static.mjs`・`test/test-e2e.py` へ常設追記。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - `js/battle-record-ui.js:198` および `#setup-hp-hearts`（`js/app.js:948`）の `.is-low` も `hp === 1` へ統一する設計を明記（アプリ全体の鼓動ルールの一貫性を確保。ビネット・バッジは `#view-quiz` のみ）。
  - `z-index` は既存オーバーレイ群（`.site-header` 40 / `.quiz-item-dropdown` 45 / `#judge-overlay` 100 / トースト 110–120 / `#boss-appear-overlay` 140 / `#help-modal` 145 / `#revive-overlay` 150）をすべて調査のうえ **`30`** に確定。
  - KO 時の小バッジ文言は `⚠️ 力尽き…`、HP 1〜3 は `⚠️ ピンチ！` に統一し、ライト／ダークとも 6.47:1〜8.30:1 を確保。
  - Step 5 で `.agent/rules/eigo-quest-spec.md` 第6章の鼓動・ピンチ演出記述を同期する。
  - **安全停止条件該当なし**。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 Round 1 → Rework R1 → Round 2 全員合格）
- **Round 1 指摘**：
  - `qa_agent_1` Major #1：`styles.css` の `@media (prefers-reduced-motion: reduce)` 内 `.low-hp-vignette.is-critical { animation: none; }`（`3493`）が後続の通常ルール（`3721`、同一詳細度 `(0,2,0)`）に上書きされ、`prefers-reduced-motion: reduce` でも `lowHpVignettePulse` が止まらない CSS カスケード不具合。
- **Rework R1 対応（`code_agent_3`）**：
  - 前の重複指定を削除し、`.low-hp-vignette.is-ko` 直後（`styles.css:3736-3740`）に専用 `@media (prefers-reduced-motion: reduce)` ブロックを配置（通常時 HP 1 鼓動および KO 静的強ビネットは維持）。`test/test-e2e.py` の `prefers-reduced-motion`・`@media print`・`heal_drop`・HP 2 `#br-status-hp-hearts` の `assert` へ失敗時メッセージを追加。
- **Round 2 判定（全会一致 PASS）**：
  - `qa_agent_2`: **`APPROVE`**（通常時 `lowHpVignettePulse`/`hpPulse`、reduce 時 `none`/`none`、KO 常時 `none`/`opacity: 1` を独立プローブでも確認 PASS）
  - `reviewer_2`: **`APPROVE`**（Critical `0` / Major `0` / Minor `5` 非ブロッカー）
  - `challenger_2`: **`APPROVE`**（3スタイルシート読込順の CSS カスケード **`48 / 48` PASS**）
  - `auditor_2`: **`CLEAN`**（CSS ブレース深度0・改ざん・不要成果物なし）
- **人へ確認を仰ぐポイント／持ち越し Minor（非ブロッカー）**：
  - `reviewer_2` Minor #4 / `auditor_2` Caveat #3：`code_agent_3` の報告上は `#br-status-hp-hearts` 全件にメッセージ追加と記載されていたが、`test/test-e2e.py:2099`（HP 1 側）はメッセージなしのまま残存（`L2132` HP 2 側にはあり。動作影響なし）。
  - `challenger_2` Caveat #1：既存 `.hp-heart` の `transition`（`200ms`）は `prefers-reduced-motion` でも維持（`animation` は全件 `none`）。
  - 目視確認：ライト／ダークでの HP 2〜3（控えめ）vs HP 1（強め＋鼓動）vs KO（静的強め＋`⚠️ 力尽き…`）の赤ビネット濃さ、3色フラグとの視認バランス。

### 実施項目・コマンド・結果（Round 2 最終値）
- 一括試験ランナー（`node test/check-all.mjs`）：**Exit `0`（3 PASS / 0 FAIL、`73.62s`）**
- 静的・構文チェック（`node test/check-static.mjs`）：**`30 PASS / 0 FAIL`**（`styles.css` `585` ブレースペア、`low-hp-vignette` / `quiz-low-hp-badge` 必須ID確認）
- ロジック単体検証（`node test/test-unit.mjs`）：**`32 PASS / 0 FAIL`**（保存データ変更なし・回帰0）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**`24 PASS / 0 FAIL`**（`[7.5]` Task #40 PASS：HP 4/3/2/1/KO の3段階ビネット＆バッジ＆`.is-low` `hp === 1` 統一、回復即解除、`#37` 戦績隠蔽／復帰、`prefers-reduced-motion`、`@media print` 非表示、`z-index: 30`・`pointer-events: none`・375/768/1280px 横スクロール0）
- セキュリティテスト：静的文言のみ（XSS 対象なし）、外部通信 0・`pageerror` 0 PASS。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- CSS 末尾へアニメーションを追加する際は、既存の `@media (prefers-reduced-motion: reduce)` より後ろに書かない／直後に上書きブロックを置き、`test-e2e.py` の算出 `animationName` 検証で必ず検出する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更内容**：クイズ画面（`#view-quiz`）表示中のみ有効な4辺半透明赤ビネット（`#low-hp-vignette`、`z-index: 30`、`pointer-events: none`）と `#quiz-low-hp-badge` を実装。HP 4+：通常／HP 2〜3：控えめビネット＋`⚠️ ピンチ！`（鼓動なし）／HP 1：強めビネット＋`⚠️ ピンチ！`＋ハート＆ビネット鼓動／KO 解説（視覚 `0/10`）：静的強ビネット＋`⚠️ 力尽き…`（鼓動なし）。`.is-low` 鼓動条件をアプリ全体（`js/app.js` / `js/battle-record-ui.js`）で `hp === 1` のみへ統一。`prefers-reduced-motion`・`@media print`・ダークモード対応、保存データ変更なし。
- **変更ファイル**：`index.html`, `js/app.js`, `js/battle-record-ui.js`, `styles.css`, `css/theme-dark.css`, `sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）, `test/check-static.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/40-low-hp-danger-effect.md`
- **PR URL**: Step 5 ブランチ `feat/task-36-40-quiz-ux-flags-hp` → `main` で作成（Step 6 マージ直前に PR URL・`【リリース済み】` を確定）
- **備考**: ロールバック手順は `git revert <merge-commit>` ＋ `sw.js` バンプ。新規ファイル追加・ファイル削除なし。
