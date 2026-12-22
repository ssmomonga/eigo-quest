# Task #33: 戦績のクラウド共有と全プレイヤー対象ランキング

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)
- **関連タスク**: [`Task #34`（同時リリース）](./34-cloud-sync-settings-and-unique-name.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- 既存の戦績画面（`#view-records`）タブ②「日別・順位」にある個人用ランキング（1回連続冒険の歴代ベスト10）に加え、全プレイヤーを対象とした **グローバルランキング（みんなの順位）** を閲覧・参加できるようにし、中学1年生が他の冒険者と切磋琢磨しながら楽しく安全に英語学習を続けられるようにする。
- **閲覧・参加権限（Q1=A, Q5=A, Q6=カスタム）**：
  - **閲覧**：未ログイン（ゲスト）でも全プレイヤーランキングを閲覧可能。
  - **参加・登録**：**Google ログイン必須 かつ 主人公名設定済み**（デフォルトの `名もなき見習い` は不参加）。
  - **強制参加ポリシー**：**Google ログイン中かつ主人公名設定済みの場合はランキング強制参加**（公開 OFF・不参加切替は設けない）。ランキングに参加したくない場合は、未ログイン（ゲスト）またはログアウトしてプレイする。
- **集計対象・切替・ソート（Q2=B）**：
  - **集計対象**：**累計戦績ランキング**（1 プレイヤー＝1 ドキュメント）。
  - **2択切替**：戦績画面（`#view-records`）タブ②「日別・順位」のランキング欄に以下の 2 択切替を追加する：
    1. `👤 自分の記録（歴代ベスト10）`（既存の 1 回連続冒険ベスト10 を維持）
    2. `🌍 みんなの順位（全プレイヤー・累計戦績）`
  - **5軸ソート**（既存ソートチップを共用し、ラベルを文脈に合わせて分かりやすく表示）：
    1. `clearedFloors`（累計クリア階層数）
    2. `battles`（累計戦闘数）
    3. `bossDefeats`（ボス撃破累計数）
    4. `perfectClears`（パーフェクトクリア回数）
    5. `exp`（累計 EXP ※現在 Lv・称号も併記）
  - **クエリ方式**：単一フィールド `orderBy(axis, 'desc').limit(20)` を使用し、同率時のタイブレーク整列はクライアント側で実施する（Firebase Console での複合インデックス手動作成を不要にする）。

### UI / 演出 / データ保存
- **表示件数・UI（Q4=A）**：
  - **上位 20 件表示**。
  - 自分のレコードには **`あなた` バッジ＋強調枠** を表示する。
  - 自分が上位 20 位圏外の場合、リスト下部に **自分の記録カードを固定表示** する（ログイン中かつ主人公名設定済みの場合）。
  - **60 秒インメモリキャッシュ** を持ち、手動で最新化できる **更新ボタン** を配置する。
  - ダンジョン攻略中（Task `#37` のクイズ画面からの戦績閲覧）でも閲覧可能。
  - ライト／ダーク両モード対応（Task `#35` 整合）・375px / 768px / 1280px レスポンシブ対応。
- **公開データ設計・UID 非露出（Q3=A）**：
  - 公開コレクション：`rankings/{rankingKey}`（1 プレイヤー＝1 ドキュメント）。
  - `rankingKey` はランダム生成 ID とし、本人専用の `users/{uid}/save/profile` に保持する。Firestore Rules の `get()` で本人所有の `rankingKey` と一致することを検証し、作成後の `rankingKey` 改変を防止する。
  - 機種変更しても同じ Google アカウント（同じ `uid`）で `users/{uid}/save/profile` から `rankingKey` を引き継ぐため、同一ランキング記録を継続利用できる。
  - 公開ドキュメントおよび一覧表示には、**Google 本名・メールアドレス・プロフィール画像・端末 ID・Firebase Auth UID を一切露出しない**。
  - **公開フィールド（最小限・許可キー限定）**：
    - `playerName`（文字列：1〜12 文字）
    - `level`（整数：1〜50）
    - `titleIndex`（整数：0〜10。称号文字列は保存せず、ローカルの `LEVEL_TITLES[titleIndex]` から描画する）
    - `clearedFloors`（整数：累計クリア階層数）
    - `battles`（整数：累計戦闘数）
    - `bossDefeats`（整数：ボス撃破累計数）
    - `perfectClears`（整数：パーフェクトクリア回数）
    - `exp`（整数：累計 EXP）
    - `updatedAt`（タイムスタンプ）
    - ※任意文字列フィールドは `playerName` のみとし、不正文字列・個人情報の混入余地を最小化する。
- **書き込みタイミング（Spark 無料枠保護）**：
  - 1 問回答ごとには書き込まない。以下の確定タイミングのみ `rankings/{rankingKey}` を更新する：
    1. 連戦確定時（街への帰還・HP 0 強制帰還・オートセーブ破棄）
    2. 主人公名の確定時および `#34` による例外変更時
    3. 戦績リセット時（削除）
    4. 手動同期時（`#34` の同期設定モーダルからの手動保存・読み込み反映時）

### エッジケース・制約
- **リセット・ログアウト時の挙動**：
  - **戦績をリセット**：公開ランキングドキュメント `rankings/{rankingKey}` を **削除** する（旧スコアの残存を防止）。
  - **成績をリセット**：公開ランキングは **保持** する。
  - **ログアウト**：公開ランキングは **保持** する（再ログインで同じ `rankingKey` を継続利用）。
- **XSS 対策**：
  - 他プレイヤーの `playerName` を含むすべての外部取得値は、必ず `escapeHtml()` または `textContent` のみで描画し、生 HTML 挿入を行わない。
- **Firestore Security Rules と運用上の制約**：
  - Firestore Rules にて、型・整数・値範囲・許可キー（`keys().hasOnly(...)`）・本人所有 `rankingKey` の一致・連続書き込み抑制を検証する。
  - サーバーレス構成（Cloud Functions なし）のため、ルール上限範囲内の意図的な数値偽装を 100% 技術的に防ぐことはできない。万一不適切な表示名や明らかな不正スコアが確認された場合は、管理者が Firebase Console から対象ドキュメントを手動削除する運用とする。
  - **デプロイ必須手順**：本タスクおよび `#34` で更新する `firestore.rules` は GitHub へのマージだけでは本番反映されないため、**Firebase Console での `firestore.rules` 手動公開（Publish）が必須** である。
- **同時リリース方針**：
  - **Task `#33` と Task `#34` は同時リリース** とし、`firestore.rules` も Step 2 で一括設計して Firebase Console への手動公開を 1 回にまとめる。
- **オフライン・通信エラー時のフォールバック**：
  - オフライン時や Firestore 取得失敗時はアプリを落とさず、エラー／オフライン案内と再試行導線を表示する（自分の記録タブや通常プレイには影響しない）。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-22 承認確定**）：
  - **Q1 = A**：未ログイン（ゲスト）も閲覧可。参加・登録は Google ログイン必須＋主人公名設定済み（`名もなき見習い` は不参加）。
  - **Q2 = B**：累計戦績ランキング（1人1ドキュメント）。タブ②に `👤 自分の記録（歴代ベスト10）` と `🌍 みんなの順位（全プレイヤー・累計戦績）` の2択切替＋5軸ソート（`clearedFloors` / `battles` / `bossDefeats` / `perfectClears` / `exp`）。
  - **Q3 = A**：`rankings/{rankingKey}`（ランダムID・本人専用プロフィールで保持し Rules の `get()` で検証）により Auth UID を公開一覧へ一切露出しない。
  - **Q4 = A**：上位 20 件表示＋自分強調（`あなた` バッジ）＋圏外時下部固定表示＋60秒キャッシュ＋手動更新ボタン。
  - **Q5 = A**：ログインかつ名前設定済みが参加条件。
  - **Q6 = カスタム**：Google ログイン中かつ主人公名設定済みの場合は **ランキング強制参加（公開 OFF・不参加は不可）**。不参加にしたい場合はゲスト／ログアウトでプレイする。
  - **リリース方針（#34 Q6=B）**：**`#33` と `#34` を同時リリース** とし、`firestore.rules` の設計・手動公開を 1 回に集約する。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

> **統合リリース方針**：Task `#33` と Task `#34` は **1 つの PR で同時リリース** し、単一の統合 `firestore.rules`（`users/{userId}/save/{docId}`・`rankings/{rankingKey}`・`player_names/{nameHash}`）を設計する。

### 変更対象ファイル
- **ファイル削除なし**（新規追加 1 件・既存更新 12 件・同時リリース対象 `#34` と共有）
- **新規作成**：
  - `js/ranking.js`（`window.EigoRanking`：IIFE・ゼロビルド。グローバルランキングの取得・60秒キャッシュ・5軸タイブレーク整列・サニタイズ・公開/削除ロジックを担当）
- **既存更新（アプリ本体）**：
  - `firestore.rules`（`#33`・`#34` 統合セキュリティルール）
  - `js/storage.js`（`getLevelInfo()` に `titleIndex` 追加、`eigo_quest_ranking_key_v1` 管理・`exportCloudSnapshot()` / `importCloudSnapshot()` での `rankingKey` 往復保持）
  - `js/cloud-sync.js`（`getFirestore()` / `getCurrentUser()` / `ensureProfileSynced()` 公開、`pushNow()` フル上書き時の `rankingKey` 自動付与・保持、`signOut()` 時のローカル `rankingKey` クリア、`#34` 手動同期・名前確定後のランキング更新連携）
  - `js/battle-record-ui.js`（タブ② `#br-panel-daily` の 2 択切替 `personal`［デフォルト］ / `global`、5軸チップラベル動的切替、上位 20 件＋`あなた` 強調＋圏外下部固定カード＋手動更新ボタン＋オフライン／エラー表示）
  - `js/app.js`（4 つの確定タイミングでの `EigoRanking.publishOwnRanking()`／戦績リセット時の `EigoRanking.deleteOwnRanking()` 呼び出し。成績リセット・ログアウト時は保持）
  - `index.html`（`./js/ranking.js` を `./js/cloud-sync.js` 直後・`./js/battle-record-ui.js` 直前に読込。`#br-panel-daily` に `#br-ranking-mode-group`［初期選択 `personal`］・`#br-ranking-global-bar`・`#br-ranking-refresh-btn`・`#br-ranking-own-card` 追加）
  - `css/battle-record.css`（2択トグル再利用・`.br-ranking-global-bar`・`.br-rank-card.is-self`・`.br-rank-self-badge`・`.br-ranking-own-card`・読込/エラー状態のレスポンシブスタイル）
  - `css/theme-dark.css`（上記新規要素のダークモード配色：WCAG AA 4.5:1 以上）
  - `sw.js`（`PRECACHE_ASSETS` に `'./js/ranking.js'` 追加、`node scripts/bump-sw.mjs` で `CACHE_NAME` を `eigo-quest-v29` → `eigo-quest-v30` へバンプ）
- **既存更新（回帰テスト常設化）**：
  - `test/check-static.mjs`（新規必須 DOM ID、統合 `firestore.rules` の主要制約検証を追加）
  - `test/test-unit.mjs`（`js/ranking.js` および `rankingKey` ライフサイクルの単体・異常データ耐性テストを追加）
  - `test/test-e2e.py`（モック注入によるグローバルランキング UI・5軸切替・上位20件＋圏外カード・XSS・攻略中閲覧・オフライン・ライト/ダーク 375/768/1280px 検証を追加）

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  1. **`rankingKey` の単一情報源（Single Source of Truth）とライフサイクル**：
     - `js/storage.js` に `RANKING_KEY_STORAGE_KEY = 'eigo_quest_ranking_key_v1'` を新設し、`isValidRankingKey(k)`（`/^[a-zA-Z0-9_-]{16,64}$/`）、`generateRankingKey()`（`crypto.getRandomValues` 128bit 32桁 hex、最小 Node `vm` サンドボックス向け安全フォールバック付き）、`getRankingKey()`、`setRankingKey(k)`、`ensureRankingKey()`、`clearRankingKey()` を実装する。
     - `exportCloudSnapshot()` は有効な `rankingKey` が存在するとき `rankingKey` を含め、`importCloudSnapshot(snapshot)` は有効な `snapshot.rankingKey` を復元（旧クラウドに `rankingKey` がない場合はローカルの有効値を維持）。
     - `js/cloud-sync.js` の `pushNow()`（フル上書き `docRef.set(snapshot)`）実行前に `EigoStorage.ensureRankingKey()` を呼び、**必ず `rankingKey` が `users/{uid}/save/profile` に保持される**ようにする（`firestore.rules` の不変制約と既存フル上書き回帰テストを両立）。
     - **書き込み順序保証**：`rankings/{rankingKey}` の書き込み・削除は、必ず `users/{uid}/save/profile` に `rankingKey` が保存済みであることを確認（未保存時は先に `pushNow()` を `await`）してから実行する。これにより Firestore Rules の `get(/databases/$(database)/documents/users/$(request.auth.uid)/save/profile).data.rankingKey == rankingKey` が確実に通る。
     - `signOut()` 時：`EigoStorage.clearRankingKey()` でローカルの `eigo_quest_ranking_key_v1` のみ消去する（別 Google アカウントへの誤継承防止）。Firestore 上の `rankings/{rankingKey}` は **削除しない**。同一アカウント再ログイン時は `users/{uid}/save/profile` から元の `rankingKey` が自動復元される。
  2. **`js/ranking.js`（`window.EigoRanking`）の公開 API と内部設計**：
     - 依存：`window.EigoStorage`, `window.EigoBattleStats`, `window.EigoCloudSync`（単方向依存・循環禁止）。テスト用 DI `init({ getFirestore, getAuthState, getServerTimestamp, now })` を備える。
     - `SORT_AXES` マッピング：`'floors' → 'clearedFloors'`, `'battles' → 'battles'`, `'bosses' → 'bossDefeats'`, `'perfects' → 'perfectClears'`, `'exp' → 'exp'`。
     - `buildOwnRankingPayload()`：
       - 未ログイン・名前未設定・`名もなき見習い` の場合は `null` を返す（参加不可）。
       - `EigoStorage.getExp()` → `getLevelInfo()` から `level`（1〜50）・`titleIndex`（0〜10）を取得。
       - `EigoBattleStats.getState().totals` から `clearedFloors`, `battles: totals.totalBattles`, `bossDefeats`, `perfectClears`（`Math.min(perfectClears, clearedFloors)` にクランプ）, `exp` を整数クランプして構築。
       - `updatedAt` は `firebase.firestore.FieldValue.serverTimestamp()` を設定（許可 9 フィールドのみ。Auth UID や個人情報は一切含めない）。
     - `sanitizeRankingEntry(id, raw)`：外部 Firestore ドキュメントの型・NaN・負数・範囲外（`titleIndex` 0〜10、`level` 1〜50、`perfectClears <= clearedFloors`）を安全にクランプし、`playerName` は `EigoStorage.sanitizePlayerName()` を通す。称号文字列は Firestore 値を信用せず常にローカル `EigoStorage.LEVEL_TITLES[titleIndex]` から描画する。
     - `compareGlobalEntries(a, b, axis)`：主軸降順 → 副次軸降順（`floors/battles/bosses/perfects/exp/level` の残余） → `updatedAtMs` 昇順（先着上位） → `rankingKey` 辞書順の決定的タイブレーク。
     - `fetchRanking(axis, { forceRefresh })`：単一フィールド `db.collection('rankings').orderBy(field, 'desc').limit(20).get()`（複合インデックス不要）。`CACHE_TTL_MS = 60000` の軸別インメモリキャッシュ＋進行中リクエストの重複排除（in-flight dedupe）。`publishOwnRanking()` / `deleteOwnRanking()` 成功時は `invalidateCache()` を呼ぶ。
     - `publishOwnRanking()` / `deleteOwnRanking()`：例外を握りつぶさず `{ ok, reason }` を返しつつ呼び出し元アプリを絶対に落とさない。
  3. **書き込みトリガー（Spark 無料枠保護・4 タイミング限定）**：
     - ① 連戦確定時（`js/app.js`：`finalizeCurrentRun` / `recordDefeatAndFinalizeRun` 完了後 — 街への帰還、HP 0 強制帰還、オートセーブ破棄、孤立ラン整理）。
     - ② 主人公名確定時および `#34` 例外変更確定時。
     - ③ 戦績リセット時（`Storage.resetBattleRecord()` 実行後に `EigoRanking.deleteOwnRanking()`）。※`clearAllHistory()`（成績リセット）および `signOut()` では呼ばない。
     - ④ 手動同期時（`#34` の同期設定モーダル「今すぐクラウドへ保存」「クラウドから最新を読み込む」完了後）。
  4. **統合 `firestore.rules`（`#33` ＋ `#34` 一括設計）**：
     ```javascript
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         // 1. ユーザー個別セーブデータ（本人専用・rankingKey 作成後の改変防止）
         match /users/{userId}/save/{docId} {
           allow read, create, delete: if request.auth != null && request.auth.uid == userId;
           allow update: if request.auth != null
             && request.auth.uid == userId
             && (
               docId != 'profile'
               || !('rankingKey' in resource.data)
               || resource.data.rankingKey == null
               || request.resource.data.rankingKey == resource.data.rankingKey
             );
         }

         // 2. 全プレイヤー累計戦績ランキング（#33: ゲスト閲覧可・UID非露出・本人rankingKey検証）
         function ownsRankingKey(key) {
           return request.auth != null
             && exists(/databases/$(database)/documents/users/$(request.auth.uid)/save/profile)
             && get(/databases/$(database)/documents/users/$(request.auth.uid)/save/profile).data.rankingKey == key;
         }
         function validRankingData(data) {
           return data.keys().hasOnly([
               'playerName', 'level', 'titleIndex',
               'clearedFloors', 'battles', 'bossDefeats', 'perfectClears', 'exp', 'updatedAt'
             ])
             && data.keys().hasAll([
               'playerName', 'level', 'titleIndex',
               'clearedFloors', 'battles', 'bossDefeats', 'perfectClears', 'exp', 'updatedAt'
             ])
             && data.playerName is string
             && data.playerName.size() >= 1 && data.playerName.size() <= 12
             && data.playerName != '名もなき見習い'
             && data.level is int && data.level >= 1 && data.level <= 50
             && data.titleIndex is int && data.titleIndex >= 0 && data.titleIndex <= 10
             && data.clearedFloors is int && data.clearedFloors >= 0 && data.clearedFloors <= 999999
             && data.battles is int && data.battles >= 0 && data.battles <= 999999
             && data.bossDefeats is int && data.bossDefeats >= 0 && data.bossDefeats <= 999999
             && data.perfectClears is int && data.perfectClears >= 0 && data.perfectClears <= data.clearedFloors
             && data.exp is int && data.exp >= 0 && data.exp <= 9999999
             && data.updatedAt == request.time;
         }
         match /rankings/{rankingKey} {
           allow read: if true;
           allow create: if ownsRankingKey(rankingKey)
             && rankingKey.matches('^[a-zA-Z0-9_-]{16,64}$')
             && validRankingData(request.resource.data);
           allow update: if ownsRankingKey(rankingKey)
             && validRankingData(request.resource.data)
             && (
               request.resource.data.playerName != resource.data.playerName
               || !(resource.data.updatedAt is timestamp)
               || request.time >= resource.data.updatedAt + duration.value(2, 's')
             );
           allow delete: if ownsRankingKey(rankingKey);
         }

         // 3. 主人公名の一意予約（#34: 一覧列挙禁止・他人ownerUid非露出・更新削除禁止）
         match /player_names/{nameHash} {
           allow list: if false;
           allow get: if request.auth != null
             && (resource == null || resource.data.ownerUid == request.auth.uid);
           allow create: if request.auth != null
             && nameHash.matches('^[0-9a-f]{64}$')
             && request.resource.data.keys().hasOnly(['ownerUid', 'createdAt'])
             && request.resource.data.keys().hasAll(['ownerUid', 'createdAt'])
             && request.resource.data.ownerUid == request.auth.uid
             && request.resource.data.createdAt == request.time;
           allow update, delete: if false;
         }
       }
     }
     ```
     - ※`update` 時の 2 秒クールダウンは `playerName` 変更時（`#34` 例外リネーム直後）を免除し、ログイン同期直後のリネームで `PERMISSION_DENIED` が起きないよう設計。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - `#br-panel-daily` の既存ランキングセクションに `#br-ranking-mode-group`（既存 `.br-dex-toggle` パターン踏襲）を追加。初期選択は **`personal`（`👤 自分の記録`）** とし、既存 E2E テストおよび個人記録体験の後方互換性を 100% 維持する。
  - `🌍 みんなの順位` 選択時：見出し・5軸チップラベルを累計戦績向けへ切替し、`#br-ranking-global-bar`（参加状態案内［ゲスト＝ログイン＆名前設定で参加可／ログイン＆名前未設定＝名前設定で参加／参加中］＋キャッシュ取得時刻＋最小 44px の `#br-ranking-refresh-btn`）を表示。
  - 上位 20 件の自分判定は `entry.rankingKey === EigoStorage.getRankingKey()` で行い、`あなた` バッジ＋`.is-self` 強調枠を表示。圏外（Top 20 外かつログイン＆名前設定済み）の場合は `#br-ranking-own-card` をリスト下部に固定表示（`圏外（21位以下）`＋`あなた` バッジ＋自分の累計戦績）。
  - ダンジョン攻略中（`#37`）のタブ②閲覧をそのまま許可（`applyDungeonLockUi` はタブ④のみロック維持）。
  - 描画はすべて `escapeHtml()` または `textContent` のみ。音声・TTS への影響なし。ライト／ダーク両モードおよび 375px / 768px / 1280px で横スクロールなし（`overflow-x: clip`）・タップ領域 44px 以上・コントラスト 4.5:1 以上。
- **`sw.js` キャッシュ更新方針**：
  - `sw.js` の `PRECACHE_ASSETS` に `'./js/ranking.js'` を追加し、`node scripts/bump-sw.mjs` で `CACHE_NAME` を `eigo-quest-v29` → `eigo-quest-v30` にバンプする。

### 実装ステップ
1. `firestore.rules` を `#33`・`#34` 統合ルールへ更新する。
2. `js/storage.js` に `getLevelInfo().titleIndex` および `rankingKey` 管理 API・スナップショット往復保持を追加する（`#34` の名前バリデーションも同一タイミングで実装）。
3. `js/cloud-sync.js` に `getFirestore()` / `getCurrentUser()` / `rankingKey` 自動付与・`signOut()` 時のローカル `rankingKey` クリア・`#34` 予約＆手動同期フックを実装する。
4. `js/ranking.js`（`window.EigoRanking`）を新規作成する（5軸クエリ・タイブレーク・60秒キャッシュ・サニタイズ・公開／削除）。
5. `index.html`・`css/battle-record.css`・`css/theme-dark.css`・`js/battle-record-ui.js` に 2 択切替・グローバルランキング表示・自分強調・圏外固定カード・更新ボタン・オフライン表示を実装する。
6. `js/app.js` に 4 タイミングの `publishOwnRanking()` および戦績リセット時の `deleteOwnRanking()` を配線する（成績リセット・ログアウト時は保持）。
7. `sw.js` に `'./js/ranking.js'` を登録し `node scripts/bump-sw.mjs` で `CACHE_NAME` をバンプする。
8. `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` に `#33` 回帰テストを追加し、`node test/check-all.mjs` 全 PASS を確認する。

### 検証計画
- **コードレビュー重点観点**：
  - 公開ドキュメントに Auth UID・本名・メール等が含まれないこと、許可 9 フィールドのみ送信されること。
  - `users/{uid}/save/profile` の `rankingKey` 保存後に `rankings/{rankingKey}` を操作する順序保証と `pushNow()` での `rankingKey` 非消失。
  - `playerName` 等の外部値がすべて `escapeHtml()` / `textContent` で描画され、`titleIndex` がローカル `LEVEL_TITLES` 参照であること。
  - 4 タイミング以外（1 問回答ごと等）で `rankings` 書き込みが発生しないこと、成績リセット・ログアウトで削除されないこと。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 全 JS 構文、`sw.js` `PRECACHE_ASSETS` に `./js/ranking.js` 登録済み、新規 DOM ID（`br-ranking-mode-group`, `br-ranking-global-bar`, `br-ranking-refresh-btn`, `br-ranking-own-card`）存在・一意性、`firestore.rules` に `rankings/{rankingKey}`・`keys().hasOnly`・`perfectClears <= data.clearedFloors` が含まれること。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - `rankingKey` 生成・検証・`export/importCloudSnapshot` 往復・`signOut` 時ローカルクリア。
  - `buildOwnRankingPayload()`（ゲスト／`名もなき見習い` 除外、`totalBattles -> battles`、`perfectClears <= clearedFloors`、`titleIndex` 範囲）。
  - `sanitizeRankingEntry()`（NaN・負数・過大値・不正 `titleIndex`・XSS 文字列の安全化）と 5 軸タイブレーク比較。
  - 60 秒キャッシュヒット／期限切れ／`forceRefresh`／`invalidateCache`、モック Firestore での `publishOwnRanking`・`deleteOwnRanking`・戦績リセット削除 vs 成績リセット保持。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - `page.add_init_script` 等で決定的なモックランキングプロバイダを注入し、実 Firebase 未公開環境でも以下を自動検証：
    - 初期表示が `personal` のまま既存 E2E が全件 PASS すること。
    - `🌍 みんなの順位` 切替・5 軸ソート・上位 20 件表示・`あなた` 強調・圏外時下部固定カード・手動更新ボタン。
    - 攻略中（`#37`）のグローバルランキング閲覧、オフライン／エラー時のフォールバック表示。
    - 375px / 768px / 1280px の横スクロール 0、ライト／ダーク両モードでコントラスト 4.5:1 以上。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - 外部 `playerName` に `<img src=x onerror=alert(1)>` を含むモックデータでスクリプト非実行・生テキスト描画を確認。
  - 破損 `localStorage`（不正 `rankingKey` 等）でもクラッシュせずフォールバックすること。
  - 許可ホスト以外への外部通信がないこと。
- **回帰テスト追記（`scripts/` 該当時のみ）**：
  - 常設の `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` へ回帰テストを追記する（新規 `scripts/` は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - Step 1 仕様（Q1〜Q6・`#34` 同時リリース）に矛盾・曖昧さなし。
  - 検収で補強した点：①`pushNow()` フル上書きで `rankingKey` が消えないよう `EigoStorage`＋`export/importCloudSnapshot` に統一、②`rankings` 書込前に `profile` 同期完了を保証、③`firestore.rules` の 2 秒クールダウンで `#34` リネーム直後の誤拒否を回避、④既存 E2E 互換のためランキング初期タブを `personal` 維持、⑤自動停止条件 6 項目すべて PASS（既存ファイル削除なし・ルール改定なし［Step 5 `eigo-quest-spec.md` 同期のみ］・互換性維持・コンフリクトなし）。
  - **マージ後の手動必須作業**：PR マージ後、Firebase Console（Cloud Firestore → ルール）へ更新版 `firestore.rules` を貼り付けて公開（Publish）する手順を最終報告に明記する。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **独立検証体制（Wave 1 → Wave 2）**：
  - **Iteration 1 指摘**：①`firestore.rules` の `rankings/{rankingKey}` 所有権ハイジャック経路（`profile` 削除・再作成による他人キー奪取リスク／Critical）、②`onConflict -> useLocal` 時の `rankingKey` 不整合（Critical）、③ログイン中オフライン復帰後の名前保存ボタン無効化固着（Major）、④`js/ranking.js` の非同期キャッシュ競合・外部ログアウト時 `rankingKey` 残留・`clampInt`/`toMillis` 境界（Medium/Low/Minor）、⑤`test/test-e2e.py` の `#34` E2E 自己証明モック違反（Forensic Audit INTEGRITY VIOLATION）。
  - **Iteration 2 差し戻し修正＆再検証結果**：
    - `ranking_owners/{rankingKey}`（create-only 本人所有権台帳）追加＋`users/{userId}/save/{docId}` の `docId != 'profile'` 削除禁止＋`ownsRankingKey()` の二重検証を `firestore.rules` へ実装し、`js/cloud-sync.js` の `ensureProfileSynced()` 内で `claimRankingKeyOwner()` を冪等実行。
    - `onConflict -> useLocal` で有効な `cloudData.rankingKey` を引き継ぐよう修正し、キャンセル時・外部 `onAuthStateChanged(null)` 時も確実に `clearRankingKey()` 実行。
    - `js/ranking.js` に `cacheGeneration`・`requestSeqByAxis`・`inFlightByAxis[normAxis] === req` ガードおよび `clampInt` / `extractTimestampMs` の `try/catch` 防御を追加。
    - `test/test-e2e.py` を隔離コンテキスト＋事前 `window.firebase` モック注入へ全面刷新し本番ハンドラを直接検証。
    - **Wave 2 最終判定**：**2 Reviewers APPROVE / 2 Challengers APPROVE（`#33` 8/8 probes PASS、`#34` 22/22 probes PASS）/ Forensic Auditor CLEAN（違反 0 件）**。未解決 Critical / Major 0 件（未採用 Minor 1 件のみ：`firestore.rules:80` のコメント番号重複 `// 3.` は非機能のため保留）。
- 人へ判断を仰いだ論点：なし（全件 Step 1 承認仕様および安全基準に沿って解決）。

### 実施項目・コマンド・結果
- **SW 整合チェック（`node scripts/bump-sw.mjs --check`）**：**PASS**（`eigo-quest-v30`、22/22 `PRECACHE_ASSETS` 登録・実在確認）。
- **静的・構文チェック（`node test/check-static.mjs`）**：**35 PASS / 0 FAIL**（新規 DOM ID、`firestore.rules` 13 項目・`ranking_owners`・`docId != 'profile'`・`ownsRankingKey` 二重検証含む）。
- **ロジック単体検証（`node test/test-unit.mjs`）**：**42 PASS / 0 FAIL**（`rankingKey` ライフサイクル、`ranking_owners` 登録、5 軸ソート・タイブレーク・キャッシュ競合防御、`buildOwnRankingPayload`/`sanitizeRankingEntry`、`onConflict -> useLocal` 4 ケース等）。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：**26 PASS / 0 FAIL**（`pageerror` 0 件・許可外通信 0 件。`personal` 初期互換、`🌍 みんなの順位` 切替・5 軸ソート・上位 20 件＋`あなた` 強調＋圏外固定カード・手動更新・攻略中閲覧・オフラインフォールバック・ライト/ダーク AA 4.5:1 以上・375/768/1280px 横スクロール 0）。
- **セキュリティテスト**：外部 `playerName` への `<img src=x onerror=...>` XSS 注入でスクリプト非実行・テキスト描画を確認、`firestore.rules` の許可 9 フィールド限定・`perfectClears <= clearedFloors`・`ranking_owners`＋`profile` 二重検証・UID 非露出を確認。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- Iteration 1 で検出したクロスユーザー `rankingKey` ハイジャック経路を `ranking_owners/{rankingKey}`＋`profile` 削除禁止の二重防御で封鎖し、`test/check-static.mjs`・`test/test-unit.mjs` に恒久回帰テストを常設化済み。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル（Task `#33`・`#34` 同時リリース計 18 ファイル）**：
  - `js/ranking.js`（新規：グローバルランキング取得・60秒キャッシュ・5軸タイブレーク・サニタイズ・公開/削除）
  - `firestore.rules`（統合ルール：`users/{uid}/save/profile` 保護、`ranking_owners/{rankingKey}`、`rankings/{rankingKey}`、`player_names/{nameHash}`）
  - `js/storage.js`, `js/cloud-sync.js`, `js/battle-record-ui.js`, `js/app.js`
  - `index.html`, `styles.css`, `css/battle-record.css`, `css/theme-dark.css`, `sw.js`（`eigo-quest-v30`）
  - `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`
  - `TaskList.md`, `.agent/rules/eigo-quest-spec.md`, `docs/tasks/33-global-cloud-ranking.md`, `docs/tasks/34-cloud-sync-settings-and-unique-name.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/43
- **備考（マージ後必須の手動作業）**：
  - **【必須】Firebase Console での `firestore.rules` 手動公開（Publish）**：GitHub の `main` マージだけでは Firestore ルールは本番反映されません。マージ後、Firebase Console（Cloud Firestore → ルール）へ最新 `firestore.rules`（`users/{userId}/save/{docId}`・`ranking_owners/{rankingKey}`・`rankings/{rankingKey}`・`player_names/{nameHash}` を含む）をコピー＆ペーストして **公開（Publish）** してください。
