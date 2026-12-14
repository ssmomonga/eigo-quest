#!/usr/bin/env python3
"""
Eigo Quest — ブラウザ E2E・レスポンシブ・画像実描画・XSS・外部通信検証スクリプト
（Python 3 標準ライブラリ + Playwright）

実行方法: python3 test/test-e2e.py
"""
import functools
import http.server
import os
import re
import socketserver
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

ALLOWED_EXACT_HOSTS = {
    "127.0.0.1",
    "localhost",
    "www.gstatic.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
    "apis.google.com",
}
ALLOWED_SUFFIX_HOSTS = (
    ".googleapis.com",
    ".firebaseapp.com",
    ".firebaseio.com",
    ".firebasestorage.app",
    ".gstatic.com",
)


def is_allowed_request_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme in ("data", "blob", "about"):
        return True
    host = (parsed.hostname or "").lower()
    if host in ALLOWED_EXACT_HOSTS:
        return True
    return any(host.endswith(suffix) for suffix in ALLOWED_SUFFIX_HOSTS)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        pass


class ReusableThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def start_local_server(directory: Path):
    handler = functools.partial(QuietHandler, directory=str(directory))
    server = ReusableThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}"


class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0

    def check(self, name: str, fn):
        try:
            fn()
            self.passed += 1
            print(f"  [PASS] {name}")
        except Exception as exc:  # noqa: BLE001
            self.failed += 1
            print(f"  [FAIL] {name}: {exc}", file=sys.stderr)


def main() -> int:
    print("=== Eigo Quest E2E ブラウザテスト ===")
    server, base_url = start_local_server(ROOT)
    runner = TestRunner()
    page_errors: list[str] = []
    unexpected_requests: list[str] = []

    try:
        with sync_playwright() as p:
            launch_kwargs = {"headless": True}
            chrome_path = "/usr/bin/google-chrome"
            if os.path.exists(chrome_path):
                launch_kwargs["executable_path"] = chrome_path

            browser = p.chromium.launch(**launch_kwargs)
            try:
                context = browser.new_context(viewport={"width": 1280, "height": 800})
                page = context.new_page()

                page.on("pageerror", lambda err: page_errors.append(str(err)))
                page.on(
                    "request",
                    lambda req: (
                        unexpected_requests.append(req.url)
                        if not is_allowed_request_url(req.url)
                        else None
                    ),
                )
                # confirm ダイアログ（主人公名確定など）は自動承認
                page.on("dialog", lambda dialog: dialog.accept())

                # -----------------------------------------------------------
                # 1. 主要画面フロー
                # -----------------------------------------------------------
                print("\n[1] 主要画面フロー（設定 → 主人公名 → ヘルプ → クイズ → 学習記録）")

                def test_setup_and_help():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    page.wait_for_selector("#chapter-list button", state="visible", timeout=10000)

                    # ヘルプモーダル開閉 ＆ レア度表記チェック
                    page.click("#help-open-btn")
                    page.wait_for_selector("#help-modal", state="visible", timeout=5000)
                    help_text = page.locator("#help-modal").inner_text()
                    assert len(help_text) > 50, "ヘルプ本文が空です"
                    forbidden = re.search(
                        r"レア度|レアリティ|希少度|\bSSR\b|\bSR\b|\bUR\b|コモン|アンコモン",
                        help_text,
                        re.IGNORECASE,
                    )
                    assert forbidden is None, f"ヘルプにレア度表記を検出: {forbidden.group(0)}"
                    page.click("#help-close-btn")
                    page.wait_for_selector("#help-modal", state="hidden", timeout=5000)

                runner.check("トップ画面表示 ＆ ヘルプモーダル開閉（レア度表記なし）", test_setup_and_help)

                def test_player_name_and_quiz_flow():
                    # 主人公名入力＆ロック確認
                    page.fill("#player-name-input", "テスト勇者")
                    page.click("#player-name-save-btn")
                    page.wait_for_function(
                        "() => document.getElementById('setup-player-name')?.textContent?.trim() === 'テスト勇者'",
                        timeout=5000,
                    )

                    # 確実に選択式で出題されるよう文字入力式をOFFにする
                    typing_pressed = page.get_attribute("#input-typing-btn", "aria-pressed")
                    if typing_pressed == "true":
                        page.click("#input-typing-btn")

                    # ダンジョン出発
                    page.click("#start-quiz-btn")
                    page.wait_for_selector("#view-quiz", state="visible", timeout=5000)

                    # クイズ中に「街に戻る」ボタンが存在しないこと
                    quiz_buttons_text = page.locator("#view-quiz button").all_inner_texts()
                    assert all("街に戻る" not in t for t in quiz_buttons_text), (
                        f"クイズ画面に「街に戻る」ボタンが存在します: {quiz_buttons_text}"
                    )

                    # アイテムプルダウン開閉
                    page.click("#quiz-item-toggle-btn")
                    page.wait_for_selector("#quiz-item-dropdown", state="visible", timeout=5000)
                    page.click("#quiz-item-toggle-btn")
                    page.wait_for_selector("#quiz-item-dropdown", state="hidden", timeout=5000)

                    # 選択式回答 → フィードバック表示確認
                    page.wait_for_selector("#quiz-choices-area button", state="visible", timeout=5000)
                    page.locator("#quiz-choices-area button").first.click()
                    page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                    assert page.locator("#quiz-next-btn").is_visible(), "次へボタンが表示されていません"

                runner.check(
                    "主人公名確定 → ダンジョン出発 → クイズ（選択式回答・アイテム開閉・街に戻るなし）",
                    test_player_name_and_quiz_flow,
                )

                def test_records_view_integrity():
                    # 学習記録ビュー（#view-records）の DOM 存在・構造整合性を確認
                    # ナビボタンがある場合はクリック遷移、省略されている場合は DOM 構造を確認
                    nav_records = page.locator("#nav-tab-records")
                    if nav_records.count() > 0 and nav_records.is_visible():
                        nav_records.click()
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                    else:
                        assert page.locator("#view-records").count() == 1, "#view-records が存在しません"
                        assert page.locator("#records-list").count() == 1, "#records-list が存在しません"
                        assert page.locator("#filter-chapter").count() == 1, "#filter-chapter が存在しません"

                runner.check("学習記録ビュー（#view-records）整合性確認", test_records_view_integrity)

                # -----------------------------------------------------------
                # 2. レスポンシブ確認（375px / 768px / 1280px）
                # -----------------------------------------------------------
                print("\n[2] レスポンシブ確認（横スクロールなし）")

                for width, height, label in [
                    (375, 812, "スマホ 375px"),
                    (768, 1024, "タブレット 768px"),
                    (1280, 800, "PC 1280px"),
                ]:
                    def _check_responsive(w=width, h=height, lbl=label):
                        page.set_viewport_size({"width": w, "height": h})
                        # クイズ画面での横スクロール確認
                        overflow_quiz = page.evaluate(
                            "() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })"
                        )
                        assert overflow_quiz["sw"] <= overflow_quiz["cw"] + 1, (
                            f"クイズ画面({lbl})で横スクロール発生: scrollWidth={overflow_quiz['sw']} > clientWidth={overflow_quiz['cw']}"
                        )

                        # 設定画面を再読込して横スクロール確認
                        page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        overflow_setup = page.evaluate(
                            "() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })"
                        )
                        assert overflow_setup["sw"] <= overflow_setup["cw"] + 1, (
                            f"設定画面({lbl})で横スクロール発生: scrollWidth={overflow_setup['sw']} > clientWidth={overflow_setup['cw']}"
                        )

                        # 次のループ用にクイズ画面へ戻しておく
                        page.click("#start-quiz-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)

                    runner.check(f"横スクロールなし（{label}：設定画面・クイズ画面）", _check_responsive)

                # -----------------------------------------------------------
                # 3. 画像実描画確認（complete && naturalWidth > 0）
                # -----------------------------------------------------------
                print("\n[3] 画像実描画確認（complete && naturalWidth > 0）")

                def test_images_render():
                    page.set_viewport_size({"width": 1280, "height": 800})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                    # 表示中の <img> がすべて正常描画されていること
                    broken_visible = page.evaluate(
                        """() => {
                            const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
                                const style = window.getComputedStyle(img);
                                return style.display !== 'none' && style.visibility !== 'hidden' && img.offsetParent !== null;
                            });
                            return imgs
                                .filter((img) => !(img.complete && img.naturalWidth > 0))
                                .map((img) => img.getAttribute('src'));
                        }"""
                    )
                    assert len(broken_visible) == 0, f"描画失敗の <img> あり: {broken_visible}"

                    # ボス WebP 画像アセットを HTTP オリジン上で実描画検証
                    boss_dir = ROOT / "images" / "bosses"
                    webp_files = sorted(boss_dir.glob("*.webp")) if boss_dir.exists() else []
                    assert len(webp_files) > 0, "images/bosses/*.webp が見つかりません"
                    rel_paths = [f"./images/bosses/{f.name}" for f in webp_files]

                    results = page.evaluate(
                        """(paths) => Promise.all(paths.map((src) => new Promise((resolve) => {
                            const img = new Image();
                            img.onload = () => resolve({ src, ok: img.complete && img.naturalWidth > 0, w: img.naturalWidth });
                            img.onerror = () => resolve({ src, ok: false, w: 0 });
                            img.src = src;
                        })))""",
                        rel_paths,
                    )
                    failed_imgs = [r for r in results if not r["ok"]]
                    assert len(failed_imgs) == 0, f"ボス画像の描画失敗: {failed_imgs}"

                runner.check("表示中 <img> および images/bosses/*.webp の実描画確認", test_images_render)

                # -----------------------------------------------------------
                # 4. XSS ペイロード検証
                # -----------------------------------------------------------
                print("\n[4] XSS ペイロード検証")

                def test_xss_protection():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                    try:
                        # localStorage に XSS ペイロードを仕込んでリロード
                        page.evaluate(
                            """() => {
                                window.__xss = undefined;
                                localStorage.setItem('eigo_quest_player_name_v1', '<img src=x onerror="window.__xss=1">');
                                localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify({
                                    dungeonId: '<script>window.__xss=2</script>',
                                    dungeonName: '<img src=x onerror="window.__xss=3">',
                                    floorLabel: '<b>1F</b>',
                                    currentIndex: 0,
                                    queue: []
                                }));
                            }"""
                        )
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        page.wait_for_timeout(300)

                        xss_flag = page.evaluate("() => window.__xss")
                        assert xss_flag is None, f"XSS が実行されました: window.__xss={xss_flag}"

                        # 主人公名がテキストとして無害表示されていること（HTML タグとして解釈されていないこと）
                        injected_img_count = page.locator("#setup-player-name img").count()
                        assert injected_img_count == 0, "主人公名欄に <img> 要素が注入されました"
                        name_text = page.locator("#setup-player-name").inner_text()
                        assert "<img" in name_text, f"主人公名テキストが想定外: {name_text}"
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check("XSS ペイロード仕込み＆リロードでスクリプト不発・無害表示", test_xss_protection)

                # -----------------------------------------------------------
                # 5. 意図しない外部通信・pageerror 0 件確認
                # -----------------------------------------------------------
                print("\n[5] 外部通信・ランタイムエラー確認")

                def test_no_unexpected_network():
                    assert len(unexpected_requests) == 0, (
                        f"許可外ドメインへのリクエストを検出: {unexpected_requests}"
                    )

                runner.check("許可ドメイン（localhost / Firebase / Google Fonts）以外への通信が 0 件", test_no_unexpected_network)

                def test_no_page_errors():
                    assert len(page_errors) == 0, f"pageerror を検出: {page_errors}"

                runner.check("全フローを通じて pageerror が 0 件", test_no_page_errors)

            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    print(f"\n結果: {runner.passed} PASS / {runner.failed} FAIL")
    return 0 if runner.failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
