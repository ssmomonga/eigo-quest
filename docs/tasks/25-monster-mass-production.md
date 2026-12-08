# Task #25: 敵モンスターの追加量産（Phase 3：雑魚残り約86種＋ダンジョン雰囲気マッチ）

- **ステータス**: `【PR作成済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md) / 前提タスク：[`5-enemy-monsters.md`](./5-enemy-monsters.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- #5（Phase 2）で実装した 14 種の雑魚モンスターに **86 種を追加し、全 100 種の雑魚モンスター（SDデフォルメ全身SVG）** を揃える。
- **7系統への均等配分（計 100 種）**：
  - `slime`（スライム・不定形系）：15 種
  - `beast`（魔獣・ドラゴン系）：15 種
  - `mage`（闇の魔導士系）：14 種
  - `teacher`（悪魔の英語教師系）：14 種
  - `golem`（古代ゴーレム・兵器系）：14 種
  - `nature`（異界の動植物系）：14 種
  - `doll`（呪いの人形・マリオネット系）：14 種
- 各系統内で **Lv.1〜10** にバランスよく配分し、5 色パレット（蒼・紅・翠・闇・金）と組み合わせて **500 パターン** のバリエーションを実現する。
- **ダンジョン雰囲気マッチ出現（新ロジック）**：
  - 1〜9問目の雑魚抽選時、現在攻略中のダンジョン系統（`dungeon.type`: `cave` / `tower` / `field` / `castle` / `school`）に応じて、雰囲気にマッチする敵系統の出現重みを高める（連戦レベル傾斜と乗算）。
    - `cave`（洞窟系）：`slime` / `beast` / `golem` / `nature` が出やすい
    - `tower`（塔系）：`mage` / `golem` / `doll` / `beast` が出やすい
    - `field`（森・荒野系）：`nature` / `beast` / `slime` が出やすい
    - `castle`（城・アジト系）：`golem` / `beast` / `mage` / `doll` が出やすい
    - `school`（学園・教室系）：`teacher` / `doll` / `mage` / `slime` が出やすい
  - 雰囲気外の系統も低確率（重み `0.35`）で残し、飽きにくさを維持する。

### UI / 演出 / データ保存
- クイズ画面の 5 段縦構成・敵ステージサイズ（スマホ約 1/8 面積）・系統/レベル非表示・撃破/攻撃アニメは #5 の仕様をそのまま維持。
- 画風はすべて **2〜2.5頭身 SD デフォルメ全身（太め輪郭・オリジナル・著作権非侵害）** に統一。
- `localStorage` キー追加・破壊的変更なし（オートセーブの `questionMonsters` 構造と完全互換）。

### エッジケース・制約
- 既存の 14 種 ID（`m_slime_01`〜`m_doll_02`）は変更せず後方互換を維持（既存オートセーブから安全に復元可能）。
- 100 種すべてで ID 重複・名称重複なし。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `data/monsters.js`：雑魚 100 種の定義（パーツ合成＋系統別デフォルメ全身ビルダーによる軽量 SVG 生成）、`DUNGEON_CATEGORY_AFFINITY`（ダンジョン系統×敵系統の重みテーブル）追加、`pickMonster({ isBoss, dungeonStreak, dungeonType })` 拡張
- `js/app.js`：`getOrPickQuestionMonster()` から `dungeonType` を渡すよう 2 行追加
- `sw.js`：`CACHE_NAME` バンプ（#26 と同時実装時はまとめてバンプ）
- Artifact `eigo_quest.html`：同等の雑魚ビルダー＆雰囲気マッチ重み付けを同期

> **ファイル削除予定**：なし（事前確認不要）

### 詳細設計
- **軽量 SVG 100 種生成設計**：
  - 7系統ごとに「全身ベースシルエット（足・胴・頭・手）＋頭部アクセサリ（角・冠・帽子・メガネ・双葉・リボン・バイザー等）＋装備/持ち物（翼・杖・チョーク・テスト用紙・剣・盾・操り糸・マント等）＋表情（丸目・キリリ目・ボタン目・バイザー目・牙・笑顔等）」をパラメータ化する専用ビルダー関数を実装し、100 種すべてに固有の名前・レベル・パーツ組み合わせを割り当てる。
  - これにより、全 100 種すべてが別デザインでありながら `data/monsters.js` を約 40〜60KB 程度に軽量維持できる。
- **ダンジョン雰囲気マッチ抽選**：
  - `computeCategoryWeight(category, dungeonType)`：プライマリ `3.0`、セカンダリ `1.8`、その他 `0.35`（`dungeonType` 未指定時は `1.0`）。
  - 最終重み ＝ `computeLevelWeight(m.level, dungeonStreak) * computeCategoryWeight(m.category, dungeonType)`。
- **既存データ互換性**：`m_slime_01`〜`m_doll_02` の既存 ID をそのまま保持。

### 実装ステップ
1. `data/monsters.js` に 7系統 SD全身SVG ビルダーと全 100 種の雑魚定義（Lv.1〜10 均等配分）を実装
2. `DUNGEON_CATEGORY_AFFINITY` と `pickMonster()` の `dungeonType` 重み付けを追加
3. `js/app.js` の `getOrPickQuestionMonster()` で `sess.dungeonState.dungeon.type` を渡すよう接続
4. `sw.js` バンプ＆`eigo_quest.html` 同期

### 検証計画
- **静的・構文チェック**：全 JS `node --check`、CSS 波括弧一致、`eigo_quest.html` スクリプト構文
- **ロジック単体検証（Node.js）**：
  - 雑魚 100 種 × 5 色パレット ＝ 500 通りがすべて有効な `<svg>...</svg>` を返し、ID・名称重複 0 件、7系統配分（15/15/14/14/14/14/14）＆Lv.1〜10 網羅を確認
  - 雰囲気マッチ統計テスト（例：`school` ダンジョンで `teacher`/`doll`/`mage`/`slime` が高確率出現、`cave` で `slime`/`beast`/`golem`/`nature` が高確率出現）＋連戦レベル傾斜維持を確認
- **ブラウザ・レスポンシブ確認（Playwright）**：375/768/1280px で雑魚表示・サイズ・横スクロールなし・エラー 0 件
- **セキュリティテスト**：XSS 耐性・破損 `localStorage` 耐性・外部通信 0 件

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか
- [x] ゼロビルド静的PWA・外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全7 JS `node --check`、CSS 波括弧一致（504組）、`sw.js` `PRECACHE_ASSETS` 全13ファイル実在、Artifact `eigo_quest.html` インラインスクリプト構文 **PASS**
- **ロジック単体検証（Node.js）**：雑魚100種×5色パレット＝500通りの有効 `<svg>` 生成・ID/名称重複 0 件・7系統配分（15/15/14/14/14/14/14）・Lv.1〜10 全網羅、全5ダンジョン系統の雰囲気一致率 > 80%（`school` 91.1%, `cave` 90.4%）、連戦重み付け（streak=1 平均 Lv.2.56 → streak=8 平均 Lv.7.52） **PASS**
- **ブラウザ・レスポンシブ確認（Playwright）**：375/768/1280px 横スクロールなし、5段縦構成順序、Q1 雑魚 SVG ＆ Q10 固定ボス正常描画、本番 WebP 2体（384×384）＆ Artifact `eigo_quest.html` Base64 WebP 2体（320×320・`file://` 遮断環境）正常デコード **PASS**
- **セキュリティテスト**：破損 `localStorage` からの安全リカバリ、ページエラー 0 件、ローカル 404 0 件、意図しない外部通信 0 件 **PASS**

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **雑魚モンスター 100 種量産（`data/monsters.js`）**：7系統（`slime` 15 / `beast` 15 / `mage` 14 / `teacher` 14 / `golem` 14 / `nature` 14 / `doll` 14、Lv.1〜10 全網羅）の SD デフォルメ全身 SVG 雑魚モンスターを実装（5色パレットで計 500 通り、既存 14 種の ID は後方互換維持）。
- **ダンジョン雰囲気マッチ出現（`data/monsters.js`, `js/app.js`）**：`DUNGEON_CATEGORY_AFFINITY` と `computeCategoryWeight(category, dungeonType)` を追加し、連戦レベル傾斜と乗算して攻略中ダンジョン系統（`cave` / `tower` / `field` / `castle` / `school`）に合った雑魚が出現しやすくなるよう拡張。
- **#26 ダンジョン固定ボス基盤先行組み込み（`data/dungeons.js`, `data/monsters.js`, `js/app.js`, `images/bosses/b_d019.webp`, `images/bosses/b_d089.webp`）**：全 100 ダンジョンに 1:1 対応する固定ボス定義（`b_d001`〜`b_d100`）と固有オーラ SD SVG フォールバック・既存 WebP 2 体（384×384）・`img.onerror` フォールバックを実装（残り 98 体の WebP 生成は #26 で継続）。
- **PWA キャッシュ更新（`sw.js`）**：`CACHE_NAME` を `'eigo-quest-v19'` にバンプし、`./images/bosses/*.webp` をオンデマンドランタイムキャッシュへ移行して初回ロードを軽量化。
- **その他同梱ドキュメント・スキル**：ルート `README.md` の最新化、`.agent/rules/eigo-quest-spec.md` の仕様同期、未リリースタスク一覧スキル `.agent/skills/tasklist-list/SKILL.md` の追加。
- **試験結果**：静的チェック・Node.js 単体検証・Playwright ブラウザ＆レスポンシブ＆Artifact 画像デコード検証・セキュリティテストすべて合格。

