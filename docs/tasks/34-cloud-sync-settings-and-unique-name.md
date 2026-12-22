# Task #34: クラウド同期設定の変更 ＆ 主人公名の一意制約（重複時の変更許可）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)
- **関連タスク**: [`Task #33`（同時リリース）](./33-global-cloud-ranking.md)

---

## 1. 仕様（Spec）— Step 1 (`spec-agent` / `tasklist-spec`)
### 目的・挙動
- Task `#33`（全プレイヤーランキング）とあわせて、クラウド同期の状態・手動操作を分かりやすく管理できる **クラウド同期設定モーダル** を提供し、さらに **主人公名のクラウド上一意制約** を導入することで、ランキング上でのなりすまし・同名混同を防ぎつつ安全に運用できるようにする。
- **① クラウド同期設定ポリシー（Q1=カスタム）**：
  - **Google ログイン中の自動クラウド同期は強制 ON（OFF 不可）** とする（Task `#33` のランキング参加も強制 ON）。
  - 効果音 ON/OFF（`soundEnabled`）およびダークモード（`theme`）は既存仕様どおり **端末ローカル専用（クラウド同期除外）** を維持する。
  - クラウド同期を停止したい場合はログアウトしてゲストプレイとする。
- **② 主人公名の一意制約（Q2=カスタム）**：
  - **重複判定ルール**：前後空白のみ除去（`trim()`）し、**大文字/小文字・全角/半角・途中のスペースの違いは別名として区別** する。
    - 例：`Ken`・`ken`・`Ｋｅｎ`・`K e n` はすべて別名扱い。
    - 例：`" Ken "` と `"Ken"` のみ同一扱い。
  - **バリデーション**：制御文字・ゼロ幅文字を除去した上で、1〜12 文字、予約名（`名もなき見習い`・空白のみ）および簡易 NG ワードを禁止する。
- **③ 重複検知時の例外変更フロー（Q3=A）**：
  - **ログイン中の初回名前設定時**：入力した名前がすでに他プレイヤーに使用されている場合、その場で重複エラーと別名入力を案内する（未ロックのまま再入力可）。
  - **既存ロック済み名前の重複検知時**：以下のケースで重複が検知された場合に限り、主人公名ロック（`hasPlayerName()`）の **唯一の例外** として名前変更モーダル `#player-name-rename-modal` を表示する：
    1. 未ログイン（ゲスト）で名前設定した後に Google ログインした時
    2. クラウド競合モーダルで「ローカル優先」を選んだ時
    3. 本機能導入前の既存データ同士が衝突した時
  - **変更確定時の処理**：新しい名前を `player_names/{newHash}` で予約 → `users/{uid}/save/profile` と `localStorage` の主人公名を更新 → `#33` の `rankings/{rankingKey}` の `playerName` も更新 → **即座に再ロック**。
  - **キャンセル時の処理（Q3=A）**：重複名のままクラウド同期・ランキング登録されることを防ぐため、**ログアウト（クラウド同期停止）** を行う。
- **④ オフライン初回名前設定（Q4=B）**：
  - **ログイン中かつオフライン時**：初回主人公名の設定ボタンを無効化し、「通信できる場所で名前を設定してください」と案内する（一意性検証なしのロックを防止）。
  - **未ログイン（ゲスト）時**：従来どおりオフラインでもローカルに名前設定可能。ただし設定時に「クラウド同期（ログイン）時に他の冒険者と重複していた場合は変更が必要」である旨を案内する。
- **⑤ 既存ユーザー移行（Q5=A）**：
  - リリース後の **ログイン先着順** で現在の主人公名を自動予約する（レイジー移行）。
  - 同名の 2 人目以降のユーザーがログインした際に衝突を検知し、③ の例外変更モーダル（`#player-name-rename-modal`）を起動する。

### UI / 演出 / データ保存
- **クラウド同期設定 UI**：
  - 街画面上部 `#cloud-sync-controls`（ログイン時）に **`⚙️ 同期設定`** ボタン（最小タップ領域 44px・スマホ 375px 幅対応）を配置する。
  - タップでモーダル `#cloud-sync-settings-modal`（`role="dialog" aria-modal="true"`、`Esc` キー閉じ対応・ライト／ダーク両対応）を開き、以下を表示・提供する：
    - **現在の同期状態・同期対象の明示**：
      - 自動クラウド同期：ON（常時）
      - みんなの順位（ランキング）：参加中（強制）※名前未設定時は名前設定後に参加となる旨を案内
      - 端末ローカル専用：効果音 ON/OFF・ダークモード
    - **手動操作ボタン**：
      - `今すぐクラウドへ保存`
      - `クラウドから最新を読み込む`
      - `ログアウト（クラウド同期を終了）`
- **主人公名入力・注意喚起 UI**：
  - 名前入力フォームおよび確認ダイアログ（ならびに `#player-name-rename-modal`）に以下の注意文を明記する：
    - 「ランキングに表示されます。本名・学校名・連絡先は入力しないでください」
    - 「一度設定すると変更できません（クラウド同期時に重複していた場合のみ変更可）」
- **一意予約コレクション設計（Firestore）**：
  - コレクション：`player_names/{nameHash}`
  - `nameHash` は `sha256(trimmedName)` を Web Crypto API（`crypto.subtle.digest('SHA-256', ...)`）で算出する（ドキュメント ID に生の名前や禁止文字 `/` 等が入るのを防ぎ、長さ・文字種を安定化）。
  - **Firestore Security Rules によるプライバシー保護**：
    - `allow list: if false;`（全プレイヤー名ハッシュ一覧の列挙を禁止）。
    - 他人所有ドキュメントの `ownerUid` を露出しない（`allow get` は未存在または本人所有 `resource.data.ownerUid == request.auth.uid` のみ許可し、競合判定は `create` またはトランザクションで確定する）。
    - 新規作成は本人のみ許可（`request.resource.data.ownerUid == request.auth.uid` 等を検証）。

### エッジケース・制約
- **名前変更時の旧予約ドキュメントの扱い・再ロック**：
  - 重複による例外変更時は他人が占有しているため旧 `nameHash` は削除せず、新 `nameHash` のみ予約して即座に再ロックする（通常時の名前変更不可ルールを厳守）。
- **XSS・入力サニタイズ・個人情報非収集**：
  - 主人公名は描画時に必ず `escapeHtml()` / `textContent` を使用する。
  - 制御文字・ゼロ幅文字の除去後、空文字や 12 文字超となる入力を確実に弾く。
  - 個人情報（Google 本名・メール・学校名等）は引き続き収集・保存しない。
- **Web Crypto API・通信異常時**：
  - HTTPS（GitHub Pages）および `localhost` では Web Crypto API が利用可能。万一オフラインや通信エラーで予約に失敗した場合は、名前をロックせずエラー案内を表示してリトライ可能とする。
- **実装順・同時リリース方針（Q6=B）**：
  - **Task `#33` と Task `#34` は同時リリース** とする。
  - `firestore.rules`（`users/{uid}/save/*`・`rankings/{rankingKey}`・`player_names/{nameHash}`）は Step 2 で一括設計し、Firebase Console への手動公開（Publish）を 1 回にまとめる。

### 確認・承認メモ
- 人へ確認した論点・決定事項（**2026-12-22 承認確定**）：
  - **Q1 = カスタム**：Google ログイン中の自動クラウド同期は **強制 ON（OFF 不可）**（`#33` のランキング参加も強制 ON）。効果音・テーマは端末ローカル専用を維持。`#cloud-sync-controls` に `⚙️ 同期設定` ボタン＋`#cloud-sync-settings-modal`（状態・対象明示、手動保存／手動読込／ログアウト）を配置。
  - **Q2 = カスタム**：重複判定は前後空白のみ除去（`trim()`）し、**大文字/小文字・全角/半角・途中のスペースの違いは別名として区別**。`player_names/{sha256(trimmedName)}` で一意確保、`allow list: if false`・他人 `ownerUid` 非露出。
  - **Q3 = A**：重複検知時の例外変更モーダル（`#player-name-rename-modal`）でキャンセルした場合は **ログアウト（同期停止）** とする。
  - **Q4 = B**：ログイン中かつオフライン時は初回主人公名の設定ボタンを無効化し、「通信できる場所で名前を設定してください」と案内（ゲスト時は従来どおりローカル設定可）。
  - **Q5 = A**：既存ユーザーはリリース後の **ログイン先着順** で自動予約（レイジー移行）、2人目以降の衝突時に例外変更モーダルを起動。
  - **Q6 = B**：**`#33` と `#34` は同時リリース** とし、`firestore.rules` の設計・Firebase Console 手動公開を 1 回にまとめる。

---

## 2. 実装計画（Plan）— Step 2 (`plan-agent` / `tasklist-plan`)

> **統合リリース方針**：Task `#34` と Task `#33` は **1 つの PR で同時リリース** し、統合 `firestore.rules`（`users/{userId}/save/{docId}`・`rankings/{rankingKey}`・`player_names/{nameHash}`）を一括公開する。

### 変更対象ファイル
- **ファイル削除なし**（既存更新 10 件・同時リリース対象 `#33` の `js/ranking.js` 等と連携）
- **既存更新（アプリ本体）**：
  - `firestore.rules`（`#33`・`#34` 統合セキュリティルール。詳細は [`docs/tasks/33-global-cloud-ranking.md`](./33-global-cloud-ranking.md) 参照）
  - `js/storage.js`（`sanitizePlayerName()`・`validatePlayerName()`・`renamePlayerNameForDuplicate()` 追加、`setPlayerName()` 強化、`soundEnabled` / `theme` 端末ローカル専用維持）
  - `js/cloud-sync.js`（`hashPlayerName()`・`reservePlayerName()`・`finalizeSyncWithNameCheck()`［レイジー移行＋重複検知］・`manualPush()`・`manualPull()`・`onNameDuplicate` コールバック追加）
  - `js/app.js`（`⚙️ 同期設定` ボタン／`#cloud-sync-settings-modal` 制御、`#player-name-rename-modal` 制御［確定で再ロック＋`#33` ランキング名更新、キャンセルでログアウト］、ログイン中オフライン時の初回名前設定無効化＋`online`/`offline` 監視、注意文表示、`Escape` キー対応）
  - `index.html`（`#cloud-sync-controls` に `#cloud-sync-settings-btn` 追加、`#setup-player-name-bar` に注意喚起・エラー案内要素追加、`#cloud-conflict-modal` の **直後** に `#cloud-sync-settings-modal` と `#player-name-rename-modal` を配置）
  - `styles.css`（`#cloud-sync-settings-btn`［最小高さ 44px］、`#cloud-sync-settings-modal`、`#player-name-rename-modal`、名前注意喚起／エラー表示のスタイル）
  - `css/theme-dark.css`（上記新規 UI のダークモード配色：WCAG AA 4.5:1 以上）
  - `sw.js`（`node scripts/bump-sw.mjs` により `CACHE_NAME` を `eigo-quest-v29` → `eigo-quest-v30` へバンプ）
- **既存更新（回帰テスト常設化）**：
  - `test/check-static.mjs`（新規必須 DOM ID、統合 `firestore.rules` の `player_names` 制約検証を追加）
  - `test/test-unit.mjs`（`sanitizePlayerName` / `validatePlayerName` / `hashPlayerName` / `reservePlayerName` / レイジー移行 / 重複例外変更＋再ロック / `soundEnabled`・`theme` ローカル隔離の単体テスト追加）
  - `test/test-e2e.py`（モック注入による `#cloud-sync-settings-modal`・`#player-name-rename-modal`［変更＆キャンセル→ログアウト］・ログイン中オフライン無効化・ゲストオフライン設定・XSS・`Escape`・375/768/1280px・ライト/ダーク検証を追加）

### 詳細設計
- **ロジック・データ構造・`localStorage` / Firebase 互換性**：
  1. **主人公名の正規化・バリデーション・例外変更（`js/storage.js`）**：
     - `sanitizePlayerName(rawName)`：制御文字 `[\u0000-\u001F\u007F-\u009F]` およびゼロ幅・双方向制御文字 `[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u034F\u180E]` を除去し、**前後空白のみ除去（`.trim()`）** する。大文字/小文字・全角/半角・途中スペースは一切変換しない（例：`Ken` ≠ `ken` ≠ `Ｋｅｎ` ≠ `K e n`、`" Ken "` == `"Ken"`）。
     - `validatePlayerName(rawName)`：
       - 空文字（`reason: 'empty'`）、12 文字超（`name.length > 12 || Array.from(name).length > 12`、`reason: 'too_long'`）、予約名 `名もなき見習い`（`reason: 'reserved'`）、簡易 NG パターン（明らかな不適切語・メール形式 `@` 等の個人情報誤入力防止、`reason: 'ng_word'`）を拒否し、`{ ok: true, name }` または `{ ok: false, reason, message }` を返す。
     - `setPlayerName(rawName)`：既存のロック判定（`hasPlayerName()`）を維持しつつ `validatePlayerName(rawName)` で検証。
     - `renamePlayerNameForDuplicate(rawName, options)`：**主人公名ロックの唯一の例外 API**。`#player-name-rename-modal` の確定ハンドラ（`player_names/{newHash}` 予約成功後）からのみ呼び出し、`localStorage` とキャッシュを更新して即座にロック状態（`hasPlayerName() === true`）を維持する。`options?.suppressNotify` で直後の明示的 `pushNow()` との二重同期を防止。
     - 後方互換：`importCloudSnapshot(snapshot)` は既存データ互換（`test/test-unit.mjs:495`）のため `sanitizePlayerName(...).slice(0, 12)` で安全に取り込み、`soundEnabled` と `theme` は引き続きクラウド同期対象から完全除外する。
  2. **SHA-256 ハッシュ化 ＆ `player_names/{nameHash}` 予約（`js/cloud-sync.js`）**：
     - `hashPlayerName(trimmedName)`：Web Crypto API（`global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(trimmedName))`）で 64 文字小文字 hex を算出。Web Crypto 非対応時は `'web_crypto_unavailable'` エラーを返し、名前をロックせず案内する。
     - `reservePlayerName(trimmedName)`：
       - `nameRef = db.collection('player_names').doc(hash)`。
       - `db.runTransaction`（モックで未実装時は `nameRef.get()` → `nameRef.set()` へフォールバック）で `tx.get(nameRef)` を実行：
         - 存在し読み取り成功 → Rules により本人所有が保証されているため `{ ok: true, status: 'owned', hash }`（レイジー移行・再ログインに冪等対応）。
         - 未存在 → `tx.set(nameRef, { ownerUid: currentUser.uid, createdAt: serverTimestamp() })` で新規予約し `{ ok: true, status: 'claimed', hash }`。
         - `permission-denied`（他人所有ドキュメントへの `get` 拒否または同時競合）→ 他人の `ownerUid` を一切取得せずに `{ ok: false, status: 'taken', hash }` を返す。
         - `navigator.onLine === false` または `unavailable` / `network` エラー → `{ ok: false, status: 'offline', hash }`。
  3. **同期フロー・レイジー移行・重複時リネームモーダル（`js/cloud-sync.js`）**：
     - ログイン直後（クラウド空／自動適用）・競合解決（`useCloud`／`useLocal`）・手動読込（`manualPull`）のすべてを共通ゲート `finalizeSyncWithNameCheck(source, snapshotToApply)` 経由とする。
     - **既存ユニットテスト互換の注意点**：`test/test-unit.mjs:806-868` は同期 thenable モックを使い `playerName: null` で `init()` 直後に同期検証するため、`candidateName` が空の場合は `async/await` を挟まず従来の `.then()` チェーンで `pushNow()`／適用を完了させる。
     - `candidateName` が非空の場合は `reservePlayerName(candidateName)` を実行：
       - `ok: true`（`'owned'` / `'claimed'`）→ そのままレイジー移行完了。`rankingKey` を確保して同期有効化・必要時 `pushNow()`・`#33` ランキング更新。
       - `status: 'taken'` → `isSyncEnabled = false` のまま `callbacks.onNameDuplicate({ currentName, source, rename, cancel })` を発火：
         - `rename(newName)`：バリデーション → `reservePlayerName(newName)` → 成功時にクラウド適用（必要時）＋`Storage.renamePlayerNameForDuplicate(newName, { suppressNotify: true })` → `isSyncEnabled = true` → `await pushNow()` → `#33` `EigoRanking.publishOwnRanking()` → `onDataApplied('rename')`（旧 `nameHash` は他人所有のため削除しない）。
         - `cancel()`：`signOut()` を実行してクラウド同期を停止（Q3=A）。
     - 手動操作 API：`manualPush()`（デバウンスタイマー解除→`pushNow()`→名前ありなら `EigoRanking.publishOwnRanking()`）、`manualPull()`（最新 profile 取得→`finalizeSyncWithNameCheck('cloud', cloudData)`）。
  4. **統合 `firestore.rules`（`player_names/{nameHash}`）**：
     - `allow list: if false;`（全名ハッシュ一覧の列挙禁止）。
     - `allow get: if request.auth != null && (resource == null || resource.data.ownerUid == request.auth.uid);`（他人の `ownerUid` を絶対非露出）。
     - `allow create: if request.auth != null && nameHash.matches('^[0-9a-f]{64}$') && request.resource.data.keys().hasOnly(['ownerUid', 'createdAt']) && request.resource.data.keys().hasAll(['ownerUid', 'createdAt']) && request.resource.data.ownerUid == request.auth.uid && request.resource.data.createdAt == request.time;`
     - `allow update, delete: if false;`（なりすまし・名前占有攻撃防止）。
- **UI / レスポンシブ / アクセシビリティ / 音声**：
  - **`index.html` モーダル配置制約（重要）**：`test/check-static.mjs:469` が `id="help-modal"` から `id="cloud-conflict-modal"` の間をヘルプモーダル領域として抽出するため、**`#cloud-sync-settings-modal` と `#player-name-rename-modal` は必ず `#cloud-conflict-modal` の後ろに配置** する。
  - **街画面上部 `#cloud-sync-controls`**：ログイン中は `#cloud-sync-settings-btn`（`⚙️ 同期設定`、最小タップ領域 44px）を表示し、`#cloud-auth-btn` は `hidden` にする（ログアウト操作は `#cloud-sync-settings-modal` 内へ集約し、375px ヘッダーの折り返し崩れを防ぎつつ `#cloud-auth-btn` の DOM 存在チェック互換を維持）。未ログイン時は従来通り `#cloud-auth-btn`（`☁️ Googleログイン`）を表示し `#cloud-sync-settings-btn` は `hidden`。
  - **`#cloud-sync-settings-modal`**（`role="dialog" aria-modal="true"`, `Esc` で閉じる）：
    - 同期状態・対象一覧：「自動クラウド同期：ON（常時）」「みんなの順位（ランキング）：参加中（強制）※名前未設定時は名前設定後に参加」「端末ローカル専用：効果音 ON/OFF・ダークモード」。
    - 操作ボタン（すべて 44px 以上）：`今すぐクラウドへ保存`・`クラウドから最新を読み込む`・`ログアウト（クラウド同期を終了）`＋実行結果フィードバック表示（`aria-live="polite"`）。
  - **`#player-name-rename-modal`**（`role="dialog" aria-modal="true"`, `Esc` はキャンセル＝ログアウト）：
    - 重複した現在の名前を `textContent` で表示し、注意文（「ランキングに表示されます。本名・学校名・連絡先は入力しないでください」「変更後は再びロックされます」）と 12 文字入力欄（`font-size: max(1rem, 16px)`）・エラー表示（`role="alert"`）・`この名前で決定して同期する`・`キャンセル（ログアウト）` ボタンを配置。
  - **初回主人公名フォーム（`#player-name-setup-form`）**：
    - 注意文（「ランキングに表示されます。本名・学校名・連絡先は入力しないでください」「一度設定すると変更できません（クラウド同期時に重複していた場合のみ変更可）」）を常時表示（ゲスト時は「ログイン時に重複していた場合は変更が必要」の補足も表示）。
    - ログイン中かつオフライン（`!navigator.onLine || syncState.status === 'offline'`）時は `#player-name-save-btn` を `disabled` にし、「通信できる場所で名前を設定してください」と案内（`online`/`offline` イベントで即時連動）。
    - ログイン中かつオンライン時は確認ダイアログ後に `reservePlayerName()` を非同期実行し、重複・エラー時は名前をロックせずインラインエラーを表示。
  - 音声・TTS への影響なし。ライト／ダーク両モード・375/768/1280px で横スクロールなし・コントラスト 4.5:1 以上。
- **`sw.js` キャッシュ更新方針**：
  - `#33` と一括で `node scripts/bump-sw.mjs` を実行し、`CACHE_NAME` を `eigo-quest-v29` → `eigo-quest-v30` へバンプする。

### 実装ステップ
1. `firestore.rules` に `#33`・`#34` 統合ルールを記述する。
2. `js/storage.js` に `sanitizePlayerName` / `validatePlayerName` / `renamePlayerNameForDuplicate` と `rankingKey` 管理を実装する。
3. `js/cloud-sync.js` に `hashPlayerName` / `reservePlayerName` / `finalizeSyncWithNameCheck` / `manualPush` / `manualPull` / `onNameDuplicate` を実装する（既存同期 thenable テスト互換を維持）。
4. `index.html`・`styles.css`・`css/theme-dark.css` に `#cloud-sync-settings-btn`・`#cloud-sync-settings-modal`・`#player-name-rename-modal`（`#cloud-conflict-modal` の後ろ）・名前注意喚起／エラー領域を追加する。
5. `js/app.js` に同期設定モーダル・重複リネームモーダル・オフライン初回名前設定無効化・`online`/`offline` 監視・`Escape` ハンドラ・`#33` ランキング連携を配線する。
6. `sw.js` を `node scripts/bump-sw.mjs` で更新する。
7. `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` に `#34` 回帰テストを追記し、`node test/check-all.mjs` 全 PASS を確認する。

### 検証計画
- **コードレビュー重点観点**：
  - `trim()` のみで大小文字・全半角・途中スペースを潰していないこと、制御文字・ゼロ幅文字が除去されること。
  - `player_names` で `allow list: if false`・他人 `ownerUid` 非露出・予約失敗時に名前がロックされないこと。
  - `#cloud-sync-settings-modal` と `#player-name-rename-modal` が `#cloud-conflict-modal` より後ろに配置されていること。
  - `soundEnabled` と `theme` が手動保存／手動読込を含めクラウド同期へ絶対に混入しないこと。
  - 例外変更キャンセル時に確実にログアウトされ、変更確定時に即座に再ロック＋`rankings/{rankingKey}.playerName` が更新されること。
- **静的・構文チェック（`node test/check-static.mjs`）**：
  - 新規必須 DOM ID（`cloud-sync-settings-btn`, `cloud-sync-settings-modal`, `player-name-rename-modal` 等）の存在・重複なし、ヘルプモーダルレア度チェック維持、`firestore.rules` に `player_names/{nameHash}`・`allow list: if false`・`^[0-9a-f]{64}$`・`allow update, delete: if false` が含まれること。
- **ロジック単体検証（`node test/test-unit.mjs`）**：
  - `validatePlayerName`：前後 ASCII/全角スペース除去、`"Ken"` / `"ken"` / `"Ｋｅｎ"` / `"K e n"` の別ハッシュ化、制御文字・ゼロ幅文字除去、12 文字境界、`名もなき見習い`／NG ワード拒否。
  - `reservePlayerName`：`claimed` / `owned` / `taken`（`permission-denied`） / `offline` / Web Crypto 不在。
  - レイジー移行（初回ログイン自動予約）、衝突時の `onNameDuplicate` 発火→変更成功→再ロック／キャンセル→ログアウト、`manualPush` / `manualPull`、`soundEnabled`・`theme` ローカル維持。
  - 既存の `EigoCloudSync` フル上書き＆旧クラウド互換テストが引き続き PASS すること。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：
  - モック注入により `#cloud-sync-settings-modal` 開閉・手動保存/読込/ログアウト表示・`Esc` 閉じを確認。
  - `#player-name-rename-modal` の重複エラー→有効名変更→再ロック表示、およびキャンセル（または `Esc`）→ログアウトを確認。
  - ログイン中オフライン時の `#player-name-save-btn` 無効化＋案内文、ゲストオフライン時の設定可＋注意文を確認。
  - 375px / 768px / 1280px で横スクロール 0、タップ領域 44px 以上、ライト／ダーク両モードで WCAG AA 4.5:1 以上。
- **セキュリティテスト（XSS・異常データ・通信）**：
  - `<script>alert(1)</script>` や `<img src=x onerror=alert(1)>` を名前入力・リネームモーダルへ投入しても実行されずテキスト表示されること。
  - `localStorage` に制御文字・長大文字列が入っても安全にサニタイズされること。
  - 許可ホスト以外への外部送信がないこと。
- **回帰テスト追記（`scripts/` 該当時のみ）**：
  - 常設の `test/check-static.mjs`・`test/test-unit.mjs`・`test/test-e2e.py` へ回帰テストを追記する（新規 `scripts/` は不要）。

### 設計セルフレビュー ＆ 仕様検収メモ
- [x] Step 1 仕様に曖昧さ・矛盾がないか
- [x] 変更範囲がプロジェクト内に収まっているか（無承認削除なし）
- [x] ゼロビルド静的PWA・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` / Firebase 互換性・異常値フォールバック・XSS対策が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全観点が網羅されているか
- **検収メモ・人へ確認した論点**：
  - Step 1 仕様（Q1〜Q6・`#33` 同時リリース）に矛盾・曖昧さなし。
  - 検収で補強した点：①`test/check-static.mjs:469` 保護のため新規 2 モーダルを `#cloud-conflict-modal` の後ろへ配置、②既存同期 thenable 単体テスト（`test/test-unit.mjs:806-868`）互換のため名前未設定時は `.then()` チェーンを維持、③UTF-16 `length <= 12` と Firestore Rules `string.size() <= 12` の両立、④`#33` との統合 `firestore.rules` 設計と `rankingKey` 保持、⑤自動停止条件 6 項目すべて PASS。
  - **マージ後の手動必須作業**：PR マージ後、Firebase Console（Cloud Firestore → ルール）へ更新版 `firestore.rules` を公開（Publish）する必要がある旨を最終報告に明記する（未公開のままだと `player_names` 読み取りがすべて `permission-denied` となり重複扱いになるため必須）。

---

## 3. 品質保証結果（Code Review ＆ Test）— Step 4 (`qa-agent` / `tasklist-test`)
### コードレビュー記録（Step 4 入口）
- **独立検証体制（Wave 1 → Wave 2）**：
  - **Iteration 1 指摘**：①`onConflict -> useLocal` 選択時に既存クラウド `rankingKey` を引き継がず後続更新が `PERMISSION_DENIED` となる不具合（Critical）、②ログイン中オフライン→オンライン復帰後に `#player-name-save-btn` が無効のまま固着する不具合（Major）、③`firestore.rules` の `ranking_owners/{rankingKey}` 欠如による他者ランキング乗っ取り経路（Critical）、④外部 `onAuthStateChanged(null)` でのローカル `rankingKey` 未消去（Low）、⑤`test/test-e2e.py` の `#34` テストにおける `EigoCloudSync.init` 上書き等の自己証明違反（Forensic Audit INTEGRITY VIOLATION）。
  - **Iteration 2 差し戻し修正＆再検証結果**：
    - `js/cloud-sync.js`：`onConflict -> useLocal` で有効な `cloudData.rankingKey` を復元してから同期確定するよう修正、`handleOnline()` で `'offline'` → `'synced'` 復帰＋`unsubscribeOnline()` で再 `init()` 時のリスナーリークを防止、`onAuthStateChanged(null)` でも `clearRankingKey()` 実行、`ensureProfileSynced()` で `claimRankingKeyOwner()` を冪等実行。
    - `js/app.js`：`isCloudOffline(syncState)` ヘルパーへ 3 箇所のオフライン判定を集約。
    - `test/test-e2e.py`：`test_task34_cloud_sync_settings_and_unique_name` を隔離 `browser.new_context()`＋Firebase CDN スタブ＋事前 `window.firebase` モック注入へ全面刷新し、本番ハンドラ（`#cloud-sync-settings-modal`・実 `set_offline(True/False)` 復帰・実 `onNameDuplicate` → `#player-name-rename-modal`・キャンセル→ログアウト）を直接検証。
    - **Wave 2 最終判定**：**2 Reviewers APPROVE / 2 Challengers APPROVE（`#33` 8/8 probes PASS、`#34` 22/22 probes PASS）/ Forensic Auditor CLEAN（違反 0 件）**。未解決 Critical / Major 0 件（未採用 Minor 1 件のみ：`firestore.rules:80` のコメント番号重複 `// 3.` は非機能のため保留）。
- 人へ判断を仰いだ論点：なし（全件 Step 1 承認仕様および安全基準に沿って解決）。

### 実施項目・コマンド・結果
- **SW 整合チェック（`node scripts/bump-sw.mjs --check`）**：**PASS**（`eigo-quest-v30`、22/22 `PRECACHE_ASSETS` 確認）。
- **静的・構文チェック（`node test/check-static.mjs`）**：**35 PASS / 0 FAIL**（新規 DOM ID、モーダル配置順序、`firestore.rules` の `player_names`・`allow list: if false`・`^[0-9a-f]{64}$`・`ranking_owners` 等）。
- **ロジック単体検証（`node test/test-unit.mjs`）**：**42 PASS / 0 FAIL**（`trim()` のみ正規化・大小文字/全半角/途中スペース別ハッシュ・制御/ゼロ幅文字除去、`reservePlayerName`、レイジー移行、重複例外変更＋再ロック、キャンセル→ログアウト、`soundEnabled`/`theme` ローカル隔離、`onConflict -> useLocal` 4 ケース、オフライン→オンライン復帰＆リスナーリーク防止）。
- **ブラウザ・レスポンシブ確認（`python3 test/test-e2e.py`）**：**26 PASS / 0 FAIL**（`pageerror` 0 件・許可外通信 0 件。ゲスト UI・予約名拒否、`⚙️ 同期設定` モーダル開閉/手動保存/手動読込/`Escape`・44px 以上・375/768/1280px、実オフライン無効化→オンライン復帰、重複リネーム XSS/重複拒否/変更後再ロック/キャンセル→ログアウト）。
- **セキュリティテスト**：`<img src=x>` XSS 注入でテキスト安全表示（`imgCount == 0`）、`player_names` 一覧列挙禁止・他人 `ownerUid` 非露出、`soundEnabled`/`theme` のクラウド非送信を確認。

### 不具合・再発防止メモ（PDCA・`rule-agent` 連携／該当時のみ）
- Iteration 1 で検出した E2E の自己証明モック・`useLocal` の `rankingKey` 不整合・オフライン復帰固着をすべて修正し、`test/test-unit.mjs`・`test/test-e2e.py` に恒久回帰テストを常設化済み。

---

## 4. 変更サマリー（Walkthrough）— Step 5 (進行役 / `tasklist-pr`)
- **変更ファイル（Task `#33`・`#34` 同時リリース計 18 ファイル）**：
  - `firestore.rules`, `js/storage.js`, `js/cloud-sync.js`, `js/ranking.js`, `js/battle-record-ui.js`, `js/app.js`
  - `index.html`, `styles.css`, `css/battle-record.css`, `css/theme-dark.css`, `sw.js`（`eigo-quest-v30`）
  - `test/check-static.mjs`, `test/test-unit.mjs`, `test/test-e2e.py`
  - `TaskList.md`, `.agent/rules/eigo-quest-spec.md`, `docs/tasks/33-global-cloud-ranking.md`, `docs/tasks/34-cloud-sync-settings-and-unique-name.md`
- **PR URL**: https://github.com/ssmomonga/eigo-quest/pull/43
- **備考（マージ後必須の手動作業）**：
  - **【必須】Firebase Console での `firestore.rules` 手動公開（Publish）**：GitHub の `main` マージだけでは Firestore ルールは本番反映されません（未公開のままだと `player_names` および `ranking_owners` の操作が `permission-denied` となり重複扱い・ランキング更新不可になります）。マージ後、Firebase Console（Cloud Firestore → ルール）へ最新 `firestore.rules` をコピー＆ペーストして **公開（Publish）** してください。
