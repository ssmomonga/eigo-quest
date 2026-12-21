# Task #36: 文章問題の選択肢で差分（着目箇所）に下線を引く

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 中学1年生が文章問題（4択）を解くとき、長い英文や日本語訳の中で「どこが違うのか」を瞬時に見比べられるようにし、スペル『エイゴ』の文法・表現の着目ポイント（例：`Do` と `Does`、肯定と否定、語尾の違いなど）を直感的に学べるようにする。
- **対象パターン（36-1 = A案）**：
  - **英文→和訳（選択式）** および **和文→英訳（選択式）** の両方を対象とする。
  - アイテム `スペル改変の禁書《スペル・リライト》`（`spell_rewrite`）で文字入力式から4択に変換された文章問題も含める。
  - **単語問題（単語の和訳・英訳）は対象外** とする（単語単体は選択肢全体が別語であるケースが多く、文字単位の下線が逆に読みにくくなるため）。
- **表示切り替え（36-2 = A案）**：
  - 対象問題では **常時自動表示** とし、設定項目・ON/OFF トグルは設けない（クイズ画面シンプル化維持・保存データ変更なし）。
- **差分検出ルール（36-3 = A案）**：
  - **4択すべてを対称的に比較** し、答えが漏れないようにする（正解とだけ比較する非対称な下線は禁止。全4選択肢に対して同じ基準で、全選択肢に共通する部分を非下線、それ以外の差分部分に下線を引く）。
  - **英文（和文→英訳の選択肢）**：**単語／句読点単位** で比較する（単語の途中で不自然に下線が途切れないようにする）。
  - **和文（英文→和訳の選択肢）**：**文字単位** で比較する。
  - **共通率 50% 未満の場合は下線なし**：選択肢同士がほぼ別文で共通部分が全体の **50% 未満** にしかならない場合は、画面中が下線だらけになって逆に読みにくくなるため下線を一切引かない。

### UI / 演出 / データ保存
- **下線スタイル**：
  - CSS の `text-decoration-line: underline`、太さ `2px`、オフセット `3px`（文字のベースラインやディセンダと重ならず読みやすい間隔）。
  - **ライト／ダーク両対応**：両テーマで十分な視認性・コントラストを確保し、**回答後（正解・不正解・減光状態）は `currentColor` を使用** して正誤フィードバック色・減光色に自然追従させる。
- **アイテム演出中の固定**：
  - `刹那の二択眼《デリート・ハーフ》`（`delete_half`）発動中（不正解2択を1秒間グレーアウトしている間）は、グレーアウトされた選択肢を除外して再計算せず、**初期表示時の下線状態を固定維持** する（答えのヒントが過剰に漏れるのを防止）。
- **データ保存・構造**：
  - **保存データ（`localStorage` / Firebase）の変更なし**（設定項目・保存キーの追加なし）。
  - **`sess.currentChoices` はプレーン文字列のまま維持** する（HTML タグや下線用マークアップを混ぜず、正誤判定・キー入力・読み上げ・履歴に影響させない）。
- **アクセシビリティ・安全性**：
  - 色だけに頼らず下線形状で差分を示す。
  - 差分ハイライト用マークアップを生成する場合も、選択肢のテキスト部分は必ず `escapeHtml()`（または `textContent` と DOM ノード組み立て）を通し、XSS を完全に防止する。

### エッジケース・制約
- 選択肢が4択未満（将来データや異常ケース）や重複選択肢がある場合でも、例外を出さず安全に差分判定または下線なしで描画する。
- 共通率が 50% ちょうど以上の場合のみ下線を表示し、50% 未満では下線を引かない。
- 句読点・アポストロフィ（例：`don't`, `isn't`, `?`, `.`）・複数スペースを含む英文でも、元のテキスト内容・空白を欠落させず表示する。
- 回答後の `is-correct` / `is-wrong` / `is-dimmed` スタイル適用時も下線の可読性・文字とのバランスを損なわない。
- `spell_rewrite` 使用時は変換後の4択生成タイミングで対称比較・下線描画を行う（単語の入力式へ使用した場合は対象外で下線なし）。
- 個人情報収集・外部通信は一切なし。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-21 全A案で承認確定**）：
  - **36-1 = A**：対象は英文→和訳・和文→英訳の両方（`spell_rewrite` 変換時含む）。単語問題は対象外。
  - **36-2 = A**：常時自動表示・設定項目なし。
  - **36-3 = A**：4択対称比較で答え漏れ防止（英文＝単語／句読点単位、和文＝文字単位、共通率 50% 未満は下線なし）。
  - その他確定事項：`underline` 2px / offset 3px / ライト・ダーク両対応（回答後 `currentColor`）、`delete_half` 中は固定、`escapeHtml()` / `textContent`、保存データ変更なし、`sess.currentChoices` はプレーン文字列維持。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
- **変更**：`js/grading.js`（純粋ヘルパー `tokenizeForChoiceDiff` / `computeChoiceDiffSegments` を追加し `window.EigoGrading` に公開。現行815行→約925行で1,000行目安以内）
- **変更**：`js/app.js`（`renderChoiceButtons` で文章問題のみ差分下線 HTML を描画。`sess.currentChoices` はプレーン文字列のまま維持）
- **変更**：`styles.css`（`.choice-diff` 下線スタイル 2px / offset 3px、回答後 `currentColor`）
- **変更**：`css/theme-dark.css`（ダークモード `.choice-diff` 色、回答後 `currentColor` 上書き防止）
- **変更**：`sw.js`（`node scripts/bump-sw.mjs` で `#36–#40` まとめて `eigo-quest-v28` → `eigo-quest-v29` へバンプ）
- **変更**：`test/test-unit.mjs`（トークナイズ・対称差分・50%境界・重複・異常系単体テスト追加）
- **変更**：`test/test-e2e.py`（英文→和訳／和文→英訳／`spell_rewrite`／単語除外／`delete_half` 固定／ライト・ダーク表示・375px・XSS 確認を追加）
- **新規ファイル追加**：なし（既存 `js/grading.js` に配置するため `index.html` の `<script>` 順および `sw.js` `PRECACHE_ASSETS` 追加不要）
- **ファイル削除**：**なし（0件）**

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  - `localStorage` / Firebase のスキーマ・キー変更は **一切なし**。`sess.currentChoices` はプレーン文字列配列のまま保持し、正誤判定・`1〜4` キー入力・読み上げ・履歴保存に影響させない。
  - **純粋ヘルパー配置**：`js/grading.js`（IIFE＋`window.EigoGrading`、`test/test-unit.mjs` の `DATA_AND_CORE_FILES` に既登録のため直接検証可能）。
  - **トークン分割 `tokenizeForChoiceDiff(text, lang)`（可逆・情報欠落ゼロ）**：
    - `lang === 'en'`：`/([A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*|\s+|[^\sA-Za-z0-9])/g` で単語（短縮形 `don't` / `isn't` / `’` 含む）・空白列・句読点/記号へ分割。`tokens.join('') === String(text)` を保証し、元の空白や句読点を絶対に欠落させない。
    - `lang === 'ja'`：`Array.from(String(text))` で Unicode コードポイント単位に分割（サロゲートペア安全・可逆）。
    - 比較対象トークン判定 `isComparableToken(tok)`：`!/^\s+$/.test(tok)`（空白列は比較分母から除外し、常に `isDiff: false` として空白に下線を引かない）。比較は **大文字・小文字を区別**（英語の文頭大文字・固有名詞の違いも明示するため）。
  - **4択対称差分アルゴリズム `computeChoiceDiffSegments(choices, lang)`**：
    1. 入力検証：`!Array.isArray(choices)` または `choices.length < 2` の場合は `null`（下線なし）。全要素を `String(c ?? '')` 化し、重複排除した `uniqueStrings`（`new Set`）が 2 件未満の場合も `null`。
    2. 順列不変性の保証：`uniqueStrings` を文字列辞書順 `.sort()` してから比較対象トークン配列 `seqList` へ変換する。これにより `shuffleArray` で正解がどの位置に配置されても結果が 100% 同一となり、**答え漏れが原理的に起きない**。
    3. 共通部分抽出：
       - 先頭から全選択肢一致する最長接頭辞 `prefix` を抽出。
       - 残りの末尾から全選択肢一致する最長接尾辞 `suffix` を抽出。
       - 残った中央部分 `middles` のいずれかが空なら `commonMiddle = []`。非空の場合は `commonMiddle = middles[0]` から順に `lcsTokens(commonMiddle, middles[i])` で畳み込む。
       - 性能ガード：`a.length * b.length > 40000` となる異常長文は中央 LCS をスキップし `prefix + suffix` のみで安全に返す（UI ブロック防止）。
       - `commonSeq = [...prefix, ...commonMiddle, ...suffix]`。
    4. **共通率判定式（50% 境界）**：
       - 各選択肢 `i` の比較対象トークン数 `len_i` の平均 `avgLen = (sum(len_i)) / choices.length`。
       - `commonRate = avgLen > 0 ? commonSeq.length / avgLen : 0`。
       - `commonRate < 0.5` の場合は `null` を返して **下線を一切引かない**（別文が混ざるノイズを防止）。
       - `commonRate >= 0.5` ちょうど以上の場合のみ各選択肢をマッピングする。
    5. セグメント生成：
       - 各選択肢 `choices[i]` について、接頭辞・接尾辞は位置一致で `isDiff: false`、中央部分は `commonMiddle` を左から貪欲一致させて一致トークンを `isDiff: false`、不一致の非空白トークンを `isDiff: true`、空白トークンは `isDiff: false` とする。
       - 隣接する同じ `isDiff` のトークンは 1 つの `{ text, isDiff }` へ結合して DOM ノード数を最小化する。
       - 全選択肢に `isDiff: true` が 1 つもなければ（全同一等）`null` を返す。
  - **適用条件・`js/app.js` 連携**：
    - `renderChoiceButtons(q, sess)` 内で `const diffSegmentsList = q && q.kind === 'sentence' ? Grading.computeChoiceDiffSegments(choices, q.pattern.answerLang) : null;` を算出。
    - 単語問題（`q.kind === 'word'`）は `spell_rewrite` 変換後も常に対象外（`null`）。文章入力式に `spell_rewrite` を使った場合は `q.kind === 'sentence'` のため生成4択に対して自動計算・描画される。
    - `delete_half` は既存 `.choice-btn` への `.is-flash-eliminated` クラス付与／解除のみで再描画しないため、**初期表示時の下線が完全に固定維持** される。
    - XSS 防止：`renderChoiceLabelHtml(choiceText, segments)` ですべてのテキスト断片に `escapeHtml()` を通し、差分のみ `<span class="choice-diff">...</span>` で包む。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - `styles.css`（ライトモード）：
    - `.choice-diff { text-decoration-line: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; text-decoration-skip-ink: none; text-decoration-color: var(--primary); }`（`--primary` ≈ `#1B62D6` on `#FFFFFF` ≈ **5.6:1**）。
    - `.choice-btn.is-correct .choice-diff, .choice-btn.is-wrong .choice-diff, .choice-btn.is-dimmed .choice-diff { text-decoration-color: currentColor; }`
  - `css/theme-dark.css`（ダークモード）：
    - `html[data-theme="dark"] .choice-diff { text-decoration-color: var(--primary-ink); }`（`#9BC6FD` on `#151F32` ≈ **9.5:1**）。
    - カスケード上書き防止のため `html[data-theme="dark"] .choice-btn.is-correct .choice-diff, html[data-theme="dark"] .choice-btn.is-wrong .choice-diff, html[data-theme="dark"] .choice-btn.is-dimmed .choice-diff { text-decoration-color: currentColor; }` を併記する。
  - `#40` 赤ビネットとの干渉：中央透明・`z-index: 30`・`.quiz-card` 不透明背景のためコントラスト低下なし。
  - 色だけに頼らず「下線形状」で着目箇所を識別可能。音声・読み上げはプレーン文字列 `q.en` のまま不変。
- **`sw.js` キャッシュ更新方針**：
  - `#36–#40` 一括実装の最後に `node scripts/bump-sw.mjs` を 1 回実行し、`eigo-quest-v28` → `eigo-quest-v29` へバンプする（新規ファイルなしのため `PRECACHE_ASSETS` 変更不要）。

### 実装ステップ
1. `js/grading.js` に `tokenizeForChoiceDiff`, `lcsTokens`, `computeChoiceDiffSegments` を実装し `window.EigoGrading` へ公開する。
2. `js/app.js` に `renderChoiceLabelHtml` を追加し、`renderChoiceButtons(q, sess)` で文章問題のみ差分下線を描画する（`sess.currentChoices` はプレーン文字列のまま）。
3. `styles.css` と `css/theme-dark.css` に `.choice-diff` および回答後 `currentColor` ルールを追加する。
4. `test/test-unit.mjs` と `test/test-e2e.py` に回帰テストを追加する。
5. （`#36–#40` まとめて）`node scripts/bump-sw.mjs` を実行する。

### 検証計画
- **コードレビュー重点観点**：
  - `sess.currentChoices` に HTML が混入していないか／全選択肢で完全対称（シャッフル順非依存）か／`delete_half` 中に再計算されないか／全断片が `escapeHtml()` を経由しているか／性能ガード（`>40000`）があるか／`css/theme-dark.css` で回答後 `currentColor` が上書きされないか。
- **静的・構文チェック（`node test/check-static.mjs`）**：構文エラー 0 件・CSS ブレース一致・`sw.js` 整合確認。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - EN トークン分割の可逆性（`don't`, `Emma.`, 連続空白, `’`）。
  - JA 文字単位分割の可逆性（サロゲートペア含む）。
  - 4択シャッフル順列 24 通りで差分結果が一致すること（答え漏れなし）。
  - 共通率 `0.5` ちょうどで下線あり、`0.49` 以下で `null`。
  - 2〜3択・全同一・重複選択肢・空文字・長文（250トークン超）で例外なし。
  - 実データ `data/chapters.js` の `generateChoices` 出力に対するスモーク確認（文章で自然抽出、例：`私はケンです/した/すか/はありません。`）。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 英文→和訳・和文→英訳で `.choice-diff` が表示され、`text-decoration-line: underline`, `2px`, `3px` であること。
  - 単語問題（選択式＆`spell_rewrite` 後）で `.choice-diff` が 0 件であること。
  - 文章文字入力式＋`spell_rewrite` で `.choice-diff` が表示されること。
  - `delete_half` 発動中に `.choice-diff` のテキスト集合・件数が変化しないこと。
  - 回答後（`is-correct` / `is-wrong` / `is-dimmed`）の `text-decoration-color` が `currentColor`（算出済み `color`）と一致すること（ライト／ダーク両方）。
  - 375px / 768px / 1280px で横スクロール・崩れなし。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - 選択肢文字列に `<img src=x onerror=window.__xss=1>` が含まれても `escapeHtml()` で文字列として表示され `window.__xss` が未定義であること。外部通信増なし。
- **回帰テスト追記**：`test/test-unit.mjs` および `test/test-e2e.py` へ常設追記（`scripts/` 新規追加は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - Step 1 の全仕様に矛盾なし。`共通率 50%` の分母を「比較対象トークン数の平均（`avgLen`）」、空白トークンを非下線・分母除外、順列不変性を「重複排除＋辞書順ソート後の prefix/suffix + 畳み込み LCS」として具体化し、曖昧さを解消済み。
  - 新規ファイルは作らず `js/grading.js`（現行815行）へ収めることで、`index.html`・`sw.js` `PRECACHE_ASSETS` の不要な差分を抑えつつ単体テスト可能性を確保した。
  - **安全停止条件該当なし**。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 Round 1 → Rework R1 → Round 2 全員合格）
- **Round 1 指摘**：
  - `reviewer_1` Major #3 / `qa_agent_1` Minor #2：`test/test-e2e.py` の `#36` XSS テストが `computeChoiceDiffSegments` を直接呼ぶのみで `renderChoiceLabelHtml` → DOM を検証しておらず、`spell_rewrite` 側の `expectedCount > 0` も欠けていた（アプリ本体 `js/app.js` は両分岐とも `escapeHtml()` 済みで安全）。
- **Rework R1 対応（`code_agent_3`）**：
  - `test/test-e2e.py` に `assert rewrite_check["expectedCount"] > 0` を追加し、`window.EigoGrading.generateChoices` を一時差し替え（`finally` で復元）して `spell_rewrite` → `renderChoiceButtons` → `renderChoiceLabelHtml` → `escapeHtml` → DOM の実 XSS 検証へ強化。
- **Round 2 判定（全会一致 PASS）**：
  - `qa_agent_2`: **`APPROVE`**（Critical `0` / Major `0` / 新規 Minor `0`）
  - `reviewer_2`: **`APPROVE`**（Critical `0` / Major `0` / Minor `5` 非ブロッカー）
  - `challenger_2`: **`APPROVE`**（AST・モンキーパッチ復元・境界検証 PASS）
  - `auditor_2`: **`CLEAN`**（改ざん・不要成果物・テスト弱体化なし）
- **人へ確認を仰ぐポイント／持ち越し Minor（非ブロッカー）**：
  - `reviewer_2` Minor #1 / `auditor_2` Caveat #1：XSS モックで `<img src=x onerror=window.__xss=1>` が4択共通部（非差分トークン）に配置されている点（`js/app.js:1468-1472` は両分岐とも `escapeHtml()` 済み）。将来のテスト改修時に差分側トークンにも配置する改善候補。
  - 任意 E2E 補強候補：回答前 `textDecorationColor` の実測検証。
  - 目視確認：ライト／ダークでの文章4択下線の見やすさ・`#40` 赤ビネット併存時の視認性。

### 実施項目・コマンド・結果（Round 2 最終値）
- 一括試験ランナー（`node test/check-all.mjs`）：**Exit `0`（3 PASS / 0 FAIL、`73.62s`）**
- 静的・構文チェック（`node test/check-static.mjs`）：**`30 PASS / 0 FAIL`**（`0.82s`／既存 `<link>` の `./` なし `[WARN]` 4件のみ）
- ロジック単体検証（`node test/test-unit.mjs`）：**`32 PASS / 0 FAIL`**（`0.69s`／`[7]` Task #36 `3/3`：トークン可逆性・24順列不変・`0.5` 境界・長文LCSガード・`data/chapters.js` スモーク）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**`24 PASS / 0 FAIL`**（`72.11s`／`[7.5]` Task #36 PASS：EN→JA・JA→EN・`spell_rewrite`・単語除外・`delete_half` 固定・回答後 `currentColor` ライト／ダーク・375/768/1280px 横スクロール0）
- セキュリティテスト：`[7.5]` 実 DOM XSS（`imgCount == 0` / `window.__xss is None` / `diffCount > 0` / リテラル保持）PASS、`[8]` 外部通信 0・`pageerror` 0 PASS。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- テストで XSS を検証する場合は純粋関数ではなく必ず DOM 描画経路（`innerHTML` 反映後）を通し、`expectedCount > 0` で空振り PASS を防ぐ。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更内容**：`js/grading.js` に純粋ヘルパー `tokenizeForChoiceDiff` / `lcsTokens` / `computeChoiceDiffSegments` を追加し、`js/app.js` `renderChoiceButtons` / `renderChoiceLabelHtml` で文章4択（`spell_rewrite` 変換時含む・単語除外）に常時自動の対称差分下線を描画。`sess.currentChoices` はプレーン文字列のまま維持し、保存データ変更なし。`styles.css` / `css/theme-dark.css` で `underline 2px / offset 3px`・回答後 `currentColor` 追従を実装。
- **変更ファイル**：`js/grading.js`, `js/app.js`, `styles.css`, `css/theme-dark.css`, `sw.js`（`#36–#40` 一括 `eigo-quest-v28` → `eigo-quest-v29`）, `test/test-unit.mjs`, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/36-sentence-choice-diff-underline.md`
- **PR URL**: Step 5 ブランチ `feat/task-36-40-quiz-ux-flags-hp` → `main` で作成（Step 6 マージ直前に PR URL・`【リリース済み】` を確定）
- **備考**: ロールバック手順は `git revert <merge-commit>` ＋ `sw.js` バンプ。新規ファイル追加・ファイル削除なし。
