---
name: github-sync
description: Eigo Quest リポジトリ全体および Antigravity カスタムスキル登録を GitHub（origin/main）と安全に双方向同期するスキル。GitHub 側の最新コミット（コード・テスト・スクリプト・ドキュメント・スキル）を Pull してスキル登録まで最新化し、ローカル側の非アプリ変更は安全性チェックのうえブランチ Push・PR 作成・main マージまで行う（アプリ本体コードの未試験自動マージは防止）。ユーザーが「GitHubと同期して」「最新を取り込んで」「github-sync」と依頼したときに使用する。
---

# Eigo Quest — GitHub 同期スキル (`github-sync`)

ローカルの Git リポジトリおよび Antigravity のカスタムスキル登録（`save_skill`）を、GitHub（`origin/main`）と安全に同期するための手順です。

## 引数の扱い（任意）
- **引数なし**（デフォルト）：
  - GitHub（`origin/main`）とローカルの状態を比較し、必要に応じて Pull・スキル同期、または非アプリ変更の Push（PR 作成 → `main` マージ → ローカル `main` 同期）まで実行する。
- **`pull` / `pull-only`（「取り込みだけ」等の指定あり）**：
  - GitHub（`origin/main`）からローカルへの取り込みと Antigravity スキル同期のみを実行し、ローカル変更の Push・PR 作成は行わない。
- **`pr-only`（「PR作成まで」の指定あり）**：
  - ローカル変更の Push が必要な場合、PR 作成までで停止し、ユーザーの確認・承認後にマージする。

## 手順

1. **リモート情報の最新化と状態診断（コンフリクト事前チェック込み）**
   - リポジトリ直下で以下を実行し、現在の同期状態とコンフリクト有無を把握する：
     - `git fetch --prune origin`
     - `git branch --show-current`
     - `git status -s`
     - `git rev-list --left-right --count HEAD...origin/main`（`ahead` / `behind`）
     - `gh pr list --state open --json number,title,headRefName,url,isDraft,mergeable`
     - **コンフリクト事前チェック（同期実行前・読み取り専用）**：
       - 進行中コンフリクト：`git diff --name-only --diff-filter=U` を確認する。
       - 未プッシュコミットとの潜在コンフリクト：`ahead > 0` かつ `behind > 0` の場合、`git merge-tree --write-tree origin/main HEAD` で衝突有無を事前判定する。
       - 未コミット変更との潜在コンフリクト：`behind > 0` かつ未コミット変更がある場合、ローカル変更ファイルと `git diff --name-only HEAD..origin/main` の重複ファイルに対して一時ファイル上で `git merge-file -p <local> <base(HEAD)> <remote(origin/main)>` を実行し、衝突有無を事前判定する。
       - オープン PR の `mergeable` に `CONFLICTING` がないか確認する。
   - ローカルの未コミット／未プッシュ変更がある場合は、以下の 2 区分に分類する：
     - **アプリ本体コード**：`index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `firestore.rules`, `data/*.js`, `js/*.js`, `icons/*`, `images/*` 等
     - **非アプリ変更**：`.agent/**`, `TaskList.md`, `docs/**`, `README.md`, `test/**`, `scripts/**` 等

2. **安全ガード（必須）**
   - **未試験アプリコードの自動マージ禁止**：
     - ローカルに未反映の **アプリ本体コード** 変更が含まれている場合、勝手に `main` へマージしない。
     - `pull` / `pull-only` 以外の実行時は同期（Push/マージ）を止め、未試験なら `/tasklist-test`、試験済みなら `/tasklist-pr` の利用を案内する（ユーザーが明示的に `pr-only` を指定した場合のみ、確認のうえフィーチャーブランチ Push＋PR 作成まで実施）。
   - **Review Changes（公開安全性チェック）**：
     - 秘密情報（API キー・トークン・個人パス等）・不要ファイル・無承認のファイル削除がないか確認する。
     - `.agent/rules/` にローカル変更がある場合は、ユーザーの承認を得た変更であることを確認する。
   - **GitHub コンフリクト発生時・事前検出時の必須確認**：
     - 手順 1 の事前チェックでコンフリクトを検出した場合、または `rebase` / `merge` / PR マージでコンフリクトが発生した場合は、独断で解消・上書きせず作業を停止し、**①コンフリクトしたファイルと差分内容を表示 → ②対応方針（解消案）を提案 → ③ユーザーの承認を得てから** 解消・続行する。

3. **状態に応じた Git 同期の実行**
   - **A. 一致している場合（`ahead == 0` かつ `behind == 0` かつ未コミットなし）**：
     - Git 履歴は最新である旨を確認し、手順 4 へ進む。
   - **B. GitHub 側のみ進んでいる場合（`ahead == 0` かつ `behind > 0`）**：
     - 現在ブランチが `main` かつ未コミット変更がない場合：`git pull --ff-only origin main` でローカル `main` を最新化する。
     - 未コミット変更がある場合、または `main` 以外のブランチにいる場合：手順 1 の事前コンフリクトチェックで衝突が検出された場合は停止・確認する。衝突がなく現在 `main` の場合は、`pull` / `pull-only` 時は取り込み方針を確認し、通常同期（非アプリ変更のみ）時は先にローカルコミットして C へ進むか退避＋`ff-only` 後に復元する。
   - **C. 双方に進んでいる場合（`ahead > 0` かつ `behind > 0`）**：
     - 未コミット変更がある場合、`pull` / `pull-only` 指定時は勝手にコミットせず確認する。通常同期で非アプリ変更のみなら Review Changes のうえローカルコミットする。
     - `git pull --rebase origin main` で GitHub 側の最新変更を取り込む（コンフリクト時は手順 2 の安全ガードに従い停止・確認）。
     - `pull` / `pull-only` 指定時は手順 4 へ、通常時は下記の **D** へ進む。
   - **D. ローカル側が進んでいる場合（`ahead > 0` または未コミット変更あり）**：
     - `pull` / `pull-only` 指定時：Push は行わず、未反映のローカル変更がある旨を報告して手順 4 へ進む。
     - アプリ本体コードを含む場合：手順 2 の安全ガードに従い停止・案内する。
     - 非アプリ変更のみの場合：
       - 未コミット変更があれば適切なコミットメッセージでローカルコミットする。
       - `main` 直接プッシュは HTTP 403 制限があるため、用途が分かるフィーチャーブランチ（例：`chore/github-sync`）を作成し、`git push -u origin <branch>` でプッシュする。
       - `gh pr create --base main --head <branch> --body-file -` で変更概要・確認結果（アプリ本体コードへの影響なし）を記載した PR を作成する。
       - `pr-only` 指定がなければ、数秒待って `gh pr view <PR番号> --json state,mergeable` でコンフリクトなし（`MERGEABLE`）を確認後、`gh pr merge <PR番号> --merge --delete-branch` を実行する（`CONFLICTING` の場合は安全ガードに従い停止・確認）。
       - `git checkout main && git pull --ff-only origin main` でローカル `main` を最新化し、一時ブランチが整理されていることを確認する。

4. **Antigravity カスタムスキル同期 ＆ ブランチ状態確認**
   - Pull またはローカル変更で `.agent/skills/*/SKILL.md` に新規・更新があった場合、対象のスキルを `save_skill` で Antigravity のカスタムスキル登録へ反映し、リポジトリと実行環境のズレをなくす。
   - `git branch --merged origin/main` でローカルに残っているマージ済み一時ブランチ（`main` 以外）があれば一覧を表示する（無断削除せず案内のみ）。

5. **完了報告 ＆ 人へのチェック提案**
   - 実施した同期内容（Pull したコミット一覧／作成・マージした PR リンク／同期したスキル一覧／現在の `HEAD` コミット）を簡潔に報告する。
   - PR を作成・マージした場合や複数コミットを取り込んだ場合は、ユーザーへ **GitHub PR 画面（Files changed）や取り込み済みコミット一覧で意図しない差分がないか** の確認を提案する。
