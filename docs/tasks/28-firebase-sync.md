# Task #28: データをFirebaseに保存する（Googleログイン＆Firestore同期）

- **ステータス**: `【仕様検討済み】`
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
（Step 2 で記入）

---

## 3. 試験結果（Test）— Step 4 (`tasklist-test`)
（Step 4 で記入）

---

## 4. 変更サマリー（Walkthrough）— Step 5 (`tasklist-pr`)
（Step 5 で記入）
