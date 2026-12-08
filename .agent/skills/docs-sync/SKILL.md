---
name: docs-sync
description: Eigo Quest の Markdown ドキュメント（.agent/rules/*.md、.agent/skills/*/SKILL.md、TaskList.md、docs/tasks/*.md、README.md 等）を GitHub と双方向同期するスキル。GitHub 側が進んでいれば Pull し、ローカル側が進んでいれば安全性チェックのうえブランチ Push・PR 作成・main マージまで行う。
---

# Eigo Quest — ドキュメント GitHub 同期スキル (`docs-sync`)

プログラム実装を伴わない Markdown ドキュメント類（`.agent/rules/`、`.agent/skills/`、`TaskList.md`、`docs/tasks/*.md`、`README.md` 等）を GitHub（`origin/main`）と安全に同期するための手順です。

## 引数の扱い
- **引数なし**（デフォルト）：
  - GitHub とローカルの状態を比較し、必要に応じて Pull、または Push（PR 作成 → `main` マージ → ブランチ整理）まで実行する。
- **`pr-only`（または「PR作成まで」の指定あり）**：
  - Push が必要な場合、PR 作成までで停止し、ユーザーの確認・承認後にマージする。

## 手順

1. **アプリコード混在ガード（必須）**
   - `git status -s` および（必要なら `git fetch origin` 後に）`git diff --name-only origin/main..HEAD` を確認する。
   - 未コミットまたは未プッシュの変更にアプリ本体コード（`index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `data/*.js`, `js/*.js`, `icons/*`, `images/*` 等）が混在している場合は、**未試験コードの本番混入を防ぐため勝手にマージしない**。
     - 混在時はユーザーへ「① ドキュメント変更コミットだけを `origin/main` ベースの新ブランチへ切り出して反映するか、② アプリ実装の試験（`tasklist-test`）後にまとめて反映するか」を確認する。

2. **Review Changes ＆ 未コミット変更のコミット**
   - 秘密情報（API キー・トークン・個人パス等）・不要ファイル・無承認の削除がないか確認する。
   - `.agent/skills/` 配下に新規・変更がある場合は、Antigravity のスキル登録（`save_skill` / `delete_skill`）と同期されていることを確認する。
   - `TaskList.md` および `docs/tasks/*.md` に変更がある場合は、相互のリンク・ステータス表記に矛盾がないことを確認する。
   - 未コミットのドキュメント変更（`.md` 等）がある場合は、適切なコミットメッセージでコミットする。

3. **GitHub（`origin/main`）との差分判定**
   - `git fetch origin` を実行し、`git rev-list --left-right --count HEAD...origin/main` で先行コミット数（`ahead`）と遅延コミット数（`behind`）を確認する。

4. **状態に応じた同期の実行**
   - **A. 一致している場合（`ahead == 0` かつ `behind == 0`）**：
     - 「ローカルと GitHub（`origin/main`）はすでに一致しています」と報告して終了する。
   - **B. GitHub 側のみ進んでいる場合（`ahead == 0` かつ `behind > 0`）**：
     - `git pull --ff-only origin main` を実行し、ローカル `main` を最新化する。
   - **C. 双方に進んでいる場合（`ahead > 0` かつ `behind > 0`）**：
     - まず `git pull --rebase origin main` で GitHub 側の最新変更を取り込む。
     - **コンフリクトが発生した場合**：独断で解消・上書きせず作業を停止し、**①コンフリクトしたファイルと差分内容を表示 → ②対応方針（解消案）を提案 → ③ユーザーの承認を得てから** 解消・続行する。
     - 取り込み後、下記の **D（ローカル側が進んでいる場合）** へ進む。
   - **D. ローカル側が進んでいる場合（`ahead > 0` かつ `behind == 0`）**：
     - `main` 直接プッシュは HTTP 403 制限があるため、用途が分かるフィーチャーブランチ（例：`docs/sync-docs`）を作成し、`git push -u origin <branch>` でプッシュする。
     - `gh pr create --base main --head <branch>` で変更概要・確認結果（アプリ本体コードへの影響なし）を記載した PR を作成する。
     - `pr-only` 指定がなければ、`gh pr view <PR番号> --json state,mergeable` でコンフリクトなしを確認後、`gh pr merge <PR番号> --merge --delete-branch` を実行する（`CONFLICTING` の場合は独断で解消せず、コンフリクト内容を表示・対応案を提案してユーザー承認を得る）。
     - `git checkout main && git pull origin main` でローカル `main` を同期し、一時ブランチが削除されていることを確認する。

5. **完了報告 ＆ 人へのチェック提案**
   - 実施した同期内容（Pull したコミット、または作成した PR リンク・マージコミット・同期結果）を簡潔に報告する。
   - PR を作成・マージした場合は、ユーザーへ **GitHub PR 画面（Files changed）で意図しない差分がないか** の確認を提案する。
