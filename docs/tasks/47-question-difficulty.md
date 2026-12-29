# Task #47: 問題に難易度をつける

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 各問題データ（JSON 正本 `data/questions/j{1,2,3}/*.json`）に **3段階の難易度（`1` / `2` / `3`）** を付与し、中学1年生が「まずは基礎から慣れる」「標準＋難問に挑戦する」など、自分のペースや目的に合わせて複数難易度を自由に組み合わせて学習・復習できるようにする。
- **3段階の難易度モデル（整数 `1 | 2 | 3`）**：
  - `1`：**`★ かんたん`**（基礎：短い基本語句・平易な短文・和訳4択中心）
  - `2`：**`★★ ふつう`**（標準：中級語彙・基本熟語・標準文・短語入力など）
  - `3`：**`★★★ むずかしい`**（発展：長語・短縮形/記号含む語句・後半単元の長文・英文/熟語入力など）
  - ランタイムで万一欠損・不正値に遭遇した場合の安全フォールバック既定値は **`2`（`★★ ふつう`）** とする（JSON 正本上は全問 `1 | 2 | 3` を必須検証）。
- **全問題（中1・12単元・1,884問）に対する客観的・再現可能な付与基準**：
  - 対象英語テキスト `en`（和訳系 `01/04/07` は `question`、英訳系 `02/03/05/06/08/09` は `answer`）の **素材スコア（語彙・スペル・文構造・単元進行）** と **出題形式スコア（和訳4択 ＜ 英訳4択 ＜ 英訳文字入力）** の合算（`total = content + format`）で決定論的に算出する。
  - 算出ロジックは `scripts/questions-cli.mjs` の冪等コマンド（`init-difficulty` 等）で一括付与でき、将来的に個別問題を JSON 上で手動調整することも可能とする。
  - 計測値定義：
    - `alphaLen`：`en` に含まれる英字 `[A-Za-z]` の総文字数
    - `wordCount`：`en` のプレースホルダ（`~` / `～` / `〜`）を空白へ置換してトリムした後の空白区切り語数
    - `hasApostrophe`：`en` にアポストロフィ（`'` / `’`）を含むか
    - `hasTilde`：`en` にプレースホルダ（`~` / `～` / `〜`）を含むか
    - 後半単元 `isLate`：`P05`〜`P10`（三単現・代名詞・There is/are・進行形・過去形・過去進行形）／終盤単元 `isVeryLate`：`P08`〜`P10`（将来 `j2`/`j3` でも同構成で拡張可）
  - **① 素材スコア（`content`）**：
    - **単語（`word_*`）**：`alphaLen <= 4` → `0` ／ `5` → `1` ／ `6` → `2` ／ `7` → `3` ／ `>= 8` → `4`。さらに `hasApostrophe` または `isVeryLate && alphaLen >= 6` なら **`+1`**。
    - **熟語（`idiom_*`）**：`wordCount <= 2 && alphaLen <= 7` → `0` ／ それ以外で `wordCount <= 2 && alphaLen <= 10` → `2` ／ それ以外で `(wordCount === 3 && alphaLen <= 11) || (wordCount <= 2 && alphaLen >= 11)` → `3` ／ それ以外（`wordCount >= 4` または `wordCount === 3 && alphaLen >= 12`）→ `4`。さらに `hasTilde || hasApostrophe` なら **`+1`**。
    - **英文（`sentence_*`）**：`wordCount <= 4` → `1` ／ `5` → `2` ／ `6` → `3` ／ `>= 7` → `4`。さらに `isLate` なら **`+1`**、`wordCount >= 8` なら **`+1`**。
  - **② 出題形式スコア（`format`）**：
    - 和訳 4択（`01`/`04`/`07`）：**`+0`**
    - 英訳 4択（`02`/`05`/`08`）：**`+1`**
    - 英訳 文字入力（`03`/`06`/`09`）：**`+2`**
  - **③ 合計スコア → 難易度マッピング**：
    - `total <= 2` → **`1`（`★ かんたん`）**
    - `total === 3 || total === 4` → **`2`（`★★ ふつう`）**
    - `total >= 5` → **`3`（`★★★ むずかしい`）**
  - **特性と中1・1,884問での実測バランス**：
    - 同一語句・英文の3パターン間では常に **`difficulty(和訳4択) <= difficulty(英訳4択) <= difficulty(英訳入力)`** が数学的に保証される。
    - 全体内訳：**`1` = 700問（37.2%）／ `2` = 724問（38.4%）／ `3` = 460問（24.4%）**。
    - 解答形式別：選択式 `596 / 468 / 192`、文字入力式 `104 / 256 / 268`（入力式のみ＋`★ かんたん` でも `bear`/`city`/`get up` 等の基礎104問で練習可能）。
    - 区分別：単語 `428 / 306 / 172`、熟語 `116 / 170 / 104`、英文 `156 / 248 / 184`。
    - 単元別：全12単元（`GR`, `P01`〜`P10`, `WM`）すべてで `1` / `2` / `3` が各18問以上存在し、前半単元は基礎多め・後半単元は発展多めの自然な学習カーブになる。
- **出題設定・絞り込み挙動**：
  - **街画面（`#view-setup`）**：既存 `4. フラグで絞り込み` の直下に **`5. 難易度で絞り込み`** パネルを追加する（`#48` で全体並び替えを検討できるよう、既存 `1〜4` の順序は維持）。
    - `★ かんたん` / `★★ ふつう` / `★★★ むずかしい` の **3カード複数選択** とし、各カードに **`該当：○問`** を表示する。
    - **`すべてON`** ボタン（`#difficulty-filter-select-all`）で3段階すべてを ON にできる。
    - デフォルトは **3段階すべて ON**（`[1, 2, 3]`）。
    - **クロスフィルタ件数連動**：
      - フラグ各カードの `該当：○問` ＝ `rawPool`（解答形式・章・パターン抽出済み）のうち選択中 `includedDifficulties` に一致する問題の各フラグ件数。
      - 難易度各カードの `該当：○問` ＝ `rawPool` のうち選択中 `includedFlagLevels` に一致する問題の各難易度件数。
      - 最終出題プール（`getSelectedPool`）＝ `rawPool` のうち `includedFlagLevels` **かつ** `includedDifficulties` の両方に一致する問題。苦手復習モード件数（`#setup-weak-count`）もこの最終プールに連動する。
    - **全 OFF 時のガード**：難易度がすべて OFF（`[]`）の場合は出発ボタン（`#start-quiz-btn`）を無効化し、条件ヒント（`#setup-match-hint`）に **`「★ かんたん」「★★ ふつう」「★★★ むずかしい」から1つ以上選択してください`** を表示する。
    - **出発サマリーヒント同期**：3段階全 ON 時は `難易度すべて`、1〜2段階選択時は `★ かんたん・★★ ふつうのみ` のように `#setup-match-hint` に反映する。
  - **戦績タブ④「問題一覧」（`#view-records`）**：
    - 既存の「章」「パターン」「フラグ」フィルタに **`難易度`（`#filter-difficulty`）**（`すべて` / `★ かんたん` / `★★ ふつう` / `★★★ むずかしい`）を追加する。
    - 一覧表示絞り込みと **`絞り込んだ苦手 ○問 を復習する`** ボタンは、引き続き **単一の共通判定関数（`matchesRecordsFilter`）** を使用し条件の食い違いを防ぐ。
    - 難易度フィルタ変更時は、問題一覧の段階描画件数（初期50件＋さらに50件）を先頭50件へリセットする。
- **ゲームバランスへの非影響（明示スコープ外）**：
  - 既存の **基本EXP（1〜4）・苦手/連戦/ボス/オーバードライブ倍率・HPダメージ計算（1〜3）・制限時間・ボス体力（3）・敵モンスター抽選・アイテムドロップ率（20.0%）** は今回一切変更しない。

### UI / 演出 / データ保存
- **色だけに頼らないユニバーサル設計 ＆ ライト／ダーク両対応（WCAG AA ≥ 4.5:1）**：
  - すべての難易度カード・バッジで **星の数（`★` / `★★` / `★★★`）＋日本語ラベル（`かんたん` / `ふつう` / `むずかしい`）** を併記し、色覚多様性・モノクロ印刷・スクリーンリーダー（`aria-pressed` / `aria-label`）に配慮する。
  - 3段階フラグ（`⚑` 青・黄・赤）と混同しない配色系統を採用する：
    - `1`（`★ かんたん`）：エメラルド／グリーン系
    - `2`（`★★ ふつう`）：インディゴ／ブルー系
    - `3`（`★★★ むずかしい`）：パープル／バイオレット系
  - 街画面の3カードは PC 3列・モバイル 375px 幅でも横スクロールなし・タップ領域 44px 以上で崩れず操作可能とする。
- **画面別の表示方針（既存シンプル化との整合）**：
  - **街画面（`#view-setup`）**：`5. 難易度で絞り込み` パネル（3カード複数選択＋`該当：○問`＋`すべてON`）。
  - **クイズ画面（`#view-quiz`）**：Task #1 のシンプル化方針を維持するため **難易度バッジや追加UIは設置しない**（学習への集中と 375px レイアウト余白を優先）。
  - **結果画面（`#view-result`）＆ 戦績タブ④「問題一覧」（`#view-records`）**：共通の問題行（`.record-tags`）に控えめな難易度バッジ（`★ かんたん` / `★★ ふつう` / `★★★ むずかしい`）を表示し、振り返り・絞り込み時に難易度をひと目で把握できるようにする。
  - **ヘルプモーダル（`#help-modal`）**：3段階の難易度（`★ かんたん` / `★★ ふつう` / `★★★ むずかしい`）で街画面・問題一覧から絞り込める旨を簡潔に追記する（アイテムのレア度は引き続き記載しない）。
- **データ保存・スキーマ・クラウド同期（`localStorage` / Firebase / JSON）**：
  - **問題 JSON（`data/questions/j{1,2,3}/*.json`）**：必須 10 キー目 **`"difficulty": 1 | 2 | 3`**（整数）を追加。既存 1,884 問の `id`・並び順・`enabled`・その他 9 キーは不変。`scripts/questions-cli.mjs` の `validate` / `build` / `stats` / `init-difficulty` および `data/questions-bundle.js`、`js/question-bank.js`、`js/grading.js` を対応させる。
  - **`eigo_quest_settings_v1`**：**`includedDifficulties`**（整数配列 `1..3`・重複なし昇順・デフォルト `[1, 2, 3]`）を追加。
    - `LOCAL_ONLY_SETTINGS_KEYS`（`soundEnabled`・`theme`）には含めず、Task #39 の `includedFlagLevels` と同様に **Firebase クラウド同期対象** とする。
    - **後方互換・正規化ルール（`normalizeIncludedDifficulties`）**：
      1. キー未存在（既存ユーザー・旧クラウドスナップショット・新規）→ デフォルト **`[1, 2, 3]`** へ補完。
      2. 配列以外（文字列・数値・`null`・オブジェクト等）→ 破損データとして **`[1, 2, 3]`** へフォールバック。
      3. 空配列 `[]` → 意図的な全 OFF として **`[]` を保持**（リロード・再同期で勝手に ON へ戻さない）。
      4. 非空配列 → 整数 `1..3` のみを抽出・重複排除・昇順ソート。有効要素 0 件（`[0, 4, '1']` 等）は破損扱い **`[1, 2, 3]`** へフォールバック。
  - **ゼロビルド静的PWA**：ビルド不要構成・IIFE＋`window.*`・`./` 相対パス統一を維持し、`sw.js` の `CACHE_NAME` をバンプして `data/questions-bundle.js` 等の更新を反映する。

### エッジケース・制約
- **リセット時の保持**：
  - 「成績をリセット」「戦績をリセット」のいずれを実行しても、`eigo_quest_settings_v1`（`includedDifficulties` 含む）は保持する（既存仕様維持）。
- **既存モード・オートセーブとの整合**：
  - **オートセーブ中断→再開（#15）**：進行中セッションの問題リストはそのまま安全に再開する。ボス戦の追問（`appendNextBossQuestion`）は選択中プール（`includedDifficulties` 適用済み）から抽選し、万一プールが空になった場合もクラッシュせず安全にフォールバックする。
  - **結果画面「間違えた問題だけ復習する」**：直前セッションの不正解リストをそのまま出題し、難易度フィルタで除外しない。
  - **戦績タブ④「絞り込んだ苦手を復習する」**：タブ④のフィルタ（章・パターン・フラグ・難易度・ステータス）に一致する苦手問題をそのまま出題する（街画面の `includedDifficulties` とは独立）。
  - **「次のダンジョンへ進む」（連戦）**：現在の出題設定（`includedDifficulties` 含む）で次ダンジョンを生成する。候補 0 問時は既存のガードで安全に案内する。
  - **組み合わせによる候補 0 問**：例として「文字入力式のみ＋英文英訳のみ＋`★ かんたん` のみ」は該当 0 問となるが、出発ボタン無効化＋案内文（「選択中の条件に合う問題がありません。フラグや難易度の条件を確認してください。」）で安全にブロックする。
  - **`enabled: false` 問題・`WM.json`（英文 0 問）**：`enabled: false` 問題は難易度別件数・出題プール・問題一覧から引き続き除外する。
  - **攻略中の戦績画面閲覧（#37）**：攻略中はタブ④全体がロックされるため、`#filter-difficulty` も自動的に非表示／操作不可となる。
- **セキュリティ・プライバシー（IPA 1.1〜1.11 準拠）**：
  - 個人情報の収集・保存・外部送信は一切なし。
  - `localStorage` / Firebase 復元値の型・範囲検証と危険キー（`__proto__` / `constructor` / `prototype`）除外を徹底する。
  - 動的描画は `textContent` または `escapeHtml()` を徹底し、XSS を完全防止する。
  - CLI スクリプト（`scripts/questions-cli.mjs`）は引き続きシェル文字列結合禁止・Node 標準 `fs`/`path` のみ・境界チェック維持。
- **関連ルール・ドキュメントの同期要否（本 Step 1 では未編集）**：
  - **要改定（ユーザー承認後、`rule-agent` にて実施）**：
    - `.agent/rules/question-authoring-rules.md`（第4節：必須 9 キー → **必須 10 キー** `difficulty: 1 | 2 | 3` 追加、第7節：バリデーション項目追加、付与基準の明記）
    - `.agent/skills/question-create/SKILL.md`（手順 3・4 の必須 9 キー → 必須 10 キー更新）
  - **Step 5（PR 準備）での通常同期対象（進行役にて実施）**：
    - `.agent/rules/eigo-quest-spec.md`（`eigo_quest_settings_v1` の `includedDifficulties`、JSON 必須 10 キー化、街画面・戦績タブ④・ヘルプの難易度絞り込み仕様を同期）

### 確認・承認メモ
- 人へ確認した論点・決定事項：
  - **実行モード**：`/tasklist-auto 47`（Step 1 仕様承認の一括付与済み）。
  - **ユーザー要望（原文）**：「各問題に3段階の難易度を付与してください。基準はおまかせします。また、問題の選択画面で難易度を選択できるようにしてください。複数を選択可能としてください。」
  - **確定仕様要点**：
    1. 難易度モデル：整数 `1`（`★ かんたん`）／`2`（`★★ ふつう`）／`3`（`★★★ むずかしい`）、欠損時ランタイム既定値 `2`。
    2. 客観的付与基準：素材スコア（単語長・熟語語数/文字数/`~`/アポストロフィ・英文語数・後半単元）＋出題形式スコア（和訳4択 `+0` / 英訳4択 `+1` / 英訳入力 `+2`）の合算（`<=2 → 1`、`3〜4 → 2`、`>=5 → 3`）。中1・1,884問で `700 (37.2%) / 724 (38.4%) / 460 (24.4%)`、全12単元・両解答形式・全3区分でバランス良好。
    3. 複数選択 UI：街画面 `5. 難易度で絞り込み`（3カード複数選択・クロスフィルタ `該当：○問`・`すべてON`・デフォルト `[1, 2, 3]`・全 OFF 時出発無効化＋案内文）、戦績タブ④ `#filter-difficulty`（4択＋共通判定関数統一）、結果／問題一覧の控えめな難易度バッジ、クイズ画面は Task #1 シンプル化維持のため非表示、ヘルプ同期。
    4. データ保存：`data/questions/j{1,2,3}/*.json` 必須 10 キー化（`difficulty: 1 | 2 | 3`）、`eigo_quest_settings_v1` に `includedDifficulties`（Firebase 同期対象・`[]` 保持・既存/破損フォールバック `[1, 2, 3]`・リセット時保持）。既存 EXP / HP / 制限時間 / ボス仕様は非変更。
    5. **ルール改定要否の特記**：`.agent/rules/question-authoring-rules.md` と `.agent/skills/question-create/SKILL.md` の必須 10 キー化は **ルール変更承認ゲート対象**（`/tasklist-auto` 時でもルール改定自体は別途確認・`rule-agent` 実施）として進行役へ報告済み。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **既存ファイルの削除：なし（0 件）** ／ **新規アプリファイル追加：なし（0 件）**
- **問題データ・CLI（ゼロ依存自動化スクリプト）**：
  - `scripts/questions-cli.mjs`：`computeDifficulty(record)`・`init-difficulty [--grade j1] [--force]`・`validate` の必須10キー目 `difficulty` 検証・`stats` の難易度集計・`build` の `difficulty` 出力を追加
  - `data/questions/j1/*.json`（全12ファイル：`GR.json`, `P01.json`〜`P10.json`, `WM.json`）：`init-difficulty` により全1,884問へ `"difficulty": 1 | 2 | 3` を付与（既存9キー・`id`・並び順不変）
  - `data/questions-bundle.js`：`scripts/questions-cli.mjs build --grade j1` で再生成（全1,884問へ `difficulty` を含める）
- **コアロジック・状態・ストレージ層**：
  - `js/question-bank.js`：`normalizeDifficulty` 追加、`convertBundleRecordToItem` へ `difficulty`（欠損・不正値→`2`）付与、`EigoQuestionBank.normalizeDifficulty` 公開
  - `js/grading.js`：`buildQuestion` で `item.difficulty` を正規化（`1 | 2 | 3`、フォールバック `2`）して問題オブジェクトへ受け渡し
  - `js/storage-schema.js`：`DIFFICULTY_LEVELS` / `DEFAULT_DIFFICULTY` / `DIFFICULTY_LABELS`、`normalizeDifficulty` / `normalizeIncludedDifficulties` / `matchesDifficultyFilter` 追加、`mergeImportedSettings` でのクラウド設定マージ対応
  - `js/storage.js`：上記 6 API（定数3・関数3）を `window.EigoStorage` へ再公開（公開プロパティ `69 → 75`）
  - `js/quiz-session.js`：`getSelectedPool` に難易度絞り込みを追加、`appendNextBossQuestion` にプール空時の安全フォールバック（`getRawSelectedPool` → `sess.questions`）を追加
- **UI・スタイル・司令塔・PWA キャッシュ**：
  - `index.html`：街画面に `5. 難易度で絞り込み` パネル（3カード＋`すべてON`）、戦績タブ④に `#filter-difficulty`（4択）、ヘルプモーダル第5節に難易度説明を追記（クイズ画面 `#view-quiz` は無変更）
  - `js/app.js`：`parseSyncedSettings` / `state` / `persistSettings` / `reloadStateFromStorage` へ `includedDifficulties` 追加、`state.recordsFilter.difficulty = 'all'` 追加
  - `js/screens-ui.js`：街画面 3 カード描画・クロスフィルタ `該当：○問` 計算・全 OFF ガード＆ヒント同期・イベント登録、結果画面／戦績タブ④の共通行（`renderRecordRowHtml`）へ難易度バッジ追加、戦績タブ④ `#filter-difficulty`・`matchesRecordsFilter`・`getRecordsFilterKey`（50件リセット）対応
  - `css/screens.css`：`.difficulty-filter-grid` / `.difficulty-filter-card` / `.difficulty-stars` / `.tag-difficulty` のライト配色＆レスポンシブ定義（既存 `@media (max-width: 680px)` 内へ追記し厳密降順を維持）
  - `css/theme-dark.css`：`@media not print` 内へ `.difficulty-filter-card`・`.tag-difficulty` のダークモード配色定義（印刷時は自動でライト配色へフォールバック）
  - `sw.js`：`node scripts/bump-sw.mjs` により `CACHE_NAME` を `eigo-quest-v38` → `eigo-quest-v39` へバンプ（`PRECACHE_ASSETS` は増減なし）
- **常設テスト（既存契約更新＋回帰テスト追記）**：
  - `test/check-static.mjs`：難易度関連の必須 DOM ID 9件追加、クイズ画面 `#view-quiz` への難易度UI非混入チェック追加
  - `test/test-unit.mjs`：既存契約テスト調整（Task #45 `EigoStorage` 公開キー `69 → 75`、Task #14 CLI フィクスチャへの `difficulty` 追加、`createDefaultAppState` への `includedDifficulties` / `recordsFilter.difficulty` 追加）＋ Task #47 単体・異常データ回帰テスト新設
  - `test/test-e2e.py`：Task #47 ブラウザ E2E・クロスフィルタ・全OFF永続・タブ④連動・WCAG AA コントラスト（ライト/ダーク）・レスポンシブ（375/768/1280px）・XSS 耐性テスト追記
- **本タスク Step 3 では変更しないルール／ドキュメント（別途承認ゲート・後続 Step）**：
  - **ルール変更承認ゲート後に `rule-agent` が実施**：`.agent/rules/question-authoring-rules.md`（第4節必須10キー化・第7節検証項目・付与基準追記）、`.agent/skills/question-create/SKILL.md`（手順3・4必須10キー化）
  - **Step 5（`tasklist-pr`）で進行役が通常同期**：`.agent/rules/eigo-quest-spec.md`
  - **`firestore.rules`**：変更不要（`users/{uid}/save/profile` の `settings` 内部キー制限なし）

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  1. **問題データ CLI（`scripts/questions-cli.mjs`）**：
     - `REQUIRED_KEYS` 末尾（`enabled` の次）へ `'difficulty'` を追加し、必須 10 キー化。
     - `isValidDifficulty(val)`：`typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 3`。
     - `computeDifficulty(record)`（export）：
       - 対象英文 `en`：`type.endsWith('_en_to_ja_choice')` なら `record.question`、それ以外は `record.answer`。
       - `alphaLen = (en.match(/[A-Za-z]/g) || []).length`、`wordCount = en.replace(/[~～〜]/g, ' ').trim().split(/\s+/).filter(Boolean).length`、`hasApostrophe = /['’]/.test(en)`、`hasTilde = /[~～〜]/.test(en)`。
       - 単元進行判定：`const m = /^P(\d+)$/.exec(String(record.unit || '')); const unitNum = m ? Number.parseInt(m[1], 10) : 0; const isLate = unitNum >= 5; const isVeryLate = unitNum >= 8;`（`j1` の `P05〜P10`/`P08〜P10` と完全一致し、将来の `j2`/`j3` の `P11〜P19` にも自然拡張）。
       - 素材スコア `content`（`word_*` / `idiom_*` / `sentence_*`）＋出題形式スコア `format`（和訳4択 `0` / 英訳4択 `1` / 英訳入力 `2`）を合算し、`total <= 2 → 1`、`3〜4 → 2`、`>= 5 → 3` を返す（未知 `type` は安全フォールバック `2`）。
     - `initDifficulty({ baseDir, grade, force })`（export）＆ サブコマンド `init-difficulty [--grade j1] [--force]`：
       - 通常実行時は有効な `difficulty`（`1..3` 整数）を持つレコードをスキップし冪等（手動調整値を保護）。
       - `--force` 指定時は全レコードを再計算し、値が変化したファイルのみ書き換える。
     - `validateRecord`：`!isValidDifficulty(rec.difficulty)` をエラーとして検出。
     - `buildBundle`：各出力問題オブジェクトへ `difficulty: rec.difficulty` を追加（`id` 昇順の決定論的出力を維持）。
     - `computeStats`：`byDifficulty: { 1: 0, 2: 0, 3: 0 }`（および単元別内訳）を集計し `stats` サブコマンドで表示。
     - IPA 1.2 / 1.3 準拠：シェル実行 API 一切禁止、`assertValidGrade` / `resolveSafeSubpath` の境界検証を維持。
  2. **問題データ層（`js/question-bank.js` / `js/grading.js`）**：
     - `js/question-bank.js` は DOM / `localStorage` / `EigoStorage` 非依存の純粋データ層を維持するため、ローカル関数 `normalizeDifficulty(val)`（整数 `1..3` 以外は `2`）を実装し `EigoQuestionBank.normalizeDifficulty` として公開。`convertBundleRecordToItem` で `difficulty: normalizeDifficulty(rec.difficulty)` を付与する。
     - **`spell_rewrite` ペア参照時の扱い**：入力式問題（`03`/`06`/`09`）の `pairChoices` はペア選択式レコードの `choices` のみを参照し、`difficulty` は元の入力式問題自身の `difficulty` を維持する（結果画面・問題一覧で `q.key` の難易度と一貫させる）。
     - `js/grading.js` の `buildQuestion` でも `difficulty` を正規化（`EigoQuestionBank.normalizeDifficulty` または同等の `1..3` 整数チェック、欠損・不正値→`2`）し、手書きフィクスチャ／レガシー形式でも常に `q.difficulty ∈ {1, 2, 3}` を保証する。
  3. **ストレージ・設定・クラウド同期（`js/storage-schema.js` / `js/storage.js` / `js/app.js`）**：
     - `js/storage-schema.js` に Task #39（`FLAG_*`）と対称な純粋定義を追加：
       - `DIFFICULTY_LEVELS = Object.freeze([1, 2, 3])`
       - `DEFAULT_DIFFICULTY = 2`
       - `DIFFICULTY_LABELS = Object.freeze({ 1: '★ かんたん', 2: '★★ ふつう', 3: '★★★ むずかしい' })`
       - `isValidDifficulty(val)` / `normalizeDifficulty(val)`（整数 `1..3` 以外は `2`）
       - `normalizeIncludedDifficulties(settings)`：
         1. `settings` がプレーンオブジェクトでない／`includedDifficulties` キー未存在 → `[1, 2, 3]`
         2. 配列以外 → `[1, 2, 3]`
         3. 空配列 `[]` → `[]` をそのまま保持（意図的な全 OFF 維持）
         4. 非空配列 → `isValidDifficulty` 抽出・重複排除・`DIFFICULTY_LEVELS` 昇順ソート（有効 0 件なら破損扱い `[1, 2, 3]`）
       - `matchesDifficultyFilter(difficulty, filterValue)`：`filterValue` が `undefined`/`null`/`'all'` なら `true`、`'1'`/`'2'`/`'3'` なら `normalizeDifficulty(difficulty) === Number(fv)`、その他未知値は `true`（既存 `matchesFlagFilter` と完全対称）。
     - `LOCAL_ONLY_SETTINGS_KEYS`（`soundEnabled`, `theme`）には含めず **Firebase クラウド同期対象** とする。
     - `mergeImportedSettings(rawCloudSettings, currentLocalSettings)`：
       - `hasOwn(rawCloudSettings, 'includedDifficulties')` のとき `merged.includedDifficulties = normalizeIncludedDifficulties(rawCloudSettings)` で正規化（`[]` 保持・重複排除・昇順ソート・破損時 `[1, 2, 3]`）。
       - 旧クラウドスナップショット（`includedDifficulties` 未存在）取込時は不要キーを勝手に足さず、`app.js` の `reloadStateFromStorage()` → `parseSyncedSettings()` で `[1, 2, 3]` へ安全補完される（かつ不要な再プッシュも発生させない）。
     - `js/storage.js`：`EigoStorage` へ 6 プロパティ（`DIFFICULTY_LEVELS`, `DEFAULT_DIFFICULTY`, `DIFFICULTY_LABELS`, `normalizeDifficulty`, `normalizeIncludedDifficulties`, `matchesDifficultyFilter`）を再公開。`resetBattleRecord()`・`clearAllHistory()` は `KEYS.SETTINGS` を保持するため `includedDifficulties` はリセット時も維持される。
     - `js/app.js`：`parseSyncedSettings` で `includedDifficulties: new Set(Storage.normalizeIncludedDifficulties(src))` を復元、`state.includedDifficulties` 保持、`persistSettings` で `DIFFICULTY_LEVELS.filter((lv) => state.includedDifficulties.has(lv))` を保存、`reloadStateFromStorage` で同期反映、`state.recordsFilter` へ `difficulty: 'all'` 追加。
  4. **出題プール・オートセーブ・ボス追問（`js/quiz-session.js`）**：
     - `getSelectedPool(appState)`：
       ```js
       if (!st || !storage || !st.includedFlagLevels || !st.includedDifficulties) return [];
       return getRawSelectedPool(st).filter(
         (q) =>
           st.includedFlagLevels.has(storage.getFlagLevel(q.key)) &&
           st.includedDifficulties.has(storage.normalizeDifficulty(q.difficulty))
       );
       ```
     - **オートセーブ互換**：`buildAutosavePayload` は `questionKeys` を保存し、`restoreAutosaveSession` は `getAllQuestions()` から問題オブジェクトを再解決するため、Task #47 以前の既存オートセーブも `q.difficulty` 付きでそのまま再開できる。
     - **ボス追問の安全フォールバック（`appendNextBossQuestion`）**：通常通り `getSelectedPool()`（`weak` 時は苦手優先→`pool`）から抽選するが、万一中断中に他端末同期や街画面操作で `includedDifficulties = []` / `includedFlagLevels = []` となり `pool` が空になった場合でも、ボス戦が未撃破（`bossHp > 0`）のまま結果画面へ誤遷移しないよう、**`getRawSelectedPool()` → `sess.questions`** の順でフォールバック抽選する。
     - 「間違えた問題だけ復習する」（`customQuestions` 渡し）および戦績タブ④「絞り込んだ苦手を復習する」（タブ④独自フィルタで `customQuestions` 渡し）は `getSelectedPool` を通らないため、街画面の `includedDifficulties` と独立して期待通り動作する。

- **UI / レスポンシブ / アクセシビリティ / 音声**：
  1. **街画面（`#view-setup`）**：
     - `4. フラグで絞り込み` の直下に `<section class="panel" aria-labelledby="difficulty-filter-section-title">` を配置。
     - 見出し `5. 難易度で絞り込み`・補足 `複数選択できます（デフォルトはすべてON）`・右アクション `<button type="button" class="text-btn" id="difficulty-filter-select-all">すべてON</button>`。
     - 3 カード（`#difficulty-filter-list` 内 `#setup-difficulty-{1,2,3}-btn`、`data-difficulty="{1,2,3}"`、`aria-pressed`、`#setup-difficulty-{1,2,3}-count`）：
       - `1`: `<span class="difficulty-stars" aria-hidden="true">★</span> かんたん`
       - `2`: `<span class="difficulty-stars" aria-hidden="true">★★</span> ふつう`
       - `3`: `<span class="difficulty-stars" aria-hidden="true">★★★</span> むずかしい`
     - **クロスフィルタ件数連動（`js/screens-ui.js`）**：
       - `renderFlagFilterCards(el, st, rawPool)`：各フラグ件数は `rawPool` のうち `st.includedDifficulties` に一致する問題から集計。
       - `renderDifficultyFilterCards(el, st, rawPool)`：各難易度件数は `rawPool` のうち `st.includedFlagLevels` に一致する問題から集計（未選択の難易度カードにも「ONにしたら増える件数」を表示）。
     - **出発ボタンガード・ヒント優先順位（`renderLaunchSummary`）**：
       1. 解答形式 0 件 → 既存案内
       2. 章・パターン 0 件 → 既存案内
       3. `rawPool.length === 0` → 既存案内（和訳＋入力式のみ／WM＋英文のみ）
       4. `st.includedFlagLevels.size === 0` → 既存フラグ案内
       5. `st.includedDifficulties.size === 0` → **`「★ かんたん」「★★ ふつう」「★★★ むずかしい」から1つ以上選択してください`**（`startQuizBtn.disabled = true`）
       6. `activePool.length === 0` → 通常：`選択中の条件に合う問題がありません。フラグや難易度の条件を確認してください。` ／ 苦手：`選択中の条件に合う苦手問題はありません。通常モードやフラグ・難易度の条件を確認してください。`
       7. 候補あり → `#setup-match-hint` 末尾へ `/ 難易度すべて` または `/ ★ かんたん・★★ ふつうのみ` 等を追記。
  2. **クイズ画面（`#view-quiz`）**：Task #1 シンプル化方針に従い **無変更**（難易度 UI・バッジ非設置）。音声（Web Audio SE・480ms 遅延 TTS・クリア BGM）への影響なし。
  3. **結果画面（`#view-result`）＆ 戦績タブ④「問題一覧」（`#view-records`）**：
     - 共通行生成 `renderRecordRowHtml` の `.record-tags` 内（`.tag-pattern` の直後）に `<span class="tag tag-difficulty is-difficulty-{1|2|3}">{escapeHtml(label)}</span>` を表示。
     - 戦績タブ④ `.filter-selects` 内の `#filter-flag` 直後に `<label class="filter-field"><span class="filter-label">難易度</span><select id="filter-difficulty" class="select-input">`（`all` / `1` / `2` / `3`）を追加。
     - `matchesRecordsFilter` へ `!storage.matchesDifficultyFilter(q.difficulty, f.difficulty)` を追加し、一覧表示と「絞り込んだ苦手 ○問 を復習する」ボタンを単一関数で統一。
     - `getRecordsFilterKey` に `f.difficulty || 'all'` を含め、難易度変更時に段階描画（`recordsVisibleCount`）を先頭 50 件へリセット。
     - 攻略中（`#37`）は `#br-questions-content` ごと非表示ロックされるため `#filter-difficulty` も自動保護。
  4. **ヘルプモーダル（`#help-modal`）**：
     - 第5節見出しを `5. 難易度・フラグ・過去10回成績・苦手判定` に更新し、3段階難易度（`★ かんたん` / `★★ ふつう` / `★★★ むずかしい`）で街画面・問題一覧から絞り込める旨を1項目追記（アイテムのレア度語句は引き続き記載禁止）。
  5. **色覚配慮・WCAG AA（≥ 4.5:1）・レスポンシブ（375px / 768px / 1280px）**：
     - すべてのカード・バッジで星数＋日本語ラベルを併記。3段階フラグ（青 `#1d4ed8` / 黄 `#d97706` / 赤 `#b91c1c`）と明確に区別できる **エメラルド（1）／インディゴ（2）／バイオレット（3）** 配色を採用（計算済みコントラスト比は全組み合わせ **5.40:1 〜 12.6:1** で WCAG AA 基準 4.5:1 以上をクリア）：
       - **ライトモード（`css/screens.css`）**：
         - `1`（かんたん）：bg `#ecfdf5` / text & stars `#065f46`（7.29:1） / border `#059669` / checkbox `#047857`（白文字 5.48:1）
         - `2`（ふつう）：bg `#eef2ff` / text & stars `#3730a3`（8.88:1） / border `#4f46e5` / checkbox `#4338ca`（白文字 7.90:1）
         - `3`（むずかしい）：bg `#f5f3ff` / text & stars `#5b21b6`（8.19:1） / border `#7c3aed` / checkbox `#6d28d9`（白文字 7.10:1）
       - **ダークモード（`css/theme-dark.css` の `@media not print` 内）**：
         - `1`：card bg `rgba(16, 185, 129, 0.16)` / badge bg `rgba(16, 185, 129, 0.2)` / text & stars `#6ee7b7`（7.66:1〜） / border `#34d399` / checkbox `#047857`
         - `2`：card bg `rgba(99, 102, 241, 0.18)` / badge bg `rgba(99, 102, 241, 0.24)` / text & stars `#c7d2fe`（8.37:1〜） / border `#818cf8` / checkbox `#4338ca`
         - `3`：card bg `rgba(139, 92, 246, 0.18)` / badge bg `rgba(139, 92, 246, 0.24)` / text & stars `#ddd6fe`（8.93:1〜） / border `#a78bfa` / checkbox `#6d28d9`
     - レイアウト：`.difficulty-filter-grid` は PC・タブレット（`> 680px`）で `repeat(3, minmax(0, 1fr))`、`@media (max-width: 680px)`（既存の同ブロック内に追記し `@media` 厳密降順を維持）で `1fr`（375px 幅でも折り返し・横スクロールなし）。`.difficulty-filter-card` は `min-height: 44px; touch-action: manipulation;` を明示。

- **`sw.js` キャッシュ更新方針**：
  - 新規アセット追加なしのため `PRECACHE_ASSETS` は不変。
  - `data/questions-bundle.js`・`index.html`・CSS・JS の更新をオフライン PWA へ確実に配信するため、`node scripts/bump-sw.mjs` を実行して `CACHE_NAME` を `eigo-quest-v38` → `eigo-quest-v39` へバンプする。

### 実装ステップ
1. **`scripts/questions-cli.mjs` 拡張 ＆ JSON/バンドル更新**：
   - `REQUIRED_KEYS` へ `'difficulty'` 追加、`computeDifficulty` / `initDifficulty` / `--force` / `validate` / `stats` / `build` を実装。
   - `node scripts/questions-cli.mjs init-difficulty --grade j1` を実行し、全 12 JSON へ `difficulty` を付与（再実行で `updatedRecords=0` の冪等性を確認）。
   - `node scripts/questions-cli.mjs validate --grade j1`・`stats --grade j1`（`700 / 724 / 460` 分布確認）・`build --grade j1` で `data/questions-bundle.js` を再生成。
2. **データ層・ストレージ層実装**：
   - `js/question-bank.js`・`js/grading.js` へ `difficulty` 正規化と受け渡しを実装。
   - `js/storage-schema.js`・`js/storage.js` へ `DIFFICULTY_LEVELS` / `DEFAULT_DIFFICULTY` / `DIFFICULTY_LABELS` / `normalizeDifficulty` / `normalizeIncludedDifficulties` / `matchesDifficultyFilter` および `mergeImportedSettings` 対応を実装。
   - `js/quiz-session.js` の `getSelectedPool` へ難易度絞り込み、`appendNextBossQuestion` へプール空時フォールバックを実装。
3. **HTML / CSS / UI・アプリ統合**：
   - `index.html` へ街画面 `5. 難易度で絞り込み`・タブ④ `#filter-difficulty`・ヘルプモーダル第5節追記を実施。
   - `css/screens.css`・`css/theme-dark.css` へライト／ダーク／レスポンシブスタイルを追加（`screens.css` の `@media` 厳密降順および `theme-dark.css` の `@media not print` 内配置を厳守）。
   - `js/app.js`・`js/screens-ui.js` へ設定永続化・クロスフィルタ・全 OFF ガード・ヒント同期・難易度バッジ・タブ④フィルタ＆50件リセットを実装。
4. **PWA キャッシュ更新**：
   - `node scripts/bump-sw.mjs` で `sw.js` の `CACHE_NAME` を `eigo-quest-v38` → `eigo-quest-v39` へバンプ。
5. **既存テスト契約更新 ＆ 回帰テスト追記**：
   - `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` を更新・追記し、`node test/check-all.mjs` 全件 PASS を確認する。

### 検証計画
- **コードレビュー重点観点（Step 4 入口）**：
  1. **バグ・エッジケース**：`computeDifficulty` の境界値（`word` 4/5/6/7/8字・アポストロフィ・`P08`〜、`idiom` 語数/文字数/`~`、`sentence` 4/5/6/7/8語・`P05`〜）・同一語句 3 パターン単調増加、クロスフィルタ件数（全 OFF 時 0 問・部分 ON 時非選択カードの件数維持）、`includedDifficulties: []` のリロード／クラウド同期保持、ボス追問のプール空時フォールバック、`spell_rewrite` 時の元問題 `difficulty` 維持、タブ④フィルタ変更時の 50 件段階描画リセット。
  2. **セキュリティ・プライバシー（IPA 1.1〜1.11）**：個人情報非収集、`localStorage` / クラウド復元時の `includedDifficulties` 破損・危険キー（`__proto__` / `constructor` / `prototype`）防御、すべての動的 HTML 描画での `escapeHtml()` / `textContent` 徹底、`scripts/questions-cli.mjs` のシェル実行 API 不使用・パス境界チェック、`sw.js` 同一オリジン制限。
  3. **規約・アーキテクチャ準拠**：ゼロビルド・IIFE＋`window.*`・`./` 相対パス、`js/storage-schema.js` および `js/question-bank.js` の純粋層維持、`css/screens.css` の `@media` 厳密降順、`#view-quiz` 無変更、`#help-modal` にアイテムレア度語句非混入、`sw.js` バンプ済み。
  4. **UI/UX・レスポンシブ**：375px / 768px / 1280px で横スクロールなし、タップ領域 ≥ 44px、星数＋ラベル併記、ライト／ダーク両テーマの WCAG AA ≥ 4.5:1、印刷時ライト配色維持。
  5. **Plan・スコープ整合**：既存ファイル削除 0 件、EXP / HP ダメージ / 制限時間 / ボス体力 / ドロップ率の非変更、ルールファイル（`.agent/`）への無断編集なし。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS・`scripts/questions-cli.mjs` の構文チェック・禁止パターン・純粋層検査、`scripts/questions-cli.mjs validate --grade j1` エラー 0 件、全 7 CSS ブレース整合＆5 CSS `@media` 厳密降順、新規 9 DOM ID 実在＆重複なし、クイズ画面難易度 UI 非混入、ヘルプモーダルレア度語句チェック、`sw.js` 整合。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 既存契約更新（Task #45 `EigoStorage` 全 75 プロパティ＋`freeze` 契約、Task #14 CLI フィクスチャ、`createDefaultAppState`）を含め全既存テスト PASS。
  - **新規 Task #47 単体テスト**：
    - `scripts/questions-cli.mjs`：`difficulty` 欠落・不正値（`0`, `4`, `1.5`, `'1'`, `null`, `true`）で `validate` 失敗、`init-difficulty` の付与＆冪等性（手動変更保護）＆ `--force` 再計算、`build` の `difficulty` 出力・決定論性、`stats` の難易度内訳、実データ 1,884 問で `700 / 724 / 460` および同一語句 3 パターン単調増加（`01 <= 02 <= 03`, `04 <= 05 <= 06`, `07 <= 08 <= 09`）の検証。
    - `EigoQuestionBank` / `EigoGrading`：全 1,884 問の `difficulty ∈ {1,2,3}`、欠損・不正値→`2` フォールバック、`spell_rewrite` 対象入力問題の `difficulty` と `pairChoices` 両立。
    - `EigoStorageSchema` / `EigoStorage`：`normalizeDifficulty`、`normalizeIncludedDifficulties`（未設定・`[]` 保持・破損・重複/逆順・危険キー）、`matchesDifficultyFilter`、`exportCloudSnapshot` / `importCloudSnapshot`（`[]` 保持・旧クラウド互換・`theme`/`soundEnabled` ローカル隔離維持）、成績／戦績リセット時の `includedDifficulties` 保持。
    - `EigoQuizSession`：`getSelectedPool` のフラグ×難易度 AND 絞り込み、`includedDifficulties = []` 時の 0 問、`appendNextBossQuestion` のプール空時安全フォールバック（`bossHp > 0` でクラッシュせず追加継続）。
    - `EigoScreensUI`：街画面 3 カードのクロスフィルタ件数・全 OFF 出発無効＆案内文・`すべてON` 復帰・ヒント表記、結果画面／タブ④の難易度バッジ描画、タブ④ `#filter-difficulty` と `matchesRecordsFilter` 統一・50 件リセット。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - **新規 Task #47 E2E テスト**：
    - 街画面 `5. 難易度で絞り込み`：デフォルト 3 カード ON・各 `該当：○問`（合計 1,884 問）・フラグとのクロスフィルタ連動・複数選択（例：`★ かんたん`＋`★★★ むずかしい`）・全 OFF で `#start-quiz-btn` 無効化＆案内文表示・リロード後も `[]` 保持・`すべてON` 復帰。
    - 組み合わせ 0 問ガード（文字入力式のみ＋英文英訳のみ＋`★ かんたん` のみ → 0 問・出発無効化）。
    - 出題検証：`★ かんたん` のみ ON で出発し、クイズ画面に難易度UIが混入していないこと・出題された問題がすべて `difficulty === 1` であること・結果画面の行に `.tag-difficulty.is-difficulty-1` が表示されること。
    - 戦績タブ④ `#filter-difficulty` 4 択切替：50 件段階描画リセット、難易度バッジ表示、`絞り込んだ苦手 ○問 を復習する` の件数一致、攻略中（`#37`）はタブ④ロックで非表示。
    - ヘルプモーダル：難易度記載あり・アイテムレア度表記なし。
    - 375px / 768px / 1280px × ライト／ダーク：横スクロールなし、3 カードのタップ高さ ≥ 44px、WCAG AA コントラスト比 ≥ 4.5:1（`.difficulty-filter-card`・`.tag-difficulty`）。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - `localStorage` へ `includedDifficulties: 'bad'` / `[0, 99, '__proto__']` / 危険キー混入 JSON を注入してリロードし、プロトタイプ汚染ゼロ・`[1, 2, 3]` 安全フォールバック・XSS スクリプト不発・許可外ドメイン通信 0 件・`pageerror` 0 件を確認。
- **回帰テスト追記（`scripts/` 該当時）**：
  - `scripts/questions-cli.mjs` の `init-difficulty` / `--force` / `validate` / `stats` / `build` 回帰テストを `test/test-unit.mjs` へ常設化し、`node scripts/questions-cli.mjs validate --grade j1` と `node scripts/questions-cli.mjs stats --grade j1` も実行確認する。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・補強した点**：
  1. **算出基準の完全再現検証**：実データ `data/questions/j1/*.json`（1,884 問）に対し Step 1 の算出式を検証し、`700 (37.2%) / 724 (38.4%) / 460 (24.4%)`、解答形式別・区分別・全 12 単元別（各単元各難易度 18 問以上）が 1 問の誤差もなく完全一致することを確認。さらに `isLate` / `isVeryLate` は `P(\d+)` の数値比較（`>= 5` / `>= 8`）とすることで将来の中2・中3（`P11`〜`P19`）にも破綻なく拡張可能とした。
  2. **ボス戦追問のエッジケース補強**：`js/quiz-session.js` の `appendNextBossQuestion` は `getSelectedPool()` が空になると `false` を返し、結果として `bossHp > 0` のまま結果画面へ遷移する潜在リスクがあった（中断再開前に設定を全 OFF へ変更／クラウド同期した場合など）。`getSelectedPool()` 空時は `getRawSelectedPool()` → `sess.questions` へフォールバックする設計へ補強した。
  3. **`spell_rewrite` 時の難易度一貫性**：入力式問題の `pairChoices` は選択肢配列のみペア参照し、`difficulty` は元の入力式問題自身の値を維持することで、結果画面・問題一覧の `q.key` と齟齬が起きないよう明文化した。
  4. **既存テストへの影響箇所を事前特定**：
     - `test/test-unit.mjs` L6019（Task #45 `EigoStorage` 公開キー数 `69` 厳密一致契約）→ `75` へ更新（`DIFFICULTY_*` 6 API 追加）。
     - `test/test-unit.mjs` L6529（Task #14 CLI テストフィクスチャが 8 キーで `init-enabled` 後に `validate` 実行）→ フィクスチャへ `difficulty` を付与し、Task #47 テストで `difficulty` 欠落・不正値の検証を網羅。
     - `test/test-unit.mjs` L4804（`createDefaultAppState`）→ `includedDifficulties` と `recordsFilter.difficulty` を追加。
     - `test/check-static.mjs` L258（`css/screens.css` の `@media (max-width)` 厳密降順・重複禁止）→ 既存 `@media (max-width: 680px)` ブロック内に `.difficulty-filter-grid` を配置する設計とした。
  5. **配色コントラスト実測検証**：ライト・ダーク両テーマの全カード／バッジ組み合わせ（選択・非選択・チェックボックス・説明文）の WCAG 2.1 コントラスト比を算出し、全件 5.40:1 以上（AA 基準 4.5:1 以上）を満たすカラー値を確定。ダーク配色は `@media not print` 内へ配置し、印刷時は自動でライト配色へ戻る設計とした。
  6. **感性プロトタイプ不要の判断**：新規 BGM・SE・独自グラフィック・新規画面遷移・主要アニメーションを含まず、既存デザインシステム（Task #39 カード＆タグ）の踏襲であるため試作 Artifact は不要と判断。
  7. **承認モード・ルール変更ゲート**：`/tasklist-auto 47`（Step 2 Plan 一括承認済み）によりステータスを `【計画済み】` へ更新済み。なお、`.agent/rules/question-authoring-rules.md` と `.agent/skills/question-create/SKILL.md` の必須 10 キー化は **ルール変更承認ゲート対象** のため Step 3 では変更せず、別途ユーザー承認後に `rule-agent` で実施する。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- 指摘（Critical / Major / Minor の件数と要旨）：
  - **Critical：0 件 ／ Major：0 件 ／ Minor：1 件**
  - **Minor 1 件**：`scripts/questions-cli.mjs` L93 の `if (!(type in TYPE_TO_PATTERN_CODE)) return 2;` は `Object.prototype` 継承プロパティ名（`toString` 等）を弾くため `Object.prototype.hasOwnProperty.call(TYPE_TO_PATTERN_CODE, type)` がより厳密。ただし直後の L95〜102 で `_en_to_ja_choice` / `_ja_to_en_choice` / `_ja_to_en_input` 接尾辞チェックにより確実に `2` へフォールバックされるため実害なし。
  - **5 観点独立検証結果**：
    1. **バグ・エッジケース（PASS）**：`computeDifficulty` 算出式（単語・熟語・英文・単元進行・出題形式・閾値）の仕様完全一致、`init-difficulty` の冪等性（手動調整保護）＆ `--force`、全 1,884 問の既存 9 キー＆順序不変、全 628 語句・文の 3 パターン単調増加、クロスフィルタ件数連動、`includedDifficulties: []` のリロード／クラウド同期保持、旧クラウド互換、`appendNextBossQuestion` の空プールフォールバック（`getRawSelectedPool` → `sess.questions`）、`spell_rewrite` 時の元問題難易度維持、タブ④フィルタ変更時 50 件リセット、戦績タブ④苦手復習＆結果画面「間違えた問題だけ復習する」の独立動作を確認。
    2. **セキュリティ・プライバシー［IPA 1.1〜1.11］（PASS）**：`textContent` / `escapeHtml()` 徹底、`normalizeDifficulty` 整数 `1..3` 制限、プロトタイプ汚染（`__proto__` / `constructor` / `prototype`）防御、`localStorage` `try/catch` と異常値フォールバック、個人情報非収集、`firestore.rules` 無改変（13 項目・`profile` 削除禁止・`ownsRankingKey` 二重検証維持）、`scripts/questions-cli.mjs` シェル実行 API 不使用＆パス境界チェック、`sw.js` 同一オリジン制限、`console.log` デバッグ混入 0 件を確認。
    3. **規約・アーキテクチャ準拠（PASS）**：ゼロビルド・IIFE＋`window.*`・`./` 相対パス統一、`js/storage-schema.js` / `js/question-bank.js` の純粋層維持、`css/screens.css` の `@media` 厳密降順、`css/theme-dark.css` の `@media not print` 内配置、`sw.js` の `CACHE_NAME` バンプ（`eigo-quest-v38 → v39`）を確認。
    4. **UI/UX・レスポンシブ（PASS）**：クイズ画面 `#view-quiz` 無変更（難易度 UI・バッジ非設置）、ヘルプモーダル第5節に難易度説明あり・アイテムレア度表記なし、全カード／バッジで星数＋日本語ラベル併記、3 段階フラグと混同しない緑・青紫・紫配色、ライト／ダーク（選択・非選択・バッジ）および印刷時ライト出力すべて WCAG AA ≥ 4.5:1、375px / 768px / 1280px 横スクロールなし、タップ領域 ≥ 44px を確認。
    5. **Plan・スコープ整合（PASS）**：無承認削除 0 件、EXP / HP ダメージ / 制限時間 / ボス体力 / ドロップ率 / 音声仕様無変更、`data/questions-bundle.js` と `data/questions/j1/*.json` のバイト一致を確認。なお作業ツリーには Step 3 着手前（15:47 UTC）に更新済みの `.agent/rules/question-authoring-rules.md` および `.agent/skills/question-create/SKILL.md` が含まれており、必須 10 キー仕様・算出式・バリデーション記述が実装と完全整合していることも併せて確認済み。
- `code-agent` 差し戻し・対応内容・未採用 Minor の理由：差し戻し 0 回（Critical / Major 0 件）。Minor 1 件（`scripts/questions-cli.mjs` L93 `in` → `hasOwnProperty`）は直後の接尾辞ガードで完全に安全化されており実害ゼロのため今回見送り。
- 人へ判断を仰いだ論点：なし（`/tasklist-auto 47` にて Step 1・2 承認済み。Step 5 PR 準備へ進行可能）。

### 実施項目・コマンド・結果
- 問題 JSON バリデーション＆統計（`node scripts/questions-cli.mjs validate --grade j1` ＆ `stats --grade j1`）：**PASS**（12 ファイル・1,884 問・enabled=1884・エラー 0 件、`★かんたん=700 [37.2%] / ★★ふつう=724 [38.4%] / ★★★むずかしい=460 [24.4%]`、全 12 単元すべて各難易度 18 問以上）
- 静的・構文チェック（`node test/check-static.mjs`）：**PASS（74 PASS / 0 FAIL、0.88s）**
- ロジック単体検証（`node test/test-unit.mjs`）：**PASS（79 PASS / 0 FAIL、2.78s）**（Task #47 単体・異常データ 5 テストスイート含む）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**PASS（29 PASS / 0 FAIL、72.04s）**（Task #47 E2E・375/768/1280px・ライト/ダーク WCAG AA・XSS・許可外通信 0 件・`pageerror` 0 件含む）
- 標準一括ランナー（`node test/check-all.mjs`）：**PASS（3 PASS / 0 FAIL、総実行時間 75.70s）**
- セキュリティテスト ＆ QA 追加独立検証：**PASS**
  - `HEAD` 比較による全 12 JSON（1,884 問）不変性チェック：既存 9 キー・ID・並び順の変更 0 件、`computeDifficulty` 不一致 0 件、解答形式別（選択 `596/468/192`・入力 `104/256/268`）＆区分別（単語 `428/306/172`・熟語 `116/170/104`・英文 `156/248/184`）が仕様と完全一致、`data/questions-bundle.js` のバイト一致（`bundleByteEqual: true`）を確認。
  - 追加 Playwright 検証：非選択難易度カード（`:not(.is-selected)`）の WCAG AA コントラスト（ライト最小 `6.10:1`・ダーク最小 `8.48:1`）、ダークモード＋`@media print` のライト配色フォールバック（`7.14:1`〜`8.68:1`）、および街画面 `includedDifficulties: []` 状態でも戦績タブ④「絞り込んだ苦手を復習する」と結果画面「間違えた問題だけ復習する」が独立して出題できることを確認。
  - 破損 `localStorage`・危険キー（`__proto__`）・XSS ペイロード（`<img src=x onerror=...>`）注入後のプロトタイプ汚染 0 件・XSS 不発・`[1, 2, 3]` 安全フォールバック・許可外ドメイン通信 0 件を確認。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 不具合・差し戻し 0 件のため緊急のルール改定は不要。
- 今後の自動化・回帰強化メモ（任意）：問題データ更新 PR 時に「`data/questions/j{1,2,3}/*.json` と `data/questions-bundle.js` の最新一致検証（`build` 忘れ防止）」を `test/check-static.mjs` へ常設化すると、将来の中2・中3 問題追加や難易度手動調整時のビルド漏れを機械的に防げる（必要に応じ別タスクで検討）。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**:
  - 問題データ・CLI・バンドル：`scripts/questions-cli.mjs`, `data/questions/j1/*.json`（12ファイル・1,884問）, `data/questions-bundle.js`
  - アプリ本体：`js/question-bank.js`, `js/grading.js`, `js/storage-schema.js`, `js/storage.js`, `js/quiz-session.js`, `js/screens-ui.js`, `js/app.js`, `index.html`, `css/screens.css`, `css/theme-dark.css`, `sw.js`（`CACHE_NAME`: `eigo-quest-v38 → v39`）
  - テスト：`test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`
  - ルール・スキル・正本ドキュメント：`.agent/rules/question-authoring-rules.md`（承認後 `rule-agent` 改定）, `.agent/skills/question-create/SKILL.md`（承認後 `rule-agent` 改定・カスタムスキル同期済み）, `.agent/rules/eigo-quest-spec.md`（Step 5 仕様同期）, `TaskList.md`, `docs/tasks/47-question-difficulty.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/56
- **備考**: 既存ファイル削除 0 件、`firestore.rules` 無変更、クイズ画面 `#view-quiz`・既存 EXP/HP/制限時間/ボス仕様無変更。全試験（静的 74 / 単体 79 / E2E 29 / CLI 検証＆統計 / QA 追加独立検証）PASS、Critical・Major 指摘 0 件。
