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
                            const allQ = window.EigoGrading.buildQuestionPool(
                                window.EIGO_QUEST_CHAPTERS,
                                window.EIGO_QUEST_CHAPTERS.map((c) => c.id),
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
                            const allQ = window.EigoGrading.buildQuestionPool(
                                window.EIGO_QUEST_CHAPTERS,
                                window.EIGO_QUEST_CHAPTERS.map((c) => c.id),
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

                        # 2撃目で不正解 → HP 0 強制帰還（保留EXP破棄・EXP -300・オートセーブクリア）
                        page.click("#quiz-next-btn")
                        page.wait_for_selector("#quiz-choices-area .choice-btn", state="visible", timeout=5000)
                        _answer_current_choice(False)
                        page.wait_for_selector("#revive-overlay", state="visible", timeout=5000)

                        after_ko = _get_player_snapshot()
                        assert after_ko["exp"] == 200, f"HP0ペナルティ後の累計EXP想定外: {after_ko['exp']} != 200"
                        assert after_ko["itemTotal"] == 0, f"途中敗北でアイテムが増えています: {after_ko['itemTotal']}"
                        assert after_ko["autosave"] is None, f"HP0後にオートセーブが残っています: {after_ko['autosave']}"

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
                # 6. 意図しない外部通信・pageerror 0 件確認
                # -----------------------------------------------------------
                print("\n[6] 外部通信・ランタイムエラー確認")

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
