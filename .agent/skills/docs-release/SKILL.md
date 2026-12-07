---
name: docs-release
description: Eigo Quest のプログラム実装以外のドキュメント・リソース（.agent/rules/*.md、.agent/skills/*/SKILL.md、TaskList.md、README.md 等）の変更を安全に GitHub へプッシュ・PR作成・mainマージするスキル。アプリ本体コードの変更が混在していないかを自動検証したうえで反映する。
---

# Eigo Quest — ルール・スキル・ドキュメント反映スキル (`docs-release`)

プログラム実装を伴わないリソース（`.agent/rules/`、`.agent/skills/`、`TaskList.md`、`README.md` などの Markdown／設定ドキュメント）の変更を、安全チェックのうえ GitHub へ PR 作成〜`main` マージまで行う手順です。

## 引数の扱い
- **引数なし**（デフォルト）：
  - 未コミット・未プッシュのドキュメント系変更をすべて対象とし、PR 作成 → `main` マージ → ブランチ整理まで実行する。
- **`pr-only`（または「PR作成まで」の指定あり）**：
  - PR 作成までで停止し、ユーザーの確認・承認後にマージする。

## 手順

1. **変更対象の安全性チェック（アプリコード混在ガード・必須）**
   - `git status -s` および `git diff --name-only origin/main..HEAD` を確認する。
   - 対象外のファイル（アプリ本体コード：`index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `data/*.js`, `js/*.js`, `icons/*` 等）の変更が混在している場合は、**未試験コードの本番混入を防ぐため勝手にマージしない**。
     - 混在時はユーザーへ「① ドキュメント変更コミットだけを `origin/main` ベースの新ブランチへ cherry-pick して反映するか、② アプリ実装の試験（`tasklist-test`）後にまとめて反映するか」を確認する。
   - 変更が 0 件の場合はその旨を報告して終了する。

2. **Review Changes ＆ 同期チェック**
   - 秘密情報（API キー・トークン・個人パス等）・不要ファイル・無承認の削除がないか確認する。
   - `.agent/skills/` 配下に新規・変更がある場合は、Antigravity のスキル登録（`save_skill`）と同期されていることを確認する。
   - `TaskList.md` および `docs/tasks/*.md` に変更がある場合は、相互のリンク・ステータス表記に矛盾がないことを確認する。
   - 未コミットのドキュメント変更があれば適切なコミットメッセージでコミットする。

3. **フィーチャーブランチへプッシュ ＆ Pull Request 作成**
   - `main` 直接プッシュは HTTP 403 制限があるため、用途が分かるブランチ（例：`docs/update-rules-and-skills`）を作成し、`git push -u origin <branch>` でプッシュする。
   - `gh pr create --base main --head <branch>` で変更概要・確認結果（アプリ本体コードへの影響なし）を記載した PR を作成する。

4. **Pull Request マージ ＆ ブランチ整理**（`pr-only` 指定時はスキップ）
   - `gh pr view <PR番号> --json state,mergeable` でコンフリクトなしを確認後、`gh pr merge <PR番号> --merge --delete-branch` を実行する。
   - `git checkout main && git pull origin main` でローカル `main` を同期し、一時ブランチが削除されていることを確認する。

5. **完了報告 ＆ 人へのチェック提案**
   - PR リンク・マージコミット・同期結果を簡潔に報告し、ユーザーへ **GitHub PR 画面（Files changed）で意図しない差分がないか** の確認を提案する。
