# Task #26: ボス画像をダンジョン固定にする（100ダンジョン専用ボス＆雰囲気マッチ）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md) / 関連タスク：[`5-enemy-monsters.md`](./5-enemy-monsters.md), [`25-monster-mass-production.md`](./25-monster-mass-production.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- 10問目（BOSS BATTLE）に出現するボスをランダム抽選ではなく **ダンジョン固定（`bossId` 紐づけ）** に変更する。
- **案C（全100ダンジョン完全専用ボス・一括対応）**：
  - `data/dungeons.js` の全 100 ダンジョン（`d001`〜`d100`）それぞれに、そのダンジョン名・雰囲気・テーマに完全マッチする専用ボス（`b_d001`〜`b_d100`）を 1 体ずつ用意する。
  - 既存の試作ボス 2 体（`boss_beast_01.webp`・`boss_teacher_01.webp`）はテーマが一致するダンジョン（例：`d003: 魔物の巣窟` または `d019: 奈落へと続く縦穴`、`d089: 赤ペンの嵐が吹く職員室`）へ活用し、残り 98 体を新規生成して **全 100 体** を一括で揃える。
- 各ボスは統一属性 `{ id: 'b_d001', dungeonId: 'd001', name, category (7系統), isBoss: true, level (1..10), image: './images/bosses/b_d001.webp' }` を持つ。
- 同じダンジョンに挑戦すれば毎回必ずそのダンジョンの主（固定ボス）が登場する。

### UI / 演出 / データ保存
- **画風**：すべて **2〜2.5頭身 SD デフォルメ全身（太め輪郭・ポップでカッコ可愛いテイスト・著作権非侵害の完全オリジナル）** で統一。
- **表示レイアウト**：#5 の 5 段縦構成（上に `👑 BOSS BATTLE — EXP 2倍`＋ボス名［中央］、下にボス画像［中央、スマホ画面面積の約 1/6］、系統・レベル非表示）を維持。
- **画像サイズ・軽量化**：全 100 枚のボス画像は **384×384 WebP（quality=80）** に最適化（1枚約 20〜30KB、全100枚合計 約 2.2〜3.0MB）。
- **PWA オフラインキャッシュ戦略**：
  - 初回起動・インストールを重くしないため、100 枚のボス画像は `sw.js` の `PRECACHE_ASSETS` へ一括登録せず、既存の `fetch` ランタイムキャッシュ（同一オリジン・正常 `GET` レスポンスをキャッシュ保存）で **オンデマンドキャッシュ** する。
  - 1度遭遇したボス画像はオフライン環境でもキャッシュから即時表示される。
- **スタンドアロン Artifact `eigo_quest.html` 同期方針**：
  - 単一 HTML 肥大化（3.5MB超）を防ぐため、`eigo_quest.html` には 5 系統代表ボス（各系統 1 体＝計 5 体、軽量 `data:image/webp;base64,...` 埋め込み）を収録し、各ダンジョンの固定ボス名を表示しつつ系統代表画像をフォールバック表示する（本番 `index.html` では 100 体すべて個別 WebP 画像を表示）。

### エッジケース・制約
- 万一 `bossId` に対応するボスが見つからない場合や画像読込エラー（オフライン未訪問時など）は、`onerror` で安全な SVG フォールバックへ切り替えて壊れ画像アイコンを防ぐ。
- 既存 `localStorage`（オートセーブ含む）との後方互換を維持する。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `images/bosses/b_d001.webp`〜`b_d100.webp`（新規 98 枚 ＋ 既存 2 枚リネームまたは配置）：全 100 ダンジョン専用 SD デフォルメ全身ボス画像（384×384 WebP 最適化）
- `data/dungeons.js`：全 100 ダンジョンオブジェクトに `bossId: 'b_d001'`〜`'b_d100'` を追加
- `data/monsters.js`：全 100 ボス定義（`BOSSES` 配列、`id`, `dungeonId`, `name`, `category`, `isBoss: true`, `level`, `image`）と `getBossForDungeon(dungeonId)` を追加
- `js/app.js`：
  - `getOrPickQuestionMonster(sess, isBoss)` で `isBoss === true` のとき、ランダム抽選ではなく `Monsters.getBossForDungeon(dungeonId)` を優先使用するよう変更
  - ボス `<img>` にオフライン未キャッシュ時用の `onerror` SVG フォールバックを追加
- `sw.js`：`CACHE_NAME` をバンプ（`eigo-quest-v19`）。`PRECACHE_ASSETS` からは旧試作 2 枚の個別固定を外し（または残さず）オンデマンドキャッシュ方針をコメント明記
- Artifact `eigo_quest.html`：ダンジョン固定ボス名マッピング＋5系統代表 Base64 WebP 画像を同期

> **ファイル削除予定**：既存 `images/bosses/boss_beast_01.webp`, `images/bosses/boss_teacher_01.webp` を `b_d019.webp` / `b_d089.webp` に統一リネームするか、そのまま参照するかは実装時に整理（※削除・リネームを行う場合は事前確認のうえ実施。今回は既存2ファイルを残すか `b_d019.webp`/`b_d089.webp` として参照すれば無承認削除ゼロで進められる）。

### 詳細設計
- **100体ボス一括生成ワークフロー（Step 3）**：
  - 5系統 × 20体 ＝ 100体（既存2体活用・新規98体）の名称・モチーフ・レベル（1〜10）・英語プロンプト表を事前定義。
  - 並列バッチ（10〜15体ずつ連続生成）で `generate_image` を実行し、生成直後に Python Pillow で 384×384 WebP（quality=80）へ一括最適化・`images/bosses/b_dXXX.webp` へ配置。
  - 全 100 ファイルの存在・非空・WebP 形式・サイズ上限（例：1枚 60KB 以下）を自動スクリプトで検証。
- **ダンジョン固定ボス解決ロジック**：
  - `getBossForDungeon(dungeonId)`：`BOSSES.find(b => b.dungeonId === dungeonId || b.id === 'b_' + dungeonId)` で一意に取得。
  - 10問目（`isBoss === true`）は常に固定ボスを返す。

### 実装ステップ
1. 全 100 ダンジョンの専用ボス仕様表（名前・系統・レベル・モチーフ）を確定し、`data/dungeons.js` に `bossId` を追加
2. 新規 98 体の SD デフォルメ全身ボス画像をバッチ並列生成し、384×384 WebP に最適化して `images/bosses/` へ配置
3. `data/monsters.js` に全 100 ボス登録＆`getBossForDungeon()` 実装
4. `js/app.js` で 10問目を固定ボス参照＆`onerror` SVG フォールバック実装
5. `sw.js` バンプ（`v19`）＆`eigo_quest.html` 同期

### 検証計画
- **静的・構文チェック**：全 JS `node --check`、全 100 ボス WebP ファイル実在＆ファイルサイズ検証、`eigo_quest.html` 構文検証
- **ロジック単体検証（Node.js）**：
  - 全 100 ダンジョン（`d001`〜`d100`）に対して `getBossForDungeon(d.id)` が 1 対 1 で固有のボスを返し、ID・名称・画像パスの重複 0 件・全画像ファイル実在を確認
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - 本番 `index.html` 上で複数ダンジョンの 10問目ボス戦を開き、該当ダンジョンの固定ボス名＆WebP 画像が `complete && naturalWidth > 0` で正常表示されること、および全 100 枚の WebP 画像がブラウザでデコード成功することを確認
  - Artifact `eigo_quest.html` でも HTTP オリジン上（`file://` 遮断環境）で代表ボス画像が正常デコードされることを確認
  - 375/768/1280px 横スクロールなし
- **セキュリティテスト**：XSS 耐性・破損 `localStorage` 耐性・外部通信 0 件、`sw.js` 同一オリジンキャッシュ維持

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか
- [x] ゼロビルド静的PWA・外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点（本番＋Artifact 画像デコード含む）が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 独立品質保証（`qa-agent`・2026-12-17 全100体完成後・最終試験）
- **コードレビュー（5観点）**：**Critical 0件 / Major 0件 / Minor 3件**（差し戻しなし）
  - バグ・エッジケース／セキュリティ／規約準拠／UI・UX／Plan整合のすべてで重大指摘なし。
  - Minor（非ブロッキング）：① `js/app.js` `img.onerror` の `els.quizEnemyArt.contains(img)` ガード（将来改善候補）、② 旧試作画像2枚（`boss_beast_01.webp`, `boss_teacher_01.webp`）は無承認削除回避のため残置、③ `sw.js` バンプ版（`eigo-quest-v25`）および旧 `eigo_quest.html` 廃止済み（`84ee0b3`）の旨を Step 5 サマリーへ注記。
- **静的・構文チェック**：
  - 全 JS 9ファイル（`data/*.js`, `js/*.js`, `sw.js`）`node --check`：エラー **0件** — **PASS**
  - `styles.css` 波括弧整合：`{` 534 / `}` 534 一致 — **PASS**
  - `index.html` DOM ID 整合・クイズ画面の「街に戻る」ボタン非存在確認 — **PASS**
  - `sw.js` 検証：`CACHE_NAME = 'eigo-quest-v25'`、`PRECACHE_ASSETS` 全16件 `./` 相対パス実在・ボス画像未混入（オンデマンドキャッシュ） — **PASS**
  - 全100体ボス WebP アセット検証（Python Pillow）：`100 / 100` すべて `WEBP`・`384×384`・`RGB`・破損 0件・上限 `60KB` 以下（最小 `16,058B`［`b_d091.webp`］／最大 `43,548B`［`b_d007.webp`］／平均 `24,371B`／合計 **2.32 MB**） — **PASS**
- **ロジック単体検証（Node.js）**：
  - 全100ダンジョン（`d001`〜`d100`）で `d.bossId === 'b_' + d.id`、`WEBP_READY_BOSS_IDS.size === 100`、`getBossForDungeon(d.id)`・`pickMonster({ isBoss: true, dungeonId })`・`getMonsterById()` の1対1完全一致、ID/名称/画像パス重複 **0件**、全100件の個別 WebP 実在＋有効な `fallbackSvg`、決定性および無効IDフォールバックを確認 — **PASS**
  - コアロジック（採点表記ゆれ・`deductExp` 下限0・Lv.50・アイテム上限3個・主人公名変更不可ロック・破損 `localStorage` 耐性） — **PASS**
- **ブラウザ・画面・レスポンシブ・画像実描画試験（Playwright / HTTPオリジン）**：
  - **全100枚ボス WebP ブラウザ実デコード**：`100 / 100` 全件 `complete === true && naturalWidth === 384 && naturalHeight === 384`（失敗 **0件**） — **PASS**
  - **Service Worker ランタイムキャッシュ**：`eigo-quest-v25` アクティブ化、キャッシュ116件（コア16件＋オンデマンドキャッシュ済みボス WebP 100件） — **PASS**
  - **固定ボス戦 E2E 描画**（`d001`, `d019`, `d032`, `d050`, `d089`, `d091`, `d100`）：固定ボス名・個別 WebP・`BOSS HP 3/3`・`👑 BOSS BATTLE`・5段縦構成・系統/レベル非表示・戻るボタン非存在を確認 — **PASS**
  - **旧／不一致オートセーブ復元互換**：`d050` に別ボスIDが入ったオートセーブからも `d050` 固定ボス（`b_d050.webp`）へ安全復元 — **PASS**
  - **`onerror` SVG フォールバック**：`b_d001.webp` 読込失敗時に壊れ画像を出さず固有オーラ付き `<svg>`（`256×256`）へ正常切替 — **PASS**
  - **主要フロー・仕様制約**：ボス3回正解撃破→結果画面→「街に戻る」でHP全回復（`7→10`）、ヘルプモーダル（レア度非表示・`Esc`閉じ）、Q1雑魚SVG、復習モードでの敵ステージ非表示 — **PASS**
  - **レスポンシブ（375px / 768px / 1280px）**：設定画面・ボス戦画面とも横スクロール **0件** — **PASS**
- **セキュリティテスト**：
  - コンソールエラー **0件**／ページエラー **0件**／意図しない外部通信 **0件**（Google Fonts・Firebase 公式 SDK の `GET` のみ） — **PASS**
  - XSS ペイロード（主人公名・文字入力解答）未実行＆無害テキスト表示 — **PASS**
  - 破損 `localStorage`（壊れた JSON・`NaN`・負数・極端値）安全フォールバック — **PASS**
- **最新 `origin/main`（`1c30ace`：Task #19・#32 反映後）統合後の再検証**：
  - `sw.js` 競合（`eigo-quest-v26`）をユーザー承認のもと `eigo-quest-v27` へバンプ解消後、`node test/check-all.mjs` を実行：**3 PASS / 0 FAIL**（静的チェック 22/22・単体テスト 21/21・Playwright E2E 16/16［Task #19 戦績画面／ボス図鑑・Task #32 回帰・`images/bosses/*.webp` 実描画含む］） — **PASS**
- **総合判定**：**PASS**（Step 5 PR 作成へ進行可）

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **全100ダンジョン専用ボス WebP 画像の完成**：`images/bosses/b_d001.webp`〜`b_d100.webp`（新規 98 枚＋既存 `b_d019.webp`・`b_d089.webp`）を 2.5頭身 SD デフォルメ全身画風・`384×384` RGB WebP で最適化配置（合計 `2.32 MB`・平均 `24.4 KB`・最大 `43.5 KB`）。
- **固定ボス WebP 参照の全100体有効化**：`data/monsters.js` の `WEBP_READY_BOSS_IDS` を全100体（`BOSS_DEFS` の全ID）へ拡張し、全100ダンジョンで個別 WebP 画像を表示するよう反映（読込エラー時の固有オーラ `fallbackSvg` フォールバックも維持）。
- **PWA キャッシュ更新**：`sw.js` の `CACHE_NAME` を `eigo-quest-v26` → `eigo-quest-v27` へバンプ（ボス WebP 100枚は初回起動軽量化のため `PRECACHE_ASSETS` に含めずオンデマンドランタイムキャッシュ維持）。
- **仕様・タスクドキュメント同期**：`.agent/rules/eigo-quest-spec.md`・`TaskList.md`・`docs/tasks/26-dungeon-fixed-bosses.md` を更新。
- **補足**：Plan 記載のキャッシュ名目安 `v19` は他タスク先行マージに伴い `eigo-quest-v27` へ繰り上げ済み。また旧スタンドアロン Artifact `eigo_quest.html` はコミット `84ee0b3` で廃止済みのため対象外。旧試作画像 `boss_beast_01.webp`・`boss_teacher_01.webp` は無承認削除防止のため未削除で保持。
