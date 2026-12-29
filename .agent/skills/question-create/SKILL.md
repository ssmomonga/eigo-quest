---
name: question-create
description: Eigo Quest の教科書画像・テキストからルール準拠の問題JSON（data/questions/j{1,2,3}/*.json）を作成・並行処理・バリデーションするスキル。ユーザーが「問題を作って」「教科書から問題JSONを作成」「question-create」と依頼したときに使用する。
---

# Eigo Quest — 問題データ作成スキル (`question-create`)

教科書画像やテキストをもとに、規約準拠の問題 JSON（`data/questions/j{1,2,3}/<UNIT>.json`）を安全・高精度に作成・検証する手順です。

## 必読ルール
作業開始前に必ず以下を読み込むこと：
- `.agent/rules/question-authoring-rules.md`
- `.agent/rules/data-and-security-rules.md`

## 手順

1. **対象単元・元画像の確認**
   - 対象学年（`j1`〜`j3`）・単元コード（`GR`, `P01`〜`P10`, `WM` 等）と既存 JSON の有無・最大通番を確認する。
   - 元データが Google ドライブにある場合は **読み取り専用（`gdrive readonly`）のみ** を使用する（編集・削除・アップロード禁止）。
   - API レートリミット発生時はバックオフ付きリトライで取得する。
   - ダウンロードした教科書画像は **リポジトリ外の一時領域（`scratch/`）のみ** に保存する。

2. **境界重複ページ・手書き個人情報の除外**
   - 単元境界で重複撮影したページを確認し、二重問題化を防ぐ。
   - 画像内の手書き生徒名・出席番号・学校名などの個人情報は必ず除外し、問題・解説・ログに一切含めない。

3. **共通ビルダー経由で JSON 生成・難易度付与**
   - `question-authoring-rules.md` の必須10キー（`enabled`・`difficulty` 含む：新規問題は `"enabled": true` で作成し、削除は物理削除せず `"enabled": false` で管理）・ID体系（パターン間通番揃え・削除ID非再利用）・9種パターンコード・日本語自然さ基準に従って生成する。
   - 複数単元をまとめて作成する場合は、`question-maker` サブエージェントへ単元ごとに分割して並行作成させる（出力前に既存ファイルと ID 衝突しないことを確認する）。
   - 共通ビルダーを用いて `choices` の固定4択・`alts`（短縮形・表記ゆれ）・簡潔な `note` を整えて `data/questions/j{1,2,3}/<UNIT>.json` へ書き出し、`node scripts/questions-cli.mjs init-difficulty --grade <j1|j2|j3>` で未付与の `difficulty`（`1 | 2 | 3`）を付与する（必要に応じて個別調整）。

4. **総合バリデーション**
   - `node scripts/questions-cli.mjs validate --grade <j1|j2|j3>` を実行し、全対象ファイルに対して以下を自動検証してエラー 0 件を確認する：
     - JSON 構文・必須10キー・各キーの型（`typeof enabled === 'boolean'`・`difficulty` が整数 `1 | 2 | 3` であることを含む）
     - ID 正規表現・`type` とパターンコードの整合・`unit` とファイル名の一致
     - ファイル横断の ID 一意性
     - 選択式：`choices` が4件ユニークかつ `answer` を含む
     - 入力式：`choices` が空配列（`[]`）
     - 同一ファイル内の `(type, question)` 重複なし
   - 日本語の自然さ（直訳・機械訳・意味の通らないダミーの有無）と文法構造の整合を目視確認する。

5. **混入チェック・結果報告**
   - `git status` を実行し、教科書画像や一時ファイルがリポジトリへ混入していないことを確認する。
   - 作成した単元ごとの件数一覧（パターン別内訳）とバリデーション結果を簡潔に報告する。
