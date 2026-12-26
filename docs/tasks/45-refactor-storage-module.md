# Task #45: リファクタリング：`js/storage.js` の内部整理・責務見直し

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 現在 **1,260 行**（うち最大 151 行の長大関数 `importCloudSnapshot`、および 23 箇所に散在する `localStorage` の `try/catch` ボイラープレート・複数箇所のサニタイズ重複・履歴/フラグ定義の前後分断を含む）に達している `js/storage.js` を、実コード精査に基づき **純粋スキーマ・正規化・検証層（新設 `js/storage-schema.js`）＋ステートフル永続化ファサード層（整理 `js/storage.js`）** の単方向 2 ファイル構成へ整理し、規約目安（**1 JS ファイル 500〜1,000 行以内、各関数 50〜80 行以内**）へ余裕をもって収める。
- **完全な振る舞い不変（Pure Refactoring）＆ 後方互換 100%**：機能追加・仕様変更・データ形式変更・公開 API 変更は一切行わず、既存 11 個の呼び出し元 JS（`battle-stats.js`, `cloud-sync.js`, `ranking.js`, `grading.js`, `battle-record-ui.js`, `cloud-sync-ui.js`, `quiz-session.js`, `effects-ui.js`, `screens-ui.js`, `quiz-ui.js`, `app.js`）および全テスト（`test/test-unit.mjs`, `test/test-e2e.py`）から見た `window.EigoStorage` の振る舞いを 100% 維持する。

### 実コード精査結果 ＆ 構成方針の比較決定
#### 1. 現行 `js/storage.js`（全 1,260 行）の棚卸し
- **公開 `window.EigoStorage` 全 69 プロパティ**（定数 13 ＋ 関数 56）：
  - **定数（13）**：`MAX_HISTORY_LENGTH`, `WEAK_ACCURACY_THRESHOLD`, `LEVEL_THRESHOLDS`（50 段階）, `LEVEL_TITLES`（11 段階）, `MAX_HP`, `MAX_ITEM_STOCK`, `ITEM_DEFS`（8 種）, `ITEM_MAP`, `DEFAULT_PLAYER_NAME`, `PLAYER_NAME_MAX_LENGTH`, `FLAG_LEVELS`（freeze）, `DEFAULT_FLAG_LEVEL`, `FLAG_LABELS`（freeze）
  - **学習履歴（6）**：`makeQuestionKey`, `getHistory`, `recordResult`, `overrideLastResult`, `getStats`, `clearAllHistory`
  - **3 段階フラグ＆絞り込み（10）**：`normalizeFlagLevel`, `sanitizeFlagsMap`, `getFlagLevel`, `setFlagLevel`, `toggleFlagLevel`, `normalizeIncludedFlagLevels`, `matchesFlagFilter`, `isFlagged`, `setFlag`, `toggleFlag`
  - **EXP・Lv・統合リセット（6）**：`getTotalExp`, `getLevelInfo`, `addExp`, `deductExp`, `resetExp`, `resetBattleRecord`
  - **体力 HP（4）**：`getHp`, `healHp`, `applyDamage`, `resetHp`
  - **所持アイテム＆ドロップ（6）**：`getItems`, `getItemCount`, `addItem`, `consumeItem`, `resetItems`, `rollItemDrop`
  - **設定（2）**：`loadSettings`, `saveSettings`
  - **オートセーブ（3）**：`saveAutosave`, `loadAutosave`, `clearAutosave`
  - **主人公名（7）**：`sanitizePlayerName`, `validatePlayerName`, `getPlayerName`, `hasPlayerName`, `getDisplayPlayerName`, `setPlayerName`, `renamePlayerNameForDuplicate`
  - **公開ランキングキー（6）**：`isValidRankingKey`, `generateRankingKey`, `getRankingKey`, `setRankingKey`, `ensureRankingKey`, `clearRankingKey`
  - **通知・クラウド同期スナップショット（6）**：`onChange`, `notifyExternalChange`, `exportCloudSnapshot`, `importCloudSnapshot`, `hasLocalProgress`, `summarizeSnapshot`
- **直接操作する `localStorage` キー（全 11 キーのうち 9 キー）**：
  - `eigo_quest_history_v1`, `eigo_quest_flags_v1`, `eigo_quest_settings_v1`（`js/theme-init.js` も起動時読取）, `eigo_quest_xp_v1`, `eigo_quest_hp_v1`, `eigo_quest_items_v1`, `eigo_quest_autosave_v1`, `eigo_quest_player_name_v1`, `eigo_quest_ranking_key_v1`
  - （他 2 キーは外部所有：`eigo_quest_battle_stats_v1` は `js/battle-stats.js`、`eigo_quest_cloud_uid_v1` は `js/cloud-sync.js`）
- **検出された主な構造課題**：
  1. **80 行超の長大関数**：`importCloudSnapshot`（L988–1138・**151 行**）が 9 種ドメインのサニタイズ・キャッシュ更新・`localStorage` 書込をインライン重複実装している。
  2. **`localStorage` 例外処理の重複**：`try { global.localStorage.getItem/setItem/removeItem(...) } catch (_err) {}` が 23 箇所に散在。
  3. **ドメイン正規化・検証ロジックの重複**：EXP 正規化（3 箇所）、HP 正規化（2 箇所）、アイテムマップ初期化＆クランプ（3 箇所）、履歴マップ正規化（2 箇所）、主人公名トリム＆12 文字切り詰め（4 箇所）、危険キー除外ガード（3 箇所）、イベント抑止ブロック（2 箇所）。
  4. **セクション配置の前後分断**：履歴（L72–82, L121–208）とフラグ（L84–119, L237–326）が交錯して配置されている。

#### 2. 構成方針の比較判断（単一ファイル整理 vs 責務別サブモジュール 1 ファイル分離）
| 比較観点 | 案①：`js/storage.js` 単一ファイル整理 | 案②-A（**採用**）：`js/storage-schema.js`（純粋定義・検証・正規化）＋ `js/storage.js`（永続化ファサード） | 案②-B（不採用）：`js/player-data.js` 等へ一部永続化ドメインを分離 |
|---|---|---|---|
| **予想行数** | 約 1,100〜1,150 行（規約 1,000 行以内へ収めるにはコメント削減等の無理な圧縮が必要） | **`js/storage-schema.js` 約 480〜560 行**<br>**`js/storage.js` 約 520〜620 行**（両ファイルとも 1,000 行以内に十分な余白） | 各 550〜650 行だが接続層が増加 |
| **依存方向** | 単一 | **厳密な単方向依存**（ステートレス純粋層 `EigoStorageSchema` → ステートフル永続化層 `EigoStorage`、循環依存ゼロ） | キャッシュ・`suppressChangeEvents`・`notifyChange`・スナップショット入出力で双方向結合が発生 |
| **キャッシュ・通知一貫性** | 一元所有 | **一元所有を維持**（全 8 キャッシュ・`changeListeners`・`suppressChangeEvents` が `js/storage.js` に閉じる） | キャッシュとイベント抑止が 2 ファイルに分散し保守リスク大 |
| **最大関数長** | 約 60〜75 行 | **全関数 50〜70 行以内**（`importCloudSnapshot` 151 行 → 約 55〜65 行へ分解） | 同左 |
| **テスト・PWA 影響** | `sw.js` バンプのみ | `index.html` / `sw.js` `PRECACHE_ASSETS` / `test/test-unit.mjs` `DATA_AND_CORE_FILES` に各 1 行追記＋`sw.js` バンプ（**既存呼び出し元 11 JS・E2E 無変更**） | 同左に加え内部同期テストが複雑化 |

- **決定**：**案②-A（`js/storage-schema.js` ＋ `js/storage.js` の 2 ファイル単方向分割）** を採用する。

### 責務境界 ＆ モジュール設計
1. **`js/storage-schema.js`（新設・`window.EigoStorageSchema`・予想 480〜560 行）**：
   - **完全純粋・ステートレス層**（`localStorage`・DOM・可変グローバル状態へ一切アクセスしない）。
   - 責務：
     - ストレージキー定義（`STORAGE_KEYS`）および全定数（`MAX_HISTORY_LENGTH`, `WEAK_ACCURACY_THRESHOLD`, `LOCAL_ONLY_SETTINGS_KEYS`, `UNSAFE_OBJECT_KEYS`, `VALID_THEMES`, `FLAG_LEVELS`, `DEFAULT_FLAG_LEVEL`, `FLAG_LABELS`, `LEVEL_THRESHOLDS`, `LEVEL_TITLES`, `MAX_HP`, `MAX_ITEM_STOCK`, `ITEM_DEFS`, `ITEM_MAP`, `DEFAULT_PLAYER_NAME`, `PLAYER_NAME_MAX_LENGTH`, `RANKING_KEY_REGEX`, `CONTROL_AND_INVISIBLE_CHARS_REGEX`, `PLAYER_NAME_NG_PATTERNS`）。
     - 共通キー安全性・プレーンオブジェクト判定（`isPlainObject`, `isSafeStorageKey`）。
     - 学習履歴・統計の純粋処理（`makeQuestionKey`, `sanitizeHistoryMap`, `computeQuestionStats`）。
     - 3 段階フラグ＆絞り込みの純粋処理（`normalizeFlagLevel`, `sanitizeFlagsMap`, `normalizeIncludedFlagLevels`, `matchesFlagFilter`）。
     - 端末ローカル専用設定隔離＆インポートマージ（`stripLocalOnlySettings`, `toCloudSettingsJson`, `mergeImportedSettings`）。
     - RPG 計算＆正規化（`sanitizeExp`, `getLevelInfo`, `sanitizeHp`, `createEmptyItemsMap`, `sanitizeItemsMap`, `pickItemDropDef`）。
     - 主人公名・ランキングキー検証＆生成（`sanitizePlayerName`, `normalizeStoredPlayerName`, `validatePlayerName`, `isValidRankingKey`, `generateRankingKey`）。
     - スナップショット概要集計（`summarizeSnapshot`）。
2. **`js/storage.js`（内部整理・`window.EigoStorage`・予想 520〜620 行）**：
   - **ステートフル永続化ファサード層**（`global.EigoStorageSchema` に単方向依存し、**`window.EigoStorage` の全 69 プロパティを 100% 同一 API・同一挙動で公開**）。
   - 責務：
     - `localStorage` 安全 I/O 共通ヘルパー（`readStorageItem`, `writeStorageItem`, `removeStorageItem`, `readStorageJson`, `writeStorageJson` — すべて `try/catch` 防御）。
     - 変更通知・イベント抑止（`onChange`, `notifyChange`, `notifyExternalChange`, `withSuppressedChangeEvents`［ネスト安全な復元方式］）。
     - インメモリキャッシュ管理と各ドメイン CRUD（履歴・3 段階フラグ・設定・EXP・HP・アイテム・オートセーブ・主人公名・ランキングキーを責務ごとに連続ブロックへ整列）。
     - 統合戦績リセット（`resetBattleRecord`, `resetExp`）。
     - クラウド同期スナップショット（`exportCloudSnapshot`, `importCloudSnapshot`［各ドメインのサニタイズ＆適用ヘルパーを活用し 55〜70 行以内へ整理］, `hasLocalProgress`, `summarizeSnapshot` 委譲）。
- **単方向依存 DAG**：
  ```text
  js/storage-schema.js (window.EigoStorageSchema — 純粋・ステートレス)
    ↓
  js/storage.js        (window.EigoStorage — キャッシュ・localStorage・通知・スナップショット)
    ↓
  js/battle-stats.js / js/cloud-sync.js / js/ranking.js / js/grading.js / UI各モジュール / js/app.js
  ```

### UI / 演出 / データ保存
- **UI / 演出 / DOM / CSS**：一切変更なし（両ファイルとも DOM 操作ゼロ）。
- **データ保存・後方互換 100%**：
  - `localStorage` 全 11 キー（うち直接管理 9 キー）のキー名・シリアライズ形式・デフォルト補完・マイグレーション（3 段階フラグ B 案移行・旧 `includeFlagged`/`includeUnflagged` 移行・`battleStats` 未保存クラウドからの称号補完）を 100% 維持。
  - Cloud Firestore スナップショット形式（`schemaVersion: 1`, `playerName`, `rankingKey`, `exp`, `hp`, `items`, `history`, `flags`, `settings`, `autosave`, `battleStats`, `updatedAt`）および `firestore.rules` との整合を 100% 維持。
  - 端末ローカル専用設定（`soundEnabled`, `theme`）のクラウド同期除外・ローカル保持・初回変更誤発火防止（`lastCloudSettingsJson` 初期シード）を 100% 維持。
- **読み込み順 ＆ PWA キャッシュ**：
  - `index.html`：`<script src="./js/storage.js"></script>` の直前に `<script src="./js/storage-schema.js"></script>`（`./` 相対パス統一）を追加。
  - `sw.js`：`PRECACHE_ASSETS` の `'./js/storage.js'` の直前に `'./js/storage-schema.js'` を追加し、`CACHE_NAME` を `'eigo-quest-v34'` → `'eigo-quest-v35'` へバンプ。
  - `test/test-unit.mjs`：`DATA_AND_CORE_FILES` の `'js/storage.js'` の直前に `'js/storage-schema.js'` を追加（全既存テストそのまま動作＋`EigoStorageSchema` 単体・回帰テストを追加）。
  - Step 5（`tasklist-pr`）同期メモ：`.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ `js/storage-schema.js` を追記同期する。

### エッジケース・制約
1. **プロトタイプ汚染・破損データ防御の統一維持**：
   - `UNSAFE_OBJECT_KEYS`（`__proto__`, `constructor`, `prototype`）および配列 JSON・非オブジェクト JSON の防御を `flags`・`settings` に加え `history`（`sanitizeHistoryMap` / `loadHistoryMap` / `getHistory` / `recordResult` / `overrideLastResult`）および `autosave`（`loadAutosave` で配列を拒否）にも一貫適用する。
   - `localStorage` が無効・例外・容量超過の環境でも全 API が例外を投げずメモリキャッシュまたは安全な初期値で動作継続すること。
2. **3 段階フラグ B 案移行（#39）**：
   - 未設定キー・旧 `true`・旧 `false`・不正値（文字列 `'0'`、範囲外数値、小数、`null`/`undefined`/`NaN`/`{}`）はすべて `3`（`DEFAULT_FLAG_LEVEL`）へ移行し、保存済み整数 `0 / 1 / 2 / 3` はリロード・クラウド往復後も再上書きせず保持する。
   - `clearAllHistory()`・`resetBattleRecord()` でフラグは消去されない。
   - `normalizeIncludedFlagLevels` は意図的な全 OFF（`[]`）を保持し、配列以外の不正値や有効要素ゼロの配列は `[0, 1, 2, 3]` へフォールバック、旧 `includeFlagged`/`includeUnflagged` は自動変換する。
3. **端末ローカル専用設定（`soundEnabled` / `theme`）の隔離と通知発火制御（#28 / #35）**：
   - `loadSettings()` および `exportCloudSnapshot()` による `lastCloudSettingsJson` の初回シードを維持し、直後の `soundEnabled` / `theme` のみ変更やキー順違い・危険キー追加のみで `onChange('settings')` が誤発火しないこと。
   - `importCloudSnapshot()` でクラウド側の `soundEnabled` / `theme` を完全に無視し、端末側の有効値のみ保持（`'sepia'` 等の不正ローカル `theme` は引き継がない）。`snapshot.settings` が欠損・配列・非オブジェクトの場合は既存ローカル設定を維持する。
4. **主人公名ロック＆文字数上限の既存仕様差（#9 / #34）**：
   - `setPlayerName(rawName)` は未設定時に `sanitizePlayerName(rawName).slice(0, 12)` で 12 文字切り詰め後に `validatePlayerName` を通し、成功時にロックする（既設定時は `{ ok: false, locked: true, name }` で拒否）。
   - `validatePlayerName(rawName)` および `renamePlayerNameForDuplicate(rawName, options)` は切り詰めず 13 文字以上を `reason: 'too_long'` で拒否する。予約名（`名もなき見習い`）・NG パターン・制御文字/ゼロ幅文字除去・前後空白のみ除去（大小文字・全半角・途中スペース保持）を 100% 維持する。
   - `renamePlayerNameForDuplicate(..., { suppressNotify: true })` の通知抑止オプションを維持する。
5. **公開ランキングキー（`rankingKey`）の扱い（#33 / #34）**：
   - `setRankingKey` / `clearRankingKey` は `onChange` を発火しない。
   - `importCloudSnapshot()` は有効な `snapshot.rankingKey` のみ復元し、旧クラウドデータに `rankingKey` が無い・不正な場合はローカルの有効キーを維持する。
   - `generateRankingKey()` は `crypto.getRandomValues` 優先、未対応環境では 32 桁 hex フォールバックを維持する。
6. **数値境界・リセット・イベント抑止**：
   - `EXP`：負数・`NaN`・`Infinity` は `0`、`deductExp` は下限 `0` クランプ。
   - `HP`：未設定・`NaN`・`Infinity` は `MAX_HP` (`10`)、`0..10` クランプ、`applyDamage` は 1〜3 ダメージ・HP 0 到達時 `revived: true` かつ保存値 `MAX_HP` (`10`) へ自動回復。
   - `アイテム`：全 8 種・所持上限 `3`・合計ドロップ率 `20.0%`・上限到達時は `dropped: false, capped: true`（再配分なし）。
   - `resetBattleRecord()` / `resetExp()`：イベント抑止下で EXP/HP/アイテム/オートセーブ/`EigoBattleStats` をリセットし、最後に `notifyChange('resetBattleRecord')` を 1 回だけ発火する（履歴・フラグ・主人公名・設定・`rankingKey` は保持）。
   - `importCloudSnapshot()`：イベント抑止下で全 9 領域を適用し、完了時も `onChange` を発火しない。
7. **公開オブジェクトとゼロビルド規約**：
   - `'use strict';` IIFE＋`window.*` 名前空間（ES Modules 不使用）。
   - `window.EigoStorage` / `window.EigoStorageSchema` は `Object.freeze` なしのプレーンオブジェクトとし（`FLAG_LEVELS` / `FLAG_LABELS` のみ現行通り `Object.freeze`）、テスト時のスパイ差し替え性を維持する。
   - 既存ファイルの削除なし。プライバシー・個人情報非収集原則を厳守。

### 確認・承認メモ
- **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動により Step 1 仕様承認を事前付与済み（2026-12-26）。
- **停止条件確認結果**：ファイル削除なし／ルール変更なし／破壊的互換変更なし／セキュリティ懸念なし／重大な解釈分岐なし。
- **主な判断根拠**：
  1. `js/storage.js`（1,260 行）は定数・マスタ定義＋公開 API マップだけで約 270 行を占め、9 ドメイン＋クラウドスナップショットを担っているため、単一ファイル内整理のみでは可読性を保ったまま規約目安（1,000 行以内）へ余裕をもって収まらない（約 1,100〜1,150 行）。
  2. 純粋・ステートレスな定義・計算・検証・サニタイザ層を `js/storage-schema.js`（`window.EigoStorageSchema`、約 480〜560 行）へ分離し、`js/storage.js`（`window.EigoStorage`、約 520〜620 行）が全キャッシュ・`localStorage` I/O・通知・スナップショットを一元所有して全 69 プロパティを 100% 同一公開する 2 ファイル単方向構成が、循環依存ゼロ・変更影響最小・テスト容易性最高となるため採用した。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)
### 変更対象ファイル
※既存ファイルの削除なし。アプリ呼び出し元 11 JS（`battle-stats.js`, `cloud-sync.js`, `ranking.js`, `grading.js`, `battle-record-ui.js`, `cloud-sync-ui.js`, `quiz-session.js`, `effects-ui.js`, `screens-ui.js`, `quiz-ui.js`, `app.js`）、`js/theme-init.js`、CSS、`firestore.rules`、`test/test-e2e.py` は一切変更しない。

| ファイル | 種別 | 変更内容 |
|---|---|---|
| `js/storage-schema.js` | 新規作成 | 完全純粋・ステートレスな定義・マスタ・バリデーション・サニタイザ・RPG 計算・スナップショット集計モジュール（`window.EigoStorageSchema`、予想 **490〜550 行**、全関数 **55 行以内**） |
| `js/storage.js` | 修正（内部整理） | `window.EigoStorageSchema` へ単方向依存するステートフル永続化ファサード（`window.EigoStorage` 全 69 プロパティ 100% 互換公開、共通 `localStorage` 安全 I/O・ネスト安全イベント抑止・キャッシュ一元所有・`importCloudSnapshot` 分割、予想 **530〜610 行**、全関数 **60 行以内**） |
| `index.html` | 修正（1 行追記） | `./js/storage.js`（L1171）の直前へ `<script src="./js/storage-schema.js"></script>` を `./` 相対パスで追加（DOM・ID・他スクリプト順は無変更） |
| `sw.js` | 修正（2 箇所） | `PRECACHE_ASSETS` の `'./js/storage.js'` 直前へ `'./js/storage-schema.js'` を追加（32 → 33 件）、`CACHE_NAME` を `'eigo-quest-v34'` → `'eigo-quest-v35'` へバンプ |
| `test/check-static.mjs` | 修正（チェック追記） | `./js/storage-schema.js` → `./js/storage.js` の読み込み順チェック、`sw.js` `PRECACHE_ASSETS` 登録チェック、`js/storage-schema.js` 純粋層（`localStorage` / `document` / HTML シンク非参照）チェックを追記 |
| `test/test-unit.mjs` | 修正（読込整合＋回帰テスト追記） | `DATA_AND_CORE_FILES` の `'js/storage.js'` 直前へ `'js/storage-schema.js'` を追加（全サンドボックス読込経路の自動整合）＋Task #45 専用単体・全 69 API 互換・プロトタイプ汚染・破損データ・イベント通知回帰テストを追記 |

---

### 詳細設計

#### 1. 仕様検収：全 69 プロパティ互換 ＆ テストサンドボックス読込経路の全件照合
- **`window.EigoStorage` 全 69 プロパティ（定数 13 ＋ 関数 56）の完全突合**：
  - **定数（13 個）**：`MAX_HISTORY_LENGTH` (`10`), `WEAK_ACCURACY_THRESHOLD` (`0.7`), `LEVEL_THRESHOLDS`（長さ 50・`0..42000`）, `LEVEL_TITLES`（長さ 11）, `MAX_HP` (`10`), `MAX_ITEM_STOCK` (`3`), `ITEM_DEFS`（全 8 種・合計 `dropRate = 0.20`）, `ITEM_MAP`（8 エントリ）, `DEFAULT_PLAYER_NAME` (`'名もなき見習い'`), `PLAYER_NAME_MAX_LENGTH` (`12`), `FLAG_LEVELS`（`Object.freeze([0, 1, 2, 3])`）, `DEFAULT_FLAG_LEVEL` (`3`), `FLAG_LABELS`（`Object.freeze({ 0..3 })`）。
  - **純粋委譲関数（10 個）**：`makeQuestionKey`, `normalizeFlagLevel`, `sanitizeFlagsMap`, `normalizeIncludedFlagLevels`, `matchesFlagFilter`, `sanitizePlayerName`, `validatePlayerName`, `isValidRankingKey`, `generateRankingKey`, `summarizeSnapshot`（すべて `EigoStorageSchema` 実装をそのまま参照公開）。
  - **ステートフル関数（46 個）**：
    - 学習履歴（5）：`getHistory`, `recordResult`, `overrideLastResult`, `getStats`, `clearAllHistory`
    - 3 段階フラグ（6）：`getFlagLevel`, `setFlagLevel`, `toggleFlagLevel`, `isFlagged`, `setFlag`, `toggleFlag`
    - EXP・Lv・リセット（6）：`getTotalExp`, `getLevelInfo`（※引数省略時に `getTotalExp()` を読むため必ず `storage.js` ラッパーで公開）, `addExp`, `deductExp`, `resetExp`, `resetBattleRecord`
    - HP（4）：`getHp`, `healHp`, `applyDamage`, `resetHp`
    - アイテム（6）：`getItems`, `getItemCount`, `addItem`, `consumeItem`, `resetItems`, `rollItemDrop`
    - 設定（2）：`loadSettings`, `saveSettings`
    - オートセーブ（3）：`saveAutosave`, `loadAutosave`, `clearAutosave`
    - 主人公名（5）：`getPlayerName`, `hasPlayerName`, `getDisplayPlayerName`, `setPlayerName`, `renamePlayerNameForDuplicate`
    - ランキングキー（4）：`getRankingKey`, `setRankingKey`, `ensureRankingKey`, `clearRankingKey`
    - 通知・同期（5）：`onChange`, `notifyExternalChange`, `exportCloudSnapshot`, `importCloudSnapshot`, `hasLocalProgress`
  - **freeze 契約**：`FLAG_LEVELS` と `FLAG_LABELS`（および内部用 `STORAGE_KEYS`）のみ `Object.freeze`。`window.EigoStorage` 本体および `window.EigoStorageSchema` 本体は **非 freeze** とし、既存テストのスパイ差し替え（例：`test/test-unit.mjs` L5820 `storage.rollItemDrop = ...`）の互換性を 100% 維持する。
- **`test/test-unit.mjs` 全サンドボックス読込経路の全件照合結果（全 5,982 行検索済み）**：
  1. `DATA_AND_CORE_FILES`（L18–25）→ `createSandbox()`（L52–80）：`js/storage.js` の **唯一の直接ロード箇所**。ここに `'js/storage-schema.js'` を `'js/storage.js'` の直前へ追加する。
  2. `loadCloudSyncSandbox()`（L818–826）：`createSandbox()` 経由 → 自動追従（変更不要）。
  3. `loadCloudAndRankingSandbox()`（L1550–1579）：`createSandbox()` 経由 → 自動追従（変更不要）。
  4. `loadCloudSyncUISandbox()`（L3486–3580）：`createSandbox()` 経由 → 自動追従（変更不要）。
  5. `loadAppModulesSandbox()`（L4677–4763）：`createSandbox()` 経由 → 自動追従（変更不要）。
  6. `loadThemeSandbox()`（L935–1027：`js/theme-init.js` 単独）および `loadAudioSandbox()`（L2846–2849：`js/audio.js` 単独）：`js/storage.js` 非ロードのため影響なし。
  - **結論**：単独 `vm.runInContext` で `js/storage.js` を直接読み込む箇所は他に 0 件であり、`DATA_AND_CORE_FILES` 1 箇所の更新で全既存テストが整合する。

#### 2. 新設 `js/storage-schema.js`（`window.EigoStorageSchema`）詳細設計
- **制約**：`'use strict';` IIFE＋`window.EigoStorageSchema` 公開。**`localStorage`・`document`・DOM・可変グローバル状態へのアクセスを一切禁止**（`global.crypto` のみ `generateRankingKey` で条件付き参照）。予想 **490〜550 行**、全関数 **55 行以内**。
- **内部構成 ＆ 公開 API**：
  1. **定数・マスタ定義**：
     - `STORAGE_KEYS`（`Object.freeze`）：`HISTORY`, `FLAGS`, `SETTINGS`, `EXP`, `HP`, `ITEMS`, `AUTOSAVE`, `PLAYER_NAME`, `RANKING_KEY` の全 9 キー（既存文字列 100% 一致）。
     - `MAX_HISTORY_LENGTH`, `WEAK_ACCURACY_THRESHOLD`, `LOCAL_ONLY_SETTINGS_KEYS`, `UNSAFE_OBJECT_KEYS`, `VALID_THEMES`, `FLAG_LEVELS`（freeze）, `DEFAULT_FLAG_LEVEL`, `FLAG_LABELS`（freeze）, `LEVEL_THRESHOLDS`（50 段階）, `LEVEL_TITLES`（11 段階）, `MAX_HP`, `MAX_ITEM_STOCK`, `ITEM_DEFS`（8 種）, `ITEM_MAP`, `DEFAULT_PLAYER_NAME`, `PLAYER_NAME_MAX_LENGTH`, `RANKING_KEY_REGEX`, `CONTROL_AND_INVISIBLE_CHARS_REGEX`, `PLAYER_NAME_NG_PATTERNS`（6 パターン）。
  2. **共通バリデーション ＆ プロトタイプ汚染防御**：
     - `isPlainObject(value)`：`Boolean(value && typeof value === 'object' && !Array.isArray(value))`
     - `isSafeStorageKey(key)`：`typeof key === 'string' && key.length > 0 && !UNSAFE_OBJECT_KEYS.has(key)`
     - 内部 `stripUnsafeKeysDeep(value, depth)`（深さ上限 16 で循環安全、配列・プレーンオブジェクトを再帰コピーし `UNSAFE_OBJECT_KEYS` を完全除去）
     - `sanitizeAutosave(raw)`：`isPlainObject(raw) ? stripUnsafeKeysDeep(raw, 0) : null`（配列・プリミティブ・`null` は `null`、ネスト構造を 100% 保持しつつ危険キー除去）
  3. **学習履歴・統計の純粋処理**：
     - `makeQuestionKey(itemId, pattern)`：`` `${itemId}::${pattern}` ``
     - `sanitizeHistoryMap(rawMap)`：`!isPlainObject(rawMap)` → `{}`。`isSafeStorageKey(key) && Array.isArray(rawMap[key])` のみ `slice(-MAX_HISTORY_LENGTH).map(Boolean)` で格納。
     - `computeQuestionStats(historyList)`：配列を `slice(-MAX_HISTORY_LENGTH)` し、現行 `getStats` と 100% 同一の `{ history, attempts, correctCount, accuracy, lastResult, isWeak, status }` を返却。
  4. **3 段階フラグ ＆ 絞り込み（B 案移行）**：
     - `normalizeFlagLevel(val)`：`typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3 ? val : DEFAULT_FLAG_LEVEL`
     - `sanitizeFlagsMap(rawMap)`：`!isPlainObject(rawMap)` → `{}`。`isSafeStorageKey(key)` のみ `normalizeFlagLevel(rawMap[key])` で正規化（旧 `true`/`false`/不正値 → `3`、数値 `0..3` 保持、危険キー除外）。
     - `normalizeIncludedFlagLevels(settings)`：意図的全 OFF `[]` 保持、非配列／有効要素 0 は `[0, 1, 2, 3]`、重複除去・昇順整列、旧 `includeFlagged`/`includeUnflagged` 自動変換。
     - `matchesFlagFilter(level, filterValue)`：`'all'` / `'any'` / `'flagged'` / `'0'` / `'unflagged'` / `'1'` / `'2'` / `'3'`（その他は `true`）。
  5. **端末ローカル専用設定隔離 ＆ キー順非依存比較 ＆ インポートマージ**：
     - `stripLocalOnlySettings(settings)`：`!isPlainObject(settings)` → `null`。`Object.keys(settings).sort()` でソートしつつ `LOCAL_ONLY_SETTINGS_KEYS`（`soundEnabled`, `theme`）と `UNSAFE_OBJECT_KEYS` を除外したオブジェクトを生成。
     - `toCloudSettingsJson(settings)`：`stripLocalOnlySettings` 結果を `JSON.stringify`（`null` 時は `null`）。
     - `mergeImportedSettings(rawCloudSettings, currentLocalSettings)`：`!isPlainObject(rawCloudSettings)` → `null`（呼び出し元は既存ローカル設定を維持）。`stripLocalOnlySettings(rawCloudSettings) || {}` に対し、クラウド側にフラグ設定キー（`includedFlagLevels` / `includeFlagged` / `includeUnflagged`）が存在する場合のみ `includedFlagLevels = normalizeIncludedFlagLevels(rawCloudSettings)` を設定し旧 2 キーを削除。さらに `currentLocalSettings` から有効な `soundEnabled`（`boolean`）および有効な `theme`（`VALID_THEMES.has(...)`）のみを引き継ぐ（不正ローカル `theme` 例 `'sepia'` やクラウド側 `soundEnabled`/`theme` は残さない）。
  6. **RPG 計算・正規化（EXP / Lv / HP / ダメージ / アイテム）**：
     - `sanitizeExp(raw)`：`null`/`undefined`/`''`/`boolean` は `0`、`Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0`（負数・`NaN`・`Infinity` はすべて `0`）。
     - `getLevelInfo(expValue)`：`totalExp = sanitizeExp(expValue)` から現行完全一致の 12 フィールド（`level`, `maxLevel`, `title`, `titleIndex`, `totalExp`, `currentFloor`, `nextCeiling`, `expIntoLevel`, `expNeededForNext`, `expToNext`, `progressPct`, `isMax`）を算出。
     - `sanitizeHp(raw, fallback)`：`defaultVal = typeof fallback === 'number' ? fallback : MAX_HP`。`null`/`undefined`/`''`/`boolean`/非有限は `defaultVal`、それ以外は `0..MAX_HP` へ整数クランプ。
     - `clampDamage(amount)`：`Number.isFinite(num) && num !== 0 ? Math.floor(num) : 1` を `1..3` へクランプ（`0`/負数/`NaN`/`Infinity` は安全に `1`）。
     - `createEmptyItemsMap()`：8 種 `0` 初期化オブジェクト。
     - `sanitizeItemsMap(rawMap)`：`isPlainObject(rawMap)` の 8 アイテム ID のみ `0..MAX_ITEM_STOCK` 整数クランプ（未知キー・負数・`NaN`・`Infinity`・配列は `0`）。
     - `pickItemDropDef(rollValue)`：有限かつ `>= 0` の乱数値に対し累積 `dropRate` で 1 件抽選（外れ・不正値は `null`）。
  7. **主人公名・公開ランキングキー検証 ＆ 生成**：
     - `sanitizePlayerName(rawName)`：`null`/`undefined` → `''`、制御文字・ゼロ幅文字除去後に前後空白 `trim()`（大小文字・全半角・途中スペース保持）。
     - `normalizeStoredPlayerName(rawName)`：`typeof rawName === 'string' ? sanitizePlayerName(rawName).slice(0, PLAYER_NAME_MAX_LENGTH) : ''`（クラウド復元・`localStorage` 読込用）。
     - `validatePlayerName(rawName)`：切り詰めなし。`empty` / `too_long`（`length > 12 || Array.from(name).length > 12`）/ `reserved`（`名もなき見習い`）/ `ng_word`（6 パターン）/ `ok` を現行と 100% 同一メッセージで返却。
     - `isValidRankingKey(key)`：`typeof key === 'string' && RANKING_KEY_REGEX.test(key)`。
     - `generateRankingKey()`：`global.crypto?.getRandomValues` 優先（16 バイト → 32 桁 hex）、非対応時は `Math.random` 32 桁 hex フォールバック。
  8. **スナップショット概要集計**：
     - `summarizeSnapshot(snapshot)`：`exp`（`sanitizeExp`）, `level`（`getLevelInfo(exp).level`）, `playerName`（`normalizeStoredPlayerName(...) || DEFAULT_PLAYER_NAME`）, `historyCount`（プレーンオブジェクト上の安全キーかつ非空配列件数）, `hasAutosave`（`Boolean(sanitizeAutosave(...))`）, `updatedAt`（`null`/`undefined`/`''`/`boolean` 除外かつ有限数値のみ `Number(...)`、それ以外 `null`）。

#### 3. 整理 `js/storage.js`（`window.EigoStorage`）詳細設計
- **依存検証（Fail Fast）**：
  - モジュール冒頭で `const Schema = global.EigoStorageSchema; if (!Schema) { throw new Error('EigoStorage requires window.EigoStorageSchema to be loaded first.'); }` と明示エラーを送出する（二重実装による肥大・乖離を防ぎ、読み込み順ミスやテスト環境漏れを即検知する）。
- **予想行数 ＆ 関数長**：予想 **530〜610 行**、全関数 **60 行以内**（現行最大 151 行の `importCloudSnapshot` を約 20 行＋ヘルパー 2 関数各 20〜28 行へ分解）。
- **内部構成**：
  1. **全キャッシュ一元所有（冒頭集約）**：`historyCache`, `flagsCache`, `expCache`, `hpCache`, `itemsCache`, `playerNameCache`, `rankingKeyCache`, `lastCloudSettingsJson`, `changeListeners`, `suppressChangeDepth`（ネスト安全な深度カウンタ `0` 初期値）。
  2. **共通 `localStorage` 安全 I/O ヘルパー（現行 23 箇所の重複を集約）**：
     - `readStorageItem(key)`, `writeStorageItem(key, value)`, `removeStorageItem(key)`, `readStorageJson(key, fallback)`, `writeStorageJson(key, value)` — すべて `try / catch` 防御し例外を投げない。
  3. **変更通知 ＆ ネスト安全抑止ヘルパー**：
     - `runWithSuppressedChangeEvents(fn)`（`suppressChangeDepth += 1` → `try { return fn(); } finally { suppressChangeDepth = Math.max(0, suppressChangeDepth - 1); }`）。
     - `onChange(listener)`, `notifyChange(reason)`（`suppressChangeDepth > 0` で抑止、リスナー例外吸収）, `notifyExternalChange(reason)`。
  4. **責務別連続ブロック（履歴／フラグの交錯を解消）**：
     - **学習履歴**：`loadHistoryMap`（`Schema.sanitizeHistoryMap` 適用）, `persistHistoryMap`, `getHistory`（`isSafeStorageKey`＋`hasOwnProperty`）, `recordResult`（危険キー時は `[]` 返却・無保存・無通知）, `overrideLastResult`, `getStats`（`Schema.computeQuestionStats`）, `clearAllHistory`。
     - **3 段階フラグ**：`loadFlagsMap`, `persistFlagsMap`, `getFlagLevel`, `setFlagLevel`, `toggleFlagLevel`, `isFlagged`, `setFlag`, `toggleFlag`。
     - **設定**：`loadSettings`（`Schema.isPlainObject` 検証で配列／プリミティブ時は `null`、初回のみ `lastCloudSettingsJson` シード）, `saveSettings`（`toCloudSettingsJson` 差分時のみ `notifyChange('settings')`）。
     - **EXP・Lv**：`getTotalExp`, `persistExp`（`Schema.sanitizeExp` 使用）, `getLevelInfo`（引数ありなら `Schema.getLevelInfo(expValue)`、省略時は `Schema.getLevelInfo(getTotalExp())`）, `addExp`, `deductExp`。
     - **体力 HP**：`getHp`（`Schema.sanitizeHp(raw, MAX_HP)`）, `persistHp`（`Schema.sanitizeHp(val, 0)`）, `resetHp`, `healHp`, `applyDamage`（`Schema.clampDamage`）。
     - **所持アイテム＆ドロップ**：`loadItemsMap`（`Schema.sanitizeItemsMap`）, `persistItemsMap`, `getItems`, `getItemCount`（`hasOwnProperty(ITEM_MAP, id)` ガードで `'toString'` 等を `0` に）, `addItem`（`hasOwnProperty`＋有限デルタ）, `consumeItem`, `resetItems`, `rollItemDrop`（`Schema.pickItemDropDef`）。
     - **オートセーブ**：`saveAutosave`（`!Schema.isPlainObject(payload)` は無視）, `loadAutosave`（`Schema.sanitizeAutosave` で配列拒否＆危険キー除去）, `clearAutosave`。
     - **主人公名**：`getPlayerName`（`Schema.normalizeStoredPlayerName`）, `hasPlayerName`, `getDisplayPlayerName`, `setPlayerName`（未設定時に `Schema.sanitizePlayerName(rawName).slice(0, PLAYER_NAME_MAX_LENGTH)` で切り詰め→`Schema.validatePlayerName`→ロック）, `renamePlayerNameForDuplicate`（切り詰めず `Schema.validatePlayerName`→再ロック、`options.suppressNotify` 維持）。
     - **ランキングキー**：`getRankingKey`, `setRankingKey`（無通知）, `ensureRankingKey`, `clearRankingKey`（無通知）。
  5. **統合リセット ＆ クラウド同期スナップショット**：
     - `resetBattleRecord()`：`runWithSuppressedChangeEvents` 内で `expCache = 0`・`removeStorageItem(EXP)`・`resetHp()`・`resetItems()`・`clearAutosave()`・`EigoBattleStats.resetAll({ suppressNotify: true })` を実行し、完了後に `notifyChange('resetBattleRecord')` を **1 回だけ** 発火して `getLevelInfo(0)` を返す。`resetExp()` は `resetBattleRecord()` 委譲。
     - `exportCloudSnapshot()`：`sanitizeHistoryMap` / `sanitizeFlagsMap` / `stripLocalOnlySettings`（初回シード維持）/ `loadAutosave` / `EigoBattleStats.exportSnapshot` / `getRankingKey` を組み立て現行 12 フィールド形式で返却。
     - `importCloudSnapshot(snapshot)`（約 20 行）：`!Schema.isPlainObject(snapshot)` → `false`。`runWithSuppressedChangeEvents` 内で以下 2 ヘルパー＋`EigoBattleStats.importSnapshot(..., { suppressNotify: true, fallbackLevel })` を呼び、**無通知のまま `true` を返す**：
       - `applyImportedPlayerState(snapshot)`（約 22 行）：`playerName`・有効時のみ `rankingKey`（欠損/不正時はローカル有効値維持）・`exp`・`hp`・`items` を適用し `safeExp` を返却。
       - `applyImportedLearningAndSettings(snapshot)`（約 28 行）：`history`・`flags`・`settings`（`Schema.mergeImportedSettings` 結果が非 `null` のときのみ保存＋`lastCloudSettingsJson` 更新）・`autosave`（`Schema.sanitizeAutosave` 結果が非 `null` なら保存、それ以外は削除）を適用。
     - `hasLocalProgress()`：現行条件 100% 一致（`hasPlayerName` / `getTotalExp() > 0` / 履歴非空 / アイテム > 0 / `loadAutosave()` / `EigoBattleStats.hasProgress()`）。
  6. **公開 API マップ**：`global.EigoStorage` に全 69 プロパティを現行と完全同一名・同一挙動で公開。

#### 4. UI / レスポンシブ / アクセシビリティ / 音声 / `localStorage`・Firebase 互換性
- **UI / DOM / CSS / レスポンシブ / 音声**：変更ゼロ（両ファイルとも DOM・CSS・Audio へ一切触れない）。
- **`localStorage` / Firebase 互換性**：全 11 キー（直接管理 9 キー）のキー名・保存値形式・Cloud Firestore スナップショット（`users/{uid}/save/profile`）・`firestore.rules`・`js/theme-init.js` の起動時読込と 100% 後方互換を維持。個人情報収集・外部送信なし。

#### 5. `index.html` 読み込み順 ＆ `sw.js` キャッシュ更新方針
- `index.html`：L1171 `<script src="./js/storage.js"></script>` の直前に `<script src="./js/storage-schema.js"></script>` を追加（`./data/monsters.js` → `./js/storage-schema.js` → `./js/storage.js` → `./js/battle-stats.js` の単方向 DAG）。
- `sw.js`：
  - `PRECACHE_ASSETS` の `'./js/storage.js'` 直前に `'./js/storage-schema.js'` を追加（32 → 33 件、すべて `./` 相対パス）。
  - `CACHE_NAME` を `'eigo-quest-v34'` → `'eigo-quest-v35'` へバンプ（`node scripts/bump-sw.mjs --check` で全主要アプリファイル登録済みを確認）。
- Step 5（`tasklist-pr`）同期メモ：進行役が `.agent/rules/eigo-quest-spec.md` 第 2 章のファイル一覧へ `js/storage-schema.js` を追記同期する。

---

### 実装ステップ
1. **Before 回帰テスト実行（着手前ベースライン確認）**：
   - `node test/check-all.mjs` を実行し、現行コードで静的・単体・E2E 全件 PASS であることを確認する。
2. **`js/storage-schema.js` 新規作成**：
   - `'use strict';` IIFE＋`window.EigoStorageSchema` として純粋・ステートレス層を実装する（`localStorage` / `document` 参照ゼロ、予想 490〜550 行、全関数 55 行以内、`FLAG_LEVELS` / `FLAG_LABELS` / `STORAGE_KEYS` のみ freeze）。
3. **`js/storage.js` 内部整理**：
   - `window.EigoStorageSchema` 未ロード時 Fail Fast ガード、共通 `localStorage` 安全 I/O ヘルパー、ネスト安全 `runWithSuppressedChangeEvents`、全キャッシュ冒頭集約、ドメイン別連続ブロック配置、`importCloudSnapshot` 分割、全 69 プロパティ完全公開へ整理する（予想 530〜610 行、全関数 60 行以内）。
4. **`index.html` ＆ `sw.js` セット更新**：
   - `index.html` に `<script src="./js/storage-schema.js"></script>` を `./js/storage.js` 直前へ 1 行追記する。
   - `sw.js` の `PRECACHE_ASSETS` へ `'./js/storage-schema.js'` を追加（33 件）し、`CACHE_NAME` を `'eigo-quest-v35'` へバンプする。
5. **常設テスト更新・回帰テスト追記**：
   - `test/check-static.mjs` に `storage-schema.js` → `storage.js` 読み込み順、`sw.js` プリキャッシュ登録、`js/storage-schema.js` 純粋層チェックを追記する。
   - `test/test-unit.mjs` の `DATA_AND_CORE_FILES` に `'js/storage-schema.js'` を `'js/storage.js'` 直前へ追加し、全 69 API 互換・`EigoStorageSchema` 純粋単体・プロトタイプ汚染・破損データ・`localStorage` 例外耐性・通知抑止・リセット 1 回通知・`rankingKey` 維持の回帰テストを追記する。
6. **After 一括検証 ＆ リリース前チェック**：
   - `node test/check-all.mjs`、`node scripts/bump-sw.mjs --check`、`node scripts/check-release.mjs` を実行し、全件 PASS・行数目安内・関数長目安内・不要変更ゼロを確認する。

---

### 検証計画
- **コードレビュー重点観点（Step 4 `qa-agent`・5 観点）**：
  1. **バグ・エッジケース**：`getLevelInfo()` 引数省略時の現在 EXP 参照、`setPlayerName` 12 文字切り詰め vs `validatePlayerName` / `renamePlayerNameForDuplicate` `too_long` 拒否、`normalizeIncludedFlagLevels` の意図的 `[]` 保持、`importCloudSnapshot` 時の既存有効 `rankingKey` 維持と `settings` 欠損/配列時のローカル設定維持、`resetBattleRecord` 1 回通知、`suppressChangeDepth` ネスト安全性、`storage-schema.js` 未ロード時の明示エラー。
  2. **セキュリティ・プライバシー**：`history` / `flags` / `settings` / `autosave` 全域の `__proto__` / `constructor` / `prototype` 除外と配列 JSON 拒否、`getItemCount` / `addItem` / `consumeItem` の `hasOwnProperty` 防御、`localStorage` 全 I/O の `try/catch` と異常値（`NaN`, `Infinity`, 負数, 破損 JSON）フォールバック、個人情報収集なし。
  3. **規約・アーキテクチャ準拠**：ゼロビルド・`'use strict';` IIFE＋`window.*`・`./` 相対パス統一・循環依存ゼロ（`storage-schema.js` が `localStorage` / `document` / `EigoStorage` 非参照）・`index.html` 読み込み順・`sw.js` `PRECACHE_ASSETS` 33 件＆`v35` バンプ・両ファイル 500〜1,000 行以内・各関数 50〜80 行以内。
  4. **UI/UX・レスポンシブ**：DOM / CSS / 音声の無変更および既存 E2E・レスポンシブ退行ゼロ。
  5. **Plan・スコープ整合**：承認済み Plan 外のファイル変更なし、既存ファイル削除なし、呼び出し元 11 JS 無変更、デバッグログなし。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS（新設 `js/storage-schema.js`・整理 `js/storage.js`・`sw.js` 含む）の `node --check` エラー 0 件。
  - `index.html` の `./js/storage-schema.js` → `./js/storage.js` 読み込み順、`./` 相対パス統一。
  - `sw.js` の `PRECACHE_ASSETS` に `./js/storage-schema.js` 登録済み・重複なし・全件実在・`CACHE_NAME` 定義。
  - `js/storage-schema.js` に `localStorage` / `document` / `innerHTML` / `outerHTML` / `insertAdjacentHTML` 参照なし。
  - 禁止パターン（`eval`, `new Function`, 文字列タイマー, `console.log`）0 件。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - 既存全単体テスト（データ整合・採点・ストレージ・戦績・クラウド同期・ダークモード・差分下線・3 段階フラグ・ランキング・一意主人公名・音声・クラウド UI・Task #43 分割モジュール）の全件 PASS。
  - 新規追加テスト（Task #45 セクション）：
    1. `window.EigoStorage` 全 69 プロパティ（定数 13 + 関数 56）完全一致・型・`FLAG_LEVELS`/`FLAG_LABELS` freeze・本体非 freeze・`storage-schema.js` 未ロード時明示エラー検証。
    2. `window.EigoStorageSchema` 単体テスト（`localStorage: undefined`, `document: undefined` の完全純粋サンドボックスで全公開関数・境界値を網羅）。
    3. プロトタイプ汚染（`history` / `flags` / `settings` / `autosave`）・配列 JSON・破損 JSON・`getItemCount('toString')`・`localStorage` 全例外環境での動作継続テスト。
    4. 3 段階フラグ B 案移行（未設定・旧 `true`/`false`・不正値 → `3`、数値 `0..3` 保持）・端末ローカル `soundEnabled`/`theme` 隔離＆キー順非依存比較・`importCloudSnapshot` 完全無通知＆配列拒否＆既存有効 `rankingKey` 維持・`setRankingKey`/`clearRankingKey` 無通知・`resetBattleRecord`/`resetExp` 1 回通知・`setPlayerName` 切り詰め vs `validatePlayerName`/`renamePlayerNameForDuplicate` `too_long` 拒否＆`suppressNotify` 維持の回帰テスト。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - 全 E2E シナリオ（街設定→出発→クイズ→アイテム→ボス戦→結果→戦績 4 タブ→オートセーブ再開→3 段階フラグ→KO 解説→ダークモード→ランキング→主人公名重複リネーム・レスポンシブ・XSS・外部通信）の全件 PASS により退行ゼロを確認。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - 上記単体異常データ・プロトタイプ汚染テスト＋E2E の XSS・外部通信検証で全件 PASS を確認。
  - `node scripts/bump-sw.mjs --check` および `node scripts/check-release.mjs` で秘密情報混入・不要ファイル・削除ファイル・`sw.js` バンプ漏れゼロを確認。
- **回帰テスト追記**：
  - 常設テスト `test/check-static.mjs` および `test/test-unit.mjs` へ上記項目を常設化する（`scripts/` 配下の変更は不要）。

---

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・補強した設計点**：
  1. **全 69 プロパティ照合完了**：現行 `js/storage.js`（L1188–1258）を 1 件ずつ突合し、定数 13 個＋純粋委譲関数 10 個＋ステートフル関数 46 個＝全 69 プロパティの引数・戻り値・副作用・freeze 状態（`FLAG_LEVELS`/`FLAG_LABELS` のみ freeze、本体は非 freeze）の 100% 互換を確認した。特に `getLevelInfo(expValue)` は引数省略時に `getTotalExp()` を読む仕様のため、`EigoStorageSchema.getLevelInfo` の直接公開ではなく `js/storage.js` 側ラッパーとして公開する設計へ明確化した。
  2. **全テスト読込経路の照合完了**：`test/test-unit.mjs` 全 5,982 行の `vm.runInContext` / `readFileSync` を全件検査し、`js/storage.js` の直接ロードは `DATA_AND_CORE_FILES`（L22）のみであることを確定した（他 4 サンドボックスはすべて `createSandbox()` 経由、2 サンドボックスは `storage.js` 非使用）。
  3. **エッジケース堅牢化の具体化**：
     - `storage-schema.js` 未ロード時は `js/storage.js` 冒頭で明示エラー（Fail Fast）を投げる設計を明記。
     - `suppressChangeEvents` を boolean から深度カウンタ `suppressChangeDepth` へ改善しネスト安全化。
     - `sanitizeExp` / `sanitizeHp` / `clampDamage` / `pickItemDropDef` で `Infinity` / `boolean` / `''` の境界を統一防御。
     - `getItemCount` / `addItem` / `consumeItem` で `Object.prototype.hasOwnProperty.call(ITEM_MAP, id)` ガードを追加し `'toString'` 等での異常返却を防止。
     - `loadSettings` で配列／プリミティブ JSON を `null` フォールバック、`importCloudSnapshot` で配列スナップショットを `false` 拒否、`summarizeSnapshot` で `updatedAt: null` を誤って `0` にしないよう厳密化。
     - `normalizeStoredPlayerName`（文字列限定＋12 文字切り詰め：`getPlayerName` / `importCloudSnapshot` / `summarizeSnapshot` 用）と `setPlayerName`（`sanitizePlayerName(rawName).slice(0, 12)`）と `validatePlayerName` / `renamePlayerNameForDuplicate`（切り詰めなし `too_long` 拒否）の現行差を 100% 維持。
  4. **承認経路**：ユーザーによる `/tasklist-auto 41-45` 起動で Step 2 承認は事前付与済みであり、安全停止条件（ファイル削除・ルール変更・破壊的互換変更・セキュリティ懸念・致命的矛盾）への該当ゼロを確認したため `【計画済み】` へ更新する。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **レビュー指摘**：Critical: **0 件** / Major: **0 件** / Minor: **1 件**（一発合格）
  - **Minor #1（参考メモ）**：実測行数は `js/storage-schema.js` **658 行**（最大関数 **39 行**）／`js/storage.js` **740 行**（最大関数 **29 行**）であり規約上限（1,000 行 / 80 行）を余裕で満たしているが Plan 予想行数より約 100 行大きい点、および `createPlainObject`/`createPlainArray` の Node VM `assert.deepEqual` 互換ヘルパー確認。コード修正不要・本ドキュメントへ実測行数を明記。
- **`code-agent` 差し戻し・対応内容・未採用 Minor の理由**：差し戻し 0 回（初回一発合格）。
- **人へ判断を仰いだ論点**：なし（`/tasklist-auto 41-45` の停止条件該当なし）。

### 実施項目・コマンド・結果
- **静的・構文チェック（`node test/check-static.mjs`）**：**65 PASS / 0 FAIL**（1.41s／全 20 JS 構文 OK、`./js/storage-schema.js → ./js/storage.js` 読込順 OK、`storage-schema.js` 純粋層チェック OK、`sw.js` 33 件登録 OK）
- **ロジック単体検証（`node test/test-unit.mjs`）**：**66 PASS / 0 FAIL**（1.54s／Task #45 新設セクション `[17]` 4 件含む全 17 セクション PASS）
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py` / 一括 `node test/check-all.mjs`）**：**ALL PASS — 3/3 PASS（計 157 PASS / 0 FAIL、81.70s）**（E2E **26 PASS / 0 FAIL** 初回一発 PASS、`pageerror` 0 件・許可外外部通信 0 件）
- **独立前後パリティ・セキュリティ検証（`qa-parity-check.mjs`）**：**11 PASS / 0 FAIL**（旧 `HEAD:js/storage.js` vs 新 2 ファイルの全 69 API・定数・freeze 契約・`localStorage` 副作用・`onChange` 通知シーケンス・プロトタイプ汚染・配列/破損 JSON・`localStorage` 全例外耐性・3 段階フラグ B 案移行・端末ローカル設定隔離・主人公名仕様差・`importCloudSnapshot` 無通知＆既存 `rankingKey` 維持の完全一致を確認）
- **セキュリティ・リリース前チェック**：
  - `node scripts/bump-sw.mjs --check`：**3 PASS / 0 FAIL**（`eigo-quest-v35`、`PRECACHE_ASSETS` 全 33 件 `./` 実在・主要 28 ファイル全登録済み）
  - `node scripts/check-release.mjs`：**4 PASS / 0 WARN / 0 FAIL**（秘密情報 0 件・不要ファイル 0 件・削除 0 件・`eigo-quest-v34 → eigo-quest-v35` バンプ確認）

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- 純粋ステートレス層（`js/storage-schema.js`）と永続化ファサード層（`js/storage.js`）への単方向 2 層分割＋旧 `HEAD` 並列パリティ検証により、公開 69 API およびデータ互換 100% を維持したまま一発合格を達成した。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル**：
  - 新設：`js/storage-schema.js`（658 行、最大関数 39 行、`window.EigoStorageSchema`、完全純粋・ステートレス層）、`docs/tasks/45-refactor-storage-module.md`
  - 更新：`js/storage.js`（1,260 行 → **740 行、-41.3%、最大関数 29 行**、`window.EigoStorage` 全 69 プロパティ完全公開）、`index.html`（`./js/storage-schema.js` 1 行追加）、`sw.js`（`eigo-quest-v34 → eigo-quest-v35`・`PRECACHE_ASSETS` 追加・計 33 件）、`test/check-static.mjs`、`test/test-unit.mjs`、`.agent/rules/eigo-quest-spec.md`、`TaskList.md`
  - 無変更：呼び出し元 11 JS・`js/theme-init.js`・全 CSS・`firestore.rules`・`test/test-e2e.py`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/48
- **備考**: 完全な振る舞い不変・公開 69 API / `localStorage` 全 11 キー / Cloud Firestore スナップショット後方互換 100% 維持・ファイル削除 0 件。

