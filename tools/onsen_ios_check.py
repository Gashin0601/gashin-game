"""SHINOBI ONSEN を本物の iPhone 版 Safari（シミュレータ＋safaridriver）で通しで確かめる。
  xcrun simctl boot <UDID>; safaridriver -p 4725 &
  curl -s -X POST localhost:4725/session -H 'Content-Type: application/json' \
    -d '{"capabilities":{"alwaysMatch":{"browserName":"Safari","platformName":"iOS","safari:useSimulator":true,"safari:deviceUDID":"<UDID>"}}}'
  SID=<sessionId> UDID=<UDID> python3 tools/onsen_ios_check.py [URL]
メニュー → カードをタッチ → onsen → あそびかた → ステージ1 → スティック/ボタン/視点 → 全員トントン → 結果 → 次の湯
"""
import json, os, subprocess, sys, time, urllib.request
SID, UDID = os.environ["SID"], os.environ["UDID"]
PORT = os.environ.get("PORT", "4725")
URL = sys.argv[1] if len(sys.argv) > 1 else "https://gashin-game.vercel.app/"
B = f"http://localhost:{PORT}/session/{SID}"
OUT = os.environ.get("OUT", "/tmp/onsen_ios")
os.makedirs(OUT, exist_ok=True)

def req(m, p, d=None):
    r = urllib.request.Request(B + p, method=m, data=json.dumps(d).encode() if d is not None else None, headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r, timeout=120).read())["value"]
def js(s, *a): return req("POST", "/execute/sync", {"script": s, "args": list(a)})
def shot(n): subprocess.run(["xcrun", "simctl", "io", UDID, "screenshot", f"{OUT}/{n}.png"], capture_output=True)
def touch(acts):
    req("POST", "/actions", {"actions": [{"type": "pointer", "id": "f1", "parameters": {"pointerType": "touch"}, "actions": acts}]}); req("DELETE", "/actions")
def tap(x, y, hold=60): touch([{"type": "pointerMove", "duration": 0, "x": int(x), "y": int(y)}, {"type": "pointerDown", "button": 0}, {"type": "pause", "duration": hold}, {"type": "pointerUp", "button": 0}])
def center(sel): return js("const r=document.querySelector(arguments[0]).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]", sel)
def tapsel(sel, hold=60): x, y = center(sel); tap(x, y, hold)
def drag(x, y, dx, dy, hold): touch([{"type": "pointerMove", "duration": 0, "x": int(x), "y": int(y)}, {"type": "pointerDown", "button": 0}, {"type": "pointerMove", "duration": 200, "x": int(x + dx), "y": int(y + dy)}, {"type": "pause", "duration": hold}, {"type": "pointerUp", "button": 0}])
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "NG  ") + name, info)

# 1) メニュー：前回のゲーム＝onsen にしてカードをタッチ
req("POST", "/url", {"url": URL}); time.sleep(2)
js("localStorage.setItem('arcade-last','onsen'); localStorage.removeItem('onsen-howto'); localStorage.removeItem('onsen-best'); localStorage.removeItem('onsen-unlocked')")
req("POST", "/url", {"url": URL}); time.sleep(3)
r = js("const r=document.querySelector('#screen').getBoundingClientRect();return [r.x,r.y,r.width,r.height]")
shot("01_menu")
tap(r[0] + r[2] * 0.5, r[1] + r[3] * 0.4); time.sleep(5)
check("メニューのカードから onsen へ", js("return location.pathname").endswith("/onsen/"), js("return location.href"))
check("WebGL", js("return !!window.__onsen && __onsen.renderer.getContext() instanceof WebGL2RenderingContext"))
shot("02_howto")
js("document.querySelector('#btn-howto-close').click()"); time.sleep(0.5)   # Safari の初回の吹き出しがボタンを隠すので JS で
shot("03_title")
# ページを移った直後の最初のタッチは、前のページで押したままの指の「離す」と混ざって click にならない（safaridriver）＝空いた所を1回つついて揃える
r = js("const r=document.querySelector('h1, .logo, #title').getBoundingClientRect();return [r.x+8,r.y+8]"); tap(r[0], r[1]); time.sleep(0.6)
tapsel(".stage"); time.sleep(3.5)
check("ステージ1開始", js("return __onsen.G.screen") == "play")
st = "?"
for _ in range(16):   # resume() はステージを組む重い処理の後に効くことがある＝最大8秒待つ
    st = js("return __onsen.Sound.ctx && __onsen.Sound.ctx.state")
    if st == "running": break
    time.sleep(0.5)
check("音が鳴る状態", st == "running", st)
time.sleep(1.5); fps = js("return __onsen.fps"); check("fps 50以上", fps >= 50, f"{fps:.1f}")
p0 = js("return [__onsen.player.pos.x,__onsen.player.pos.z]")
x, y = center("#stick"); drag(x, y, -40, -50, 1200); time.sleep(0.3)
p1 = js("return [__onsen.player.pos.x,__onsen.player.pos.z]")
check("スティックで歩く", abs(p1[0] - p0[0]) + abs(p1[1] - p0[1]) > 1.0, f"{p0} -> {p1}")
shot("04_walk")
tapsel('[data-b="sneak"]'); time.sleep(0.2); tapsel('[data-b="crouch"]'); time.sleep(0.3)
check("しのび足・しゃがむ", js("return [__onsen.player.sneak, __onsen.player.crouch]") == [True, True])
c0 = js("return __onsen.G.camYaw"); drag(200, 280, 100, 0, 150); c1 = js("return __onsen.G.camYaw")
check("画面をなぞって視点", abs(c1 - c0) > 0.3, f"{c0:.2f} -> {c1:.2f}")
# 2) 1匹ずつ真後ろへ運んで、ボタンを本物のタッチで押す
n = js("return __onsen.G.monkeys.length")
for i in range(n):
    js(f"""const G=__onsen.G,m=G.monkeys[{i}],p=__onsen.player; G.monkeys.forEach(mm=>{{mm.tLook=99; mm.aware=0;}});
      const a=Math.atan2(m.root.position.z,m.root.position.x), r=Math.hypot(m.root.position.x,m.root.position.z)+1.05;
      p.pos.set(Math.cos(a)*r,0.3,Math.sin(a)*r); G.camYaw=Math.atan2(-Math.cos(a),-Math.sin(a));""")
    time.sleep(0.7)
    if i == 0: shot("05_behind")
    check(f"{i+1}匹目 トントンが押せる", js("return !document.querySelector('[data-b=tap]').disabled"))
    tapsel('[data-b="tap"]'); time.sleep(1.6)
    if i == 0: shot("06_kanpai")
check("全員と乾杯", js("return __onsen.G.victory"), js("return __onsen.G.monkeys.map(m=>m.state).join(',')"))
time.sleep(4)
check("結果の画面", js("return __onsen.G.screen") == "result", js("return document.querySelector('#res-head').textContent + ' ' + document.querySelector('#res-rank').textContent"))
shot("07_result")
check("自己ベストを保存", js("return localStorage.getItem('onsen-best')") is not None)
tapsel("#btn-next"); time.sleep(3.5)
check("次の湯へ", js("return __onsen.G.stageIdx") == 1 and js("return __onsen.G.screen") == "play")
shot("08_stage2")
# 3) 見つかる
js("""const G=__onsen.G,m=G.monkeys[0],p=__onsen.player; const a=Math.atan2(m.root.position.z,m.root.position.x)+0.5; p.pos.set(Math.cos(a)*6.2,0.3,Math.sin(a)*6.2);
  m.root.rotation.y=Math.atan2(p.pos.x-m.root.position.x,p.pos.z-m.root.position.z); m.look=0; m.lookTarget=0; m.tLook=99; m.tDrink=99; m.tBliss=99;""")
time.sleep(2.5)
check("見つかると逃げる", js("return __onsen.G.found") >= 1, js("return __onsen.G.monkeys[0].state"))
shot("09_found")
tapsel("#btn-pause"); time.sleep(0.5)
check("ポーズ", js("return __onsen.G.screen") == "pause")
tapsel("#btn-resume"); time.sleep(0.5)
print(f"\n{sum(ok)}/{len(ok)} OK  fps={js('return __onsen.fps'):.1f}  画像: {OUT}")
sys.exit(0 if all(ok) else 1)
