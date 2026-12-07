# Task #5: 敵モンスターの表示（Phase 1〜2：本体組込・雑魚14種×5色＋ボス2体）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- クイズ画面のバトル演出を強化するため、1〜9問目に雑魚モンスター、10問目にボスモンスターを表示する。
- **統一属性モデル**：雑魚・ボス共通で `{ id, name, category (7系統), isBoss, level (1〜10) }` を付与する。
- **7系統**：`slime`（スライム・不定形系）／`beast`（魔獣・ドラゴン系）／`mage`（闇の魔導士系）／`teacher`（悪魔の英語教師系）／`golem`（古代ゴーレム・兵器系）／`nature`（異界の動植物系）／`doll`（呪いの人形・マリオネット系）。
- **連戦レベル傾斜**：`dungeonStreak`（連戦数）が進むほど高レベル（Lv.1〜10）のモンスターが出現しやすくなる重み付け抽選を行う（低レベルも低確率で残す）。
- **段階的展開**：Phase 1（7系統試作＋ボス2体試作合意）→ Phase 2（本体UI組込・雑魚14種×5色＋ボス2体）を #5 として完了し、残りの量産（#25）とダンジョン固定ボス化（#26）を後続タスクへ切り出す。

### UI / 演出 / データ保存
- **ハイブリッド描画＆サイズ（スマホ基準）**：
  - 1〜9問目雑魚（軽量 SVG）：画面面積の **約 1/8**（`clamp(164px, 46vw, 210px)` 四方）。
  - 10問目ボス（軽量 WebP）：画面面積の **約 1/6**（`clamp(200px, 56vw, 260px)` 四方）。
- **画風**：2〜2.5頭身デフォルメ（SDキャラ・ビックリマン風・太め輪郭）で全身を描く（著作権非侵害のオリジナル）。
- **クイズ画面の5段縦構成（上から順）**：
  1. ダンジョンの名前 ＆ ダンジョンの深度を表すバー
  2. プレイヤー情報（Lv・主人公名・称号・バフ・HP）
  3. 敵画像ステージ（敵名［上・中央］＋敵画像［下・中央］、**系統・レベルは画面非表示**）
  4. 問題（制限時間・Unit/品詞・フラグ・過去10回成績・問題文）
  5. 解答欄（4択／文字入力）
- **アニメーション**：正解時は撃破アニメ（`is-defeated`）、不正解時は攻撃アニメ（`is-attacking`）を雑魚・ボス両方で再生（`prefers-reduced-motion` 配慮）。

### エッジケース・制約
- 同一問題での再描画時にモンスターが変わらないようセッション内（`sess.questionMonsters[index]`）に `{ id, paletteId, isBoss }` を保持。
- `window.EIGO_QUEST_MONSTERS` 未ロード時や ID 不整合時は既存フォールバックへ安全に退避。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 変更対象ファイル
- `data/monsters.js`（新規）：7系統定義、5色パレット、雑魚14種 SD全身SVG、ボス2体 WebP メタデータ、連戦重み付け抽選 `pickMonster()`、復元 `getMonsterById()`
- `images/bosses/boss_beast_01.webp`, `images/bosses/boss_teacher_01.webp`（新規）：512×512 最適化 WebP
- `index.html`：クイズ画面 5段縦構成へ再配置、`#quiz-enemy-stage` 新設、`./data/monsters.js` 読込
- `styles.css`：`.quiz-dungeon-header`, `.quiz-enemy-stage`（`is-mob` / `is-boss`）、アニメ・`prefers-reduced-motion` 対応
- `js/app.js`：`getOrPickQuestionMonster()`, `renderEnemyStage()` 実装、回答時の撃破/攻撃アニメを雑魚・ボス両方へ適用
- `sw.js`：`CACHE_NAME` を `eigo-quest-v18` へバンプ、新規資産を `PRECACHE_ASSETS` へ登録
- Artifact `eigo_quest.html`：同等機能同期（ボス画像は `data:image/webp;base64,...` 埋め込み）

### 詳細設計
- ロジック・データ構造・`localStorage` 互換性：既存 `localStorage` キー構造を変更せず完全後方互換を維持。
- UI / レスポンシブ / アクセシビリティ / 音声：375px〜1280px で横スクロールなし（`overflow-x: clip`）、敵名描画は `textContent` で XSS 防止。
- `sw.js` キャッシュ更新・`eigo_quest.html` 同期方針：全 `./` 相対パス統一、Artifact は `file://` 参照禁止（Base64 Data URI 埋め込み）。

### 実装ステップ
1. Phase 1 試作プレビュー（`monster_phase1_preview.html`）で画風・サイズ感・5段レイアウトのユーザー合意取得
2. ボス画像2枚の WebP 変換＆`data/monsters.js` 新設
3. `index.html`, `styles.css`, `js/app.js` への5段構成＆敵ステージ組込
4. `sw.js` バンプ＆Artifact `eigo_quest.html` 同期

### 検証計画
- 静的・構文チェック：全 JS `node --check`、CSS 波括弧一致、`index.html` 必須 ID、`sw.js` プリキャッシュ実在確認
- ロジック単体検証：雑魚14種×5色＝70通りの SVG 生成、ID重複なし、連戦重み付け統計テスト
- ブラウザ・レスポンシブ確認：Playwright で 375/768/1280px 検証、5段順序、中央揃え、系統・レベル非表示、WebP デコード、Artifact 画像デコード
- セキュリティテスト（XSS・異常データ・通信）：XSS ペイロード、破損 `localStorage`、外部通信 0 件

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか
- [x] ゼロビルド静的PWA・外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全7 JS `node --check`、CSS 波括弧一致（504組）、`index.html` 必須 ID 9件、`sw.js` `PRECACHE_ASSETS` 全15ファイル実在、Artifact スクリプト構文 **PASS**
- **ロジック単体検証**：雑魚14種×5色＝70通りの有効 `<svg>` 生成・ID重複なし、連戦重み付け統計（streak=1 平均 Lv.2.93 → streak=8 平均 Lv.7.76）、`getMonsterById` 復元＆nullフォールバック **PASS**
- **ブラウザ・レスポンシブ確認（Playwright）**：5段縦構成順序、中央揃え＆系統/レベル非表示、375px 実測サイズ（雑魚 172×172px vs ボス 210×210px・WebP 512×512 正常デコード）、撃破/攻撃アニメ、375/768/1280px 横スクロールなし **PASS**
- **Artifact 画像実描画再試験**：HTTP オリジン（`file://` 遮断環境）上で `eigo_quest.html` のボス Base64 WebP 2枚が 320×320 で正常デコード **PASS**
- **セキュリティテスト**：主人公名 XSS ペイロード無害化、破損 `localStorage` 耐性、アプリ由来外部通信・JS エラー 0 件 **PASS**

### 不具合・再発防止メモ
- **不具合**：Artifact `eigo_quest.html` でボス画像を `file://` 参照していたためサンドボックス上で非表示になった。
- **対策＆再発防止**：最適化 WebP の `data:image/webp;base64,...` 埋め込みへ修正＋Playwright 再試験合格。再発防止として `.agent/rules/coding-and-ui-rules.md` と `.agent/rules/testing-rules.md` に「Artifact 画像 Base64 埋め込み」「本番＋Artifact 両方での画像デコード検証」「バグ発見時の試験自体の見直し＆強化（PDCA）」を追加。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **変更ファイル**：`data/monsters.js`, `images/bosses/boss_beast_01.webp`, `images/bosses/boss_teacher_01.webp`, `index.html`, `styles.css`, `js/app.js`, `sw.js`, `TaskList.md`, `.agent/rules/eigo-quest-spec.md`, `.agent/rules/testing-rules.md`, `.agent/rules/coding-and-ui-rules.md`, `.agent/rules/data-and-security-rules.md`, `.agent/skills/rule-add/SKILL.md`
- **PR URL**：https://github.com/ssmomonga/eigo-quest/pull/11 （マージコミット `1401456`）
- **備考**：残りモンスター量産は [`25-monster-mass-production.md`](./25-monster-mass-production.md)、ダンジョン別固定ボス化は [`26-dungeon-fixed-bosses.md`](./26-dungeon-fixed-bosses.md) へ切り出し済み。
