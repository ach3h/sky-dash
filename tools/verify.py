"""Sky Dash 端到端验证（Playwright + 系统 Chrome，无头）。
用法: python3 tools/verify.py [URL] [--shots DIR]
  URL 默认 https://achlab.top/sky-dash/
  --shots DIR  额外保存游戏截图（gameplay_01.png 桌面、gameplay_02.png 手机横屏）
不会向在线榜写入数据：上传测试使用 0 分或拦截接口（真实 POST 用 tools/test_api.mjs 单独测）。
"""
import json, sys, time
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
SHOTS = None
if "--shots" in args:
    i = args.index("--shots"); SHOTS = args[i + 1]; del args[i:i + 2]
URL = args[0] if args else "https://achlab.top/sky-dash/"
if not URL.endswith("/"): URL += "/"
results = []
def check(name, cond, info=None):
    results.append((name, bool(cond), info)); print(("PASS " if cond else "FAIL ") + name + ("" if info is None else "  " + json.dumps(info, ensure_ascii=False)[:300]), flush=True)

IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
def ctx_desktop(b): return b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
def ctx_mobile(b, w, h): return b.new_context(viewport={"width": w, "height": h}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent=IPHONE_UA)
def S(pg, expr): return pg.evaluate("() => { const S = window.__sky.S; return (" + expr + "); }")
def wait_mode(pg, mode, timeout=15):
    t = time.time()
    while time.time() - t < timeout:
        if pg.evaluate("() => window.__sky && window.__sky.mode") == mode: return True
        pg.wait_for_timeout(100)
    return False
def errors_of(pg):
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    return errs
def visible(pg, sel): return pg.evaluate("(s) => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden') && e.offsetParent !== null; }", sel)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required", "--enable-gpu-rasterization"])

    # ---------- A. 桌面键盘完整一局 ----------
    ctx = ctx_desktop(b); pg = ctx.new_page(); errs = errors_of(pg)
    resp = pg.goto(URL, wait_until="load")
    check("A1 桌面加载 200", resp and resp.status == 200, resp and resp.status)
    pg.wait_for_function("() => !!window.__sky", timeout=15000)
    check("A2 标题页可见", visible(pg, "#scr-title"))
    pg.keyboard.press("Enter")
    check("A3 回车开始 → 3-2-1 倒计时", wait_mode(pg, "countdown", 3))
    check("A4 倒计时结束进入游戏", wait_mode(pg, "play", 6))
    pg.wait_for_timeout(1200)
    fps = pg.evaluate("() => window.__sky.fps")
    check("A5 桌面帧率 ≥ 55 fps", fps >= 55, round(fps, 1))
    pg.keyboard.press("Escape"); check("A8 Esc 暂停", wait_mode(pg, "paused", 2) and visible(pg, "#scr-pause"))
    pg.keyboard.press("KeyP"); check("A9 P 继续", wait_mode(pg, "play", 2))
    pg.click("#btn-pause"); check("A9b 右上角暂停按钮", wait_mode(pg, "paused", 2)); pg.click("#btn-resume"); wait_mode(pg, "play", 2)
    pg.keyboard.down("KeyD"); pg.wait_for_timeout(400); vx = S(pg, "S.vx"); pg.keyboard.up("KeyD")
    pg.keyboard.down("KeyW"); pg.wait_for_timeout(300); vy = S(pg, "S.vy"); pg.keyboard.up("KeyW")
    check("A6 D 右移 / W 上升（满输入 110 u/s）", vx > 100 and vy > 50, {"vx": vx, "vy": vy})
    pg.evaluate("() => { const S = window.__sky.S; S.x = -60; S.y = 12; S.vx = 0; S.vy = 0; S.invulnT = 3; }")
    pg.keyboard.down("KeyW"); pg.keyboard.down("KeyD"); pg.wait_for_timeout(600)
    vv = S(pg, "[S.vx, S.vy]"); pg.keyboard.up("KeyW"); pg.keyboard.up("KeyD")
    check("A7 对角归一化（每轴 ≈ 77.8，合速 110）", abs(vv[0] - 77.78) < 1 and abs(vv[1] - 77.78) < 1, vv)
    pg.evaluate("() => { window.__sky.S.invulnT = 0; }")
    pg.keyboard.down("KeyA"); pg.keyboard.down("KeyS")
    check("A10 撞墙 → 结算页", wait_mode(pg, "result", 20) and visible(pg, "#scr-result"), S(pg, "S.events"))
    pg.keyboard.up("KeyA"); pg.keyboard.up("KeyS")
    sc = S(pg, "S.score")
    check("A11 结算显示分数 / 最高分 / 档位", pg.inner_text("#res-score") == str(sc) and pg.inner_text("#res-lv").startswith("LV."), {"score": sc, "best": pg.inner_text("#res-best")})
    pg.click("#btn-again")
    check("A12 结算 → 再来一局：1 次点击即开始倒计时", wait_mode(pg, "countdown", 2))
    pg.reload(); pg.wait_for_function("() => !!window.__sky")
    loc = pg.evaluate("() => JSON.parse(localStorage.getItem('skydash.local.v1') || '[]')")
    check("A13 刷新后本地记录仍在（localStorage）", len(loc) >= 1 and pg.evaluate("() => localStorage.getItem('skydash.best') !== null"), loc[:2])
    pg.click("#btn-board-title"); pg.wait_for_timeout(300)
    check("A14 本地排行榜页显示记录", pg.locator("#board-list tr").count() >= 2)
    pg.click(".tab[data-tab=online]"); pg.wait_for_timeout(2500)
    txt = pg.inner_text("#board-list")
    check("A15 在线榜 GET 能读取（表格或空榜提示）", ("昵称" in txt) or ("还没有人" in txt), txt[:80])
    check("A16 无 JS 错误", not [e for e in errs if "favicon" not in e], errs[:3])
    ctx.close()

    # ---------- B. 档位 / 速度封顶 / 可达性（自动驾驶 + 10 倍时间） ----------
    ctx = ctx_desktop(b); pg = ctx.new_page()
    pg.goto(URL + "?autopilot=1&ts=10&seed=20261214"); pg.wait_for_function("() => !!window.__sky")
    pg.evaluate("() => window.__sky.start()")
    wait_mode(pg, "play", 6)
    t0 = time.time()
    while time.time() - t0 < 60:
        if S(pg, "S.score") >= 160 or pg.evaluate("() => window.__sky.mode") != "play" and time.time() - t0 > 2: break
        pg.wait_for_timeout(250)
    ev = S(pg, "S.events"); sc = S(pg, "S.score")
    lv = [e for e in ev if e["t"] == "level"]
    exp = [(10, 2, 135), (20, 3, 150), (30, 4, 165), (40, 5, 180), (50, 6, 195), (60, 7, 210), (70, 8, 225), (80, 9, 230), (90, 10, 235), (100, 11, 240), (110, 12, 245), (120, 13, 250), (130, 14, 255), (140, 15, 260), (150, 16, 260)]
    got = [(e["score"], e["level"], e["speed"]) for e in lv]
    check("B1 自动驾驶连续过 ≥150 面墙无撞墙（可达性）", sc >= 150 and not [e for e in ev if e["t"] == "crash"], {"score": sc, "crash": [e for e in ev if e["t"] == "crash"][:1]})
    check("B2 每 10 面墙升一档，速度按表，Lv8 后 +5/档", got[:len(exp)] == exp[:len(got)] and len(got) >= 14, got)
    check("B3 速度封顶 260", S(pg, "S.speed") <= 260 and max([g[2] for g in got] or [0]) == 260, S(pg, "S.speed"))
    reach = pg.evaluate("""() => { const c = window.__sky.S.course, cfg = window.__sky.cfg; let worst = 0;
      for (let i = 3; i < c.walls.length; i++) { const w = c.walls[i], p = c.walls[i-1], row = cfg.tiers.filter(t => i >= t.at).pop();
        const t = { speed: Math.min(cfg.tierAfter.speedCap, row.speed + (row === cfg.tiers[cfg.tiers.length-1] ? Math.floor((i-row.at)/10)*5 : 0)), spacing: row.spacing, maxOffset: row.maxOffset };
        const lim = Math.min(t.maxOffset, 0.7 * cfg.move.maxSpeed * t.spacing / t.speed); worst = Math.max(worst, Math.hypot(w.cx-p.cx, w.cy-p.cy) / lim); } return worst; }""")
    check("B4 所有已生成墙的缺口偏移 ≤ 可达上限", reach <= 1.000001, round(reach, 4))
    ctx.close()

    # ---------- C. 道具：护盾 / 缩小 ----------
    ctx = ctx_desktop(b); pg = ctx.new_page()
    pg.goto(URL + "?autopilot=pu&ts=8&seed=99"); pg.wait_for_function("() => !!window.__sky")
    pg.evaluate("() => window.__sky.start()")
    wait_mode(pg, "play", 6)
    seen = {}; t0 = time.time(); shrink_ok = None
    while time.time() - t0 < 60 and len(seen) < 2:
        for e in S(pg, "S.events"):
            if e["t"] == "pickup": seen[e["type"]] = e
        if "shrink" in seen and shrink_ok is None:
            st = S(pg, "({shrinkT: S.shrinkT, scale: S.scale})")
            if st["shrinkT"] > 0: shrink_ok = st
        if pg.evaluate("() => window.__sky.mode") != "play": break
        pg.wait_for_timeout(100)
    check("C1 自动驾驶吃到护盾和缩小（第 5 面墙后出现）", "shield" in seen and "shrink" in seen and min(e["wall"] for e in seen.values()) >= 5, seen)
    check("C2 缩小：碰撞盒 60%，持续 6 秒", shrink_ok is not None and abs(shrink_ok["scale"] - 0.6) < 1e-9 and shrink_ok["shrinkT"] <= 6, shrink_ok)
    before = pg.evaluate("() => { const S = window.__sky.S; S.autopilot = false; S.shield = true; S.shrinkT = 0; S.scale = 1; S.invulnT = 0; S.events = S.events.filter(e => e.t !== 'shatter'); const w = S.course.get(S.score); S.x = w.cx > 0 ? -70 : 70; S.y = w.cy > 48 ? 5 : 91; S.vx = 0; S.vy = 0; return S.score; }")
    t0 = time.time()
    while time.time() - t0 < 10 and not [e for e in S(pg, "S.events") if e["t"] == "shatter"]: pg.wait_for_timeout(50)
    st = S(pg, "({score: S.score, shield: S.shield, invulnT: S.invulnT, mode: window.__sky.mode, ev: S.events.filter(e => e.t === 'shatter')})")
    check("C3 护盾抵挡撞墙：墙碎、护盾消失、+1 分、1 秒无敌、继续飞", st["mode"] == "play" and not st["shield"] and st["score"] >= before + 1 and st["ev"], st)
    ctx.close()

    # ---------- D. 手机横屏触屏 ----------
    ctx = ctx_mobile(b, 844, 390); pg = ctx.new_page(); errs = errors_of(pg)
    pg.goto(URL); pg.wait_for_function("() => !!window.__sky")
    taps = 0
    pg.tap("#btn-start"); taps += 1
    check("D1 横屏：点「开始游戏」进入倒计时", wait_mode(pg, "countdown", 3))
    wait_mode(pg, "play", 6); pg.wait_for_timeout(800)
    cdp = ctx.new_cdp_session(pg)
    def touch(kind, x, y):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y, "id": 1}]})
    touch("touchStart", 160, 260); pg.wait_for_timeout(50)
    for k in range(1, 8): touch("touchMove", 160 + k * 8, 260); pg.wait_for_timeout(16)
    pg.wait_for_timeout(300)
    joy = visible(pg, "#joy"); vx = S(pg, "S.vx")
    check("D2 左半屏按下出现浮动摇杆，右拖 → 右移", joy and vx > 80, {"joy": joy, "vx": vx})
    for k in range(1, 8): touch("touchMove", 216, 260 - k * 8); pg.wait_for_timeout(16)
    pg.wait_for_timeout(300); vy = S(pg, "S.vy")
    check("D3 摇杆上推 → 上升", vy > 40, vy)
    touch("touchEnd", 0, 0); pg.wait_for_timeout(300)
    check("D4 松手摇杆消失、减速", not visible(pg, "#joy") and abs(S(pg, "S.vx")) < 30, S(pg, "S.vx"))
    fps = pg.evaluate("() => window.__sky.fps")
    check("D5 手机横屏帧率 ≥ 55 fps（无头 Chrome）", fps >= 55, round(fps, 1))
    cv = pg.evaluate("() => { const c = document.getElementById('game'); return {w: c.width, h: c.height, cssW: c.getBoundingClientRect().width, cssH: c.getBoundingClientRect().height}; }")
    check("D6 横屏低分缓冲 ≈180 行、铺满屏幕", 160 <= cv["h"] <= 200 and cv["cssW"] >= 840, cv)
    if SHOTS:
        pg.evaluate("() => { window.__sky.S.autopilot = '1'; }")
    touch("touchStart", 100, 300); touch("touchMove", 40, 380)
    if not SHOTS:
        check("D7 横屏撞墙 → 结算", wait_mode(pg, "result", 25))
        touch("touchEnd", 0, 0)
        pg.tap("#btn-again"); taps = 1
        check("D8 撞墙到再来一局 ≤ 2 次点击", wait_mode(pg, "countdown", 2) and taps <= 2, {"taps": taps})
    check("D9 横屏无 JS 错误", not [e for e in errs if "favicon" not in e], errs[:3])
    ctx.close()

    # ---------- E. 手机竖屏 ----------
    ctx = ctx_mobile(b, 390, 844); pg = ctx.new_page(); errs = errors_of(pg)
    pg.goto(URL + "?autopilot=1&seed=5"); pg.wait_for_function("() => !!window.__sky")
    pg.tap("#btn-start"); wait_mode(pg, "play", 6); pg.wait_for_timeout(2500)
    cv = pg.evaluate("() => { const c = document.getElementById('game'); return {w: c.width, h: c.height, cssW: c.getBoundingClientRect().width, cssH: c.getBoundingClientRect().height}; }")
    check("E1 竖屏：缓冲按宽度适配（≈180 宽）并铺满", 160 <= cv["w"] <= 200 and cv["cssH"] >= 840, cv)
    check("E2 竖屏可正常游戏", pg.evaluate("() => window.__sky.mode") == "play" and S(pg, "S.score") >= 1, S(pg, "S.score"))
    pg.screenshot(path="/tmp/skydash-portrait.png")
    check("E3 竖屏无 JS 错误", not [e for e in errs if "favicon" not in e], errs[:3])
    ctx.close()

    # ---------- F. 断网：上传失败不卡流程 ----------
    ctx = ctx_desktop(b); pg = ctx.new_page()
    pg.route("**/api/skydash/**", lambda r: r.abort())
    pg.goto(URL + "?autopilot=1&ts=4&seed=3"); pg.wait_for_function("() => !!window.__sky")
    pg.evaluate("() => localStorage.setItem('skydash.name', 'offline-test')")
    pg.evaluate("() => window.__sky.start()")
    t0 = time.time()
    while S(pg, "S.score") < 4 and time.time() - t0 < 30: pg.wait_for_timeout(100)
    pg.evaluate("() => { window.__sky.S.autopilot = false; }")
    pg.keyboard.down("KeyA"); pg.keyboard.down("KeyS")
    wait_mode(pg, "result", 20); pg.keyboard.up("KeyA"); pg.keyboard.up("KeyS")
    pg.wait_for_timeout(1500)
    stt = pg.inner_text("#res-status")
    check("F1 断网：结算页提示「上传失败，已保存到本地」", "上传失败，已保存到本地" in stt, stt)
    pg.click("#btn-board-res"); pg.wait_for_timeout(1500)
    check("F2 断网：在线榜给出提示不卡死", "连不上" in pg.inner_text("#board-list"))
    pg.click("#btn-again-board")
    check("F3 断网：再来一局正常", wait_mode(pg, "countdown", 2))
    ctx.close()

    # ---------- 截图 ----------
    if SHOTS:
        ctx = ctx_desktop(b); pg = ctx.new_page()
        pg.goto(URL + "?autopilot=pu&ts=2&seed=314"); pg.wait_for_function("() => !!window.__sky")
        pg.evaluate("() => window.__sky.start()")
        t0 = time.time()
        while time.time() - t0 < 60:
            st = S(pg, "({score: S.score, z: S.z, next: S.course ? S.course.get(S.score).z : 0, blink: S.invulnT > 0 || (S.shrinkT > 0 && S.shrinkT < 1.6)})")
            if 13 <= st["score"] < 20 and not st["blink"] and 60 < st["next"] - st["z"] < 95: break
            pg.wait_for_timeout(30)
        pg.evaluate("() => { window.__sky.S.mode = 'paused-shot'; }")
        pg.wait_for_timeout(100)
        pg.screenshot(path=SHOTS + "/gameplay_01.png")
        ctx.close()
        ctx = ctx_mobile(b, 844, 390); pg = ctx.new_page()
        pg.goto(URL + "?autopilot=1&ts=4&seed=2718"); pg.wait_for_function("() => !!window.__sky")
        pg.evaluate("() => window.__sky.start()")
        t0 = time.time()
        while time.time() - t0 < 60:
            st = S(pg, "({score: S.score, z: S.z, next: S.course ? S.course.get(S.score).z : 0})")
            if st["score"] >= 32 and 50 < st["next"] - st["z"] < 80: break
            pg.wait_for_timeout(20)
        pg.evaluate("() => { window.__sky.S.mode = 'paused-shot'; }")
        pg.wait_for_timeout(100)
        pg.screenshot(path=SHOTS + "/gameplay_02.png")
        ctx.close()
    b.close()

fails = [r for r in results if not r[1]]
print("\n%d/%d PASS" % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
