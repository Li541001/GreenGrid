import os
import json
from pathlib import Path
import socket
import subprocess
import time
import unittest
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
LAUNCH_FLAGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.url = cls.start_server(cls.addClassCleanup)
        playwright = sync_playwright().start()
        cls.addClassCleanup(playwright.stop)
        cls.browser = playwright.chromium.launch(args=LAUNCH_FLAGS)
        cls.test_url = cls.start_server(cls.addClassCleanup, dev=True)

    @classmethod
    def start_server(cls, add_cleanup, dev=False):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        command = ["node", "node_modules/vite/bin/vite.js"]
        command += ["--mode", "test"] if dev else ["preview"]
        server = subprocess.Popen(
            command + ["--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            cwd=ROOT,
            stdout=subprocess.DEVNULL,
        )
        add_cleanup(cls.close_server, server)
        for _ in range(100):
            if server.poll() is not None:
                raise RuntimeError("Vite exited. Run npm run build before E2E.")
            try:
                with urlopen(url, timeout=0.5):
                    return url
            except OSError:
                time.sleep(0.15)
        raise RuntimeError("Vite did not start.")

    @staticmethod
    def close_server(server):
        server.terminate()
        server.wait(timeout=5)

    def open_site(self, width=1440, height=900, enable_webgl=True, url=None,
                  reduced_motion="reduce", enter=True, missing_glb=False):
        page = self.browser.new_page(viewport={"width": width, "height": height}, reduced_motion=reduced_motion)
        self.addCleanup(page.close)
        render_errors = []
        page.on("pageerror", lambda error: render_errors.append(str(error)))
        page.on("console", lambda message: render_errors.append(message.text)
                if "THREE.WebGLProgram: Shader Error" in message.text else None)
        self.addCleanup(lambda: self.assertEqual(render_errors, []))
        if missing_glb:
            page.route("**/assets/models/meter.glb", lambda route: route.abort())
        if not enable_webgl:
            page.add_init_script("""
                const getContext = HTMLCanvasElement.prototype.getContext;
                HTMLCanvasElement.prototype.getContext = function (type, ...args) {
                    return type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl'
                        ? null : getContext.call(this, type, ...args);
                };
            """)
        page.goto(url or self.url)
        if enter:
            page.get_by_role("button", name="開始遊戲").click()
            page.get_by_role("button", name="略過序章").click()
            page.get_by_role("button", name="略過操作教學").click()
        if enable_webgl and enter:
            expect(page.locator('[data-marker="A"]')).to_be_visible(timeout=12000)
        return page

    def advance_to_minute(self, page, minute):
        clock = page.get_by_test_id("game-clock")
        speed = int(page.get_by_label("模擬倍速").input_value())
        target = minute * 60
        for _ in range(7):
            h, m, sec = map(int, clock.inner_text().split(".")[0].split(":"))
            current = h * 3600 + m * 60 + sec
            if current >= target:
                return
            resume = page.get_by_role("button", name="繼續營運")
            if resume.is_visible():
                resume.click()
            page.evaluate("(seconds) => window.__greenGridTestClock(seconds)", (target - current) / speed)
        raise AssertionError(f"Did not reach minute {minute}")

    def check_returning_guide(self, page):
        tasks = page.get_by_role("region", name="先確認今日任務")
        expect(tasks).to_be_visible(timeout=12000)
        expect(page.locator(".mission-panel")).to_have_class("mission-panel card guided-control")
        expect(page.get_by_role("button", name="今日任務")).to_have_attribute("aria-expanded", "true")
        expect(page.get_by_role("button", name="開始營運")).to_be_disabled()
        tasks.get_by_role("button", name="繼續").click()
        page.get_by_role("button", name="開啟產線 C").click()
        input_c = page.get_by_role("spinbutton", name="產線 C 功率百分比")
        input_c.fill("75")
        input_c.press("Enter")
        guide = page.locator(".operations-guide")
        guide.get_by_role("button", name="繼續").click()
        expect(guide.get_by_role("heading", name="需量反應｜降低用電尖峰")).to_be_visible()
        expect(guide.locator(".response-comparison")).to_be_visible()
        guide.get_by_role("button", name="繼續").click()
        expect(guide.get_by_role("heading", name="時間電價套利｜把訂單移到低價時段")).to_be_visible()
        expect(guide.locator(".lesson-savings")).to_be_visible()
        guide.get_by_role("button", name="繼續").click()
        expect(guide.get_by_role("heading", name="事件與本時段目標")).to_be_visible()
        expect(page.get_by_role("tab", name="本時段目標")).to_have_attribute("aria-selected", "true")
        guide.get_by_role("button", name="繼續").click()
        expect(page.get_by_role("region", name="輪到你指揮了")).to_be_visible()
        expect(page.get_by_role("button", name="開始營運")).to_be_focused()

    def test_development_speed_and_numbered_lesson_navigation(self):
        page = self.open_site(url=self.test_url, enable_webgl=False, enter=False)
        page.get_by_role("button", name="開始遊戲").click()

        def jump(number):
            jump_form = page.locator(".dev-step-jump")
            jump_form.get_by_role("spinbutton").fill(str(number))
            jump_form.get_by_role("button", name="跳轉").click()

        jump(14)
        expect(page.get_by_text("序章 14 / 16")).to_be_visible()
        page.get_by_role("button", name="繼續", exact=False).click()
        expect(page.get_by_role("dialog", name="先來試試看如何調度")).to_be_visible()
        jump(16)
        expect(page.get_by_text("序章 16 / 16")).to_be_visible()
        page.get_by_role("button", name="進入第一關").click()
        expect(page.get_by_text("操作教學 1 / 7")).to_be_visible()
        jump(3)
        input_c = page.get_by_role("spinbutton", name="產線 C 功率百分比")
        input_c.fill("75")
        input_c.press("Enter")
        jump(4)
        expect(page.get_by_text("操作教學 4 / 7")).to_be_visible()
        jump(3)
        expect(input_c).to_have_value("100")
        jump(7)
        speed = page.get_by_role("combobox", name="模擬倍速")
        speed.select_option("1800")
        page.get_by_role("button", name="開始營運").click()
        page.evaluate("window.__greenGridTestClock(1)")
        expect(page.get_by_test_id("game-clock")).to_have_text("00:30:00")

        player = self.open_site(enable_webgl=False)
        expect(player.locator(".dev-step-jump")).to_have_count(0)
        expect(player.locator('.speed-control option[value="1800"]')).to_have_count(0)

    def test_touch_pinch_and_compact_controls(self):
        for width, height in [(360, 640), (820, 1180), (1180, 820)]:
            with self.subTest(viewport=(width, height)):
                page = self.browser.new_page(
                    viewport={"width": width, "height": height},
                    is_mobile=True, has_touch=True, reduced_motion="reduce",
                )
                self.addCleanup(page.close)
                page.goto(self.test_url)
                page.get_by_role("button", name="開始遊戲").tap()
                expect(page.get_by_role("heading", name="你負責工廠的一天")).to_be_visible()
                page.get_by_role("button", name="略過序章").tap()
                self.check_returning_guide(page)
                page.get_by_role("button", name="開始營運").tap()
                expect(page.get_by_test_id("grid-power")).to_be_visible()
                chart = page.get_by_role("button", name="用電觀測")
                if width < height:
                    expect(chart).to_have_attribute("aria-expanded", "false")
                    chart.tap()
                    expect(chart).to_have_attribute("aria-expanded", "true")
                    chart.tap()
                canvas = page.locator(".site-canvas")
                expect(canvas).to_be_visible()
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_function("""() => ['A', 'C'].every(id =>
                    getComputedStyle(document.querySelector('[data-marker="' + id + '"]')).visibility === 'visible')
                """)
                distance = """() => {
                    const x = id => document.querySelector('[data-marker="' + id + '"]').getBoundingClientRect().x;
                    return Math.abs(x('A') - x('C'));
                }"""
                before = page.evaluate(distance)
                points = page.evaluate("""() => {
                    const canvas = document.querySelector('.site-canvas');
                    const rect = canvas.getBoundingClientRect();
                    for (const y of [.65, .7, .55, .6, .45]) {
                        const at = x => ({x: rect.x + x * rect.width, y: rect.y + y * rect.height});
                        const pair = [at(.38), at(.62)];
                        if (pair.every(({x,y}) => document.elementFromPoint(x,y) === canvas)) {
                            return pair.map((point,id) => ({...point,id}));
                        }
                    }
                    throw Error('No unobstructed two-finger gesture area');
                }""")
                touch = page.context.new_cdp_session(page)
                def dispatch(kind, touch_points):
                    touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": touch_points})
                dispatch("touchStart", points)
                spread = min(width * 0.09, 65)
                dispatch("touchMove", [
                    {**points[0], "x": points[0]["x"] - spread},
                    {**points[1], "x": points[1]["x"] + spread},
                ])
                dispatch("touchEnd", [])
                page.wait_for_function("(before) => (" + distance + ")() > before * 1.15", arg=before)
                expect(page.locator(".device-detail")).to_have_count(0)
                page.get_by_role("button", name="重設視角").tap()
                page.get_by_role("button", name="產線 C", exact=True).tap()
                expect(page.get_by_role("spinbutton", name="產線 C 功率百分比")).to_be_visible()
                page.get_by_role("button", name="關閉設備詳情").tap()
                expect(page.locator(".device-detail")).to_have_count(0)
                self.advance_to_minute(page, 1440)
                summary = page.locator(".day-summary")
                expect(summary.get_by_role("heading", name="今日營運結束")).to_be_visible()
                summary.get_by_role("button", name="重新開始").scroll_into_view_if_needed()
                expect(summary.get_by_role("button", name="重新開始")).to_be_in_viewport()
                self.assertTrue(summary.evaluate("el => el.scrollWidth <= el.clientWidth"))
                self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))

    def test_desktop_layout_and_device_details(self):
        for width, height in [(1024, 768), (1440, 900), (1920, 1080)]:
            with self.subTest(viewport=(width, height)):
                page = self.open_site(width, height)
                expect(page.get_by_role("heading", name="新店食品加工廠")).to_have_count(0)
                expect(page.get_by_text("2024/06/03")).to_be_visible()
                chart = page.get_by_role("region", name="用電觀測")
                expect(chart.get_by_text("全天瞬時購電")).to_be_in_viewport()
                expect(chart.get_by_text("實際購電", exact=True)).to_be_visible()
                expect(chart.get_by_label("電價時段背景圖例").get_by_text("尖峰", exact=False)).to_have_count(2)
                self.assertGreater(chart.locator("rect.chart-rate-band").count(), 2)
                expect(chart.locator('input[type="range"]')).to_have_count(0)
                expect(page.get_by_role("navigation", name="設備索引")).to_have_count(0)
                expect(page.locator('[data-marker="boundary"], [data-marker="pcc"]')).to_have_count(0)
                if width == 1440 and os.environ.get("GREENGRID_QA_SCREENSHOT"):
                    page.screenshot(path=os.environ["GREENGRID_QA_SCREENSHOT"])
                page.get_by_role("button", name="產線 C", exact=True).click()
                panel = page.get_by_role("complementary")
                expect(panel.get_by_role("heading", name="可延後訂單產線 C")).to_be_visible()
                expect(panel.locator(".device-facts").get_by_text("40 kW", exact=True)).to_be_visible()
                expect(panel.get_by_text("08:00–18:00")).to_be_visible()
                order = panel.locator(".device-facts > div").filter(has=page.get_by_text("訂單總量", exact=True))
                expect(order.get_by_text("600 單位", exact=True)).to_be_visible()
                page.keyboard.press("Escape")
                expect(panel).to_have_count(0)

    def test_raycast_drag_ctrl_zoom_and_reset(self):
        page = self.open_site()
        pin = page.locator('[data-marker="cold"]').bounding_box()
        self.assertIsNotNone(pin)
        page.mouse.click(pin["x"] + pin["width"] / 2, pin["y"] + pin["height"] + 35)

        panel = page.get_by_role("complementary")
        expect(panel.get_by_role("heading", name="冰箱")).to_be_visible()
        expect(panel.get_by_text("45 kW", exact=True)).to_be_visible()

        marker_a = page.locator('[data-marker="A"]')
        marker_c = page.locator('[data-marker="C"]')
        start = marker_a.bounding_box()["x"]
        initial_distance = marker_c.bounding_box()["x"] - start
        page.mouse.move(596, 443)
        page.mouse.down()
        page.mouse.move(664, 418, steps=4)
        page.mouse.up()
        page.wait_for_function("(x) => document.querySelector('[data-marker=A]').getBoundingClientRect().x > x + 40", arg=start)
        expect(panel).to_be_visible()

        page.mouse.wheel(0, -240)
        ordinary_distance = marker_c.bounding_box()["x"] - marker_a.bounding_box()["x"]
        self.assertAlmostEqual(ordinary_distance, initial_distance, delta=1)
        page.keyboard.down("Control")
        page.mouse.wheel(0, -240)
        page.keyboard.up("Control")
        page.wait_for_function("""(distance) => {
          const x = (id) => document.querySelector('[data-marker=' + id + ']').getBoundingClientRect().x;
          return x('C') - x('A') > distance * 1.20;
        }""", arg=initial_distance)

        page.get_by_role("button", name="重設視角").click()
        page.wait_for_function("(x) => Math.abs(document.querySelector('[data-marker=A]').getBoundingClientRect().x - x) < 1", arg=start)
        page.mouse.click(36, 540)
        expect(panel).to_have_count(0)

        page.get_by_role("button", name="計費電表", exact=True).click()
        expect(panel.get_by_role("heading", name="高壓計費電表")).to_be_visible()
        panel.get_by_role("button", name="關閉設備詳情").click()
        expect(panel).to_have_count(0)

    def test_can_dispatch_without_webgl(self):
        page = self.open_site(enable_webgl=False)
        expect(page.get_by_text("3D 場景無法顯示", exact=True)).to_be_visible()
        page.get_by_role("button", name="重新載入場景").click()
        expect(page.get_by_text("3D 場景無法顯示", exact=True)).to_be_visible()
        page.get_by_role("button", name="開啟工廠總覽", exact=True).click()
        expect(page.get_by_role("heading", name="新店食品加工廠")).to_be_visible()
        expect(page.get_by_role("spinbutton", name="產線 C 功率百分比")).to_be_visible()

    def test_production_clock_starts_and_pauses(self):
        page = self.open_site(reduced_motion="reduce")
        clock = page.get_by_test_id("game-clock")
        self.assertEqual(page.evaluate("typeof window.__greenGridTestClock"), "undefined")
        page.get_by_label("模擬倍速").select_option("300")
        page.get_by_role("button", name="開始營運").click()
        expect(clock).not_to_have_text("00:00:00")
        page.get_by_role("button", name="暫停", exact=True).click()
        expect(page.get_by_role("button", name="繼續營運")).to_be_visible()
        timestamp = clock.inner_text()
        page.wait_for_timeout(250)
        expect(clock).to_have_text(timestamp)

    def test_day_budget_line_command_and_retry(self):
        page = self.open_site(url=self.test_url)
        clock = page.get_by_test_id("game-clock")
        missions = page.locator(".mission-panel")
        chart_toggle = page.get_by_role("button", name="用電觀測")
        phase_tab = missions.get_by_role("tab", name="本時段目標")
        day_tab = missions.get_by_role("tab", name="全天任務")
        expect(phase_tab).to_be_visible()
        expect(day_tab).to_have_attribute("aria-selected", "true")
        expect(chart_toggle).to_have_attribute("aria-expanded", "true")
        day_widths = [column.bounding_box()["width"] for column in missions.locator(".mission-goals > div").all()]
        self.assertLess(day_tab.bounding_box()["x"], phase_tab.bounding_box()["x"])
        expect(page.locator(".camera-guide .mouse-camera-hint")).to_have_count(0)
        expect(page.get_by_test_id("grid-power")).to_have_text("40 / 120 kW")
        page.get_by_role("button", name="開始營運").click()
        page.evaluate("window.__greenGridTestClock(1500)")
        expect(clock).to_have_text("08:00:00")
        expect(page.get_by_role("button", name="繼續營運")).to_be_visible()
        expect(page.get_by_test_id("grid-power")).to_have_text("160 / 120 kW")
        expect(page.get_by_test_id("grid-power").locator(".over-contract")).to_have_text("160")
        expect(page.locator(".shift-opening")).to_contain_text("工廠開工")
        expect(page.locator(".shift-opening .event-notice-icon")).to_be_visible()
        expect(page.locator(".shift-opening .event-pause-tag")).to_have_text("已暫停")
        expect(chart_toggle).to_have_attribute("aria-expanded", "true")
        expect(phase_tab).to_have_attribute("aria-selected", "true")
        expect(missions.locator("[data-status=pending]")).to_contain_text("0 / 300 單位")
        expect(page.get_by_role("region", name="用電觀測").locator(".phase-objectives")).to_have_count(0)
        day_tab.click()
        expect(missions.get_by_role("tabpanel", name="全天任務")).to_contain_text("最低總產量")
        expect(missions.get_by_role("region", name="開工目標")).to_have_count(0)
        day_tab.press("ArrowRight")
        expect(phase_tab).to_be_focused()
        expect(phase_tab).to_have_attribute("aria-selected", "true")
        missions.get_by_role("button", name="今日任務").click()
        expect(phase_tab).to_be_visible()
        expect(day_tab).to_be_visible()
        expect(missions.get_by_role("tabpanel")).to_have_count(0)
        page.get_by_role("button", name="工廠總覽", exact=True).click()
        expect(page.get_by_test_id("factory-power")).to_have_text("160 kW")
        expect(page.get_by_test_id("factory-production-rate")).to_have_text("300 單位／小時")
        factory_setpoint = page.get_by_role("spinbutton", name="產線 A 功率百分比")
        factory_setpoint.fill("50")
        factory_setpoint.press("Enter")
        expect(page.get_by_test_id("factory-power")).to_have_text("140 kW")
        expect(page.get_by_test_id("factory-production-rate")).to_have_text("250 單位／小時")
        factory_setpoint.fill("100")
        factory_setpoint.press("Enter")
        page.get_by_role("button", name="關閉設備詳情").click()
        page.get_by_role("button", name="產線 A", exact=True).click()
        setpoint = page.get_by_role("spinbutton", name="產線 A 功率百分比")
        setpoint.fill("12.345")
        setpoint.press("Tab")
        expect(setpoint).to_have_value("12.5")
        expect(page.get_by_test_id("power-A")).to_have_text("5 kW")
        expect(page.locator('[data-marker="A"]')).to_have_text("A5 kW")
        expect(page.get_by_test_id("grid-power")).to_have_text("125 / 120 kW")
        setpoint.fill("100")
        setpoint.press("Tab")
        expect(page.get_by_test_id("power-A")).to_have_text("40 kW")
        page.get_by_role("button", name="關閉設備詳情").click()
        page.get_by_role("button", name="繼續營運").click()
        page.get_by_role("button", name="暫停", exact=True).focus()
        for _ in range(3):
            page.evaluate("window.__greenGridTestClock(3)")
            expect(page.get_by_test_id("readout-actual")).to_have_text("160 kW")
        self.advance_to_minute(page, 540)
        expect(page.locator(".shift-semiStart")).to_contain_text("半尖峰電價開始")
        expect(phase_tab).to_have_attribute("aria-selected", "true")
        expect(missions.get_by_role("region", name="半尖峰目標")).to_contain_text("0 / 130 單位")
        page.evaluate("window.__greenGridTestClock(100)")
        expect(clock).to_have_text("09:00:00")
        self.advance_to_minute(page, 620)
        expect(missions.locator("[data-status=met]")).to_contain_text("/ 130 單位")
        day_tab.click()
        self.assertEqual(day_widths, [column.bounding_box()["width"] for column in missions.locator(".mission-goals > div").all()])
        self.advance_to_minute(page, 660)
        expect(clock).to_have_text("11:00:00")
        expect(page.get_by_test_id("grid-power")).to_have_text("175 / 120 kW")
        expect(page.locator('[data-marker="cold"]')).to_have_text("冰箱45 kW")
        expect(page.locator(".shift-coldUp")).to_contain_text("冰箱增載開始")
        expect(page.locator('[data-marker="cold"]')).to_have_class("map-pin event-device-signal")
        cold_goals = page.get_by_role("region", name="冰箱增載目標")
        expect(cold_goals).to_contain_text("≤ 120 kW")
        expect(cold_goals).to_contain_text("0 次 · 目標 0 次")
        expect(cold_goals.locator(".objective-action")).to_contain_text("55 kW")
        expect(page.locator(".shift-coldUp .event-pause-tag")).to_have_text("已暫停")
        expect(page.locator(".shift-coldUp button")).to_have_count(0)
        self.advance_to_minute(page, 675)
        expect(cold_goals.locator("[data-status=failed]")).to_contain_text("1 次")
        self.advance_to_minute(page, 720)
        expect(missions.get_by_role("region", name="尖峰前準備")).to_be_visible()
        self.advance_to_minute(page, 960)
        expect(clock).to_have_text("16:00:00")
        expect(page.locator(".shift-peakStart")).to_contain_text("尖峰電價開始")
        expect(page.locator(".tariff-event-signal")).to_be_visible()
        expect(page.get_by_role("region", name="尖峰調度目標")).to_contain_text("600 / 500 單位")
        reward_total = page.get_by_test_id("reward-points").locator("strong")
        expect(reward_total).to_have_text("0")
        self.advance_to_minute(page, 1080)
        expect(clock).to_have_text("18:00:00")
        expect(page.locator(".shift-closing")).to_contain_text("工廠下班")
        expect(page.locator(".shift-closing .event-notice-icon")).to_be_visible()
        page.get_by_role("button", name="繼續營運").click()
        interlude = page.evaluate("""async () => {
            window.__greenGridTestClock(1080)
            await Promise.resolve()
            return document.querySelector('.interlude-results')?.textContent
        }""")
        self.assertIn("結算分析", interlude)
        expect(clock).to_have_text("24:00:00")
        expect(page.get_by_role("heading", name="今日營運結束")).to_be_visible()
        expect(page.get_by_test_id("final-profit")).to_have_text("NT$ 1,076.92")
        expect(page.get_by_text("已達成生產門檻", exact=True)).to_be_visible()
        expect(page.get_by_test_id("result-score")).to_have_text("0 分")
        stars = page.get_by_role("img", name="1 顆星，共 3 顆")
        expect(stars.locator("span")).to_have_count(3)
        expect(stars.locator(".is-earned")).to_have_count(1)
        self.assertLess(stars.bounding_box()["y"], page.get_by_test_id("result-score").bounding_box()["y"])
        expect(page.locator(".summary-backdrop")).to_have_css("backdrop-filter", "blur(8px)")
        expect(page.get_by_role("list", name="已發生事件，新到舊")).to_have_count(0)
        timeline = page.get_by_role("region", name="本次調度分析")
        expect(timeline.locator(".dispatch-timeline")).to_have_css("grid-auto-flow", "column")
        expect(timeline.get_by_role("heading", name="需量反應")).to_have_count(0)
        timeline.get_by_role("button", name="11:00 需量反應").hover()
        expect(timeline.get_by_role("heading", name="需量反應")).to_be_visible()
        expect(timeline.get_by_role("heading", name="時間電價套利")).to_have_count(0)
        timeline.get_by_role("button", name="16:00 時間電價套利").hover()
        expect(timeline.get_by_role("heading", name="時間電價套利")).to_be_visible()
        expect(timeline.get_by_role("heading", name="需量反應")).to_have_count(0)
        page.locator(".ledger-segment[data-series=energyCost]").hover()
        expect(page.locator(".ledger-legend.is-active[data-series=energyCost]")).to_be_visible()
        page.locator(".ledger-legend[data-series=energyCost]").hover()
        expect(page.locator(".ledger-segment.is-active[data-series=energyCost]")).to_be_visible()
        expect(timeline.locator(".timeline-note")).to_have_count(0)
        expect(page.get_by_role("region", name="產量與電費").locator("dt")).to_have_count(6)
        expect(page.get_by_role("region", name="全天用電與需量").locator(".chart-demand")).to_be_visible()
        expect(page.get_by_role("heading", name="滿分參考排程")).to_be_visible()
        event_results = page.get_by_role("region", name="重要事件完成度")
        expect(event_results.locator(".event-metric-met").first).to_be_visible()
        expect(event_results.locator(".event-metric-missed").first).to_be_visible()
        expect(reward_total).to_have_text("60")
        page.get_by_role("button", name="重新開始", exact=True).click()
        expect(clock).to_have_text("00:00:00")
        expect(reward_total).to_have_text("60")
        expect(page.get_by_test_id("grid-power")).to_have_text("40 / 120 kW")
        expect(page.get_by_test_id("grid-power").locator(".over-contract")).to_have_count(0)
        self.check_returning_guide(page)

    def test_walks_all_prologue_steps_then_replays_and_skips(self):
        page = self.open_site(enter=False, reduced_motion="no-preference")
        expect(page.locator(".chapter")).to_have_count(0)
        page.get_by_role("button", name="開始遊戲").click()
        expect(page.locator(".chapter-number")).to_have_text("序章")
        expect(page.get_by_text("序章 1 / 16")).to_be_visible()
        expect(page.locator('[data-marker="grid"]')).to_be_hidden()
        for index in range(1, 17):
            expect(page.get_by_text(f"序章 {index} / 16")).to_be_visible()
            expect(page.get_by_test_id("game-clock")).to_have_text("00:00:00")
            if index == 2:
                expect(page.locator(".chart-dock.is-centered")).to_be_visible()
                page.locator(".chart-dock").evaluate("el => { el.dataset.transitionTest = 'same-card'; }")
            if index == 3:
                expect(page.locator(".chart-dock:not(.is-centered)")).to_have_attribute("data-transition-test", "same-card")
                expect(page.get_by_role("heading", name="冰箱｜全天固定負載")).to_be_visible()
                expect(page.locator('[data-marker="cold"]')).to_have_class("map-pin is-tutorial-focus")
                scene = page.locator("canvas.site-canvas").bounding_box()
                dialogue = page.locator(".dialogue-card").bounding_box()
                self.assertLessEqual(scene["x"] + scene["width"], dialogue["x"] + 1)
            if index == 4:
                expect(page.get_by_role("heading", name="基礎維生｜全天固定負載")).to_be_visible()
            if index == 5:
                expect(page.get_by_role("heading", name="產線 A、B｜即時生產")).to_be_visible()
            if index == 6:
                expect(page.get_by_role("heading", name="產線 C｜可移轉的訂單")).to_be_visible()
            if index == 9:
                expect(page.locator('[data-marker="boundary"]')).to_be_visible()
                page.get_by_role("button", name="上一步").click()
                expect(page.get_by_text("序章 8 / 16")).to_be_visible()
                page.get_by_role("button", name="繼續", exact=False).click()
                expect(page.get_by_text("序章 9 / 16")).to_be_visible()
            if index == 12:
                expect(page.locator('[data-marker="pcc"]')).to_be_visible()
            if index == 13:
                expect(page.locator(".lesson-timeline")).to_be_visible()
                expect(page.locator(".dialogue-card a")).to_have_count(0)
            if index == 14:
                expect(page.locator(".chart-dock .contract-reveal")).to_have_count(1)
                expect(page.locator(".chart-contract-tag")).to_contain_text("契約容量 120 kW")
            page.get_by_role("button", name="進入第一關" if index == 16 else "繼續").click()
            if index == 14:
                practice = page.get_by_role("dialog", name="先來試試看如何調度")
                expect(practice.get_by_role("button", name="繼續")).to_be_disabled()
                practice.get_by_role("button", name="上一步").click()
                expect(page.get_by_text("序章 14 / 16")).to_be_visible()
                page.get_by_role("button", name="繼續").click()
                practice.get_by_role("combobox").select_option("8")
                practice.get_by_role("button", name="烘烤作業", exact=False).first.click()
                practice.get_by_role("combobox").select_option("11")
                expect(practice.get_by_role("status")).to_contain_text("超過契約容量")
                practice.get_by_role("combobox").select_option("13")
                practice.get_by_role("button", name="設備清洗", exact=False).first.click()
                practice.get_by_role("combobox").select_option("15")
                expect(practice.get_by_role("status")).to_contain_text("排程完成")
                practice.get_by_role("button", name="繼續").click()
        expect(page.locator(".interlude-entry")).to_contain_text("第一關")
        expect(page.get_by_role("button", name="開始營運")).to_be_disabled()
        expect(page.locator(".chapter-number")).to_have_text("第一關")
        guide = page.get_by_role("region", name="先確認今日任務")
        expect(guide).to_be_visible()
        guide.get_by_role("button", name="繼續").click()
        page.get_by_role("button", name="產線 C", exact=True).click()
        percent = page.get_by_role("spinbutton", name="產線 C 功率百分比")
        expect(percent).to_be_focused()
        percent.press("Control+a")
        percent.press_sequentially("62.5")
        percent.press("Enter")
        expect(percent).to_have_value("62.5")
        expect(page.get_by_role("status").filter(has_text="已完成調整")).to_be_visible()
        page.locator(".operations-guide").get_by_role("button", name="繼續").click()
        expect(page.locator(".operations-guide .demand-plot")).to_have_count(2)
        expect(page.locator(".response-comparison")).to_contain_text("125 kW")
        expect(page.locator(".response-comparison")).to_contain_text("115 kW")
        page.locator(".operations-guide").get_by_role("button", name="上一步").click()
        expect(percent).to_have_value("100")
        expect(percent).to_be_focused()
        percent.fill("50")
        percent.press("Enter")
        page.locator(".operations-guide").get_by_role("button", name="繼續").click()
        expect(page.locator(".response-comparison")).to_be_visible()
        page.locator(".operations-guide").get_by_role("button", name="繼續").click()
        expect(page.locator(".operations-guide .lesson-savings")).to_be_visible()
        page.locator(".operations-guide").get_by_role("button", name="繼續").click()
        start = page.get_by_role("button", name="開始營運")
        expect(start).to_be_focused()
        expect(page.get_by_test_id("game-clock")).to_have_text("00:00:00")
        start.press("Enter")
        expect(page.locator(".operations-guide")).to_have_count(0)
        page.get_by_role("button", name="產線 C", exact=True).click()
        expect(percent).to_have_value("100")
        expect(page.locator('[data-marker="A"]')).to_be_visible()
        expect(page.locator('[data-marker="boundary"], [data-marker="pcc"]')).to_have_count(0)
        page.get_by_role("button", name="今日任務").click()
        expect(page.get_by_role("button", name="今日任務")).to_have_attribute("aria-expanded", "false")
        page.get_by_role("button", name="返回主選單").click()
        page.get_by_role("button", name="重看序章").click()
        page.get_by_role("button", name="略過序章").click()
        expect(page.get_by_test_id("game-clock")).to_have_text("00:00:00")
        self.check_returning_guide(page)
        expect(page.locator('[data-marker="grid"]')).to_be_visible()

    def test_all_events_are_listed_and_older_entries_reveal_on_hover(self):
        page = self.open_site(width=1024, height=768, url=self.test_url)
        page.get_by_role("button", name="開始營運").click()
        self.advance_to_minute(page, 1080)
        history = page.get_by_role("list", name="已發生事件，新到舊")
        rows = history.locator("li")
        self.assertGreater(rows.count(), 12)
        expect(rows.first).to_contain_text("產線停止")
        expect(rows.last).to_contain_text("今日營運開始")
        expect(rows.nth(3)).to_have_css("opacity", "0.38")
        history.hover(position={"x": 15, "y": 15})
        expect(rows.nth(3)).to_have_css("opacity", "1")
        feed = page.locator(".event-feed").bounding_box()
        chart = page.get_by_role("region", name="用電觀測").bounding_box()
        self.assertLessEqual(feed["y"] + feed["height"], chart["y"])
        page.mouse.wheel(0, 700)
        page.wait_for_function("document.querySelector('.event-log').scrollTop > 0")

    def test_base_equipment_opens_from_its_scene_label(self):
        page = self.open_site()
        page.get_by_role("button", name="基礎維生設備", exact=True).click()
        panel = page.get_by_role("complementary")
        expect(panel.get_by_role("heading", name="基礎維生設備")).to_be_visible()
        expect(panel.get_by_text("固定，不可調")).to_be_visible()
        expect(panel.get_by_text("240 kWh")).to_be_visible()
        expect(panel.get_by_text("00:00–24:00")).to_be_visible()
        expect(panel.locator('input[type="range"]')).to_have_count(0)

    def test_reference_schedule_saves_top_score_and_retry_is_clean(self):
        page = self.open_site(url=self.test_url)
        fixture = json.loads((ROOT / "docs/greengrid/reference_results.json").read_text(encoding="utf-8"))
        page.get_by_role("button", name="工廠總覽", exact=True).click()
        page.get_by_label("模擬倍速").select_option("300")
        page.get_by_role("button", name="開始營運").click()
        for step in fixture["referenceSchedule"]:
            self.advance_to_minute(page, step["minute"])
            for line, value in zip("ABC", step["u"]):
                control = page.get_by_role("spinbutton", name=f"產線 {line} 功率百分比")
                control.fill(str(value * 100))
                control.press("Tab")
        self.advance_to_minute(page, 1440)
        expect(page.get_by_test_id("result-score")).to_have_text("100 分")
        expect(page.get_by_test_id("final-profit")).to_have_text(f'NT$ {fixture["reference"]["profit"]:,.2f}')
        expect(page.get_by_test_id("best-strategy-profit")).to_have_text(f'NT$ {fixture["reference"]["profit"]:,.2f}')
        timeline = page.get_by_role("region", name="本次調度分析")
        timeline.get_by_role("button").filter(has_text="09:00").hover()
        expect(timeline.locator(".timeline-notes")).to_contain_text("調低 C 產線後的瞬時購電")
        timeline.get_by_role("button").filter(has_text="16:00").hover()
        expect(timeline.locator(".timeline-notes")).to_contain_text("你在尖峰調低 C")
        for _ in range(5):
            page.get_by_role("button", name="重新開始").click()
            expect(page.get_by_test_id("game-clock")).to_have_text("00:00:00")
            expect(page.locator("canvas.site-canvas")).to_have_count(1)
            self.check_returning_guide(page)
            page.get_by_role("button", name="開始營運").click()
            self.advance_to_minute(page, 1440)
            expect(page.get_by_test_id("final-profit")).to_have_text("NT$ 1,076.92")
        page.reload()
        page.get_by_role("button", name="關卡選擇").click()
        expect(page.get_by_text(f'最佳 100 分 · NT$ {fixture["reference"]["profit"]:,.2f}')).to_be_visible()
        expect(page.get_by_text("開發中", exact=True)).to_be_visible()

    def test_event_points_arrive_in_header_after_collection(self):
        page = self.open_site(url=self.test_url, enable_webgl=False, reduced_motion="no-preference")
        page.get_by_role("button", name="開始營運").click()
        page.evaluate("""() => {
            const count = document.querySelector('#level-reward-points strong')
            window.__rewardTickSamples = []
            new MutationObserver(() => window.__rewardTickSamples.push(Number(count.textContent)))
                .observe(count, { childList: true, characterData: true, subtree: true })
        }""")
        self.advance_to_minute(page, 1440)
        reward_total = page.get_by_test_id("reward-points").locator("strong")
        flight = page.locator(".reward-flight").first
        expect(flight.locator("svg")).to_be_attached()
        expect(flight).to_have_text("")
        expect(reward_total).to_have_text("0")
        expect(reward_total).to_have_text("60")
        self.assertTrue(any(0 < value < 60 for value in page.evaluate("window.__rewardTickSamples")))
        expect(page.locator(".reward-flight")).to_have_count(0)

    def test_failed_production_and_missing_model_fallback(self):
        page = self.open_site(url=self.test_url, missing_glb=True)
        page.get_by_role("button", name="計費電表", exact=True).click()
        expect(page.locator('[data-marker="meter"]')).to_be_visible()
        expect(page.get_by_role("heading", name="高壓計費電表")).to_be_visible()
        page.get_by_role("button", name="工廠總覽", exact=True).click()
        for line in "ABC":
            control = page.get_by_role("spinbutton", name=f"產線 {line} 功率百分比")
            control.fill("0")
            control.press("Tab")
        page.get_by_role("button", name="開始營運").click()
        self.advance_to_minute(page, 1440)
        expect(page.get_by_text("未通關", exact=True)).to_be_visible()
        expect(page.get_by_text("總產量尚差 2,400 單位。")).to_have_count(0)
        expect(page.get_by_test_id("result-score")).to_have_count(0)
