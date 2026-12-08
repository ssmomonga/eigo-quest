# Task #28: データをFirebaseに保存する（Googleログイン＆Firestore同期）

- **ステータス**: `【リリース済み】`
- **関連 TaskList**: [`TaskList.md`](../../TaskList.md)

---

## 1. 仕様（Spec）— Step 1 (`tasklist-spec`)
### 目的・挙動
- 現在ブラウザ内（`localStorage`）のみに保存している学習・戦績データを、Firebase（Authentication + Cloud Firestore）へ保存・同期できるようにする。
- スマホ・タブレット・PC などの複数端末間でのデータ引き継ぎや、ブラウザデータ消去時の資産保護を実現する。

### 保存先と対象データ
- **Firebase（Cloud Firestore）に保存・同期するデータ（7種＋オートセーブ）**：
  1. 主人公の名前（`playerName`）
  2. 累計経験値（`exp`）
  3. 現在の体力（`hp`）
  4. 所持アイテムと個数（`items`）
  5. 学習履歴：過去10回の正誤（`history`）
  6. 問題ごとのフラグ：ON/OFF（`flags`）
  7. 出題設定：Unit・パターン・解答形式（`settings` のうち効果音ON/OFF以外）
  8. ダンジョン攻略中のオートセーブ（`autosave`）
- **端末ローカル（`localStorage`）のみに残すデータ**：
  - **効果音 ON/OFF**（端末ごとに音量・ミュートを切り替えられるようにする）
- **ローカルキャッシュ併用**：高速起動・オフライン耐性のため、全データは引き続き `localStorage` にもミラー保存する。

### 認証・UI・プライバシー
- **認証方式**：Firebase Authentication の **Google ログイン**（`GoogleAuthProvider`）
- **ゲストモード維持**：未ログインでもこれまで通り `localStorage` のみでそのまま遊べる。
- **UI**：設定画面上部に **「☁️ クラウド同期（Googleログイン）」** UI（ログイン／同期状態表示／ログアウト）を配置する。
- **プライバシー・セキュリティ**：
  - Google アカウントの本名・メールアドレス・プロフィール画像等の個人情報は Firestore へ保存しない（ゲームデータのみ保存）。
  - Firestore セキュリティルールで **ログイン中の本人（`request.auth != null && request.auth.uid == userId`）のみ読み書き可能** に制限する。

### エッジケース・制約
- **初回ログイン時（クラウドにデータなし）**：現在の端末の `localStorage` データを自動で Firebase へアップロード移行する。
- **別端末ログイン時（クラウドにデータあり）**：
  - 端末側が初期状態（未進捗）の場合はクラウドデータを自動で読み込む。
  - 端末側にも進捗がある場合は確認ダイアログで **「クラウドのデータを使う」／「この端末のデータで上書きする」** を選択させ、意図しないデータ消失を防ぐ。
- **オフライン・通信エラー時**：`localStorage` 保存は即時完了させ、クイズ進行を止めない。Firestore オフラインキャッシュによりオンライン復帰時に自動同期する。
- **同時プレイ競合（オートセーブ等）**：更新時刻（`updatedAt`）ベースの最新優先（Last-Write-Wins）。
- **リセット機能**：「成績をリセット」「戦績をリセット」実行時は、ログイン中なら `localStorage` と Firebase の両方をリセットする。
- **Firebase プロジェクト設定**：ユーザー側で Firebase Console 上のプロジェクト作成・Google認証＆Firestore有効化・承認済みドメイン設定・`firebaseConfig` 取得を行う前提とする。

---

## 2. 実装計画（Plan）— Step 2 (`tasklist-plan`)
### 対象タスク・依存関係
- **対象**：Task #28（データを Firebase に保存する）
- **前提**：Step 1 確定仕様および改定済みルール（`.agent/rules/coding-and-ui-rules.md` / `.agent/rules/data-and-security-rules.md`）に準拠。
- **ユーザー側事前準備（実環境動作確認時）**：Firebase Console でのプロジェクト作成・Google 認証有効化・承認済みドメイン追加（`ssmomonga.github.io`）・Cloud Firestore 作成＆セキュリティルール設定・`firebaseConfig` 取得。
  - ※`firebaseConfig` 未設定の状態でもアプリはゲストモード（`localStorage` のみ）で正常動作し、自動テスト（モック同期含む）も完結できる設計とする。

### 変更対象ファイル一覧
- **新規作成**：
  - `js/firebase-config.js`：Firebase Web アプリ公開設定（`window.EIGO_FIREBASE_CONFIG`）の配置ファイル（未設定時は空オブジェクトで安全に無効化）
  - `js/cloud-sync.js`：Firebase Auth（Google ログイン）＋ Cloud Firestore 同期・競合解決・デバウンス保存・オフライン永続化モジュール（`window.EigoCloudSync`）
  - `firestore.rules`：Firebase Console へそのまま貼り付けられる Firestore セキュリティルール定義（本人 UID 限定アクセス）
- **既存ファイル更新**：
  - `index.html`：Firebase 公式 compat SDK（`app` / `auth` / `firestore`）読み込み、設定画面上部のクラウド同期ボタン・状態バッジ、競合解決モーダル（`#cloud-conflict-modal`）、フッター文言更新
  - `styles.css`：クラウド同期ボタン・ステータス表示・競合選択モーダルのスタイル（既存 CSS 変数活用・モバイル44pxタップ領域・横スクロール防止）
  - `js/storage.js`：変更通知フック（`onChange` / `notifyChange`）、`exportCloudSnapshot()`（効果音ON/OFF除外）、`importCloudSnapshot(snapshot)`（型・範囲・XSS検証＋端末の `soundEnabled` 保持）、`hasLocalProgress()` 追加
  - `js/app.js`：`EigoCloudSync` の初期化・ログイン／ログアウト UI ハンドラ・クラウド適用後の画面再描画・競合解決モーダル連携
  - `sw.js`：`CACHE_NAME` を `'eigo-quest-v20'` にバンプし、`./js/firebase-config.js`・`./js/cloud-sync.js` を `PRECACHE_ASSETS` に追加

> **ファイル削除予定**：なし（事前確認不要）

### 詳細設計

#### 1. Firestore データ構造（1ユーザー1ドキュメント集約）
- **コレクション／ドキュメントパス**：`users/{uid}/save/profile`
  - 1ドキュメントに集約することで、読み取り・書き込み回数を最小化（Spark 無料枠内で余裕をもって運用可能）し、データ全体の整合性を保つ。
- **保存フィールド**（Google の本名・メールアドレス・アイコン等の個人情報は**一切保存しない**）：
  ```json
  {
    "schemaVersion": 1,
    "playerName": "string | null",
    "exp": 0,
    "hp": 10,
    "items": { "delete_half": 0, "...": 0 },
    "history": { "u1_w1::word_ja": [true, false] },
    "flags": { "u1_w1::word_ja": true },
    "settings": {
      "studyMode": "normal",
      "selectedUnits": ["unit1"],
      "selectedPatterns": ["word_en_to_ja"],
      "answerFormats": ["choice"],
      "flagFilter": "all"
    },
    "autosave": null,
    "updatedAt": 1700000000000
  }
  ```
- **端末ローカル専用**：`settings.soundEnabled`（効果音 ON/OFF）は `exportCloudSnapshot()` で除外し、`importCloudSnapshot()` 時も現在の端末値を維持する。

#### 2. Firestore セキュリティルール（`firestore.rules`）
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/save/{docId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

#### 3. 同期・競合解決・オフライン・デバウンス設計
- **書き込みデバウンス（300ms）**：1問回答時に発生する `recordResult` + `addExp` + `applyDamage` + `saveAutosave` 等の連続変更を 1 回の `docRef.set(snapshot, { merge: true })` に集約する。
- **ログイン時のデータ統合フロー**：
  1. クラウドドキュメント（`users/{uid}/save/profile`）を取得。
  2. **クラウドが空**：現在の端末データを即座にアップロード（初回移行）。
  3. **クラウドにデータあり ＆ 端末側が初期状態**（主人公名未設定・EXP 0・履歴 0 件・オートセーブなし）：クラウドデータを自動適用して UI 再描画。
  4. **クラウドにも端末側にも進捗あり**：`#cloud-conflict-modal` を表示し、Lv・EXP・学習記録件数を比較表示したうえで **「☁️ クラウドのデータを使う（推奨）」／「📱 この端末のデータで上書きする」／「キャンセル（ログアウト）」** を選択させる。
- **オフライン耐性**：
  - `localStorage` への書き込みは常に同期・即時完了させるため、オフラインでもゲーム進行は一切止まらない。
  - Firestore 初期化時に `enablePersistence({ synchronizeTabs: true })` を `try/catch` で試行し、オンライン復帰時の自動同期を有効化する。
  - 通信エラー時はステータスバッジを「⚠️ オフライン保存中」へ静かに切り替え、アラート連発などで学習を妨げない。
- **リセット機能連動**：「成績をリセット」「戦績をリセット」実行時も `storage.js` の変更フック経由で自動的に Firestore へ反映される。
- **入力・復元バリデーション**：`importCloudSnapshot()` 内で全フィールド（`playerName` トリム＆12文字上限、`exp` ≥ 0、`hp` 0〜10、`items` 0〜3、`history` boolean配列最大10件、`flags` boolean、`settings` 許可値、`autosave` 構造）を厳格検証し、破損・改ざんデータでも安全に初期値へフォールバックする。

#### 4. UI / UX・レスポンシブ・アクセシビリティ
- 設定画面の `.setup-top-actions` に **「☁️ クラウド同期」** ボタン（未ログイン時：`☁️ ログイン`／ログイン時：`☁️ 同期済み`＋ログアウト確認）を配置。
- `firebaseConfig` 未設定時はボタンを非表示または「☁️ 未設定」の控えめ表示とし、ゲスト利用の邪魔をしない。
- モーダルには `role="dialog" aria-modal="true"` と `Esc` キー閉じる対応を実装し、すべてのボタンは最小高さ 44px・`touch-action: manipulation`・色だけに頼らないアイコン＋テキスト表現とする。
- **Artifact `eigo_quest.html` 同期方針**：スタンドアロン確認用 Artifact では外部 Firebase SDK へ接続せず、既存のゲストモード（`localStorage`）のまま安全に動作することを維持する。

#### 5. Firebase Console セットアップ手順（実機接続時にユーザー側で実施）
1. [Firebase Console](https://console.firebase.google.com/) でプロジェクトを作成（Google アナリティクスは **OFF** 推奨）。
2. 「プロジェクトの概要」→ ウェブアプリ（`</>`）を登録し、発行された `firebaseConfig` を `js/firebase-config.js` に貼り付け。
3. **Authentication** → Sign-in method で **Google** を有効化 →「設定」→「承認済みドメイン」に `ssmomonga.github.io` を追加。
4. **Cloud Firestore** → データベースを作成（本番環境モード、リージョン `asia-northeast1` 推奨）→「ルール」タブに `firestore.rules` の内容を貼り付けて公開。

### 実装ステップ（順序）
1. `firestore.rules` と `js/firebase-config.js` を作成
2. `js/storage.js` に変更通知フック・`exportCloudSnapshot()`・`importCloudSnapshot()`・`hasLocalProgress()` を追加
3. `js/cloud-sync.js` に Google ログイン・Firestore 同期・デバウンス・競合解決・オフライン対応を実装
4. `index.html`・`styles.css`・`js/app.js` に SDK 読み込み・同期ボタン UI・競合解決モーダル・再描画連携を実装
5. `sw.js` の `CACHE_NAME` を `'eigo-quest-v20'` にバンプし、新規 JS 2 ファイルを `PRECACHE_ASSETS` に追加

### 検証計画
- **静的・構文チェック**：全 JS（`js/firebase-config.js`, `js/cloud-sync.js`, `js/storage.js`, `js/app.js`, `sw.js` 等）に `node --check`、CSS 波括弧一致、`sw.js` の `PRECACHE_ASSETS` 全ファイル実在確認
- **ロジック単体検証（Node.js）**：
  - `exportCloudSnapshot()` が効果音 ON/OFF を除外し、他 7 種＋オートセーブを正しく出力すること
  - `importCloudSnapshot()` が端末の `soundEnabled` を上書きせず、異常値（負の EXP、範囲外 HP、長すぎる主人公名、不正型）を安全にサニタイズして復元すること
  - `hasLocalProgress()` の判定精度（初期状態 vs 進捗あり）
  - モック Firestore を使った「初回アップロード」「クラウド自動適用」「競合検出」「300ms デバウンス集約」「リセット同期」の動作検証
- **ブラウザ・レスポンシブ確認（Playwright）**：
  - ゲストモード（未設定／未ログイン）で従来通りの全フロー（設定→クイズ→ボス→結果→学習記録→ヘルプ）が 100% 動作し、エラー 0 件であること
  - 375 / 768 / 1280px で同期ボタン・競合モーダルのレイアウト崩れ・横スクロールがないこと
- **セキュリティテスト**：
  - XSS ペイロード入りクラウドスナップショット（`playerName` に `<script>alert(1)</script>` 等）をインポートしても実行されず無害文字列として描画されること
  - 破損 JSON・異常値耐性、未ログイン時に Firebase へのデータ送信が 0 件であること

### 設計セルフレビュー
- [x] 変更範囲がプロジェクト内に収まっているか（プロジェクト外のファイル変更なし）
- [x] ゼロビルド静的PWA・Firebase 公式 SDK 以外の外部依存ゼロ・IIFE＋`window.*`・`./` 相対パス統一を守っているか
- [x] `localStorage` の既存データ互換性・異常値フォールバック・個人情報非保存・XSS対策（`textContent` / `escapeHtml`）が考慮されているか
- [x] `.agent/rules/testing-rules.md` の全試験観点（静的／単体／ブラウザ／セキュリティ）が網羅されているか

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
### 実施項目・コマンド・結果
- **静的・構文チェック**：全 9 JS ファイル（`data/*.js`, `js/*.js`, `sw.js`）`node --check` エラー 0 件、CSS 波括弧一致（523組）、`sw.js` `PRECACHE_ASSETS` 全 17 ファイル実在 **PASS**
- **ロジック単体検証（Node.js / `scratch/test_firebase_sync.js`）**：
  - `exportCloudSnapshot()` による `soundEnabled` 除外および 7 種＋オートセーブ出力、`soundEnabled` のみ変更時の通知抑制 **PASS**
  - `importCloudSnapshot()` による端末 `soundEnabled` 保持および異常値（負の EXP、HP 999、12文字超主人公名、不正アイテム・超過履歴）の安全サニタイズ **PASS**
  - モック Firebase Auth + Firestore による「初回ログイン自動アップロード」「連続 5 更新の 300ms デバウンス集約」「戦績リセット同期」「別端末ログイン時のクラウド自動適用」「双方進捗あり時の競合検出＆選択解決」 **PASS**
- **ブラウザ・レスポンシブ確認（Playwright / `scratch/test_firebase_e2e.py`）**：
  - オフライン／Firebase CDN 遮断環境でゲストモードがエラー 0 件・ローカル 404 0 件で動作（設定→ヘルプモーダル→クイズ画面） **PASS**
  - 375 / 768 / 1280px で横スクロールなし、モック SDK 注入時のクラウド同期ボタン・競合モーダルのレイアウト崩れなし **PASS**
- **セキュリティテスト**：
  - 破損 `localStorage`（`NaN` / 壊れた JSON）からの安全リカバリ **PASS**
  - XSS ペイロード入りクラウドデータ（`playerName: "<img src=x onerror=window.__xss=1>"`）をインポート・描画してもスクリプト不発＆12文字トリム無害表示 **PASS**
  - 未ログイン時の Firebase データ送信 0 件 **PASS**

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
- **Firebase 認証＆Firestore 同期（`js/firebase-config.js`, `js/cloud-sync.js`, `firestore.rules`）**：Google ログイン（ポップアップ＋モバイル向けリダイレクトフォールバック）と `users/{uid}/save/profile` への 300ms デバウンス自動同期、オフライン永続化、本人 UID 限定セキュリティルールを実装。Google の本名・メールアドレス等の個人情報は保存しない。
- **ストレージ拡張（`js/storage.js`）**：変更通知フック（`onChange`）、`exportCloudSnapshot()`（効果音 ON/OFF 除外）、`importCloudSnapshot()`（型/範囲/XSS サニタイズ＋端末 `soundEnabled` 保持）、`hasLocalProgress()`、`summarizeSnapshot()` を追加。
- **UI・競合解決モーダル（`index.html`, `styles.css`, `js/app.js`）**：設定画面上部にクラウド同期状態バッジ＆Google ログイン／ログアウトボタンを配置。クラウド・端末双方に異なる進捗がある場合は比較モーダル（`#cloud-conflict-modal`）で選択可能にし、未ログイン時はゲストモードを維持。
- **PWA キャッシュ更新（`sw.js`）**：`CACHE_NAME` を `'eigo-quest-v20'` にバンプし、`./js/firebase-config.js`・`./js/cloud-sync.js` を `PRECACHE_ASSETS` に追加。
- **試験結果**：静的チェック・Node.js 単体テスト・Playwright ブラウザ＆レスポンシブ＆XSS/異常データセキュリティテストすべて合格。

