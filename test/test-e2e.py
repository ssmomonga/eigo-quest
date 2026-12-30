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
            launch_kwargs = {"headless": True, "args": ["--disable-dev-shm-usage"]}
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
                # 5. Task #32 回帰テスト（ボス戦報酬の撃破時まとめ獲得）
                # -----------------------------------------------------------
                print("\n[5] Task #32 回帰テスト（ボス戦報酬の撃破時まとめ獲得）")

                def _seed_boss_autosave(
                    initial_exp=500,
                    initial_hp=10,
                    total_gained_exp=10,
                    boss_accumulated_exp=0,
                ):
                    return page.evaluate(
                        """({ initialExp, initialHp, totalGainedExp, bossAccumulatedExp }) => {
                            localStorage.clear();
                            localStorage.setItem('eigo_quest_player_name_v1', 'テスト勇者');
                            localStorage.setItem('eigo_quest_xp_v1', String(initialExp));
                            localStorage.setItem('eigo_quest_hp_v1', String(initialHp));
                            localStorage.setItem('eigo_quest_items_v1', JSON.stringify({}));
                            const chapters = window.EigoQuestionBank.getChapters();
                            const allQ = window.EigoGrading.buildQuestionPool(
                                chapters,
                                chapters.map((c) => c.id),
                                window.EigoGrading.PATTERN_ORDER
                            );
                            const picked = allQ.slice(0, 10);
                            const autosave = {
                                v: 1,
                                savedAt: Date.now(),
                                questionKeys: picked.map((q) => q.key),
                                currentIndex: 9,
                                answered: false,
                                questionInputModes: picked.map(() => 'choice'),
                                isMixedInputMode: false,
                                studyMode: 'normal',
                                recordHistory: true,
                                totalGainedExp,
                                dungeonState: {
                                    dungeon: { id: 'd001', name: 'テストの洞窟', theme: 'cave', bossId: 'b001' },
                                    floorLabel: '地下1階',
                                },
                                dungeonStreak: 1,
                                buffs: {
                                    overdrive: { active: false, guaranteedLeft: 0 },
                                    darkAegis: { active: false, guaranteedLeft: 0 },
                                },
                                bossHp: 3,
                                bossMaxHp: 3,
                                bossAccumulatedExp,
                                bossIntroShown: true,
                                questionMonsters: {},
                                results: picked.slice(0, 9).map((q) => ({
                                    key: q.key,
                                    isCorrect: true,
                                    userAnswer: q.answer,
                                    gainedExp: 1,
                                    damageTaken: 0,
                                })),
                            };
                            localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify(autosave));
                            return picked.map((q) => q.key);
                        }""",
                        {
                            "initialExp": initial_exp,
                            "initialHp": initial_hp,
                            "totalGainedExp": total_gained_exp,
                            "bossAccumulatedExp": boss_accumulated_exp,
                        },
                    )

                def _answer_current_choice(correct: bool):
                    # 現在の問題の正解テキストを取得して該当ボタンをクリックし、問題単独の計算EXPを返す
                    info = page.evaluate(
                        """(wantCorrect) => {
                            const saved = window.EigoStorage.loadAutosave();
                            const key = saved.questionKeys[saved.currentIndex];
                            const chapters = window.EigoQuestionBank.getChapters();
                            const allQ = window.EigoGrading.buildQuestionPool(
                                chapters,
                                chapters.map((c) => c.id),
                                window.EigoGrading.PATTERN_ORDER
                            );
                            const q = allQ.find((item) => item.key === key);
                            if (!q) throw new Error('question not found: ' + key);
                            const statsBefore = window.EigoStorage.getStats(q.key);
                            const expInfo = window.EigoGrading.calculateQuestionExp(q, 'choice', statsBefore.isWeak);
                            const btns = Array.from(document.querySelectorAll('#quiz-choices-area .choice-btn'));
                            let targetIdx = -1;
                            btns.forEach((btn, idx) => {
                                const spans = btn.querySelectorAll('span');
                                const text = spans.length >= 2 ? spans[1].textContent : btn.textContent;
                                const isMatch = text === q.answer;
                                if (wantCorrect && isMatch && targetIdx === -1) targetIdx = idx;
                                if (!wantCorrect && !isMatch && targetIdx === -1) targetIdx = idx;
                            });
                            if (targetIdx === -1) throw new Error('target choice button not found');
                            return { targetIdx, singleExp: expInfo.total };
                        }""",
                        correct,
                    )
                    page.locator("#quiz-choices-area .choice-btn").nth(info["targetIdx"]).click()
                    page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                    return info["singleExp"]

                def _get_player_snapshot():
                    return page.evaluate(
                        """() => {
                            const items = window.EigoStorage.getItems();
                            const itemTotal = Object.values(items).reduce((sum, v) => sum + (Number(v) || 0), 0);
                            return {
                                exp: window.EigoStorage.getTotalExp(),
                                hp: window.EigoStorage.getHp(),
                                itemTotal,
                                autosave: window.EigoStorage.loadAutosave(),
                            };
                        }"""
                    )

                def test_boss_rewards_deferred_and_resume():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        _seed_boss_autosave(initial_exp=500, initial_hp=10, total_gained_exp=10, boss_accumulated_exp=0)
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                        # アイテムドロップを必ず当選させるため Math.random を 0.0 にスタブ
                        page.evaluate("() => { Math.random = () => 0.0; }")
                        page.click("#autosave-resume-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                        before = _get_player_snapshot()
                        assert before["exp"] == 500, f"初期EXP想定外: {before['exp']}"
                        assert before["itemTotal"] == 0, f"初期アイテム数想定外: {before['itemTotal']}"

                        # 1撃目正解：累計EXP・アイテム不変、bossHp=2、bossAccumulatedExp>0、gainedExp=0
                        exp1 = _answer_current_choice(True)
                        after1 = _get_player_snapshot()
                        assert after1["exp"] == 500, f"1撃目で累計EXPが変動しました: {after1['exp']}"
                        assert after1["itemTotal"] == 0, f"1撃目でアイテムが増加しました: {after1['itemTotal']}"
                        assert after1["autosave"]["bossHp"] == 2, f"1撃目後のbossHp想定外: {after1['autosave']['bossHp']}"
                        assert after1["autosave"]["bossAccumulatedExp"] == exp1, (
                            f"1撃目後の保留EXP想定外: {after1['autosave']['bossAccumulatedExp']} != {exp1}"
                        )
                        assert after1["autosave"]["results"][-1]["gainedExp"] == 0, (
                            f"1撃目のresults.gainedExpが0ではありません: {after1['autosave']['results'][-1]}"
                        )
                        fb1 = page.locator("#feedback-badge").inner_text()
                        assert "報酬は撃破時にまとめて獲得" in fb1, f"1撃目フィードバック想定外: {fb1}"
                        judge1 = page.locator("#judge-exp-badge").inner_text()
                        assert "BOSSにダメージ" in judge1 and "+ " not in judge1 and "EXP" not in judge1, (
                            f"1撃目ジャッジバッジ想定外: {judge1}"
                        )

                        # ページリロード → オートセーブ再開 → 2撃目正解
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                        page.evaluate("() => { Math.random = () => 0.0; }")
                        page.click("#autosave-resume-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                        exp2 = _answer_current_choice(True)
                        after2 = _get_player_snapshot()
                        assert after2["exp"] == 500, f"2撃目で累計EXPが変動しました: {after2['exp']}"
                        assert after2["itemTotal"] == 0, f"2撃目でアイテムが増加しました: {after2['itemTotal']}"
                        assert after2["autosave"]["bossHp"] == 1, f"2撃目後のbossHp想定外: {after2['autosave']['bossHp']}"
                        assert after2["autosave"]["bossAccumulatedExp"] == exp1 + exp2, (
                            f"2撃目後の保留EXP想定外: {after2['autosave']['bossAccumulatedExp']} != {exp1 + exp2}"
                        )

                        # 3撃目（トドメ）正解：3問分合計×2倍を一括加算＆アイテム+1
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        exp3 = _answer_current_choice(True)
                        expected_boss_total = (exp1 + exp2 + exp3) * 2
                        after3 = _get_player_snapshot()
                        assert after3["exp"] == 500 + expected_boss_total, (
                            f"3撃目撃破後の累計EXP想定外: {after3['exp']} != {500 + expected_boss_total}"
                        )
                        assert after3["itemTotal"] == 1, f"3撃目撃破後のアイテム数想定外: {after3['itemTotal']}"
                        fb3 = page.locator("#feedback-badge").inner_text()
                        assert "BOSS 撃破" in fb3 and f"+{expected_boss_total} EXP" in fb3, (
                            f"3撃目フィードバック想定外: {fb3}"
                        )

                        # 結果画面の獲得EXPサマリーが 10 + expected_boss_total と一致
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#view-result", state="visible", timeout=5000)
                        result_exp_text = page.locator("#result-exp-summary").inner_text()
                        assert f"獲得 +{10 + expected_boss_total} EXP" in result_exp_text, (
                            f"結果画面の獲得EXP表示想定外: {result_exp_text}"
                        )
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "ボス1〜2撃目は未加算＆オートセーブ再開 → 3撃目撃破時に一括EXP×2＆アイテム+1",
                    test_boss_rewards_deferred_and_resume,
                )

                def test_boss_mid_defeat_discards_pending_exp():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # HP=1・累計EXP=500 でボス戦開始
                        _seed_boss_autosave(initial_exp=500, initial_hp=1, total_gained_exp=10, boss_accumulated_exp=0)
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                        page.evaluate("() => { Math.random = () => 0.0; }")
                        page.click("#autosave-resume-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                        # 1撃目正解（保留のみ）
                        _answer_current_choice(True)
                        mid = _get_player_snapshot()
                        assert mid["exp"] == 500, f"1撃目で累計EXPが変動しました: {mid['exp']}"
                        assert mid["autosave"]["bossAccumulatedExp"] > 0, "保留EXPが記録されていません"

                        # 2撃目で不正解 → 解説パネル表示 → 「復活して街へ戻る →」で #revive-overlay（保留EXP破棄・EXP -300・オートセーブクリア）
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        _answer_current_choice(False)
                        page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                        page.wait_for_timeout(800)
                        assert not page.locator("#revive-overlay").is_visible(), "HP0直後に #revive-overlay が自動表示されています"
                        assert "復活して街へ戻る" in page.locator("#quiz-next-btn").inner_text()

                        after_ko = _get_player_snapshot()
                        assert after_ko["exp"] == 200, f"HP0ペナルティ後の累計EXP想定外: {after_ko['exp']} != 200"
                        assert after_ko["itemTotal"] == 0, f"途中敗北でアイテムが増えています: {after_ko['itemTotal']}"
                        assert after_ko["autosave"] is None, f"HP0後にオートセーブが残っています: {after_ko['autosave']}"

                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#revive-overlay", state="visible", timeout=5000)
                        page.click("#revive-continue-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "ボス1撃目正解後にHP 0で途中敗北 → 保留EXP破棄・EXP -300・オートセーブクリア・街へ帰還",
                    test_boss_mid_defeat_discards_pending_exp,
                )

                def test_boss_autosave_sanitize_invalid_values():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        for bad_val in (-999, "broken"):
                            _seed_boss_autosave(
                                initial_exp=500,
                                initial_hp=10,
                                total_gained_exp=-50,
                                boss_accumulated_exp=bad_val,
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                            page.click("#autosave-resume-btn")
                            page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                            sanitized = _get_player_snapshot()
                            assert sanitized["autosave"]["bossAccumulatedExp"] == 0, (
                                f"異常値({bad_val})のbossAccumulatedExpが0にサニタイズされていません: {sanitized['autosave']['bossAccumulatedExp']}"
                            )
                            assert sanitized["autosave"]["totalGainedExp"] == 0, (
                                f"負のtotalGainedExpが0にサニタイズされていません: {sanitized['autosave']['totalGainedExp']}"
                            )
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "オートセーブ復元時の異常 bossAccumulatedExp（-999 / 'broken'）・負の totalGainedExp を 0 へ安全サニタイズ",
                    test_boss_autosave_sanitize_invalid_values,
                )

                # -----------------------------------------------------------
                # 6. Task #19 回帰テスト（戦績画面4タブ・実戦闘反映・リセット・レスポンシブ・XSS）
                # -----------------------------------------------------------
                print("\n[6] Task #19 回帰テスト（戦績画面・4タブ・実戦闘反映・レスポンシブ・XSS）")

                def test_battle_record_tabs_and_setup_compact():
                    page.set_viewport_size({"width": 1280, "height": 800})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # 街画面ステータスカードの簡略化確認（EXPバー・所持アイテム非存在、Lv/称号/名前/HP＆戦績ボタン表示）
                        assert page.locator("#records-open-btn").is_visible(), "🏆 戦績ボタンが表示されていません"
                        assert page.locator("#setup-exp-fill").count() == 0, "街画面にEXPバーが残っています"
                        assert page.locator("#setup-item-strip").count() == 0, "街画面に所持アイテム欄が残っています"
                        assert page.locator("#setup-level-badge").is_visible()
                        assert page.locator("#setup-level-title").is_visible()
                        assert page.locator("#setup-hp-hearts").is_visible()

                        # 🏆 戦績 → 4タブ切替 → 制約確認 → ← 街に戻る
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert page.locator("#br-panel-questions").is_visible(), "初期タブが学習記録ではありません"
                        tab_labels = page.locator("#br-tabs .br-tab-btn").all_inner_texts()
                        assert [t.strip() for t in tab_labels] == ["学習記録", "ステータス", "日別・順位", "図鑑"], (
                            f"戦績タブの並び順が不正です: {tab_labels}"
                        )

                        # タブ② ステータス：アイテムレア度非表示・次称号Lv非表示
                        page.click("#br-tab-status")
                        page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        items_text = page.locator("#br-items-grid").inner_text()
                        assert re.search(r"レア度|コモン|アンコモン|\bSSR\b|\bSR\b", items_text) is None, (
                            f"戦績アイテムにレア度表記を検出: {items_text}"
                        )
                        titles_text = page.locator("#br-titles-list").inner_text()
                        assert "Lv." not in titles_text and "あと" not in titles_text, (
                            f"称号一覧に必要Lv表記が混入: {titles_text}"
                        )

                        # タブ② 日別・順位（月切替・日付タップ・並び替え切替）
                        page.click("#br-tab-daily")
                        page.wait_for_selector("#br-panel-daily", state="visible", timeout=5000)
                        prev_label = page.locator("#br-cal-month-label").inner_text()
                        page.click("#br-cal-prev-btn")
                        assert page.locator("#br-cal-month-label").inner_text() != prev_label, "前月切替が反映されません"
                        page.click("#br-cal-next-btn")
                        assert page.locator("#br-cal-month-label").inner_text() == prev_label, "翌月切替が反映されません"
                        page.locator("#br-cal-grid .br-cal-cell").first.click()
                        page.locator('#br-ranking-sort-group [data-rank-sort="exp"]').click()

                        # タブ③ 図鑑（ダンジョン⇔ボス切替・5系統フィルタ・未撃破ボスWebPなし・敵Lv非表示）
                        page.click("#br-tab-dex")
                        page.wait_for_selector("#br-panel-dex", state="visible", timeout=5000)
                        assert page.locator("#br-dex-grid .br-dex-card").count() == 100, "ダンジョン図鑑が100件ではありません"
                        page.locator('#br-dex-filter-group [data-dex-type="cave"]').click()
                        assert page.locator("#br-dex-grid .br-dex-card").count() == 20, "洞窟フィルタ件数が20件ではありません"
                        page.click("#br-dex-bosses-btn")
                        assert page.locator("#br-dex-grid .br-boss-card").count() == 20, "洞窟ボス件数が20件ではありません"
                        # 未撃破ボスは WebP <img> を描画せずシルエット表示
                        assert page.locator("#br-dex-grid img").count() == 0, "未撃破ボスに <img> が描画されています"
                        boss_text = page.locator("#br-dex-grid").inner_text()
                        assert "Lv." not in boss_text, f"未撃破ボス図鑑にLv表記が混入: {boss_text}"
                        page.locator('#br-dex-filter-group [data-dex-type="all"]').click()
                        page.click("#br-dex-dungeons-btn")

                        # タブ④ 問題一覧（既存フィルタ・レコード存在確認）
                        page.click("#br-tab-questions")
                        page.wait_for_selector("#br-panel-questions", state="visible", timeout=5000)
                        assert page.locator("#records-list .record-row").count() > 0, "問題一覧が空です"

                        # ← 街に戻る
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "街画面簡略化 ＆ 🏆戦績 4タブ遷移・制約（レア度/次称号Lv/未撃破WebP/敵Lv非表示）",
                    test_battle_record_tabs_and_setup_compact,
                )

                def test_battle_record_real_flow_ko_and_reset():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # 1. d001（冒険の洞窟・b_d001）のボス戦直前オートセーブから実プレイで撃破→クリア→街帰還
                        page.evaluate(
                            """() => {
                                localStorage.clear();
                                localStorage.setItem('eigo_quest_player_name_v1', '戦績勇者');
                                localStorage.setItem('eigo_quest_xp_v1', '200');
                                localStorage.setItem('eigo_quest_hp_v1', '10');
                                const chapters = window.EigoQuestionBank.getChapters();
                                const allQ = window.EigoGrading.buildQuestionPool(
                                    chapters,
                                    chapters.map((c) => c.id),
                                    window.EigoGrading.PATTERN_ORDER
                                );
                                const picked = allQ.slice(0, 10);
                                const autosave = {
                                    v: 1,
                                    savedAt: Date.now(),
                                    questionKeys: picked.map((q) => q.key),
                                    currentIndex: 9,
                                    answered: false,
                                    questionInputModes: picked.map(() => 'choice'),
                                    isMixedInputMode: false,
                                    studyMode: 'normal',
                                    recordHistory: true,
                                    totalGainedExp: 9,
                                    dungeonState: {
                                        dungeon: { id: 'd001', name: '冒険の洞窟', type: 'cave', bossId: 'b_d001' },
                                        floorIndex: 0,
                                        floorLabel: '地下1階',
                                    },
                                    dungeonStreak: 1,
                                    buffs: {
                                        overdrive: { active: false, guaranteedLeft: 0 },
                                        darkAegis: { active: false, guaranteedLeft: 0 },
                                    },
                                    bossHp: 3,
                                    bossMaxHp: 3,
                                    bossAccumulatedExp: 0,
                                    bossIntroShown: true,
                                    bossEngaged: false,
                                    questionMonsters: {},
                                    results: picked.slice(0, 9).map((q) => ({
                                        key: q.key,
                                        isCorrect: true,
                                        userAnswer: q.answer,
                                        gainedExp: 1,
                                        damageTaken: 0,
                                    })),
                                };
                                localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify(autosave));
                            }"""
                        )
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                        if page.get_attribute("#input-typing-btn", "aria-pressed") == "true":
                            page.click("#input-typing-btn")
                        page.click("#autosave-resume-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                        # ボス3問正解で撃破
                        for hit in range(3):
                            _answer_current_choice(True)
                            page.click("#quiz-next-btn")
                            if hit < 2:
                                page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)

                        page.wait_for_selector("#view-result", state="visible", timeout=5000)
                        # 結果画面でフラグ切替して再描画しても二重カウントされないこと
                        page.locator('#result-item-list [data-flag-level="1"]').first.click()
                        page.click("#result-back-setup-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)

                        # 2. HP 1 で不正解 → 解説パネル → 「復活して街へ戻る →」→ HP 0 強制帰還（力尽きた回数 +1 & 💀力尽き ランキング記録）
                        page.evaluate("() => { localStorage.setItem('eigo_quest_hp_v1', '1'); }")
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        typing_pressed = page.get_attribute("#input-typing-btn", "aria-pressed")
                        if typing_pressed == "true":
                            page.click("#input-typing-btn")
                        page.click("#start-quiz-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        _answer_current_choice(False)
                        page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#revive-overlay", state="visible", timeout=5000)
                        page.click("#revive-continue-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)

                        # 3. 戦績画面にすべて反映されていることを確認
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        page.click("#br-tab-status")
                        page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        totals_text = page.locator("#br-totals-grid").inner_text()
                        assert "1階層" in totals_text, f"クリア階層数=1 が未反映: {totals_text}"
                        assert "2体" in totals_text, f"戦闘数=2（ボス1体重複なし+KO戦1体）が未反映: {totals_text}"
                        assert "1回" in totals_text, f"パーフェクト/力尽き回数が未反映: {totals_text}"

                        page.click("#br-tab-daily")
                        page.wait_for_selector("#br-panel-daily", state="visible", timeout=5000)
                        assert page.locator("#br-cal-detail-floors").inner_text().strip() == "1階層"
                        ranking_text = page.locator("#br-ranking-list").inner_text()
                        assert "冒険の洞窟" in ranking_text and "帰還" in ranking_text and "力尽き" in ranking_text, (
                            f"ランキングに通常帰還＆力尽きが反映されていません: {ranking_text}"
                        )

                        page.click("#br-tab-dex")
                        page.wait_for_selector("#br-panel-dex", state="visible", timeout=5000)
                        assert "踏破 1 / 100" in page.locator("#br-dex-progress-text").inner_text()
                        assert "冒険の洞窟" in page.locator("#br-dex-grid").inner_text()
                        page.click("#br-dex-bosses-btn")
                        assert "発見 1 / 100体" in page.locator("#br-dex-progress-text").inner_text()
                        assert "初回撃破：" in page.locator("#br-dex-grid").inner_text()

                        # 4. 「戦績をリセット」→ 新設データ初期化＆過去10回履歴保持
                        page.click("#br-tab-questions")
                        page.wait_for_selector("#br-panel-questions", state="visible", timeout=5000)
                        page.click("#records-reset-level-btn")
                        page.click("#br-tab-status")
                        page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        assert "0階層" in page.locator("#br-totals-grid").inner_text()
                        assert page.locator("#br-summary-answered").inner_text().strip() == "0問"
                        # 過去10回履歴（挑戦済み問題数）は保持されている
                        assert not page.locator("#br-summary-attempted").inner_text().startswith("0 /"), (
                            "戦績リセットで過去10回履歴まで消えています"
                        )
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "実戦闘（ボス撃破・結果フラグ再描画非重複・街帰還・HP0強制帰還・図鑑・戦績リセット）統合確認",
                    test_battle_record_real_flow_ko_and_reset,
                )

                def test_battle_record_responsive_and_xss():
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # XSS ペイロードを戦績データ・主人公名へ仕込んで全4タブ表示＆375/768/1280px横スクロール検証
                        page.evaluate(
                            """() => {
                                window.__xss = undefined;
                                localStorage.clear();
                                localStorage.setItem('eigo_quest_player_name_v1', '<img src=x onerror="window.__xss=8">');
                                localStorage.setItem('eigo_quest_battle_stats_v1', JSON.stringify({
                                    v: 1,
                                    totals: {
                                        clearedFloors: 3, totalBattles: 30, bestStreakBattles: 30,
                                        bossDefeats: 3, perfectClears: 1, defeats: 1,
                                        totalAnswered: 36, totalCorrect: 30
                                    },
                                    unlockedTitleMaxIndex: 3,
                                    daily: { '2026-12-15': { a: 36, c: 30, f: 3 } },
                                    ranking: [{
                                        id: 'xss_run',
                                        endedAt: Date.now(),
                                        clearedFloors: 3,
                                        battles: 30,
                                        bossDefeats: 3,
                                        perfectClears: 1,
                                        gainedExp: 250,
                                        lastDungeonId: 'd001',
                                        lastDungeonName: '<img src=x onerror="window.__xss=9">',
                                        lastFloorLabel: '<svg onload="window.__xss=10">',
                                        endReason: 'return'
                                    }],
                                    dungeons: { d001: { maxFloor: 3, clears: 3, firstAt: Date.now(), firstLv: 10 } },
                                    bosses: { b_d001: { defeats: 3, firstAt: Date.now(), firstLv: 10 } },
                                    currentRun: null,
                                    lastAnswerDateKey: '2026-12-15'
                                }));
                            }"""
                        )
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)

                        for width, height, lbl in [
                            (375, 812, "375px"),
                            (768, 1024, "768px"),
                            (1280, 800, "1280px"),
                        ]:
                            page.set_viewport_size({"width": width, "height": height})
                            for tab_sel in ("#br-tab-status", "#br-tab-daily", "#br-tab-dex", "#br-tab-questions"):
                                page.click(tab_sel)
                                page.wait_for_timeout(80)
                                ov = page.evaluate(
                                    "() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })"
                                )
                                assert ov["sw"] <= ov["cw"] + 1, (
                                    f"戦績画面({tab_sel} / {lbl})で横スクロール発生: {ov['sw']} > {ov['cw']}"
                                )

                        xss_flag = page.evaluate("() => window.__xss")
                        assert xss_flag is None, f"戦績画面で XSS が実行されました: window.__xss={xss_flag}"
                        page.click("#br-tab-daily")
                        assert page.locator("#br-ranking-list img").count() == 0, "ランキングに<img>が注入されました"
                        assert "<img" in page.locator("#br-ranking-list").inner_text()
                    finally:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "戦績画面 4タブ 375/768/1280px 横スクロールなし ＆ 戦績データ XSS 耐性",
                    test_battle_record_responsive_and_xss,
                )

                # -----------------------------------------------------------
                # 7. Task #35 ダークモード回帰テスト
                # -----------------------------------------------------------
                print("\n[7] Task #35 ダークモード回帰テスト（FOUC・OS追従・WCAG AA・全画面・シルエット・印刷）")

                def test_dark_mode_flow_and_resilience():
                    try:
                        # OS ダーク → 初回 system でダーク自動追従＆meta theme-color 更新
                        page.emulate_media(color_scheme="dark", media="screen")
                        page.evaluate("() => { localStorage.clear(); }")
                        page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        snap = page.evaluate(
                            """() => ({
                                theme: document.documentElement.dataset.theme,
                                mode: document.documentElement.dataset.themeMode,
                                meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
                            })"""
                        )
                        assert snap == {"theme": "dark", "mode": "system", "meta": "#0F172A"}, f"初回OSダーク追従NG: {snap}"
                        page.wait_for_selector("#theme-toggle-btn", state="visible", timeout=5000)
                        btn_text = page.locator("#theme-toggle-btn").inner_text().strip()
                        btn_aria = page.get_attribute("#theme-toggle-btn", "aria-label") or ""
                        assert btn_text == "🌓 自動", f"ボタン表記想定外: {btn_text}"
                        assert "現在ダーク" in btn_aria and "ダークに切替" in btn_aria, f"aria-label想定外: {btn_aria}"

                        # OS ライト変更を動的追従（system モード）
                        page.emulate_media(color_scheme="light")
                        page.wait_for_function("() => document.documentElement.dataset.theme === 'light'", timeout=5000)
                        assert page.evaluate(
                            "() => document.querySelector('meta[name=\"theme-color\"]')?.getAttribute('content')"
                        ) == "#1B62D6"

                        # 循環切替: system -> dark（固定・OSライト非追従・リロード永続化）
                        page.click("#theme-toggle-btn")
                        assert page.locator("#theme-toggle-btn").inner_text().strip() == "🌙 ダーク"
                        assert page.evaluate("() => document.documentElement.dataset.theme") == "dark"
                        page.emulate_media(color_scheme="light")
                        page.wait_for_timeout(80)
                        assert page.evaluate("() => document.documentElement.dataset.theme") == "dark"
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        fooc_snap = page.evaluate(
                            """() => ({
                                theme: document.documentElement.dataset.theme,
                                mode: document.documentElement.dataset.themeMode,
                                meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
                            })"""
                        )
                        assert fooc_snap == {"theme": "dark", "mode": "dark", "meta": "#0F172A"}, f"FOUC/永続化NG: {fooc_snap}"

                        # クイズ画面には #theme-toggle-btn を設置しない
                        page.click("#start-quiz-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        assert page.locator("#view-quiz #theme-toggle-btn").count() == 0, "クイズ画面にテーマ切替ボタンが混入"

                        # リセット操作（戦績・成績）後もダーク設定を維持
                        page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#records-open-btn", state="visible", timeout=5000)
                        page.click("#records-open-btn")
                        page.click("#br-tab-questions")
                        page.click("#records-reset-level-btn")
                        page.click("#records-reset-btn")
                        assert page.evaluate("() => JSON.parse(localStorage.getItem('eigo_quest_settings_v1') || '{}').theme") == "dark"
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#theme-toggle-btn", state="visible", timeout=5000)

                        # dark -> light（固定・OSダーク非追従）-> system
                        page.click("#theme-toggle-btn")
                        assert page.locator("#theme-toggle-btn").inner_text().strip() == "☀️ ライト"
                        page.emulate_media(color_scheme="dark")
                        page.wait_for_timeout(80)
                        assert page.evaluate("() => document.documentElement.dataset.theme") == "light"
                        page.click("#theme-toggle-btn")
                        assert page.locator("#theme-toggle-btn").inner_text().strip() == "🌓 自動"
                        assert page.evaluate("() => document.documentElement.dataset.theme") == "dark"

                        # 破損データ・XSSペイロード・極端長文字列は安全に system へフォールバック
                        bad_payloads = [
                            "{{{broken",
                            '{"theme":"<script>window.__xss=99</script>"}',
                            '{"theme":"' + ("A" * 500) + '"}',
                            '{"theme":123}',
                            '{"theme":{}}',
                        ]
                        page.emulate_media(color_scheme="light")
                        for raw in bad_payloads:
                            page.evaluate(
                                "(v) => { window.__xss = undefined; localStorage.setItem('eigo_quest_settings_v1', v); }",
                                raw,
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#theme-toggle-btn", state="visible", timeout=5000)
                            assert page.evaluate("() => window.__xss") is None, f"XSS実行検出: {raw}"
                            assert page.evaluate("() => document.documentElement.dataset.themeMode") == "system"
                            assert page.evaluate("() => document.documentElement.dataset.theme") == "light"
                    finally:
                        page.emulate_media(color_scheme="no-preference", media="screen")
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "FOUC防止・OS追従・循環切替・永続化・リセット維持・クイズ非設置・異常値/XSS耐性",
                    test_dark_mode_flow_and_resilience,
                )

                def test_dark_mode_responsive_silhouette_and_print():
                    try:
                        for theme_mode in ("light", "dark"):
                            page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                            page.evaluate(
                                "(m) => { localStorage.clear(); localStorage.setItem('eigo_quest_settings_v1', JSON.stringify({ theme: m })); }",
                                theme_mode,
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                            for w, h, lbl in [(375, 812, "375px"), (768, 1024, "768px"), (1280, 800, "1280px")]:
                                page.set_viewport_size({"width": w, "height": h})
                                ov = page.evaluate(
                                    "() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })"
                                )
                                assert ov["sw"] <= ov["cw"] + 1, f"{theme_mode}/setup/{lbl} 横スクロール: {ov}"

                                # 街画面上部3ボタン（44px以上・はみ出し/重なりなし）
                                rects = page.evaluate(
                                    """() => ['#theme-toggle-btn', '#records-open-btn', '#help-open-btn'].map((sel) => {
                                        const el = document.querySelector(sel);
                                        const r = el.getBoundingClientRect();
                                        return { sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height };
                                    })"""
                                )
                                for r in rects:
                                    assert r["height"] >= 43.5, f"{theme_mode}/{lbl} {r['sel']} 高さ不足: {r['height']}"
                                    assert r["right"] <= w + 1, f"{theme_mode}/{lbl} {r['sel']} 右端はみ出し: {r['right']} > {w}"
                                assert rects[0]["right"] <= rects[1]["left"] + 1, f"{theme_mode}/{lbl} テーマ/戦績ボタン重なり: {rects}"
                                assert rects[1]["right"] <= rects[2]["left"] + 1, f"{theme_mode}/{lbl} 戦績/ヘルプボタン重なり: {rects}"

                                # ヘルプモーダル＆クラウド競合モーダル
                                page.click("#help-open-btn")
                                page.wait_for_selector("#help-modal", state="visible", timeout=5000)
                                ov_help = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })")
                                assert ov_help["sw"] <= ov_help["cw"] + 1, f"{theme_mode}/help/{lbl} 横スクロール: {ov_help}"
                                page.click("#help-close-btn")

                                page.evaluate("() => { document.getElementById('cloud-conflict-modal').hidden = false; }")
                                ov_cc = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })")
                                assert ov_cc["sw"] <= ov_cc["cw"] + 1, f"{theme_mode}/cloud-modal/{lbl} 横スクロール: {ov_cc}"
                                page.evaluate("() => { document.getElementById('cloud-conflict-modal').hidden = true; }")

                            # 戦績画面4タブ＋図鑑両モード横スクロール確認（1280 & 375）
                            page.set_viewport_size({"width": 375, "height": 812})
                            page.click("#records-open-btn")
                            page.wait_for_selector("#view-records", state="visible", timeout=5000)
                            for tab_sel in ("#br-tab-status", "#br-tab-daily", "#br-tab-dex", "#br-tab-questions"):
                                page.click(tab_sel)
                                ov_rec = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })")
                                assert ov_rec["sw"] <= ov_rec["cw"] + 1, f"{theme_mode}/{tab_sel}/375px 横スクロール: {ov_rec}"

                            # ダークモード時の未撃破ボスシルエット invert(1) ＆ <img> 0件 ＆ 印刷ライト強制
                            if theme_mode == "dark":
                                page.click("#br-tab-dex")
                                page.click("#br-dex-bosses-btn")
                                assert page.locator("#br-dex-grid img").count() == 0, "未撃破ボスに <img> が存在"
                                dark_filter = page.evaluate(
                                    "() => getComputedStyle(document.querySelector('.br-boss-art.is-silhouette svg')).filter"
                                )
                                assert "invert(1)" in dark_filter, f"ダーク時の未撃破シルエットフィルタ想定外: {dark_filter}"

                                page.emulate_media(media="print")
                                page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
                                page.wait_for_timeout(80)
                                print_info = page.evaluate(
                                    """() => ({
                                        bg: getComputedStyle(document.body).backgroundColor,
                                        color: getComputedStyle(document.body).color,
                                        svgFilter: getComputedStyle(document.querySelector('.br-boss-art.is-silhouette svg')).filter
                                    })"""
                                )
                                assert print_info["bg"] == "rgb(255, 255, 255)", f"印刷時背景が白でない: {print_info}"
                                assert print_info["color"] == "rgb(17, 24, 39)", f"印刷時文字色が黒でない: {print_info}"
                                assert "invert(1)" not in print_info["svgFilter"], f"印刷時シルエットinvertが残存: {print_info}"
                                page.emulate_media(media="screen")

                            # クイズ画面（選択式回答）と結果画面
                            page.click("#records-back-setup-btn")
                            page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                            page.click("#start-quiz-btn")
                            page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                            ov_quiz = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })")
                            assert ov_quiz["sw"] <= ov_quiz["cw"] + 1, f"{theme_mode}/quiz/375px 横スクロール: {ov_quiz}"
                    finally:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.emulate_media(color_scheme="no-preference", media="screen")
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "ライト/ダーク × 375/768/1280px 全主要画面・3ボタン44px非重複・未撃破シルエット・印刷ライト出力",
                    test_dark_mode_responsive_silhouette_and_print,
                )

                def test_wcag_aa_contrast_light_and_dark():
                    contrast_js = """(selectors) => {
                        function parseRgba(str) {
                            const m = String(str || '').match(/rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,/\\s]+([\\d.]+))?\\s*\\)/i);
                            if (!m) return null;
                            return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
                        }
                        function blend(fg, bg) {
                            const a = fg[3];
                            return [
                                fg[0] * a + bg[0] * (1 - a),
                                fg[1] * a + bg[1] * (1 - a),
                                fg[2] * a + bg[2] * (1 - a),
                                1,
                            ];
                        }
                        function lum(c) {
                            const ch = [c[0], c[1], c[2]].map((v) => {
                                const s = v / 255;
                                return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
                            });
                            return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
                        }
                        function ratio(fg, bg) {
                            const l1 = lum(fg);
                            const l2 = lum(bg);
                            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                        }
                        function effectiveBgs(el) {
                            const chain = [];
                            let cur = el;
                            while (cur && cur.nodeType === 1) {
                                chain.push(cur);
                                cur = cur.parentElement;
                            }
                            const isPrint = window.matchMedia && window.matchMedia('print').matches;
                            const base = !isPrint && document.documentElement.dataset.theme === 'dark'
                                ? [11, 17, 30, 1]
                                : [255, 255, 255, 1];
                            let bgs = [base];
                            for (let i = chain.length - 1; i >= 0; i -= 1) {
                                const cs = getComputedStyle(chain[i]);
                                const bgCol = parseRgba(cs.backgroundColor);
                                if (bgCol && bgCol[3] > 0) {
                                    bgs = bgCol[3] >= 0.999 ? [bgCol] : bgs.map((b) => blend(bgCol, b));
                                }
                                const bgImg = cs.backgroundImage || '';
                                if (bgImg.includes('linear-gradient')) {
                                    const stops = (bgImg.match(/rgba?\\([^)]+\\)/gi) || [])
                                        .map(parseRgba)
                                        .filter((sc) => sc && sc[3] > 0);
                                    if (stops.length > 0) {
                                        const next = [];
                                        for (const sc of stops) {
                                            if (sc[3] >= 0.999) {
                                                next.push(sc);
                                            } else {
                                                for (const b of bgs) next.push(blend(sc, b));
                                            }
                                        }
                                        if (next.length > 0) bgs = next;
                                    }
                                }
                            }
                            return bgs;
                        }
                        return selectors.map((sel) => {
                            const el = document.querySelector(sel);
                            if (!el) return { sel, missing: true };
                            const cs = getComputedStyle(el);
                            const fgRaw = parseRgba(cs.color);
                            const bgs = effectiveBgs(el);
                            let minRatio = null;
                            let worstBg = bgs[0];
                            for (const bg of bgs) {
                                const fg = fgRaw ? blend(fgRaw, bg) : [0, 0, 0, 1];
                                const r = ratio(fg, bg);
                                if (minRatio === null || r < minRatio) {
                                    minRatio = r;
                                    worstBg = bg;
                                }
                            }
                            const minBgLum = Math.min(...bgs.map(lum));
                            return { sel, ratio: Number(minRatio.toFixed(2)), bgLum: Number(minBgLum.toFixed(3)), fg: cs.color, bg: `rgb(${worstBg.slice(0,3).map(Math.round).join(',')})` };
                        });
                    }"""
                    def set_media_and_wait(media_type):
                        page.emulate_media(media=media_type)
                        page.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
                        page.wait_for_timeout(80)

                    def assert_dark_print(selectors):
                        try:
                            set_media_and_wait("print")
                            items = page.evaluate(contrast_js, selectors)
                        finally:
                            set_media_and_wait("screen")
                        for item in items:
                            assert not item.get("missing"), f"dark 印刷時要素未発見: {item['sel']}"
                            assert item["bgLum"] >= 0.5, f"dark 印刷時暗背景残留 {item}"
                            assert item["ratio"] >= 4.5, f"dark 印刷時コントラスト不足 {item}"

                    try:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        for theme_mode in ("light", "dark"):
                            page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                            page.evaluate(
                                """(m) => {
                                    localStorage.clear();
                                    localStorage.setItem('eigo_quest_settings_v1', JSON.stringify({ theme: m }));
                                    const now = new Date();
                                    const y = now.getUTCFullYear();
                                    const mo = String(now.getUTCMonth() + 1).padStart(2, '0');
                                    const daily = {};
                                    daily[`${y}-${mo}-01`] = { a: 3, c: 2, f: 0 };
                                    daily[`${y}-${mo}-02`] = { a: 15, c: 12, f: 1 };
                                    daily[`${y}-${mo}-03`] = { a: 40, c: 32, f: 2 };
                                    daily[`${y}-${mo}-04`] = { a: 70, c: 60, f: 3 };
                                    localStorage.setItem('eigo_quest_battle_stats_v1', JSON.stringify({
                                        v: 1,
                                        totals: { clearedFloors: 6, totalBattles: 12, bestStreakBattles: 6, bossDefeats: 6, perfectClears: 2, defeats: 0, totalAnswered: 128, totalCorrect: 106 },
                                        daily,
                                        dungeons: { d001: { maxFloor: 3, clears: 1, firstAt: Date.now(), firstLv: 1 } },
                                        bosses: {},
                                        ranking: [{
                                            id: 'print_top1',
                                            endedAt: Date.now(),
                                            clearedFloors: 6,
                                            battles: 12,
                                            bossDefeats: 6,
                                            perfectClears: 2,
                                            gainedExp: 320,
                                            lastDungeonId: 'd001',
                                            lastDungeonName: '冒険の洞窟',
                                            lastFloorLabel: '地下6階',
                                            endReason: 'return'
                                        }]
                                    }));
                                }""",
                                theme_mode,
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                            # クラウドステータスをテスト表示
                            page.evaluate("() => { document.getElementById('cloud-sync-controls').hidden = false; }")
                            setup_selectors = [
                                "body",
                                ".panel-subtitle",
                                "#start-quiz-btn",
                                "#chapters-select-all",
                                "#theme-toggle-btn",
                                ".launch-count",
                                ".launch-hint",
                                "#cloud-sync-status",
                            ]
                            res = page.evaluate(contrast_js, setup_selectors)
                            for item in res:
                                assert not item.get("missing"), f"{theme_mode} 要素未発見: {item['sel']}"
                                assert item["ratio"] >= 4.5, f"{theme_mode} コントラスト不足 {item}"

                            for cls in ("is-synced", "is-syncing", "is-offline", "is-error"):
                                page.evaluate(
                                    "(c) => { const el = document.getElementById('cloud-sync-status'); el.className = 'cloud-sync-status ' + c; el.textContent = '状態'; }",
                                    cls,
                                )
                                r = page.evaluate(contrast_js, ["#cloud-sync-status"])[0]
                                assert r["ratio"] >= 4.5, f"{theme_mode} cloud {cls} コントラスト不足 {r}"

                            if theme_mode == "dark":
                                page.evaluate("() => { document.getElementById('autosave-banner').hidden = false; }")
                                try:
                                    assert_dark_print([
                                        "#setup-match-hint",
                                        ".autosave-banner",
                                        ".autosave-banner-title",
                                        ".autosave-banner-detail",
                                    ])
                                finally:
                                    page.evaluate("() => { document.getElementById('autosave-banner').hidden = true; }")

                            # 戦績画面（カレンダー 5段階 + ランキング1位 + 完全踏破カード + 未撃破シルエット + .btn-accent + ダーク時 .btn-danger-outline）
                            page.click("#records-open-btn")
                            page.wait_for_selector("#view-records", state="visible", timeout=5000)
                            page.click("#br-tab-daily")
                            page.wait_for_selector("#br-cal-grid .br-cal-cell.is-lv4", state="visible", timeout=5000)
                            cal_res = page.evaluate(
                                contrast_js,
                                [
                                    ".br-cal-cell:not(.is-lv1):not(.is-lv2):not(.is-lv3):not(.is-lv4)",
                                    ".br-cal-cell.is-lv1",
                                    ".br-cal-cell.is-lv2",
                                    ".br-cal-cell.is-lv3",
                                    ".br-cal-cell.is-lv4",
                                ],
                            )
                            for item in cal_res:
                                assert not item.get("missing"), f"{theme_mode} カレンダーセル未発見: {item['sel']}"
                                assert item["ratio"] >= 4.5, f"{theme_mode} カレンダーコントラスト不足 {item}"

                            if theme_mode == "dark":
                                page.wait_for_selector(".br-rank-card.is-top1", state="visible", timeout=5000)
                                assert_dark_print([
                                    ".br-cal-cell.is-lv1",
                                    ".br-cal-cell.is-lv2",
                                    ".br-rank-card.is-top1",
                                ])

                            page.click("#br-tab-dex")
                            page.click("#br-dex-dungeons-btn")
                            page.wait_for_selector(".br-dex-card.is-complete .br-dex-card-head", state="visible", timeout=5000)
                            dex_head = page.evaluate(contrast_js, [".br-dex-card.is-complete .br-dex-card-head"])[0]
                            assert not dex_head.get("missing"), f"{theme_mode} 完全踏破カードヘッダー未発見"
                            assert dex_head["ratio"] >= 4.5, f"{theme_mode} 完全踏破カードヘッダーコントラスト不足 {dex_head}"

                            if theme_mode == "dark":
                                assert_dark_print([
                                    ".br-dex-card.is-complete .br-dex-card-head",
                                    ".br-dex-card.is-complete .br-dex-title",
                                ])
                                page.click("#br-dex-bosses-btn")
                                page.wait_for_selector(".br-boss-art.is-silhouette svg", state="visible", timeout=5000)
                                try:
                                    set_media_and_wait("print")
                                    print_sil_bg = page.evaluate(contrast_js, [".br-boss-art.is-silhouette"])[0]
                                    print_sil_filter = page.evaluate(
                                        "() => getComputedStyle(document.querySelector('.br-boss-art.is-silhouette svg')).filter"
                                    )
                                finally:
                                    set_media_and_wait("screen")
                                assert not print_sil_bg.get("missing"), "dark 印刷時 .br-boss-art.is-silhouette 未発見"
                                assert print_sil_bg["bgLum"] >= 0.5, f"dark 印刷時シルエット暗背景残留: {print_sil_bg}"
                                assert "invert(1)" not in print_sil_filter, f"dark 印刷時シルエットinvert(1)残留: {print_sil_filter}"

                            page.click("#br-tab-questions")
                            page.evaluate("() => { document.getElementById('records-practice-weak-btn').hidden = false; }")
                            btn_sels = ["#records-practice-weak-btn"]
                            if theme_mode == "dark":
                                btn_sels.append("#records-reset-level-btn")
                            btn_res = page.evaluate(contrast_js, btn_sels)
                            for item in btn_res:
                                assert item["ratio"] >= 4.5, f"{theme_mode} ボタンコントラスト不足 {item}"

                            # クイズ画面（タグ・3色フラグ・未選択フラグ・戦績ボタン・ピンチバッジ・フィードバックノート・EXPバッジ）
                            page.click("#records-back-setup-btn")
                            page.click("#start-quiz-btn")
                            page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                            # 未選択状態のフラグボタンを先に計測
                            page.evaluate(
                                """() => {
                                    document.getElementById('quiz-flag-btn-1').classList.remove('is-active');
                                    document.getElementById('quiz-flag-btn-2').classList.remove('is-active');
                                    document.getElementById('quiz-flag-btn-3').classList.remove('is-active');
                                }"""
                            )
                            unsel_flag = page.evaluate(contrast_js, ["#quiz-flag-btn-1"])[0]
                            assert not unsel_flag.get("missing") and unsel_flag["ratio"] >= 4.5, (
                                f"{theme_mode} 未選択フラグコントラスト不足 {unsel_flag}"
                            )
                            page.evaluate(
                                """() => {
                                    document.getElementById('quiz-pos-tag').hidden = false;
                                    document.getElementById('quiz-flag-btn-1').classList.add('is-active');
                                    document.getElementById('quiz-flag-btn-2').classList.add('is-active');
                                    document.getElementById('quiz-flag-btn-3').classList.add('is-active');
                                    document.getElementById('quiz-low-hp-badge').hidden = false;
                                    const note = document.getElementById('feedback-note');
                                    document.getElementById('quiz-feedback-panel').hidden = false;
                                    note.hidden = false;
                                    note.textContent = 'テスト注記';
                                    const badge = document.getElementById('judge-exp-badge');
                                    badge.hidden = false;
                                    badge.className = 'judge-exp-badge';
                                    badge.textContent = '+10 EXP';
                                    if (document.documentElement.dataset.theme === 'dark') {
                                        const dt = document.getElementById('drop-toast');
                                        dt.hidden = false;
                                        dt.className = 'drop-toast is-rare';
                                        const lt = document.getElementById('levelup-toast');
                                        lt.hidden = false;
                                        const buffs = document.getElementById('quiz-active-buffs');
                                        buffs.innerHTML = '<span class="buff-pill is-overdrive">倍</span><span class="buff-pill is-streak">連</span>';
                                    }
                                }"""
                            )
                            quiz_sels = [
                                "#quiz-chapter-tag",
                                "#quiz-pos-tag",
                                "#quiz-records-btn",
                                "#quiz-flag-btn-1",
                                "#quiz-flag-btn-2",
                                "#quiz-flag-btn-3",
                                "#quiz-low-hp-badge",
                                "#feedback-note",
                                "#judge-exp-badge",
                            ]
                            if theme_mode == "dark":
                                quiz_sels.extend([
                                    "#drop-toast",
                                    "#levelup-toast",
                                    ".levelup-toast .levelup-kicker",
                                    ".buff-pill.is-overdrive",
                                    ".buff-pill.is-streak",
                                ])
                            quiz_res = page.evaluate(contrast_js, quiz_sels)
                            for item in quiz_res:
                                assert not item.get("missing"), f"{theme_mode} クイズ要素未発見: {item['sel']}"
                                assert item["ratio"] >= 4.5, f"{theme_mode} クイズ要素コントラスト不足 {item}"

                            badge_variants = ["has-bonus"]
                            if theme_mode == "dark":
                                badge_variants.extend(["is-damage", "is-blocked"])
                            for bcls in badge_variants:
                                page.evaluate(
                                    "(c) => { const b = document.getElementById('judge-exp-badge'); b.className = 'judge-exp-badge ' + c; }",
                                    bcls,
                                )
                                br = page.evaluate(contrast_js, ["#judge-exp-badge"])[0]
                                assert br["ratio"] >= 4.5, f"{theme_mode} #judge-exp-badge.{bcls} コントラスト不足 {br}"
                                if theme_mode == "dark" and bcls in ("is-damage", "is-blocked"):
                                    assert br["bg"] != "rgb(31, 42, 61)", f"dark #judge-exp-badge.{bcls} がベース色で上書きされている: {br}"
                            page.evaluate(
                                """() => {
                                    const badge = document.getElementById('judge-exp-badge');
                                    badge.hidden = true;
                                    badge.className = 'judge-exp-badge';
                                    document.getElementById('quiz-low-hp-badge').hidden = true;
                                    document.getElementById('quiz-active-buffs').textContent = '';
                                    document.getElementById('drop-toast').hidden = true;
                                    document.getElementById('levelup-toast').hidden = true;
                                }"""
                            )
                    finally:
                        page.emulate_media(color_scheme="no-preference", media="screen")
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "WCAG AA 4.5:1 コントラスト比自動実測（ライト・ダーク双方）",
                    test_wcag_aa_contrast_light_and_dark,
                )

                # -----------------------------------------------------------
                # 7.5 Task #36〜#40 回帰・統合テスト
                # -----------------------------------------------------------
                print("\n[7.5] Task #36〜#40 回帰・統合テスト（差分下線・攻略中戦績・KO解説・3段階フラグ・ピンチ演出）")

                def test_task36_choice_diff_underline():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        def seed_and_resume_q(pattern_id, input_mode="choice", items=None):
                            page.evaluate(
                                """({ patternId, inputMode, items }) => {
                                    localStorage.clear();
                                    window.__xss = undefined;
                                    localStorage.setItem('eigo_quest_hp_v1', '10');
                                    if (items) localStorage.setItem('eigo_quest_items_v1', JSON.stringify(items));
                                    const chapters = window.EigoQuestionBank.getChapters();
                                    const allQ = window.EigoGrading.buildQuestionPool(
                                        chapters,
                                        chapters.map((c) => c.id),
                                        [patternId]
                                    );
                                    const q = allQ.find((cand) => {
                                        if (inputMode === 'typing') return true;
                                        const ch = window.EigoGrading.generateChoices(
                                            cand,
                                            chapters,
                                            chapters.map((c) => c.id)
                                        );
                                        return window.EigoGrading.computeChoiceDiffSegments(ch, cand.pattern.answerLang) !== null;
                                    }) || allQ[0];
                                    const autosave = {
                                        v: 1,
                                        savedAt: Date.now(),
                                        questionKeys: [q.key],
                                        currentIndex: 0,
                                        answered: false,
                                        questionInputModes: [inputMode],
                                        isMixedInputMode: false,
                                        studyMode: 'normal',
                                        recordHistory: false,
                                        totalGainedExp: 0,
                                        dungeonState: null,
                                        dungeonStreak: 1,
                                        buffs: {
                                            overdrive: { active: false, guaranteedLeft: 0 },
                                            darkAegis: { active: false, guaranteedLeft: 0 },
                                        },
                                        bossHp: 0,
                                        bossMaxHp: 0,
                                        bossAccumulatedExp: 0,
                                        bossIntroShown: false,
                                        bossEngaged: false,
                                        questionMonsters: {},
                                        results: [],
                                    };
                                    localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify(autosave));
                                }""",
                                {"patternId": pattern_id, "inputMode": input_mode, "items": items},
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                            page.click("#autosave-resume-btn")

                        # 1. 英文→和訳・和文→英訳で .choice-diff 表示＆スタイル確認
                        for pat in ("en_to_ja_sentence", "ja_to_en_sentence"):
                            seed_and_resume_q(pat, "choice", {"delete_half": 1})
                            page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                            assert page.locator("#quiz-choices-area .choice-diff").count() > 0, f"{pat} に差分下線がありません"
                            style_info = page.evaluate(
                                """() => {
                                    const el = document.querySelector('#quiz-choices-area .choice-diff');
                                    const cs = getComputedStyle(el);
                                    return {
                                        line: cs.textDecorationLine,
                                        thick: cs.textDecorationThickness,
                                        offset: cs.textUnderlineOffset,
                                    };
                                }"""
                            )
                            assert "underline" in style_info["line"], f"下線なし: {style_info}"
                            assert style_info["thick"] == "2px", f"下線太さ != 2px: {style_info}"
                            assert style_info["offset"] == "3px", f"下線オフセット != 3px: {style_info}"

                            # delete_half 中は下線の集合・件数が固定維持される
                            before_diffs = page.evaluate(
                                "() => Array.from(document.querySelectorAll('#quiz-choices-area .choice-diff')).map((e) => e.textContent)"
                            )
                            page.click("#quiz-item-toggle-btn")
                            page.locator('[data-item-id="delete_half"]').click()
                            page.wait_for_timeout(120)
                            assert page.locator(".choice-btn.is-flash-eliminated").count() == 2
                            during_diffs = page.evaluate(
                                "() => Array.from(document.querySelectorAll('#quiz-choices-area .choice-diff')).map((e) => e.textContent)"
                            )
                            assert before_diffs == during_diffs, "delete_half 中に差分下線が変化しました"

                            # 横スクロールなし
                            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
                            assert not overflow, f"375px 幅で {pat} に横スクロール発生"

                            # 回答後の currentColor 一致（ライト／ダーク両方）
                            for mode in ("light", "dark"):
                                page.evaluate("(m) => { document.documentElement.dataset.theme = m; }", mode)
                                if mode == "light":
                                    page.click("#choice-btn-1")
                                    page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                                color_check = page.evaluate(
                                    """() => Array.from(document.querySelectorAll('#quiz-choices-area .choice-diff')).map((el) => {
                                        const cs = getComputedStyle(el);
                                        return { deco: cs.textDecorationColor, color: cs.color };
                                    })"""
                                )
                                assert all(c["deco"] == c["color"] for c in color_check), (
                                    f"{mode} 回答後 currentColor 不一致: {color_check}"
                                )

                        # 2. 単語問題（選択式＆spell_rewrite後）は差分下線 0 件
                        seed_and_resume_q("en_to_ja_word", "choice")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        assert page.locator("#quiz-choices-area .choice-diff").count() == 0, "単語選択式に下線が混入"

                        seed_and_resume_q("ja_to_en_word", "typing", {"spell_rewrite": 1})
                        page.wait_for_selector("#quiz-typing-input", state="visible", timeout=5000)
                        page.click("#quiz-item-toggle-btn")
                        page.locator('[data-item-id="spell_rewrite"]').click()
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        assert page.locator("#quiz-choices-area .choice-diff").count() == 0, "単語 spell_rewrite 後に下線が混入"

                        # 3. 文章入力式＋spell_rewrite で生成4択と差分下線描画が一致すること
                        seed_and_resume_q("ja_to_en_sentence", "typing", {"spell_rewrite": 1})
                        page.wait_for_selector("#quiz-typing-input", state="visible", timeout=5000)
                        page.click("#quiz-item-toggle-btn")
                        page.locator('[data-item-id="spell_rewrite"]').click()
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        rewrite_check = page.evaluate(
                            """() => {
                                const btns = Array.from(document.querySelectorAll('#quiz-choices-area .choice-btn'));
                                const texts = btns.map((b) => b.querySelector(':scope > span:last-child').textContent);
                                const segs = window.EigoGrading.computeChoiceDiffSegments(texts, 'en');
                                const expectedCount = segs
                                    ? segs.reduce((sum, list) => sum + list.filter((s) => s.isDiff).length, 0)
                                    : 0;
                                const actualCount = document.querySelectorAll('#quiz-choices-area .choice-diff').length;
                                return { expectedCount, actualCount, imgCount: document.querySelectorAll('#quiz-choices-area img').length };
                            }"""
                        )
                        assert rewrite_check["expectedCount"] > 0, (
                            f"spell_rewrite 後の差分下線期待件数が 0 件です: {rewrite_check}"
                        )
                        assert rewrite_check["actualCount"] == rewrite_check["expectedCount"], (
                            f"spell_rewrite 後の差分下線数が不一致: {rewrite_check}"
                        )
                        assert rewrite_check["imgCount"] == 0, f"選択肢に img 要素が生成されました: {rewrite_check}"

                        # 4. XSS ペイロードを実 DOM 描画（renderChoiceButtons → renderChoiceLabelHtml）へ通して安全確認
                        seed_and_resume_q("ja_to_en_sentence", "typing", {"spell_rewrite": 1})
                        page.wait_for_selector("#quiz-typing-input", state="visible", timeout=5000)
                        xss_payload = "<img src=x onerror=window.__xss=1>"
                        page.evaluate(
                            """(payload) => {
                                window.__xss = undefined;
                                window.__origGenerateChoices = window.EigoGrading.generateChoices;
                                window.__origGetPreferredChoices = window.EigoGrading.getPreferredChoices;
                                window.EigoGrading.getPreferredChoices = () => null;
                                window.EigoGrading.generateChoices = () => [
                                    'I like ' + payload + '.',
                                    'I hate ' + payload + '.',
                                    'You like ' + payload + '.',
                                    'We like ' + payload + '.',
                                ];
                            }""",
                            xss_payload,
                        )
                        try:
                            page.click("#quiz-item-toggle-btn")
                            page.locator('[data-item-id="spell_rewrite"]').click()
                            page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                            dom_xss_res = page.evaluate(
                                """() => ({
                                    imgCount: document.querySelectorAll('#quiz-choices-area img').length,
                                    diffCount: document.querySelectorAll('#quiz-choices-area .choice-diff').length,
                                    text: document.getElementById('quiz-choices-area').textContent || '',
                                    xss: window.__xss,
                                })"""
                            )
                            assert dom_xss_res["imgCount"] == 0, f"XSS ペイロードで img 要素が生成されました: {dom_xss_res}"
                            assert dom_xss_res["xss"] is None, f"XSS ペイロードが実行されました: {dom_xss_res}"
                            assert dom_xss_res["diffCount"] > 0, f"XSS テストで差分下線分岐を通っていません: {dom_xss_res}"
                            assert xss_payload in dom_xss_res["text"], f"エスケープ後の元文字列が保持されていません: {dom_xss_res}"
                        finally:
                            page.evaluate(
                                """() => {
                                    if (window.__origGenerateChoices) {
                                        window.EigoGrading.generateChoices = window.__origGenerateChoices;
                                        delete window.__origGenerateChoices;
                                    }
                                    if (window.__origGetPreferredChoices) {
                                        window.EigoGrading.getPreferredChoices = window.__origGetPreferredChoices;
                                        delete window.__origGetPreferredChoices;
                                    }
                                }"""
                            )
                    finally:
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "Task #36: 文章4択の差分下線・単語除外・delete_half固定・回答後currentColor(ライト/ダーク)・XSS安全",
                    test_task36_choice_diff_underline,
                )

                def test_task37_records_during_dungeon():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # 街画面で一旦タブ④「問題一覧」を開く → 戻る
                        page.evaluate("() => { localStorage.setItem('eigo_quest_hp_v1', '2'); localStorage.setItem('eigo_quest_items_v1', JSON.stringify({ grimoire_flash: 1 })); }")
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert "街に戻る" in page.locator("#records-back-setup-btn").inner_text()
                        page.click("#br-tab-questions")
                        page.wait_for_selector("#br-panel-questions", state="visible", timeout=5000)
                        assert not page.locator("#br-tab-questions").is_disabled()
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)

                        # 文字入力式のみで開始して途中入力＋アイテム展開状態を検証
                        if page.get_attribute("#input-choice-btn", "aria-pressed") == "true":
                            page.click("#input-choice-btn")
                        if page.get_attribute("#input-typing-btn", "aria-pressed") == "false":
                            page.click("#input-typing-btn")
                        page.click("#start-quiz-btn")
                        page.wait_for_selector("#quiz-typing-input", state="visible", timeout=5000)

                        # 375px タップ領域・横スクロール確認
                        rec_btn_box = page.locator("#quiz-records-btn").bounding_box()
                        assert rec_btn_box["width"] >= 44 and rec_btn_box["height"] >= 44, f"🏆ボタンサイズ不足: {rec_btn_box}"
                        assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
                        assert page.locator("#low-hp-vignette").is_visible(), "HP2 クイズ画面でビネット非表示"
                        assert page.locator("#quiz-low-hp-badge").is_visible(), "HP2 クイズ画面でピンチバッジ非表示"

                        page.fill("#quiz-typing-input", "my draft answer")
                        # grimoire_flash ポップアップ表示中に戦績遷移→即非表示も検証
                        page.click("#quiz-item-toggle-btn")
                        page.wait_for_selector("#quiz-item-dropdown", state="visible", timeout=5000)
                        page.locator('[data-item-id="grimoire_flash"]').click()
                        page.wait_for_selector("#hint-flash-popup", state="visible", timeout=5000)
                        page.click("#quiz-item-toggle-btn")
                        page.wait_for_selector("#quiz-item-dropdown", state="visible", timeout=5000)
                        timer_before = page.locator("#quiz-timer-text").inner_text()

                        # 🏆 戦績へ遷移
                        page.click("#quiz-records-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert page.locator("#hint-flash-popup").is_hidden(), "戦績画面で grimoire_flash ポップアップが残留"
                        assert page.locator("#br-panel-questions").is_visible(), "攻略中の初期タブが学習記録ではありません"
                        assert page.locator("#br-questions-locked-notice").is_visible(), "ロック案内が非表示"
                        assert not page.locator("#br-questions-content").is_visible(), "攻略中に問題一覧内容が可視"
                        assert page.locator("#br-tab-questions").is_disabled(), "攻略中に学習記録タブがロックされていません"
                        assert page.locator("#br-tab-questions").inner_text().strip() == "🔒 学習記録"
                        assert page.locator("#br-dungeon-lock-banner").is_visible(), "ロック案内バナー非表示"
                        assert "学習記録" in page.locator("#br-dungeon-lock-banner").inner_text()
                        assert not page.locator("#records-reset-level-btn").is_visible()
                        assert not page.locator("#records-reset-btn").is_visible()
                        assert not page.locator("#records-practice-weak-btn").is_visible()
                        assert "クイズに戻る" in page.locator("#records-back-setup-btn").inner_text()
                        assert not page.locator("#low-hp-vignette").is_visible(), "戦績画面でビネットが残留"
                        assert not page.locator("#quiz-low-hp-badge").is_visible(), "戦績画面でバッジが残留"

                        # プログラム迂回で setActiveTab('questions') を呼んでもロック案内維持
                        active_tab = page.evaluate("() => { window.EigoBattleRecordUI.setActiveTab('questions'); return window.EigoBattleRecordUI.getActiveTab(); }")
                        assert active_tab == "questions", f"攻略中の active_tab が不正です: {active_tab}"
                        assert not page.locator("#br-questions-content").is_visible()
                        assert page.locator("#br-questions-locked-notice").is_visible()

                        # 1.1秒待機してもタイマーが停止していること
                        page.wait_for_timeout(1100)
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        assert page.locator("#quiz-item-dropdown").is_hidden(), "復帰後にアイテムプルダウンが開いたまま"
                        assert page.locator("#hint-flash-popup").is_hidden(), "復帰後に grimoire_flash ポップアップが残留"
                        assert page.input_value("#quiz-typing-input") == "my draft answer", "途中入力が消失"
                        assert page.locator("#quiz-timer-text").inner_text() == timer_before, (
                            f"戦績閲覧中にタイマーが進みました: {timer_before} -> {page.locator('#quiz-timer-text').inner_text()}"
                        )
                        assert page.locator("#low-hp-vignette").is_visible(), "クイズ復帰後にビネット未復帰"
                        assert page.locator("#quiz-low-hp-badge").is_visible(), "クイズ復帰後にバッジ未復帰"

                        # 復帰後にタイマーのカウントダウンが再開されること
                        page.wait_for_timeout(2200)
                        timer_resumed = page.locator("#quiz-timer-text").inner_text()
                        assert timer_resumed != timer_before, (
                            f"クイズ復帰後にタイマーが再開されていません: {timer_before} -> {timer_resumed}"
                        )

                        # 回答済みフィードバック表示中に戦績→復帰しても状態維持＆タイマー再開しない
                        # （HP 2 のままだとランダムダメージ 2〜3 で KO になり #quiz-records-btn が無効化されるため先に回復）
                        page.evaluate("() => window.EigoStorage.healHp(8)")
                        page.fill("#quiz-typing-input", "wrong answer for records check")
                        page.click("#quiz-typing-submit")
                        page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                        timer_answered = page.locator("#quiz-timer-text").inner_text()
                        page.click("#quiz-records-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        page.wait_for_timeout(1100)
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        assert page.locator("#quiz-feedback-panel").is_visible(), "回答済みパネルが消失"
                        assert page.locator("#quiz-timer-text").inner_text() == timer_answered, (
                            f"回答済み復帰後にタイマーが変化しました: {timer_answered} -> {page.locator('#quiz-timer-text').inner_text()}"
                        )

                        # 768px / 1280px でも横スクロールなし
                        for w in (375, 768, 1280):
                            page.set_viewport_size({"width": w, "height": 800})
                            assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth"), f"{w}px 横スクロール発生"

                        # delete_half 消去解除＆回答直後の 480ms 遅延 TTS 抑止（ja_to_en_sentence で確定検証）
                        page.set_viewport_size({"width": 375, "height": 812})
                        page.evaluate(
                            """() => {
                                localStorage.clear();
                                localStorage.setItem('eigo_quest_hp_v1', '10');
                                localStorage.setItem('eigo_quest_items_v1', JSON.stringify({ delete_half: 1 }));
                                const chapters = window.EigoQuestionBank.getChapters();
                                const allQ = window.EigoGrading.buildQuestionPool(
                                    chapters,
                                    chapters.map((c) => c.id),
                                    ['ja_to_en_sentence']
                                );
                                const q = allQ[0];
                                localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify({
                                    v: 1,
                                    savedAt: Date.now(),
                                    questionKeys: [q.key],
                                    currentIndex: 0,
                                    answered: false,
                                    questionInputModes: ['choice'],
                                    isMixedInputMode: false,
                                    studyMode: 'normal',
                                    recordHistory: false,
                                    totalGainedExp: 0,
                                    dungeonState: null,
                                    dungeonStreak: 1,
                                    buffs: {
                                        overdrive: { active: false, guaranteedLeft: 0 },
                                        darkAegis: { active: false, guaranteedLeft: 0 },
                                    },
                                    bossHp: 0,
                                    bossMaxHp: 0,
                                    bossAccumulatedExp: 0,
                                    bossIntroShown: false,
                                    bossEngaged: false,
                                    questionMonsters: {},
                                    results: [],
                                }));
                            }"""
                        )
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                        page.click("#autosave-resume-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        page.click("#quiz-item-toggle-btn")
                        page.locator('[data-item-id="delete_half"]').click()
                        assert page.locator(".choice-btn.is-flash-eliminated").count() == 2, "delete_half の消去表示が出ませんでした"
                        page.click("#quiz-records-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert page.locator(".choice-btn.is-flash-eliminated").count() == 0, "戦績遷移時に delete_half 表示が解除されていません"
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        assert page.locator(".choice-btn.is-flash-eliminated").count() == 0, "復帰後に delete_half 表示が残留しています"

                        page.evaluate(
                            """() => {
                                window.__spoken = [];
                                window.__origSpeakEnglish = window.EigoGrading.speakEnglish;
                                window.EigoGrading.speakEnglish = (t) => window.__spoken.push(t);
                            }"""
                        )
                        try:
                            page.click("#choice-btn-1")
                            page.click("#quiz-records-btn")
                            page.wait_for_selector("#view-records", state="visible", timeout=5000)
                            page.wait_for_timeout(700)
                            spoken = page.evaluate("() => window.__spoken")
                            assert spoken == [], f"戦績画面へ移動後も 480ms 遅延 TTS が発火しました: {spoken}"
                        finally:
                            page.evaluate(
                                """() => {
                                    if (window.__origSpeakEnglish) {
                                        window.EigoGrading.speakEnglish = window.__origSpeakEnglish;
                                        delete window.__origSpeakEnglish;
                                    }
                                    delete window.__spoken;
                                }"""
                            )
                    finally:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "Task #37: 攻略中🏆遷移・タブ④ロック・迂回防止・タイマー停止/復帰・入力保持・#40ビネット隠蔽/復帰",
                    test_task37_records_during_dungeon,
                )

                def test_task38_ko_explanation_before_revive():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        def seed_hp1_question(pattern_id, input_mode="choice", require_note=True):
                            q_key = page.evaluate(
                                """({ patternId, inputMode, requireNote }) => {
                                    localStorage.clear();
                                    localStorage.setItem('eigo_quest_xp_v1', '500');
                                    localStorage.setItem('eigo_quest_hp_v1', '1');
                                    localStorage.setItem('eigo_quest_items_v1', JSON.stringify({ heal_drop: 1, genesis_elixir: 1 }));
                                    const chapters = window.EigoQuestionBank.getChapters();
                                    const allQ = window.EigoGrading.buildQuestionPool(
                                        chapters,
                                        chapters.map((c) => c.id),
                                        [patternId]
                                    );
                                    const q = allQ.find((cand) => (requireNote ? Boolean(cand.note) : !cand.note)) || allQ[0];
                                    localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify({
                                        v: 1,
                                        savedAt: Date.now(),
                                        questionKeys: [q.key],
                                        currentIndex: 0,
                                        answered: false,
                                        questionInputModes: [inputMode],
                                        isMixedInputMode: false,
                                        studyMode: 'normal',
                                        recordHistory: true,
                                        totalGainedExp: 0,
                                        dungeonState: null,
                                        dungeonStreak: 1,
                                        buffs: {
                                            overdrive: { active: false, guaranteedLeft: 0 },
                                            darkAegis: { active: false, guaranteedLeft: 0 },
                                        },
                                        bossHp: 0,
                                        bossMaxHp: 0,
                                        bossAccumulatedExp: 0,
                                        bossIntroShown: false,
                                        bossEngaged: false,
                                        questionMonsters: {},
                                        results: [],
                                    }));
                                    return q.key;
                                }""",
                                {"patternId": pattern_id, "inputMode": input_mode, "requireNote": require_note},
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#autosave-resume-btn", state="visible", timeout=10000)
                            page.click("#autosave-resume-btn")
                            return q_key

                        # 1. note あり文章和訳（4択）→ 不正解で HP 0 → 解説閲覧・0/10・ガード・フラグ有効・Escape無効・リロード確定
                        q_key = seed_hp1_question("en_to_ja_sentence", "choice", True)
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        _answer_current_choice(False)
                        page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                        page.wait_for_timeout(1000)
                        assert not page.locator("#revive-overlay").is_visible(), "1秒待っても #revive-overlay は非表示であること"
                        assert page.locator("#feedback-note").is_visible(), "ポイント：note が表示されていません"
                        assert page.locator("#feedback-speak-btn").is_visible(), "KO 解説中に読み上げボタンが表示されていません"
                        assert page.locator("#quiz-next-btn").inner_text().strip() == "復活して街へ戻る →"
                        assert page.locator("#quiz-hp-hearts .hp-heart").count() == 10, "クイズ画面のハート総数が 10 ではありません"
                        assert page.locator("#quiz-hp-hearts .hp-heart.is-filled").count() == 0, "KO 解説中の満タンハート数が 0 ではありません"
                        assert page.locator("#quiz-hp-hearts .hp-heart.is-empty").count() == 10, "KO 解説中の空ハート数が 10 ではありません"
                        assert not page.evaluate("() => document.getElementById('quiz-hp-hearts').classList.contains('is-low')"), "KO 解説中に .is-low が残留しています"
                        assert page.evaluate("() => document.getElementById('low-hp-vignette').classList.contains('is-ko')"), "KO 解説中に .is-ko が付いていません"
                        assert page.evaluate("() => getComputedStyle(document.getElementById('low-hp-vignette')).animationName") == "none", "KO 解説中のビネットが静止していません"
                        assert page.locator("#quiz-low-hp-badge").inner_text().strip() == "⚠️ 力尽き…"
                        assert not page.locator("#feedback-override-btn").is_visible(), "KO 解説中に自己採点ボタンが表示されています"
                        assert page.locator("#quiz-item-toggle-btn").is_disabled(), "KO 解説中にアイテムボタンが有効です"
                        assert page.locator("#quiz-records-btn").is_disabled(), "KO 解説中に戦績ボタンが有効です"
                        assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth"), "375px 幅で横スクロール発生"

                        # Escape では街へ戻らない
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(150)
                        assert page.locator("#view-quiz").is_visible() and not page.locator("#revive-overlay").is_visible(), "KO 解説中の Escape で画面遷移しました"

                        # 3色フラグ操作は KO 解説中も有効
                        page.click("#quiz-flag-btn-1")
                        assert page.evaluate("(k) => window.EigoStorage.getFlagLevel(k)", q_key) == 1, "KO 解説中にフラグ 1 が保存されませんでした"

                        # ペナルティは即時確定済み（EXP -300 / HP 10 / autosave なし）
                        snap = page.evaluate(
                            "() => ({ exp: window.EigoStorage.getLevelInfo().totalExp, hp: window.EigoStorage.getHp(), autosave: window.EigoStorage.loadAutosave() })"
                        )
                        assert snap["exp"] == 200 and snap["hp"] == 10 and snap["autosave"] is None, f"即時確定NG: {snap}"

                        # フラグボタンにフォーカス中の Enter はフラグをトグルするだけで #revive-overlay を開かない
                        page.locator("#quiz-flag-btn-1").focus()
                        page.keyboard.press("Enter")
                        page.wait_for_timeout(150)
                        assert not page.locator("#revive-overlay").is_visible(), "フラグボタン上の Enter で #revive-overlay が開きました"
                        assert page.evaluate("(k) => window.EigoStorage.getFlagLevel(k)", q_key) == 0, "フラグボタン上の Enter でフラグが 0 になりませんでした"

                        # 再度フラグ 1 に戻し、#quiz-next-btn フォーカス中の Enter で #revive-overlay 表示 → Escape で街帰還＆HP 10/10・ビネット解除
                        page.click("#quiz-flag-btn-1")
                        assert page.evaluate("(k) => window.EigoStorage.getFlagLevel(k)", q_key) == 1
                        page.locator("#quiz-next-btn").focus()
                        page.keyboard.press("Enter")
                        page.wait_for_selector("#revive-overlay", state="visible", timeout=5000)
                        page.keyboard.press("Escape")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                        assert page.locator("#setup-hp-hearts .hp-heart.is-filled").count() == 10, "街帰還後の HP ハート回復数が 10 ではありません"
                        assert page.evaluate("() => window.EigoStorage.getHp()") == 10, "街帰還後の保存 HP が 10 ではありません"
                        assert not page.locator("#low-hp-vignette").is_visible(), "街帰還後にビネットが残留しています"
                        assert page.evaluate("(k) => window.EigoStorage.getFlagLevel(k)", q_key) == 1, "街帰還後にフラグ 1 が保持されていません"

                        # 2. 時間切れによる HP 0 も同一フロー（Date.now ジャンプで実 setInterval 発火）
                        word_key = seed_hp1_question("en_to_ja_word", "choice", False)
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        word_has_note = page.evaluate(
                            """(key) => {
                                const chs = window.EigoQuestionBank.getChapters();
                                const allQ = window.EigoGrading.buildQuestionPool(chs, chs.map(c => c.id), ['en_to_ja_word']);
                                const target = allQ.find((q) => q.key === key);
                                return Boolean(target && target.note);
                            }""",
                            word_key,
                        )
                        page.evaluate(
                            """() => {
                                window.__origNow = Date.now;
                                const base = window.__origNow();
                                Date.now = () => base + 65000;
                            }"""
                        )
                        try:
                            page.wait_for_selector("#quiz-feedback-panel", state="visible", timeout=5000)
                        finally:
                            page.evaluate("() => { if (window.__origNow) { Date.now = window.__origNow; delete window.__origNow; } }")
                        assert not page.locator("#revive-overlay").is_visible()
                        assert "タイムアップ" in page.locator("#feedback-badge").inner_text()
                        if word_has_note:
                            assert page.locator("#feedback-note").is_visible(), "note あり単語問題で #feedback-note が非表示です"
                        else:
                            assert not page.locator("#feedback-note").is_visible(), "note なし単語問題で #feedback-note が表示されています"
                        assert page.locator("#quiz-next-btn").inner_text().strip() == "復活して街へ戻る →"
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#revive-overlay", state="visible", timeout=5000)
                        page.click("#revive-continue-btn")
                        page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                    finally:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "Task #38: KO解説表示→復活導線・0/10視覚・Escape/アイテム/戦績ガード・フラグ有効・時間切れHP0・noteなし単語",
                    test_task38_ko_explanation_before_revive,
                )

                def test_task39_three_level_flags_and_xss():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # 1. 危険キー・XSSペイロード・破損 includedFlagLevels・旧 boolean 注入
                        page.evaluate(
                            """() => {
                                localStorage.clear();
                                window.__xss = undefined;
                                localStorage.setItem(
                                    'eigo_quest_flags_v1',
                                    '{"__proto__":0,"constructor":1,"<img src=x onerror=window.__xss=1>":2,"legacyFalse":false}'
                                );
                                localStorage.setItem(
                                    'eigo_quest_settings_v1',
                                    JSON.stringify({ includedFlagLevels: 'bad' })
                                );
                            }"""
                        )
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        assert page.evaluate("() => window.__xss") is None
                        assert page.evaluate("() => ({}).polluted") is None
                        assert page.evaluate("() => window.EigoStorage.getFlagLevel('legacyFalse')") == 3
                        for lv in range(4):
                            assert page.get_attribute(f"#setup-flag-level-{lv}-btn", "aria-pressed") == "true"
                            assert "該当：" in page.locator(f"#setup-flag-level-{lv}-count").inner_text()

                        # 2. 全4カード OFF → 出発無効＋案内文、リロード後も [] 保持
                        for lv in range(4):
                            page.click(f"#setup-flag-level-{lv}-btn")
                        assert page.locator("#start-quiz-btn").is_disabled()
                        assert "1つ以上選択" in page.locator("#setup-match-hint").inner_text()
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        assert page.locator("#start-quiz-btn").is_disabled(), "リロード後に全OFF [] が保持されていません"
                        page.click("#flag-filter-select-all")
                        assert not page.locator("#start-quiz-btn").is_disabled()

                        # 3. 375px クイズ画面：文字ラベルなし・44px・横スクロールなし・3->1->0->2->2->0永続
                        page.click("#start-quiz-btn")
                        page.wait_for_selector("#quiz-flag-group", state="visible", timeout=5000)
                        for lv in (1, 2, 3):
                            btn = page.locator(f"#quiz-flag-btn-{lv}")
                            assert btn.inner_text().strip() == "⚑", f"クイズフラグ{lv}に余計な文字あり: {btn.inner_text()}"
                            box = btn.bounding_box()
                            assert box["width"] >= 44 and box["height"] >= 44, f"クイズフラグ{lv}サイズ不足: {box}"
                        assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")

                        q_key = page.evaluate(
                            "() => { const chs = window.EigoQuestionBank.getChapters(); return window.EigoGrading.buildQuestionPool(chs, chs.map(c => c.id), window.EigoGrading.PATTERN_ORDER).map(q => q.key); }"
                        )
                        page.click("#quiz-flag-btn-1")
                        assert page.get_attribute("#quiz-flag-btn-1", "aria-pressed") == "true"
                        page.click("#quiz-flag-btn-1")
                        assert page.get_attribute("#quiz-flag-btn-1", "aria-pressed") == "false"
                        page.click("#quiz-flag-btn-2")
                        assert page.get_attribute("#quiz-flag-btn-2", "aria-pressed") == "true"
                        page.click("#quiz-flag-btn-3")
                        assert page.get_attribute("#quiz-flag-btn-3", "aria-pressed") == "true"
                        assert page.get_attribute("#quiz-flag-btn-2", "aria-pressed") == "false"
                        # 2 -> 2 -> 0 を保存しリロード後も 0 が維持されることを確認
                        page.evaluate("(k) => { window.EigoStorage.setFlagLevel(k, 2); }", q_key[0])
                        assert page.evaluate("(k) => window.EigoStorage.toggleFlagLevel(k, 2)", q_key[0]) == 0
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        assert page.evaluate("(k) => window.EigoStorage.getFlagLevel(k)", q_key[0]) == 0

                        # 4. 問題一覧 #filter-flag 6択と「絞り込んだ苦手を復習する」件数一致
                        page.evaluate(
                            """(keys) => {
                                localStorage.clear();
                                const flags = {};
                                const hist = {};
                                keys.slice(0, 4).forEach((k, idx) => {
                                    flags[k] = idx; // 0, 1, 2, 3
                                    hist[k] = [false];
                                });
                                keys.slice(4).forEach((k) => { flags[k] = 3; });
                                localStorage.setItem('eigo_quest_flags_v1', JSON.stringify(flags));
                                localStorage.setItem('eigo_quest_history_v1', JSON.stringify(hist));
                            }""",
                            q_key,
                        )
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        page.click("#records-open-btn")
                        page.click("#br-tab-questions")
                        page.wait_for_selector("#filter-flag", state="visible", timeout=5000)
                        expected_weak = {"all": 4, "0": 1, "1": 1, "2": 1, "3": 1, "any": 3}
                        for opt, exp_cnt in expected_weak.items():
                            page.select_option("#filter-flag", opt)
                            actual = int(page.get_attribute("#records-practice-weak-btn", "data-weak-count"))
                            assert actual == exp_cnt, f"#filter-flag={opt} 苦手復習件数不一致: {actual} != {exp_cnt}"
                        assert page.evaluate("() => document.querySelectorAll('#filter-flag option').length") == 6
                    finally:
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "Task #39: 3段階フラグ(4状態)・B案移行・全OFF出発無効・375px操作・#filter-flag 6択一致・XSS安全",
                    test_task39_three_level_flags_and_xss,
                )

                def test_task40_low_hp_danger_effects():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        def check_hp_state(hp, expect_level):
                            page.evaluate(
                                "(h) => { localStorage.clear(); localStorage.setItem('eigo_quest_hp_v1', String(h)); localStorage.setItem('eigo_quest_items_v1', JSON.stringify({ heal_drop: 1 })); }",
                                hp,
                            )
                            page.reload(wait_until="domcontentloaded", timeout=20000)
                            page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                            # 街画面ではビネット非表示＆.is-lowはHP1のみ
                            assert not page.locator("#low-hp-vignette").is_visible()
                            assert page.evaluate("() => document.getElementById('setup-hp-hearts').classList.contains('is-low')") == (hp == 1)

                            page.click("#start-quiz-btn")
                            page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                            vig = page.locator("#low-hp-vignette")
                            badge = page.locator("#quiz-low-hp-badge")
                            is_low = page.evaluate("() => document.getElementById('quiz-hp-hearts').classList.contains('is-low')")
                            if expect_level == "none":
                                assert not vig.is_visible() and not badge.is_visible() and not is_low
                            elif expect_level == "warn":
                                assert vig.is_visible() and badge.is_visible() and not is_low
                                cls = page.evaluate("() => document.getElementById('low-hp-vignette').className")
                                assert "is-warn" in cls and "is-critical" not in cls
                                assert badge.inner_text().strip() == "⚠️ ピンチ！"
                            elif expect_level == "critical":
                                assert vig.is_visible() and badge.is_visible() and is_low
                                cls = page.evaluate("() => document.getElementById('low-hp-vignette').className")
                                assert "is-critical" in cls and "is-ko" not in cls
                                assert badge.inner_text().strip() == "⚠️ ピンチ！"
                            assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")

                        check_hp_state(4, "none")
                        check_hp_state(3, "warn")
                        check_hp_state(2, "warn")
                        check_hp_state(1, "critical")

                        # z-index / pointer-events 確認
                        vig_css = page.evaluate(
                            "() => { const cs = getComputedStyle(document.getElementById('low-hp-vignette')); return { pe: cs.pointerEvents, z: Number(cs.zIndex) }; }"
                        )
                        assert vig_css["pe"] == "none" and vig_css["z"] < 40, f"ビネット CSS 規約違反: {vig_css}"

                        # 戦績画面 #br-status-hp-hearts の .is-low は HP 1 で true
                        page.click("#quiz-records-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        page.click("#br-tab-status")
                        page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        assert page.evaluate("() => document.getElementById('br-status-hp-hearts').classList.contains('is-low')")
                        page.click("#records-back-setup-btn")
                        page.wait_for_selector("#view-quiz", state="visible", timeout=5000)

                        # prefers-reduced-motion: reduce で動き停止・要素は可視
                        page.emulate_media(reduced_motion="reduce")
                        assert page.locator("#low-hp-vignette").is_visible(), "prefers-reduced-motion 中にビネットが非表示になりました"
                        vig_anim = page.evaluate("() => getComputedStyle(document.getElementById('low-hp-vignette')).animationName")
                        assert vig_anim == "none", f"prefers-reduced-motion 中もビネットが点滅しています: animationName={vig_anim}"
                        heart_anim = page.evaluate("() => getComputedStyle(document.querySelector('#quiz-hp-hearts.is-low .hp-heart.is-filled')).animationName")
                        assert heart_anim == "none", f"prefers-reduced-motion 中もハートが鼓動しています: animationName={heart_anim}"
                        page.emulate_media(reduced_motion="no-preference")

                        # @media print で非表示
                        page.emulate_media(media="print")
                        assert not page.locator("#low-hp-vignette").is_visible(), "印刷メディアでビネットが非表示になりません"
                        assert not page.locator("#quiz-low-hp-badge").is_visible(), "印刷メディアでピンチバッジが非表示になりません"
                        page.emulate_media(media="screen")

                        # heal_drop で HP 1 -> HP 4 即解除
                        page.click("#quiz-item-toggle-btn")
                        page.locator('[data-item-id="heal_drop"]').click()
                        page.wait_for_timeout(120)
                        assert not page.locator("#low-hp-vignette").is_visible(), "heal_drop 回復後にビネットが解除されません"
                        assert not page.locator("#quiz-low-hp-badge").is_visible(), "heal_drop 回復後にピンチバッジが解除されません"
                        assert not page.evaluate("() => document.getElementById('quiz-hp-hearts').classList.contains('is-low')"), "heal_drop 回復後に .is-low が解除されません"

                        # 戦績画面の HP 2 で .is-low が false であること
                        page.evaluate("() => { localStorage.setItem('eigo_quest_hp_v1', '2'); }")
                        page.reload(wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        page.click("#br-tab-status")
                        page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        assert not page.evaluate("() => document.getElementById('br-status-hp-hearts').classList.contains('is-low')"), "戦績画面 HP 2 で .is-low が true になっています"
                    finally:
                        page.emulate_media(color_scheme="no-preference", media="screen", reduced_motion="no-preference")
                        page.set_viewport_size({"width": 1280, "height": 800})
                        page.evaluate("() => { localStorage.clear(); }")

                runner.check(
                    "Task #40: HP4/3/2/1の3段階ビネット・バッジ・鼓動統一・回復即解除・reduced-motion・印刷非表示・z-index",
                    test_task40_low_hp_danger_effects,
                )

                def test_task33_global_cloud_ranking():
                    page.set_viewport_size({"width": 375, "height": 812})
                    page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                    try:
                        # 戦績画面タブ②の初期選択は personal 維持
                        page.click("#records-open-btn")
                        page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        page.click("#br-tab-daily")
                        page.wait_for_selector("#br-panel-daily", state="visible", timeout=5000)
                        assert page.get_attribute("#br-ranking-mode-personal-btn", "aria-selected") == "true", "初期モードが personal ではありません"

                        # 決定的なモックランキングプロバイダを注入（Top20 + 自分ランクイン + XSS文字列）
                        page.evaluate(
                            """() => {
                                window.__xss33 = null;
                                window.__rankingFetchCalls = [];
                                const ownKey = 'selfkey_1234567890abcdef';
                                window.EigoStorage.setRankingKey(ownKey);
                                window.EigoStorage.setPlayerName('MyHero');
                                window.__mockRankingMode = 'in_top20';
                                window.__origRankingFetch = window.EigoRanking.fetchRanking;
                                window.__origRankingOwn = window.EigoRanking.getOwnDisplaySummary;
                                window.EigoRanking.getOwnDisplaySummary = () => ({
                                    rankingKey: ownKey,
                                    playerName: 'MyHero',
                                    level: 8,
                                    titleIndex: 1,
                                    title: window.EigoStorage.LEVEL_TITLES[1],
                                    clearedFloors: 3,
                                    battles: 25,
                                    bossDefeats: 1,
                                    perfectClears: 0,
                                    exp: 420,
                                    updatedAtMs: 1700000000000,
                                });
                                window.EigoRanking.fetchRanking = (axis, opts) => {
                                    window.__rankingFetchCalls.push({ axis, forceRefresh: Boolean(opts && opts.forceRefresh) });
                                    if (window.__mockRankingMode === 'offline') {
                                        return Promise.resolve({ ok: false, reason: 'offline', axis, entries: [], fetchedAt: null });
                                    }
                                    const entries = [];
                                    for (let i = 0; i < 20; i += 1) {
                                        const isSelf = window.__mockRankingMode === 'in_top20' && i === 1;
                                        entries.push({
                                            rankingKey: isSelf ? ownKey : `other_${String(i).padStart(16, '0')}`,
                                            playerName: i === 0 ? '<img src=x onerror="window.__xss33=1">' : (isSelf ? 'MyHero' : `Player${i + 1}`),
                                            level: Math.max(1, 30 - i),
                                            titleIndex: Math.min(10, Math.floor(Math.max(1, 30 - i) / 5)),
                                            title: window.EigoStorage.LEVEL_TITLES[Math.min(10, Math.floor(Math.max(1, 30 - i) / 5))],
                                            clearedFloors: 100 - i * 3,
                                            battles: 500 - i * 15,
                                            bossDefeats: 30 - i,
                                            perfectClears: 20 - Math.min(20, i),
                                            exp: 10000 - i * 300,
                                            updatedAtMs: 1700000000000 + i,
                                        });
                                    }
                                    return Promise.resolve({ ok: true, axis, entries, fetchedAt: 1700000000000, fromCache: false });
                                };
                            }"""
                        )

                        # 🌍 みんなの順位へ切替
                        page.click("#br-ranking-mode-global-btn")
                        page.wait_for_selector("#br-ranking-list .br-rank-card", state="visible", timeout=5000)

                        res_in_top = page.evaluate(
                            """() => ({
                                count: document.querySelectorAll('#br-ranking-list .br-rank-card').length,
                                selfCount: document.querySelectorAll('#br-ranking-list .br-rank-card.is-self').length,
                                selfBadgeCount: document.querySelectorAll('#br-ranking-list .br-rank-self-badge').length,
                                ownCardHidden: document.getElementById('br-ranking-own-card').hidden,
                                imgCount: document.querySelectorAll('#br-ranking-list img').length,
                                xss: window.__xss33,
                                text: document.getElementById('br-ranking-list').textContent || '',
                            })"""
                        )
                        assert res_in_top["count"] == 20, f"上位20件が表示されていません: {res_in_top}"
                        assert res_in_top["selfCount"] == 1 and res_in_top["selfBadgeCount"] == 1, f"自分強調バッジ不備: {res_in_top}"
                        assert res_in_top["ownCardHidden"] is True, "Top20内なのに圏外カードが表示されています"
                        assert res_in_top["imgCount"] == 0 and res_in_top["xss"] is None, f"XSS 発生: {res_in_top}"
                        assert '<img src=x onerror="window.__xss33=1">' in res_in_top["text"], "XSS 文字列がテキスト表示されていません"

                        # 更新ボタンのタップ領域と forceRefresh
                        refresh_box = page.locator("#br-ranking-refresh-btn").bounding_box()
                        assert refresh_box["height"] >= 44, f"更新ボタン高さ不足: {refresh_box}"
                        page.click("#br-ranking-refresh-btn")
                        page.wait_for_timeout(120)
                        last_call = page.evaluate("() => window.__rankingFetchCalls[window.__rankingFetchCalls.length - 1]")
                        assert last_call and last_call["forceRefresh"] is True, f"forceRefresh が渡されていません: {last_call}"

                        # 5軸ソート切替 & 圏外下部固定カード表示
                        page.evaluate("() => { window.__mockRankingMode = 'outside_top20'; }")
                        page.click('#br-ranking-sort-group [data-rank-sort="exp"]')
                        page.wait_for_selector("#br-ranking-own-card .br-rank-card.is-self", state="visible", timeout=5000)
                        own_text = page.locator("#br-ranking-own-card").inner_text()
                        assert "圏外（21位以下）" in own_text and "あなた" in own_text, f"圏外カード内容不足: {own_text}"

                        # 375 / 768 / 1280px 横スクロール0 + ライト/ダーク WCAG AA チェック
                        for width in (375, 768, 1280):
                            page.set_viewport_size({"width": width, "height": 812})
                            assert not page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth"), f"Task #33 {width}px で横スクロール発生"

                        for theme_mode in ("light", "dark"):
                            page.evaluate(f"() => document.documentElement.setAttribute('data-theme', '{theme_mode}')")
                            page.wait_for_timeout(80)
                            ratio = page.evaluate(
                                """() => {
                                    const badge = document.querySelector('#br-ranking-own-card .br-rank-self-badge');
                                    if (!badge) return 0;
                                    const cs = getComputedStyle(badge);
                                    const parseRgb = (s) => {
                                        const m = s.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                                        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
                                    };
                                    const lum = ([r, g, b]) => {
                                        const c = [r, g, b].map((v) => {
                                            const x = v / 255;
                                            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
                                        });
                                        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
                                    };
                                    const l1 = lum(parseRgb(cs.color));
                                    const l2 = lum(parseRgb(cs.backgroundColor));
                                    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                                }"""
                            )
                            assert ratio >= 4.5, f"Task #33 {theme_mode} あなたバッジコントラスト不足: {ratio:.2f}"

                        # オフライン時のフォールバック表示
                        page.evaluate("() => { window.__mockRankingMode = 'offline'; }")
                        page.click("#br-ranking-refresh-btn")
                        page.wait_for_selector("#br-ranking-list .br-ranking-error", state="visible", timeout=5000)
                        assert "オフライン" in page.locator("#br-ranking-list").inner_text()
                    finally:
                        page.evaluate(
                            """() => {
                                if (window.__origRankingFetch) window.EigoRanking.fetchRanking = window.__origRankingFetch;
                                if (window.__origRankingOwn) window.EigoRanking.getOwnDisplaySummary = window.__origRankingOwn;
                                document.documentElement.removeAttribute('data-theme');
                                localStorage.clear();
                            }"""
                        )
                        page.set_viewport_size({"width": 1280, "height": 800})

                runner.check(
                    "Task #33: みんなの順位切替・上位20件・自分強調・圏外カード・5軸ソート・更新・XSS・オフライン・レスポンシブ・コントラスト",
                    test_task33_global_cloud_ranking,
                )

                def test_task34_cloud_sync_settings_and_unique_name():
                    t34_context = browser.new_context(viewport={"width": 375, "height": 812})
                    t34_page = t34_context.new_page()
                    t34_page.on("pageerror", lambda err: page_errors.append(str(err)))
                    t34_page.on(
                        "request",
                        lambda req: (
                            unexpected_requests.append(req.url)
                            if not is_allowed_request_url(req.url)
                            else None
                        ),
                    )
                    t34_page.on("dialog", lambda dialog: dialog.accept())
                    t34_page.route(
                        "https://www.gstatic.com/firebasejs/**",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/javascript",
                            body="/* mocked by E2E */",
                        ),
                    )
                    t34_page.add_init_script(
                        """(() => {
                            const state = {
                                offline: false,
                                currentUser: null,
                                nextSignInUser: { uid: 'e2e_uid_main' },
                                authListeners: [],
                                profiles: Object.create(null),
                                playerNames: Object.create(null),
                                rankingOwners: Object.create(null),
                                rankings: Object.create(null),
                                profileGetCalls: 0,
                                profileSetCalls: 0,
                                rankingSetCalls: 0,
                                rankingOwnerSetCalls: 0,
                                signOutCalls: 0,
                            };

                            function makeError(code, msg) {
                                const err = new Error(msg || code);
                                err.code = code;
                                return err;
                            }

                            function ensureOnline() {
                                if (state.offline) {
                                    return Promise.reject(makeError('unavailable', 'offline'));
                                }
                                return Promise.resolve();
                            }

                            function notifyAuth(user) {
                                state.currentUser = user;
                                state.authListeners.slice().forEach((cb) => {
                                    try { cb(user); } catch (_e) {}
                                });
                            }

                            function makeOwnedDocRef(store, id, onSetCount) {
                                return {
                                    _store: store,
                                    _id: id,
                                    get: () => ensureOnline().then(() => {
                                        const rec = store[id];
                                        if (!rec) {
                                            return { exists: () => false, data: () => null };
                                        }
                                        const uid = state.currentUser ? state.currentUser.uid : '';
                                        if (rec.ownerUid !== uid) {
                                            throw makeError('permission-denied', 'owned by another user');
                                        }
                                        return { exists: () => true, data: () => ({ ...rec }) };
                                    }),
                                    set: (data) => ensureOnline().then(() => {
                                        if (store[id]) {
                                            throw makeError('already-exists', 'already exists');
                                        }
                                        store[id] = JSON.parse(JSON.stringify(data));
                                        if (onSetCount) onSetCount();
                                    }),
                                };
                            }

                            const firestoreInst = {
                                enablePersistence: () => Promise.resolve(),
                                runTransaction: (updateFn) => ensureOnline().then(() => {
                                    const tx = {
                                        get: (ref) => ref.get(),
                                        set: (ref, data) => {
                                            if (ref._store[ref._id]) {
                                                throw makeError('already-exists', 'already exists');
                                            }
                                            ref._store[ref._id] = JSON.parse(JSON.stringify(data));
                                            if (ref._store === state.rankingOwners) {
                                                state.rankingOwnerSetCalls += 1;
                                            }
                                        },
                                    };
                                    return Promise.resolve(updateFn(tx));
                                }),
                                collection: (col) => {
                                    if (col === 'player_names') {
                                        return {
                                            doc: (hash) => makeOwnedDocRef(state.playerNames, hash, null),
                                        };
                                    }
                                    if (col === 'ranking_owners') {
                                        return {
                                            doc: (key) => makeOwnedDocRef(
                                                state.rankingOwners,
                                                key,
                                                () => { state.rankingOwnerSetCalls += 1; }
                                            ),
                                        };
                                    }
                                    if (col === 'rankings') {
                                        return {
                                            doc: (key) => ({
                                                set: (data) => ensureOnline().then(() => {
                                                    state.rankingSetCalls += 1;
                                                    state.rankings[key] = JSON.parse(JSON.stringify(data));
                                                }),
                                                delete: () => ensureOnline().then(() => {
                                                    delete state.rankings[key];
                                                }),
                                            }),
                                        };
                                    }
                                    return {
                                        doc: (uid) => ({
                                            collection: () => ({
                                                doc: () => ({
                                                    get: () => ensureOnline().then(() => {
                                                        state.profileGetCalls += 1;
                                                        const doc = state.profiles[uid] || null;
                                                        return {
                                                            exists: () => Boolean(doc),
                                                            data: () => (doc ? JSON.parse(JSON.stringify(doc)) : null),
                                                        };
                                                    }),
                                                    set: (snap) => ensureOnline().then(() => {
                                                        state.profileSetCalls += 1;
                                                        const prev = state.profiles[uid];
                                                        if (
                                                            prev &&
                                                            Object.prototype.hasOwnProperty.call(prev, 'rankingKey') &&
                                                            prev.rankingKey !== null &&
                                                            snap.rankingKey !== prev.rankingKey
                                                        ) {
                                                            throw makeError('permission-denied', 'rankingKey immutable');
                                                        }
                                                        state.profiles[uid] = JSON.parse(JSON.stringify(snap));
                                                    }),
                                                }),
                                            }),
                                        }),
                                    };
                                },
                            };

                            const authInst = {
                                getRedirectResult: () => Promise.resolve(null),
                                onAuthStateChanged: (cb) => {
                                    state.authListeners.push(cb);
                                    Promise.resolve().then(() => cb(state.currentUser));
                                    return () => {
                                        state.authListeners = state.authListeners.filter((fn) => fn !== cb);
                                    };
                                },
                                signInWithPopup: () => ensureOnline().then(() => {
                                    const user = { ...state.nextSignInUser };
                                    notifyAuth(user);
                                    return { user };
                                }),
                                signOut: () => {
                                    state.signOutCalls += 1;
                                    notifyAuth(null);
                                    return Promise.resolve();
                                },
                            };

                            function GoogleAuthProvider() {}
                            GoogleAuthProvider.prototype.setCustomParameters = function () {};

                            const authFn = function () { return authInst; };
                            authFn.GoogleAuthProvider = GoogleAuthProvider;

                            const firestoreFn = function () { return firestoreInst; };
                            firestoreFn.FieldValue = {
                                serverTimestamp: () => Date.now(),
                            };

                            const mockApps = [];
                            window.firebase = {
                                apps: mockApps,
                                initializeApp: (cfg) => {
                                    const app = { options: cfg };
                                    mockApps.push(app);
                                    return app;
                                },
                                auth: authFn,
                                firestore: firestoreFn,
                            };

                            window.__e2eFirebaseMock = {
                                setOffline: (flag) => { state.offline = Boolean(flag); },
                                setNextSignInUser: (user) => { state.nextSignInUser = { ...user }; },
                                seedTakenName: async (rawName, ownerUid) => {
                                    const trimmed = String(rawName || '').trim();
                                    const buf = await window.crypto.subtle.digest(
                                        'SHA-256',
                                        new TextEncoder().encode(trimmed)
                                    );
                                    const hex = Array.from(new Uint8Array(buf))
                                        .map((b) => b.toString(16).padStart(2, '0'))
                                        .join('');
                                    state.playerNames[hex] = {
                                        ownerUid: ownerUid || 'other_user_uid',
                                        createdAt: Date.now(),
                                    };
                                    return hex;
                                },
                                getStats: () => ({
                                    profileGetCalls: state.profileGetCalls,
                                    profileSetCalls: state.profileSetCalls,
                                    rankingSetCalls: state.rankingSetCalls,
                                    rankingOwnerSetCalls: state.rankingOwnerSetCalls,
                                    signOutCalls: state.signOutCalls,
                                    rankings: JSON.parse(JSON.stringify(state.rankings)),
                                    profiles: JSON.parse(JSON.stringify(state.profiles)),
                                }),
                            };
                        })();"""
                    )

                    try:
                        # Phase A: ゲスト初期状態・注意文・予約名拒否
                        t34_page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        t34_page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        t34_page.wait_for_selector("#cloud-auth-btn", state="visible", timeout=5000)
                        assert t34_page.locator("#cloud-sync-settings-btn").is_hidden()

                        notice_text = t34_page.locator("#player-name-notice").inner_text()
                        assert "ランキングに表示されます" in notice_text and "変更できません" in notice_text
                        sub_notice_text = t34_page.locator("#player-name-sub-notice").inner_text()
                        assert "未ログインで設定した名前" in sub_notice_text

                        t34_page.fill("#player-name-input", "名もなき見習い")
                        t34_page.click("#player-name-save-btn")
                        t34_page.wait_for_selector("#player-name-error", state="visible", timeout=3000)
                        assert "使用できません" in t34_page.locator("#player-name-error").inner_text()

                        # Phase B: Googleログイン → ⚙️ 同期設定ボタン(44px以上)・モーダル・手動保存/読込・レスポンシブ・Esc閉じ
                        t34_page.click("#cloud-auth-btn")
                        t34_page.wait_for_selector("#cloud-sync-settings-btn", state="visible", timeout=5000)
                        assert t34_page.locator("#cloud-auth-btn").is_hidden(), "ログイン中に Googleログインボタンが残っています"
                        set_btn_box = t34_page.locator("#cloud-sync-settings-btn").bounding_box()
                        assert set_btn_box["height"] >= 44, f"同期設定ボタン高さ不足: {set_btn_box}"

                        t34_page.click("#cloud-sync-settings-btn")
                        t34_page.wait_for_selector("#cloud-sync-settings-modal", state="visible", timeout=5000)
                        modal_text = t34_page.locator("#cloud-sync-settings-modal").inner_text()
                        assert "ON（常時）" in modal_text and "効果音 ON/OFF・ダークモード" in modal_text

                        before_stats = t34_page.evaluate("() => window.__e2eFirebaseMock.getStats()")
                        t34_page.click("#cloud-sync-manual-push-btn")
                        t34_page.wait_for_selector("#cloud-sync-settings-feedback", state="visible", timeout=5000)
                        t34_page.wait_for_function(
                            "(prev) => window.__e2eFirebaseMock.getStats().profileSetCalls > prev",
                            arg=before_stats["profileSetCalls"],
                            timeout=5000,
                        )
                        t34_page.click("#cloud-sync-manual-pull-btn")
                        t34_page.wait_for_function(
                            "(prev) => window.__e2eFirebaseMock.getStats().profileGetCalls > prev",
                            arg=before_stats["profileGetCalls"],
                            timeout=5000,
                        )

                        for width in (375, 768, 1280):
                            t34_page.set_viewport_size({"width": width, "height": 812})
                            assert not t34_page.evaluate(
                                "() => document.documentElement.scrollWidth > window.innerWidth"
                            ), f"Task #34 同期設定モーダル {width}px で横スクロール発生"

                        t34_page.keyboard.press("Escape")
                        t34_page.wait_for_selector("#cloud-sync-settings-modal", state="hidden", timeout=5000)

                        # Phase C: オフライン遷移（実 set_offline + 手動保存失敗で CloudSync='offline'）→ オンライン復帰で再有効化
                        t34_page.set_viewport_size({"width": 375, "height": 812})
                        t34_page.evaluate("() => window.__e2eFirebaseMock.setOffline(true)")
                        t34_context.set_offline(True)
                        t34_page.click("#cloud-sync-settings-btn")
                        t34_page.wait_for_selector("#cloud-sync-settings-modal", state="visible", timeout=5000)
                        t34_page.click("#cloud-sync-manual-push-btn")
                        t34_page.wait_for_function(
                            "() => window.EigoCloudSync && window.EigoCloudSync.getState().status === 'offline'",
                            timeout=5000,
                        )
                        assert "オフライン待機中" in t34_page.locator("#cloud-sync-settings-state").inner_text()
                        t34_page.keyboard.press("Escape")
                        t34_page.wait_for_selector("#cloud-sync-settings-modal", state="hidden", timeout=5000)

                        assert t34_page.locator("#player-name-save-btn").is_disabled(), "ログイン中オフラインで名前設定ボタンが無効化されていません"
                        assert "通信できる場所で名前を設定してください" in t34_page.locator("#player-name-sub-notice").inner_text()

                        t34_page.evaluate("() => window.__e2eFirebaseMock.setOffline(false)")
                        t34_context.set_offline(False)
                        t34_page.wait_for_function(
                            "() => !document.getElementById('player-name-save-btn').disabled",
                            timeout=5000,
                        )
                        assert t34_page.evaluate("() => window.EigoCloudSync.getState().status") == "synced"

                        # Phase D: 重複名リネームモーダル実発火・12文字以内XSS防御・重複拒否・有効名変更＆再ロック＆ランキング反映
                        t34_page.click("#cloud-sync-settings-btn")
                        t34_page.wait_for_selector("#cloud-sync-settings-modal", state="visible", timeout=5000)
                        t34_page.click("#cloud-sync-logout-btn")
                        t34_page.wait_for_selector("#cloud-auth-btn", state="visible", timeout=5000)

                        xss_name = "<img src=x>"
                        t34_page.fill("#player-name-input", xss_name)
                        t34_page.click("#player-name-save-btn")
                        t34_page.wait_for_function(
                            "(expected) => window.EigoStorage && window.EigoStorage.getPlayerName() === expected",
                            arg=xss_name,
                            timeout=5000,
                        )

                        t34_page.evaluate(
                            """async ([n1, n2]) => {
                                await window.__e2eFirebaseMock.seedTakenName(n1, 'other_uid_1');
                                await window.__e2eFirebaseMock.seedTakenName(n2, 'other_uid_2');
                                window.__e2eFirebaseMock.setNextSignInUser({ uid: 'e2e_uid_dup' });
                            }""",
                            [xss_name, "TakenHero"],
                        )
                        t34_page.click("#cloud-auth-btn")
                        t34_page.wait_for_selector("#player-name-rename-modal", state="visible", timeout=5000)

                        xss_check = t34_page.evaluate(
                            """() => ({
                                imgCount: document.querySelectorAll('#player-name-rename-modal img').length,
                                currentText: document.getElementById('player-name-rename-current').textContent,
                            })"""
                        )
                        assert xss_check["imgCount"] == 0, f"リネームモーダルで XSS img 要素生成: {xss_check}"
                        assert xss_check["currentText"] == xss_name, f"重複元表示不一致: {xss_check}"

                        # 重複名 'TakenHero' は拒否されモーダル継続
                        t34_page.fill("#player-name-rename-input", "TakenHero")
                        t34_page.click("#player-name-rename-submit-btn")
                        t34_page.wait_for_selector("#player-name-rename-error", state="visible", timeout=5000)
                        assert "すでに他の冒険者が使用しています" in t34_page.locator("#player-name-rename-error").inner_text()
                        assert t34_page.locator("#player-name-rename-modal").is_visible()

                        # 一意名 'UniqueHero' で確定 → モーダル閉じ・再ロック・ranking_owners予約＆rankings更新
                        t34_page.fill("#player-name-rename-input", "UniqueHero")
                        t34_page.click("#player-name-rename-submit-btn")
                        t34_page.wait_for_selector("#player-name-rename-modal", state="hidden", timeout=5000)
                        rename_state = t34_page.evaluate(
                            """() => {
                                const name = window.EigoStorage.getPlayerName();
                                const relock = window.EigoStorage.setPlayerName('Blocked');
                                const rKey = window.EigoStorage.getRankingKey();
                                const stats = window.__e2eFirebaseMock.getStats();
                                return { name, relock, rKey, stats };
                            }"""
                        )
                        assert rename_state["name"] == "UniqueHero", f"変更後名前不一致: {rename_state}"
                        assert rename_state["relock"]["ok"] is False and rename_state["relock"]["locked"] is True, "変更後に再ロックされていません"
                        assert rename_state["stats"]["rankingOwnerSetCalls"] >= 1, "ranking_owners 所有権予約が未実行"
                        assert rename_state["stats"]["rankings"][rename_state["rKey"]]["playerName"] == "UniqueHero", "rankings 公開名が未更新"

                        # Phase E: 重複名モーダルでキャンセル → ログアウト
                        t34_page.evaluate("() => localStorage.clear()")
                        t34_page.reload(wait_until="domcontentloaded", timeout=20000)
                        t34_page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        t34_page.wait_for_selector("#cloud-auth-btn", state="visible", timeout=5000)

                        t34_page.fill("#player-name-input", "TakenHero")
                        t34_page.click("#player-name-save-btn")
                        t34_page.wait_for_function(
                            "() => window.EigoStorage && window.EigoStorage.getPlayerName() === 'TakenHero'",
                            timeout=5000,
                        )
                        t34_page.evaluate(
                            """async () => {
                                await window.__e2eFirebaseMock.seedTakenName('TakenHero', 'other_uid_cancel');
                                window.__e2eFirebaseMock.setNextSignInUser({ uid: 'e2e_uid_cancel' });
                            }"""
                        )
                        t34_page.click("#cloud-auth-btn")
                        t34_page.wait_for_selector("#player-name-rename-modal", state="visible", timeout=5000)
                        t34_page.click("#player-name-rename-cancel-btn")
                        t34_page.wait_for_selector("#player-name-rename-modal", state="hidden", timeout=5000)
                        t34_page.wait_for_selector("#cloud-auth-btn", state="visible", timeout=5000)

                        cancel_state = t34_page.evaluate(
                            """() => ({
                                signedIn: window.EigoCloudSync.getState().signedIn,
                                signOutCalls: window.__e2eFirebaseMock.getStats().signOutCalls,
                            })"""
                        )
                        assert cancel_state["signedIn"] is False, f"キャンセル後もログイン継続: {cancel_state}"
                        assert cancel_state["signOutCalls"] >= 1, f"キャンセル時に signOut が呼ばれていません: {cancel_state}"
                    finally:
                        t34_context.set_offline(False)
                        t34_context.close()

                runner.check(
                    "Task #34: 同期設定モーダル(ON常時/手動保存読込/Esc)・オフライン→オンライン復帰・重複リネーム/XSS/再ロック/キャンセル・レスポンシブ",
                    test_task34_cloud_sync_settings_and_unique_name,
                )

                def test_task14_json_question_management_and_idioms():
                    t14_context = browser.new_context(viewport={"width": 1280, "height": 900})
                    t14_page = t14_context.new_page()
                    t14_page.on("pageerror", lambda err: page_errors.append(f"[t14] {err}"))
                    t14_page.route(
                        "https://www.gstatic.com/firebasejs/**",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/javascript",
                            body="/* mocked by E2E */",
                        ),
                    )
                    try:
                        t14_page.goto(base_url, wait_until="domcontentloaded", timeout=20000)
                        t14_page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                        # 1. バンドル・EigoQuestionBank・6パターンカードの初期描画確認
                        init_info = t14_page.evaluate(
                            """() => {
                                const cards = Array.from(document.querySelectorAll('#pattern-list [data-pattern-id]'));
                                return {
                                    hasBundle: Boolean(window.EIGO_QUEST_QUESTIONS_BUNDLE),
                                    bundleUnits: window.EIGO_QUEST_QUESTIONS_BUNDLE ? window.EIGO_QUEST_QUESTIONS_BUNDLE.units.length : 0,
                                    bundleCount: window.EIGO_QUEST_QUESTIONS_BUNDLE ? window.EIGO_QUEST_QUESTIONS_BUNDLE.questions.length : 0,
                                    hasBank: Boolean(window.EigoQuestionBank),
                                    patternIds: cards.map((el) => el.dataset.patternId),
                                    allSelected: cards.every((el) => el.classList.contains('is-selected')),
                                };
                            }"""
                        )
                        assert init_info["hasBundle"] is True, "EIGO_QUEST_QUESTIONS_BUNDLE が未ロード"
                        assert init_info["bundleUnits"] == 12, f"単元数不一致: {init_info}"
                        assert init_info["bundleCount"] == 1884, f"問題数不一致: {init_info}"
                        assert init_info["hasBank"] is True, "EigoQuestionBank が未ロード"
                        assert len(init_info["patternIds"]) == 6, f"パターンカード数不一致: {init_info['patternIds']}"
                        assert "en_to_ja_idiom" in init_info["patternIds"] and "ja_to_en_idiom" in init_info["patternIds"]
                        assert init_info["allSelected"] is True, "新規ユーザーで全6パターンが初期ONであること"

                        # 2. パターン解除→すべて選択で全6種ON復帰
                        t14_page.click('#pattern-list [data-pattern-id="en_to_ja_idiom"]')
                        assert t14_page.get_attribute('#pattern-list [data-pattern-id="en_to_ja_idiom"]', "aria-pressed") == "false"
                        t14_page.click("#patterns-select-all")
                        assert t14_page.get_attribute('#pattern-list [data-pattern-id="en_to_ja_idiom"]', "aria-pressed") == "true"

                        # 3. ヘルプモーダルの熟語制限時間表記確認
                        t14_page.click("#help-open-btn")
                        t14_page.wait_for_selector("#help-modal", state="visible", timeout=5000)
                        help_text = t14_page.inner_text("#help-modal")
                        assert "熟語選択 45秒" in help_text and "熟語入力 90秒" in help_text, "ヘルプに熟語制限時間がありません"
                        t14_page.click("#help-close-btn")
                        t14_page.wait_for_selector("#help-modal", state="hidden", timeout=5000)

                        # 4. 375px / 768px / 1280px × ライト/ダーク両テーマで横スクロールなし
                        for theme_mode in ("light", "dark"):
                            t14_page.evaluate(
                                "(m) => { if (window.EigoTheme) window.EigoTheme.setMode(m); }",
                                theme_mode,
                            )
                            for w, h in ((375, 812), (768, 1024), (1280, 900)):
                                t14_page.set_viewport_size({"width": w, "height": h})
                                overflow = t14_page.evaluate(
                                    "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
                                )
                                assert overflow <= 1, f"Task #14 6パターン画面で横スクロール発生 ({theme_mode} {w}px): +{overflow}px"

                        # 5. 熟語の固定4択・差分下線対象外・制限時間 45秒/90秒 動作確認
                        idiom_check = t14_page.evaluate(
                            """() => {
                                const bank = window.EigoQuestionBank;
                                const g = window.EigoGrading;
                                const qs = window.EigoQuizSession;
                                const chs = bank.getBundleChapters();
                                const p01 = chs.find((c) => c.code === 'P01');
                                const idiomChoice = g.buildQuestionPool([p01], [p01.id], ['en_to_ja_idiom'], { inputModes: ['choice'] })[0];
                                const idiomInput = g.buildQuestionPool([p01], [p01.id], ['ja_to_en_idiom'], { inputModes: ['typing'] })[0];
                                return {
                                    choiceKey: idiomChoice ? idiomChoice.key : null,
                                    choiceTime: qs.getTimeLimitSeconds(idiomChoice, 'choice'),
                                    inputTime: qs.getTimeLimitSeconds(idiomInput, 'typing'),
                                    choiceExp: g.calculateQuestionExp(idiomChoice, 'choice', false).base,
                                    inputExp: g.calculateQuestionExp(idiomInput, 'typing', false).base,
                                    fixedLen: idiomChoice && idiomChoice.fixedChoices ? idiomChoice.fixedChoices.length : 0,
                                    pairLen: idiomInput && idiomInput.pairChoices ? idiomInput.pairChoices.length : 0,
                                    kindIsIdiom: idiomChoice && idiomChoice.kind === 'idiom',
                                };
                            }"""
                        )
                        assert idiom_check["choiceTime"] == 45 and idiom_check["inputTime"] == 90, f"熟語制限時間不一致: {idiom_check}"
                        assert idiom_check["choiceExp"] == 1 and idiom_check["inputExp"] == 3, f"熟語EXP不一致: {idiom_check}"
                        assert idiom_check["fixedLen"] == 4 and idiom_check["pairLen"] == 4, f"固定4択/ペア4択不一致: {idiom_check}"
                        assert idiom_check["kindIsIdiom"] is True, f"kind不一致: {idiom_check}"
                    finally:
                        t14_context.close()

                runner.check(
                    "Task #14: バンドル読込・6パターンカード(375/768/1280px・ライト/ダーク)・ヘルプ表記・熟語45/90秒＆固定4択",
                    test_task14_json_question_management_and_idioms,
                )

                def test_task10_production_dataset_migration_and_pagination():
                    t10_context = browser.new_context(viewport={"width": 1280, "height": 900})
                    t10_page = t10_context.new_page()
                    t10_errors = []
                    t10_page.on("pageerror", lambda err: t10_errors.append(str(err)))
                    try:
                        # 1. 旧データ互換（旧章ID・旧オートセーブ・旧履歴/フラグ共存・EXP/HP/主人公名保持）
                        t10_page.goto(base_url, wait_until="domcontentloaded", timeout=15000)
                        t10_page.evaluate(
                            """() => {
                                localStorage.clear();
                                localStorage.setItem('eigo_quest_settings_v1', JSON.stringify({
                                    selectedChapterIds: ['unit1', 'unit2'],
                                    selectedPatternIds: ['en_to_ja_sentence', 'ja_to_en_sentence', 'en_to_ja_word', 'ja_to_en_word', 'en_to_ja_idiom', 'ja_to_en_idiom'],
                                    studyMode: 'normal',
                                    selectedInputModes: ['choice', 'typing'],
                                }));
                                localStorage.setItem('eigo_quest_autosave_v1', JSON.stringify({
                                    v: 1,
                                    savedAt: Date.now(),
                                    questionKeys: ['u1_s1::en_to_ja_sentence', 'u1_w1::en_to_ja_word'],
                                    currentIndex: 0,
                                    answered: false,
                                    questionInputModes: ['choice', 'choice'],
                                    studyMode: 'normal',
                                }));
                                localStorage.setItem('eigo_quest_history_v1', JSON.stringify({
                                    'u1_s1::en_to_ja_sentence': [true, false],
                                    'j1-P01-01-001': [false, false],
                                    'j1-WM-01-001': [false, false],
                                }));
                                localStorage.setItem('eigo_quest_flags_v1', JSON.stringify({
                                    'u1_s1::en_to_ja_sentence': 2,
                                    'j1-P01-01-001': 1,
                                }));
                                localStorage.setItem('eigo_quest_xp_v1', '250');
                                localStorage.setItem('eigo_quest_hp_v1', '8');
                                localStorage.setItem('eigo_quest_player_name_v1', 'アキラ');
                            }"""
                        )
                        t10_page.reload(wait_until="domcontentloaded", timeout=15000)
                        t10_page.wait_for_selector("#chapter-list .select-card", timeout=5000)

                        compat = t10_page.evaluate(
                            """() => ({
                                hasLegacyGlobal: typeof window.EIGO_QUEST_CHAPTERS !== 'undefined',
                                chapterCount: document.querySelectorAll('#chapter-list [data-chapter-id]').length,
                                selectedChapterCount: document.querySelectorAll('#chapter-list [data-chapter-id].is-selected').length,
                                autosaveHidden: document.getElementById('autosave-banner').hidden,
                                autosaveStored: localStorage.getItem('eigo_quest_autosave_v1'),
                                playerName: document.getElementById('setup-player-name').textContent,
                                exp: window.EigoStorage.getTotalExp(),
                                hp: window.EigoStorage.getHp(),
                                summary: document.getElementById('setup-match-summary').textContent,
                            })"""
                        )
                        assert compat["hasLegacyGlobal"] is False, "旧 EIGO_QUEST_CHAPTERS が残存しています"
                        assert compat["chapterCount"] == 12, f"単元数不一致: {compat}"
                        assert compat["selectedChapterCount"] == 12, f"旧章IDフォールバック未動作: {compat}"
                        assert compat["autosaveHidden"] is True and compat["autosaveStored"] is None, f"旧オートセーブ未破棄: {compat}"
                        assert compat["playerName"] == "アキラ" and compat["exp"] == 250 and compat["hp"] == 8, f"ステータス保持失敗: {compat}"
                        assert "1884問" in compat["summary"], f"全1,884問サマリー不一致: {compat['summary']}"

                        # 2. WM 単元のみ＋英文パターンのみ選択で 0問・出発ボタン無効化
                        t10_page.click("#chapters-clear-all")
                        t10_page.click('#chapter-list [data-chapter-id="j1-WM"]')
                        for pid in ("en_to_ja_word", "ja_to_en_word", "en_to_ja_idiom", "ja_to_en_idiom"):
                            t10_page.click(f'#pattern-list [data-pattern-id="{pid}"]')
                        wm_state = t10_page.evaluate(
                            """() => ({
                                disabled: document.getElementById('start-quiz-btn').disabled,
                                summary: document.getElementById('setup-match-summary').textContent,
                                hint: document.getElementById('setup-match-hint').textContent,
                            })"""
                        )
                        assert wm_state["disabled"] is True, f"WM英文0問で出発ボタンが無効化されていません: {wm_state}"
                        assert "0問" in wm_state["summary"], f"WM英文0問サマリー不一致: {wm_state}"

                        # 3. 戦績タブ④「問題一覧」の50件段階描画・さらに50件ボタン・絞り込みリセット
                        t10_page.click("#records-open-btn")
                        t10_page.wait_for_selector("#view-records:not([hidden])", timeout=5000)
                        t10_page.click("#br-tab-questions")
                        t10_page.wait_for_selector("#records-list .record-row", timeout=5000)

                        rec_init = t10_page.evaluate(
                            """() => {
                                const btn = document.getElementById('records-load-more-btn');
                                return {
                                    rowCount: document.querySelectorAll('#records-list .record-row').length,
                                    metaText: document.getElementById('records-list-meta')?.textContent || '',
                                    btnText: btn ? btn.textContent : '',
                                    btnHeight: btn ? btn.getBoundingClientRect().height : 0,
                                    statAttempted: document.getElementById('stat-attempted')?.textContent || '',
                                    statWeak: document.getElementById('stat-weak')?.textContent || '',
                                };
                            }"""
                        )
                        assert rec_init["rowCount"] == 50, f"初期描画件数不一致: {rec_init}"
                        assert "50 / 1884問" in rec_init["metaText"], f"件数メタ不一致: {rec_init}"
                        assert "さらに 50 件を表示（残り 1834 問）" in rec_init["btnText"], f"さらに表示ボタン文言不一致: {rec_init}"
                        assert rec_init["btnHeight"] >= 44, f"さらに表示ボタンの高さ不足: {rec_init['btnHeight']}"
                        assert rec_init["statAttempted"] == "2 / 1884" and rec_init["statWeak"] == "2問", f"全件統計不一致: {rec_init}"

                        # さらに50件を表示 -> 100件
                        t10_page.click("#records-load-more-btn")
                        rec_more = t10_page.evaluate(
                            """() => ({
                                rowCount: document.querySelectorAll('#records-list .record-row').length,
                                metaText: document.getElementById('records-list-meta')?.textContent || '',
                                btnText: document.getElementById('records-load-more-btn')?.textContent || '',
                            })"""
                        )
                        assert rec_more["rowCount"] == 100, f"追加描画後件数不一致: {rec_more}"
                        assert "100 / 1884問" in rec_more["metaText"], f"追加後メタ不一致: {rec_more}"
                        assert "残り 1784 問" in rec_more["btnText"], f"追加後残り件数不一致: {rec_more}"

                        # 章フィルタを j1-WM に変更 -> 50件へリセット（全180問）
                        t10_page.select_option("#filter-chapter", "j1-WM")
                        rec_wm = t10_page.evaluate(
                            """() => ({
                                rowCount: document.querySelectorAll('#records-list .record-row').length,
                                metaText: document.getElementById('records-list-meta')?.textContent || '',
                                btnText: document.getElementById('records-load-more-btn')?.textContent || '',
                            })"""
                        )
                        assert rec_wm["rowCount"] == 50, f"フィルタ変更後50件リセット失敗: {rec_wm}"
                        assert "50 / 180問（全1884問中）" in rec_wm["metaText"], f"WMフィルタメタ不一致: {rec_wm}"
                        assert "残り 130 問" in rec_wm["btnText"], f"WM残り件数不一致: {rec_wm}"

                        # 4. 375px / 768px / 1280px × ライト/ダークで横スクロールなし（問題一覧＆街画面）
                        for theme_mode in ("light", "dark"):
                            t10_page.evaluate(
                                "(m) => { if (window.EigoTheme) window.EigoTheme.setMode(m); }",
                                theme_mode,
                            )
                            for w, h in ((375, 812), (768, 1024), (1280, 900)):
                                t10_page.set_viewport_size({"width": w, "height": h})
                                overflow = t10_page.evaluate(
                                    "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
                                )
                                assert overflow <= 1, f"Task #10 問題一覧で横スクロール発生 ({theme_mode} {w}px): +{overflow}px"

                        assert len(t10_errors) == 0, f"Task #10 E2E 中に pageerror 発生: {t10_errors}"
                    finally:
                        t10_context.close()

                runner.check(
                    "Task #10: 本番12単元1,884問・旧データ互換・WM英文0問・問題一覧50件段階描画(375/768/1280px・ライト/ダーク)",
                    test_task10_production_dataset_migration_and_pagination,
                )

                def test_task47_question_difficulty():
                    t47_context = browser.new_context(viewport={"width": 1280, "height": 900})
                    t47_page = t47_context.new_page()
                    t47_errors = []
                    t47_page.on("pageerror", lambda err: (t47_errors.append(str(err)), page_errors.append(str(err))))
                    t47_page.on(
                        "request",
                        lambda req: (
                            unexpected_requests.append(req.url)
                            if not is_allowed_request_url(req.url)
                            else None
                        ),
                    )
                    try:
                        # 1. セキュリティ: 破損・危険キー・XSS ペイロード注入 → フォールバック＆汚染ゼロ
                        t47_page.goto(base_url, wait_until="domcontentloaded", timeout=15000)
                        t47_page.evaluate(
                            """() => {
                                localStorage.clear();
                                window.__xss47 = undefined;
                                localStorage.setItem(
                                    'eigo_quest_settings_v1',
                                    '{"__proto__":{"polluted47":true},"includedDifficulties":"bad"}'
                                );
                            }"""
                        )
                        t47_page.reload(wait_until="domcontentloaded", timeout=15000)
                        t47_page.wait_for_selector("#difficulty-filter-list", state="visible", timeout=5000)
                        sec1 = t47_page.evaluate(
                            """() => ({
                                polluted: ({}).polluted47,
                                xss: window.__xss47,
                                pressed: [1, 2, 3].map((lv) => document.getElementById(`setup-difficulty-${lv}-btn`).getAttribute('aria-pressed')),
                            })"""
                        )
                        assert sec1["polluted"] is None and sec1["xss"] is None, f"汚染/XSS検出: {sec1}"
                        assert sec1["pressed"] == ["true", "true", "true"], f"破損フォールバック失敗: {sec1}"

                        # 無効配列要素 + XSS 文字列注入も [1,2,3] へフォールバック
                        t47_page.evaluate(
                            """() => {
                                localStorage.setItem(
                                    'eigo_quest_settings_v1',
                                    JSON.stringify({ includedDifficulties: [0, 99, '__proto__', '<img src=x onerror=window.__xss47=1>'] })
                                );
                            }"""
                        )
                        t47_page.reload(wait_until="domcontentloaded", timeout=15000)
                        t47_page.wait_for_selector("#difficulty-filter-list", state="visible", timeout=5000)
                        assert t47_page.evaluate("() => window.__xss47") is None
                        for lv in (1, 2, 3):
                            assert t47_page.get_attribute(f"#setup-difficulty-{lv}-btn", "aria-pressed") == "true"

                        # 2. 街画面デフォルト件数（700/724/460）・クロスフィルタ・複数選択・全OFF永続・すべてON復帰
                        counts_init = [
                            t47_page.locator(f"#setup-difficulty-{lv}-count").inner_text().strip()
                            for lv in (1, 2, 3)
                        ]
                        assert counts_init == ["該当：700問", "該当：724問", "該当：460問"], f"初期難易度件数不一致: {counts_init}"
                        assert t47_page.locator("#setup-flag-level-3-count").inner_text().strip() == "該当：1884問"
                        assert "難易度すべて" in t47_page.locator("#setup-match-hint").inner_text()

                        # ★★ ふつう を OFF（★ かんたん＋★★★ むずかしい の複数選択）
                        t47_page.click("#setup-difficulty-2-btn")
                        assert t47_page.get_attribute("#setup-difficulty-2-btn", "aria-pressed") == "false"
                        assert t47_page.locator("#setup-difficulty-2-count").inner_text().strip() == "該当：724問"
                        assert t47_page.locator("#setup-flag-level-3-count").inner_text().strip() == "該当：1160問"
                        assert "★ かんたん・★★★ むずかしいのみ" in t47_page.locator("#setup-match-hint").inner_text()

                        # 残り 2 カードも OFF → 全 OFF で出発無効＋専用案内文＋リロード後も [] 保持
                        t47_page.click("#setup-difficulty-1-btn")
                        t47_page.click("#setup-difficulty-3-btn")
                        assert t47_page.locator("#start-quiz-btn").is_disabled()
                        assert "「★ かんたん」「★★ ふつう」「★★★ むずかしい」から1つ以上選択してください" in t47_page.locator("#setup-match-hint").inner_text()
                        assert t47_page.locator("#setup-flag-level-3-count").inner_text().strip() == "該当：0問"

                        t47_page.reload(wait_until="domcontentloaded", timeout=15000)
                        t47_page.wait_for_selector("#difficulty-filter-list", state="visible", timeout=5000)
                        assert t47_page.locator("#start-quiz-btn").is_disabled(), "リロード後に難易度全OFF [] が保持されていません"
                        for lv in (1, 2, 3):
                            assert t47_page.get_attribute(f"#setup-difficulty-{lv}-btn", "aria-pressed") == "false"

                        # すべてON 復帰
                        t47_page.click("#difficulty-filter-select-all")
                        assert not t47_page.locator("#start-quiz-btn").is_disabled()
                        for lv in (1, 2, 3):
                            assert t47_page.get_attribute(f"#setup-difficulty-{lv}-btn", "aria-pressed") == "true"

                        # 3. 組み合わせ 0 問ガード（文字入力式のみ＋英文英訳のみ＋★かんたんのみ）
                        t47_page.click("#input-choice-btn")  # typing のみにする
                        for pid in ("en_to_ja_sentence", "en_to_ja_word", "ja_to_en_word", "en_to_ja_idiom", "ja_to_en_idiom"):
                            t47_page.click(f'#pattern-list [data-pattern-id="{pid}"]')
                        t47_page.click("#setup-difficulty-2-btn")
                        t47_page.click("#setup-difficulty-3-btn")
                        assert t47_page.locator("#start-quiz-btn").is_disabled()
                        assert "0問" in t47_page.locator("#setup-match-summary").inner_text()
                        assert "フラグや難易度" in t47_page.locator("#setup-match-hint").inner_text()

                        # 4. ★ かんたん のみ（選択式）で出発 → クイズ画面難易度UI非混入・全問 difficulty===1・攻略中タブ④ロック・結果画面バッジ表示
                        t47_page.click("#input-choice-btn")  # choice ON
                        t47_page.click("#input-typing-btn")  # typing OFF (choice only)
                        t47_page.click("#patterns-select-all")
                        assert not t47_page.locator("#start-quiz-btn").is_disabled()
                        t47_page.click("#start-quiz-btn")
                        t47_page.wait_for_selector("#view-quiz", state="visible", timeout=5000)

                        quiz_check = t47_page.evaluate(
                            """() => {
                                const quizEl = document.getElementById('view-quiz');
                                const leaked = quizEl.querySelectorAll('.difficulty-filter-card, .tag-difficulty, [data-difficulty]').length;
                                const saved = window.EigoStorage.loadAutosave();
                                const map = new Map(window.EIGO_QUEST_QUESTIONS_BUNDLE.questions.map((q) => [q.id, q]));
                                const diffs = (saved && Array.isArray(saved.questionKeys) ? saved.questionKeys : []).map((k) => {
                                    const rec = map.get(k);
                                    return rec ? rec.difficulty : null;
                                });
                                return { leaked, count: diffs.length, allEasy: diffs.length === 10 && diffs.every((d) => d === 1) };
                            }"""
                        )
                        assert quiz_check["leaked"] == 0, f"#view-quiz に難易度UI混入: {quiz_check}"
                        assert quiz_check["allEasy"] is True, f"出題問題に difficulty!==1 が混入: {quiz_check}"

                        # 攻略中の戦績画面閲覧（#37）でタブ④ロック＋#filter-difficulty 非表示
                        t47_page.click("#quiz-records-btn")
                        t47_page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert t47_page.locator("#br-tab-questions").is_disabled()
                        assert not t47_page.locator("#filter-difficulty").is_visible()
                        t47_page.click("#records-back-setup-btn")
                        t47_page.wait_for_selector("#view-quiz", state="visible", timeout=5000)

                        # 全問正解して結果画面へ到達（ボス体力3のため最大12問）
                        for _ in range(15):
                            if t47_page.locator("#view-result").is_visible():
                                break
                            t47_page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                            t47_page.evaluate(
                                """() => {
                                    const saved = window.EigoStorage.loadAutosave();
                                    const key = saved.questionKeys[saved.currentIndex];
                                    const rec = window.EIGO_QUEST_QUESTIONS_BUNDLE.questions.find((q) => q.id === key);
                                    const btns = Array.from(document.querySelectorAll('#quiz-choices-area .choice-btn'));
                                    const target = btns.find((b) => {
                                        const spans = b.querySelectorAll('span');
                                        const text = (spans.length >= 2 ? spans[1].textContent : b.textContent).trim();
                                        return text === rec.answer;
                                    });
                                    if (!target) throw new Error('correct choice not found for ' + key);
                                    target.click();
                                }"""
                            )
                            t47_page.wait_for_selector("#quiz-next-btn", state="visible", timeout=5000)
                            t47_page.click("#quiz-next-btn")
                            t47_page.wait_for_timeout(80)

                        t47_page.wait_for_selector("#view-result", state="visible", timeout=5000)
                        res_badges = t47_page.evaluate(
                            """() => {
                                const rows = Array.from(document.querySelectorAll('#result-item-list .record-row'));
                                const easyBadges = document.querySelectorAll('#result-item-list .tag-difficulty.is-difficulty-1').length;
                                const otherBadges = document.querySelectorAll('#result-item-list .tag-difficulty.is-difficulty-2, #result-item-list .tag-difficulty.is-difficulty-3').length;
                                return { rowCount: rows.length, easyBadges, otherBadges };
                            }"""
                        )
                        assert res_badges["rowCount"] >= 10 and res_badges["easyBadges"] == res_badges["rowCount"] and res_badges["otherBadges"] == 0, f"結果画面の難易度バッジ不一致: {res_badges}"

                        # 5. 戦績タブ④ #filter-difficulty 4択切替・50件段階描画リセット・苦手復習一致
                        t47_page.evaluate(
                            """() => {
                                localStorage.clear();
                                const qs = window.EIGO_QUEST_QUESTIONS_BUNDLE.questions;
                                const q1 = qs.find((q) => q.difficulty === 1);
                                const q2 = qs.find((q) => q.difficulty === 2);
                                const q3 = qs.find((q) => q.difficulty === 3);
                                const hist = {};
                                hist[q1.id] = [false];
                                hist[q2.id] = [false];
                                hist[q3.id] = [false];
                                localStorage.setItem('eigo_quest_history_v1', JSON.stringify(hist));
                            }"""
                        )
                        t47_page.reload(wait_until="domcontentloaded", timeout=15000)
                        t47_page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                        t47_page.click("#records-open-btn")
                        t47_page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        t47_page.click("#br-tab-questions")
                        t47_page.wait_for_selector("#filter-difficulty", state="visible", timeout=5000)

                        assert t47_page.evaluate("() => document.querySelectorAll('#filter-difficulty option').length") == 4
                        t47_page.click("#records-load-more-btn")
                        assert t47_page.evaluate("() => document.querySelectorAll('#records-list .record-row').length") == 100

                        for opt, exp_total, exp_weak in (("1", 700, 1), ("2", 724, 1), ("3", 460, 1), ("all", 1884, 3)):
                            t47_page.select_option("#filter-difficulty", opt)
                            rec_state = t47_page.evaluate(
                                """() => ({
                                    rows: document.querySelectorAll('#records-list .record-row').length,
                                    meta: document.getElementById('records-list-meta')?.textContent || '',
                                    weakCount: Number(document.getElementById('records-practice-weak-btn')?.dataset.weakCount || 0),
                                    badgeClasses: Array.from(document.querySelectorAll('#records-list .tag-difficulty')).map((el) => el.className),
                                })"""
                            )
                            assert rec_state["rows"] == 50, f"#filter-difficulty={opt} で50件リセット失敗: {rec_state}"
                            assert f"/ {exp_total}問" in rec_state["meta"], f"#filter-difficulty={opt} 件数不一致: {rec_state['meta']}"
                            assert rec_state["weakCount"] == exp_weak, f"#filter-difficulty={opt} 苦手件数不一致: {rec_state['weakCount']}"
                            if opt != "all":
                                assert len(rec_state["badgeClasses"]) == 50 and all(f"is-difficulty-{opt}" in c for c in rec_state["badgeClasses"])

                        # 6. レスポンシブ（375/768/1280px）× ライト/ダーク × タップ領域 ≥ 44px × WCAG AA ≥ 4.5:1
                        contrast_script = """(selectors) => {
                            const parseRgba = (s) => {
                                const m = String(s || '').match(/rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/);
                                return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : [0, 0, 0, 0];
                            };
                            const blend = (fg, bg) => {
                                const a = fg[3];
                                return [
                                    fg[0] * a + bg[0] * (1 - a),
                                    fg[1] * a + bg[1] * (1 - a),
                                    fg[2] * a + bg[2] * (1 - a),
                                    1,
                                ];
                            };
                            const effectiveBg = (el) => {
                                const stack = [];
                                let cur = el;
                                while (cur && cur.nodeType === 1) {
                                    const bg = parseRgba(getComputedStyle(cur).backgroundColor);
                                    if (bg[3] > 0) stack.push(bg);
                                    cur = cur.parentElement;
                                }
                                let acc = [255, 255, 255, 1];
                                for (let i = stack.length - 1; i >= 0; i -= 1) {
                                    acc = blend(stack[i], acc);
                                }
                                return acc;
                            };
                            const lum = ([r, g, b]) => {
                                const c = [r, g, b].map((v) => {
                                    const x = v / 255;
                                    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
                                });
                                return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
                            };
                            const ratio = (fg, bg) => {
                                const l1 = lum(fg);
                                const l2 = lum(bg);
                                return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                            };
                            return selectors.map((sel) => {
                                const el = document.querySelector(sel);
                                if (!el) return { sel, missing: true, ratio: 0 };
                                const bg = effectiveBg(el);
                                const fg = blend(parseRgba(getComputedStyle(el).color), bg);
                                return { sel, missing: false, ratio: ratio(fg, bg) };
                            });
                        }"""

                        # 戦績タブ④の難易度バッジコントラスト＆横スクロール確認（ライト・ダーク）
                        for theme_mode in ("light", "dark"):
                            t47_page.evaluate("(m) => { if (window.EigoTheme) window.EigoTheme.setMode(m); }", theme_mode)
                            t47_page.wait_for_timeout(280)
                            tag_ratios = t47_page.evaluate(
                                contrast_script,
                                [
                                    "#records-list .tag-difficulty.is-difficulty-1",
                                    "#records-list .tag-difficulty.is-difficulty-2",
                                    "#records-list .tag-difficulty.is-difficulty-3",
                                ],
                            )
                            for r in tag_ratios:
                                assert not r["missing"] and r["ratio"] >= 4.5, f"問題一覧バッジコントラスト不足 ({theme_mode}): {r}"
                            for w, h in ((375, 812), (768, 1024), (1280, 900)):
                                t47_page.set_viewport_size({"width": w, "height": h})
                                overflow = t47_page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                                assert overflow <= 1, f"Task #47 問題一覧横スクロール ({theme_mode} {w}px): +{overflow}px"

                        # 街画面へ戻り 3カード高さ ≥ 44px・コントラスト ≥ 4.5:1・横スクロールなし・ヘルプ確認
                        t47_page.set_viewport_size({"width": 1280, "height": 900})
                        t47_page.click("#records-back-setup-btn")
                        t47_page.wait_for_selector("#view-setup", state="visible", timeout=5000)

                        for theme_mode in ("light", "dark"):
                            t47_page.evaluate("(m) => { if (window.EigoTheme) window.EigoTheme.setMode(m); }", theme_mode)
                            t47_page.wait_for_timeout(280)
                            card_ratios = t47_page.evaluate(
                                contrast_script,
                                [
                                    "#setup-difficulty-1-btn .pattern-title",
                                    "#setup-difficulty-1-btn .difficulty-stars",
                                    "#setup-difficulty-1-btn .pattern-desc",
                                    "#setup-difficulty-1-btn .check-box",
                                    "#setup-difficulty-2-btn .pattern-title",
                                    "#setup-difficulty-2-btn .difficulty-stars",
                                    "#setup-difficulty-2-btn .pattern-desc",
                                    "#setup-difficulty-2-btn .check-box",
                                    "#setup-difficulty-3-btn .pattern-title",
                                    "#setup-difficulty-3-btn .difficulty-stars",
                                    "#setup-difficulty-3-btn .pattern-desc",
                                    "#setup-difficulty-3-btn .check-box",
                                ],
                            )
                            for r in card_ratios:
                                assert not r["missing"] and r["ratio"] >= 4.5, f"難易度カードコントラスト不足 ({theme_mode}): {r}"
                            for w, h in ((375, 812), (768, 1024), (1280, 900)):
                                t47_page.set_viewport_size({"width": w, "height": h})
                                overflow = t47_page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                                assert overflow <= 1, f"Task #47 街画面横スクロール ({theme_mode} {w}px): +{overflow}px"
                                for lv in (1, 2, 3):
                                    box = t47_page.locator(f"#setup-difficulty-{lv}-btn").bounding_box()
                                    assert box and box["height"] >= 44, f"難易度カード{lv}高さ不足 ({theme_mode} {w}px): {box}"

                        # ヘルプモーダルに難易度記載あり・レア度表記なし
                        t47_page.evaluate("() => { if (window.EigoTheme) window.EigoTheme.setMode('light'); }")
                        t47_page.click("#help-open-btn")
                        t47_page.wait_for_selector("#help-modal", state="visible", timeout=5000)
                        t47_page.locator("#help-modal .help-section summary").nth(4).click()
                        help_visible_text = t47_page.locator("#help-modal").inner_text()
                        help_all_text = t47_page.locator("#help-modal").text_content() or ""
                        assert (
                            "★ かんたん" in help_visible_text
                            and "★★ ふつう" in help_visible_text
                            and "★★★ むずかしい" in help_visible_text
                        ), f"ヘルプモーダル第5節に難易度記載なし: {help_visible_text}"
                        assert "レア度" not in help_all_text and "コモン" not in help_all_text, "ヘルプモーダルにレア度表記が混入"
                        t47_page.click("#help-close-btn")

                        assert len(t47_errors) == 0, f"Task #47 E2E 中に pageerror 発生: {t47_errors}"
                    finally:
                        t47_context.close()

                runner.check(
                    "Task #47: 難易度3カード複数選択・クロスフィルタ・全OFF永続・出題＆結果バッジ・タブ④50件リセット・WCAG AA・レスポンシブ・XSS耐性",
                    test_task47_question_difficulty,
                )

                def test_task50_cumulative_flag_highlight():
                    t50_context = browser.new_context(viewport={"width": 375, "height": 812})
                    t50_page = t50_context.new_page()
                    t50_errors = []
                    t50_page.on("pageerror", lambda err: t50_errors.append(str(err)))
                    try:
                        t50_page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        t50_page.wait_for_selector("#view-setup", state="visible", timeout=10000)

                        # ヘルパー: 指定3ボタンの累積点灯状態・色・aria-pressedを検証
                        def assert_flag_group(selector_prefix, is_quiz, expected_level, expected_colors, label):
                            # .flag-level-btn の transition (180ms) 完了後の確定色を検証する
                            t50_page.wait_for_timeout(260)
                            states = t50_page.evaluate(
                                """([prefix, isQuiz]) => {
                                    return [1, 2, 3].map((lv) => {
                                        const el = isQuiz
                                            ? document.querySelector(`#quiz-flag-btn-${lv}`)
                                            : document.querySelector(`${prefix} [data-flag-level="${lv}"]`);
                                        if (!el) return null;
                                        const cs = getComputedStyle(el);
                                        return {
                                            lv,
                                            isLit: el.classList.contains('is-lit'),
                                            isActive: el.classList.contains('is-active'),
                                            litLevel: el.getAttribute('data-lit-level'),
                                            ariaPressed: el.getAttribute('aria-pressed'),
                                            bg: cs.backgroundColor,
                                            border: cs.borderTopColor,
                                            color: cs.color,
                                        };
                                    });
                                }""",
                                [selector_prefix, is_quiz],
                            )
                            for st in states:
                                assert st is not None, f"{label}: ボタン要素なし"
                                lv = st["lv"]
                                exp_lit = expected_level > 0 and lv <= expected_level
                                exp_active = expected_level == lv
                                assert st["isLit"] == exp_lit, f"{label} lv={lv} is-lit: {st}"
                                assert st["isActive"] == exp_active, f"{label} lv={lv} is-active: {st}"
                                assert st["litLevel"] == (str(expected_level) if exp_lit else None), f"{label} lv={lv} data-lit-level: {st}"
                                assert st["ariaPressed"] == ("true" if exp_active else "false"), f"{label} lv={lv} aria-pressed: {st}"
                                exp_c = expected_colors[expected_level if exp_lit else 0]
                                assert st["bg"] == exp_c["bg"], f"{label} lv={lv} bg mismatch: {st['bg']} != {exp_c['bg']}"
                                assert st["border"] == exp_c["border"], f"{label} lv={lv} border mismatch: {st['border']} != {exp_c['border']}"
                                assert st["color"] == exp_c["color"], f"{label} lv={lv} color mismatch: {st['color']} != {exp_c['color']}"

                        expected_palette = {
                            "light": {
                                0: {"bg": "rgb(255, 255, 255)", "border": "rgb(184, 192, 204)", "color": "rgb(89, 101, 119)"},
                                1: {"bg": "rgb(219, 234, 254)", "border": "rgb(29, 78, 216)", "color": "rgb(30, 64, 175)"},
                                2: {"bg": "rgb(254, 243, 199)", "border": "rgb(217, 119, 6)", "color": "rgb(146, 64, 14)"},
                                3: {"bg": "rgb(254, 226, 226)", "border": "rgb(185, 28, 28)", "color": "rgb(153, 27, 27)"},
                            },
                            "dark": {
                                0: {"bg": "rgb(21, 31, 50)", "border": "rgb(71, 85, 105)", "color": "rgb(148, 163, 184)"},
                                1: {"bg": "rgba(59, 130, 246, 0.24)", "border": "rgb(96, 165, 250)", "color": "rgb(147, 197, 253)"},
                                2: {"bg": "rgba(245, 158, 11, 0.22)", "border": "rgb(251, 191, 36)", "color": "rgb(253, 224, 71)"},
                                3: {"bg": "rgba(239, 68, 68, 0.24)", "border": "rgb(248, 113, 113)", "color": "rgb(252, 165, 165)"},
                            },
                        }

                        # 1. クイズ画面（375px・横スクロールなし・ライト/ダーク・3->2->1->0遷移・ホバー非干渉・print配色）
                        t50_page.click("#start-quiz-btn")
                        t50_page.wait_for_selector("#quiz-flag-group", state="visible", timeout=5000)
                        assert not t50_page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth"), "Task #50 375px クイズ横スクロール発生"

                        for theme_mode in ("light", "dark"):
                            t50_page.evaluate(f"() => window.EigoTheme.setMode('{theme_mode}')")
                            t50_page.wait_for_timeout(120)
                            # light 開始時はデフォルト 3、dark 開始時は UI 操作で 3 に戻す
                            if t50_page.get_attribute("#quiz-flag-btn-3", "aria-pressed") != "true":
                                t50_page.click("#quiz-flag-btn-3")
                            assert_flag_group("#quiz-flag-group", True, 3, expected_palette[theme_mode], f"quiz-{theme_mode}-lv3")
                            # 累積点灯中の非選択ボタン(1)へ hover しても色が維持されること
                            t50_page.locator("#quiz-flag-btn-1").hover()
                            t50_page.wait_for_timeout(200)
                            assert_flag_group("#quiz-flag-group", True, 3, expected_palette[theme_mode], f"quiz-{theme_mode}-lv3-hover")
                            # 3 -> 2 -> 1 -> 0 遷移
                            t50_page.click("#quiz-flag-btn-2")
                            assert_flag_group("#quiz-flag-group", True, 2, expected_palette[theme_mode], f"quiz-{theme_mode}-lv2")
                            t50_page.click("#quiz-flag-btn-1")
                            assert_flag_group("#quiz-flag-group", True, 1, expected_palette[theme_mode], f"quiz-{theme_mode}-lv1")
                            t50_page.click("#quiz-flag-btn-1")
                            t50_page.mouse.move(0, 0)
                            assert_flag_group("#quiz-flag-group", True, 0, expected_palette[theme_mode], f"quiz-{theme_mode}-lv0")

                        # ダークモード中に @media print ではライト配色になること
                        t50_page.evaluate("() => window.EigoTheme.setMode('dark')")
                        t50_page.click("#quiz-flag-btn-2")
                        t50_page.emulate_media(media="print")
                        t50_page.wait_for_timeout(150)
                        assert_flag_group("#quiz-flag-group", True, 2, expected_palette["light"], "quiz-print-from-dark")
                        t50_page.emulate_media(media="screen")

                        # 2. 戦績タブ④（1280px・ライト/ダーク・降格＆解除）
                        t50_page.set_viewport_size({"width": 1280, "height": 800})
                        t50_page.evaluate("() => { localStorage.clear(); window.EigoTheme.setMode('light'); }")
                        t50_page.goto(f"{base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
                        t50_page.wait_for_selector("#view-setup", state="visible", timeout=10000)
                        t50_page.click("#records-open-btn")
                        t50_page.click("#br-tab-questions")
                        t50_page.wait_for_selector("#records-list .flag-group", state="visible", timeout=5000)
                        assert_flag_group("#records-list .flag-group", False, 3, expected_palette["light"], "records-light-lv3")
                        t50_page.locator('#records-list .flag-group [data-flag-level="2"]').first.click()
                        assert_flag_group("#records-list .flag-group", False, 2, expected_palette["light"], "records-light-lv2")
                        t50_page.evaluate("() => window.EigoTheme.setMode('dark')")
                        t50_page.wait_for_timeout(150)
                        assert_flag_group("#records-list .flag-group", False, 2, expected_palette["dark"], "records-dark-lv2")
                        t50_page.locator('#records-list .flag-group [data-flag-level="2"]').first.click()
                        t50_page.mouse.move(0, 0)
                        assert_flag_group("#records-list .flag-group", False, 0, expected_palette["dark"], "records-dark-lv0")

                        # 3. 結果画面（renderFlagGroupHtml 経由・累積点灯＆降格）
                        t50_page.evaluate(
                            """() => {
                                const chs = window.EigoQuestionBank.getChapters();
                                const pool = window.EigoGrading.buildQuestionPool(chs, chs.map(c => c.id), window.EigoGrading.PATTERN_ORDER);
                                const q = pool[0];
                                window.EigoStorage.setFlagLevel(q.key, 2);
                                const host = document.createElement('div');
                                host.id = 'task50-result-probe';
                                host.innerHTML = window.EigoEffectsUI.renderFlagGroupHtml(q.key);
                                document.body.appendChild(host);
                            }"""
                        )
                        assert_flag_group("#task50-result-probe", False, 2, expected_palette["dark"], "result-probe-dark-lv2")
                        t50_page.evaluate("() => { const p = document.getElementById('task50-result-probe'); if (p) p.remove(); }")

                        assert len(t50_errors) == 0, f"Task #50 E2E 中に pageerror 発生: {t50_errors}"
                    finally:
                        t50_context.close()

                runner.check(
                    "Task #50: 3段階フラグ累積型ハイライト(クイズ/結果/タブ④・同色統一・降格/解除・ホバー非干渉・ライト/ダーク・印刷・375px)",
                    test_task50_cumulative_flag_highlight,
                )

                # Task #51: 学習記録タブ改称・左端デフォルト選択・攻略中ロック案内・375px ライト/ダーク
                def test_task51_study_log_default_tab():
                    t51_context = browser.new_context(viewport={"width": 375, "height": 812})
                    t51_page = t51_context.new_page()
                    t51_errors = []
                    t51_page.on("pageerror", lambda err: t51_errors.append(str(err)))
                    try:
                        t51_page.goto(base_url, wait_until="domcontentloaded", timeout=15000)
                        t51_page.wait_for_selector("#view-setup", state="visible", timeout=5000)
                        # 文言「学習記録」同期確認（#records-open-btn title, #help-modal）
                        assert "学習記録" in (t51_page.locator("#records-open-btn").get_attribute("title") or "")
                        help_html = t51_page.locator("#help-modal").inner_html()
                        assert "学習記録" in help_html and "問題一覧" not in help_html

                        # 街画面から戦績を開く → 左端「学習記録」デフォルト
                        t51_page.click("#records-open-btn")
                        t51_page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        labels = [t.strip() for t in t51_page.locator("#br-tabs .br-tab-btn").all_inner_texts()]
                        assert labels == ["学習記録", "ステータス", "日別・順位", "図鑑"], f"タブ順不正: {labels}"
                        assert t51_page.locator("#br-panel-questions").is_visible()
                        assert t51_page.locator("#br-panel-questions h2.panel-title").inner_text().strip() == "学習記録"
                        t51_page.click("#records-back-setup-btn")
                        t51_page.wait_for_selector("#view-setup", state="visible", timeout=5000)

                        # ダンジョン攻略中 → 初期「学習記録」（ロック案内）・切替＆再オープン・375px ライト/ダーク
                        t51_page.click("#start-quiz-btn")
                        t51_page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        t51_page.click("#quiz-records-btn")
                        t51_page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert t51_page.locator("#br-panel-questions").is_visible()
                        assert t51_page.locator("#br-questions-locked-notice").is_visible()
                        assert not t51_page.locator("#br-questions-content").is_visible()
                        assert t51_page.locator("#br-tab-questions").is_disabled()
                        assert t51_page.locator("#br-tab-questions").inner_text().strip() == "🔒 学習記録"

                        # ライト/ダークで 375px 横スクロール・44px タップ領域・WCAG AA 4.5:1 確認
                        for theme_mode in ("light", "dark"):
                            t51_page.evaluate(f"() => document.documentElement.setAttribute('data-theme', '{theme_mode}')")
                            t51_page.wait_for_timeout(120)
                            metrics = t51_page.evaluate(
                                """() => {
                                    const parseRgb = (s) => {
                                        const m = String(s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                                        return m ? [+m[1], +m[2], +m[3]] : null;
                                    };
                                    const lum = ([r, g, b]) => {
                                        const f = (c) => {
                                            const x = c / 255;
                                            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
                                        };
                                        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
                                    };
                                    const ratio = (a, b) => {
                                        const l1 = lum(a), l2 = lum(b);
                                        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                                    };
                                    const btns = [...document.querySelectorAll('#br-tabs .br-tab-btn')];
                                    const heights = btns.map((b) => Math.round(b.getBoundingClientRect().height * 10) / 10);
                                    const q = document.getElementById('br-tab-questions');
                                    const cs = getComputedStyle(q);
                                    const fg = parseRgb(cs.color);
                                    const bg = parseRgb(cs.backgroundColor);
                                    const cr = fg && bg ? ratio(fg, bg) : 0;
                                    const overflow = document.documentElement.scrollWidth - window.innerWidth;
                                    return { overflow, heights, contrast: Math.round(cr * 100) / 100, fg: cs.color, bg: cs.backgroundColor };
                                }"""
                            )
                            assert metrics["overflow"] <= 1, f"Task #51 375px 横スクロール ({theme_mode}): {metrics}"
                            assert all(h >= 44 for h in metrics["heights"]), f"Task #51 タップ高さ44px未満 ({theme_mode}): {metrics}"
                            assert metrics["contrast"] >= 4.5, f"Task #51 🔒 学習記録 コントラスト4.5未満 ({theme_mode}): {metrics}"

                        # 別タブ切替後は disabled で戻れないが、閉じて開き直すと再び学習記録（ロック案内）
                        t51_page.click("#br-tab-status")
                        t51_page.wait_for_selector("#br-panel-status", state="visible", timeout=5000)
                        assert t51_page.locator("#br-tab-questions").is_disabled()
                        t51_page.click("#records-back-setup-btn")
                        t51_page.wait_for_selector("#view-quiz", state="visible", timeout=5000)
                        t51_page.click("#quiz-records-btn")
                        t51_page.wait_for_selector("#view-records", state="visible", timeout=5000)
                        assert t51_page.locator("#br-panel-questions").is_visible()
                        assert t51_page.locator("#br-questions-locked-notice").is_visible()
                        assert not t51_page.locator("#br-questions-content").is_visible()

                        assert len(t51_errors) == 0, f"Task #51 E2E 中に pageerror 発生: {t51_errors}"
                    finally:
                        t51_context.close()

                runner.check(
                    "Task #51: 学習記録タブ改称・左端デフォルト・攻略中ロック案内/再オープン・375pxライト/ダーク(44px/4.5:1)",
                    test_task51_study_log_default_tab,
                )

                # -----------------------------------------------------------
                # 8. 意図しない外部通信・pageerror 0 件確認
                # -----------------------------------------------------------
                print("\n[8] 外部通信・ランタイムエラー確認")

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
