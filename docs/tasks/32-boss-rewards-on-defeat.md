# Task #32: ボス戦のEXP・アイテムドロップを撃破時（トドメ時）のみにまとめる

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- Task #30 で導入した「体力 3 のボス戦」において、1〜2 撃目の正解時に都度 EXP 加算・アイテムドロップが発生する挙動を改め、**ボス戦の報酬（EXP 獲得・アイテムドロップ）を 3 撃目の撃破時（トドメ時、`bossHp: 1→0`）のみにまとめて獲得する** 仕様へ変更し、RPG のボス撃破らしい爽快感と緊張感を高める。
- **1〜2 撃目正解時（`bossHp: 3→2`, `2→1`）**：
  - 当該問題の計算 EXP（基本 EXP ＋ 苦手克服ボーナス ＋ 連戦ボーナス、オーバードライブ発動時は ×2）を算出し、`sess.bossAccumulatedExp` へ保留加算するのみ。
  - `Storage.addExp()` による累計 EXP 加算は行わず、`sess.totalGainedExp` および `sess.results[].gainedExp` にも加算しない（`0` 扱い）。レベルアップ判定・演出も発生しない。
  - `Storage.rollItemDrop()` によるアイテムドロップ抽選も行わない。
- **3 撃目（トドメ、`bossHp: 1→0`）正解時**：
  - 3 撃目分の計算 EXP を `sess.bossAccumulatedExp` に加えたうえで、**3 問分合計 × 2 倍（`sess.bossAccumulatedExp * 2`）** をボス撃破報酬として一括で `Storage.addExp()` 加算し、`sess.totalGainedExp` および当該問題の `sess.results[].gainedExp` へ反映する。
  - レベルアップ判定・レベルアップ演出・称号変化はこの撃破タイミングでまとめて発動する。
  - **アイテムドロップ抽選**：撃破時に 1 回 `Storage.rollItemDrop()` を実施する（既存と同じ合計 20.0% の確率テーブル・所持上限 3 個のルールを適用。1〜9 問目の 9 回＋ボス撃破 1 回＝計 10 回抽選・期待値 2.0 個となり既存仕様と完全整合）。
- **1〜9 問目（雑魚戦）**：従来通り 1 問正解ごとに EXP 加算・アイテムドロップ抽選を行う。

### UI / 演出 / データ保存
- **中央ジャッジオーバーレイ（`#judge-exp-badge`）**：
  - 1〜2 撃目正解時（`isBossHit`）：`+X EXP` は表示せず、`⚔️ BOSSにダメージ！（残り ${sess.bossHp}/${sess.bossMaxHp}）` を表示して未獲得であることを明確にする。
  - 3 撃目撃破時（`isBossDefeated`）：一括獲得した総 EXP（3 問分合計 × 2 倍）を表示する（例：`+${expInfo.total} EXP（👑BOSS撃破×2!）`、該当ボーナスがあれば併記）。
- **フィードバックパネル（`#feedback-badge`）**：
  - 1〜2 撃目正解時（`isBossHit`）：`⚔️ BOSS にダメージ！（残り体力 ${sess.bossHp}/${sess.bossMaxHp}・報酬は撃破時にまとめて獲得！）` と表示し、中学 1 年生に報酬が後でまとめて手に入ることを分かりやすく伝える。
  - 3 撃目撃破時（`isBossDefeated`）：`👑 BOSS 撃破！報酬まとめて獲得（+${expInfo.total} EXP・×2ボーナス）！` と表示する。
- **ボス出現バナー・ヘルプモーダル・仕様書**：
  - ヘルプモーダル（`index.html`）および `.agent/rules/eigo-quest-spec.md` のボス戦説明に、EXP・アイテムドロップはボス撃破時にまとめて獲得する旨（途中敗北時は未獲得）を同期する（※ヘルプモーダルにアイテムのレア度・確率は記載しない）。
  - ボス出現バナー（`#boss-appear-overlay`）のサブ文言も整合させる（例：`撃破すると報酬まとめて獲得（EXP 2倍）！`）。
- **データ保存・オートセーブ（`eigo_quest_autosave_v1` / Firebase 同期）**：
  - 既存の `bossHp`, `bossMaxHp`, `bossAccumulatedExp` フィールドをそのまま使用し、新規キー追加は行わない（後方互換維持）。
  - 1〜2 撃目正解後のオートセーブでは、保留中の `bossAccumulatedExp` と減少後の `bossHp` を保存し、再開時にこれらを復元（非負整数へサニタイズ、不正値は `0` フォールバック）することで、撃破時に 3 問分合計 × 2 倍が正しく一括付与されること。

### エッジケース・制約
- **途中敗北（HP 0 強制帰還）**：ボス戦 1〜2 撃目正解後に HP 0 になった場合、ボス未撃破のため保留中の `sess.bossAccumulatedExp` は獲得されずに破棄される（アイテムドロップなし）。従来のペナルティ（`Storage.deductExp(300)`・連戦リセット・オートセーブクリア・HP 10/10 全回復・街へ強制帰還）は従来通り。
- **`漆黒の次元転移《ダーク・ワープ》` 使用時**：従来通りノーダメージ・記録なしで回避し、ボス体力は減らず、EXP 保留加算・付与・アイテムドロップいずれも発生しない。
- **オーバードライブ適用時**：1〜2 撃目正解時に発動していた場合、その 2 倍適用済みの値が `sess.bossAccumulatedExp` に保留され、撃破時にさらにボス × 2 倍が掛かる（従来と総獲得 EXP が一致）。バフ継続抽選（`advanceBuffsAfterQuestion`）は従来通り 1 問ごとに行う。
- **「間違えた問題だけ復習」モード／出題プール 10 問未満のセット**：ボス戦が発生しないため影響なし（従来通り 1 問ごとに EXP 加算・アイテムドロップ）。
- **自己採点（`handleOverrideCorrect`）**：従来通り履歴と表示の上書きのみ（変更なし）。
- **プライバシー・セキュリティ**：個人情報の収集・保存・外部送信なし。復元データ（`bossAccumulatedExp` 等）の型・範囲検証と安全フォールバックを維持する。

### 確認・承認メモ
- 人へ確認した論点・決定事項：`/tasklist-auto 32` により一括承認済み。アイテムドロップはボス撃破時に 1 回抽選（20.0%・所持上限 3・既存トースト演出流用）とし、1 セット合計 10 回抽選（期待値 2.0 個）で既存仕様と整合させた。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
※ **ファイル削除なし**（すべて既存ファイルの編集のみ）。
- `js/app.js`：ボス戦正解時の EXP 保留／撃破時一括加算・アイテムドロップ制御、中央ジャッジバッジ＆フィードバック文言更新、オートセーブ保存・復元時の `bossAccumulatedExp`／`totalGainedExp` 非負整数サニタイズ
- `index.html`：ボス出現バナー（`#boss-appear-overlay`）のサブ文言、およびヘルプモーダル（`#help-modal`）内「2. Lv・経験値（EXP）・連戦ボーナス・ボス戦」の説明文言を同期（アイテムのレア度・確率は記載しない）
- `sw.js`：`node scripts/bump-sw.mjs` により `CACHE_NAME` を `'eigo-quest-v24'` → `'eigo-quest-v25'` へバンプ
- `test/test-e2e.py`：Task #32 の回帰テスト（ボス 1〜2 撃目で累計 EXP・アイテムが増えないこと、オートセーブ中断→再開、3 撃目撃破時に 3 問合計×2 倍一括加算＆アイテムドロップ、途中敗北時の保留破棄、不正 `bossAccumulatedExp` 復元時のサニタイズ）を追記
- （※ `.agent/rules/eigo-quest-spec.md` の同期は Step 5 `tasklist-pr` にて進行役が実施）

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  1. **`js/app.js` `submitAnswer()`（L2452〜2550 周辺）**：
     - 正解時（`isCorrect === true`）：
       - 従来通り `expInfo = Grading.calculateQuestionExp(q, sess.inputMode, statsBefore.isWeak)` に `streakBonus` を加算し、`hadOverdrive` 時は `total * 2` を算出。
       - `isBoss && sess.bossHp > 0` の場合：
         - `sess.bossAccumulatedExp = (sess.bossAccumulatedExp || 0) + expInfo.total;`
         - `sess.bossHp = Math.max(0, sess.bossHp - 1);`
         - `if (sess.bossHp === 0)`（3 撃目撃破）：
           - `isBossDefeated = true;`
           - `const totalBossReward = sess.bossAccumulatedExp * 2;`
           - `expInfo = { ...expInfo, total: totalBossReward, bossBonus: sess.bossAccumulatedExp, bossApplied: true };`
         - `else`（1〜2 撃目ヒット）：
           - `isBossHit = true;`
         - `renderBossHpBar(sess, true);`
       - **報酬付与ガード（`if (!isBossHit)`）**：
         - `isBossHit` が `false` のとき（雑魚戦 1〜9 問目、またはボス 3 撃目撃破時）のみ以下を実行する：
           - `const expResult = Storage.addExp(expInfo.total);`
           - `sess.totalGainedExp = (sess.totalGainedExp || 0) + expInfo.total;`
           - レベルアップ判定・SE・`showLevelUpToast()`
           - `const dropResult = Storage.rollItemDrop();`（当選時 320ms 後に `playDropSound` / `showDropToast` / `renderQuizItemDeck`）
         - `isBossHit === true` のときは上記をすべてスキップする（累計 EXP・`sess.totalGainedExp`・所持アイテムは一切変化せず、レベルアップも起きない）。
     - **`sess.results.push(...)`（L2535〜2541）**：
       - `gainedExp: isBossHit ? 0 : (expInfo ? expInfo.total : 0)` を記録する（1〜2 撃目は `0`、3 撃目撃破時は一括獲得分 `totalBossReward`）。
       - 結果画面（`renderResultView` L2726）は `sess.totalGainedExp` を参照して `獲得 +${gained} EXP` を表示するため、実際の `Storage.addExp()` 合計と完全一致する（問題一覧行では `gainedExp` を描画しないため表示崩れなし）。
     - **不正解・時間切れ・HP 0 強制帰還・ダークワープ**：
       - 不正解時（HP > 0 生存）は `sess.bossAccumulatedExp` と `sess.bossHp` を維持したまま次問へ継続。
       - HP 0 強制帰還時は従来通り `Storage.deductExp(300)`・連戦リセット・`Storage.clearAutosave()`・街へ強制帰還となり、未加算の `sess.bossAccumulatedExp` は自然破棄される。
       - ダーク・ワープ時は従来通り `bossHp`・`bossAccumulatedExp` に一切触れず、報酬・ドロップも発生しない。
  2. **`js/app.js` オートセーブ保存・復元（`saveCurrentAutosave` L610〜640 / `resumeFromAutosave` L668〜765）**：
     - 新規 `localStorage` キーおよび新規 Firestore フィールドは追加しない（既存の `bossHp`, `bossMaxHp`, `bossAccumulatedExp`, `totalGainedExp` をそのまま使用し、Firebase 同期も含めて 100% 後方互換を維持）。
     - `resumeFromAutosave()` 復元時および `saveCurrentAutosave()` 保存時に、非負整数サニタイズ用ヘルパー（例：`sanitizeNonNegativeInt(v)`：`Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0`）を適用し、`bossAccumulatedExp`（`hasBoss` が `false` なら `0`）および `totalGainedExp` に負数・`NaN`・`Infinity`・非数値が混入しても安全に `0` へフォールバックする。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  1. **`js/app.js` `triggerJudgeEffect()`（L2338〜2415）および呼び出し元（L2549）**：
     - 呼び出し元から `{ expInfo, dmgInfo, hpResult, blockedByAegis, isBossHit, bossHp: sess.bossHp, bossMaxHp: sess.bossMaxHp }` を渡す。
     - `els.judgeExpBadge` の分岐先頭で `if (isCorrect && isBossHit)` を判定し、`+X EXP` は出さずに `els.judgeExpBadge.textContent = \`⚔️ BOSSにダメージ！（残り ${bossHp}/${bossMaxHp}）\`;`、`els.judgeExpBadge.hidden = false;` を表示する（`textContent` 使用で XSS 安全）。
     - 3 撃目撃破時（`expInfo.bossApplied === true`）は `tags.push('👑BOSS撃破×2!')` とし、`+${expInfo.total} EXP（👑BOSS撃破×2!…）` を `has-bonus` スタイルで表示する。
  2. **`js/app.js` フィードバックパネル（L2592〜2600）**：
     - `isBossDefeated`：`👑 BOSS 撃破！報酬まとめて獲得（+${expInfo.total} EXP・×2ボーナス）！`
     - `isBossHit`：`⚔️ BOSS にダメージ！（残り体力 ${sess.bossHp}/${sess.bossMaxHp}・報酬は撃破時にまとめて獲得！）`
     - 通常正解／タイムアップ／不正解は従来通り。
  3. **`index.html`（L608・L648）**：
     - ボス出現バナー `#boss-appear-overlay` の `.boss-appear-sub` を `撃破すると報酬まとめて獲得（EXP 2倍）！` に更新。
     - ヘルプモーダル `#help-modal` の「2. Lv・経験値（EXP）・連戦ボーナス・ボス戦」のボス戦項目に、ボス戦の EXP・アイテムドロップは撃破時にまとめて獲得すること（途中で力尽きると未獲得）を追記する（※アイテムのレア度・確率は記載しない）。
  4. **レスポンシブ・音声・CSS**：
     - `styles.css` の変更は不要（既存の `.judge-exp-badge`・`.feedback-badge` は折り返し対応済み。375px / 768px / 1280px で横スクロールなしを E2E で確認）。
     - 効果音（正解 SE・レベルアップ SE・ドロップ SE 320ms 後）および英語自動読み上げ（480ms 後）のタイミング・競合回避は既存仕様を維持。
- **`sw.js` キャッシュ更新方針**：
  - `js/app.js`・`index.html` を変更するため、実装最後に `node scripts/bump-sw.mjs` を実行して `CACHE_NAME` を `'eigo-quest-v24'` → `'eigo-quest-v25'` へバンプする（新規アセット追加なしのため `PRECACHE_ASSETS` 配列は変更不要）。

### 実装ステップ
1. `js/app.js` の `saveCurrentAutosave()` / `resumeFromAutosave()` に非負整数サニタイズ（`bossAccumulatedExp`, `totalGainedExp`）を追加する。
2. `js/app.js` の `submitAnswer()` を修正し、`isBossHit`（1〜2 撃目）時は `bossAccumulatedExp` への保留加算のみ行い、`Storage.addExp()`・`sess.totalGainedExp`・レベルアップ・`Storage.rollItemDrop()` をスキップ、3 撃目撃破時（`isBossDefeated`）に `sess.bossAccumulatedExp * 2` を一括加算＋アイテムドロップ 1 回抽選を行うよう変更する。あわせて `sess.results[].gainedExp` を `isBossHit ? 0 : ...` とする。
3. `js/app.js` の `triggerJudgeEffect()` および `els.feedbackBadge` の表示文言を仕様通りに更新する。
4. `index.html` の `#boss-appear-overlay` サブ文言および `#help-modal` のボス戦説明文を更新する（レア度・確率の記載がないことを再確認）。
5. `node scripts/bump-sw.mjs` を実行して `sw.js` の `CACHE_NAME` をバンプする。
6. `test/test-e2e.py` に Task #32 の回帰テストを追記する。
7. `node test/check-all.mjs` を実行し、全テスト PASS を確認する。

### 検証計画
- **コードレビュー重点観点**：
  - 1〜2 撃目（`isBossHit`）で `Storage.addExp()`・`sess.totalGainedExp`・`Storage.rollItemDrop()` が確実にスキップされ、`sess.results[].gainedExp === 0` となること。
  - 3 撃目撃破時（`isBossDefeated`）の総獲得 EXP が「1〜3 撃目の各計算 EXP（苦手・連戦・オーバードライブ適用後）の合計 × 2」と厳密に一致し、二重加算や計算漏れがないこと。
  - `triggerJudgeEffect()` で `isBossHit` が `expInfo.total > 0` より先に評価され、`+X EXP` が誤表示されないこと。
  - `bossAccumulatedExp` の復元サニタイズ（負数・`NaN`・`Infinity`・非数値 → `0`）と DOM null ガード、`textContent` 使用（XSS 防止）、ヘルプモーダルにレア度・確率表記がないこと、`sw.js` バンプ済みであること。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS 構文エラー 0 件、`styles.css` ブレース整合、`index.html` 必須 ID・ヘルプ制約（レア度非表示等）・`./` 相対パス統一、`sw.js` 整合。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 既存のデータ整合・EXP/Lv・HP/復活・アイテムドロップ・オートセーブ等の全単体テスト PASS。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 既存フロー（設定→出発→クイズ→記録→375px/768px/1280px レスポンシブ→画像実描画→XSS→外部通信→pageerror 0 件）＋下記 #32 回帰テスト全件 PASS。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - 既存の XSS ペイロード・許可外通信 0 件チェックに加え、#32 回帰テスト内で `eigo_quest_autosave_v1` の `bossAccumulatedExp` に `-999` / `"broken"` を仕込んだ異常データ耐性を検証。
- **回帰テスト追記（`test/test-e2e.py`）**：
  - `test/test-e2e.py` に決定論的（`Math.random = () => 0.0` 固定＋オートセーブ 10 問目直前仕込み）な Task #32 回帰テストを追記し、以下を自動検証する：
    1. ボス 1 撃目正解後：累計 EXP・所持アイテム総数が変化せず、`#feedback-badge` に撃破時まとめて獲得の案内が表示され、オートセーブに `bossHp: 2`・`bossAccumulatedExp > 0` が保存されること。
    2. ページリロード→オートセーブ再開後のボス 2 撃目正解後：累計 EXP・所持アイテム総数が依然変化せず、`bossHp: 1`・`bossAccumulatedExp` が 2 問分累積すること。
    3. ボス 3 撃目撃破後：累計 EXP が 3 問分合計 × 2 倍で一括加算され、所持アイテム総数が +1 され、結果画面の獲得 EXP サマリーと一致すること。
    4. ボス 1 撃目正解後に HP 0 で途中敗北した場合：保留中の `bossAccumulatedExp` が加算されず破棄され、従来の `EXP -300` ペナルティ・オートセーブクリア・街へ強制帰還が動作すること。
    5. `eigo_quest_autosave_v1` の `bossAccumulatedExp` に負数（`-999`）や不正文字列を仕込んで再開しても `0` へ安全フォールバックし、エラーや負の EXP 変動が起きないこと。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - Step 1 仕様に曖昧さ・矛盾なし。以下の 4 点を設計で補強した：
    1. **`triggerJudgeEffect()` の引数と評価順**：1〜2 撃目正解時も `expInfo.total > 0`（保留計算用）が truthy になるため、`triggerJudgeEffect()` へ `isBossHit` / `bossHp` / `bossMaxHp` を明示的に渡し、`if (isCorrect && isBossHit)` を `expInfo.total > 0` より先に評価することで `+X EXP` 誤表示を確実に防ぐ。
    2. **`sess.results[].gainedExp` と結果画面整合性**：`results[].gainedExp` は 1〜2 撃目を `0`・3 撃目撃破時を一括獲得額とし、結果画面は `sess.totalGainedExp` を表示するため実加算額と 100% 一致する（問題一覧行は `gainedExp` を非表示のため表示影響なし）。
    3. **オートセーブ復元時の異常値サニタイズ補強**：既存の `Number(savedRun.bossAccumulatedExp) || 0` は負数・小数をそのまま通してしまうため、有限・非負整数チェック（不正値は `0` フォールバック）を `bossAccumulatedExp` と `totalGainedExp` に追加する。
    4. **回帰テストの決定論化**：アイテムドロップ（確率 20%）の未発生／発生をフレーキーなく検証するため、E2E テストでは `Math.random` を `0.0` にスタブして「1〜2 撃目では確実に増えず、3 撃目撃破時のみ +1 される」ことを検証する設計とした。
  - `/tasklist-auto 32` により一括承認済みのため、このまま Step 3（`code-agent`）へ進行可能。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- 指摘（Critical / Major / Minor の件数と要旨）：**Critical 0 件 / Major 0 件 / Minor 0 件**
  - **バグ・エッジケース**：`js/app.js` の `submitAnswer()` にて 1〜2 撃目（`isBossHit`）は `bossAccumulatedExp` への保留加算のみ行い、`Storage.addExp()`・`sess.totalGainedExp`・レベルアップ・`Storage.rollItemDrop()` を `if (!isBossHit)` で確実にスキップ、`sess.results[].gainedExp = 0` となることを確認。3 撃目撃破時（`isBossDefeated`）に `sess.bossAccumulatedExp * 2` を一括加算し、`Storage.rollItemDrop()` を 1 回のみ実行する整合性を確認。途中敗北（HP 0 強制帰還）時の保留破棄・オートセーブ中断→再開・オーバードライブ適用時も問題なし。
  - **セキュリティ・プライバシー**：`sanitizeNonNegativeInt()` が `boolean`・負数・`NaN`・`Infinity`・不正文字列を `0` へフォールバックすることを確認。ジャッジバッジ・フィードバックパネルは `textContent` 使用で XSS 安全。個人情報収集・許可外通信なし。
  - **規約・アーキテクチャ準拠**：ゼロビルド・IIFE＋`window.*`・DOM null ガード・音声競合回避タイミング（320ms / 480ms）を維持、`sw.js` の `CACHE_NAME` が `'eigo-quest-v25'` にバンプ済み。
  - **UI/UX・レスポンシブ**：`triggerJudgeEffect()` で `isCorrect && isBossHit` が `expInfo.total > 0` より先に評価され `+X EXP` 誤表示なし。`#help-modal` にアイテムのレア度・確率表記なし。
  - **Plan・スコープ整合**：変更対象は承認済み Plan 通り（`js/app.js`, `index.html`, `sw.js`, `test/test-e2e.py`）で無承認削除・デバッグログなし。計画した回帰テスト 5 観点すべて `test/test-e2e.py` に網羅済み。
- `code-agent` 差し戻し・対応内容・未採用 Minor の理由：差し戻しなし（0 往復で合格）。
- 人へ判断を仰いだ論点：なし。

### 実施項目・コマンド・結果
- 一括実行コマンド：`PYTHONDONTWRITEBYTECODE=1 node test/check-all.mjs` → **3 PASS / 0 FAIL（exit code 0・総実行時間 15.94s・`__pycache__` 残留なし）**
- 静的・構文チェック（`node test/check-static.mjs`）：**19 PASS / 0 FAIL**（全 JS 構文 OK、`styles.css` ブレース一致、`index.html` DOM ID・相対パス、`sw.js` 整合、ヘルプモーダルにレア度表記なし）
- ロジック単体検証（`node test/test-unit.mjs`）：**13 PASS / 0 FAIL**（データ整合・採点・EXP/Lv・HP/復活・アイテム・オートセーブ・異常データ耐性）
- ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）：**13 PASS / 0 FAIL**（主要フロー、375px/768px/1280px 横スクロールなし、画像実描画、XSS 不発、Task #32 回帰 3 項目［1〜2 撃目未加算＋オートセーブ再開→3 撃目一括 EXP×2＆アイテム+1／途中敗北での保留破棄＆EXP -300＆強制帰還／異常 `bossAccumulatedExp`・負の `totalGainedExp` サニタイズ］、許可外通信 0 件、pageerror 0 件）
- セキュリティテスト：PASS（上記 XSS ペイロード検証・異常データサニタイズ検証・外部通信 0 件チェックにて確認済み）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 該当なし（不具合 0 件）。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**: `js/app.js`, `index.html`, `sw.js`（`eigo-quest-v25`）, `test/test-e2e.py`, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/32-boss-rewards-on-defeat.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/36
- **備考**: 1〜2撃目の EXP 保留・ドロップなし、3撃目撃破時の 3問分合計×2倍 EXP 一括付与＆アイテムドロップ1回抽選、途中敗北時の保留破棄、オートセーブ異常値サニタイズ、回帰テスト3件追加を実装し全45テスト PASS。
