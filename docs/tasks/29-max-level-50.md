# Task #29: 最大レベルの引き上げ（Lv.50）と称号変化条件の変更（5の倍数ごと）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- **最大レベル**: 現在の `Lv.20` から **`Lv.50`** へ引き上げる。
- **経験値テーブル（案B）**: 1セット＝3分（約 820 EXP/時間）を基準に、**約 50時間（累計 約 42,000 EXP）** で `Lv.50` に到達するよう `LEVEL_THRESHOLDS`（50要素）を設計する。序盤はテンポよく上がり、中学1年生の1年間を通じてやり込めるバランスとする。
- **称号の変化タイミング**: 毎レベルではなく **5の倍数レベル到達時（`Lv.5, 10, 15, 20, 25, 30, 35, 40, 45, 50`）** に変化する。
  - `Math.floor(level / 5)` により全 **11段階** の称号（`Lv.1〜4`, `Lv.5〜9`, ..., `Lv.45〜49`, `Lv.50`）を定義する。
  - 既存20種の中二病テイスト称号から世界観に沿った11段階を厳選・配置する。

### UI / 演出 / データ保存
- **レベルアップトースト（`js/app.js`）**:
  - 称号が変化したとき（`after.title !== before.title`）のみ `新称号「…」` と表示し、変化しないレベルアップ時は `現在の称号「…」` と表示する。
- **バッジ表示**: `info.isMax` に連動し、最大到達時は `Lv.50 MAX` と表示する。
- **データ互換性（`localStorage` / Cloud Firestore）**:
  - 保存値は累計 EXP（`eigo_quest_xp_v1`）のみであり、`getLevelInfo()` で毎回計算されるため、既存セーブデータのマイグレーション不要で安全に再計算される。
- **ドキュメント同期**: `.agent/rules/eigo-quest-spec.md` の Lv / 称号記述を Lv.1〜50・5の倍数変化仕様に更新する。

### エッジケース・制約
- 飛び級（1問で複数レベル上昇）や HP 0 ペナルティ（`-300 EXP`、下限 0）によるレベルダウン時も、`before.title` と `after.title` の比較および `getLevelInfo()` 再計算で破綻しないこと。
- ゼロビルド静的 PWA・`localStorage` 後方互換性・個人情報の非収集を維持する。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `js/storage.js`（`LEVEL_THRESHOLDS` 50段階化、`LEVEL_TITLES` 11段階化、`getLevelInfo()` の称号インデックス計算を `Math.floor(level / 5)` へ変更）
- `js/app.js`（`showLevelUpToast` に `titleChanged` 引数を追加し、称号変化時のみ `新称号「…」`・非変化時は `現在の称号「…」` を表示）
- `sw.js`（`CACHE_NAME` を `eigo-quest-v21` → `eigo-quest-v22` へバンプ）
- `.agent/rules/eigo-quest-spec.md`（Lv 1〜50・42,000 EXP・5の倍数称号仕様の同期）
- ※ ファイル削除なし

### 詳細設計
- **経験値テーブル（50要素・単調増加・最大 42,000 EXP）**：
  - `Lv.1〜10`: `0, 20, 50, 90, 140, 200, 280, 380, 500, 650`
  - `Lv.11〜20`: `820, 1010, 1220, 1450, 1700, 1980, 2290, 2630, 3000, 3400`
  - `Lv.21〜30`: `3850, 4350, 4900, 5500, 6150, 6850, 7600, 8400, 9250, 10150`
  - `Lv.31〜40`: `11100, 12100, 13150, 14250, 15400, 16600, 17850, 19150, 20500, 21900`
  - `Lv.41〜50`: `23400, 25000, 26700, 28500, 30400, 32400, 34500, 36800, 39300, 42000`
- **称号（11段階・`LEVEL_TITLES[Math.floor(level / 5)]`）**：
  - `Lv.1〜4`: スペル『ハロー』すら噛む無力な民
  - `Lv.5〜9`: ノリと勘で禁呪を紡ぐ見習い術師
  - `Lv.10〜14`: be動詞の呪いで魔力が暴走する初心者
  - `Lv.15〜19`: 終止の印（ピリオド）を毎回忘れるうっかり魔術師
  - `Lv.20〜24`: 『三単現のs』を8割封印し忘れる呪術師
  - `Lv.25〜29`: 少しエイゴが扱えて右腕がうずき始めた中堅
  - `Lv.30〜34`: テスト前夜の闇にのみ覚醒するエイゴ魔導士
  - `Lv.35〜39`: 魔導書（辞書）なしでエイゴを放つ危険因子
  - `Lv.40〜44`: エイゴのスペルを無限連射する詠唱狂（チャントマスター）
  - `Lv.45〜49`: 禁呪『エイゴ』を統べる異界の絶対魔王
  - `Lv.50`: すべてのエイゴを完全支配せし伝説の創造神
- **レベルアップトースト**：
  - `showLevelUpToast(expResult.before.level, expResult.after.level, expResult.after.title, expResult.after.title !== expResult.before.title)` を呼び出す。

### 実装ステップ
1. `js/storage.js` の `LEVEL_THRESHOLDS`・`LEVEL_TITLES`・`getLevelInfo` を更新する。
2. `js/app.js` の `showLevelUpToast` および呼び出し箇所を更新する。
3. `sw.js` の `CACHE_NAME` をバンプする。
4. 全試験（静的チェック・Node 単体検証・ブラウザ／レスポンシブ・セキュリティテスト）を実施する。

### 検証計画
- **静的・構文チェック**：全 JS の `node --check`、`styles.css` 波括弧チェック、`sw.js` バンプ確認。
- **ロジック単体検証**：Node.js で `LEVEL_THRESHOLDS`（要素数 50・厳密単調増加・最終値 42,000）、`LEVEL_TITLES`（11段階）、`Lv.1, 4, 5, 9, 10, 49, 50` 境界での称号変化、`deductExp(300)` によるレベルダウン時の再計算を検証。
- **ブラウザ・レスポンシブ確認**：ローカル HTTP サーバー上で Playwright を用いて設定画面（Lv/称号表示）、クイズ〜結果画面、スマホ幅（375px）等を確認。
- **セキュリティテスト**：XSS ペイロード耐性、破損 `localStorage` 耐性、意図しない外部通信なしを確認。

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか（削除なし）
- [x] ゼロビルド静的PWA・外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全 JS（`data/*.js`, `js/*.js`, `sw.js`）に `node --check` 実行 → `JS_SYNTAX_OK`（エラー 0 件）、`styles.css` 波括弧一致（523対）→ `CSS_BRACE_OK`
- **ロジック単体検証（Node.js VM）**：`LEVEL_THRESHOLDS` 50段階・厳密単調増加・最大 `42000`、`LEVEL_TITLES` 11段階、`Lv.1/4/5/9/10/49/50` の境界称号変化、`addExp`（Lv.1→2 称号不変、Lv.4→5 称号変化）、`deductExp(300)` によるレベルダウン＆下限 0 保護 → `UNIT_TESTS_OK`
- **ブラウザ・レスポンシブ確認（Playwright）**：設定画面・クイズ画面での `Lv.1 / Lv.2 / Lv.5 / Lv.50 MAX` および称号表示、375px / 768px / 1280px 幅で横スクロール 0、ヘルプモーダルにレア度表記なし、クイズ画面に「街に戻る」ボタンなし → PASS
- **セキュリティテスト（Playwright）**：主人公名 XSS ペイロード（`<img src=x onerror=...>`）不発、破損 `localStorage`（`NaN`・不正 JSON）で安全に初期値へフォールバック、意図しない外部通信・ページエラー 0 件 → `E2E_RESPONSIVE_SECURITY_OK`

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **変更ファイル**: `js/storage.js`, `js/app.js`, `sw.js`（`eigo-quest-v22`）, `.agent/rules/eigo-quest-spec.md`, `TaskList.md`, `docs/tasks/29-max-level-50.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/24
- **概要**: 最大レベルを Lv.50（約50時間・累計 42,000 EXP）へ引き上げ、称号を5の倍数レベルごとに変化する全11段階へ再編。レベルアップトーストは称号変化時のみ `新称号「…」` を表示するよう改善。
