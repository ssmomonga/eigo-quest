---
trigger: always_on
description: Eigo Quest のゼロビルド静的PWA構成を維持するためのコーディング規約・実装ルール
---

# コーディングルール

本プロジェクトのコード（HTML / CSS / JS）を記述・変更する際は、以下の規約を順守すること。

## 1. 構成・依存関係
- **ゼロビルド・外部依存ゼロの維持**：npm パッケージ、React 等のフレームワーク、ビルドツールは導入せず、Vanilla HTML / CSS / JS のみで実装すること。
- **JS モジュール方針**：各 JS ファイルは `'use strict';` を宣言した IIFE（即時実行関数）で囲み、公開 API は `window.*` 名前空間（`EigoStorage`, `EigoGrading`, `EIGO_QUEST_DUNGEONS` 等）へ統一すること（ES Modules の `import` / `export` は使用しない）。

## 2. パス・PWA 対応
- **相対パス統一**：GitHub Pages のサブパス公開でも動作するよう、HTML・CSS・JS・`manifest.webmanifest`・`sw.js` 内のアセット参照はすべて `./` 相対パス（またはルート相対を使わない形式）で記述すること。

## 3. DOM 操作・セキュリティ
- **XSS 対策の徹底**：ユーザー入力（主人公名・文字入力解答等）や動的文字列を画面へ描画する際は、`textContent` を基本とし、`innerHTML` を使う場合は必ず `escapeHtml()` を通すこと。
- **null ガード**：UI 変更やシンプル化で省略され得る DOM 要素を参照・操作する場合は、必ず存在チェック（`if (el)` 等）を入れてランタイムエラーを防ぐこと。

## 4. 永続化・音声の安全実装
- **`localStorage` 保護**：`localStorage` の読み書きは必ず `try / catch` で囲み、容量制限やプライベートブラウジング環境でもアプリが停止しないようにすること。
- **Web Audio API 保護**：効果音の再生は `AudioContext` の `suspended` 状態からの自動復帰（`resume()`）および英語読み上げ（TTS）との競合回避を考慮して実装すること。

## 5. CSS・レスポンシブ設計
- **デザインシステム準拠**：色・余白・角丸などは `styles.css` の CSS 変数（`:root`）を活用して統一感を保つこと。
- **モバイル対応**：横スクロールを発生させない（`overflow-x: clip` 等）こと。スマホでのタップしやすさ（主要ボタンの最小高さ 44px 程度）と、テキスト入力欄の自動ズーム防止（`font-size: max(1rem, 16px)`）を維持すること。
