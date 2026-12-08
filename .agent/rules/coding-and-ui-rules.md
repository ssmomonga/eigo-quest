---
trigger: always_on
description: Eigo Quest のコーディング規約・UI/UX・アクセシビリティ・パフォーマンス基準
---

# コーディング・UI/UX・パフォーマンスルール

本プロジェクトのコード（HTML / CSS / JS）および UI を実装・変更する際は、以下の基準を順守すること。

## 1. アーキテクチャ・JS コーディング規約
- **ゼロビルド・外部依存ゼロ（Firebase 公式 SDK 例外）**：npm パッケージ、React 等のフレームワーク、ビルドツールは導入せず Vanilla HTML / CSS / JS で実装する。外部 CDN は原則禁止だが、クラウド同期機能用の **Firebase 公式 SDK（Authentication / Cloud Firestore）** の読み込みのみ例外として許可する。
- **JS モジュール方針**：各 JS ファイルは `'use strict';` を宣言した IIFE で囲み、公開 API は `window.*` 名前空間（`EigoStorage`, `EigoGrading`, `EIGO_QUEST_DUNGEONS` 等）に統一する（ES Modules の `import` / `export` は使わない）。
- **相対パス統一**：GitHub Pages のサブパス公開でも動作するよう、HTML・CSS・JS・`manifest.webmanifest`・`sw.js` のアセット参照はすべて `./` 相対パスとする。
- **DOM 安全・null ガード**：UI 変更で省略され得る要素を参照・操作する際は必ず存在チェック（`if (el)` 等）を入れ、ランタイムエラーを防ぐ。
- **音声の安全実装**：Web Audio API は `AudioContext` の `suspended` 状態からの自動復帰（`resume()`）および英語読み上げ（TTS）との競合回避（480ms遅延等）を維持する。

## 2. UI/UX・中学生向け配慮・アクセシビリティ
- **デザインシステム準拠**：色・余白・角丸は `styles.css` の CSS 変数（`:root`）を活用する。
- **モバイル・レスポンシブ徹底**：横スクロールを禁止（`overflow-x: clip`）し、主要ボタンは最小高さ 44px 程度、`touch-action: manipulation`、文字入力欄は `font-size: max(1rem, 16px)`（iOS 自動ズーム防止）、セーフエリア（`env(safe-area-inset-bottom)`）に対応する。
- **色だけに頼らない表現**：正誤や状態は色だけでなく `○`/`×`・アイコン（`⚑`/`⚐`・`🔊`/`🔇` 等）・テキストを併用する。
- **キーボード・支援技術対応**：`aria-label`・`aria-pressed`・`role` を適切に付与し、選択肢（`1〜4`）・決定（`Enter`）・モーダル閉じる（`Esc`）のキーボード操作を維持する。
- **分かりやすい日本語と誤操作防止**：中学1年生が直感的に理解できる文言を使い、取り消せない操作（リセット・主人公名確定等）には必ず確認ダイアログを設ける。
- **モーション配慮**：強いフラッシュや揺れ演出を追加する際は、過度な点滅を避け、必要に応じて `prefers-reduced-motion` への配慮を行う。

## 3. パフォーマンス基準
- **軽量アセット維持**：PWA として高速に起動・オフライン動作できるよう、モンスターやボス等のグラフィックは軽量な SVG 生成または最適化済み WebP/PNG 画像を使用する。なお、スタンドアロン確認用 Artifact（`eigo_quest.html` 等）に画像を含める場合は、サンドボックス環境で読み込めない `file://` 参照を避け、最適化済み `data:image/webp;base64,...` としてインライン埋め込みする。
- **描画負荷の抑制**：不要な DOM 全再描画や未解除タイマー（`setInterval` / `setTimeout`）を残さず、画面遷移・回答完了時に確実にクリーンアップする。
