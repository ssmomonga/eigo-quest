# Task #26: ボス画像をダンジョン固定にする（100ダンジョン専用ボス＆雰囲気マッチ）

- **ステータス**: `【計画済み】`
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
### 先行実装基盤（固定ボス1:1紐づけ＋既存2体WebP＋98体固有SDオーラSVG）の検証結果
- **ロジック単体検証**：全100ダンジョン（`d001`〜`d100`）の `bossId` 1対1紐づけ・ID/名称重複 0 件・全100体の固有 SD オーラ付き `fallbackSvg` 有効性確認 **PASS**
- **ブラウザ・画像デコード検証（Playwright）**：`b_d019.webp` / `b_d089.webp`（384×384）正常デコード、10問目固定ボス描画確認（例：`月光廃聖堂の蒼き人形姫《ムーン・ドール》`）、375/768/1280px 横スクロールなし **PASS**
- **残作業メモ**：残り 98 体の AI 画像生成（`generate_image`）は `gemini-3.1-flash-image` サーバー側キャパシティ障害（`No capacity available`）により一時ブロック中。回復後に `images/bosses/b_dXXX.webp` を生成し `WEBP_READY_BOSS_IDS` を全100件へ拡張する。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
（Step 5 で記入）
